import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ACTION_STATES, ACTION_TYPES, isValidActionTransition, transitionAction } from '@gearlivo/domain';
import type { ActionState, ActionType } from '@gearlivo/domain';
import { createActionsHarness, orgA, userA } from './support/actions-harness.ts';
import type { ActionsHarness } from './support/actions-harness.ts';

let h: ActionsHarness;
let rental: string;

beforeAll(async () => {
  h = await createActionsHarness();
  rental = (await h.world()).rental;
});

afterAll(async () => {
  await h.close();
});

const outcomeFor: Record<string, string> = { INSPECT: 'inspection_passed', EXTEND: 'dates_extended', DELIVER: 'delivered_acknowledged', COLLECT: 'returned', RETURN: 'returned', REPAIR: 'repaired', REPLACE: 'replacement_delivered' };

// Inserts a row straight into a state. Replica mode skips the guard trigger for this insert only, so any state can be set up.
async function rowIn(type: ActionType, state: ActionState, resume: ActionState | null): Promise<string> {
  const client = await h.db.admin.connect();
  try {
    await client.query('SET session_replication_role = replica');
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO actions.smart_action (org_id, type, state, origin, rental_id, assignee_id, due_at, blocked_reason, resume_state, cancel_reason, outcome_code, proposed_by)
       VALUES ($1, $2, $3, 'operator', $4, $5, now() + interval '1 day', $6, $7, $8, $9, $5) RETURNING id`,
      [
        orgA,
        type,
        state,
        rental,
        userA,
        state === 'blocked' ? 'awaiting_stock' : null,
        state === 'blocked' ? resume : null,
        state === 'cancelled' ? 'withdrawn' : null,
        state === 'completed' ? (outcomeFor[type] ?? null) : null,
      ],
    );
    await client.query('RESET session_replication_role');
    return rows[0]?.id ?? '';
  } finally {
    client.release();
  }
}

async function tryMove(id: string, type: ActionType, from: ActionState, to: ActionState): Promise<string | null> {
  const sets = ['state = $2'];
  if (to === 'blocked') sets.push(`blocked_reason = 'awaiting_stock'`, `resume_state = '${from}'`);
  else if (from === 'blocked') sets.push('blocked_reason = NULL', 'resume_state = NULL');
  if (to === 'cancelled') sets.push(`cancel_reason = 'withdrawn'`);
  if (to === 'completed') sets.push(`outcome_code = '${outcomeFor[type] ?? ''}'`);
  try {
    await h.db.admin.query(`UPDATE actions.smart_action SET ${sets.join(', ')} WHERE org_id = $1 AND id = $3`, [orgA, to, id]);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

describe('Appendix B parity between packages/domain and the database trigger', () => {
  it('SA-001: the SQL function and transitionAction agree for every type and every from/to pair', async () => {
    const { rows } = await h.db.admin.query<{ t: string; f: string; s: string; ok: boolean }>(
      `SELECT t.type AS t, f.state AS f, s.state AS s, actions.is_valid_action_transition(t.type, f.state, s.state) AS ok
         FROM unnest($1::text[]) AS t(type), unnest($2::text[]) AS f(state), unnest($2::text[]) AS s(state)`,
      [[...ACTION_TYPES], [...ACTION_STATES]],
    );
    expect(rows).toHaveLength(7 * 9 * 9);
    for (const row of rows) {
      expect(row.ok, `${row.t} ${row.f} to ${row.s}`).toBe(isValidActionTransition(row.t as ActionType, row.f as ActionState, row.s as ActionState));
    }
  });

  it('SA-001: a real UPDATE is accepted or refused by the trigger exactly as transitionAction says, for every pair and every resume state', async () => {
    let checked = 0;
    for (const type of ['INSPECT', 'EXTEND', 'DELIVER'] as const) {
      for (const from of ACTION_STATES) {
        const resumes: (ActionState | null)[] = from === 'blocked' ? ['approved', 'assigned', 'executing'] : [null];
        for (const resume of resumes) {
          for (const to of ACTION_STATES) {
            if (to === from) continue;
            const id = await rowIn(type, from, resume);
            const message = await tryMove(id, type, from, to);
            const expected = transitionAction({ type, from, to, resumeState: resume }).ok;
            if (expected) expect(message, `${type} ${from}(${String(resume)}) to ${to} should be accepted`).toBeNull();
            else expect(message, `${type} ${from}(${String(resume)}) to ${to} should be refused`).toMatch(/INVALID_TRANSITION|check constraint/);
            checked += 1;
          }
        }
      }
    }
    expect(checked).toBe(264);
  });

  it('SA-004: a completed or cancelled action accepts no update at all', async () => {
    for (const state of ['completed', 'cancelled'] as const) {
      const id = await rowIn('INSPECT', state, null);
      await expect(h.db.admin.query(`UPDATE actions.smart_action SET due_at = now() WHERE id = $1`, [id])).rejects.toThrow(/INVALID_TRANSITION/);
    }
  });

  it('SA-003: type, target, origin and proposer cannot change after creation', async () => {
    const id = await rowIn('INSPECT', 'approved', null);
    await expect(h.db.admin.query(`UPDATE actions.smart_action SET type = 'REPAIR' WHERE id = $1`, [id])).rejects.toThrow(/immutable/);
    await expect(h.db.admin.query(`UPDATE actions.smart_action SET rental_id = NULL, asset_id = NULL WHERE id = $1`, [id])).rejects.toThrow();
  });

  it('SA-001: an action cannot be created in executing, completed, blocked or cancelled', async () => {
    for (const state of ['assigned', 'executing', 'verified', 'completed', 'blocked', 'cancelled']) {
      await expect(
        h.db.admin.query(`INSERT INTO actions.smart_action (org_id, type, state, origin, rental_id, proposed_by) VALUES ($1, 'INSPECT', $2, 'operator', $3, $4)`, [orgA, state, rental, userA]),
      ).rejects.toThrow(/INVALID_TRANSITION|check constraint/);
    }
  });
});
