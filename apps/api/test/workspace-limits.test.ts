import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFixedUsersLimit } from '../src/modules/workspace/index.ts';
import { count, createWorkspaceHarness, problemCode } from './support/workspace-harness.ts';
import type { Member, WorkspaceHarness } from './support/workspace-harness.ts';

let h: WorkspaceHarness;
let orgId: string;
let owner: Member;

beforeAll(async () => {
  h = await createWorkspaceHarness({ limits: createFixedUsersLimit(3) });
  const user = await h.signIn('owner@limit.test');
  const created = await h.createWorkspace(user, 'Limit Hire');
  orgId = created.orgId;
  owner = { user, jwt: created.jwt };
});

afterAll(async () => {
  await h.close();
});

const run = (type: string, payload: unknown, who: Member = owner) => h.staff(who.jwt, orgId, who.user.userId, type, payload);
const inviteIdOf = async (email: string) => String((await h.db.admin.query<{ id: string }>(`SELECT id FROM identity.invite WHERE email = $1 AND revoked_at IS NULL AND accepted_at IS NULL`, [email])).rows[0]?.id);

describe('workspace: plan-limit hook behind a port', () => {
  it('WST-048: with 2 members and 1 pending invite on a 3-user plan another invite is 402 PLAN_LIMIT_REACHED and writes nothing; settings still work', async () => {
    const second = await h.join(owner, orgId, 'second@limit.test', 'operations');
    expect((await run('member.invite', { email: 'pending@limit.test', role: 'technician' })).status).toBe('synced');
    const before = { invites: await count(h.db, 'identity.invite'), outbox: await count(h.db, 'platform.outbox', `topic = 'member.invite.email'`) };
    const refused = await run('member.invite', { email: 'fourth@limit.test', role: 'technician' });
    expect(problemCode(refused)).toBe('PLAN_LIMIT_REACHED');
    expect(refused.status === 'rejected' ? refused.problem.detail : '').toBe('key=users limit=3 used=3');
    expect(await count(h.db, 'identity.invite')).toBe(before.invites);
    expect(await count(h.db, 'platform.outbox', `topic = 'member.invite.email'`)).toBe(before.outbox);
    expect((await run('org.settings.update', { name: 'Limit Hire Ltd' })).status).toBe('synced');
    expect((await run('profile.update', { displayName: 'Second' }, second)).status).toBe('synced');
  });

  it('WST-049: accepting the pending invite succeeds, resending adds nothing, and revoking, removing or leaving each free a seat', async () => {
    const pendingId = await inviteIdOf('pending@limit.test');
    const resend = await run('member.resendInvite', { inviteId: pendingId });
    expect(resend.status).toBe('synced');
    expect(problemCode(await run('member.invite', { email: 'fourth@limit.test', role: 'technician' }))).toBe('PLAN_LIMIT_REACHED');

    const pendingUser = await h.signIn('pending@limit.test');
    const token = (await h.db.admin.query<{ url: string }>(`SELECT payload->>'inviteUrl' AS url FROM platform.outbox WHERE payload->>'to' = 'pending@limit.test' ORDER BY created_at DESC LIMIT 1`)).rows[0]?.url.split('/').pop();
    const accepted = await h.userCommand(await h.mint(pendingUser), pendingUser.userId, 'member.acceptInvite', { token, termsAccepted: true });
    expect(accepted.status, JSON.stringify(accepted)).toBe('synced');
    expect(problemCode(await run('member.invite', { email: 'fourth@limit.test', role: 'technician' }))).toBe('PLAN_LIMIT_REACHED');

    const memberRow = (await h.db.admin.query<{ id: string }>(`SELECT id FROM identity.member WHERE org_id = $1 AND user_id = $2`, [orgId, pendingUser.userId])).rows[0]?.id;
    expect((await run('member.remove', { memberId: memberRow })).status).toBe('synced');
    const afterRemove = await run('member.invite', { email: 'fourth@limit.test', role: 'technician' });
    expect(afterRemove.status).toBe('synced');
    expect((await run('member.revokeInvite', { inviteId: await inviteIdOf('fourth@limit.test') })).status).toBe('synced');
    expect((await run('member.invite', { email: 'fifth@limit.test', role: 'technician' })).status).toBe('synced');

    const leaver = await h.signIn('fifth@limit.test');
    const fifthToken = (await h.db.admin.query<{ url: string }>(`SELECT payload->>'inviteUrl' AS url FROM platform.outbox WHERE payload->>'to' = 'fifth@limit.test' ORDER BY created_at DESC LIMIT 1`)).rows[0]?.url.split('/').pop();
    expect((await h.userCommand(await h.mint(leaver), leaver.userId, 'member.acceptInvite', { token: fifthToken, termsAccepted: true })).status).toBe('synced');
    expect(problemCode(await run('member.invite', { email: 'sixth@limit.test', role: 'technician' }))).toBe('PLAN_LIMIT_REACHED');
    expect((await run('member.leave', {}, { user: leaver, jwt: await h.mint(leaver) })).status).toBe('synced');
    expect((await run('member.invite', { email: 'sixth@limit.test', role: 'technician' })).status).toBe('synced');
  });

  it('WST-049: an invite that has expired no longer holds a seat', async () => {
    await h.db.admin.query(`UPDATE identity.invite SET expires_at = now() - interval '1 day' WHERE email = 'sixth@limit.test'`);
    expect((await run('member.invite', { email: 'seventh@limit.test', role: 'technician' })).status).toBe('synced');
  });
});
