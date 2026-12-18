import type { Context, Hono } from 'hono';
import type { Valkey } from 'iovalkey';
import type pg from 'pg';
import type { Clock } from '@gearlivo/domain';
import type { Logger } from '../../logger.ts';
import type { AppEnv } from '../../pipeline/context.ts';
import type { AnyCommand } from '../../pipeline/define-command.ts';
import type { LinkRuntime } from './access.ts';
import { createLinkIssue } from './commands/issue.ts';
import { linkRevoke } from './commands/revoke.ts';
import { defaultLinkLimits } from './config.ts';
import type { LinksConfig } from './config.ts';
import { deriveLinkKeys } from './crypto.ts';
import type { AnyLinkCommand } from './define-link-command.ts';
import { handoverAcknowledge } from './handover-acknowledge.ts';
import { createValkeyLinkLimiter } from './limiter.ts';
import type { LinkLimiter } from './limiter.ts';
import { createLinkRoutes } from './routes.ts';
import { defaultViewBuilders } from './views.ts';
import type { ViewBuilders } from './views.ts';

export { defaultLinkLimits } from './config.ts';
export type { LinkLimits, LinksConfig } from './config.ts';
export { defineLinkCommand } from './define-link-command.ts';
export type { AnyLinkCommand, LinkEffectContext } from './define-link-command.ts';
export { parseLinkSealKey } from './crypto.ts';
export { defaultViewBuilders } from './views.ts';
export type { ViewBuilder, ViewBuilders } from './views.ts';

export interface LinksModuleDeps {
  pool: pg.Pool;
  valkey: Valkey;
  clock: Clock;
  logger: Logger;
  config: LinksConfig;
  clientIp: (c: Context<AppEnv>) => string | undefined;
  /** Purpose endpoints. Slice 2 ships only the handover.acknowledge stub; owning tasks pass their own. */
  actions?: readonly AnyLinkCommand[];
  views?: ViewBuilders;
  limiter?: LinkLimiter;
}

export interface LinksModule {
  /** Staff commands (link.issue, link.revoke), for the command pipeline. */
  commands: AnyCommand[];
  /** The link-api routes: GET /l/:token (static shell), GET /link/resolve, POST /link/otp/*, POST /link/actions/*. */
  routes: Hono<AppEnv>;
}

export function createLinksModule(deps: LinksModuleDeps): LinksModule {
  const keys = deriveLinkKeys(deps.config.sealKey);
  const limits = { ...defaultLinkLimits, ...deps.config.limits };
  const runtime: LinkRuntime = {
    pool: deps.pool,
    clock: deps.clock,
    limiter: deps.limiter ?? createValkeyLinkLimiter(deps.valkey),
    limits,
    keys,
    random: deps.config.random,
    logger: deps.logger,
    clientIp: deps.clientIp,
  };
  return {
    commands: [createLinkIssue({ random: deps.config.random, keys, baseUrl: deps.config.baseUrl }), linkRevoke],
    routes: createLinkRoutes({ ...runtime, actions: deps.actions ?? [handoverAcknowledge], views: deps.views ?? defaultViewBuilders }),
  };
}
