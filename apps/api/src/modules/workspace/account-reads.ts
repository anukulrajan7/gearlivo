import { createHash } from 'node:crypto';
import { HTTPException } from 'hono/http-exception';
import { createRoute, z } from '@hono/zod-openapi';
import type { OpenAPIHono } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { accountMeSchema, invitePreviewSchema, problemSchema } from '@gearlivo/contracts';
import type { AccountMe, InvitePreview } from '@gearlivo/contracts';
import type pg from 'pg';
import type { Logger } from '../../logger.ts';
import type { AppEnv } from '../../pipeline/context.ts';
import { withOrgTx } from '../../pipeline/db.ts';
import { defaultRateLimits, enforceLimit } from '../../pipeline/rate-limit.ts';
import type { RateLimiter, RateLimits } from '../../pipeline/rate-limit.ts';
import type { AuthenticatedUser } from '../identity/auth/index.ts';
import { hashInviteToken } from './invite-token.ts';

const nilUuid = '00000000-0000-0000-0000-000000000000';

export interface AccountReadDeps {
  pool: pg.Pool;
  authenticateUser: (request: Request) => Promise<AuthenticatedUser | null>;
  clientIp: (c: Context) => string | undefined;
  rateLimiter: RateLimiter;
  rateLimits?: Partial<RateLimits> | undefined;
  logger: Logger;
}

const problemResponses = { default: { description: 'Problem details (RFC 9457)', content: { 'application/problem+json': { schema: problemSchema } } } } as const;

const meRoute = createRoute({
  method: 'get',
  path: '/account/me',
  'x-route-kind': 'user-read',
  responses: { 200: { description: 'The signed-in user, their active memberships and the pending invites for their verified email.', content: { 'application/json': { schema: accountMeSchema } } }, ...problemResponses },
});

const previewRoute = createRoute({
  method: 'get',
  path: '/account/invites/{token}',
  'x-route-kind': 'public-api',
  request: { params: z.object({ token: z.string().max(512) }) },
  responses: { 200: { description: 'The invite card, or the same neutral answer for an unknown, expired, revoked or used token (WSP-012).', content: { 'application/json': { schema: invitePreviewSchema } } }, ...problemResponses },
});

interface UserRow {
  result_id: string;
  result_email: string;
  result_name: string;
  result_email_verified: boolean;
}

interface OrgMemberRow {
  org_name: string;
  member_id: string;
  display_name: string;
  role: AccountMe['memberships'][number]['role'];
  preferred_locale: AccountMe['memberships'][number]['preferredLocale'];
}

interface PendingRow {
  result_invite_id: string;
  result_org_name: string;
  result_role: AccountMe['pendingInvites'][number]['role'];
  result_inviter_name: string | null;
  result_expires_at: Date;
}

async function readAccount(pool: pg.Pool, userId: string): Promise<AccountMe | undefined> {
  const user = (await pool.query<UserRow>('SELECT result_id, result_email, result_name, result_email_verified FROM identity.account_user($1)', [userId])).rows[0];
  if (!user) return undefined;

  // The org and role come from the definer function; the rest is read inside each organization's own tenant transaction, so RLS decides (STD-DB-10).
  const found = await pool.query<{ result_org_id: string }>('SELECT result_org_id FROM identity.find_active_memberships($1, $2)', [userId, nilUuid]);
  const memberships: AccountMe['memberships'] = [];
  for (const { result_org_id: orgId } of found.rows) {
    const row = await withOrgTx(pool, { orgId, userId }, async (tx) => {
      const { rows } = await tx.query<OrgMemberRow>(
        `SELECT (SELECT name FROM identity.organization) AS org_name, id AS member_id, display_name, role, preferred_locale
           FROM identity.member WHERE user_id = $1 AND status = 'active'`,
        [userId],
      );
      return rows[0];
    });
    if (row) memberships.push({ orgId, orgName: row.org_name, role: row.role, memberId: row.member_id, displayName: row.display_name, preferredLocale: row.preferred_locale });
  }

  const pending = await pool.query<PendingRow>('SELECT result_invite_id, result_org_name, result_role, result_inviter_name, result_expires_at FROM identity.account_pending_invites($1)', [userId]);
  return {
    user: { id: user.result_id, email: user.result_email, name: user.result_name, emailVerified: user.result_email_verified },
    memberships,
    pendingInvites: pending.rows.map((row) => ({
      inviteId: row.result_invite_id,
      orgName: row.result_org_name,
      role: row.result_role,
      inviterName: row.result_inviter_name,
      expiresAt: row.result_expires_at.toISOString(),
    })),
  };
}

const invalid: InvitePreview = { valid: false };

let warnedUnknownClientIp = false;

export function registerAccountReadRoutes(app: OpenAPIHono<AppEnv>, deps: AccountReadDeps): void {
  const limits = { ...defaultRateLimits, ...deps.rateLimits };

  app.openapi(meRoute, async (c) => {
    const user = await deps.authenticateUser(c.req.raw);
    if (!user) throw new HTTPException(401);
    await enforceLimit(deps.rateLimiter, 'closed', deps.logger, `user:${user.userId}`, limits.actorPerMinute);
    const account = await readAccount(deps.pool, user.userId);
    if (!account) throw new HTTPException(401);
    return c.json(account, 200, { 'cache-control': 'no-store' });
  });

  // WSP-012: one body for every token that is not a live invite. The token is never logged or stored; only its hash is looked up.
  app.openapi(previewRoute, async (c) => {
    const known = deps.clientIp(c);
    if (known === undefined && !warnedUnknownClientIp) {
      warnedUnknownClientIp = true;
      deps.logger.warn({}, 'invite preview: client address unknown, every caller shares one rate-limit bucket; check TRUST_PROXY and TRUST_PROXY_HOPS');
    }
    const address = known ?? 'unknown';
    const key = `invite-preview:${createHash('sha256').update(address).digest('hex')}`;
    await enforceLimit(deps.rateLimiter, 'closed', deps.logger, key, limits.invitePreviewPerMinute);
    const { token } = c.req.valid('param');
    const { rows } = await deps.pool.query<{ result_org_name: string; result_role: Extract<InvitePreview, { valid: true }>['role']; result_inviter_name: string | null }>(
      'SELECT result_org_name, result_role, result_inviter_name FROM identity.invite_preview($1)',
      [hashInviteToken(token)],
    );
    const row = rows[0];
    const body: InvitePreview = row ? { valid: true, orgName: row.result_org_name, role: row.result_role, inviterName: row.result_inviter_name } : invalid;
    return c.json(body, 200, { 'cache-control': 'no-store' });
  });
}
