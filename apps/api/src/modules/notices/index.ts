import { resolveContact } from '../customers/index.ts';
import type { ReadContext } from '../customers/index.ts';
import type { BaseContext } from '../../pipeline/define-command.ts';
import type { Tx } from '../../pipeline/db.ts';

export const noticeTypes = ['reservation_confirmed', 'handover_done', 'return_received'] as const;
export type NoticeType = (typeof noticeTypes)[number];

// CUR-028 stores opt-outs under the notice names of the customers contract; the topics keep the shorter names of GP-034.
const optOutKey: Readonly<Record<NoticeType, string>> = {
  reservation_confirmed: 'rental_reserved',
  handover_done: 'handover_acknowledged',
  return_received: 'line_returned',
};

export type NoticeSkipReason = 'contact_unverified' | 'email_disabled' | 'opted_out' | 'not_found';
export interface NoticeOutcome {
  queued: boolean;
  reason?: NoticeSkipReason;
}

interface NoticeFacts {
  customer_id: string;
  start_on: string;
  end_on: string;
  email_enabled: boolean;
  opted_out_notice_types: string[];
  org_name: string;
  line_count: number;
}

// A link grant has no role, so the notice helper asks only for the org, the actor id, the command id and the outbox.
export type NoticeContext = Pick<BaseContext, 'commandId' | 'outbox'> & ReadContext;

export const noticeTopic = (type: NoticeType): string => `notice.${type}.email`;

// GP-034: one transactional email per (rental, type) to the customer's verified billing contact. Facts only: ids and display values, never money or a token.
// The outbox key is deterministic, so a repeat call for the same rental and type inserts nothing (outbox.add with onConflict 'ignore').
export async function enqueueNotice(tx: Tx, context: NoticeContext, notice: { type: NoticeType; rentalId: string; commandType: string }): Promise<NoticeOutcome> {
  const { actor } = context;
  const { rows } = await tx.query<NoticeFacts>(
    `SELECT r.customer_id, r.start_on::text AS start_on, r.end_on::text AS end_on, c.email_enabled, c.opted_out_notice_types,
            (SELECT name FROM identity.organization WHERE org_id = r.org_id) AS org_name,
            (SELECT count(*)::int FROM rental.rental_line l WHERE l.org_id = r.org_id AND l.rental_id = r.id) AS line_count
       FROM rental.rental r JOIN customers.customer c ON c.org_id = r.org_id AND c.id = r.customer_id
      WHERE r.org_id = $1 AND r.id = $2`,
    [actor.orgId, notice.rentalId],
  );
  const facts = rows[0];
  if (!facts) return skip(tx, context, notice, 'not_found');
  if (!facts.email_enabled) return skip(tx, context, notice, 'email_disabled');
  if (facts.opted_out_notice_types.includes(optOutKey[notice.type])) return skip(tx, context, notice, 'opted_out');
  const contact = await resolveContact(context, 'customer', facts.customer_id);
  if (!contact) return skip(tx, context, notice, 'contact_unverified');

  const payload = {
    to: contact.email,
    orgName: facts.org_name,
    customerName: contact.name,
    rentalRefInterim: rentalRefInterim(notice.rentalId),
    startOn: facts.start_on,
    endOn: facts.end_on,
    lineCount: facts.line_count,
  };
  const queued = await context.outbox.add({ topic: noticeTopic(notice.type), payload, idempotencyKey: `notice:${notice.rentalId}:${notice.type}` }, { onConflict: 'ignore' });
  return { queued };
}

// Interim: not the staff-visible rental ID. Switch to the rental business ID (GP-083, R-1042) when it lands (GP-OQ-28).
export function rentalRefInterim(rentalId: string): string {
  return `R-${rentalId.slice(0, 8).toUpperCase()}`;
}

async function skip(tx: Tx, context: NoticeContext, notice: { type: NoticeType; rentalId: string; commandType: string }, reason: NoticeSkipReason): Promise<NoticeOutcome> {
  await tx.query(
    `INSERT INTO platform.audit_log (org_id, actor_id, action, command_id, command_type, reason, request_id, detail) VALUES ($1, $2, 'notice.skipped', $3, $7, $4, $6, $5::jsonb)`,
    [context.actor.orgId, context.actor.userId, context.commandId, reason, JSON.stringify({ rental_id: notice.rentalId, notice_type: notice.type }), context.commandId, notice.commandType],
  );
  return { queued: false, reason };
}
