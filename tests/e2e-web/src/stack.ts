import { spawn, spawnSync } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import pg from 'pg';
import { runMigrations } from '@gearlivo/db';
import { composeFile, composeProject, passwords, ports, repoRoot, storage, urls } from './config.ts';

const composeEnv = { ...process.env, POSTGRES_PASSWORD: passwords.postgres, POWERSYNC_REPL_PASSWORD: passwords.powersyncRepl, S3_ACCESS_KEY: storage.accessKey, S3_SECRET_KEY: storage.secretKey };

const storageEnv = {
  S3_ENDPOINT: urls.storage,
  S3_BUCKET: storage.bucket,
  S3_ACCESS_KEY: storage.accessKey,
  S3_SECRET_KEY: storage.secretKey,
  S3_REGION: storage.region,
  S3_FORCE_PATH_STYLE: 'true',
};

function compose(args: readonly string[], options: { allowFailure?: boolean } = {}): string {
  const result = spawnSync('docker', ['compose', '-p', composeProject, '-f', composeFile, ...args], { env: composeEnv, encoding: 'utf8', timeout: 240_000 });
  if (result.status !== 0 && options.allowFailure !== true) throw new Error(`docker compose ${args.join(' ')} failed:\n${result.stderr}`);
  return result.stdout;
}

export async function waitFor(label: string, probe: () => Promise<boolean>, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!(await probe().catch(() => false))) {
    if (Date.now() > deadline) throw new Error(`${label} did not become ready within ${String(timeoutMs)} ms`);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

async function answers(url: string): Promise<boolean> {
  return (await fetch(url)).ok;
}

export interface DataStack {
  readonly startedHere: boolean;
}

// Brings up Postgres, Valkey and Mailpit from infra/docker-compose.yml, migrates as the superuser the way the API and db tests do,
// then sets the role passwords and creates the PowerSync storage database. Every step is safe to repeat on a stack that is already up.
export async function startDataServices(): Promise<DataStack> {
  const startedHere = compose(['ps', '-q', 'postgres']).trim() === '';
  compose(['up', '-d', '--wait', 'postgres', 'valkey', 'mailpit', 'rustfs']);
  await waitFor('Mailpit', () => answers(`${urls.mailpit}/api/v1/info`), 30_000);
  await runMigrations({ connectionString: urls.adminDatabase });
  const admin = new pg.Client({ connectionString: urls.adminDatabase });
  await admin.connect();
  try {
    await admin.query(`ALTER ROLE app_user LOGIN PASSWORD '${passwords.appUser}'`);
    await admin.query(`ALTER ROLE powersync_repl LOGIN PASSWORD '${passwords.powersyncRepl}'`);
    const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', ['gearlivo_powersync']);
    if (existing.rowCount === 0) await admin.query('CREATE DATABASE gearlivo_powersync OWNER powersync_repl');
  } finally {
    await admin.end();
  }
  return { startedHere };
}

export async function startPowerSync(): Promise<void> {
  compose(['up', '-d', 'powersync']);
  await waitFor('PowerSync', () => answers(`${urls.powersync}/probes/liveness`), 120_000);
}

export function stopStack(): void {
  if (process.env['E2E_KEEP_STACK'] === '1') return;
  compose(['down', '-v', '--remove-orphans'], { allowFailure: true });
}

// The API runs from source with tsx against the e2e stack. The invite link base points at the web app, as in production.
export async function startApi(): Promise<ChildProcess | undefined> {
  if (await answers(`${urls.api}/health`).catch(() => false)) return undefined;
  const tsx = createRequire(import.meta.url).resolve('tsx/cli');
  const child = spawn(process.execPath, [tsx, 'src/server.ts'], {
    cwd: path.join(repoRoot, 'apps/api'),
    stdio: ['ignore', 'inherit', 'inherit'],
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: String(ports.api),
      LOG_LEVEL: 'warn',
      DATABASE_URL: urls.appDatabase,
      VALKEY_URL: urls.valkey,
      WEB_ORIGINS: urls.web,
      WEB_COOKIE_SECURE: 'false',
      MAIL_SINK: 'mailpit',
      SMTP_HOST: 'localhost',
      SMTP_PORT: String(ports.smtp),
      AUTH_SECRET: passwords.authSecret,
      AUTH_BASE_URL: urls.api,
      AUTH_LINK_BASE_URL: `${urls.web}/auth/link`,
      INVITE_LINK_BASE: `${urls.web}/invite`,
      ...storageEnv,
      S3_PREPARE_BUCKET: 'true',
      LINK_SEAL_KEY: passwords.linkSealKey,
      LINK_BASE_URL: `${urls.web}/l`,
    },
  });
  await waitFor('the API', () => answers(`${urls.api}/health`), 60_000);
  return child;
}

// --- counter (S2-T18) --- EVD-010, EVD-016: a photo counts only once the worker has read it back from the store and marked it `stored`, so the photo flow needs the worker.
export async function startWorker(): Promise<ChildProcess | undefined> {
  if (await answers(`http://localhost:${String(ports.worker)}/healthz`).catch(() => false)) return undefined;
  const tsx = createRequire(import.meta.url).resolve('tsx/cli');
  const child = spawn(process.execPath, [tsx, 'src/main.ts'], {
    cwd: path.join(repoRoot, 'apps/worker'),
    stdio: ['ignore', 'inherit', 'inherit'],
    env: {
      ...process.env,
      NODE_ENV: 'development',
      PORT: String(ports.worker),
      LOG_LEVEL: 'warn',
      DATABASE_URL: urls.appDatabase,
      MAIL_SINK: 'mailpit',
      SMTP_HOST: 'localhost',
      SMTP_PORT: String(ports.smtp),
      RELAY_POLL_SECONDS: '1',
      LINK_SEAL_KEY: passwords.linkSealKey,
      ...storageEnv,
    },
  });
  await waitFor('the worker', () => answers(`http://localhost:${String(ports.worker)}/healthz`), 60_000);
  return child;
}
