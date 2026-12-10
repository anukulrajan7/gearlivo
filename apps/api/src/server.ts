import { randomBytes } from 'node:crypto';
import { serve } from '@hono/node-server';
import { Valkey } from 'iovalkey';
import pg from 'pg';
import { buildServerApp } from './compose.ts';
import { parseEnv } from './env.ts';
import { createLogger } from './logger.ts';
import { createCaptureEmail, createInMemoryMemberships, parseAuthConfig } from './modules/identity/auth/index.ts';
import { createCatalogCommands } from './modules/catalog/index.ts';
import { commandRegistry } from '@gearlivo/contracts';
import { createCommandBook } from './pipeline/command-book.ts';

const env = parseEnv(process.env);
const authConfig = parseAuthConfig(process.env);
const logger = createLogger({ level: env.LOG_LEVEL });

const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
const valkey = new Valkey(env.VALKEY_URL);
pool.on('error', (error) => {
  logger.error({ error }, 'idle postgres client error');
});

logger.warn({}, 'Sign-in email is captured in memory and never sent: no real EmailPort adapter is wired yet');

// TODO(T4): replace the in-memory membership lookup with the RLS-backed one.
const server = buildServerApp({
  pool,
  valkey,
  databaseUrl: env.DATABASE_URL,
  authConfig,
  email: createCaptureEmail(),
  memberships: createInMemoryMemberships(),
  book: createCommandBook(commandRegistry, createCatalogCommands({ random: { bytes: (length) => randomBytes(length) } })),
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
