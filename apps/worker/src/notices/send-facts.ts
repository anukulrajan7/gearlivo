// What the sender reads at send time. Every query runs in the caller's transaction, under one organization (NTF-041).
import type pg from 'pg';
import { z } from 'zod';
import { cleanNoticeText, contactVersionStatus } from '@gearlivo/domain';
import type { NoticeCurrentState } from '@gearlivo/domain';
import { noticeSenderSchema } from '@gearlivo/email';
import type { NoticeSender } from '@gearlivo/email';

export interface ContactRef {
  readonly kind: 'customer' | 'recipient';
  readonly id: string;
}

export interface Organization {
  readonly name: string;
  readonly business_contact_email: string;
  readonly timezone: string;
}

export async function readOrganization(client: pg.PoolClient, orgId: string): Promise<Organization | undefined> {
  const { rows } = await client.query<Organization>('SELECT name, business_contact_email, timezone FROM identity.organization WHERE org_id = $1', [orgId]);
  return rows[0];
}

export interface FactSubject {
  readonly rentalId: string | null;
  readonly lineId: string | null;
  readonly claimedEndOn: unknown;
}

export async function readCurrentState(client: pg.PoolClient, orgId: string, subject: FactSubject): Promise<NoticeCurrentState> {
  const rental = await client.query<{ status: string }>('SELECT status FROM rental.rental WHERE org_id = $1 AND id = $2', [orgId, subject.rentalId]);
  const line = await client.query<{ status: string; end_on: string }>('SELECT status, end_on::text AS end_on FROM rental.rental_line WHERE org_id = $1 AND id = $2', [orgId, subject.lineId]);
  return {
    rentalStatus: rental.rows[0]?.status,
    lineStatus: line.rows[0]?.status,
    lineEndOn: line.rows[0]?.end_on,
    claimedEndOn: typeof subject.claimedEndOn === 'string' ? subject.claimedEndOn : undefined,
  };
}

export interface Preferences {
  readonly active: boolean;
  readonly emailEnabled: boolean;
  readonly optedOutTypes: readonly string[];
}

// CUR-028: the preference columns are the store. comms.preference_event is history that nothing writes yet.
export async function readPreferences(client: pg.PoolClient, orgId: string, contact: ContactRef): Promise<Preferences | undefined> {
  const { rows } = await client.query<{ active: boolean; email_enabled: boolean; opted_out_notice_types: string[] }>(
    contact.kind === 'recipient'
      ? `SELECT status = 'active' AS active, email_enabled, opted_out_notice_types FROM customers.recipient WHERE org_id = $1 AND id = $2`
      : `SELECT true AS active, email_enabled, opted_out_notice_types FROM customers.customer WHERE org_id = $1 AND id = $2`,
    [orgId, contact.id],
  );
  const row = rows[0];
  return row && { active: row.active, emailEnabled: row.email_enabled, optedOutTypes: row.opted_out_notice_types };
}

// CUR-020: the address of the active verified version, newest first.
export async function readVerifiedAddress(client: pg.PoolClient, orgId: string, contact: ContactRef, now: Date): Promise<string | undefined> {
  const { rows } = await client.query<{ email: string; proposed_at: Date; kinds: string[] }>(
    `SELECT v.email, v.proposed_at, coalesce(array_agg(e.kind) FILTER (WHERE e.kind IS NOT NULL), '{}') AS kinds
       FROM customers.contact_version v
       LEFT JOIN customers.contact_event e ON e.org_id = v.org_id AND e.contact_version_id = v.id
      WHERE v.org_id = $1 AND v.owner_kind = $2 AND v.owner_id = $3
      GROUP BY v.org_id, v.id
      ORDER BY v.seq DESC`,
    [orgId, contact.kind, contact.id],
  );
  return rows.find((row) => contactVersionStatus(row.kinds, row.proposed_at, now) === 'active')?.email;
}

// NTF-009: contact_changed goes to the address the event snapshotted. The recipient would give the new one.
export async function readPreviousAddress(client: pg.PoolClient, orgId: string, eventId: string | null): Promise<string | undefined> {
  const { rows } = await client.query<{ address: string | null }>(`SELECT payload->>'to' AS address FROM platform.outbox WHERE org_id = $1 AND id = $2 AND topic = 'contact.changed.email'`, [
    orgId,
    eventId,
  ]);
  return rows[0]?.address ?? undefined;
}

export type SenderIdentity =
  | { readonly sender: NoticeSender; readonly dropped: readonly (keyof NoticeSender)[] }
  | { readonly unusable: 'no_reply_to' | 'no_display_name' };

const { shape } = noticeSenderSchema;

// NTF-039: the sender row, else the organization name and business contact email. A bad footer or phone never stops a notice.
export async function readSenderIdentity(client: pg.PoolClient, orgId: string, organization: Organization): Promise<SenderIdentity> {
  const { rows } = await client.query<{ display_name: string; reply_to: string; footer_line: string | null; support_phone: string | null }>(
    'SELECT display_name, reply_to, footer_line, support_phone FROM comms.org_sender WHERE org_id = $1',
    [orgId],
  );
  const row = rows[0];
  const dropped: (keyof NoticeSender)[] = [];
  const displayName = cleanNoticeText(row?.display_name ?? '', 60) ?? cleanNoticeText(organization.name, 60);
  if (displayName === undefined) return { unusable: 'no_display_name' };
  if (row && !shape.replyTo.safeParse(row.reply_to).success) dropped.push('replyTo');
  const replyTo = z.string().safeParse([row?.reply_to, organization.business_contact_email].find((value) => shape.replyTo.safeParse(value).success));
  if (!replyTo.success) return { unusable: 'no_reply_to' };

  const optional = (name: 'footerAddress' | 'supportPhone', value: string | null | undefined): string | undefined => {
    if (value === null || value === undefined || value === '') return undefined;
    if (shape[name].safeParse(value).success) return value;
    dropped.push(name);
    return undefined;
  };
  const footerAddress = optional('footerAddress', row?.footer_line);
  const supportPhone = optional('supportPhone', row?.support_phone);
  return { sender: { displayName, replyTo: replyTo.data, ...(footerAddress === undefined ? {} : { footerAddress }), ...(supportPhone === undefined ? {} : { supportPhone }) }, dropped };
}
