import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { exportJWK, generateKeyPair } from 'jose';
import pg from 'pg';
import { GenericContainer, Network, Wait } from 'testcontainers';
import { runMigrations } from '@gearlivo/db';
import { seedTwoOrgs } from './fixtures.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const syncConfigPath = path.resolve(here, '../../../packages/db/sync/sync-config.yaml');

export const powersyncImage = 'journeyapps/powersync-service:1.29.1';
export const issuer = 'http://localhost:3000';
export const keyId = 'sync-leak-test-key';

export interface Stack {
  adminUrl: string;
  powersyncUrl: string;
  privateJwk: string;
  stop(): Promise<void>;
}

export function buildPowerSyncConfig(input: { replPassword: string; publicJwk: object }): string {
  const connection = (database: string) => `postgresql://powersync_repl:${input.replPassword}@pg:5432/${database}`;
  return JSON.stringify({
    replication: { connections: [{ type: 'postgresql', uri: connection('test'), sslmode: 'disable' }] },
    storage: { type: 'postgresql', uri: connection('gearlivo_powersync'), sslmode: 'disable' },
    port: 8080,
    sync_config: { path: '/config/sync-config.yaml' },
    client_auth: { jwks: { keys: [input.publicJwk] }, audience: [issuer] },
    telemetry: { disable_telemetry_sharing: true },
  });
}

export async function startStack(): Promise<Stack> {
  const replPassword = randomBytes(16).toString('hex');
  const { publicKey, privateKey } = await generateKeyPair('ES256', { extractable: true });
  const publicJwk = { ...(await exportJWK(publicKey)), kid: keyId, alg: 'ES256', use: 'sig' };
  const privateJwk = { ...(await exportJWK(privateKey)), kid: keyId, alg: 'ES256' };

  const network = await new Network().start();
  const postgres = await new PostgreSqlContainer('postgres:17')
    .withNetwork(network)
    .withNetworkAliases('pg')
    .withCommand(['postgres', '-c', 'wal_level=logical', '-c', 'max_wal_senders=10', '-c', 'max_replication_slots=10'])
    .start();
  const adminUrl = postgres.getConnectionUri();

  await runMigrations({ connectionString: adminUrl });
  const admin = new pg.Pool({ connectionString: adminUrl, max: 2 });
  try {
    await admin.query(`ALTER ROLE powersync_repl LOGIN PASSWORD '${replPassword}'`);
    await admin.query('CREATE DATABASE gearlivo_powersync OWNER powersync_repl');
    await seedTwoOrgs(admin);
  } finally {
    await admin.end();
  }

  const powersync = await new GenericContainer(powersyncImage)
    .withNetwork(network)
    .withCommand(['start', '-r', 'unified'])
    .withEnvironment({ POWERSYNC_CONFIG_PATH: '/config/powersync.yaml' })
    .withCopyContentToContainer([
      { content: buildPowerSyncConfig({ replPassword, publicJwk }), target: '/config/powersync.yaml' },
      { content: readFileSync(syncConfigPath, 'utf8'), target: '/config/sync-config.yaml' },
    ])
    .withExposedPorts(8080)
    .withWaitStrategy(Wait.forListeningPorts())
    .withStartupTimeout(120_000)
    .start();

  return {
    adminUrl,
    powersyncUrl: `http://${powersync.getHost()}:${String(powersync.getMappedPort(8080))}`,
    privateJwk: JSON.stringify(privateJwk),
    stop: async () => {
      await powersync.stop();
      await postgres.stop();
      await network.stop();
    },
  };
}
