import { randomBytes, randomUUID } from 'node:crypto';
import { serve } from '@hono/node-server';
import { Valkey } from 'iovalkey';
import pg from 'pg';
import { buildServerApp } from './compose.ts';
import { parseEnv } from './env.ts';
import { createLogger } from './logger.ts';
import { createCatalogCommands } from './modules/catalog/index.ts';
import { createCaptureEmail, parseAuthConfig } from './modules/identity/auth/index.ts';
import { createPostgresMemberships } from './modules/identity/auth/adapters/postgres-memberships.ts';
import { createUnlimitedLimits, newInviteToken } from './modules/workspace/index.ts';

const env = parseEnv(process.env);
const authConfig = parseAuthConfig(process.env);
const logger = createLogger({ level: env.LOG_LEVEL });

const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
const valkey = new Valkey(env.VALKEY_URL);
pool.on('error', (error) => {
  logger.error({ error }, 'idle postgres client error');
});

logger.warn({}, 'Sign-in email is captured in memory and never sent: no real EmailPort adapter is wired yet');

const server = buildServerApp({
  pool,
  valkey,
  databaseUrl: env.DATABASE_URL,
  authConfig,
  email: createCaptureEmail(),
  trustProxyHops: env.TRUST_PROXY ? env.TRUST_PROXY_HOPS : 0,
  extraCommands: createCatalogCommands({ random: { bytes: (length) => randomBytes(length) } }),
  memberships: createPostgresMemberships(pool),
  workspace: {
    limits: createUnlimitedLimits(),
    ids: { next: () => randomUUID() },
    newInviteToken,
    inviteLinkBase: process.env['INVITE_LINK_BASE'] ?? 'http://localhost:3000/invite',
  },
  logger,
});

const listener = serve({ fetch: server.app.fetch, port: env.PORT }, (info) => {
  process.stdout.write(`api listening on ${String(info.port)}\n`);
});

let closing = false;
function shutdown(): void {
  if (closing) return;
  closing = true;
  listener.close();
  void Promise.allSettled([server.close(), pool.end(), valkey.quit()]).then(() => {
    process.exit(0);
  });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
