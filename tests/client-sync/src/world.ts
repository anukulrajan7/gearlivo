import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { createClient } from './client.ts';
import type { Client, ClientOptions } from './client.ts';
import type { StackInfo } from './stack.ts';

export type Role = 'owner' | 'operations' | 'warehouse' | 'technician';

export function openAdmin(stack: StackInfo): pg.Pool {
  return new pg.Pool({ connectionString: stack.adminUrl, max: 4 });
}

export function uniqueEmail(label: string): string {
  return `${label}-${randomUUID().slice(0, 8)}@client-sync.test`;
}

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`Missing ${what}`);
  return value;
}

export function syncedResult(result: { status: string } & Record<string, unknown>, what: string): Record<string, unknown> {
  if (result.status !== 'synced') throw new Error(`${what} was not accepted: ${JSON.stringify(result)}`);
  return must(result['result'] as Record<string, unknown> | undefined, `${what} result`);
}

export async function signedInClient(options: Omit<ClientOptions, 'email'> & { label: string; email?: string }): Promise<Client> {
  const { label, email, ...rest } = options;
  return createClient({ ...rest, email: email ?? uniqueEmail(label) });
}

// org.create through the real account route, then a fresh token so the org and role claims are in it.
export async function createOrg(owner: Client, name: string): Promise<string> {
  const created = syncedResult(await owner.send('org.create', { name, businessContactEmail: owner.email, termsAccepted: true }), 'org.create');
  await owner.session.refresh();
  const orgId = owner.orgId();
  if (orgId === undefined || orgId !== created['orgId']) throw new Error('The new token carries no organization');
  return orgId;
}

// member.invite (real command), the invite link from the outbox, then the invitee signs in and accepts.
export async function joinOrg(admin: pg.Pool, owner: Client, member: Client, role: Role): Promise<string> {
  syncedResult(await owner.send('member.invite', { email: member.email, role }), 'member.invite');
  const { rows } = await admin.query<{ url: string }>(
    `SELECT payload->>'inviteUrl' AS url FROM platform.outbox WHERE topic = 'member.invite.email' AND payload->>'to' = $1 ORDER BY created_at DESC LIMIT 1`,
    [member.email],
  );
  const token = rows[0]?.url.split('/').pop();
  syncedResult(await member.send('member.acceptInvite', { token, termsAccepted: true }), 'member.acceptInvite');
  await member.session.refresh();
  return memberIdOf(admin, must(owner.orgId(), 'org id'), member.userId());
}

export async function memberIdOf(admin: pg.Pool, orgId: string, userId: string): Promise<string> {
  const { rows } = await admin.query<{ id: string }>('SELECT id FROM identity.member WHERE org_id = $1 AND user_id = $2', [orgId, userId]);
  return must(rows[0]?.id, 'member row');
}

export async function createModel(owner: Client, make: string, name: string, category: 'laptop' | 'desktop' | 'monitor' | 'accessory' = 'laptop'): Promise<string> {
  const result = syncedResult(await owner.send('model.create', { category, make, name }), 'model.create');
  return String(result['model_id']);
}

export async function createAsset(owner: Client, modelId: string, serial: string, extra: Record<string, unknown> = {}): Promise<{ assetId: string; rowVersion: number }> {
  const result = syncedResult(await owner.send('asset.create', { model_id: modelId, serial, condition_grade: 'A', initial_state: 'available', ...extra }), 'asset.create');
  return { assetId: String(result['asset_id']), rowVersion: Number(result['row_version']) };
}
