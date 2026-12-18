import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { column, PowerSyncDatabase, Schema, Table } from '@powersync/node';
import type { PowerSyncBackendConnector } from '@powersync/node';
import { importJWK, SignJWT } from 'jose';
import type { JWK } from 'jose';
import { issuer, keyId } from './stack.ts';

export const syncedTables = ['organization', 'member', 'model', 'asset_unit', 'asset_event', 'movement', 'asset_financial', 'org_basics', 'me', 'invite', 'org_settings', 'approval_policy'] as const;
export type SyncedTable = (typeof syncedTables)[number];

const columns: Record<SyncedTable, string[]> = {
  organization: ['org_id', 'name', 'kind', 'lifecycle_state', 'currency', 'timezone', 'business_contact_email', 'business_phone'],
  member: ['org_id', 'user_id', 'email', 'display_name', 'preferred_locale', 'role', 'status', 'joined_at', 'removed_at'],
  model: ['org_id', 'category', 'make', 'name', 'name_key', 'specs', 'extra_specs', 'required_accessories', 'archived_at', 'row_version'],
  asset_unit: ['org_id', 'model_id', 'business_id', 'public_code', 'serial', 'serial_key', 'asset_tag', 'state', 'condition_grade', 'purchase_date', 'warranty_end', 'row_version'],
  asset_event: ['org_id', 'seq', 'subject_type', 'subject_id', 'kind', 'actor_id', 'command_id', 'occurred_at', 'before', 'after'],
  movement: ['org_id', 'seq', 'asset_id', 'from_custody_type', 'to_custody_type', 'method', 'actor_id', 'command_id', 'occurred_at'],
  asset_financial: ['org_id', 'asset_id', 'purchase_cost_paise', 'updated_at'],
  org_basics: ['org_id', 'name', 'timezone', 'lifecycle_state'],
  me: ['org_id', 'user_id', 'display_name', 'preferred_locale', 'role'],
  invite: ['org_id', 'email', 'role', 'invited_by', 'expires_at', 'resend_count', 'created_at'],
  org_settings: ['org_id', 'working_hours'],
  approval_policy: ['org_id', 'version', 'points', 'created_by', 'created_at'],
};

const schema = new Schema({
  ...Object.fromEntries(
    syncedTables.map((name) => [name, new Table(Object.fromEntries(columns[name].map((c) => [c, column.text])))]),
  ),
  scratch: new Table({ note: column.text }, { localOnly: true }),
});

export interface TokenOptions {
  userId: string;
  orgId?: string;
  role?: string;
  expiresInSeconds?: number;
  signingKey?: JWK;
}

export async function mintToken(privateJwk: string, options: TokenOptions): Promise<string> {
  const key = await importJWK(options.signingKey ?? (JSON.parse(privateJwk) as JWK), 'ES256');
  const claims: Record<string, string> = { sid: '00000000-0000-4000-8000-0000000000e5' };
  if (options.orgId !== undefined) claims['org_id'] = options.orgId;
  if (options.role !== undefined) claims['role'] = options.role;
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT(claims)
    .setProtectedHeader({ alg: 'ES256', kid: keyId })
    .setSubject(options.userId)
    .setIssuer(issuer)
    .setAudience(issuer)
    .setIssuedAt(now - (options.expiresInSeconds !== undefined && options.expiresInSeconds < 0 ? 7200 : 0))
    .setExpirationTime(now + (options.expiresInSeconds ?? 300))
    .sign(key);
}

export interface Device {
  db: PowerSyncDatabase;
  file: string;
  counts(): Promise<Record<SyncedTable, number>>;
  rows(table: SyncedTable): Promise<Record<string, unknown>[]>;
  rawBytes(): Buffer;
  reconnect(): Promise<void>;
  waitFor(predicate: () => Promise<boolean>, timeoutMs?: number): Promise<void>;
  close(): Promise<void>;
}

export async function openDevice(options: {
  powersyncUrl: string;
  token: () => Promise<string>;
  connectionParams?: Record<string, string>;
  secureDelete?: boolean;
}): Promise<Device> {
  const secureDelete = options.secureDelete ?? true;
  const dir = mkdtempSync(path.join(tmpdir(), 'sync-leak-'));
  const dbFilename = `${path.basename(dir)}.db`;
  const db = new PowerSyncDatabase({
    schema,
    database: {
      dbFilename,
      dbLocation: dir,
      initializeConnection: async (connection) => {
        const wanted = secureDelete ? 1 : 0;
        await connection.execute(secureDelete ? 'PRAGMA secure_delete = 1' : 'PRAGMA secure_delete = 0');
        const applied = await connection.get<{ secure_delete: number }>('PRAGMA secure_delete');
        if (applied.secure_delete !== wanted) throw new Error(`PRAGMA secure_delete is ${String(applied.secure_delete)}, wanted ${String(wanted)}`);
      },
    },
  });
  const connector: PowerSyncBackendConnector = {
    fetchCredentials: async () => ({ endpoint: options.powersyncUrl, token: await options.token() }),
    uploadData: () => Promise.resolve(),
  };
  const connectOptions = options.connectionParams ? { params: options.connectionParams } : {};
  await db.connect(connector, connectOptions);
  const file = path.join(dir, dbFilename);

  async function waitFor(predicate: () => Promise<boolean>, timeoutMs = 45_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (await predicate()) return;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    throw new Error('timed out waiting for the device');
  }

  return {
    db,
    file,
    counts: async () => {
      const result = {} as Record<SyncedTable, number>;
      for (const table of syncedTables) {
        const row = await db.get<{ n: number }>(`SELECT count(*) AS n FROM ${table}`);
        result[table] = row.n;
      }
      return result;
    },
    rows: (table) => db.getAll<Record<string, unknown>>(`SELECT * FROM ${table}`),
    rawBytes: () => {
      const parts = [file, `${file}-wal`].filter((f) => existsSync(f)).map((f) => readFileSync(f));
      return Buffer.concat(parts);
    },
    reconnect: async () => {
      await db.disconnect();
      await db.connect(connector, connectOptions);
    },
    waitFor,
    close: async () => {
      await db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
