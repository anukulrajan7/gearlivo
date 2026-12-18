import { handoverAcknowledgeOnDeviceSchema } from '@gearlivo/contracts';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { checkClientTime, lockActionInScope } from '../../actions/index.ts';
import { recordDiscrepancy } from '../../discrepancy/index.ts';
import { acknowledgeLine, differentFactsDetail } from '../acknowledge.ts';
import { fail, loadActionLine } from '../shared.ts';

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
  // GP-043, CMD-022: a second acknowledgement of a line with different facts is rejected, and the rejection leaves a custody_fact_rejected discrepancy. It is written here, after
  // the rolled-back command, in its own transaction.
  onRejected: async (context, rejection) => {
    if (rejection.code !== 'INVALID_TRANSITION' || rejection.detail !== differentFactsDetail) return undefined;
    const { tx, actor, input } = context;
    const line = await loadActionLine(tx, actor.orgId, input.action_id, input.rental_line_id);
    if (!line) return undefined;
    await recordDiscrepancy(tx, actor.orgId, {
      kind: 'custody_fact_rejected',
      rentalId: line.rental_id,
      rentalLineId: line.id,
      assetId: line.asset_id,
      actionId: input.action_id,
      sourceCommandType: 'handover.acknowledgeOnDevice',
      actorId: actor.userId,
      commandId: context.commandId,
      clientCreatedAt: input.occurred_at,
    });
    return undefined;
  },
});
