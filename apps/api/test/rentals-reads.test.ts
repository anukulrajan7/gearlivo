import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pricePolicyListSchema, rentalDepositSchema } from '@gearlivo/contracts';
import { createRentalsHarness, orgA, orgB, str, synced, userOps, userTech, userWarehouse } from './support/rentals-harness.ts';
import type { RentalsHarness } from './support/rentals-harness.ts';

let h: RentalsHarness;

beforeAll(async () => {
  h = await createRentalsHarness();
  await h.addMember(userOps, 'operations');
  await h.addMember(userWarehouse, 'warehouse');
  await h.addMember(userTech, 'technician');
});

afterAll(async () => {
  await h.close();
});

async function read(path: string, token: string): Promise<{ status: number; body: unknown }> {
  const res = await h.app.request(path, { headers: { authorization: `Bearer ${token}` } });
  return { status: res.status, body: await res.json() };
}

describe('RF-063, RF-043: GET /v1/pricing/policies', () => {
  it('RF-S01: lists the policies of the caller organization with integer paise, history included, and nothing of another organization', async () => {
    const model = await h.newModel(orgA, { rate: 123_450, deposit: 500_000, from: '2026-01-01' });
    const other = await h.newModel(orgB, { rate: 999_900 });
    synced(await h.send('pricePolicy.supersede', { policy_id: str((await h.sql('SELECT id FROM finance.price_policy WHERE model_id = $1', [model]))[0]?.['id']), rate_paise: 150_000, effective_from: '2031-03-01' }));
    const { status, body } = await read('/v1/pricing/policies', 'owner-a');
    expect(status).toBe(200);
    const parsed = pricePolicyListSchema.parse(body);
    const mine = parsed.items.filter((item) => item.model_id === model);
    expect(mine.map((item) => [item.rate_paise, item.effective_from, item.effective_to, item.version])).toEqual([
      [150_000, '2031-03-01', null, 2],
      [123_450, '2026-01-01', '2031-02-28', 1],
    ]);
    expect(parsed.items.some((item) => item.model_id === other)).toBe(false);
  });

  it('RF-063: operations may read, warehouse and technician are FORBIDDEN, and a caller without a session is 401', async () => {
    expect((await read('/v1/pricing/policies', 'ops-a')).status).toBe(200);
    expect((await read('/v1/pricing/policies', 'wh-a')).status).toBe(403);
    expect((await read('/v1/pricing/policies', 'tech-a')).status).toBe(403);
    expect((await h.app.request('/v1/pricing/policies')).status).toBe(401);
  });
});

describe('GP-S11, RF-043: GET /v1/rentals/{rental_id}/deposit', () => {
  async function reservedRental(): Promise<{ rental: string; line: string }> {
    const { customer, recipient } = await h.newCustomer(orgA);
    const unit = await h.newUnit(await h.newModel(orgA), orgA);
    const created = synced(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2032-05-01', end_on: '2032-05-01', lines: [{ asset_id: unit, recipient_id: recipient }] }));
    const rental = str(created['rental_id']);
    synced(await h.send('rental.reserve', { rental_id: rental, preview_hash: (created['preview'] as { preview_hash: string }).preview_hash }));
    const line = str((await h.sql('SELECT id FROM rental.rental_line WHERE rental_id = $1', [rental]))[0]?.['id']);
    return { rental, line };
  }

  it('GP-029..033: the balance is derived from the ledger: held, then a partial release', async () => {
    const { rental, line } = await reservedRental();
    const empty = rentalDepositSchema.parse((await read(`/v1/rentals/${rental}/deposit`, 'owner-a')).body);
    expect(empty.lines).toEqual([{ rental_line_id: line, held_paise: 0, released_paise: 0, adjusted_paise: 0, remaining_paise: 0, pending_adjustment_paise: 0 }]);
    synced(await h.send('deposit.record', { rental_id: rental, method: 'upi', reference: `UPI-${randomUUID()}`, allocations: [{ rental_line_id: line, amount_paise: 500_000 }] }));
    await h.sql(`UPDATE rental.rental_line SET status = 'returned' WHERE id = $1`, [line]);
    synced(await h.send('deposit.release', { rental_line_id: line, amount_paise: 120_000, method: 'upi' }));
    const after = rentalDepositSchema.parse((await read(`/v1/rentals/${rental}/deposit`, 'ops-a')).body);
    expect(after.lines[0]).toMatchObject({ held_paise: 500_000, released_paise: 120_000, remaining_paise: 380_000 });
  });

  it('GP-S11: warehouse and technician are FORBIDDEN, another organization and an unknown rental are 404', async () => {
    const { rental } = await reservedRental();
    expect((await read(`/v1/rentals/${rental}/deposit`, 'wh-a')).status).toBe(403);
    expect((await read(`/v1/rentals/${rental}/deposit`, 'tech-a')).status).toBe(403);
    expect((await read(`/v1/rentals/${rental}/deposit`, 'owner-b')).status).toBe(404);
    expect((await read(`/v1/rentals/${randomUUID()}/deposit`, 'owner-a')).status).toBe(404);
  });
});
