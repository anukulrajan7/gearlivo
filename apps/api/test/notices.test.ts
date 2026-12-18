import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withOrgTx } from '../src/pipeline/db.ts';
import { enqueueNotice } from '../src/modules/notices/index.ts';
import { makeOutbox } from '../src/pipeline/process-command.ts';
import { createRentalsHarness, orgA, orgB, str, synced, tokens } from './support/rentals-harness.ts';
import type { PipelineDeps } from '../src/pipeline/deps.ts';
import type { RentalsHarness } from './support/rentals-harness.ts';

let h: RentalsHarness;

beforeAll(async () => {
  h = await createRentalsHarness();
});

afterAll(async () => {
  await h.close();
});

async function verifiedContact(customer: string, org: string, email = 'billing@acme.test'): Promise<void> {
  const [version] = await h.sql(
    `INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, verification_method, proposed_by, command_id) VALUES ($1, 'customer', $2, 'Meera Rao', $3, 'code', $4, $5) RETURNING id`,
    [org, customer, email, '00000000-0000-4000-8000-0000000000d1', randomUUID()],
  );
  await h.sql(`INSERT INTO customers.contact_event (org_id, contact_version_id, kind) VALUES ($1, $2, 'proposed'), ($1, $2, 'verified')`, [org, version?.['id']]);
}

async function reservedRental(options: { verified?: boolean; org?: string; prefs?: { email_enabled?: boolean; opted_out?: string[] } } = {}) {
  const org = options.org ?? orgA;
  const { customer, recipient } = await h.newCustomer(org);
  if (options.verified !== false) await verifiedContact(customer, org);
  if (options.prefs) {
    await h.sql('UPDATE customers.customer SET email_enabled = $2, opted_out_notice_types = $3 WHERE id = $1', [customer, options.prefs.email_enabled ?? true, options.prefs.opted_out ?? []]);
  }
  const model = await h.newModel(org);
  const units = [await h.newUnit(model, org), await h.newUnit(model, org)];
  const token = org === orgA ? 'owner-a' : 'owner-b';
  const created = synced(
    await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2027-03-01', end_on: '2027-03-03', lines: units.map((asset_id) => ({ asset_id, recipient_id: recipient })) }, { token }),
  );
  const rental = str(created['rental_id']);
  const hash = (created['preview'] as { preview_hash: string }).preview_hash;
  const commandId = randomUUID();
  synced(await h.send('rental.reserve', { rental_id: rental, preview_hash: hash }, { token, commandId }));
  return { rental, hash, commandId, token };
}

const noticeRows = (rental: string) => h.sql(`SELECT topic, payload FROM platform.outbox WHERE topic LIKE 'notice.%' AND payload->>'rentalRefInterim' = $1`, [`R-${rental.slice(0, 8).toUpperCase()}`]);
const skipped = (rental: string) => h.sql(`SELECT reason FROM platform.audit_log WHERE action = 'notice.skipped' AND detail->>'rental_id' = $1`, [rental]);

describe('GP-034: reservation notice', () => {
  it('GP-034: reserve queues exactly one notice.reservation_confirmed.email to the verified billing contact', async () => {
    const r = await reservedRental();
    const rows = await noticeRows(r.rental);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      topic: 'notice.reservation_confirmed.email',
      payload: { to: 'billing@acme.test', customerName: 'Meera Rao', startOn: '2027-03-01', endOn: '2027-03-03', lineCount: 2 },
    });
  });

  it('GP-034: a replay of the same command and a second reserve attempt queue nothing more', async () => {
    const r = await reservedRental();
    synced(await h.send('rental.reserve', { rental_id: r.rental, preview_hash: r.hash }, { token: r.token, commandId: r.commandId }));
    await h.send('rental.reserve', { rental_id: r.rental, preview_hash: r.hash }, { token: r.token });
    expect(await noticeRows(r.rental)).toHaveLength(1);
  });

  it('GP-034: the payload holds ids and display facts only, no money, no token', async () => {
    const r = await reservedRental();
    const [row] = await noticeRows(r.rental);
    const keys = Object.keys(row?.['payload'] as Record<string, unknown>);
    expect(keys.sort()).toEqual(['customerName', 'endOn', 'lineCount', 'orgName', 'rentalRefInterim', 'startOn', 'to']);
    expect(keys.join(' ')).not.toMatch(/paise|amount|price|total|deposit|rate|token|url|code/i);
  });

  it('GP-034, CUR-024: no verified contact queues nothing and records the reason', async () => {
    const r = await reservedRental({ verified: false });
    expect(await noticeRows(r.rental)).toHaveLength(0);
    expect(await skipped(r.rental)).toEqual([{ reason: 'contact_unverified' }]);
  });

  it('GP-034, CUR-028: email disabled queues nothing and records the reason', async () => {
    const r = await reservedRental({ prefs: { email_enabled: false } });
    expect(await noticeRows(r.rental)).toHaveLength(0);
    expect(await skipped(r.rental)).toEqual([{ reason: 'email_disabled' }]);
  });

  it('GP-034, CUR-028: an opted-out notice type queues nothing; another type is not affected', async () => {
    const r = await reservedRental({ prefs: { opted_out: ['rental_reserved'] } });
    expect(await noticeRows(r.rental)).toHaveLength(0);
    expect(await skipped(r.rental)).toEqual([{ reason: 'opted_out' }]);
    const other = await reservedRental({ prefs: { opted_out: ['line_returned'] } });
    expect(await noticeRows(other.rental)).toHaveLength(1);
  });

  it('GP-034: a rejected reserve (stale price hash) queues nothing', async () => {
    const { customer, recipient } = await h.newCustomer();
    await verifiedContact(customer, orgA);
    const unit = await h.newUnit(await h.newModel());
    const created = synced(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2027-03-01', end_on: '2027-03-03', lines: [{ asset_id: unit, recipient_id: recipient }] }));
    const rental = str(created['rental_id']);
    await h.send('rental.reserve', { rental_id: rental, preview_hash: 'f'.repeat(64) });
    expect(await noticeRows(rental)).toHaveLength(0);
  });

  it('GP-034: two organizations: the notice row and the recipient stay in the reserving organization', async () => {
    const a = await reservedRental();
    const b = await reservedRental({ org: orgB });
    const rowsA = await h.sql(`SELECT org_id::text FROM platform.outbox WHERE topic = 'notice.reservation_confirmed.email' AND payload->>'rentalRefInterim' = $1`, [`R-${a.rental.slice(0, 8).toUpperCase()}`]);
    const rowsB = await h.sql(`SELECT org_id::text FROM platform.outbox WHERE topic = 'notice.reservation_confirmed.email' AND payload->>'rentalRefInterim' = $1`, [`R-${b.rental.slice(0, 8).toUpperCase()}`]);
    expect(rowsA).toEqual([{ org_id: orgA }]);
    expect(rowsB).toEqual([{ org_id: orgB }]);
  });
});

describe('GP-034, STD-API-31: notice through the outbox helper', () => {
  it('GP-034: enqueuing twice inserts once and the helper traces tx:outbox', async () => {
    const r = await reservedRental();
    const actor = tokens['owner-a'];
    if (!actor) throw new Error('no owner-a token');
    const steps: string[] = [];
    const deps = { trace: (step: string) => void steps.push(step) } as PipelineDeps;
    const outcomes = await withOrgTx(h.db.app, { orgId: orgA, userId: actor.userId }, async (tx) => {
      const commandId = randomUUID();
      const context = { tx, actor, commandId, outbox: makeOutbox(deps, tx, actor, commandId), clock: { now: () => new Date() }, requireScope: () => true };
      const input = { type: 'reservation_confirmed', rentalId: r.rental, commandType: 'rental.reserve' } as const;
      return [await enqueueNotice(tx, context, input), await enqueueNotice(tx, context, input)];
    });
    expect(outcomes).toEqual([{ queued: false }, { queued: false }]);
    expect(steps).toEqual(['tx:outbox', 'tx:outbox']);
    expect(await noticeRows(r.rental)).toHaveLength(1);
  });

  it('GP-034: a skipped notice records the real command type in the audit row', async () => {
    const r = await reservedRental({ prefs: { email_enabled: false } });
    const rows = await h.sql(`SELECT command_type FROM platform.audit_log WHERE action = 'notice.skipped' AND detail->>'rental_id' = $1`, [r.rental]);
    expect(rows).toEqual([{ command_type: 'rental.reserve' }]);
  });
});
