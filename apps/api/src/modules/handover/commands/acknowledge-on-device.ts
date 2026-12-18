import { handoverAcknowledgeOnDeviceSchema } from '@gearlivo/contracts';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { checkClientTime, lockActionInScope } from '../../actions/index.ts';
import { acknowledgeLine } from '../acknowledge.ts';
import { fail } from '../shared.ts';

// GP-016, GP-043, GP-047, GP-073: one command per line, so each line gets its own acknowledgement, movement and result. The signer's name is typed by the recipient.
// The actor scope (a warehouse user only for an action assigned to them) is checked on the unlocked then the locked action before the shared function runs.
export const handoverAcknowledgeOnDevice = defineCommand({
  type: 'handover.acknowledgeOnDevice',
  permission: 'handover.complete',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: handoverAcknowledgeOnDeviceSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const scoped = await lockActionInScope(context, 'action.start', input.action_id);
    if (!scoped.ok) return scoped;
    const badTime = checkClientTime(context, 'occurred_at', input.occurred_at);
    if (badTime) return badTime;
    if (scoped.value.type !== 'DELIVER') return fail('VALIDATION_FAILED', 'Invalid fields: action_id (not a DELIVER)');
    return acknowledgeLine(
      { tx, orgId: actor.orgId, commandId: context.commandId, clock: context.clock, outbox: context.outbox, actor: { type: 'user', id: actor.userId } },
      {
        actionId: input.action_id,
        lineId: input.rental_line_id,
        signerName: input.signer_name,
        method: 'signature',
        signatureEvidenceId: input.signature_evidence_id,
        typedConfirmed: input.typed_confirmation === true,
        acceptTerms: input.accept_terms === true,
        occurredAt: input.occurred_at,
      },
    );
  },
});
