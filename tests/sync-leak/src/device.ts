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

export const slice2Tables = [
  'customer', 'customer_address', 'recipient', 'contact_version', 'contact_event',
  'rental', 'rental_line', 'reservation',
  'smart_action', 'smart_action_line', 'action_event', 'action_note',
  'evidence_item', 'secure_link',
] as const;
export type Slice2Table = (typeof slice2Tables)[number];

// The union of what the slice-2 streams select. The money columns of rental_line are declared on purpose: a warehouse device must hold them as null.
export const slice2Columns: Record<Slice2Table, string[]> = {
  customer: ['org_id', 'legal_name', 'legal_name_key', 'gstin', 'billing_address_lines', 'billing_city', 'billing_state', 'billing_pin', 'email_enabled', 'opted_out_notice_types', 'row_version', 'created_by', 'created_at', 'updated_at'],
  customer_address: ['org_id', 'customer_id', 'label', 'lines', 'city', 'state', 'pin', 'retired_at', 'created_at'],
  recipient: ['org_id', 'customer_id', 'employee_id', 'delivery_address_id', 'status', 'email_enabled', 'opted_out_notice_types', 'row_version', 'created_by', 'created_at', 'updated_at'],
  contact_version: ['org_id', 'seq', 'owner_kind', 'owner_id', 'name', 'email', 'phone', 'verification_method', 'proposed_by', 'proposed_at'],
  contact_event: ['org_id', 'seq', 'contact_version_id', 'kind', 'actor_id', 'occurred_at'],
  rental: ['org_id', 'customer_id', 'status', 'rate_basis', 'start_on', 'end_on', 'row_version', 'created_by', 'created_at', 'updated_at'],
  rental_line: ['org_id', 'rental_id', 'asset_id', 'recipient_id', 'status', 'start_on', 'end_on', 'policy_id', 'rate_basis', 'rate_paise', 'billable_periods', 'late_fee_bp', 'expected_deposit_paise', 'schedule_rule', 'anchor_on', 'period_count', 'dispatched_at', 'returned_at', 'created_at', 'updated_at'],
  reservation: ['org_id', 'rental_id', 'rental_line_id', 'asset_id', 'start_on', 'end_on', 'status', 'created_by', 'created_at', 'updated_at'],
  smart_action: ['org_id', 'type', 'state', 'origin', 'rental_id', 'asset_id', 'assignee_id', 'due_at', 'blocked_reason', 'resume_state', 'cancel_reason', 'approval_reason', 'approved_by', 'policy_version', 'proposed_by', 'row_version', 'created_at', 'updated_at'],
  smart_action_line: ['org_id', 'action_id', 'rental_id', 'rental_line_id', 'removed_at', 'created_at'],
  action_event: ['org_id', 'seq', 'action_id', 'kind', 'actor_type', 'actor_id', 'from_state', 'to_state', 'effect_ref', 'occurred_at', 'client_occurred_at'],
  action_note: ['org_id', 'event_id', 'author_id', 'body', 'created_at'],
  evidence_item: ['org_id', 'kind', 'step', 'status', 'checklist_item', 'rental_id', 'rental_line_id', 'action_id', 'asset_id', 'content_type', 'size_bytes_stored', 'captured_at', 'captured_by', 'supersedes_id', 'supersede_reason', 'created_at', 'updated_at'],
  secure_link: ['org_id', 'purpose', 'expires_at', 'revoked_at', 'revoke_reason', 'use_count', 'max_uses', 'created_at'],
};

const columnsByTable: Record<SyncedTable | Slice2Table, string[]> = { ...columns, ...slice2Columns };

const schema = new Schema({
  ...Object.fromEntries(
    [...syncedTables, ...slice2Tables].map((name) => [name, new Table(Object.fromEntries(columnsByTable[name].map((c) => [c, column.text])))]),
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
  rows(table: SyncedTable | Slice2Table): Promise<Record<string, unknown>[]>;
  slice2Counts(): Promise<Record<Slice2Table, number>>;
  storedKeys(table: SyncedTable | Slice2Table): Promise<string[]>;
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
    slice2Counts: async () => {
      const result = {} as Record<Slice2Table, number>;
      for (const table of slice2Tables) {
        const row = await db.get<{ n: number }>(`SELECT count(*) AS n FROM ${table}`);
        result[table] = row.n;
      }
      return result;
    },
    storedKeys: async (table) => {
      const stored = await db.getAll<{ data: string }>(`SELECT data FROM ps_data__${table}`);
      return [...new Set(stored.flatMap((row) => Object.keys(JSON.parse(row.data) as Record<string, unknown>)))].sort();
    },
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
