import { ok } from '@gearlivo/domain';
import type { ContactVersionStatus } from '@gearlivo/domain';
import type { BaseContext } from '../../pipeline/define-command.ts';
import { activeVersion, fail, loadVersions } from './shared.ts';
import type { OwnerKind } from './shared.ts';

export type ReadContext = Pick<BaseContext, 'tx' | 'actor' | 'clock'>;

export interface ResolvedContact {
  email: string;
  name: string;
  versionId: string;
}

// CUR-020: the one rule for every sender. The target is read at send time from the active verified version. None for a contact that was never
// verified and for an inactive recipient; the caller then skips the notice and shows "No verified contact".
export async function resolveContact(context: ReadContext, kind: OwnerKind, ownerId: string): Promise<ResolvedContact | undefined> {
  if (kind === 'recipient') {
    const { rows } = await context.tx.query<{ status: string }>('SELECT status FROM customers.recipient WHERE org_id = $1 AND id = $2', [context.actor.orgId, ownerId]);
    if (rows[0]?.status !== 'active') return undefined;
  }
  const active = activeVersion(await loadVersions(context, kind, ownerId));
  return active ? { email: active.email, name: active.name, versionId: active.id } : undefined;
}

// CUR-024: secure-links and notifications call this before they issue a link or a code.
export async function requireVerifiedContact(context: ReadContext, kind: OwnerKind, ownerId: string) {
  const contact = await resolveContact(context, kind, ownerId);
  return contact ? ok(contact) : fail('CONTACT_UNVERIFIED');
}

// CUR-010, CUR-011: rental commands call this when a line is linked to a recipient.
export async function assertRecipientLinkable(context: ReadContext, customerId: string, recipientId: string) {
  const { rows } = await context.tx.query<{ customer_id: string; status: string }>('SELECT customer_id, status FROM customers.recipient WHERE org_id = $1 AND id = $2', [
    context.actor.orgId,
    recipientId,
  ]);
  const recipient = rows[0];
  if (!recipient) return fail('NOT_FOUND');
  if (recipient.customer_id !== customerId) return fail('VALIDATION_FAILED', 'The recipient belongs to another customer');
  if (recipient.status !== 'active') return fail('RECIPIENT_INACTIVE');
  return ok({ recipientId });
}

export interface ContactHistoryRow {
  versionId: string;
  name: string;
  email: string;
  phone: string | null;
  status: ContactVersionStatus;
  method: 'code' | 'carried' | null;
  proposedBy: string;
  proposedAt: Date;
  verifiedAt: Date | undefined;
}

// CUR-023: every version, newest first.
export async function readContactHistory(context: ReadContext, kind: OwnerKind, ownerId: string): Promise<ContactHistoryRow[]> {
  const versions = await loadVersions(context, kind, ownerId);
  const { rows } = await context.tx.query<{ contact_version_id: string; occurred_at: Date }>(
    `SELECT e.contact_version_id, e.occurred_at FROM customers.contact_event e
       JOIN customers.contact_version v ON v.org_id = e.org_id AND v.id = e.contact_version_id
      WHERE e.org_id = $1 AND v.owner_kind = $2 AND v.owner_id = $3 AND e.kind = 'verified'`,
    [context.actor.orgId, kind, ownerId],
  );
  const verifiedAt = new Map(rows.map((row) => [row.contact_version_id, row.occurred_at]));
  return versions.map((v) => ({
    versionId: v.id,
    name: v.name,
    email: v.email,
    phone: v.phone,
    status: v.status,
    method: v.verification_method,
    proposedBy: v.proposed_by,
    proposedAt: v.proposed_at,
    verifiedAt: verifiedAt.get(v.id),
  }));
}
