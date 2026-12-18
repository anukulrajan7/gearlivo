import { handoverAcknowledgeLinkSchema } from '@gearlivo/contracts';
import { defineLinkCommand } from '../links/index.ts';
import { acknowledgeLine } from './acknowledge.ts';
import { fail, linkOutbox } from './shared.ts';

// GP-016..018, LNK-022: the handover_ack endpoint. The link grant is the actor (recipient); it may acknowledge only the line it was issued for, and a line of any other
// rental or recipient is FORBIDDEN. The action is the DELIVER that holds the line, found here because the recipient never sees action ids. It calls the same function as
// handover.acknowledgeOnDevice, so every rule (scan, accessories, evidence, one movement) applies unchanged.
export const handoverAcknowledgeLink = defineLinkCommand({
  type: 'handover.acknowledge',
  purpose: 'handover_ack',
  operation: 'acknowledge',
  consumes: true,
  schema: handoverAcknowledgeLinkSchema,
  effects: async ({ tx, orgId, link, commandId, clock, input }) => {
    const scopedLine = link.scope['rental_line_id'];
    const scopedRental = link.scope['rental_id'];
    const scopedRecipient = link.scope['recipient_id'];
    if (typeof scopedLine !== 'string' || typeof scopedRental !== 'string' || typeof scopedRecipient !== 'string') return fail('FORBIDDEN');
    if (input.rental_line_id !== scopedLine) return fail('FORBIDDEN');
    const line = await tx.query<{ rental_id: string }>('SELECT rental_id FROM rental.rental_line WHERE org_id = $1 AND id = $2', [orgId, scopedLine]);
    if (line.rows[0]?.rental_id !== scopedRental) return fail('FORBIDDEN');

    const held = await tx.query<{ action_id: string }>(
      `SELECT sl.action_id FROM actions.smart_action_line sl JOIN actions.smart_action a ON a.org_id = sl.org_id AND a.id = sl.action_id
        WHERE sl.org_id = $1 AND sl.rental_line_id = $2 AND sl.removed_at IS NULL AND a.type = 'DELIVER' AND a.state IN ('executing', 'completed')
        ORDER BY a.created_at DESC LIMIT 1`,
      [orgId, scopedLine],
    );
    const actionId = held.rows[0]?.action_id;
    if (actionId === undefined) return fail('INVALID_TRANSITION', 'No handover is open for this line');

    return acknowledgeLine(
      { tx, orgId, commandId, clock, outbox: linkOutbox(tx, orgId, link.id, commandId), actor: { type: 'link', id: link.id } },
      { actionId, lineId: scopedLine, signerName: input.signer_name, method: 'link_ack', typedConfirmed: false, acceptTerms: input.accept_terms === true, onlyRecipientId: scopedRecipient },
    );
  },
});
