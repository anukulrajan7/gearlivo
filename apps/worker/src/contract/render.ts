import { createHash } from 'node:crypto';
import type pg from 'pg';
import { termsTemplateFor } from '@gearlivo/domain';
import type { Logger } from '../logger.ts';
import type { PdfRenderer } from './chromium.ts';
import type { ContractStorage } from './storage.ts';
import { renderContractHtml } from './template.ts';
import type { ContractData, ContractLine, ContractRef } from './types.ts';

export const contractRenderQueue = 'contract-render';
export const contractRenderTopic = 'rental.contract.render';

export const contractStorageKey = (ref: ContractRef): string => `org/${ref.orgId}/contracts/${ref.rentalId}/${ref.termsVersion}.pdf`;
export const contractJobKey = (ref: ContractRef): string => `${ref.orgId}:${ref.rentalId}:${ref.termsVersion}`;

export interface ContractDeps {
  pool: pg.Pool;
  storage: ContractStorage;
  renderer: PdfRenderer;
  logger: Logger;
}

export type ContractOutcome = 'rendered' | 'exists' | 'busy' | 'not_found' | 'not_reserved' | 'terms_missing';

interface HeadRow {
  status: string;
  rate_basis: string;
  start_on: string;
  end_on: string;
  org_name: string;
  legal_name: string;
  gstin: string | null;
  address: string | null;
}

interface LineRow {
  business_id: string;
  make: string;
  model_name: string;
  serial: string;
  recipient_name: string | null;
  start_on: string;
  end_on: string;
  rate_basis: string | null;
  rate_paise: string | null;
  billable_periods: number | null;
  expected_deposit_paise: string | null;
}

const big = (value: string | null): bigint | undefined => (value === null ? undefined : BigInt(value));

export async function loadContractData(client: pg.PoolClient, ref: ContractRef): Promise<{ status: string; data: ContractData } | undefined> {
  const head = await client.query<HeadRow>(
    `SELECT r.status, r.rate_basis, r.start_on::text AS start_on, r.end_on::text AS end_on, o.name AS org_name, c.legal_name, c.gstin,
            nullif(concat_ws(', ', c.billing_address_lines, c.billing_city, c.billing_state, c.billing_pin), '') AS address
       FROM rental.rental r
       JOIN customers.customer c ON c.org_id = r.org_id AND c.id = r.customer_id
       JOIN identity.organization o ON o.org_id = r.org_id
      WHERE r.org_id = $1 AND r.id = $2`,
    [ref.orgId, ref.rentalId],
  );
  const row = head.rows[0];
  if (!row) return undefined;
  const lines = await client.query<LineRow>(
    `SELECT a.business_id, m.make, m.name AS model_name, a.serial, cv.name AS recipient_name, l.start_on::text AS start_on, l.end_on::text AS end_on,
            l.rate_basis, l.rate_paise::text AS rate_paise, l.billable_periods, l.expected_deposit_paise::text AS expected_deposit_paise
       FROM rental.rental_line l
       JOIN catalog.asset_unit a ON a.org_id = l.org_id AND a.id = l.asset_id
       JOIN catalog.model m ON m.org_id = a.org_id AND m.id = a.model_id
       LEFT JOIN LATERAL (
         SELECT name FROM customers.contact_version v WHERE v.org_id = l.org_id AND v.owner_kind = 'recipient' AND v.owner_id = l.recipient_id ORDER BY v.seq DESC LIMIT 1
       ) cv ON true
      WHERE l.org_id = $1 AND l.rental_id = $2
      ORDER BY a.business_id, l.id`,
    [ref.orgId, ref.rentalId],
  );
  const contractLines: ContractLine[] = lines.rows.map((line) => {
    const rate = big(line.rate_paise);
    return {
      businessId: line.business_id,
      model: `${line.make} ${line.model_name}`,
      serial: line.serial,
      recipient: line.recipient_name ?? undefined,
      startOn: line.start_on,
      endOn: line.end_on,
      rateBasis: line.rate_basis ?? undefined,
      ratePaise: rate,
      periods: line.billable_periods ?? undefined,
      subtotalPaise: rate === undefined || line.billable_periods === null ? undefined : rate * BigInt(line.billable_periods),
      depositPaise: big(line.expected_deposit_paise),
    };
  });
  const sum = (pick: (line: ContractLine) => bigint | undefined): bigint => contractLines.reduce((total, line) => total + (pick(line) ?? 0n), 0n);
  return {
    status: row.status,
    data: {
      orgName: row.org_name,
      rentalId: ref.rentalId,
      customerName: row.legal_name,
      customerGstin: row.gstin ?? undefined,
      customerAddress: row.address ?? undefined,
      rateBasis: row.rate_basis,
      startOn: row.start_on,
      endOn: row.end_on,
      lines: contractLines,
      totalPaise: sum((line) => line.subtotalPaise),
      depositPaise: sum((line) => line.depositPaise),
      accepted: false,
    },
  };
}

/** SHA-256 over the terms version and every value the PDF states. Property order is fixed by loadContractData, so equal data gives an equal hash. */
export function snapshotHash(termsVersion: string, data: ContractData): Buffer {
  const text = JSON.stringify({ termsVersion, data }, (_key, value: unknown) => (typeof value === 'bigint' ? value.toString() : value));
  return createHash('sha256').update(text).digest();
}

// GP-035, GP-036, GP-037, STD-API-32. One job per (organization, rental, terms version). The transaction takes an advisory lock on the object key, so a second
// worker skips the job while the first renders, and a stored row means the contract is final: a later template or edit never re-renders it (GP-036).
// The object is written before the row is inserted. A crash in between leaves an unreferenced object at the same key, which the retry overwrites.
export async function renderContract(deps: ContractDeps, ref: ContractRef): Promise<ContractOutcome> {
  const terms = termsTemplateFor(ref.termsVersion);
  const client = await deps.pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.org_id', $1, true)`, [ref.orgId]);
    const key = contractStorageKey(ref);
    const lock = await client.query<{ locked: boolean }>(`SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS locked`, [key]);
    if (lock.rows[0]?.locked !== true) {
      await client.query('COMMIT');
      return 'busy';
    }
    const existing = await client.query(`SELECT 1 FROM rental.contract_document WHERE org_id = $1 AND rental_id = $2 AND terms_version = $3`, [ref.orgId, ref.rentalId, ref.termsVersion]);
    if (existing.rowCount) {
      await client.query('COMMIT');
      return 'exists';
    }
    const loaded = await loadContractData(client, ref);
    if (!loaded) {
      await client.query('COMMIT');
      deps.logger.warn({ orgId: ref.orgId, rentalId: ref.rentalId }, 'contract job skipped: rental not found in this organization');
      return 'not_found';
    }
    if (loaded.status === 'draft') {
      await client.query('COMMIT');
      deps.logger.warn({ orgId: ref.orgId, rentalId: ref.rentalId }, 'contract job skipped: rental is still a draft');
      return 'not_reserved';
    }
    if (!terms) {
      await client.query('COMMIT');
      deps.logger.error({ orgId: ref.orgId, rentalId: ref.rentalId, termsVersion: ref.termsVersion }, 'contract job skipped: no terms template for this version');
      return 'terms_missing';
    }
    const pdf = await deps.renderer.render(renderContractHtml(loaded.data, terms, deps.renderer.fontsUrl));
    const sha256 = createHash('sha256').update(pdf).digest();
    await deps.storage.put(key, pdf, 'application/pdf');
    await client.query(
      `INSERT INTO rental.contract_document (org_id, rental_id, terms_version, storage_key, sha256, snapshot_hash, byte_size) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [ref.orgId, ref.rentalId, ref.termsVersion, key, sha256, snapshotHash(ref.termsVersion, loaded.data), pdf.length],
    );
    await client.query('COMMIT');
    deps.logger.info({ orgId: ref.orgId, rentalId: ref.rentalId, termsVersion: ref.termsVersion, bytes: pdf.length }, 'contract rendered');
    return 'rendered';
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
