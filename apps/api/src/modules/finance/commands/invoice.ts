import { invoiceCreateDraftSchema, invoiceRenderPdfSchema } from '@gearlivo/contracts';
import type { InvoiceLineSnapshot, InvoiceSnapshot } from '@gearlivo/contracts';
import { ok } from '@gearlivo/domain';
import type { ChargeKind } from '@gearlivo/domain';
import type { Tx } from '../../../pipeline/db.ts';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { shareRental } from '../charge-store.ts';
import { invoiceNumber } from '../invoice-read.ts';
import { fail, orgToday, publish } from '../shared.ts';

interface ChargeLineRow {
  id: string;
  rental_id: string;
  rental_line_id: string | null;
  kind: ChargeKind;
  amount_paise: string;
  state: string;
  line_status: string | null;
  returned_on: string | null;
  business_id: string | null;
  model: string | null;
  serial: string | null;
}

async function loadSnapshot(tx: Tx, orgId: string, customerId: string): Promise<InvoiceSnapshot | undefined> {
  const { rows } = await tx.query<{ organization_name: string; name: string; gstin: string | null; billing_address: string | null }>(
    `SELECT o.name AS organization_name, c.legal_name AS name, c.gstin,
            nullif(concat_ws(', ', c.billing_address_lines, c.billing_city, c.billing_state, c.billing_pin), '') AS billing_address
       FROM customers.customer c JOIN identity.organization o ON o.org_id = c.org_id
      WHERE c.org_id = $1 AND c.id = $2`,
    [orgId, customerId],
  );
  const row = rows[0];
  return row && { organization_name: row.organization_name, customer: { name: row.name, gstin: row.gstin, billing_address: row.billing_address } };
}

function lineSnapshot(row: ChargeLineRow): InvoiceLineSnapshot {
  const returned = row.line_status === 'returned';
  return {
    kind: row.kind,
    rental_id: row.rental_id,
    rental_line_id: row.rental_line_id,
    asset: row.business_id === null || row.model === null || row.serial === null ? null : { business_id: row.business_id, model: row.model, serial: row.serial },
    return_status: row.line_status === null ? null : returned ? 'returned' : 'not_returned',
    returned_on: returned ? row.returned_on : null,
  };
}

/** RF-045: the row lock on the counter is held until commit, so numbers are consecutive and a rollback gives the number back. */
async function nextNumber(tx: Tx, orgId: string): Promise<{ prefix: string; number: string }> {
  const { rows } = await tx.query<{ prefix: string; number: string }>(
    `INSERT INTO finance.invoice_counter AS c (org_id, last_number) VALUES ($1, 1)
     ON CONFLICT (org_id) DO UPDATE SET last_number = c.last_number + 1 RETURNING prefix, last_number::text AS number`,
    [orgId],
  );
  const row = rows[0];
  if (!row) throw new Error('the invoice counter returned no row');
  return row;
}

// RF-044..046, RF-048: copies posted charges into an immutable draft. It writes no ledger entry and touches no rental or deposit.
// Lock order: rentals, then charges, then the counter. The rentals come first because rental.cancel holds its rental and then reverses the charges.
export const invoiceCreateDraft = defineCommand({
  type: 'invoice.createDraft',
  permission: 'invoice.manage',
  schemaVersion: 1,
  deferredScopes: ['one_rental'],
  schema: invoiceCreateDraftSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    if (!context.requireScope('invoice.manage', { assigneeId: null, satisfied: input.rental_id === undefined ? [] : ['one_rental'] })) return fail('FORBIDDEN', 'Name the rental this draft is for');

    const snapshot = await loadSnapshot(tx, actor.orgId, input.customer_id);
    if (!snapshot) return fail('NOT_FOUND', 'customer');
    if (input.rental_id !== undefined) {
      const rental = await shareRental(tx, actor.orgId, input.rental_id);
      if (!rental) return fail('NOT_FOUND', 'rental');
      if (rental.customer_id !== input.customer_id) return fail('VALIDATION_FAILED', 'The rental belongs to another customer');
    }

    const owners = await tx.query<{ rental_id: string; customer_id: string }>('SELECT rental_id, customer_id FROM finance.charge WHERE org_id = $1 AND id = ANY($2::uuid[])', [actor.orgId, input.charge_ids]);
    if (owners.rows.length !== input.charge_ids.length) return fail('NOT_FOUND', 'charge');
    if (owners.rows.some((row) => row.customer_id !== input.customer_id)) return fail('VALIDATION_FAILED', 'A charge belongs to another customer');
    if (input.rental_id !== undefined && owners.rows.some((row) => row.rental_id !== input.rental_id)) return fail('VALIDATION_FAILED', 'A charge belongs to another rental');
    for (const rentalId of [...new Set(owners.rows.map((row) => row.rental_id))].sort()) await shareRental(tx, actor.orgId, rentalId);

    await tx.query('SELECT 1 FROM finance.charge WHERE org_id = $1 AND id = ANY($2::uuid[]) ORDER BY id FOR SHARE', [actor.orgId, input.charge_ids]);
    const { rows } = await tx.query<ChargeLineRow>(
      `SELECT c.id, c.rental_id, c.rental_line_id, c.kind, c.amount_paise::text, c.state, l.status AS line_status, l.returned_on::text,
              a.business_id, m.make || ' ' || m.name AS model, a.serial
         FROM finance.charge c
         LEFT JOIN rental.rental_line l ON l.org_id = c.org_id AND l.id = c.rental_line_id
         LEFT JOIN catalog.asset_unit a ON a.org_id = l.org_id AND a.id = l.asset_id
         LEFT JOIN catalog.model m ON m.org_id = a.org_id AND m.id = a.model_id
        WHERE c.org_id = $1 AND c.id = ANY($2::uuid[]) ORDER BY c.created_at, c.id`,
      [actor.orgId, input.charge_ids],
    );
    // RF-048: a tax charge belongs to the tax invoice, never to a draft, so it is left out like an unbilled one.
    const billed = rows.filter((row) => row.state === 'posted' && row.kind !== 'tax');
    if (billed.length === 0) return fail('INVOICE_EMPTY');
    const total = billed.reduce((sum, row) => sum + BigInt(row.amount_paise), 0n);
    if (total > BigInt(Number.MAX_SAFE_INTEGER)) return fail('VALIDATION_FAILED', 'The total is too large');

    const issuedOn = await orgToday(tx, actor.orgId, context.clock.now());
    const { prefix, number } = await nextNumber(tx, actor.orgId);
    const created = await tx.query<{ id: string }>(
      `INSERT INTO finance.invoice_draft (org_id, prefix, number, customer_id, rental_id, issued_on, snapshot, total_paise, created_by, command_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10) RETURNING id`,
      [actor.orgId, prefix, number, input.customer_id, input.rental_id ?? null, issuedOn, JSON.stringify(snapshot), total.toString(), actor.userId, context.commandId],
    );
    const invoiceId = created.rows[0]?.id;
    if (invoiceId === undefined) throw new Error('invoice_draft insert returned no row');
    const lines = billed.map((row, index) => ({ position: index + 1, charge_id: row.id, amount_paise: row.amount_paise, snapshot: lineSnapshot(row) }));
    await tx.query(
      `INSERT INTO finance.invoice_draft_line (org_id, invoice_id, position, charge_id, amount_paise, snapshot)
       SELECT $1, $2, x.position, x.charge_id, x.amount_paise, x.snapshot FROM jsonb_to_recordset($3::jsonb) AS x(position int, charge_id uuid, amount_paise bigint, snapshot jsonb)`,
      [actor.orgId, invoiceId, JSON.stringify(lines)],
    );
    await publish(context, 'invoice.draft_created', invoiceId, { invoice_id: invoiceId, customer_id: input.customer_id, rental_id: input.rental_id ?? null });
    return ok({
      invoice_id: invoiceId,
      number: invoiceNumber(prefix, number),
      total_paise: Number(total),
      line_count: lines.length,
      excluded_charge_ids: rows.filter((row) => !billed.includes(row)).map((row) => row.id),
    });
  },
});

// RF-047: asks the worker for the PDF. The file is ready once the draft's `documents` lists it. Only en-IN has approved legal text (RF-OQ-08), so every
// other locale resolves to it here and the stored record says which text was really used.
export const invoiceRenderPdf = defineCommand({
  type: 'invoice.renderPdf',
  permission: 'invoice.manage',
  schemaVersion: 1,
  deferredScopes: ['one_rental'],
  schema: invoiceRenderPdfSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const { rows } = await tx.query<{ rental_id: string | null }>('SELECT rental_id FROM finance.invoice_draft WHERE org_id = $1 AND id = $2', [actor.orgId, input.invoice_id]);
    const draft = rows[0];
    if (!draft) return fail('NOT_FOUND', 'invoice');
    if (!context.requireScope('invoice.manage', { assigneeId: null, satisfied: draft.rental_id === null ? [] : ['one_rental'] })) return fail('FORBIDDEN');
    const locale = 'en-IN';
    await publish(context, 'invoice.pdf.render', input.invoice_id, { invoiceId: input.invoice_id, locale });
    return ok({ invoice_id: input.invoice_id, locale, requested_locale: input.locale ?? locale });
  },
});
