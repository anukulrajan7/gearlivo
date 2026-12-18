import type pg from 'pg';
import type { ErrorCode } from '@gearlivo/contracts';
import { OTP_TTL_MS, contactVersionStatus, err, generateOtp, hashOtp, otpSalt } from '@gearlivo/domain';
import type { ContactVersionStatus, Err, RandomSource } from '@gearlivo/domain';
import type { BaseContext, DomainError } from '../../pipeline/define-command.ts';

export interface CustomerDeps {
  pool: pg.Pool;
  random: RandomSource;
}

export type OwnerKind = 'customer' | 'recipient';

export function fail(code: ErrorCode, detail?: string): Err<DomainError> {
  return err(detail === undefined ? { code } : { code, detail });
}

export interface FieldProblem {
  field: string;
  key: string;
}

export function describeProblems(problems: readonly FieldProblem[]): string {
  return `Invalid fields: ${problems.map((p) => `${p.field} (${p.key})`).join(', ')}`;
}

// CUR-032: an audit event per command. Detail holds ids and field names, never an email, phone or name (CUR-035).
export async function writeAudit(context: BaseContext, action: string, commandType: string, detail: Record<string, unknown>): Promise<void> {
  await context.tx.query(
    `INSERT INTO platform.audit_log (org_id, actor_id, action, command_id, command_type, request_id, detail, occurred_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8)`,
    [context.actor.orgId, context.actor.userId, action, context.commandId, commandType, context.commandId, JSON.stringify(detail), context.clock.now()],
  );
}

export async function publish(context: BaseContext, topic: string, subjectId: string, payload: Record<string, unknown>): Promise<void> {
  await context.outbox.add({ topic, payload: { ...payload }, idempotencyKey: `${context.commandId}:${subjectId}` });
}

export interface VersionRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  verification_method: 'code' | 'carried' | null;
  proposed_by: string;
  proposed_at: Date;
  kinds: string[];
  status: ContactVersionStatus;
}

type RawVersion = Omit<VersionRow, 'status'>;

// Newest first. The status comes from the appended events (CUR-013), never from a column.
// A read that needs only the org and the actor id, so a secure-link grant (which has no role) can run it too.
export type ReadContext = Pick<BaseContext, 'tx' | 'clock'> & { actor: Pick<BaseContext['actor'], 'orgId' | 'userId'> & Partial<Pick<BaseContext['actor'], 'role'>> };

export async function loadVersions(context: ReadContext, kind: OwnerKind, ownerId: string): Promise<VersionRow[]> {
  const { rows } = await context.tx.query<RawVersion>(
    `SELECT v.id, v.name, v.email, v.phone, v.verification_method, v.proposed_by, v.proposed_at,
            coalesce(array_agg(e.kind ORDER BY e.seq) FILTER (WHERE e.kind IS NOT NULL), '{}') AS kinds
       FROM customers.contact_version v
       LEFT JOIN customers.contact_event e ON e.org_id = v.org_id AND e.contact_version_id = v.id
      WHERE v.org_id = $1 AND v.owner_kind = $2 AND v.owner_id = $3
      GROUP BY v.org_id, v.id
      ORDER BY v.seq DESC`,
    [context.actor.orgId, kind, ownerId],
  );
  const now = context.clock.now();
  return rows.map((row) => ({ ...row, status: contactVersionStatus(row.kinds, row.proposed_at, now) }));
}

export function activeVersion(versions: readonly VersionRow[]): VersionRow | undefined {
  return versions.find((v) => v.status === 'active');
}

export function pendingVersion(versions: readonly VersionRow[]): VersionRow | undefined {
  return versions.find((v) => v.status === 'pending_verification');
}

const terminalKinds = ['verified', 'cancelled', 'expired', 'superseded', 'erased'];

// A proposal past its 24 hours that no event has closed yet (CUR-017). The caller appends the `expired` event.
export function lapsedVersions(versions: readonly VersionRow[]): VersionRow[] {
  return versions.filter((v) => v.status === 'expired' && !v.kinds.some((k) => terminalKinds.includes(k)));
}

type EventKind = 'proposed' | 'verified' | 'superseded' | 'cancelled' | 'expired';

export async function appendContactEvent(context: BaseContext, versionId: string, kind: EventKind): Promise<void> {
  await context.tx.query(
    `INSERT INTO customers.contact_event (org_id, contact_version_id, kind, actor_id, command_id, occurred_at) VALUES ($1, $2, $3, $4, $5, $6)`,
    [context.actor.orgId, versionId, kind, context.actor.userId, context.commandId, context.clock.now()],
  );
}

export async function invalidateLiveCodes(context: BaseContext, versionId: string): Promise<void> {
  await context.tx.query(
    `UPDATE customers.verification_code SET invalidated_at = $3 WHERE org_id = $1 AND contact_version_id = $2 AND used_at IS NULL AND invalidated_at IS NULL`,
    [context.actor.orgId, versionId, context.clock.now()],
  );
}

export async function settleLapsed(context: BaseContext, versions: readonly VersionRow[]): Promise<void> {
  for (const lapsed of lapsedVersions(versions)) {
    await appendContactEvent(context, lapsed.id, 'expired');
    await invalidateLiveCodes(context, lapsed.id);
  }
}

export interface NewVersion {
  kind: OwnerKind;
  ownerId: string;
  name: string;
  email: string;
  phone: string | null;
  method: 'code' | 'carried';
}

export async function insertVersion(context: BaseContext, input: NewVersion): Promise<string> {
  const { rows } = await context.tx.query<{ id: string }>(
    `INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, phone, verification_method, proposed_by, command_id, proposed_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [context.actor.orgId, input.kind, input.ownerId, input.name, input.email, input.phone, input.method, context.actor.userId, context.commandId, context.clock.now()],
  );
  const id = rows[0]?.id ?? '';
  await appendContactEvent(context, id, 'proposed');
  return id;
}

// CUR-029: the warehouse device reads the recipient name from the recipient row, never from contact_version history.
export async function setRecipientDisplayName(context: BaseContext, recipientId: string, name: string): Promise<void> {
  await context.tx.query('UPDATE customers.recipient SET display_name = $3 WHERE org_id = $1 AND id = $2', [context.actor.orgId, recipientId, name]);
}

export type CodePurpose = 'first' | 'change';

// CUR-016: the code goes to the outbox row for the one email and is stored only as a salted hash. The relay strips it from the row after delivery.
export async function issueCode(context: BaseContext, deps: CustomerDeps, versionId: string, to: string, purpose: CodePurpose): Promise<void> {
  const code = generateOtp(deps.random);
  const salt = otpSalt(deps.random);
  const now = context.clock.now();
  await context.tx.query(
    `INSERT INTO customers.verification_code (org_id, contact_version_id, salt, code_hash, issued_at, expires_at, command_id) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [context.actor.orgId, versionId, salt, hashOtp(salt, code), now, new Date(now.getTime() + OTP_TTL_MS), context.commandId],
  );
  const org = await context.tx.query<{ name: string }>('SELECT name FROM identity.organization');
  await publish(context, 'contact.verification.email', versionId, { to, code, purpose, orgName: org.rows[0]?.name });
}

export interface OwnerRow {
  id: string;
  customer_id: string;
  status: string;
  row_version: number;
}

// FOR UPDATE: two commands on one contact serialize here, so "one active and one pending" holds (CUR-014).
export async function lockOwner(context: BaseContext, kind: OwnerKind, ownerId: string): Promise<OwnerRow | undefined> {
  const sql =
    kind === 'customer'
      ? `SELECT id, id AS customer_id, 'active' AS status, row_version FROM customers.customer WHERE org_id = $1 AND id = $2 FOR UPDATE`
      : `SELECT id, customer_id, status, row_version FROM customers.recipient WHERE org_id = $1 AND id = $2 FOR UPDATE`;
  const { rows } = await context.tx.query<OwnerRow>(sql, [context.actor.orgId, ownerId]);
  return rows[0];
}

export async function customerName(context: Pick<BaseContext, 'tx' | 'actor'>, customerId: string): Promise<string> {
  const { rows } = await context.tx.query<{ legal_name: string }>('SELECT legal_name FROM customers.customer WHERE org_id = $1 AND id = $2', [context.actor.orgId, customerId]);
  return rows[0]?.legal_name ?? '';
}

// Retires the open proposal (CUR-014): cancelled, or expired when it had lapsed, and its live code stops working.
export async function retireProposal(context: BaseContext, proposal: VersionRow): Promise<void> {
  await appendContactEvent(context, proposal.id, 'cancelled');
  await invalidateLiveCodes(context, proposal.id);
}

export interface CarryInput {
  name?: string | undefined;
  phone?: string | null | undefined;
}

// CUR-021: name or phone changed while the email stays: a new active version that carries the earlier verification. No code.
export async function carryContact(context: BaseContext, kind: OwnerKind, ownerId: string, versions: readonly VersionRow[], change: CarryInput): Promise<string | undefined> {
  const active = activeVersion(versions);
  if (!active) return undefined;
  const name = change.name ?? active.name;
  const phone = change.phone === undefined ? active.phone : change.phone;
  if (name === active.name && phone === active.phone) return undefined;
  const id = await insertVersion(context, { kind, ownerId, name, email: active.email, phone, method: 'carried' });
  await appendContactEvent(context, id, 'verified');
  await appendContactEvent(context, active.id, 'superseded');
  if (kind === 'recipient') await setRecipientDisplayName(context, ownerId, name);
  return id;
}

// A name or phone change while no version is active yet (the first code is still pending): the pending proposal is replaced by a new one with the
// same email and the new details, and a fresh code is sent. There is nothing verified to carry.
export async function reproposeFirst(context: BaseContext, deps: CustomerDeps, kind: OwnerKind, ownerId: string, versions: readonly VersionRow[], change: CarryInput): Promise<string | undefined> {
  const pending = pendingVersion(versions);
  if (!pending || activeVersion(versions)) return undefined;
  const name = change.name ?? pending.name;
  const phone = change.phone === undefined ? pending.phone : change.phone;
  if (name === pending.name && phone === pending.phone) return undefined;
  await retireProposal(context, pending);
  const id = await insertVersion(context, { kind, ownerId, name, email: pending.email, phone, method: 'code' });
  await issueCode(context, deps, id, pending.email, 'first');
  if (kind === 'recipient') await setRecipientDisplayName(context, ownerId, name);
  return id;
}
