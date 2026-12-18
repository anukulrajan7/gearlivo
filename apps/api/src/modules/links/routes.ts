import { Hono } from 'hono';
import { linkActionEnvelopeSchema, linkOtpVerifySchema } from '@gearlivo/contracts';
import type { CommandEnvelope, ErrorCode } from '@gearlivo/contracts';
import { maskEmail, payloadHash } from '@gearlivo/domain';
import type { AppEnv } from '../../pipeline/context.ts';
import { withOrgTx } from '../../pipeline/db.ts';
import { findLogged, insertLogged, lockCommand, replayOutcome } from '../../pipeline/idempotency.ts';
import { authorizeLink, limited, linkJson, linkProblem, linkResponse, neutralResponse } from './access.ts';
import type { LinkContext, LinkRuntime } from './access.ts';
import type { AnyLinkCommand } from './define-link-command.ts';
import { requestCode, verifyCode } from './otp.ts';
import { consumeUse, currentVerifiedContact, loadOrg, stateOf, writeAudit, writeAuditOnce } from './store.ts';
import type { LinkRow } from './store.ts';
import type { ViewBuilders } from './views.ts';

export interface LinkRoutesDeps extends LinkRuntime {
  actions: readonly AnyLinkCommand[];
  views: ViewBuilders;
}

// SHL-039: the shell GET returns the same static markup for every token and reads nothing: no database, no counter, no token-dependent byte.
// The real bundle is served by the web app (app-shell); this stub keeps the contract testable on the API (LNK-011).
const shellHtml =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>Gearlivo</title></head><body><div id="root"></div></body></html>';
const shellCsp = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

class LinkGone extends Error {}

class ActionRejected extends Error {
  readonly code: ErrorCode;
  readonly detail: string | undefined;

  constructor(code: ErrorCode, detail: string | undefined) {
    super('link action rejected');
    this.code = code;
    this.detail = detail;
  }
}

async function readJson(c: LinkContext): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    return undefined;
  }
}

export function createLinkRoutes(deps: LinkRoutesDeps): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  const { pool, clock, limiter, limits, logger } = deps;

  // An unexpected error answers a generic 500 that still carries the link headers, and logs the request id only (LNK-033).
  const guard = (handler: (c: LinkContext) => Promise<Response>) => async (c: LinkContext): Promise<Response> => {
    try {
      return await handler(c);
    } catch (error) {
      logger.error({ request_id: c.get('requestId'), error }, 'link request failed');
      return linkProblem(c, 'INTERNAL');
    }
  };

  async function perLinkLimit(c: LinkContext, link: LinkRow, orgId: string, key: string, limit: number, windowSeconds: number): Promise<Response | undefined> {
    try {
      const hit = await limiter.hit(key, limit, windowSeconds);
      if (hit.allowed) return undefined;
      await withOrgTx(pool, { orgId, userId: link.id }, (tx) => writeAudit(tx, { orgId, linkId: link.id, linkRef: link.linkRef, kind: 'rate_limited', actor: { kind: 'link' }, at: clock.now() }));
      return limited(c, hit.retryAfterSeconds);
    } catch (error) {
      logger.warn({ error }, 'link limiter unavailable');
      return limited(c, 60);
    }
  }

  app.get('/l/:token', (c) => {
    const response = linkResponse(c.html(shellHtml));
    response.headers.set('content-security-policy', shellCsp);
    return response;
  });

  // link.resolve (LNK-011, LNK-014): a safe GET. It reads the token from the Authorization header and changes nothing but the audit trail.
  app.get(
    '/link/resolve',
    guard(async (c) => {
      const access = await authorizeLink(deps, c, { endpoint: 'resolve' });
      if (!access.ok) return access.response;
      const { link, orgId, netKey, grantValid, codeRequired } = access.value;
      const now = clock.now();

      const outcome = await withOrgTx(pool, { orgId, userId: link.id }, async (tx) => {
        const org = await loadOrg(tx, orgId);
        if (!org) return undefined;
        await writeAuditOnce(tx, { orgId, linkId: link.id, linkRef: link.linkRef, kind: 'resolved', actor: { kind: 'link' }, at: now });
        // LNK-014 hides the view behind the code only for a link issued with one. A forwarding elevation (LNK-016) gates the next consuming action, not the page.
        if (link.requiresOtp && !grantValid) {
          const contact = link.contactOwnerKind !== null && link.contactOwnerId !== null ? await currentVerifiedContact(tx, orgId, link.contactOwnerKind, link.contactOwnerId) : undefined;
          return { status: 'otp_required', org: { name: org.name }, purpose: link.purpose, masked_contact: contact ? maskEmail(contact.email) : null };
        }
        const build = deps.views[link.purpose];
        const view = build ? await build(tx, orgId, link) : null;
        if (view === undefined) return undefined;
        return {
          status: 'valid',
          org: { name: org.name },
          purpose: link.purpose,
          expires_at: link.expiresAt.toISOString(),
          uses_remaining: link.maxUses === null ? null : Math.max(link.maxUses - link.useCount, 0),
          requires_otp: link.requiresOtp,
          code_required_for_actions: codeRequired && !grantValid,
          view,
        };
      });
      return outcome ? linkJson(c, outcome) : neutralResponse(deps, c, netKey);
    }),
  );

  // link.otp.request (LNK-017, LNK-018): 6 digits, 10 minutes, one use, a 30 second cooldown and 3 requests per link per hour.
  app.post(
    '/link/otp/request',
    guard(async (c) => {
      const access = await authorizeLink(deps, c, { endpoint: 'otp_request' });
      if (!access.ok) return access.response;
      const { link, orgId, netKey, codeRequired } = access.value;
      if (!codeRequired) return neutralResponse(deps, c, netKey);

      if (limits.otpCooldownSeconds > 0) {
        const cooling = await perLinkLimit(c, link, orgId, `otp-cooldown:${link.id}`, 1, limits.otpCooldownSeconds);
        if (cooling) return cooling;
      }
      const hourly = await perLinkLimit(c, link, orgId, `otp-request:${link.id}`, limits.otpRequestsPerHour, 3600);
      if (hourly) return hourly;

      const sent = await withOrgTx(pool, { orgId, userId: link.id }, async (tx) => {
        const org = await loadOrg(tx, orgId);
        if (!org) return undefined;
        return requestCode(tx, deps, orgId, link, org.name, clock.now());
      });
      if (!sent) return neutralResponse(deps, c, netKey);
      if (sent.kind === 'contact_unavailable') return linkProblem(c, 'LINK_CONTACT_UNAVAILABLE');
      return linkJson(c, { masked_contact: maskEmail(sent.email), expires_in_seconds: sent.expiresInSeconds, resend_in_seconds: limits.otpCooldownSeconds });
    }),
  );

  // link.otp.verify (LNK-019): a wrong, expired or used code is the same OTP_INVALID. The grant is shown once and stored as a hash.
  app.post(
    '/link/otp/verify',
    guard(async (c) => {
      const access = await authorizeLink(deps, c, { endpoint: 'otp_verify' });
      if (!access.ok) return access.response;
      const { link, orgId, netKey, codeRequired } = access.value;
      if (!codeRequired) return neutralResponse(deps, c, netKey);

      const limitedResponse = await perLinkLimit(c, link, orgId, `otp-verify:${link.id}`, limits.otpVerifyAttemptsPerHour, 3600);
      if (limitedResponse) return limitedResponse;

      const body = linkOtpVerifySchema.safeParse(await readJson(c));
      if (!body.success) return linkProblem(c, 'VALIDATION_FAILED', { detail: 'Invalid fields: code' });

      const verified = await withOrgTx(pool, { orgId, userId: link.id }, (tx) => verifyCode(tx, deps, orgId, link, body.data.code, clock.now()));
      if (verified.kind === 'invalid') return linkProblem(c, 'OTP_INVALID');
      return linkJson(c, { grant: verified.grant, expires_at: verified.expiresAt.toISOString() });
    }),
  );

  // The purpose-action envelope (LNK-022..027). Checks 1 to 6 are authorizeLink; 7 is the payload schema; 8 is consume plus effects in one transaction.
  for (const action of deps.actions) {
    app.post(
      `/link/actions/${action.type}`,
      guard(async (c) => {
        const access = await authorizeLink(deps, c, { endpoint: 'submit', purpose: action.purpose, operation: action.operation, allowUsed: action.consumes });
        if (!access.ok) return access.response;
        const { link, orgId, netKey } = access.value;

        const envelope = linkActionEnvelopeSchema.safeParse(await readJson(c));
        if (!envelope.success) return linkProblem(c, 'VALIDATION_FAILED', { detail: `Invalid fields: ${envelope.error.issues.map((issue) => issue.path.map(String).join('.') || 'body').join(', ')}` });
        const prepared = action.prepare(envelope.data.payload);
        if (!prepared.ok) return linkProblem(c, 'VALIDATION_FAILED', { detail: `Invalid fields: ${prepared.error.map((error) => error.field).join(', ')}` });

        const now = clock.now();
        const logged: CommandEnvelope = {
          command_id: envelope.data.command_id,
          org_id: orgId,
          actor_id: link.id,
          device_id: 'link',
          type: action.type,
          schema_version: 1,
          payload: envelope.data.payload,
          payload_hash: payloadHash(envelope.data.payload),
          client_created_at: now.toISOString(),
        };

        try {
          const result = await withOrgTx(pool, { orgId, userId: link.id }, async (tx) => {
            await lockCommand(tx, orgId, logged.command_id);
            const earlier = await findLogged(tx, logged.command_id);
            if (earlier) return replayOutcome(earlier, logged, link.id);
            if (stateOf(link, now) !== 'active') throw new LinkGone();
            if (action.consumes) {
              if (!(await consumeUse(tx, orgId, link.id, now))) throw new LinkGone();
            } else {
              const fresh = await tx.query('SELECT 1 FROM links.secure_link WHERE org_id = $1 AND id = $2 AND revoked_at IS NULL AND expires_at > $3', [orgId, link.id, now]);
              if (fresh.rowCount !== 1) throw new LinkGone();
            }
            const effect = await prepared.value.effects({ tx, orgId, link, commandId: logged.command_id, clock });
            if (!effect.ok) throw new ActionRejected(effect.error.code, effect.error.detail);
            if (action.consumes) await writeAudit(tx, { orgId, linkId: link.id, linkRef: link.linkRef, kind: 'use_consumed', actor: { kind: 'link' }, commandId: logged.command_id, at: now });
            const stored = { status: 'synced', result: effect.value } as const;
            await insertLogged(tx, logged, stored);
            return stored;
          });
          if (result.status === 'rejected') return linkProblem(c, result.code, result.detail === undefined ? {} : { detail: result.detail });
          return linkJson(c, { status: 'done', result: result.result });
        } catch (error) {
          if (error instanceof LinkGone) return neutralResponse(deps, c, netKey);
          if (error instanceof ActionRejected) return linkProblem(c, error.code, error.detail === undefined ? {} : { detail: error.detail });
          throw error;
        }
      }),
    );
  }

  return app;
}
