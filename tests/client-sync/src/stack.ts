import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { serve } from '@hono/node-server';
import { GenericContainer, Network, Wait } from 'testcontainers';
import type { StartedTestContainer } from 'testcontainers';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { Valkey } from 'iovalkey';
import pg from 'pg';
import { commandRegistry } from '@gearlivo/contracts';
import { runMigrations } from '@gearlivo/db';
import { buildServerApp } from '../../../apps/api/src/compose.ts';
import { createLogger } from '../../../apps/api/src/logger.ts';
import { createCatalogCommands } from '../../../apps/api/src/modules/catalog/index.ts';
import { createAuthConfig, createMailpitEmail } from '../../../apps/api/src/modules/identity/auth/index.ts';
import { createPostgresMemberships } from '../../../apps/api/src/modules/identity/auth/adapters/postgres-memberships.ts';
import { createWorkspaceCommands, createUnlimitedLimits, newInviteToken } from '../../../apps/api/src/modules/workspace/index.ts';
import { createCommandBook } from '../../../apps/api/src/pipeline/command-book.ts';
import type { AnyCommand } from '../../../apps/api/src/pipeline/define-command.ts';
import { fixtureCommands } from '../../../apps/api/test/support/fixture-commands.ts';

export const offlineFixtureType = 'test.effect.offline';

export interface StackInfo {
  readonly adminUrl: string;
  readonly apiUrl: string;
  readonly powersyncUrl: string;
  readonly mailpitUrl: string;
}

export interface Stack extends StackInfo {
  stop(): Promise<void>;
}

const powersyncImage = 'journeyapps/powersync-service:1.29.1';
const valkeyImage = 'valkey/valkey:8';
const mailpitImage = 'axllent/mailpit:v1.21';
const issuerUrl = 'http://localhost:3000';

export function dockerIsUp(): boolean {
  try {
    execFileSync('docker', ['info', '--format', '{{.ServerVersion}}'], { stdio: 'ignore', timeout: 15_000 });
    return true;
  } catch {
    return false;
  }
}

function withCredentials(url: string, user: string, password: string): string {
  const parsed = new URL(url);
  parsed.username = user;
  parsed.password = password;
  return parsed.toString();
}

function powerSyncConfig(input: { replPassword: string; keys: readonly unknown[] }): string {
  const connection = (database: string): string => `postgresql://powersync_repl:${input.replPassword}@pg:5432/${database}`;
  return JSON.stringify({
    replication: { connections: [{ type: 'postgresql', uri: connection('test'), sslmode: 'disable' }] },
    storage: { type: 'postgresql', uri: connection('gearlivo_powersync'), sslmode: 'disable' },
    port: 8080,
    sync_config: { path: '/config/sync-config.yaml' },
    client_auth: { jwks: { keys: input.keys }, audience: [issuerUrl] },
    telemetry: { disable_telemetry_sharing: true },
  });
}

async function createFixtureTable(admin: pg.Pool): Promise<void> {
  await admin.query(`
    CREATE TABLE platform.test_effect (
      org_id uuid NOT NULL,
      id uuid NOT NULL DEFAULT gen_random_uuid(),
      seq bigint GENERATED ALWAYS AS IDENTITY,
      label text NOT NULL,
      PRIMARY KEY (org_id, id)
    );
    ALTER TABLE platform.test_effect ENABLE ROW LEVEL SECURITY;
    ALTER TABLE platform.test_effect FORCE ROW LEVEL SECURITY;
    CREATE POLICY tenant_isolation ON platform.test_effect FOR ALL TO app_user
      USING (org_id = nullif(current_setting('app.org_id', true), '')::uuid)
      WITH CHECK (org_id = nullif(current_setting('app.org_id', true), '')::uuid);
    GRANT SELECT, INSERT ON platform.test_effect TO app_user;
  `);
}

export async function startStack(syncConfig: string): Promise<Stack> {
  const appPassword = randomBytes(24).toString('hex');
  const replPassword = randomBytes(24).toString('hex');
  const network = await new Network().start();

  const [postgres, valkeyBox, mailpit] = await Promise.all([
    new PostgreSqlContainer('postgres:17')
      .withNetwork(network)
      .withNetworkAliases('pg')
      .withCommand(['postgres', '-c', 'wal_level=logical', '-c', 'max_wal_senders=10', '-c', 'max_replication_slots=10'])
      .start(),
    new GenericContainer(valkeyImage).withExposedPorts(6379).withWaitStrategy(Wait.forLogMessage(/Ready to accept connections/)).start(),
    new GenericContainer(mailpitImage).withExposedPorts(1025, 8025).withWaitStrategy(Wait.forListeningPorts()).start(),
  ]);

  const adminUrl = postgres.getConnectionUri();
  await runMigrations({ connectionString: adminUrl });
  const admin = new pg.Pool({ connectionString: adminUrl, max: 2 });
  await admin.query(`ALTER ROLE app_user LOGIN PASSWORD '${appPassword}'`);
  await admin.query(`ALTER ROLE powersync_repl LOGIN PASSWORD '${replPassword}'`);
  await admin.query('CREATE DATABASE gearlivo_powersync OWNER powersync_repl');
  await createFixtureTable(admin);

  const appPool = new pg.Pool({ connectionString: withCredentials(adminUrl, 'app_user', appPassword), max: 12 });
  const valkey = new Valkey(`redis://${valkeyBox.getHost()}:${String(valkeyBox.getMappedPort(6379))}`);
  const workspaceDeps = { limits: createUnlimitedLimits(), ids: { next: () => randomUUID() }, newInviteToken, inviteLinkBase: 'http://localhost:5173/invite' };
  const catalog = createCatalogCommands({ random: { bytes: (length) => randomBytes(length) } });
  const offline = fixtureCommands.find((command) => command.type === offlineFixtureType);
  if (!offline) throw new Error('The offline fixture command is missing');

  // The book is filled after the server exists: the workspace commands need the auth module that buildServerApp creates.
  const book = new Map<string, AnyCommand>();
  const server = buildServerApp({
    pool: appPool,
    valkey,
    databaseUrl: withCredentials(adminUrl, 'app_user', appPassword),
    authConfig: createAuthConfig({ secret: randomBytes(32).toString('hex'), baseUrl: issuerUrl, linkBaseUrl: 'http://localhost:5173/auth/link' }),
    email: createMailpitEmail({ host: mailpit.getHost(), port: mailpit.getMappedPort(1025), from: 'no-reply@gearlivo.test' }),
    memberships: createPostgresMemberships(appPool),
    book,
    workspace: workspaceDeps,
    logger: createLogger({ level: 'error' }),
  });
  const workspace = createWorkspaceCommands({ ...workspaceDeps, sessions: server.auth });
  const filled = createCommandBook({ ...commandRegistry, [offlineFixtureType]: 'offline-capable' }, [...workspace.staff, ...catalog, offline]);
  for (const [type, command] of filled) book.set(type, command);

  const listener = serve({ fetch: server.app.fetch, port: 0, hostname: '127.0.0.1' });
  await new Promise<void>((resolve) => {
    if (listener.listening) resolve();
    else listener.once('listening', resolve);
  });
  const apiUrl = `http://127.0.0.1:${String((listener.address() as AddressInfo).port)}`;

  const jwks = (await (await fetch(`${apiUrl}/auth/jwks`)).json()) as { keys: unknown[] };
  const powersync: StartedTestContainer = await new GenericContainer(powersyncImage)
    .withNetwork(network)
    .withCommand(['start', '-r', 'unified'])
    .withEnvironment({ POWERSYNC_CONFIG_PATH: '/config/powersync.yaml' })
    .withCopyContentToContainer([
      { content: powerSyncConfig({ replPassword, keys: jwks.keys }), target: '/config/powersync.yaml' },
      { content: syncConfig, target: '/config/sync-config.yaml' },
    ])
    .withExposedPorts(8080)
    .withWaitStrategy(Wait.forListeningPorts())
    .withStartupTimeout(120_000)
    .start();

  return {
    adminUrl,
    apiUrl,
    powersyncUrl: `http://${powersync.getHost()}:${String(powersync.getMappedPort(8080))}`,
    mailpitUrl: `http://${mailpit.getHost()}:${String(mailpit.getMappedPort(8025))}`,
    stop: async () => {
      listener.close();
      await server.close();
      valkey.disconnect();
      await appPool.end();
      await admin.end();
      await powersync.stop();
      await Promise.all([postgres.stop(), valkeyBox.stop(), mailpit.stop()]);
      await network.stop();
    },
  };
}
