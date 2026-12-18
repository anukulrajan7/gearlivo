import { randomBytes, randomUUID } from 'node:crypto';
import { serve } from '@hono/node-server';
import { Valkey } from 'iovalkey';
import pg from 'pg';
import { buildServerApp } from './compose.ts';
import { parseEnv } from './env.ts';
import { createLogger } from './logger.ts';
import { parseLinkSealKey } from './modules/links/index.ts';
import { createCatalogCommands } from './modules/catalog/index.ts';
import { createActionCommands } from './modules/actions/index.ts';
import { createFinanceCommands } from './modules/finance/index.ts';
import { createDepositCommands } from './modules/deposits/index.ts';
import { createHandoverCommands } from './modules/handover/index.ts';
import { createInspectionCommands } from './modules/inspection/index.ts';
import { createReturnCommands } from './modules/returns/index.ts';
import { createRentalCommands } from './modules/rentals/index.ts';
import { createEvidenceCommands, createS3Storage, prepareBucket } from './modules/evidence/index.ts';
import type { S3Config } from './modules/evidence/index.ts';
import { createCustomerCommands } from './modules/customers/index.ts';
import { createCaptureEmail, createMailpitEmail, parseAuthConfig } from './modules/identity/auth/index.ts';
import { createPostgresMemberships } from './modules/identity/auth/adapters/postgres-memberships.ts';
import { createUnlimitedLimits, newInviteToken } from './modules/workspace/index.ts';

const env = parseEnv(process.env);
const authConfig = parseAuthConfig(process.env);
const logger = createLogger({ level: env.LOG_LEVEL });

const pool = new pg.Pool({ connectionString: env.DATABASE_URL, connectionTimeoutMillis: 5000 });
const valkey = new Valkey(env.VALKEY_URL);
pool.on('error', (error) => {
  logger.error({ error }, 'idle postgres client error');
});

if (env.LINK_SEAL_KEY === undefined) logger.warn({}, 'LINK_SEAL_KEY is not set: secure links are off (no link commands, no link routes)');

const email =
  env.MAIL_SINK === 'mailpit'
    ? createMailpitEmail({ host: env.SMTP_HOST, port: env.SMTP_PORT, from: env.MAIL_FROM })
    : createCaptureEmail();
if (env.MAIL_SINK === 'mailpit') logger.warn({}, 'Sign-in email goes to the Mailpit dev sink: development and e2e only');
else logger.warn({}, 'Sign-in email is captured in memory and never sent: no real EmailPort adapter is wired yet');

const s3: S3Config | undefined =
  env.S3_ENDPOINT && env.S3_BUCKET && env.S3_ACCESS_KEY && env.S3_SECRET_KEY
    ? { endpoint: env.S3_ENDPOINT, publicEndpoint: env.S3_PUBLIC_ENDPOINT, region: env.S3_REGION, bucket: env.S3_BUCKET, accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY, forcePathStyle: env.S3_FORCE_PATH_STYLE }
    : undefined;
if (s3 && env.S3_PREPARE_BUCKET) await prepareBucket(s3, env.WEB_ORIGINS);
if (!s3) logger.warn({}, 'S3_* is not set: evidence upload and download are off');
const evidenceStorage = s3 ? createS3Storage(s3) : undefined;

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
  ...(env.LINK_SEAL_KEY === undefined
    ? {}
    : { links: { sealKey: parseLinkSealKey(env.LINK_SEAL_KEY), baseUrl: env.LINK_BASE_URL, random: { bytes: (length: number) => randomBytes(length) } } }),
  extraCommands: [
    ...createCatalogCommands({ random: { bytes: (length) => randomBytes(length) } }),
    ...createActionCommands(),
    ...createFinanceCommands(),
    ...createRentalCommands(),
    ...createHandoverCommands(),
    // --- deposits (S2-T9) ---
    ...createDepositCommands(),
    // --- return (S2-T8) ---
    ...createReturnCommands(),
    ...createInspectionCommands(),
    ...(evidenceStorage ? createEvidenceCommands(evidenceStorage) : []),
    // --- customers (S2-T1) ---
    ...createCustomerCommands({ pool, random: { bytes: (length) => randomBytes(length) } }),
  ],
  ...(evidenceStorage ? { evidenceStorage } : {}),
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
