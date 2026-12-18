import { actionAddObservationSchema } from '@gearlivo/contracts';
import { ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import { fail, isUniqueViolation, loadAction } from '../shared.ts';

// SA-043, SA-044: one plain-text note on one of the caller's own events. No reply, edit, delete or notification. Online-only in v1 (SA-073).
export const actionAddObservation = defineCommand({
  type: 'action.addObservation',
  permission: 'action.addObservation',
  schemaVersion: 1,
  deferredScopes: ['assigned'],
  schema: actionAddObservationSchema,
  rules: async (context) => {
    const { input, tx, actor } = context;
    const action = await loadAction(tx, actor.orgId, input.action_id);
    if (!action) return fail('NOT_FOUND');
    if (!context.requireScope('action.addObservation', { assigneeId: action.assignee_id })) return fail('FORBIDDEN');

    const event = await tx.query<{ actor_type: string; actor_id: string | null }>(
      'SELECT actor_type, actor_id FROM actions.action_event WHERE org_id = $1 AND id = $2 AND action_id = $3',
      [actor.orgId, input.event_id, action.id],
    );
    const row = event.rows[0];
    if (!row) return fail('NOT_FOUND');
    if (row.actor_type !== 'user' || row.actor_id !== actor.userId) return fail('FORBIDDEN');

    const existing = await tx.query('SELECT 1 FROM actions.action_note WHERE org_id = $1 AND event_id = $2', [actor.orgId, input.event_id]);
    if (existing.rowCount) return fail('OBSERVATION_EXISTS');
    try {
      const note = await tx.query<{ id: string }>(`INSERT INTO actions.action_note (org_id, event_id, author_id, body) VALUES ($1, $2, $3, $4) RETURNING id`, [actor.orgId, input.event_id, actor.userId, input.body]);
      return ok({ note_id: note.rows[0]?.id ?? '', event_id: input.event_id });
    } catch (error) {
      if (isUniqueViolation(error)) return fail('OBSERVATION_EXISTS');
      throw error;
    }
  },
});
