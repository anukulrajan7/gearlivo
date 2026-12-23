import type pg from 'pg';
import { z } from 'zod';
import { orgNoticeCatalogue, orgNoticeTypesSentInV1 } from '@gearlivo/contracts';
import type { OrgNoticeType } from '@gearlivo/contracts';
import { cleanNoticeText, isIsoDate, isPastSendBy, orgDateOf, sendByOf } from '@gearlivo/domain';
import type { Clock } from '@gearlivo/domain';
import type { Logger } from '../logger.ts';
import type { OutboxRef } from '../outbox-relay.ts';

export interface PlannerDeps {
  pool: pg.Pool;
  logger: Logger;
  clock: Clock;
}

export type PlanSkipReason = 'event_not_found' | 'no_notice_for_topic' | 'not_sent_in_v1' | 'past_send_by' | 'handled_by_old_path';

export type PlanResult =
  | { readonly outcome: 'planned' | 'already_planned'; readonly noticeType: OrgNoticeType; readonly noticeId: string }
  | { readonly outcome: 'skipped'; readonly reason: PlanSkipReason; readonly noticeType?: OrgNoticeType }
  | { readonly outcome: 'unusable_field'; readonly noticeType: OrgNoticeType; readonly fields: readonly string[] };

export class NoticePayloadError extends Error {
  override readonly name = 'NoticePayloadError';
  constructor(
    readonly topic: string,
    readonly fields: readonly string[],
  ) {
    super(`${topic}: invalid fields: ${fields.join(', ')}`);
  }
}

export class NoticeSourceError extends Error {
  override readonly name = 'NoticeSourceError';
  constructor(
    readonly topic: string,
    readonly missing: 'rental' | 'contact_version' | 'organization',
  ) {
    super(`${topic}: ${missing} not found`);
  }
}

// The older notice.* topics and action.state_changed are the only records of the types v1 does not send (NTF-057).
const noticeTypeOfTopic: ReadonlyMap<string, OrgNoticeType> = new Map([
  ['rental.reserved', 'rental_reserved'],
  ['contact.changed.email', 'contact_changed'],
  ['notice.handover_done.email', 'handover_acknowledged'],
  ['notice.return_received.email', 'line_returned'],
  ['action.state_changed', 'action_status_changed'],
]);

const isoDate = z.string().refine(isIsoDate);
const rentalReservedSchema = z.object({ rental_id: z.uuid(), customer_id: z.uuid(), start_on: isoDate, end_on: isoDate });
// The sender reads `to` from this row, so it is checked here although the notice does not keep it.
const contactChangedSchema = z.object({ to: z.email(), customerName: z.string().min(1) });

interface EventRow {
  topic: string;
  payload: unknown;
  command_id: string;
  idempotency_key: string;
  created_at: Date;
}

interface Draft {
  readonly recipientKind: 'billing_contact' | 'recipient';
  readonly recipientId: string;
  readonly subjectKind: 'rental' | 'customer';
  readonly subjectId: string;
  readonly fields: Readonly<Record<string, string | number>>;
}

type Drafted = { readonly draft: Draft } | { readonly handledByOldPath: true } | { readonly unusable: readonly string[] };

function parsePayload<T>(schema: z.ZodType<T>, event: EventRow): T {
  const parsed = schema.safeParse(event.payload);
  if (parsed.success) return parsed.data;
  throw new NoticePayloadError(event.topic, [...new Set(parsed.error.issues.map((issue) => issue.path.join('.') || '(payload)'))]);
}

async function draftRentalReserved(client: pg.PoolClient, orgId: string, event: EventRow): Promise<Drafted> {
  const payload = parsePayload(rentalReservedSchema, event);
  const older = await client.query(`SELECT 1 FROM platform.outbox WHERE org_id = $1 AND topic = 'notice.reservation_confirmed.email' AND idempotency_key = $2`, [
    orgId,
    `notice:${payload.rental_id}:reservation_confirmed`,
  ]);
  if (older.rows.length > 0) return { handledByOldPath: true };
  const { rows } = await client.query<{ line_count: number }>(
    `SELECT (SELECT count(*)::int FROM rental.rental_line l WHERE l.org_id = r.org_id AND l.rental_id = r.id) AS line_count
       FROM rental.rental r WHERE r.org_id = $1 AND r.id = $2 AND r.customer_id = $3`,
    [orgId, payload.rental_id, payload.customer_id],
  );
  const rental = rows[0];
  if (!rental || rental.line_count === 0) throw new NoticeSourceError(event.topic, 'rental');
  return {
    draft: {
      recipientKind: 'billing_contact',
      recipientId: payload.customer_id,
      subjectKind: 'rental',
      subjectId: payload.rental_id,
      // The reference the older confirmation mail shows (GP-OQ-28).
      fields: { ref: `R-${payload.rental_id.slice(0, 8).toUpperCase()}`, count: rental.line_count, startDate: payload.start_on, endDate: payload.end_on },
    },
  };
}

async function draftContactChanged(client: pg.PoolClient, orgId: string, event: EventRow): Promise<Drafted> {
  const payload = parsePayload(contactChangedSchema, event);
  // contact.verify keys this event `<command id>:<id of the replaced contact version>`, the only place that says whose contact changed.
  const versionId = z.uuid().safeParse(event.idempotency_key.slice(event.command_id.length + 1));
  if (!event.idempotency_key.startsWith(`${event.command_id}:`) || !versionId.success) throw new NoticePayloadError(event.topic, ['idempotency_key']);
  const { rows } = await client.query<{ owner_kind: 'customer' | 'recipient'; owner_id: string; customer_id: string }>(
    `SELECT v.owner_kind, v.owner_id, c.id AS customer_id
       FROM customers.contact_version v
       LEFT JOIN customers.recipient r ON v.owner_kind = 'recipient' AND r.org_id = v.org_id AND r.id = v.owner_id
       JOIN customers.customer c ON c.org_id = v.org_id AND c.id = CASE v.owner_kind WHEN 'customer' THEN v.owner_id ELSE r.customer_id END
      WHERE v.org_id = $1 AND v.id = $2`,
    [orgId, versionId.data],
  );
  const owner = rows[0];
  if (!owner) throw new NoticeSourceError(event.topic, 'contact_version');
  const zone = await client.query<{ timezone: string }>('SELECT timezone FROM identity.organization WHERE org_id = $1', [orgId]);
  const timeZone = zone.rows[0]?.timezone;
  if (timeZone === undefined) throw new NoticeSourceError(event.topic, 'organization');
  const customerName = cleanNoticeText(payload.customerName, 200);
  if (customerName === undefined) return { unusable: ['customerName'] };
  return {
    draft: {
      recipientKind: owner.owner_kind === 'customer' ? 'billing_contact' : 'recipient',
      recipientId: owner.owner_id,
      subjectKind: 'customer',
      subjectId: owner.customer_id,
      // The event's changedOn is a UTC date, which is the wrong day near midnight.
      fields: { customerName, date: orgDateOf(event.created_at, timeZone) },
    },
  };
}

async function existingNotice(client: pg.PoolClient, orgId: string, eventId: string): Promise<string | undefined> {
  const { rows } = await client.query<{ id: string }>('SELECT id FROM comms.notice WHERE org_id = $1 AND event_id = $2', [orgId, eventId]);
  return rows[0]?.id;
}

async function planInTransaction(client: pg.PoolClient, now: Date, ref: OutboxRef): Promise<{ result: PlanResult; topic?: string }> {
  // No row lock: the relay may hold one on this row while it calls here. The unique keys of comms.notice keep the plan single.
  const found = await client.query<EventRow>('SELECT topic, payload, command_id, idempotency_key, created_at FROM platform.outbox WHERE org_id = $1 AND id = $2', [ref.orgId, ref.id]);
  const event = found.rows[0];
  if (!event) return { result: { outcome: 'skipped', reason: 'event_not_found' } };
  const { topic } = event;
  const noticeType = noticeTypeOfTopic.get(topic);
  if (noticeType === undefined) return { topic, result: { outcome: 'skipped', reason: 'no_notice_for_topic' } };
  const skipped = (reason: PlanSkipReason) => ({ topic, result: { outcome: 'skipped', reason, noticeType } as const });
  if (!orgNoticeTypesSentInV1.includes(noticeType)) return skipped('not_sent_in_v1');

  const planned = await existingNotice(client, ref.orgId, ref.id);
  if (planned !== undefined) return { topic, result: { outcome: 'already_planned', noticeType, noticeId: planned } };

  const sendBy = sendByOf(orgNoticeCatalogue[noticeType].sendBy, { eventAt: event.created_at });
  if (sendBy === undefined) throw new Error(`No send-by time for ${noticeType}`);
  if (isPastSendBy(now, sendBy)) return skipped('past_send_by');

  const drafted = await (noticeType === 'rental_reserved' ? draftRentalReserved : draftContactChanged)(client, ref.orgId, event);
  if ('handledByOldPath' in drafted) return skipped('handled_by_old_path');
  if ('unusable' in drafted) return { topic, result: { outcome: 'unusable_field', noticeType, fields: drafted.unusable } };

  const { draft } = drafted;
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO comms.notice (org_id, type, event_id, recipient_kind, recipient_id, subject_kind, subject_id, fields, send_by, dedupe_key)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10) ON CONFLICT DO NOTHING RETURNING id`,
    [ref.orgId, noticeType, ref.id, draft.recipientKind, draft.recipientId, draft.subjectKind, draft.subjectId, JSON.stringify(draft.fields), sendBy, `event:${ref.id}:${draft.recipientKind}`],
  );
  const noticeId = inserted.rows[0]?.id;
  if (noticeId === undefined) {
    // Another worker committed this event between the look-up above and the insert.
    const winner = await existingNotice(client, ref.orgId, ref.id);
    if (winner === undefined) throw new Error('Notice conflict without a notice for the event');
    return { topic, result: { outcome: 'already_planned', noticeType, noticeId: winner } };
  }
  await client.query('INSERT INTO comms.send_job (org_id, notice_id, next_try_at) VALUES ($1, $2, clock_timestamp())', [ref.orgId, noticeId]);
  return { topic, result: { outcome: 'planned', noticeType, noticeId } };
}

// NTF-002: one outbox event becomes at most one notice and its send job, in one transaction, so it is safe to call again after any failure.
// It reads the event and never marks it: publishing stays with the caller.
export async function planNotice(deps: PlannerDeps, ref: OutboxRef): Promise<PlanResult> {
  const client = await deps.pool.connect();
  let planned: Awaited<ReturnType<typeof planInTransaction>>;
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.org_id', $1, true)`, [ref.orgId]);
    planned = await planInTransaction(client, deps.clock.now(), ref);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  const { result, topic } = planned;
  const entry = { orgId: ref.orgId, outboxId: ref.id, topic, ...result };
  if (result.outcome === 'unusable_field') deps.logger.error(entry, 'notice not planned: a field has nothing visible to show');
  else deps.logger.info(entry, 'notice plan');
  return result;
}
