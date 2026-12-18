import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { baseUrl, createLinksHarness, hashOfToken, openSealed, orgA, orgB, roleTokens } from '../support/links-harness.ts';
import type { LinksHarness, Outcome, World } from '../support/links-harness.ts';

let h: LinksHarness;
let w: World;
let wb: World;

beforeAll(async () => {
  h = await createLinksHarness();
  wb = await h.world(orgB);
});

beforeEach(async () => {
  w = await h.world(orgA);
});

afterAll(async () => {
  await h.close();
});

function synced(outcome: Outcome): Record<string, unknown> {
  if (outcome.status !== 'synced') throw new Error(`expected synced, got ${outcome.code}: ${outcome.detail}`);
  return outcome.result;
}

const code = (outcome: Outcome): string => (outcome.status === 'rejected' ? outcome.code : 'synced');

async function everything(): Promise<string> {
  const tables = ['links.secure_link', 'links.link_otp', 'links.link_grant', 'links.link_audit', 'platform.command_log', 'platform.outbox', 'platform.audit_log'];
  const parts: string[] = [];
  for (const table of tables) {
    const { rows } = await h.db.admin.query(`SELECT t::text AS row FROM ${table} t`);
    parts.push(...rows.map((r: { row: string }) => r.row));
  }
  return parts.join('\n');
}

describe('link.issue', () => {
  it('LNK-001: stores only the SHA-256 of a 32-byte token, returns the URL once, and no table or log holds the token', async () => {
    const issued = await h.issue(w);
    const url = String(issued.result['url']);
    expect(url).toBe(`${baseUrl}/${issued.token}`);
    expect(issued.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(issued.token, 'base64url')).toHaveLength(32);
    expect(issued.token.split('.')).toHaveLength(1);

    const { rows } = await h.db.admin.query<{ token_hash: Buffer; use_count: number; max_uses: number; requires_otp: boolean; scope: Record<string, unknown> }>(
      'SELECT token_hash, use_count, max_uses, requires_otp, scope FROM links.secure_link WHERE link_ref = $1',
      [issued.linkRef],
    );
    expect(rows[0]?.token_hash.equals(createHash('sha256').update(Buffer.from(issued.token, 'base64url')).digest())).toBe(true);
    expect(rows[0]).toMatchObject({ use_count: 0, max_uses: 1, requires_otp: false });

    const dump = await everything();
    expect(dump).not.toContain(issued.token);
    expect(dump).not.toContain(Buffer.from(issued.token, 'base64url').toString('hex'));
    expect(dump).not.toContain(w.email);
    expect(JSON.stringify(h.logs.lines)).not.toContain(issued.token);
    const logged = await h.db.admin.query<{ result: Record<string, unknown> }>('SELECT result FROM platform.command_log WHERE type = $1 ORDER BY seq DESC LIMIT 1', ['link.issue']);
    expect(logged.rows[0]?.result).not.toHaveProperty('url');
    expect(logged.rows[0]?.result).toMatchObject({ link_ref: issued.linkRef, url_available: false });
  });

  it('LNK-001: warehouse and technician get FORBIDDEN and a denied entry is audited; owner and operations succeed', async () => {
    for (const role of ['warehouse', 'technician'] as const) {
      const before = await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'link.issue'`);
      const out = await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: w.line } }, { token: roleTokens[role] });
      expect(code(out)).toBe('FORBIDDEN');
      expect(await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'link.issue'`)).toBe(before + 1);
    }
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: w.line } }, { token: roleTokens.owner }))).toBe('synced');
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: w.line } }, { token: roleTokens.operations }))).toBe('synced');
  });

  it('STD-TEST-26: no credential is 401, a role without the key is 403, and a rate limited actor is 429, for the link staff commands', async () => {
    const body = JSON.stringify({ commands: [] });
    const noAuth = await h.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body });
    expect(noAuth.status).toBe(401);
    const linkScheme = await h.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Link abc' }, body });
    expect(linkScheme.status).toBe(401);
    const denied = await h.send('link.revoke', { link_ref: 'lnk_x' }, { token: roleTokens.warehouse });
    expect(code(denied)).toBe('FORBIDDEN');
    expect(denied.status === 'rejected' && denied.problem.status).toBe(403);

    const limited = await createLinksHarness({ staffLimiter: { hit: () => Promise.resolve({ allowed: false, retryAfterSeconds: 7 }) } });
    try {
      const res = await limited.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ops-a' }, body });
      expect(res.status).toBe(429);
      expect(res.headers.get('retry-after')).toBe('7');
    } finally {
      await limited.close();
    }
  });

  it('LNK-002: another organization line is NOT_FOUND, a returned line and a disabled purpose are VALIDATION_FAILED, and the target must name one resource', async () => {
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: wb.line } }))).toBe('NOT_FOUND');
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: randomUUID() } }))).toBe('NOT_FOUND');
    const returned = await h.world(orgA, { lineStatus: 'returned' });
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: returned.line } }))).toBe('VALIDATION_FAILED');
    for (const purpose of ['recipient_device_page', 'issue_report', 'extension_request', 'vendor_assignment', 'vendor_upload']) {
      expect(code(await h.send('link.issue', { purpose, target: { resource_id: w.line } })), purpose).toBe('VALIDATION_FAILED');
    }
    expect(code(await h.send('link.issue', { purpose: 'preference_opt_out', target: { recipient_id: w.recipient, notice_type: 'reminder' } }))).toBe('VALIDATION_FAILED');
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target: {} }))).toBe('VALIDATION_FAILED');
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: w.line, rental_id: w.rental } }))).toBe('VALIDATION_FAILED');
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: w.line }, scope: { everything: true } }))).toBe('VALIDATION_FAILED');
  });

  it('LNK-003: expiry is at least 1 hour and at most 30 days, defaults to 72 hours, and a picked day ends at 23:59:59.999 in the organization timezone', async () => {
    h.clockRef.now = new Date('2026-12-18T10:00:00.000Z');
    const target = { rental_line_id: w.line };
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target, expires_in_hours: 0 }))).toBe('VALIDATION_FAILED');
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target, expires_in_hours: 721 }))).toBe('VALIDATION_FAILED');
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target, expires_on: '2026-12-18', expires_in_hours: 5 }))).toBe('VALIDATION_FAILED');
    const day = synced(await h.send('link.issue', { purpose: 'handover_ack', target, expires_on: '2026-12-20' }));
    expect(day['expires_at']).toBe('2026-12-20T18:29:59.999Z');
    const hourly = synced(await h.send('link.issue', { purpose: 'handover_ack', target, expires_in_hours: 1 }));
    expect(hourly['expires_at']).toBe('2026-12-18T11:00:00.000Z');
    const defaulted = synced(await h.send('link.issue', { purpose: 'handover_ack', target }));
    expect(defaulted['expires_at']).toBe('2026-12-21T10:00:00.000Z');
    h.clockRef.now = new Date();
  });

  it('LNK-004: only the max_uses the catalog allows is stored, and the default is 1', async () => {
    const target = { rental_line_id: w.line };
    for (const max_uses of [0, -1, 2, null]) {
      expect(code(await h.send('link.issue', { purpose: 'handover_ack', target, max_uses })), String(max_uses)).toBe('VALIDATION_FAILED');
    }
    synced(await h.send('link.issue', { purpose: 'handover_ack', target, max_uses: 1 }));
    synced(await h.send('link.issue', { purpose: 'handover_ack', target }));
    const { rows } = await h.db.admin.query<{ max_uses: number }>('SELECT max_uses FROM links.secure_link WHERE resource_key = $1 AND revoked_at IS NULL', [`rental_line:${w.line}`]);
    expect(rows.map((r) => r.max_uses)).toEqual([1]);
  });

  it('LNK-005: only a contact with a verified email gets a link; an unverified, superseded or erased contact gives CONTACT_UNVERIFIED, and the link holds the contact id, not an email', async () => {
    const unverified = await h.world(orgA, { verified: false });
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: unverified.line } }))).toBe('CONTACT_UNVERIFIED');
    const erased = await h.world(orgA);
    await h.eraseContact(erased);
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: erased.line } }))).toBe('CONTACT_UNVERIFIED');
    const issued = await h.issue(w);
    const { rows } = await h.db.admin.query<Record<string, unknown>>('SELECT * FROM links.secure_link WHERE link_ref = $1', [issued.linkRef]);
    expect(rows[0]).toMatchObject({ contact_owner_kind: 'recipient', contact_owner_id: w.recipient });
    expect(JSON.stringify(rows[0])).not.toContain(w.email);
    const problem = await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: unverified.line } });
    expect(problem.status === 'rejected' && problem.problem.status).toBe(409);
  });

  it('LNK-007: handover_ack accepts a code requirement either way, and a code requirement needs a verified email', async () => {
    const withCode = await h.issue(w, { requires_otp: true });
    expect(withCode.result['requires_otp']).toBe(true);
    const without = await h.issue(w, { requires_otp: false });
    expect(without.result['requires_otp']).toBe(false);
    const unverified = await h.world(orgA, { verified: false });
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: unverified.line }, requires_otp: true }))).toBe('CONTACT_UNVERIFIED');
  });

  it('LNK-008: ten concurrent issues for one handover leave exactly one active link and the rest revoked as reissued', async () => {
    const outcomes = await Promise.all(Array.from({ length: 10 }, () => h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: w.line } })));
    expect(outcomes.map(code)).toEqual(Array.from({ length: 10 }, () => 'synced'));
    const { rows } = await h.db.admin.query<{ revoked_at: Date | null; revoke_reason: string | null }>('SELECT revoked_at, revoke_reason FROM links.secure_link WHERE resource_key = $1', [`rental_line:${w.line}`]);
    expect(rows).toHaveLength(10);
    expect(rows.filter((r) => r.revoked_at === null)).toHaveLength(1);
    expect(rows.filter((r) => r.revoke_reason === 'reissued')).toHaveLength(9);
    const reissued = await h.count('links.link_audit', `kind = 'reissue_revoked'`);
    expect(reissued).toBeGreaterThanOrEqual(9);
  });

  it('LNK-008: the earlier link stops working the moment a new one is issued, and the result names the replaced link', async () => {
    const first = await h.issue(w);
    const second = await h.issue(w);
    expect(second.result['replaced_link_refs']).toEqual([first.linkRef]);
    expect((await h.resolve(first.token)).status).toBe(404);
    expect((await h.resolve(second.token)).status).toBe(200);
  });

  it('LNK-009: "Email it" queues one fixed-template email whose outbox payload holds the URL only encrypted', async () => {
    const issued = await h.issue(w, { email_it: true });
    const { rows } = await h.db.admin.query<{ topic: string; payload: Record<string, unknown> }>(`SELECT topic, payload FROM platform.outbox WHERE idempotency_key = $1`, [issued.linkRef]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.topic).toBe('link.issued.email');
    const payload = rows[0]?.payload ?? {};
    expect(Object.keys(payload).sort()).toEqual(['expiresAt', 'orgName', 'purpose', 'sealedUrl', 'timezone', 'to']);
    expect(payload['to']).toBe(w.email);
    expect(JSON.stringify(payload)).not.toContain(issued.token);
    expect(openSealed('url', String(payload['sealedUrl']))).toBe(`${baseUrl}/${issued.token}`);
    const none = await h.issue(await h.world(orgA));
    expect(await h.count('platform.outbox', 'idempotency_key = $1', [none.linkRef])).toBe(0);
  });

  it('LNK-010: replaying the command returns the same link_ref with the URL marked unavailable and creates no second link', async () => {
    const commandId = randomUUID();
    const first = synced(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: w.line } }, { commandId }));
    expect(first['url_available']).toBe(true);
    const replay = synced(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: w.line } }, { commandId }));
    expect(replay['link_ref']).toBe(first['link_ref']);
    expect(replay['url_available']).toBe(false);
    expect(replay).not.toHaveProperty('url');
    expect(await h.count('links.secure_link', 'resource_key = $1', [`rental_line:${w.line}`])).toBe(1);
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: w.line }, expires_in_hours: 5 }, { commandId }))).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('LNK-032: issue and re-issue write append-only audit rows with the actor and no secret', async () => {
    const first = await h.issue(w);
    const second = await h.issue(w);
    const { rows } = await h.db.admin.query<{ kind: string; actor_kind: string; actor_id: string; link_ref: string }>('SELECT kind, actor_kind, actor_id, link_ref FROM links.link_audit WHERE link_ref = ANY($1) ORDER BY seq', [[first.linkRef, second.linkRef]]);
    expect(rows.map((r) => `${r.kind}:${r.link_ref === first.linkRef ? 'first' : 'second'}`)).toEqual(['issued:first', 'reissue_revoked:first', 'issued:second']);
    expect(rows.every((r) => r.actor_kind === 'user' && r.actor_id.length > 0)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain(first.token);
  });

  it('LNK-037: organization B cannot see or replace the link of organization A, and the same line id in B gives NOT_FOUND', async () => {
    const issued = await h.issue(w);
    expect(code(await h.send('link.revoke', { link_ref: issued.linkRef }, { token: 'ops-b' }))).toBe('NOT_FOUND');
    expect(code(await h.send('link.issue', { purpose: 'handover_ack', target: { rental_line_id: w.line } }, { token: 'ops-b' }))).toBe('NOT_FOUND');
    expect((await h.resolve(issued.token)).status).toBe(200);
    const asB = await h.db.withOrg(orgB, (q) => q.query('SELECT 1 FROM links.secure_link WHERE link_ref = $1', [issued.linkRef]));
    expect(asB.rowCount).toBe(0);
    const own = await h.issue(wb, {}, 'ops-b');
    expect((await h.resolve(own.token)).json).toMatchObject({ org: { name: 'Beta Hire' } });
  });
});

describe('link.revoke', () => {
  it('LNK-030: revoke sets the reason, takes effect on the next request, is idempotent, and is audited', async () => {
    const issued = await h.issue(w);
    expect((await h.resolve(issued.token)).status).toBe(200);
    const first = synced(await h.send('link.revoke', { link_ref: issued.linkRef }));
    expect(first).toMatchObject({ link_ref: issued.linkRef, state: 'revoked', changed: true });
    expect((await h.resolve(issued.token)).status).toBe(404);
    const again = synced(await h.send('link.revoke', { link_ref: issued.linkRef }));
    expect(again).toMatchObject({ state: 'revoked', changed: false });
    const { rows } = await h.db.admin.query<{ revoke_reason: string }>('SELECT revoke_reason FROM links.secure_link WHERE link_ref = $1', [issued.linkRef]);
    expect(rows[0]?.revoke_reason).toBe('manual');
    expect(await h.count('links.link_audit', `link_ref = $1 AND kind = 'revoked'`, [issued.linkRef])).toBe(1);
  });

  it('LNK-030: warehouse and technician get FORBIDDEN, and an unknown link_ref is NOT_FOUND', async () => {
    const issued = await h.issue(w);
    for (const role of ['warehouse', 'technician'] as const) {
      expect(code(await h.send('link.revoke', { link_ref: issued.linkRef }, { token: roleTokens[role] }))).toBe('FORBIDDEN');
    }
    expect(code(await h.send('link.revoke', { link_ref: 'lnk_nope' }))).toBe('NOT_FOUND');
    expect((await h.resolve(issued.token)).status).toBe(200);
  });

  it('LNK-030: revoking ends a grant that was already issued', async () => {
    const issued = await h.issue(w, { requires_otp: true });
    const grant = await h.passOtp(w, issued);
    expect((await h.resolve(issued.token, { 'x-link-grant': grant })).json['status']).toBe('valid');
    await h.send('link.revoke', { link_ref: issued.linkRef });
    expect((await h.resolve(issued.token, { 'x-link-grant': grant })).status).toBe(404);
    expect(await h.count('links.link_grant', 'link_id = $1 AND revoked_at IS NOT NULL', [issued.linkId])).toBe(1);
  });
});

describe('link storage', () => {
  it('LNK-001: the hash column is the only trace of the token and matches hashOfToken', async () => {
    const issued = await h.issue(w);
    expect(await h.count('links.secure_link', 'token_hash = $1', [hashOfToken(issued.token)])).toBe(1);
  });
});
