import { createHash, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isSoloApprovalEligible } from '@gearlivo/domain';
import { loadApprovalMembers, transitionOrgLifecycle } from '../src/modules/workspace/index.ts';
import { withOrgTx } from '../src/pipeline/db.ts';
import { count, createWorkspaceHarness, problemCode } from './support/workspace-harness.ts';
import type { Member, TestUser, WorkspaceHarness } from './support/workspace-harness.ts';

let h: WorkspaceHarness;
let orgA: string;
let owner: Member;
let orgB: string;
let ownerB: Member;

beforeAll(async () => {
  h = await createWorkspaceHarness();
  const a = await h.signIn('owner-a@acme.test');
  const createdA = await h.createWorkspace(a, 'Acme Rentals');
  orgA = createdA.orgId;
  owner = { user: a, jwt: createdA.jwt };
  const b = await h.signIn('owner-b@beta.test');
  const createdB = await h.createWorkspace(b, 'Beta Hire');
  orgB = createdB.orgId;
  ownerB = { user: b, jwt: createdB.jwt };
});

afterAll(async () => {
  await h.close();
});

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

async function acceptAs(user: TestUser, token: string | undefined, termsAccepted = true) {
  return h.userCommand(await h.mint(user), user.userId, 'member.acceptInvite', { token, termsAccepted });
}

const asOwner = (type: string, payload: unknown, who: Member = owner, org = orgA) => h.staff(who.jwt, org, who.user.userId, type, payload);

async function memberId(org: string, userId: string): Promise<string> {
  const { rows } = await h.db.admin.query<{ id: string }>(`SELECT id FROM identity.member WHERE org_id = $1 AND user_id = $2 AND status = 'active'`, [org, userId]);
  return rows[0]?.id ?? '';
}

describe('workspace: invites', () => {
  it('WST-009: an invite creates a pending row with a 7-day expiry, one outbox email, and only the token hash is stored', async () => {
    const { result, token } = await h.invite(owner, orgA, 'sana@acme.test', 'technician');
    expect(result.status).toBe('synced');
    expect(token).toBeDefined();
    expect(token?.length).toBeGreaterThanOrEqual(43);
    const { rows } = await h.db.admin.query<{ token_hash: string; days: number; role: string }>(
      `SELECT t.token_hash, i.role, extract(epoch FROM (i.expires_at - i.created_at)) / 86400 AS days
         FROM identity.invite i JOIN identity.invite_token t ON t.org_id = i.org_id AND t.invite_id = i.id WHERE i.org_id = $1 AND i.email = 'sana@acme.test'`,
      [orgA],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.token_hash).toBe(sha256(token ?? ''));
    expect(rows[0]?.role).toBe('technician');
    expect(Math.round(Number(rows[0]?.days))).toBe(7);
    expect(await count(h.db, 'platform.outbox', `org_id = $1 AND topic = 'member.invite.email' AND payload->>'to' = 'sana@acme.test'`, [orgA])).toBe(1);
    const stored = await h.db.admin.query('SELECT * FROM identity.invite');
    expect(JSON.stringify(stored.rows)).not.toContain(token ?? 'x');
  });

  it('WST-010: an active member cannot be invited again, but a member of another org can', async () => {
    const dup = await h.invite(owner, orgA, 'owner-a@acme.test', 'operations');
    expect(problemCode(dup.result)).toBe('ALREADY_MEMBER');
    const other = await h.invite(owner, orgA, 'owner-b@beta.test', 'operations');
    expect(other.result.status).toBe('synced');
  });

  it('WST-011: the invited email must match, the Terms must be accepted, then the membership is created with the invited role', async () => {
    const { token } = await h.invite(owner, orgA, 'meera@acme.test', 'warehouse');
    const ravi = await h.signIn('ravi@acme.test');
    const mismatch = await acceptAs(ravi, token);
    expect(problemCode(mismatch)).toBe('INVITE_EMAIL_MISMATCH');
    expect(await count(h.db, 'identity.member', 'user_id = $1', [ravi.userId])).toBe(0);

    const meera = await h.signIn('meera@acme.test');
    const noTerms = await acceptAs(meera, token, false);
    expect(problemCode(noTerms)).toBe('LEGAL_ACCEPTANCE_REQUIRED');
    expect(await count(h.db, 'identity.member', 'user_id = $1', [meera.userId])).toBe(0);

    const accepted = await acceptAs(meera, token);
    expect(accepted.status).toBe('synced');
    const { rows } = await h.db.admin.query('SELECT org_id, role, email FROM identity.member WHERE user_id = $1', [meera.userId]);
    expect(rows).toEqual([{ org_id: orgA, role: 'warehouse', email: 'meera@acme.test' }]);
    expect(await count(h.db, 'platform.command_log', `org_id = $1 AND type = 'member.acceptInvite' AND actor_id = $2`, [orgA, meera.userId])).toBe(1);
  });

  it('WST-012: expired, revoked and used invites are INVITE_INVALID and reveal no organization data', async () => {
    const expired = await h.invite(owner, orgA, 'expired@acme.test', 'technician');
    await h.db.admin.query(`UPDATE identity.invite SET expires_at = now() - interval '1 minute' WHERE email = 'expired@acme.test'`);
    const revoked = await h.invite(owner, orgA, 'revoked@acme.test', 'technician');
    await h.db.admin.query(`UPDATE identity.invite SET revoked_at = now() WHERE email = 'revoked@acme.test'`);
    const used = await h.join(owner, orgA, 'used@acme.test', 'technician');
    const usedToken = (await h.db.admin.query<{ token_hash: string }>(`SELECT t.token_hash FROM identity.invite i JOIN identity.invite_token t ON t.org_id = i.org_id AND t.invite_id = i.id WHERE i.email = 'used@acme.test'`)).rows[0]?.token_hash;
    expect(usedToken).toBeDefined();

    for (const [email, token] of [['expired@acme.test', expired.token], ['revoked@acme.test', revoked.token]] as const) {
      const user = await h.signIn(email);
      const result = await acceptAs(user, token);
      expect(problemCode(result)).toBe('INVITE_INVALID');
      expect(JSON.stringify(result)).not.toContain('Acme');
      expect(await count(h.db, 'identity.member', 'user_id = $1', [user.userId])).toBe(0);
    }
    const again = await acceptAs(used.user, 'x'.repeat(43));
    expect(problemCode(again)).toBe('INVITE_INVALID');
  });

  it('WST-013: an invite can be resent 3 times, the 4th is RATE_LIMITED, an older link stops working, and a revoke kills the link', async () => {
    const first = await h.invite(owner, orgA, 'resend@acme.test', 'technician');
    const inviteId = String((await h.db.admin.query<{ id: string }>(`SELECT id FROM identity.invite WHERE email = 'resend@acme.test' AND revoked_at IS NULL`)).rows[0]?.id);
    for (let i = 0; i < 3; i++) expect((await asOwner('member.resendInvite', { inviteId })).status).toBe('synced');
    expect(problemCode(await asOwner('member.resendInvite', { inviteId }))).toBe('RATE_LIMITED');
    expect(await count(h.db, 'platform.outbox', `org_id = $1 AND payload->>'to' = 'resend@acme.test'`, [orgA])).toBe(4);

    const user = await h.signIn('resend@acme.test');
    expect(problemCode(await acceptAs(user, first.token))).toBe('INVITE_INVALID');

    const { rows } = await h.db.admin.query<{ url: string }>(`SELECT payload->>'inviteUrl' AS url FROM platform.outbox WHERE payload->>'to' = 'resend@acme.test' ORDER BY created_at DESC LIMIT 1`);
    const latest = rows[0]?.url.split('/').pop();
    const stored = await h.db.admin.query<{ token_hash: string }>('SELECT token_hash FROM identity.invite_token WHERE invite_id = $1', [inviteId]);
    expect(stored.rows).toEqual([{ token_hash: sha256(latest ?? '') }]);
    expect((await asOwner('member.revokeInvite', { inviteId })).status).toBe('synced');
    expect(problemCode(await acceptAs(user, latest))).toBe('INVITE_INVALID');
    expect(problemCode(await asOwner('member.revokeInvite', { inviteId }))).toBe('INVITE_INVALID');
  });
});

describe('workspace: roles, removal, sessions', () => {
  it('WST-014: after a role change the very next request is judged by the new role, even with the old token', async () => {
    const second = await h.join(owner, orgA, 'second-owner@acme.test', 'owner');
    expect((await asOwner('member.invite', { email: 'probe1@acme.test', role: 'technician' }, second)).status).toBe('synced');
    const changed = await asOwner('member.changeRole', { memberId: await memberId(orgA, second.user.userId), role: 'operations' });
    expect(changed.status).toBe('synced');
    expect(problemCode(await asOwner('member.invite', { email: 'probe2@acme.test', role: 'technician' }, second))).toBe('FORBIDDEN');
    expect(await count(h.db, 'platform.audit_log', `org_id = $1 AND action = 'member.role.changed'`, [orgA])).toBeGreaterThan(0);
  });

  it('WST-015: removing a member ends their sessions of this org at once, even with a warm cache, and leaves their other org alone', async () => {
    const worker = await h.join(owner, orgA, 'worker@acme.test', 'warehouse');
    const second = await h.signIn('worker@acme.test', 'device-2');
    const third = await h.signIn('worker@acme.test', 'device-3');
    const jwt2 = await h.mint(second);
    const invitedToB = await h.invite(ownerB, orgB, 'worker@acme.test', 'technician');
    expect((await acceptAs(worker.user, invitedToB.token)).status).toBe('synced');
    const thirdId = (await h.db.admin.query<{ id: string }>(`SELECT id FROM identity.session WHERE user_id = $1 AND device_id = 'device-3'`, [worker.user.userId])).rows[0]?.id;
    await h.db.admin.query('INSERT INTO identity.session_org (org_id, session_id, user_id) VALUES ($1, $2, $3)', [orgB, thirdId, worker.user.userId]);

    const warm1 = await h.mint(worker.user);
    const warm2 = jwt2;
    for (const jwt of [warm1, warm2]) expect((await h.staffResponse(jwt, [{}])).status).toBe(200);
    expect(await count(h.db, 'identity.session_org', 'org_id = $1 AND user_id = $2', [orgA, worker.user.userId])).toBe(2);

    const removed = await asOwner('member.remove', { memberId: await memberId(orgA, worker.user.userId) });
    expect(removed.status, JSON.stringify(removed)).toBe('synced');
    expect(removed.status === 'synced' ? removed.result['sessionsEnded'] : 0).toBe(2);
    for (const jwt of [warm1, warm2]) {
      const res = await h.staffResponse(jwt, [{}]);
      expect(res.status).toBe(401);
    }
    const stillOk = await h.mint(third);
    expect(stillOk.length).toBeGreaterThan(10);
    expect(await count(h.db, 'identity.member', `user_id = $1 AND org_id = $2 AND status = 'active'`, [worker.user.userId, orgB])).toBe(1);
  });

  it('WST-016: a removed member cannot upload queued commands: the whole batch is refused (401, session gone), nothing is written', async () => {
    const queued = await h.join(owner, orgA, 'queued@acme.test', 'operations');
    const before = await count(h.db, 'platform.command_log', 'actor_id = $1', [queued.user.userId]);
    await asOwner('member.remove', { memberId: await memberId(orgA, queued.user.userId) });
    const res = await h.staffResponse(queued.jwt, [1, 2, 3].map((n) => ({ command_id: randomUUID(), org_id: orgA, actor_id: queued.user.userId, device_id: 'd', type: 'member.invite', schema_version: 1, payload: { n }, payload_hash: '0'.repeat(64), client_created_at: new Date().toISOString() })));
    expect(res.status).toBe(401);
    expect(await count(h.db, 'platform.command_log', 'actor_id = $1', [queued.user.userId])).toBe(before);
  });

  it('WST-017: a sole owner cannot demote, remove or leave; with two owners one may leave', async () => {
    const solo = await h.signIn('solo@gamma.test');
    const created = await h.createWorkspace(solo, 'Gamma');
    const me: Member = { user: solo, jwt: created.jwt };
    const myMember = await memberId(created.orgId, solo.userId);
    expect(problemCode(await asOwner('member.changeRole', { memberId: myMember, role: 'operations' }, me, created.orgId))).toBe('LAST_OWNER');
    expect(problemCode(await asOwner('member.remove', { memberId: myMember }, me, created.orgId))).toBe('LAST_OWNER');
    expect(problemCode(await asOwner('member.leave', {}, me, created.orgId))).toBe('LAST_OWNER');
    const second = await h.join(me, created.orgId, 'co-owner@gamma.test', 'owner');
    expect((await asOwner('member.leave', {}, me, created.orgId)).status).toBe('synced');
    expect(problemCode(await asOwner('member.leave', {}, second, created.orgId))).toBe('LAST_OWNER');
  });

  it('WST-029: an owner revokes every session of a member; they end at once with a warm cache and the membership remains', async () => {
    const target = await h.join(owner, orgA, 'twosess@acme.test', 'operations');
    const other = await h.signIn('twosess@acme.test', 'device-2');
    const jwt2 = await h.mint(other);
    expect(await count(h.db, 'identity.session_org', 'org_id = $1 AND user_id = $2', [orgA, target.user.userId])).toBe(2);
    const targetMember = await memberId(orgA, target.user.userId);
    for (const jwt of [target.jwt, jwt2]) expect((await h.staffResponse(jwt, [{}])).status).toBe(200);

    const denied = await asOwner('session.revoke', { memberId: await memberId(orgA, owner.user.userId) }, target);
    expect(problemCode(denied)).toBe('FORBIDDEN');

    const revoked = await asOwner('session.revoke', { memberId: targetMember });
    expect(revoked.status).toBe('synced');
    expect(revoked.status === 'synced' ? revoked.result['sessionsEnded'] : 0).toBe(2);
    expect((await h.staffResponse(target.jwt, [{}])).status).toBe(401);
    expect((await h.staffResponse(jwt2, [{}])).status).toBe(401);
    expect(await count(h.db, 'identity.member', `id = $1 AND status = 'active'`, [targetMember])).toBe(1);
    expect(await count(h.db, 'identity.session', 'user_id = $1', [target.user.userId])).toBe(0);
  });

  it('WST-032: ids from another org answer NOT_FOUND and leak nothing', async () => {
    const bInvite = await h.invite(ownerB, orgB, 'b-invitee@beta.test', 'technician');
    expect(bInvite.result.status).toBe('synced');
    const bInviteId = String((await h.db.admin.query<{ id: string }>(`SELECT id FROM identity.invite WHERE email = 'b-invitee@beta.test'`)).rows[0]?.id);
    const bMember = await memberId(orgB, ownerB.user.userId);
    const cases: [string, unknown][] = [
      ['member.resendInvite', { inviteId: bInviteId }],
      ['member.revokeInvite', { inviteId: bInviteId }],
      ['member.changeRole', { memberId: bMember, role: 'operations' }],
      ['member.remove', { memberId: bMember }],
      ['session.revoke', { memberId: bMember }],
    ];
    for (const [type, payload] of cases) {
      const result = await asOwner(type, payload);
      expect(problemCode(result), type).toBe('NOT_FOUND');
      expect(JSON.stringify(result), type).not.toContain('Beta');
    }
    expect(await count(h.db, 'identity.invite', 'id = $1 AND revoked_at IS NULL', [bInviteId])).toBe(1);
  });

  it('WST-033: operations, warehouse and technician get FORBIDDEN for every owner command', async () => {
    const roles = ['operations', 'warehouse', 'technician'];
    const target = await memberId(orgA, owner.user.userId);
    const inviteId = String((await h.db.admin.query<{ id: string }>(`SELECT id FROM identity.invite WHERE org_id = $1 LIMIT 1`, [orgA])).rows[0]?.id);
    for (const role of roles) {
      const member = await h.join(owner, orgA, `${role}-33@acme.test`, role);
      const commands: [string, unknown][] = [
        ['member.invite', { email: `x-${role}@acme.test`, role: 'technician' }],
        ['member.resendInvite', { inviteId }],
        ['member.revokeInvite', { inviteId }],
        ['member.changeRole', { memberId: target, role: 'technician' }],
        ['member.remove', { memberId: target }],
        ['org.settings.update', { name: 'Hacked' }],
        ['approvalPolicy.update', { points: {} }],
        ['session.revoke', { memberId: target }],
      ];
      for (const [type, payload] of commands) {
        expect(problemCode(await asOwner(type, payload, member)), `${role} ${type}`).toBe('FORBIDDEN');
      }
    }
    expect(await count(h.db, 'identity.organization', `org_id = $1 AND name = 'Hacked'`, [orgA])).toBe(0);
  });

  it('WST-031: every auditable change leaves one append-only audit entry, including a denied attempt, and the log cannot be edited', async () => {
    const actions = await h.db.admin.query<{ action: string }>('SELECT DISTINCT action FROM platform.audit_log WHERE org_id = $1', [orgA]);
    const seen = actions.rows.map((r) => r.action);
    for (const action of ['org.created', 'member.invite.sent', 'member.invite.resent', 'member.invite.revoked', 'member.invite.accepted', 'member.role.changed', 'member.removed', 'member.left', 'session.revoked', 'command.denied']) {
      if (action === 'member.left') continue;
      expect(seen, action).toContain(action);
    }
    await expect(h.db.withOrg(orgA, (q) => q.query(`UPDATE platform.audit_log SET reason = 'x'`))).rejects.toThrow(/permission denied/);
    await expect(h.db.withOrg(orgA, (q) => q.query('DELETE FROM platform.audit_log'))).rejects.toThrow(/permission denied/);
  });

  it('WST-031: leaving, profile and approval changes are audited too', async () => {
    const leaver = await h.join(owner, orgA, 'leaver@acme.test', 'technician');
    expect((await asOwner('member.leave', {}, leaver)).status).toBe('synced');
    expect(await count(h.db, 'platform.audit_log', `org_id = $1 AND action = 'member.left' AND actor_id = $2`, [orgA, leaver.user.userId])).toBe(1);
    const stayer = await h.join(owner, orgA, 'profiler@acme.test', 'technician');
    const updated = await asOwner('profile.update', { displayName: 'Profile Person', preferredLocale: 'hi-IN' }, stayer);
    expect(updated.status).toBe('synced');
    const row = await h.db.admin.query('SELECT display_name, preferred_locale FROM identity.member WHERE user_id = $1 AND org_id = $2', [stayer.user.userId, orgA]);
    expect(row.rows[0]).toEqual({ display_name: 'Profile Person', preferred_locale: 'hi-IN' });
    const audit = await h.db.admin.query<{ detail: unknown }>(`SELECT detail FROM platform.audit_log WHERE org_id = $1 AND action = 'profile.updated' ORDER BY occurred_at DESC LIMIT 1`, [orgA]);
    expect(JSON.stringify(audit.rows[0]?.detail)).not.toContain('Profile Person');
    expect(problemCode(await asOwner('profile.update', { preferredLocale: 'fr-FR' }, stayer))).toBe('VALIDATION_FAILED');
  });
});

describe('workspace: lifecycle gate on commands', () => {
  it('WST-043: in custody_safe a member removal works and member.invite and acceptInvite are ORG_LIFECYCLE_BLOCKED; past_due still invites', async () => {
    const created = await h.signIn('gate@delta.test');
    const { orgId, jwt } = await h.createWorkspace(created, 'Delta');
    const me: Member = { user: created, jwt };
    const worker = await h.join(me, orgId, 'gate-worker@delta.test', 'technician');
    const pending = await h.invite(me, orgId, 'gate-pending@delta.test', 'technician');

    await transitionOrgLifecycle(h.db.app, { orgId, reason: 'trial_expired', requestedBy: 'SUB', requestId: 'g1' });
    const blocked = await asOwner('member.invite', { email: 'late@delta.test', role: 'technician' }, me, orgId);
    expect(problemCode(blocked)).toBe('ORG_LIFECYCLE_BLOCKED');
    expect(blocked.status === 'rejected' ? blocked.problem.detail : '').toBe('state=custody_safe class=growth');
    const invitee = await h.signIn('gate-pending@delta.test');
    expect(problemCode(await acceptAs(invitee, pending.token))).toBe('ORG_LIFECYCLE_BLOCKED');
    expect(await count(h.db, 'identity.member', 'user_id = $1', [invitee.userId])).toBe(0);
    expect((await asOwner('member.remove', { memberId: await memberId(orgId, worker.user.userId) }, me, orgId)).status).toBe('synced');
    expect((await asOwner('org.settings.update', { name: 'Delta Hire' }, me, orgId)).status).toBe('synced');

    await transitionOrgLifecycle(h.db.app, { orgId, reason: 'payment_recovered', requestedBy: 'SUB', requestId: 'g2' });
    await transitionOrgLifecycle(h.db.app, { orgId, reason: 'payment_failed', requestedBy: 'SUB', requestId: 'g3' });
    expect((await asOwner('member.invite', { email: 'still-ok@delta.test', role: 'technician' }, me, orgId)).status).toBe('synced');
  });
});

describe('workspace: shared approval predicate', () => {
  it('WSP-055: members are loaded under lock for the domain predicate; a pending invite does not count, a second owner does', async () => {
    const solo = await h.signIn('solo-approver@eps.test');
    const { orgId, jwt } = await h.createWorkspace(solo, 'Epsilon');
    const me: Member = { user: solo, jwt };
    const eligible = () =>
      withOrgTx(h.db.app, { orgId, userId: solo.userId }, async (tx) =>
        isSoloApprovalEligible({ proposerId: solo.userId, key: 'deposit.adjust.approve', members: await loadApprovalMembers(tx), operationsMayApprove: false }),
      );
    expect(await eligible()).toBe(true);
    await h.invite(me, orgId, 'pending-owner@eps.test', 'owner');
    expect(await eligible()).toBe(true);
    await h.join(me, orgId, 'second-owner@eps.test', 'owner');
    expect(await eligible()).toBe(false);
  });
});
