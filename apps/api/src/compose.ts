import type { Valkey } from 'iovalkey';
import type pg from 'pg';
import { can, payloadHash } from '@gearlivo/domain';
import type { Clock } from '@gearlivo/domain';
import { createApp } from './app.ts';
import type { Logger } from './logger.ts';
import { createAuthModule } from './modules/identity/auth/index.ts';
import type { AuthConfig, AuthModule, EmailPort, MembershipLookup } from './modules/identity/auth/index.ts';
import type { CommandBook } from './pipeline/command-book.ts';
import type { PipelineDeps } from './pipeline/deps.ts';
import { createValkeyRateLimiter } from './pipeline/rate-limit.ts';

export interface ServerDeps {
  pool: pg.Pool;
  valkey: Valkey;
  databaseUrl: string;
  authConfig: AuthConfig;
  email: EmailPort;
  memberships: MembershipLookup;
  book: CommandBook;
  logger?: Logger;
  clock?: Clock;
  corsOrigins?: readonly string[];
  rateLimits?: PipelineDeps['rateLimits'];
}

export interface ServerApp {
  app: ReturnType<typeof createApp>;
  auth: AuthModule;
  close(): Promise<void>;
}

// The composition root shared by server.ts and the smoke test: wires auth into the pipeline with the real domain can() and payloadHash().
export function buildServerApp(deps: ServerDeps): ServerApp {
  const clock = deps.clock ?? { now: () => new Date() };
  const auth = createAuthModule({ databaseUrl: deps.databaseUrl, valkey: deps.valkey, email: deps.email, memberships: deps.memberships, config: deps.authConfig, clock });
  const pipeline: PipelineDeps = {
    pool: deps.pool,
    authenticator: { authenticate: (request) => auth.authenticate(request) },
    book: deps.book,
    can,
    payloadHash,
    clock,
    rateLimiter: createValkeyRateLimiter(deps.valkey),
    rateLimits: deps.rateLimits,
    corsOrigins: deps.corsOrigins,
  };
  const app = createApp({ ...(deps.logger ? { logger: deps.logger } : {}), pipeline, authRoutes: auth.routes });
  return { app, auth, close: () => auth.close() };
}
