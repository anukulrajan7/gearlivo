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
