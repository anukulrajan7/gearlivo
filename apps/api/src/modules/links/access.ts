import type { Context } from 'hono';
import type pg from 'pg';
import { problemFor } from '@gearlivo/contracts';
import type { ErrorCode } from '@gearlivo/contracts';
import { LINK_PURPOSE_CATALOG } from '@gearlivo/domain';
import type { Clock, LinkPurpose, RandomSource } from '@gearlivo/domain';
import type { Logger } from '../../logger.ts';
import type { AppEnv } from '../../pipeline/context.ts';
import { withOrgTx } from '../../pipeline/db.ts';
import { problemResponse } from '../../problem.ts';
import type { LinkLimits } from './config.ts';
import { networkFingerprint, tokenFingerprint, sameBytes, tokenHashOf } from './crypto.ts';
import type { LinkKeys } from './crypto.ts';
import type { LinkLimiter } from './limiter.ts';
import { currentVerifiedContact, isEnabledPurpose, loadLink, resolveTokenHash, stateOf, writeAudit } from './store.ts';
import type { LinkRow } from './store.ts';

export interface LinkRuntime {
  pool: pg.Pool;
  clock: Clock;
  limiter: LinkLimiter;
  limits: LinkLimits;
  keys: LinkKeys;
  random: RandomSource;
  logger: Logger;
  clientIp: (c: Context<AppEnv>) => string | undefined;
}

export type LinkContext = Context<AppEnv>;
export type Endpoint = 'resolve' | 'otp_request' | 'otp_verify' | 'submit';

export interface AccessOptions {
  endpoint: Endpoint;
  purpose?: LinkPurpose;
  operation?: string;
  /** A consuming submit may be a retry of a use that already committed (LNK-026), so a `used` link passes here and the caller must find the stored result. */
  allowUsed?: boolean;
}

export interface Authorized {
  link: LinkRow;
  orgId: string;
  netKey: string;
  /** True when a valid grant for this link and its current verified contact came with the request. */
  grantValid: boolean;
  /** LNK-016: opened from several networks, so the next consuming action needs a code even though the link was issued without one. */
  elevated: boolean;
  /** requires_otp on the link, or the forwarding elevation. */
  codeRequired: boolean;
}

export type Access = { ok: true; value: Authorized } | { ok: false; response: Response };

const nilUuid = '00000000-0000-0000-0000-000000000000';
const unknownHash = Buffer.alloc(32);
const authorizationForm = /^Link (\S+)$/;
const maxTokenLength = 128;

// LNK-034, SHL-037: every link response, success or failure, carries these.
export function linkResponse(response: Response): Response {
  response.headers.set('cache-control', 'no-store');
  response.headers.set('referrer-policy', 'no-referrer');
  response.headers.set('x-robots-tag', 'noindex');
  response.headers.set('content-security-policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  return response;
}

export function linkProblem(c: LinkContext, code: ErrorCode, options: { detail?: string; retryAfterSeconds?: number } = {}): Response {
  const problem = problemFor(code, { instance: new URL(c.req.url).pathname, requestId: c.get('requestId'), ...(options.detail ? { detail: options.detail } : {}) });
  const headers = options.retryAfterSeconds === undefined ? undefined : new Headers({ 'retry-after': String(options.retryAfterSeconds) });
  return linkResponse(problemResponse(problem, headers));
}

export function limited(c: LinkContext, retryAfterSeconds: number): Response {
  return linkProblem(c, 'RATE_LIMITED', { retryAfterSeconds });
}

export function linkJson(c: LinkContext, body: Record<string, unknown>, status: 200 | 201 = 200): Response {
  return linkResponse(c.json(body, status));
}

// LNK-012: one answer for every kind of invalid link. The failure is counted per network (20 in 10 minutes, LNK-036), never per token.
export async function neutralResponse(runtime: LinkRuntime, c: LinkContext, netKey: string): Promise<Response> {
  try {
    await runtime.limiter.count(`fail:${netKey}`, runtime.limits.ipFailedLookupWindowSeconds);
  } catch (error) {
    runtime.logger.warn({ error }, 'link limiter unavailable');
    return limited(c, 60);
  }
  return linkProblem(c, 'LINK_INVALID');
}

async function checkRateLimits(runtime: LinkRuntime, c: LinkContext, endpoint: Endpoint, netKey: string, raw: string | undefined): Promise<Response | undefined> {
  const { limiter, limits } = runtime;
  try {
    const ip = await limiter.hit(`ip:${netKey}`, limits.ipPerMinute, 60);
    if (!ip.allowed) return limited(c, ip.retryAfterSeconds);
    if ((await limiter.peek(`fail:${netKey}`)) >= limits.ipFailedLookupsPerWindow) return limited(c, limits.ipFailedLookupWindowSeconds);
    if (raw !== undefined) {
      const submit = endpoint === 'submit';
      const token = await limiter.hit(`token:${submit ? 'submit' : 'resolve'}:${tokenFingerprint(runtime.keys, raw)}`, submit ? limits.tokenSubmitsPerMinute : limits.tokenResolvesPerMinute, 60);
      if (!token.allowed) return limited(c, token.retryAfterSeconds);
    }
  } catch (error) {
    // ADR-0008: link endpoints fail closed when Valkey is unavailable.
    runtime.logger.warn({ error }, 'link limiter unavailable');
    return limited(c, 60);
  }
  return undefined;
}

async function grantIsValid(runtime: LinkRuntime, orgId: string, link: LinkRow, header: string | undefined): Promise<boolean> {
  if (header === undefined || link.contactOwnerKind === null || link.contactOwnerId === null) return false;
  const hash = tokenHashOf(header);
  if (!hash) return false;
  const now = runtime.clock.now();
  const contactKind = link.contactOwnerKind;
  const contactId = link.contactOwnerId;
  return withOrgTx(runtime.pool, { orgId, userId: link.id }, async (tx) => {
    const { rows } = await tx.query<{ contact_version_id: string; expires_at: Date; revoked_at: Date | null }>(
      'SELECT contact_version_id, expires_at, revoked_at FROM links.link_grant WHERE org_id = $1 AND link_id = $2 AND grant_hash = $3',
      [orgId, link.id, hash],
    );
    const grant = rows[0];
    if (!grant) return false;
    if (grant.revoked_at !== null || grant.expires_at.getTime() <= now.getTime()) return false;
    // LNK-021: a grant belongs to the contact version it was issued to. A changed verified email ends it with no event to listen for.
    const contact = await currentVerifiedContact(tx, orgId, contactKind, contactId);
    return contact?.versionId === grant.contact_version_id;
  });
}

// LNK-023 checks 1 to 6, in order, stopping at the first failure: rate limits, token format, hash lookup, link state, purpose and scope, code grant.
// Checks 2 to 5 give the same LINK_INVALID. Check 7 (payload) and 8 (consume) belong to the caller.
export async function authorizeLink(runtime: LinkRuntime, c: LinkContext, options: AccessOptions): Promise<Access> {
  const { clock, keys, limits, limiter, pool } = runtime;
  const netKey = networkFingerprint(keys, runtime.clientIp(c));
  const presented = authorizationForm.exec(c.req.header('authorization') ?? '')?.[1];
  const raw = presented !== undefined && presented.length <= maxTokenLength ? presented : undefined;

  const denied = await checkRateLimits(runtime, c, options.endpoint, netKey, raw);
  if (denied) return { ok: false, response: denied };

  const now = clock.now();
  const hash = raw === undefined ? undefined : tokenHashOf(raw);
  const resolved = await resolveTokenHash(pool, hash ?? unknownHash, now);
  // The same two database round trips run for every class of failure, so the timing does not tell an unknown token from a revoked one.
  const orgId = resolved?.orgId ?? nilUuid;
  const link = await withOrgTx(pool, { orgId, userId: resolved?.linkId ?? nilUuid }, (tx) => loadLink(tx, orgId, resolved?.linkId ?? nilUuid));
  const valid =
    hash !== undefined &&
    resolved !== undefined &&
    stateAllowed(resolved.state, options) &&
    link !== undefined &&
    sameBytes(link.tokenHash, hash) &&
    stateAllowed(stateOf(link, now), options) &&
    isEnabledPurpose(link.purpose) &&
    (options.purpose === undefined || options.purpose === link.purpose) &&
    (options.operation === undefined || scopeAllows(link, options.operation));
  if (!valid) return { ok: false, response: await neutralResponse(runtime, c, netKey) };

  let elevated = false;
  try {
    if (!link.requiresOtp && (link.maxUses === null || link.maxUses > 1)) {
      const networks = await limiter.addMember(`nets:${link.id}`, netKey, limits.forwardingWindowSeconds);
      elevated = networks >= limits.forwardingNetworks;
      if (elevated && (await limiter.once(`forwarding:${link.id}`, limits.forwardingWindowSeconds))) {
        await withOrgTx(pool, { orgId, userId: link.id }, (tx) => writeAudit(tx, { orgId, linkId: link.id, linkRef: link.linkRef, kind: 'forwarding_signal', actor: { kind: 'link' }, at: now }));
      }
    }
  } catch (error) {
    runtime.logger.warn({ error }, 'link limiter unavailable');
    return { ok: false, response: limited(c, 60) };
  }

  const codeRequired = link.requiresOtp || elevated;
  const grantValid = codeRequired ? await grantIsValid(runtime, orgId, link, c.req.header('x-link-grant')) : false;
  if (options.endpoint === 'submit' && codeRequired && !grantValid) return { ok: false, response: linkProblem(c, 'LINK_OTP_REQUIRED') };
  return { ok: true, value: { link, orgId, netKey, grantValid, elevated, codeRequired } };
}

function stateAllowed(state: string, options: AccessOptions): boolean {
  return state === 'active' || (options.allowUsed === true && state === 'used');
}

function scopeAllows(link: LinkRow, operation: string): boolean {
  const operations = link.scope['operations'];
  return Array.isArray(operations) && operations.includes(operation) && LINK_PURPOSE_CATALOG[link.purpose].operations.includes(operation);
}
