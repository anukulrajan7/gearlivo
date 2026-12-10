import type { Valkey } from 'iovalkey';
import type pg from 'pg';
import { can, payloadHash } from '@gearlivo/domain';
import type { Clock } from '@gearlivo/domain';
import { commandRegistry } from '@gearlivo/contracts';
import { createApp } from './app.ts';
import type { Logger } from './logger.ts';
import { createAuthModule } from './modules/identity/auth/index.ts';
import type { AuthConfig, AuthModule, EmailPort, MembershipLookup } from './modules/identity/auth/index.ts';
import { createLiveRoleAuthenticator, createWorkspaceCommands, registerUserCommandRoute } from './modules/workspace/index.ts';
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
  const workspace = deps.workspace ? createWorkspaceCommands({ ...deps.workspace, sessions: auth }) : undefined;
  const book = deps.book ?? createCommandBook(commandRegistry, [...(workspace?.staff ?? []), ...(deps.extraCommands ?? [])]);
  const baseAuthenticator = { authenticate: (request: Request) => auth.authenticate(request) };
  const pipeline: PipelineDeps = {
    pool: deps.pool,
    authenticator: workspace ? createLiveRoleAuthenticator(deps.pool, baseAuthenticator) : baseAuthenticator,
    book,
    can,
    payloadHash,
    clock,
    rateLimiter: createValkeyRateLimiter(deps.valkey),
    rateLimits: deps.rateLimits,
    corsOrigins: deps.corsOrigins,
  };
  const app = createApp({ ...(deps.logger ? { logger: deps.logger } : {}), pipeline, authRoutes: auth.routes });
  if (workspace && deps.workspace) {
    registerUserCommandRoute(app, {
      pool: deps.pool,
      payloadHash,
      clock,
      ids: deps.workspace.ids,
      commands: workspace.user,
      authenticateUser: (request) => auth.authenticateUser(request),
    });
  }
  return { app, auth, close: () => auth.close() };
}
