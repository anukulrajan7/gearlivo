import { randomBytes, randomUUID } from 'node:crypto';
import { PostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';
import { runMigrations } from '../migrate.ts';

const templateDb = 'gearlivo_template';

export interface PostgresHandle {
  adminUrl: string;
  appPassword: string;
  stop(): Promise<void>;
}

export interface TestDatabase {
  admin: pg.Pool;
  app: pg.Pool;
  adminUrl: string;
  withOrg<T>(orgId: string, fn: (q: pg.PoolClient) => T | Promise<T>): Promise<T>;
  close(): Promise<void>;
}

export interface TestDatabaseOptions {
  appPassword: string;
  appPoolSize?: number;
}

function withDatabase(url: string, database: string, credentials?: { user: string; password: string }): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  if (credentials) {
    parsed.username = credentials.user;
    parsed.password = credentials.password;
  }
  return parsed.toString();
}

export async function startPostgres(): Promise<PostgresHandle> {
  const appPassword = randomBytes(24).toString('hex');
  const container = await new PostgreSqlContainer('postgres:17')
    .withCommand(['postgres', '-c', 'wal_level=logical'])
    .start();
  const serverUrl = container.getConnectionUri();

  const server = new pg.Client({ connectionString: serverUrl });
  await server.connect();
  await server.query(`CREATE DATABASE ${templateDb}`);
  await server.end();

  const templateUrl = withDatabase(serverUrl, templateDb);
  await runMigrations({ connectionString: templateUrl });

  const after = new pg.Client({ connectionString: serverUrl });
  await after.connect();
  await after.query(`ALTER ROLE app_user LOGIN PASSWORD '${appPassword}'`);
  await after.end();

  return {
    adminUrl: serverUrl,
    appPassword,
    stop: async () => {
      await container.stop();
    },
  };
}

export async function createTestDatabase(serverAdminUrl: string, options: TestDatabaseOptions): Promise<TestDatabase> {
  const name = `test_${randomUUID().replaceAll('-', '')}`;
  const server = new pg.Client({ connectionString: serverAdminUrl });
  await server.connect();
  try {
    await server.query(`CREATE DATABASE ${name} TEMPLATE ${templateDb}`);
  } finally {
    await server.end();
  }

  const adminUrl = withDatabase(serverAdminUrl, name);
  const appUrl = withDatabase(serverAdminUrl, name, { user: 'app_user', password: options.appPassword });
  const admin = new pg.Pool({ connectionString: adminUrl, max: 4 });
  const app = new pg.Pool({ connectionString: appUrl, max: options.appPoolSize ?? 4 });

  async function withOrg<T>(orgId: string, fn: (q: pg.PoolClient) => T | Promise<T>): Promise<T> {
    const client = await app.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.org_id', $1, true)`, [orgId]);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  return {
    admin,
    app,
    adminUrl,
    withOrg,
    close: async () => {
      await app.end();
      await admin.end();
      const cleanup = new pg.Client({ connectionString: serverAdminUrl });
      await cleanup.connect();
      try {
        // pool.end() can resolve before the server has closed its backends. A FORCE drop would then
        // terminate a closing client (57P01) and surface as an unhandled error, so wait for them first.
        for (let attempt = 0; attempt < 50; attempt += 1) {
          const open = await cleanup.query<{ n: number }>('SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = $1', [name]);
          if ((open.rows[0]?.n ?? 0) === 0) break;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        await cleanup.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      } finally {
        await cleanup.end();
      }
    },
  };
}

const orgA = '00000000-0000-4000-8000-0000000000a1';
const orgB = '00000000-0000-4000-8000-0000000000b2';

export function seedTwoOrgs(): { orgA: string; orgB: string } {
  return { orgA, orgB };
}
