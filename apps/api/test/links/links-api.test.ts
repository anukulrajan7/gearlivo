import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { maskEmail } from '@gearlivo/domain';
import { defineLinkCommand } from '../../src/modules/links/index.ts';
import { createLinksHarness, orgA, orgB } from '../support/links-harness.ts';
import type { LinksHarness, Reply, World } from '../support/links-harness.ts';

let h: LinksHarness;
let w: World;
let ipCounter = 0;

// Rate limits are the subject of their own tests below; here they are wide so a test is never slowed or blocked by another's counters.
const wide = { ipPerMinute: 100_000, tokenResolvesPerMinute: 100_000, tokenSubmitsPerMinute: 100_000, otpVerifyAttemptsPerHour: 100_000, ipFailedLookupsPerWindow: 100_000 };

beforeAll(async () => {
  h = await createLinksHarness({ limits: wide });
});

beforeEach(async () => {
  await h.resetLimits();
  h.clockRef.now = new Date();
  w = await h.world(orgA);
});

afterAll(async () => {
  await h.close();
});

const fresh = (): Record<string, string> => ({ 'x-test-ip': `198.51.100.${String((ipCounter += 1) % 250)}` });

function present<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('expected a value');
  return value;
}

function stripIds(reply: Reply): unknown {
  const body = { ...reply.json };
  delete body['request_id'];
  return body;
}

function sharedHeaders(reply: Reply): Record<string, string | null> {
  return Object.fromEntries(['content-type', 'cache-control', 'referrer-policy', 'x-robots-tag', 'content-security-policy', 'retry-after'].map((name) => [name, reply.headers.get(name)]));
}

describe('link.resolve: safe GET (LNK-011)', () => {
  it('LNK-011: 50 shell GETs and 25 resolves, as a prefetcher or an unfurl bot would, change nothing, and the shell holds no token-dependent byte', async () => {
    const issued = await h.issue(w);
    const other = 'A'.repeat(43);
    const shells = await Promise.all(Array.from({ length: 50 }, (_, i) => h.get(`/l/${i % 2 === 0 ? issued.token : other}`)));
    expect(new Set(shells.map((s) => s.status))).toEqual(new Set([200]));
    expect(new Set(shells.map((s) => s.text)).size).toBe(1);
    expect(shells[0]?.text).not.toContain(issued.token);
    expect(shells[0]?.headers.get('content-type')).toContain('text/html');
    for (let i = 0; i < 25; i += 1) expect((await h.resolve(issued.token, fresh())).status).toBe(200);
    const { rows } = await h.db.admin.query<{ use_count: number; revoked_at: Date | null }>('SELECT use_count, revoked_at FROM links.secure_link WHERE link_ref = $1', [issued.linkRef]);
    expect(rows[0]).toMatchObject({ use_count: 0, revoked_at: null });
    expect(await h.count('platform.test_effect')).toBe(0);
    expect((await h.resolve(issued.token, fresh())).json['status']).toBe('valid');
  });

  it('LNK-011: the token is read only from Authorization: Link, never from the URL, a body, another header, or another scheme', async () => {
    const issued = await h.issue(w);
    expect((await h.get(`/link/resolve?token=${issued.token}`, fresh())).status).toBe(404);
    expect((await h.get(`/link/resolve?authorization=${issued.token}`, fresh())).status).toBe(404);
    expect((await h.get('/link/resolve', { ...fresh(), 'x-link-token': issued.token })).status).toBe(404);
    expect((await h.get('/link/resolve', { ...fresh(), authorization: `Bearer ${issued.token}` })).status).toBe(404);
    expect((await h.get('/link/resolve', { ...fresh(), authorization: `link ${issued.token}` })).status).toBe(404);
    expect((await h.post('/link/actions/handover.acknowledge', { command_id: randomUUID(), payload: { token: issued.token } }, fresh())).status).toBe(404);
    expect((await h.resolve(issued.token, fresh())).status).toBe(200);
  });

  async function failureClasses(): Promise<Record<string, string>> {
    const now = h.clockRef.now.getTime();
    const expired = await h.insertLink(w, { created_at: new Date(now - 7_200_000), expires_at: new Date(now - 3_600_000) });
    const revoked = await h.issue(w);
    await h.send('link.revoke', { link_ref: revoked.linkRef });
    const used = await h.insertLink(w);
    await h.db.admin.query('UPDATE links.secure_link SET use_count = 1 WHERE id = $1', [used.linkId]);
    const wrongPurpose = await h.insertLink(w, { purpose: 'issue_report' });
    return {
      expired: expired.token,
      revoked: revoked.token,
      used: used.token,
      unknown: randomBytes(32).toString('base64url'),
      malformed: 'not-a-token',
      wrongPurpose: wrongPurpose.token,
    };
  }

  it('LNK-012: expired, revoked, used, unknown, malformed and wrong-purpose links all give the same 404 LINK_INVALID, and none names the organization', async () => {
    const classes = await failureClasses();
    const replies: Record<string, Reply[]> = {};
    for (const [name, token] of Object.entries(classes)) replies[name] = [await h.resolve(token, fresh()), await h.resolve(token, fresh())];
    const first = replies['expired']?.[0];
    expect(first?.status).toBe(404);
    expect(first?.json).toMatchObject({ code: 'LINK_INVALID', status: 404, instance: '/link/resolve' });
    for (const [name, list] of Object.entries(replies)) {
      for (const reply of list) {
        expect(reply.status, name).toBe(404);
        expect(stripIds(reply), name).toEqual(stripIds(present(first)));
        expect(sharedHeaders(reply), name).toEqual(sharedHeaders(present(first)));
        expect(reply.text, name).not.toMatch(/Acme|Beta|rental|Dell/);
      }
    }
  });

  it('LNK-012: the response time of the six failure classes is the same timing class, within 10 ms', { retry: 2 }, async () => {
    const classes = await failureClasses();
    const timings: Record<string, number[]> = {};
    for (const name of Object.keys(classes)) timings[name] = [];
    // Load only ever adds time, so the cost of a code path is read from the fastest samples; the median of a busy CI machine is noise.
    // Rounds are interleaved across the classes, so a slow moment hits every class alike.
    for (let round = 0; round < 41; round += 1) {
      for (const [name, token] of Object.entries(classes)) {
        const started = performance.now();
        await h.resolve(token, fresh());
        timings[name]?.push(performance.now() - started);
      }
    }
    const floors = Object.values(timings).map((list) => [...list].sort((a, b) => a - b).slice(0, 5).reduce((sum, value) => sum + value, 0) / 5);
    expect(Math.max(...floors) - Math.min(...floors)).toBeLessThan(10);
  });

  it('LNK-012: a link whose scope does not list the operation, and a link of another purpose, answer the submit endpoint with the same LINK_INVALID', async () => {
    const wrongScope = await h.insertLink(w, { scope: { rental_line_id: w.line, recipient_id: w.recipient, operations: ['view'] } });
    const wrongPurpose = await h.insertLink(w, { purpose: 'vendor_upload', scope: { operations: ['upload_evidence'] } });
    const issued = await h.issue(w);
    await h.send('link.revoke', { link_ref: issued.linkRef });
    const replies = await Promise.all([wrongScope, wrongPurpose, issued].map((l) => h.submit(l.token, {}, { headers: fresh() })));
    for (const reply of replies) {
      expect(reply.status).toBe(404);
      expect(stripIds(reply)).toEqual(stripIds(present(replies[0])));
    }
  });

  it('LNK-014: with a code required and no grant the answer holds the organization name, the purpose and a masked contact only; with a grant it holds the purpose view', async () => {
    const issued = await h.issue(w, { requires_otp: true });
    const locked = await h.resolve(issued.token, fresh());
    expect(locked.status).toBe(200);
    expect(locked.json).toEqual({ status: 'otp_required', org: { name: 'Acme Rentals' }, purpose: 'handover_ack', masked_contact: maskEmail(w.email) });
    expect(locked.text).not.toContain(w.email);
    expect(locked.text).not.toContain('Latitude');

    const grant = await h.passOtp(w, issued);
    const open = await h.resolve(issued.token, { ...fresh(), 'x-link-grant': grant });
    expect(open.json).toMatchObject({ status: 'valid', org: { name: 'Acme Rentals' }, purpose: 'handover_ack', uses_remaining: 1, requires_otp: true, code_required_for_actions: false });
    expect(open.json['view']).toEqual({ rental_line_id: w.line, device: { model: expect.stringContaining('Dell Latitude') as unknown, serial_last4: '4821' }, due_on: '2029-01-05', accessories: [], terms_version: null, time_zone: expect.any(String) as unknown });
    expect(open.text).not.toContain(w.serial);
    expect(open.text).not.toContain(w.email);
  });

  it('LNK-015: a forwarded link without a code shows only that handover device, and another operation or another resource through the same token is LINK_INVALID', async () => {
    const mine = await h.issue(w);
    const stranger = await h.world(orgA);
    const theirs = await h.issue(stranger);
    const view = await h.resolve(mine.token, fresh());
    expect(view.json['status']).toBe('valid');
    expect(view.text).not.toContain(stranger.serial.slice(-9));
    expect(view.text).not.toContain(w.email);
    expect(view.text).not.toContain(stranger.email);
    expect(JSON.stringify(view.json['view'])).not.toContain('customer');
    expect(Object.keys(view.json['view'] as object).sort()).toEqual(['accessories', 'device', 'due_on', 'rental_line_id', 'terms_version', 'time_zone']);
    const sideways = await h.insertLink(w, { scope: { rental_line_id: stranger.line, recipient_id: w.recipient, operations: ['acknowledge'] } });
    expect((await h.resolve(sideways.token, fresh())).status).toBe(404);
    const otherOperation = await h.insertLink(w, { scope: { rental_line_id: w.line, recipient_id: w.recipient, operations: ['view_everything'] } });
    expect((await h.submit(otherOperation.token, {}, { headers: fresh() })).status).toBe(404);
    expect((await h.resolve(theirs.token, fresh())).json).toMatchObject({ view: { device: { serial_last4: '4821' } } });
  });

  it('LNK-037: the scoped resource is re-checked on every resolve, so a handover moved to another recipient or removed makes the link invalid', async () => {
    const issued = await h.issue(w);
    expect((await h.resolve(issued.token, fresh())).status).toBe(200);
    const other = await h.world(orgA);
    await h.db.admin.query('UPDATE rental.rental_line SET recipient_id = $2 WHERE id = $1', [w.line, other.recipient]);
    expect((await h.resolve(issued.token, fresh())).status).toBe(404);
  });

  it('LNK-037: a link resolves to its own organization only, and the invalid page never names one', async () => {
    const wb = await h.world(orgB);
    const a = await h.issue(w);
    const b = await h.issue(wb, {}, 'ops-b');
    expect((await h.resolve(a.token, fresh())).json).toMatchObject({ org: { name: 'Acme Rentals' } });
    expect((await h.resolve(b.token, fresh())).json).toMatchObject({ org: { name: 'Beta Hire' } });
    const gone = await h.resolve(randomBytes(32).toString('base64url'), fresh());
    expect(gone.text).not.toMatch(/Acme|Beta/);
  });
});

describe('expiry and revoke (LNK-020, LNK-031, LNK-038)', () => {
  it('LNK-038: a link whose expiry day is 20 Dec in Asia/Kolkata is valid at 23:59:59 IST and invalid at 00:00 IST, though 20 Dec is still the UTC date', async () => {
    h.clockRef.now = new Date('2026-12-19T10:00:00.000Z');
    const issued = await h.issue(w, { expires_on: '2026-12-20' });
    expect(issued.result['expires_at']).toBe('2026-12-20T18:29:59.999Z');
    h.clockRef.now = new Date('2026-12-20T18:29:59.000Z');
    expect((await h.resolve(issued.token, fresh())).status).toBe(200);
    h.clockRef.now = new Date('2026-12-20T18:30:00.000Z');
    expect((await h.resolve(issued.token, fresh())).status).toBe(404);
    expect((await h.submit(issued.token, {}, { headers: fresh() })).status).toBe(404);
  });

  it('LNK-020: a link that expires between the code request and the verify, and one revoked after a grant, answer LINK_INVALID on verify, resolve and submit', async () => {
    const expiring = await h.issue(w, { requires_otp: true, expires_in_hours: 2 });
    await h.requestCode(expiring.token, fresh());
    const code = await h.codeFor(expiring.linkId);
    h.clockRef.now = new Date(h.clockRef.now.getTime() + 3 * 3_600_000);
    expect((await h.verify(expiring.token, code, fresh())).status).toBe(404);
    expect((await h.resolve(expiring.token, fresh())).status).toBe(404);
    expect((await h.submit(expiring.token, {}, { headers: fresh() })).status).toBe(404);

    h.clockRef.now = new Date();
    const revoked = await h.issue(await h.world(orgA), { requires_otp: true });
    const grant = await h.passOtp(w, revoked);
    await h.send('link.revoke', { link_ref: revoked.linkRef });
    expect((await h.verify(revoked.token, '000000', fresh())).status).toBe(404);
    expect((await h.resolve(revoked.token, { ...fresh(), 'x-link-grant': grant })).status).toBe(404);
    expect((await h.submit(revoked.token, {}, { grant, headers: fresh() })).status).toBe(404);
  });

  it('LNK-031: a link revoked while the recipient has the page open answers LINK_INVALID on submit, and nothing is saved', async () => {
    const issued = await h.issue(w);
    expect((await h.resolve(issued.token, fresh())).status).toBe(200);
    await h.send('link.revoke', { link_ref: issued.linkRef });
    const reply = await h.submit(issued.token, { label: 'late' }, { headers: fresh() });
    expect(reply.json).toMatchObject({ code: 'LINK_INVALID' });
    expect(await h.count('platform.test_effect', `label = 'late'`)).toBe(0);
    expect(await h.count('links.secure_link', 'id = $1 AND use_count = 0', [issued.linkId])).toBe(1);
  });
});

describe('OTP step-up (LNK-017 to LNK-021)', () => {
  it('LNK-017: the code email holds the code and the organization name only, goes to the verified email, and the code is 6 digits that work once', async () => {
    const issued = await h.issue(w, { requires_otp: true });
    const requested = await h.requestCode(issued.token, fresh());
    expect(requested.status).toBe(200);
    expect(requested.json).toMatchObject({ masked_contact: maskEmail(w.email), expires_in_seconds: 600 });
    const { rows } = await h.db.admin.query<{ topic: string; payload: Record<string, unknown> }>(`SELECT topic, payload FROM platform.outbox WHERE actor_id = $1`, [issued.linkId]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.topic).toBe('link.otp.email');
    expect(Object.keys(rows[0]?.payload ?? {}).sort()).toEqual(['orgName', 'sealedCode', 'to']);
    expect(rows[0]?.payload['to']).toBe(w.email);
    const code = await h.codeFor(issued.linkId);
    expect(code).toMatch(/^\d{6}$/);
    expect(JSON.stringify(rows[0]?.payload)).not.toContain(code);
    expect((await h.verify(issued.token, code, fresh())).status).toBe(200);
    const again = await h.verify(issued.token, code, fresh());
    expect(again.status).toBe(422);
    expect(again.json).toMatchObject({ code: 'OTP_INVALID' });
  });

  it('LNK-017: a link without a code step answers the code endpoints with LINK_INVALID', async () => {
    const issued = await h.issue(w);
    expect((await h.requestCode(issued.token, fresh())).status).toBe(404);
    expect((await h.verify(issued.token, '123456', fresh())).status).toBe(404);
  });

  it('LNK-017: the 4th code request in an hour is 429 with Retry-After, and the first three succeed', async () => {
    const issued = await h.issue(w, { requires_otp: true });
    const statuses: number[] = [];
    let last: Reply | undefined;
    for (let i = 0; i < 4; i += 1) {
      last = await h.requestCode(issued.token, fresh());
      statuses.push(last.status);
    }
    expect(statuses).toEqual([200, 200, 200, 429]);
    expect(last?.headers.get('retry-after')).toMatch(/^\d+$/);
    expect(last?.json).toMatchObject({ code: 'RATE_LIMITED' });
    expect(await h.count('links.link_audit', `link_id = $1 AND kind = 'rate_limited'`, [issued.linkId])).toBe(1);
  });

  it('LNK-018: the code goes to the contact current verified email and never to an address stored on the link; with none it is LINK_CONTACT_UNAVAILABLE and nothing is sent', async () => {
    const issued = await h.issue(w, { requires_otp: true });
    await h.changeVerifiedEmail(w, 'newaddress@example.test');
    expect((await h.requestCode(issued.token, fresh())).status).toBe(200);
    const sent = await h.db.admin.query<{ payload: { to: string } }>(`SELECT payload FROM platform.outbox WHERE actor_id = $1`, [issued.linkId]);
    expect(sent.rows.map((r) => r.payload.to)).toEqual(['newaddress@example.test']);

    await h.eraseContact(w);
    const none = await h.requestCode(issued.token, fresh());
    expect(none.status).toBe(409);
    expect(none.json).toMatchObject({ code: 'LINK_CONTACT_UNAVAILABLE' });
    expect(await h.count('platform.outbox', 'actor_id = $1', [issued.linkId])).toBe(1);
  });

  it('LNK-019: five wrong codes invalidate the code so even the right one fails; a new code then gives a 15 minute grant stored only as a hash', async () => {
    const issued = await h.issue(w, { requires_otp: true });
    await h.requestCode(issued.token, fresh());
    const right = await h.codeFor(issued.linkId);
    const wrong = right === '000000' ? '111111' : '000000';
    const replies: Reply[] = [];
    for (let i = 0; i < 5; i += 1) replies.push(await h.verify(issued.token, wrong, fresh()));
    replies.push(await h.verify(issued.token, right, fresh()));
    for (const reply of replies) {
      expect(reply.status).toBe(422);
      expect(stripIds(reply)).toEqual(stripIds(present(replies[0])));
    }
    expect(await h.count('links.link_audit', `link_id = $1 AND kind = 'otp_failed'`, [issued.linkId])).toBe(4);
    expect(await h.count('links.link_audit', `link_id = $1 AND kind = 'otp_locked'`, [issued.linkId])).toBe(1);

    const grantStart = h.clockRef.now.getTime();
    await h.requestCode(issued.token, fresh());
    const verified = await h.verify(issued.token, await h.codeFor(issued.linkId, -1), fresh());
    expect(verified.status).toBe(200);
    const grant = String(verified.json['grant']);
    expect(grant).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(new Date(String(verified.json['expires_at'])).getTime() - grantStart).toBe(900_000);
    const dump = (await h.db.admin.query<{ row: string }>(`SELECT t::text AS row FROM links.link_grant t`)).rows.map((r) => r.row).join('\n');
    expect(dump).not.toContain(grant);
    expect(await h.count('links.link_grant', 'link_id = $1', [issued.linkId])).toBe(1);
  });

  it('LNK-019: a grant ends at the link expiry when that is sooner, and does not work on another link', async () => {
    const soon = await h.insertLink(w, { requires_otp: true, expires_at: new Date(h.clockRef.now.getTime() + 600_000) });
    await h.requestCode(soon.token, fresh());
    const verified = await h.verify(soon.token, await h.codeFor(soon.linkId), fresh());
    expect(new Date(String(verified.json['expires_at'])).getTime() - h.clockRef.now.getTime()).toBe(600_000);

    const grant = String(verified.json['grant']);
    const otherWorld = await h.world(orgA);
    const other = await h.issue(otherWorld, { requires_otp: true });
    const crossed = await h.resolve(other.token, { ...fresh(), 'x-link-grant': grant });
    expect(crossed.json['status']).toBe('otp_required');
    expect((await h.submit(other.token, {}, { grant, headers: fresh() })).json).toMatchObject({ code: 'LINK_OTP_REQUIRED' });
    expect((await h.resolve(soon.token, { ...fresh(), 'x-link-grant': grant })).json['status']).toBe('valid');
    h.clockRef.now = new Date(h.clockRef.now.getTime() + 601_000);
    expect((await h.resolve(soon.token, { ...fresh(), 'x-link-grant': grant })).status).toBe(404);
  });

  it('LNK-019: a grant stops working after 15 minutes', async () => {
    const issued = await h.issue(w, { requires_otp: true });
    const grant = await h.passOtp(w, issued);
    h.clockRef.now = new Date(h.clockRef.now.getTime() + 899_000);
    expect((await h.resolve(issued.token, { ...fresh(), 'x-link-grant': grant })).json['status']).toBe('valid');
    h.clockRef.now = new Date(h.clockRef.now.getTime() + 2_000);
    expect((await h.resolve(issued.token, { ...fresh(), 'x-link-grant': grant })).json['status']).toBe('otp_required');
  });

  it('LNK-019: two parallel verifies of the right code produce exactly one grant', async () => {
    const issued = await h.issue(w, { requires_otp: true });
    await h.requestCode(issued.token, fresh());
    const code = await h.codeFor(issued.linkId);
    const replies = await Promise.all([h.verify(issued.token, code, fresh()), h.verify(issued.token, code, fresh())]);
    expect(replies.map((r) => r.status).sort()).toEqual([200, 422]);
    expect(await h.count('links.link_grant', 'link_id = $1', [issued.linkId])).toBe(1);
  });

  it('LNK-019: an expired code is OTP_INVALID, and a new request makes the older code useless', async () => {
    const issued = await h.issue(w, { requires_otp: true });
    await h.requestCode(issued.token, fresh());
    const old = await h.codeFor(issued.linkId);
    await h.requestCode(issued.token, fresh());
    const current = await h.codeFor(issued.linkId, -1);
    expect((await h.verify(issued.token, old === current ? '999999' : old, fresh())).status).toBe(422);
    h.clockRef.now = new Date(h.clockRef.now.getTime() + 601_000);
    expect((await h.verify(issued.token, current, fresh())).json).toMatchObject({ code: 'OTP_INVALID' });
  });

  it('LNK-021: when the verified email changes, an outstanding code and a live grant are dead on the next request', async () => {
    const issued = await h.issue(w, { requires_otp: true });
    const grant = await h.passOtp(w, issued);
    expect((await h.resolve(issued.token, { ...fresh(), 'x-link-grant': grant })).json['status']).toBe('valid');
    await h.requestCode(issued.token, fresh());
    const code = await h.codeFor(issued.linkId, -1);
    await h.changeVerifiedEmail(w, 'moved@example.test');
    expect((await h.resolve(issued.token, { ...fresh(), 'x-link-grant': grant })).json['status']).toBe('otp_required');
    expect((await h.verify(issued.token, code, fresh())).json).toMatchObject({ code: 'OTP_INVALID' });
    await h.requestCode(issued.token, fresh());
    expect((await h.verify(issued.token, await h.codeFor(issued.linkId, -1), fresh())).status).toBe(200);
  });

  it('LNK-016: a link with several uses and no code, opened from three networks in a day, needs a code for its next consuming action and writes one audit event; two networks do not', async () => {
    const multi = await h.insertLink(w, { max_uses: 5 });
    await h.resolve(multi.token, { 'x-test-ip': '10.0.0.1' });
    await h.resolve(multi.token, { 'x-test-ip': '10.0.0.2' });
    expect((await h.submit(multi.token, {}, { headers: { 'x-test-ip': '10.0.0.1' } })).status).toBe(200);
    expect(await h.count('links.link_audit', `link_id = $1 AND kind = 'forwarding_signal'`, [multi.linkId])).toBe(0);

    const third = await h.resolve(multi.token, { 'x-test-ip': '10.0.0.3' });
    expect(third.json).toMatchObject({ status: 'valid', code_required_for_actions: true });
    const blocked = await h.submit(multi.token, {}, { headers: { 'x-test-ip': '10.0.0.1' } });
    expect(blocked.status).toBe(401);
    expect(blocked.json).toMatchObject({ code: 'LINK_OTP_REQUIRED' });
    await h.resolve(multi.token, { 'x-test-ip': '10.0.0.4' });
    expect(await h.count('links.link_audit', `link_id = $1 AND kind = 'forwarding_signal'`, [multi.linkId])).toBe(1);

    expect((await h.requestCode(multi.token, fresh())).status).toBe(200);
    const verified = await h.verify(multi.token, await h.codeFor(multi.linkId), fresh());
    const grant = String(verified.json['grant']);
    expect((await h.submit(multi.token, {}, { grant, headers: fresh() })).status).toBe(200);

    const single = await h.issue(await h.world(orgA));
    for (const ip of ['10.0.1.1', '10.0.1.2', '10.0.1.3', '10.0.1.4']) await h.resolve(single.token, { 'x-test-ip': ip });
    expect((await h.submit(single.token, {}, { headers: fresh() })).status).toBe(200);
  });
});

describe('purpose action envelope (LNK-022 to LNK-029)', () => {
  it('LNK-023: the first failing check decides the answer, in the order rate limit, format, lookup, state, scope, code, validation', async () => {
    const bad = { command_id: 'not-a-uuid' };
    const post = (token: string, headers: Record<string, string> = {}, body: unknown = bad) =>
      h.post('/link/actions/handover.acknowledge', body, { authorization: `Link ${token}`, ...fresh(), ...headers });
    const codes = (r: Reply) => String(r.json['code']);

    expect(codes(await post('malformed', {}, bad))).toBe('LINK_INVALID');
    expect(codes(await post(randomBytes(32).toString('base64url'), {}, bad))).toBe('LINK_INVALID');

    const revoked = await h.issue(w);
    await h.send('link.revoke', { link_ref: revoked.linkRef });
    expect(codes(await post(revoked.token, {}, bad))).toBe('LINK_INVALID');

    const wrongScope = await h.insertLink(w, { scope: { operations: [] } });
    expect(codes(await post(wrongScope.token, {}, bad))).toBe('LINK_INVALID');

    const needsCode = await h.issue(await h.world(orgA), { requires_otp: true });
    expect(codes(await post(needsCode.token, {}, bad))).toBe('LINK_OTP_REQUIRED');

    const valid = await h.issue(await h.world(orgA));
    const invalidPayload = await post(valid.token, {}, bad);
    expect(codes(invalidPayload)).toBe('VALIDATION_FAILED');
    expect(invalidPayload.status).toBe(422);
    expect(codes(await post(valid.token, {}, { command_id: randomUUID(), payload: { unknown_key: 1 } }))).toBe('VALIDATION_FAILED');
    expect((await post(valid.token, {}, { command_id: randomUUID(), payload: {} })).status).toBe(200);
  });

  it('LNK-023: the organization and the resources come from the link, and a body that names an organization or a resource is refused', async () => {
    const issued = await h.issue(w);
    const post = (body: unknown) => h.post('/link/actions/handover.acknowledge', body, { authorization: `Link ${issued.token}`, ...fresh() });
    expect((await post({ command_id: randomUUID(), org_id: orgB, payload: {} })).status).toBe(422);
    expect((await post({ command_id: randomUUID(), payload: { org_id: orgB, rental_line_id: randomUUID() } })).status).toBe(422);
    expect((await post({ command_id: randomUUID(), payload: { label: 'mine' } })).status).toBe(200);
    const { rows } = await h.db.admin.query<{ org_id: string }>(`SELECT org_id FROM platform.test_effect WHERE label = 'mine'`);
    expect(rows.map((r) => r.org_id)).toEqual([orgA]);
  });

  it('LNK-023: an endpoint with an unregistered type, or an operation its purpose does not list, is refused when it is defined', () => {
    const base = { purpose: 'handover_ack' as const, operation: 'acknowledge', consumes: true, schema: z.strictObject({}), effects: () => Promise.resolve({ ok: true as const, value: {} }) };
    expect(() => defineLinkCommand({ ...base, type: 'handover.invent' })).toThrow('not registered as link-api');
    expect(() => defineLinkCommand({ ...base, type: 'link.issue' })).toThrow('not registered as link-api');
    expect(() => defineLinkCommand({ ...base, type: 'handover.acknowledge', operation: 'approve_payment' })).toThrow('no operation');
  });

  it('LNK-024: twenty parallel submits with different command ids on a single-use link commit exactly one, and the link is then used', async () => {
    const issued = await h.issue(w);
    const replies = await Promise.all(Array.from({ length: 20 }, (_, i) => h.submit(issued.token, { label: `p${String(i)}` }, { headers: fresh() })));
    expect(replies.filter((r) => r.status === 200)).toHaveLength(1);
    expect(replies.filter((r) => r.status === 404).every((r) => r.json['code'] === 'LINK_INVALID')).toBe(true);
    expect(replies.filter((r) => r.status !== 200 && r.status !== 404)).toEqual([]);
    expect(await h.count('platform.test_effect', `label LIKE 'p%'`)).toBe(1);
    expect(await h.count('links.secure_link', 'id = $1 AND use_count = 1', [issued.linkId])).toBe(1);
    expect((await h.resolve(issued.token, fresh())).status).toBe(404);
    expect(await h.count('links.link_audit', `link_id = $1 AND kind = 'use_consumed'`, [issued.linkId])).toBe(1);
  });

  it('LNK-025: a payload rejected by a domain rule rolls back, spends no use, and the same link takes a corrected payload', async () => {
    const issued = await h.issue(w);
    const rejected = await h.submit(issued.token, { reject: true }, { headers: fresh() });
    expect(rejected.status).toBe(422);
    expect(rejected.json).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(await h.count('links.secure_link', 'id = $1 AND use_count = 0', [issued.linkId])).toBe(1);
    expect(await h.count('links.link_audit', `link_id = $1 AND kind = 'use_consumed'`, [issued.linkId])).toBe(0);
    expect((await h.submit(issued.token, { label: 'fixed' }, { headers: fresh() })).status).toBe(200);
    expect(await h.count('links.secure_link', 'id = $1 AND use_count = 1', [issued.linkId])).toBe(1);
  });

  it('LNK-026: a retry with the same command id and payload returns the stored result after the link is used; a different payload is IDEMPOTENCY_KEY_REUSED', async () => {
    const issued = await h.issue(w);
    const commandId = randomUUID();
    const first = await h.submit(issued.token, { label: 'once' }, { commandId, headers: fresh() });
    expect(first.status).toBe(200);
    const retry = await h.submit(issued.token, { label: 'once' }, { commandId, headers: fresh() });
    expect(retry.status).toBe(200);
    expect(retry.json).toEqual(first.json);
    expect(await h.count('platform.test_effect', `label = 'once'`)).toBe(1);
    expect(await h.count('links.secure_link', 'id = $1 AND use_count = 1', [issued.linkId])).toBe(1);
    const different = await h.submit(issued.token, { label: 'twice' }, { commandId, headers: fresh() });
    expect(different.status).toBe(422);
    expect(different.json).toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
    expect((await h.submit(issued.token, { label: 'other' }, { headers: fresh() })).status).toBe(404);
  });

  it('LNK-026: parallel retries with one command id commit once', async () => {
    const issued = await h.issue(w);
    const commandId = randomUUID();
    const replies = await Promise.all(Array.from({ length: 6 }, () => h.submit(issued.token, { label: 'same' }, { commandId, headers: fresh() })));
    expect(replies.map((r) => r.status)).toEqual([200, 200, 200, 200, 200, 200]);
    expect(await h.count('platform.test_effect', `label = 'same'`)).toBe(1);
  });

  it('LNK-028: a link cannot call a staff route, and a staff session is not a link', async () => {
    const issued = await h.issue(w);
    const staff = await h.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Link ${issued.token}` }, body: JSON.stringify({ commands: [] }) });
    expect(staff.status).toBe(401);
    const bearer = await h.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${issued.token}` }, body: JSON.stringify({ commands: [] }) });
    expect(bearer.status).toBe(401);
    expect((await h.get('/link/resolve', { ...fresh(), authorization: 'Bearer ops-a' })).status).toBe(404);
    const before = await h.count('links.secure_link');
    await h.app.request('/v1/commands/batch', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Link ${issued.token}` },
      body: JSON.stringify({ commands: [{ type: 'link.revoke', payload: { link_ref: issued.linkRef } }] }),
    });
    expect(await h.count('links.secure_link', 'revoked_at IS NOT NULL AND id = $1', [issued.linkId])).toBe(0);
    expect(await h.count('links.secure_link')).toBe(before);
  });
});

describe('logs and headers (LNK-033, LNK-034)', () => {
  it('LNK-033: a canary token, grant and code appear in no log line, no error response and no queue payload across a full flow, including an unhandled exception', async () => {
    const issued = await h.issue(w, { requires_otp: true });
    const shell = await h.get(`/l/${issued.token}`);
    expect(shell.status).toBe(200);
    await h.resolve(issued.token, fresh());
    await h.requestCode(issued.token, fresh());
    const code = await h.codeFor(issued.linkId);
    await h.verify(issued.token, '000000', fresh());
    const grant = String((await h.verify(issued.token, code, fresh())).json['grant']);
    const exploded = await h.submit(issued.token, { explode: true }, { grant, headers: fresh() });
    expect(exploded.status).toBe(500);
    expect(exploded.json).toMatchObject({ code: 'INTERNAL' });
    await h.submit(issued.token, {}, { grant, headers: fresh() });
    await h.send('link.revoke', { link_ref: issued.linkRef });
    await h.submit(issued.token, {}, { grant, headers: fresh() });

    const logged = JSON.stringify(h.logs.lines);
    for (const secret of [issued.token, grant, code, `Link ${issued.token}`, Buffer.from(issued.token, 'base64url').toString('hex')]) expect(logged).not.toContain(secret);
    expect(logged).toContain('/l/:token');
    expect(exploded.text).not.toContain(issued.token);
    const queued = (await h.db.admin.query<{ payload: unknown }>('SELECT payload FROM platform.outbox')).rows.map((r) => JSON.stringify(r.payload)).join('\n');
    for (const secret of [issued.token, grant, code]) expect(queued).not.toContain(secret);
  });

  it('LNK-034: success, invalid, rate limited, code required and the shell all carry no-store, no-referrer, noindex and a strict CSP', async () => {
    const issued = await h.issue(w, { requires_otp: true });
    const replies: Reply[] = [
      await h.resolve(issued.token, fresh()),
      await h.resolve('malformed', fresh()),
      await h.submit(issued.token, {}, { headers: fresh() }),
      await h.get(`/l/${issued.token}`),
      await h.verify(issued.token, 'abc', fresh()),
    ];
    for (const reply of replies) {
      expect(reply.headers.get('cache-control')).toBe('no-store');
      expect(reply.headers.get('referrer-policy')).toBe('no-referrer');
      expect(reply.headers.get('x-robots-tag')).toBe('noindex');
      expect(reply.headers.get('content-security-policy')).toContain("default-src 'none'");
      expect(reply.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    }
    expect(replies[3]?.headers.get('content-security-policy')).not.toContain('unsafe');
    expect(replies.map((r) => r.status)).toEqual([200, 404, 401, 200, 422]);
  });
});

describe('the production handover.acknowledge endpoint (S2-T7)', () => {
  it('LNK-022: the production endpoint is registered with its purpose, passes the checks, rejects a line with no open handover and spends no use', async () => {
    const { handoverAcknowledgeLink } = await import('../../src/modules/handover/index.ts');
    const real = await createLinksHarness({ limits: wide, actions: [handoverAcknowledgeLink] });
    try {
      const rw = await real.world(orgA);
      const issued = await real.issue(rw);
      const reply = await real.submit(issued.token, { rental_line_id: rw.line, signer_name: 'Priya' });
      expect(reply.status).toBe(409);
      expect(reply.json).toMatchObject({ code: 'INVALID_TRANSITION' });
      expect(await real.count('links.secure_link', 'id = $1 AND use_count = 0 AND revoked_at IS NULL', [issued.linkId])).toBe(1);
      expect((await real.resolve(issued.token)).status).toBe(200);
      const unauthenticated = await real.submit(randomBytes(32).toString('base64url'), {});
      expect(unauthenticated.status).toBe(404);
      expect((await real.submit(issued.token, { surprise: true })).status).toBe(422);
    } finally {
      await real.close();
    }
  });
});
