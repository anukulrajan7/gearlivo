import type { Valkey } from 'iovalkey';
import type pg from 'pg';
import { can, payloadHash } from '@gearlivo/domain';
import type { Clock } from '@gearlivo/domain';
import { commandRegistry } from '@gearlivo/contracts';
import type { ClientConfig } from '@gearlivo/contracts';
import { createApp } from './app.ts';
import { createLogger } from './logger.ts';
import type { Logger } from './logger.ts';
import { registerFinanceReadRoutes, registerInvoicePdfRoute, registerInvoiceReadRoutes } from './modules/finance/index.ts';
import { registerDepositReadRoutes } from './modules/deposits/index.ts';
import { registerRentalCancellationRoute } from './modules/rentals/index.ts';
import { createAuthModule, resolveClientIp } from './modules/identity/auth/index.ts';
import type { AuthConfig, AuthModule, EmailPort, MembershipLookup } from './modules/identity/auth/index.ts';
import { registerEvidenceReadRoute } from './modules/evidence/index.ts';
import type { StoragePort } from './modules/evidence/index.ts';
import { registerContractReadRoute } from './modules/rental/index.ts';
import { registerDueReadRoute } from './modules/returns/index.ts';
import { handoverAcknowledgeLink } from './modules/handover/index.ts';
import { createLinksModule } from './modules/links/index.ts';
import type { LinksConfig } from './modules/links/index.ts';
import { createLiveRoleAuthenticator, createWorkspaceCommands, loadOrgSettings, registerAccountReadRoutes, registerUserCommandRoute } from './modules/workspace/index.ts';
import type { WorkspaceDeps } from './modules/workspace/index.ts';
import { createCommandBook } from './pipeline/command-book.ts';
import type { CommandBook } from './pipeline/command-book.ts';
import type { AnyCommand } from './pipeline/define-command.ts';
import type { PipelineDeps } from './pipeline/deps.ts';
import { createValkeyRateLimiter } from './pipeline/rate-limit.ts';

export interface ServerDeps {
  pool: pg.Pool;
  valkey: Valkey;
  databaseUrl: string;
  authConfig: AuthConfig;
  email: EmailPort;
  memberships: MembershipLookup;
  book?: CommandBook;
  /** Staff commands from other modules (e.g. catalog), added next to the workspace staff commands. */
  extraCommands?: readonly AnyCommand[];
  workspace?: Omit<WorkspaceDeps, 'sessions'>;
  logger?: Logger;
  clock?: Clock;
  corsOrigins?: readonly string[];
  rateLimits?: PipelineDeps['rateLimits'];
  /** Proxies we run in front of the API (TRUST_PROXY). 0 or absent: x-forwarded-for is never trusted (TEL-011). */
  trustProxyHops?: number;
  /** Whether the web session cookie carries Secure. Off only for local development (WEB_COOKIE_SECURE). */
  webCookieSecure?: boolean;
  clientConfig?: ClientConfig;
  /** Object storage for evidence downloads (S2-T4). Absent: the download route is not mounted. */
  evidenceStorage?: StoragePort;
  /** Secure links (S2-T3). Absent: no link commands and no link routes are mounted. */
  links?: LinksConfig;
}

export interface ServerApp {
  app: ReturnType<typeof createApp>;
  auth: AuthModule;
  close(): Promise<void>;
}

// The composition root shared by server.ts and the smoke test: wires auth into the pipeline with the real domain can() and payloadHash().
export function buildServerApp(deps: ServerDeps): ServerApp {
  const clock = deps.clock ?? { now: () => new Date() };
  const logger = deps.logger ?? createLogger();
  const auth = createAuthModule({ databaseUrl: deps.databaseUrl, valkey: deps.valkey, email: deps.email, memberships: deps.memberships, config: deps.authConfig, clock, trustProxyHops: deps.trustProxyHops ?? 0, web: { origins: deps.corsOrigins ?? [], cookieSecure: deps.webCookieSecure ?? true } });
  const workspace = deps.workspace ? createWorkspaceCommands({ ...deps.workspace, sessions: auth }) : undefined;
  const links = deps.links
    ? createLinksModule({ pool: deps.pool, valkey: deps.valkey, clock, logger, config: deps.links, actions: [handoverAcknowledgeLink], clientIp: (c) => resolveClientIp(c, deps.trustProxyHops ?? 0) })
    : undefined;
  const book = deps.book ?? createCommandBook(commandRegistry, [...(workspace?.staff ?? []), ...(links?.commands ?? []), ...(deps.extraCommands ?? [])]);
  const baseAuthenticator = { authenticate: (request: Request) => auth.authenticate(request) };
  const pipeline: PipelineDeps = {
    pool: deps.pool,
    authenticator: workspace ? createLiveRoleAuthenticator(deps.pool, baseAuthenticator) : baseAuthenticator,
    book,
    can,
    orgSettings: (_orgId, tx) => loadOrgSettings(tx),
    payloadHash,
    clock,
    rateLimiter: createValkeyRateLimiter(deps.valkey),
    rateLimits: deps.rateLimits,
    corsOrigins: deps.corsOrigins,
  };
  const app = createApp({ logger, pipeline, authRoutes: auth.routes, ...(links ? { linkRoutes: links.routes } : {}), ...(deps.clientConfig ? { clientConfig: deps.clientConfig } : {}) });
  // --- rental-finance (S2-T2) ---
  registerFinanceReadRoutes(app, pipeline, logger);
  // --- draft invoices (S3-T2) ---
  registerInvoiceReadRoutes(app, pipeline);
  if (deps.evidenceStorage) registerInvoicePdfRoute(app, { pool: deps.pool, storage: deps.evidenceStorage, clock, can });
  // --- deposits (S2-T9) ---
  registerDepositReadRoutes(app, pipeline, logger);
  // --- rentals (S2-T16): the pending cancellation of one rental, GP-S05 ---
  registerRentalCancellationRoute(app, pipeline);
  if (deps.evidenceStorage) registerEvidenceReadRoute(app, { pool: deps.pool, storage: deps.evidenceStorage, clock, can });
  // --- contract PDF (S2-T10): same object store as evidence ---
  if (deps.evidenceStorage) registerContractReadRoute(app, { pool: deps.pool, storage: deps.evidenceStorage, clock, can });
  // --- return (S2-T8): the due list, computed at read time (GP-051) ---
  registerDueReadRoute(app, pipeline);
  if (workspace && deps.workspace) {
    registerUserCommandRoute(app, {
      pool: deps.pool,
      payloadHash,
      clock,
      ids: deps.workspace.ids,
      commands: workspace.user,
      authenticateUser: (request) => auth.authenticateUser(request),
      rateLimiter: pipeline.rateLimiter,
      rateLimits: deps.rateLimits,
      logger,
    });
    registerAccountReadRoutes(app, {
      pool: deps.pool,
      authenticateUser: (request) => auth.authenticateUser(request),
      clientIp: (c) => resolveClientIp(c, deps.trustProxyHops ?? 0),
      rateLimiter: pipeline.rateLimiter,
      rateLimits: deps.rateLimits,
      logger,
    });
  }
  return { app, auth, close: () => auth.close() };
}
