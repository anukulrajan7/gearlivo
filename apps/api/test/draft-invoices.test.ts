import { randomUUID } from 'node:crypto';
import type { InvoiceDetail, InvoiceList } from '@gearlivo/contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { codeOf, createRentalsHarness, orgA, orgB, str, synced, userA, userOps } from './support/rentals-harness.ts';
import type { Outcome, RentalsHarness } from './support/rentals-harness.ts';

let h: RentalsHarness;
beforeEach(async () => {
  h = await createRentalsHarness();
  await h.addMember(userOps, 'operations');
});
afterEach(async () => {
  await h.close();
});

interface World {
  customer: string;
  recipient: string;
  rental: string;
  line: string;
}

async function newLine(rental: string, recipient: string): Promise<string> {
  const asset = await h.newUnit(await h.newModel());
  return h.one(
    `INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, status, start_on, end_on, rate_basis, rate_paise, billable_periods, late_fee_bp)
     VALUES ($1, $2, $3, $4, 'out', '2026-01-01', '2099-01-01', 'daily', 100000, 1, 10000) RETURNING id`,
    [orgA, rental, asset, recipient],
  );
}

async function newWorld(who?: { customer: string; recipient: string }): Promise<World> {
  const owner = who ?? (await h.newCustomer());
  const rental = await h.one(`INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, created_by) VALUES ($1, $2, 'active', 'daily', '2026-01-01', '2099-01-01', $3) RETURNING id`, [orgA, owner.customer, userA]);
  return { ...owner, rental, line: await newLine(rental, owner.recipient) };
}

/** Below ₹2,000 a charge is billed at once; at or above it waits for approval. */
const charge = async (w: World, amount: number, line?: string): Promise<string> =>
  str(synced(await h.send('charge.propose', { rental_id: w.rental, kind: 'service', amount_paise: amount, ...(line === undefined ? {} : { rental_line_id: line }) }, { token: 'ops-a' }))['charge_id']);

const draft = (w: World, ids: string[], extra: Record<string, unknown> = {}, token = 'owner-a'): Promise<Outcome> => h.send('invoice.createDraft', { customer_id: w.customer, charge_ids: ids, ...extra }, { token });

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- the caller names the contract type it expects
async function get<T>(path: string, token = 'owner-a'): Promise<{ status: number; body: T }> {
  const res = await h.app.request(path, { headers: { authorization: `Bearer ${token}` } });
  return { status: res.status, body: (await res.json()) as T };
}
const detail = async (id: unknown): Promise<InvoiceDetail> => (await get<InvoiceDetail>(`/v1/finance/invoices/${str(id)}`)).body;

describe('invoice.createDraft', () => {
  it('RFT-051: RF-044: keeps only billed charges, and the snapshot never changes', async () => {
    const w = await newWorld();
    const [billed, waiting] = [await charge(w, 100_000), await charge(w, 300_000)];
    const out = synced(await draft(w, [billed, waiting]));
    expect(out).toMatchObject({ number: 'INV-0001', total_paise: 100_000, line_count: 1, excluded_charge_ids: [waiting] });

    await h.sql(`UPDATE customers.customer SET legal_name = 'Renamed' WHERE id = $1`, [w.customer]);
    synced(await h.send('charge.reverse', { charge_id: billed, reason_code: 'wrong_amount' }));
    const seen = await detail(out['invoice_id']);
    expect(seen).toMatchObject({ state: 'draft', total_paise: 100_000, documents: [], lines: [{ charge_id: billed, amount_paise: 100_000, kind: 'service' }] });
    expect(seen.customer_name).toMatch(/^Rental Co/);
    for (const table of ['invoice_draft', 'invoice_draft_line']) {
      await expect(h.db.withOrg(orgA, (q) => q.query(`DELETE FROM finance.${table}`))).rejects.toThrow(/permission denied/);
    }
    await expect(h.db.withOrg(orgA, (q) => q.query(`UPDATE finance.invoice_draft SET total_paise = 1`))).rejects.toThrow(/permission denied/);
  });

  it('RFT-051: RF-044: nothing billed is INVOICE_EMPTY and uses no number', async () => {
    const w = await newWorld();
    expect(codeOf(await draft(w, []))).toBe('INVOICE_EMPTY');
    expect(codeOf(await draft(w, [await charge(w, 300_000)]))).toBe('INVOICE_EMPTY');
    expect(synced(await draft(w, [await charge(w, 1_000)]))['number']).toBe('INV-0001');
  });

  it('RFT-056: RF-048: a billed tax charge is left out of the draft', async () => {
    const w = await newWorld();
    const billed = await charge(w, 1_000);
    const tax = await h.one(
      `INSERT INTO finance.charge (org_id, rental_id, customer_id, kind, amount_paise, effective_from, state, tax_invoice_id, approver_type, decided_at, command_id)
       VALUES ($1, $2, $3, 'tax', 180, '2026-11-01', 'posted', gen_random_uuid(), 'system', now(), gen_random_uuid()) RETURNING id`,
      [orgA, w.rental, w.customer],
    );
    expect(synced(await draft(w, [billed, tax]))).toMatchObject({ total_paise: 1_000, line_count: 1, excluded_charge_ids: [tax] });
    expect(codeOf(await draft(w, [tax]))).toBe('INVOICE_EMPTY');
  });

  it('RFT-052: RF-045: parallel drafts get consecutive numbers, a rollback leaves no gap, a new prefix touches new drafts only', async () => {
    const w = await newWorld();
    const id = await charge(w, 1_000);
    const outs = await Promise.all(Array.from({ length: 10 }, () => draft(w, [id])));
    expect(outs.map((out) => synced(out)['number']).sort()).toEqual(Array.from({ length: 10 }, (_, i) => `INV-${String(i + 1).padStart(4, '0')}`));

    // The line insert runs after the number is taken, so a failure there proves the command gives the number back.
    await h.sql(`CREATE FUNCTION finance.test_refuse_line() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'refused by the test'; END $$`);
    await h.sql('CREATE TRIGGER test_refuse_line BEFORE INSERT ON finance.invoice_draft_line FOR EACH ROW EXECUTE FUNCTION finance.test_refuse_line()');
    expect(await draft(w, [id]).then(codeOf, () => 'failed')).not.toBe('synced');
    await h.sql('DROP TRIGGER test_refuse_line ON finance.invoice_draft_line');
    expect(await h.sql('SELECT last_number::int AS n FROM finance.invoice_counter WHERE org_id = $1', [orgA])).toEqual([{ n: 10 }]);
    await h.sql(`UPDATE finance.invoice_counter SET prefix = 'GL' WHERE org_id = $1`, [orgA]);
    expect(synced(await draft(w, [id]))['number']).toBe('GL-0011');
    const { items } = (await get<InvoiceList>(`/v1/finance/invoices?customer_id=${w.customer}`)).body;
    expect(items.map((item) => item.number).slice(0, 2)).toEqual(['GL-0011', 'INV-0010']);
  });

  it('RFT-053: RF-046: a partly returned rental lists every charge with its own return status and changes nothing else', async () => {
    const w = await newWorld();
    const second = await newLine(w.rental, w.recipient);
    const ids = [await charge(w, 1_000, w.line), await charge(w, 2_000, second), await charge(w, 3_000)];
    await h.sql(`UPDATE rental.rental_line SET status = 'returned', returned_at = '2026-11-03T06:00:00Z', returned_on = '2026-11-03' WHERE id = $1`, [w.line]);
    const before = await h.sql('SELECT status, row_version FROM rental.rental WHERE id = $1', [w.rental]);
    const entries = await h.sql('SELECT count(*)::int AS n FROM finance.ledger_entry');
    const seen = await detail(synced(await draft(w, ids, { rental_id: w.rental }))['invoice_id']);
    expect(seen.lines.map((line) => [line.return_status, line.returned_on])).toEqual([['returned', '2026-11-03'], ['not_returned', null], [null, null]]);
    expect(await h.sql('SELECT status, row_version FROM rental.rental WHERE id = $1', [w.rental])).toEqual(before);
    expect(await h.sql('SELECT count(*)::int AS n FROM finance.ledger_entry')).toEqual(entries);
  });

  it('RF-044: a charge of another customer or another rental is refused', async () => {
    const [w, other] = [await newWorld(), await newWorld()];
    const sibling = await newWorld(w);
    expect(codeOf(await draft(w, [await charge(other, 1_000)]))).toBe('VALIDATION_FAILED');
    expect(codeOf(await draft(w, [await charge(sibling, 1_000)], { rental_id: w.rental }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await draft(w, [], { rental_id: other.rental }))).toBe('VALIDATION_FAILED');
  });

  it('RF-044: a draft and a cancellation of the same rental queue instead of deadlocking', async () => {
    const w = await newWorld();
    const id = await charge(w, 1_000);
    const holder = await h.db.admin.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('SELECT 1 FROM rental.rental WHERE id = $1 FOR UPDATE', [w.rental]);
      const pending = draft(w, [id]);
      await new Promise((resolve) => setTimeout(resolve, 300));
      await holder.query('SELECT 1 FROM finance.charge WHERE id = $1 FOR UPDATE', [id]);
      await holder.query('COMMIT');
      expect(codeOf(await pending)).toBe('synced');
    } finally {
      holder.release();
    }
  });
});

describe('who may draft and see invoices', () => {
  it('RF-051: operations drafts for one named rental and sees only rental drafts', async () => {
    const w = await newWorld();
    const id = await charge(w, 1_000);
    expect(codeOf(await draft(w, [id], {}, 'ops-a'))).toBe('FORBIDDEN');
    const own = str(synced(await draft(w, [id], { rental_id: w.rental }, 'ops-a'))['invoice_id']);
    const customerWide = str(synced(await draft(w, [id]))['invoice_id']);
    expect((await get(`/v1/finance/invoices/${own}`, 'ops-a')).status).toBe(200);
    expect((await get(`/v1/finance/invoices/${customerWide}`, 'ops-a')).status).toBe(404);
    expect((await get('/v1/finance/invoices', 'ops-a')).status).toBe(403);
    expect((await get<InvoiceList>(`/v1/finance/invoices?rental_id=${w.rental}`, 'ops-a')).body.items).toHaveLength(1);
    expect(codeOf(await h.send('invoice.renderPdf', { invoice_id: own }, { token: 'ops-a' }))).toBe('synced');
    expect(codeOf(await h.send('invoice.renderPdf', { invoice_id: customerWide }, { token: 'ops-a' }))).toBe('FORBIDDEN');
    for (const token of ['wh-a', 'tech-a']) {
      expect((await get(`/v1/finance/invoices/${own}`, token)).status).toBe(403);
      expect(codeOf(await draft(w, [id], { rental_id: w.rental }, token))).toBe('FORBIDDEN');
    }
  });

  it('RFT-058: RF-050: another organization finds nothing', async () => {
    const w = await newWorld();
    const id = await charge(w, 1_000);
    const invoice = str(synced(await draft(w, [id]))['invoice_id']);
    expect(codeOf(await draft(w, [id], {}, 'owner-b'))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('invoice.renderPdf', { invoice_id: invoice }, { token: 'owner-b' }))).toBe('NOT_FOUND');
    expect((await get(`/v1/finance/invoices/${invoice}`, 'owner-b')).status).toBe(404);
    expect((await get<InvoiceList>('/v1/finance/invoices', 'owner-b')).body.items).toEqual([]);
    const foreign = await h.newCustomer(orgB);
    expect(codeOf(await draft({ ...w, customer: foreign.customer }, [id]))).toBe('NOT_FOUND');
  });
});

describe('invoice.renderPdf', () => {
  it('RFT-054: RF-047: asks for the file once, in the locale whose legal text is approved', async () => {
    const w = await newWorld();
    const invoice = str(synced(await draft(w, [await charge(w, 1_000)]))['invoice_id']);
    const commandId = randomUUID();
    const send = (): Promise<Outcome> => h.send('invoice.renderPdf', { invoice_id: invoice, locale: 'hi-IN' }, { commandId });
    expect(synced(await send())).toEqual({ invoice_id: invoice, locale: 'en-IN', requested_locale: 'hi-IN' });
    await send();
    expect(await h.sql(`SELECT payload FROM platform.outbox WHERE topic = 'invoice.pdf.render'`)).toEqual([{ payload: { invoiceId: invoice, locale: 'en-IN' } }]);
  });
});
