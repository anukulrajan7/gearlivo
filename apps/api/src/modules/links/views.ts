import type { LinkPurpose } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';
import type { LinkRow } from './store.ts';

// LNK-014, LNK-015, LNK-037: the purpose-limited view model. Every field is named here; nothing is a row. The scope is re-checked against the
// organization on every resolve (the line must still exist, belong to the scoped recipient, and be in this organization), so a link whose
// resource is gone resolves to nothing and the caller answers LINK_INVALID.
export type ViewBuilder = (tx: Tx, orgId: string, link: LinkRow) => Promise<Record<string, unknown> | undefined>;

// handover_ack (GP-017): the device of that one handover, its due date, the accessories to be packed and the pinned terms version, the organization time zone (a setting, not personal data; the page formats the expiry with it), and the id of the one line the link was issued for (the acknowledge payload names it again, LNK-002). Nothing else of the rental.
const handoverAck: ViewBuilder = async (tx, orgId, link) => {
  const lineId = link.scope['rental_line_id'];
  const recipientId = link.scope['recipient_id'];
  if (typeof lineId !== 'string' || typeof recipientId !== 'string') return undefined;
  const { rows } = await tx.query<{ model: string; serial_last4: string; due_on: string; accessories: { name: string; quantity: number }[]; terms_version: string | null; time_zone: string }>(
    `SELECT m.make || ' ' || m.name AS model, right(u.serial, 4) AS serial_last4, l.end_on::text AS due_on, m.required_accessories AS accessories, r.terms_version, o.timezone AS time_zone
       FROM rental.rental_line l
       JOIN rental.rental r ON r.org_id = l.org_id AND r.id = l.rental_id
       JOIN identity.organization o ON o.org_id = l.org_id
       JOIN catalog.asset_unit u ON u.org_id = l.org_id AND u.id = l.asset_id
       JOIN catalog.model m ON m.org_id = u.org_id AND m.id = u.model_id
      WHERE l.org_id = $1 AND l.id = $2 AND l.recipient_id = $3`,
    [orgId, lineId, recipientId],
  );
  const row = rows[0];
  return row ? { rental_line_id: lineId, device: { model: row.model, serial_last4: row.serial_last4 }, due_on: row.due_on, accessories: row.accessories, terms_version: row.terms_version, time_zone: row.time_zone } : undefined;
};

export type ViewBuilders = Readonly<Partial<Record<LinkPurpose, ViewBuilder>>>;

export const defaultViewBuilders: ViewBuilders = { handover_ack: handoverAck };
