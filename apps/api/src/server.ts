import { randomBytes, randomUUID } from 'node:crypto';
import { serve } from '@hono/node-server';
import { Valkey } from 'iovalkey';
import pg from 'pg';
import { buildServerApp } from './compose.ts';
import { parseEnv } from './env.ts';
import { createLogger } from './logger.ts';
import { createCatalogCommands } from './modules/catalog/index.ts';
import { createActionCommands } from './modules/actions/index.ts';
import { createFinanceCommands } from './modules/finance/index.ts';
import { createCaptureEmail, createMailpitEmail, parseAuthConfig } from './modules/identity/auth/index.ts';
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

const email =
  env.MAIL_SINK === 'mailpit'
    ? createMailpitEmail({ host: env.SMTP_HOST, port: env.SMTP_PORT, from: env.MAIL_FROM })
    : createCaptureEmail();
if (env.MAIL_SINK === 'mailpit') logger.warn({}, 'Sign-in email goes to the Mailpit dev sink: development and e2e only');
else logger.warn({}, 'Sign-in email is captured in memory and never sent: no real EmailPort adapter is wired yet');

const server = buildServerApp({
  pool,
  valkey,
  databaseUrl: env.DATABASE_URL,
  authConfig,
  email,
  corsOrigins: env.WEB_ORIGINS,
  webCookieSecure: env.WEB_COOKIE_SECURE,
  clientConfig: { min_app_version: { android: env.MIN_APP_VERSION_ANDROID, ios: env.MIN_APP_VERSION_IOS, web: env.MIN_APP_VERSION_WEB } },
  trustProxyHops: env.TRUST_PROXY ? env.TRUST_PROXY_HOPS : 0,
  extraCommands: [...createCatalogCommands({ random: { bytes: (length) => randomBytes(length) } }), ...createActionCommands(), ...createFinanceCommands()],
  memberships: createPostgresMemberships(pool),
  workspace: {
    limits: createUnlimitedLimits(),
    ids: { next: () => randomUUID() },
    newInviteToken,
    inviteLinkBase: env.INVITE_LINK_BASE,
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
