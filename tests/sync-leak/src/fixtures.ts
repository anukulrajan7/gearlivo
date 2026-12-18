import { createHash } from 'node:crypto';
import type pg from 'pg';

export const roles = ['owner', 'operations', 'warehouse', 'technician'] as const;
export type Role = (typeof roles)[number];

export const orgA = '00000000-0000-4000-8000-0000000000a1';
export const orgB = '00000000-0000-4000-8000-0000000000b2';

export const scratchOrgs = {
  tokens: '00000000-0000-4000-8000-0000000000c3',
  ownerDowngrade: '00000000-0000-4000-8000-0000000000d4',
  ownerStays: '00000000-0000-4000-8000-0000000000e6',
  inviteLifecycle: '00000000-0000-4000-8000-0000000000f7',
  inviteDowngrade: '00000000-0000-4000-8000-0000000000f8',
} as const;

export const markers = {
  orgA: { serial: 'SERIAL-ORGA-3KX', model: 'ModelOrgA-Marker', email: 'user-orga@marker.test', costPaise: 7311237 },
  orgB: { serial: 'SERIAL-ORGB-7QZ', model: 'ModelOrgB-Marker', email: 'user-orgb@marker.test', costPaise: 9187654 },
} as const;

export function userIdFor(org: string, role: Role): string {
  const orgDigit = org === orgA ? 'a' : 'b';
  const roleDigit = String(roles.indexOf(role));
  return `00000000-0000-4000-8000-00000000${orgDigit}${roleDigit}00`.slice(0, 36);
}

export function inviteHashFor(name: string, kind: 'pending' | 'revoked' | 'accepted' | 'expired' = 'pending'): string {
  return createHash('sha256').update(`${kind}-${name}`).digest('hex');
}

export function inviteEmailFor(name: string, kind: 'invitee' | 'revoked' | 'accepted' | 'expired' = 'invitee'): string {
  return `${kind}-${name}@marker.test`;
}

export const expectedCounts = {
  owner: { organization: 1, member: 4, model: 1, asset_unit: 2, asset_event: 2, movement: 2, asset_financial: 2, org_basics: 1, me: 1, invite: 2, org_settings: 1, approval_policy: 2 },
  operations: { organization: 1, member: 4, model: 1, asset_unit: 2, asset_event: 2, movement: 2, asset_financial: 0, org_basics: 1, me: 1, invite: 0, org_settings: 0, approval_policy: 0 },
  warehouse: { organization: 1, member: 0, model: 1, asset_unit: 2, asset_event: 2, movement: 2, asset_financial: 0, org_basics: 1, me: 1, invite: 0, org_settings: 0, approval_policy: 0 },
  technician: { organization: 0, member: 0, model: 0, asset_unit: 0, asset_event: 0, movement: 0, asset_financial: 0, org_basics: 1, me: 1, invite: 0, org_settings: 0, approval_policy: 0 },
} as const satisfies Record<Role, Record<string, number>>;

// WSP-S09, WSP-S10: marker values that exist only in these owner streams, so a scan of device bytes can prove who received them.
export function hoursMarkerFor(org: string): string {
  return org === orgA ? '09:17' : '09:43';
}

export function thresholdMarkerFor(org: string): number {
  return org === orgA ? 4417001 : 4417002;
}

export interface OrgMarkers {
  serial: string;
  model: string;
  email: string;
  costPaise: number;
}

function code(prefix: string, n: number): string {
  return `${prefix}${String(n).padStart(10 - prefix.length, '0')}`;
}

export async function insertAsset(
  db: pg.Pool,
  input: { org: string; modelId: string; serial: string; businessId: string; publicCode: string; costPaise: number },
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
     VALUES ($1, $2, $3, $4, $5, $6, 'available', 'A', 'catalog') RETURNING id`,
    [input.org, input.modelId, input.businessId, input.publicCode, input.serial, input.serial.toLowerCase()],
  );
  const id = rows[0]?.id ?? '';
  await db.query('INSERT INTO catalog.asset_financial (org_id, asset_id, purchase_cost_paise) VALUES ($1, $2, $3)', [input.org, id, input.costPaise]);
  await db.query(
    `INSERT INTO catalog.asset_event (org_id, subject_type, subject_id, kind, actor_id, command_id, after)
     VALUES ($1, 'asset', $2, 'asset_created', $3, gen_random_uuid(), '{"purchase_cost_changed": true}'::jsonb)`,
    [input.org, id, userIdFor(input.org, 'owner')],
  );
  await db.query(
    `INSERT INTO catalog.movement (org_id, asset_id, to_custody_type, method, actor_id, command_id)
     VALUES ($1, $2, 'stock_location', 'system', $3, gen_random_uuid())`,
    [input.org, id, userIdFor(input.org, 'owner')],
  );
  return id;
}

export interface InviteSeed {
  email: string;
  role: string;
  hash: string;
  expiresAt: string;
  revoked: boolean;
  accepted: boolean;
}

export async function insertInvite(db: pg.Pool, org: string, invitedBy: string, invite: InviteSeed, acceptedBy?: string): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO identity.invite (org_id, email, role, invited_by, expires_at, revoked_at, accepted_at, accepted_by)
     VALUES ($1, $2, $3, $4, now() + $5::interval, CASE WHEN $6::boolean THEN now() END, CASE WHEN $7::boolean THEN now() END, $8)
     RETURNING id`,
    [org, invite.email, invite.role, invitedBy, invite.expiresAt, invite.revoked, invite.accepted, acceptedBy ?? null],
  );
  const id = rows[0]?.id ?? '';
  await db.query('INSERT INTO identity.invite_token (org_id, invite_id, token_hash) VALUES ($1, $2, $3)', [org, id, invite.hash]);
  return id;
}

export async function seedOrg(db: pg.Pool, org: string, name: string, m: OrgMarkers, codePrefix: string): Promise<string> {
  await db.query(
    `INSERT INTO identity.organization (org_id, name, lifecycle_state, timezone, business_contact_email, business_phone, created_by)
     VALUES ($1, $2, 'trial', 'Asia/Kolkata', $3, $4, $5)`,
    [org, name, `contact-${name}@private.test`, `PHONE-${name}`, userIdFor(org, 'owner')],
  );
  const hours = { mon: { open: hoursMarkerFor(org), close: '18:00' } };
  await db.query('UPDATE identity.organization SET working_hours = $2::jsonb WHERE org_id = $1', [org, JSON.stringify(hours)]);
  for (const version of [1, 2]) {
    const points = { depositAdjustment: { enabled: true, thresholdPaise: null }, chargeFee: { enabled: version === 2, thresholdPaise: thresholdMarkerFor(org) } };
    await db.query('INSERT INTO identity.approval_policy (org_id, version, points, created_by) VALUES ($1, $2, $3::jsonb, $4)', [org, version, JSON.stringify(points), userIdFor(org, 'owner')]);
  }
  for (const role of roles) {
    await db.query(
      `INSERT INTO identity.member (org_id, user_id, email, display_name, role) VALUES ($1, $2, $3, $4, $5)`,
      [org, userIdFor(org, role), role === 'owner' ? m.email : `${role}-${name}@marker.test`, `${role} of ${name}`, role],
    );
  }
  const owner = userIdFor(org, 'owner');
  const invites = [
    { email: inviteEmailFor(name), role: 'warehouse', hash: inviteHashFor(name), expiresAt: '7 days', revoked: false, accepted: false },
    { email: inviteEmailFor(name, 'expired'), role: 'warehouse', hash: inviteHashFor(name, 'expired'), expiresAt: '-1 day', revoked: false, accepted: false },
    { email: inviteEmailFor(name, 'revoked'), role: 'technician', hash: inviteHashFor(name, 'revoked'), expiresAt: '7 days', revoked: true, accepted: false },
    { email: inviteEmailFor(name, 'accepted'), role: 'operations', hash: inviteHashFor(name, 'accepted'), expiresAt: '7 days', revoked: false, accepted: true },
  ];
  for (const invite of invites) {
    await insertInvite(db, org, owner, invite, invite.accepted ? userIdFor(org, 'operations') : undefined);
  }
  const model = await db.query<{ id: string }>(
    `INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', $2, $3) RETURNING id`,
    [org, m.model, `dell|${m.model.toLowerCase()}`],
  );
  const modelId = model.rows[0]?.id ?? '';
  for (const n of [1, 2]) {
    const serial = n === 1 ? m.serial : `${m.serial}-2`;
    await insertAsset(db, {
      org,
      modelId,
      serial,
      businessId: `GL-${String(n).padStart(6, '0')}`,
      publicCode: code(codePrefix, n),
      costPaise: m.costPaise + n - 1,
    });
  }
  return modelId;
}

export async function seedTwoOrgs(db: pg.Pool): Promise<{ modelA: string; modelB: string }> {
  const modelA = await seedOrg(db, orgA, 'orga', markers.orgA, 'A');
  const modelB = await seedOrg(db, orgB, 'orgb', markers.orgB, 'B');
  return { modelA, modelB };
}
