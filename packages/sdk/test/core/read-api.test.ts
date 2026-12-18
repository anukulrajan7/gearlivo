import type { PricingPreview } from '@gearlivo/contracts';
import { describe, expect, it } from 'vitest';
import { createReadApi } from '../../src/core/read/read-api.ts';
import { networkError, respond, scriptedHttp, stubSession } from '../support/harness.ts';

const uuid = '00000000-0000-4000-8000-000000000001';
const sha = 'a'.repeat(64);

describe('server reads (GP-035, GP-079)', () => {
  it('GP-079: pending adjustments parse, carry the bearer, and call the staff read route', async () => {
    const http = scriptedHttp([respond(200, { items: [{ adjustment_id: uuid, rental_id: uuid, since: '2026-12-18T10:00:00Z', solo_eligible: false }] })]);
    const result = await createReadApi({ http, session: stubSession() }).pendingDepositAdjustments();
    expect(result.kind).toBe('ok');
    expect(http.requests[0]).toMatchObject({ method: 'GET', path: '/v1/deposits/pending-adjustments', bearer: 'jwt-1' });
  });

  it('GP-079, GP-035: 403 reads forbidden, 404 missing, a dead network offline, a bad body unavailable', async () => {
    const http = scriptedHttp([respond(403), respond(404), networkError, respond(200, { nope: true }), respond(401)]);
    const api = createReadApi({ http, session: stubSession() });
    expect((await api.pendingDepositAdjustments()).kind).toBe('forbidden');
    expect((await api.contractDownload(uuid)).kind).toBe('missing');
    expect((await api.contractDownload(uuid)).kind).toBe('offline');
    expect((await api.pendingDepositAdjustments()).kind).toBe('unavailable');
    expect((await api.pendingDepositAdjustments()).kind).toBe('unauthenticated');
  });

  it('GP-035: the contract URL comes from the contract route for the rental id', async () => {
    const body = { url: 'https://files.test/c.pdf', expires_at: '2026-12-18T10:02:00Z', content_type: 'application/pdf', terms_version: 'v1', sha256: sha, byte_size: 10, rendered_at: '2026-12-18T10:00:00Z' };
    const http = scriptedHttp([respond(200, body)]);
    const result = await createReadApi({ http, session: stubSession() }).contractDownload(uuid);
    expect(result).toEqual({ kind: 'ok', data: body });
    expect(http.requests[0]?.path).toBe(`/v1/rentals/${uuid}/contract`);
  });
});

// --- rates (S2-T16) ---
describe('rates and deposit reads (RF-007, RF-063, GP-S11)', () => {
  const policy = { policy_id: uuid, model_id: uuid, rate_basis: 'daily', rate_paise: 150_000, expected_deposit_paise: null, late_fee_bp: 10_000, effective_from: '2026-12-01', effective_to: null, version: 1 };

  it('RF-063: the policy list parses and calls the policy route', async () => {
    const http = scriptedHttp([respond(200, { items: [policy] })]);
    const result = await createReadApi({ http, session: stubSession() }).pricePolicies();
    expect(result.kind).toBe('ok');
    expect(http.requests[0]).toMatchObject({ method: 'GET', path: '/v1/pricing/policies', bearer: 'jwt-1' });
  });

  it('GP-S11: the deposit balance is read for the rental id, and a 403 reads forbidden', async () => {
    const body = { rental_id: uuid, lines: [{ rental_line_id: uuid, held_paise: 500_000, released_paise: 0, adjusted_paise: 0, remaining_paise: 500_000, pending_adjustment_paise: 0 }] };
    const http = scriptedHttp([respond(200, body), respond(403)]);
    const api = createReadApi({ http, session: stubSession() });
    expect(await api.rentalDeposit(uuid)).toEqual({ kind: 'ok', data: body });
    expect(http.requests[0]?.path).toBe(`/v1/rentals/${uuid}/deposit`);
    expect((await api.rentalDeposit(uuid)).kind).toBe('forbidden');
  });

  it('GP-007: the pending cancellation is read for the rental id', async () => {
    const body = { rental_id: uuid, pending_proposal_id: uuid };
    const http = scriptedHttp([respond(200, body)]);
    expect(await createReadApi({ http, session: stubSession() }).rentalCancellation(uuid)).toEqual({ kind: 'ok', data: body });
    expect(http.requests[0]?.path).toBe(`/v1/rentals/${uuid}/cancellation`);
  });

  it('RF-007, RF-011: a preview posts the input and returns the snapshot; NO_PRICE_POLICY and NOT_FOUND come back as a refused answer, not a failure', async () => {
    const snapshot = {
      snapshot_version: 1,
      rate_basis: 'daily',
      start_on: '2026-12-20',
      end_on: '2026-12-21',
      lines: [{ line_index: 0, model_id: uuid, policy_id: uuid, policy_version: 1, rate_basis: 'daily', rate_paise: 150_000, billable_periods: 2, subtotal_paise: 300_000, late_fee_bp: 10_000, expected_deposit_paise: null }],
      total_paise: 300_000,
      expected_deposit_total_paise: 0,
      policies: [{ policy_id: uuid, version: 1 }],
      preview_hash: sha,
    };
    const problem = (code: string, status: number) => ({ type: 'https://gearlivo.com/problems/x', title: code, status, detail: 'line 1', instance: '/v1/pricing/preview', code, request_id: 'req-1' });
    const http = scriptedHttp([respond(200, snapshot), respond(422, problem('NO_PRICE_POLICY', 422)), respond(404, problem('NOT_FOUND', 404)), respond(403), networkError]);
    const api = createReadApi({ http, session: stubSession() });
    const input: PricingPreview = { start_on: '2026-12-20', end_on: '2026-12-21', rate_basis: 'daily', lines: [{ model_id: uuid }] };
    expect(await api.pricingPreview(input)).toEqual({ kind: 'ok', data: { kind: 'priced', snapshot } });
    expect(http.requests[0]).toMatchObject({ method: 'POST', path: '/v1/pricing/preview', body: input });
    expect(await api.pricingPreview(input)).toEqual({ kind: 'ok', data: { kind: 'refused', code: 'NO_PRICE_POLICY', detail: 'line 1' } });
    expect(await api.pricingPreview(input)).toEqual({ kind: 'ok', data: { kind: 'refused', code: 'NOT_FOUND', detail: 'line 1' } });
    expect((await api.pricingPreview(input)).kind).toBe('forbidden');
    expect((await api.pricingPreview(input)).kind).toBe('offline');
  });
});
