import type pg from 'pg';
import { LINK_PURPOSE_CATALOG, deriveLinkState, isLinkPurpose } from '@gearlivo/domain';
import type { LinkPurpose, LinkState } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';

export type ContactOwnerKind = 'customer' | 'recipient';

export interface LinkRow {
  id: string;
  linkRef: string;
  tokenHash: Buffer;
  purpose: LinkPurpose;
  resourceKey: string;
  scope: Record<string, unknown>;
  contactOwnerKind: ContactOwnerKind | null;
  contactOwnerId: string | null;
  requiresOtp: boolean;
  maxUses: number | null;
  useCount: number;
  expiresAt: Date;
  revokedAt: Date | null;
  issuedBy: string;
}

interface LinkRecord {
  id: string;
  link_ref: string;
  token_hash: Buffer;
  purpose: string;
  resource_key: string;
  scope: Record<string, unknown>;
  contact_owner_kind: ContactOwnerKind | null;
  contact_owner_id: string | null;
  requires_otp: boolean;
  max_uses: number | null;
  use_count: number;
  expires_at: Date;
  revoked_at: Date | null;
  issued_by: string;
}

const linkColumns = `id, link_ref, token_hash, purpose, resource_key, scope, contact_owner_kind, contact_owner_id, requires_otp, max_uses, use_count, expires_at, revoked_at, issued_by`;

function toLinkRow(record: LinkRecord): LinkRow | undefined {
  if (!isLinkPurpose(record.purpose)) return undefined;
  return {
    id: record.id,
    linkRef: record.link_ref,
    tokenHash: record.token_hash,
    purpose: record.purpose,
    resourceKey: record.resource_key,
    scope: record.scope,
    contactOwnerKind: record.contact_owner_kind,
    contactOwnerId: record.contact_owner_id,
    requiresOtp: record.requires_otp,
    maxUses: record.max_uses,
    useCount: record.use_count,
    expiresAt: record.expires_at,
    revokedAt: record.revoked_at,
    issuedBy: record.issued_by,
  };
}

export function stateOf(link: LinkRow, now: Date): LinkState {
  return deriveLinkState({ revokedAt: link.revokedAt, useCount: link.useCount, maxUses: link.maxUses, expiresAt: link.expiresAt }, now);
}

export function isEnabledPurpose(purpose: LinkPurpose): boolean {
  return LINK_PURPOSE_CATALOG[purpose].enabled;
}

export interface ResolvedToken {
  orgId: string;
  linkId: string;
  purpose: string;
  state: string;
}

// The one place a token hash is looked up before the organization is known (LNK-037). links.resolve_link is a narrow SECURITY DEFINER function
// (migration 0580) that returns four columns and nothing else; every other read of the link happens afterwards under that organization's RLS.
export async function resolveTokenHash(pool: pg.Pool, tokenHash: Buffer, now: Date): Promise<ResolvedToken | undefined> {
  const { rows } = await pool.query<{ link_org_id: string; link_id: string; link_purpose: string; link_state: string }>('SELECT link_org_id, link_id, link_purpose, link_state FROM links.resolve_link($1, $2)', [
    tokenHash,
    now,
  ]);
  const row = rows[0];
  return row ? { orgId: row.link_org_id, linkId: row.link_id, purpose: row.link_purpose, state: row.link_state } : undefined;
}

export async function loadLink(tx: Tx, orgId: string, linkId: string): Promise<LinkRow | undefined> {
  const { rows } = await tx.query<LinkRecord>(`SELECT ${linkColumns} FROM links.secure_link WHERE org_id = $1 AND id = $2`, [orgId, linkId]);
  const record = rows[0];
  return record ? toLinkRow(record) : undefined;
}

export async function loadLinkByRef(tx: Tx, orgId: string, linkRef: string, forUpdate = false): Promise<LinkRow | undefined> {
  const { rows } = await tx.query<LinkRecord>(`SELECT ${linkColumns} FROM links.secure_link WHERE org_id = $1 AND link_ref = $2${forUpdate ? ' FOR UPDATE' : ''}`, [orgId, linkRef]);
  const record = rows[0];
  return record ? toLinkRow(record) : undefined;
}

export interface OrgInfo {
  name: string;
  timezone: string;
}

export async function loadOrg(tx: Tx, orgId: string): Promise<OrgInfo | undefined> {
  const { rows } = await tx.query<OrgInfo>('SELECT name, timezone FROM identity.organization WHERE org_id = $1', [orgId]);
  return rows[0];
}

export interface VerifiedContact {
  versionId: string;
  email: string;
  name: string;
}

// LNK-005, LNK-018: the email is read from the contact record at the moment it is needed and never copied onto the link. A version is the current
// verified one when it has a verified event and no later event ended it; a newer unverified proposal does not displace it (CUR-014).
export async function currentVerifiedContact(tx: Tx, orgId: string, ownerKind: ContactOwnerKind, ownerId: string): Promise<VerifiedContact | undefined> {
  const { rows } = await tx.query<{ id: string; email: string; name: string }>(
    `SELECT v.id, v.email, v.name
       FROM customers.contact_version v
      WHERE v.org_id = $1 AND v.owner_kind = $2 AND v.owner_id = $3
        AND EXISTS (SELECT 1 FROM customers.contact_event e WHERE e.org_id = v.org_id AND e.contact_version_id = v.id AND e.kind = 'verified')
        AND NOT EXISTS (SELECT 1 FROM customers.contact_event e WHERE e.org_id = v.org_id AND e.contact_version_id = v.id AND e.kind IN ('superseded', 'erased', 'cancelled', 'expired'))
      ORDER BY v.seq DESC
      LIMIT 1`,
    [orgId, ownerKind, ownerId],
  );
  const row = rows[0];
  return row ? { versionId: row.id, email: row.email, name: row.name } : undefined;
}

export type AuditKind =
  | 'issued'
  | 'reissue_revoked'
  | 'revoked'
  | 'resolved'
  | 'otp_requested'
  | 'otp_verified'
  | 'otp_failed'
  | 'otp_locked'
  | 'use_consumed'
  | 'forwarding_signal'
  | 'rate_limited';

export interface AuditEntry {
  orgId: string;
  linkId: string;
  linkRef: string;
  kind: AuditKind;
  actor: { kind: 'user'; id: string } | { kind: 'link' } | { kind: 'system' };
  commandId?: string;
  at?: Date;
}

// LNK-032: one append-only row per event. The columns cannot hold a token, a code, a grant or an address.
export async function writeAudit(tx: Tx, entry: AuditEntry): Promise<void> {
  await tx.query(`INSERT INTO links.link_audit (org_id, link_id, link_ref, kind, actor_kind, actor_id, command_id, occurred_at) VALUES ($1, $2, $3, $4, $5, $6, $7, coalesce($8, clock_timestamp()))`, [
    entry.orgId,
    entry.linkId,
    entry.linkRef,
    entry.kind,
    entry.actor.kind,
    entry.actor.kind === 'user' ? entry.actor.id : null,
    entry.commandId ?? null,
    entry.at ?? null,
  ]);
}

// LNK-024: one conditional update, inside the transaction that holds the effects. With max_uses = 1 and two simultaneous submits, the second waits
// on the row lock, then sees use_count = 1 and updates nothing.
export async function consumeUse(tx: Tx, orgId: string, linkId: string, now: Date): Promise<boolean> {
  const { rowCount } = await tx.query(
    `UPDATE links.secure_link SET use_count = use_count + 1
      WHERE org_id = $1 AND id = $2 AND revoked_at IS NULL AND expires_at > $3 AND (max_uses IS NULL OR use_count < max_uses)`,
    [orgId, linkId, now],
  );
  return rowCount === 1;
}

// LNK-032 "first successful resolve": one row per link, however many times it is opened.
export async function writeAuditOnce(tx: Tx, entry: AuditEntry): Promise<void> {
  await tx.query(
    `INSERT INTO links.link_audit (org_id, link_id, link_ref, kind, actor_kind, occurred_at)
     SELECT $1, $2, $3, $4, 'link', coalesce($5, clock_timestamp())
      WHERE NOT EXISTS (SELECT 1 FROM links.link_audit WHERE org_id = $1 AND link_id = $2 AND kind = $4)`,
    [entry.orgId, entry.linkId, entry.linkRef, entry.kind, entry.at ?? null],
  );
}
