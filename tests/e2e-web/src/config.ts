import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const repoRoot = path.resolve(here, '../../..');
export const composeFile = path.join(repoRoot, 'infra/docker-compose.yml');

// The compose project name keeps the e2e containers and volume apart from a developer's own `gearlivo` stack.
export const composeProject = 'gearlivo-e2e';

// Another project's dev server may hold 5173, and a server that is already up is reused, so the run would test the wrong app.
const webPort = Number(process.env['E2E_WEB_PORT'] ?? 5173);

export const ports = { api: 3000, worker: 3100, rustfs: 19000, web: webPort, postgres: 15432, valkey: 16379, powersync: 18080, mailpit: 18025, smtp: 11025, ready: 3999 } as const;

// Local-only values for a throwaway stack that is removed at the end of the run. Never use them anywhere else.
export const passwords = {
  postgres: process.env['E2E_POSTGRES_PASSWORD'] ?? 'e2e-postgres-password',
  appUser: process.env['E2E_APP_PASSWORD'] ?? 'e2e-app-user-password',
  powersyncRepl: process.env['E2E_POWERSYNC_PASSWORD'] ?? 'e2e-powersync-password',
  authSecret: 'e2e-only-auth-secret-0123456789abcdef0123456789',
  // --- link (S2-T19) --- 32 bytes, base64: the API seals link secrets and the worker opens them with the same key.
  linkSealKey: 'ZTJlLW9ubHktbGluay1zZWFsLWtleS0zMi1ieXRlcyE=',
} as const;

// --- counter (S2-T18) --- the object store the evidence photos go to (dev and e2e only).
export const storage = { bucket: 'gearlivo-e2e-evidence', accessKey: 'e2e-access-key', secretKey: 'e2e-secret-key-0123456789', region: 'us-east-1' } as const;

export const urls = {
  web: `http://localhost:${String(ports.web)}`,
  api: `http://localhost:${String(ports.api)}`,
  mailpit: `http://localhost:${String(ports.mailpit)}`,
  powersync: `http://localhost:${String(ports.powersync)}`,
  ready: `http://localhost:${String(ports.ready)}`,
  adminDatabase: `postgres://postgres:${passwords.postgres}@localhost:${String(ports.postgres)}/gearlivo`,
  appDatabase: `postgres://app_user:${passwords.appUser}@localhost:${String(ports.postgres)}/gearlivo`,
  valkey: `redis://localhost:${String(ports.valkey)}`,
  storage: `http://localhost:${String(ports.rustfs)}`,
} as const;

export const dockerDownMessage = 'Docker is not running, so the web e2e suite is skipped. Start Docker Desktop and run `pnpm --filter @gearlivo/e2e-web-tests e2e` again.';
