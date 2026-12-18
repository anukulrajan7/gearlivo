import { ok, transitionAsset } from '@gearlivo/domain';
import type { Clock, Result } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';
import type { DomainError, Outbox } from '../../pipeline/define-command.ts';
import { appendActionEvent, completeDeliver, isUniqueViolation, lockActionRow } from '../actions/index.ts';
import { enqueueNotice } from '../notices/index.ts';
import { lockRental } from '../rentals/index.ts';
import { activeScan, fail, loadActionLine } from './shared.ts';

export interface AcknowledgeEnv {
  tx: Tx;
  orgId: string;
  commandId: string;
  clock: Clock;
  outbox: Outbox;
  /** A staff member (user id) or a link grant (link id). The same function serves both, so the same rules apply (GP-016). */
  actor: { type: 'user' | 'link'; id: string };
}

export interface AcknowledgeRequest {
  actionId: string;
  lineId: string;
  signerName: string;
  method: 'signature' | 'link_ack';
  signatureEvidenceId?: string | undefined;
  typedConfirmed: boolean;
  acceptTerms: boolean;
  occurredAt?: string | undefined;
  /** The link path pins the recipient the link was issued for; a line of anyone else is FORBIDDEN (LNK-002). */
  onlyRecipientId?: string | undefined;
}

interface AckRow {
  id: string;
  action_id: string;
  rental_id: string;
  asset_id: string;
  movement_id: string;
  method: string;
  signer_name: string;
  actor_id: string;
}

function summary(ack: AckRow, lineId: string, actionState: string, rentalStatus: string, replayed: boolean): Record<string, unknown> {
  return {
    acknowledgement_id: ack.id,
    rental_line_id: lineId,
    rental_id: ack.rental_id,
    asset_id: ack.asset_id,
    movement_id: ack.movement_id,
    action_id: ack.action_id,
    method: ack.method,
    action_state: actionState,
    rental_status: rentalStatus,
    already_acknowledged: replayed,
  };
}

// GP-043: the same facts again (same line, same actor, same signer and method) answer with the original result. Anything else on an acknowledged line is INVALID_TRANSITION, and the
// on-device command's onRejected writes the custody_fact_rejected discrepancy for it (CMD-022). The link path has no onRejected hook yet: a link with other facts is still rejected, with no discrepancy.
export const differentFactsDetail = 'This line is already acknowledged with different facts';

async function existingAck(env: AcknowledgeEnv, request: AcknowledgeRequest): Promise<Result<Record<string, unknown>, DomainError> | undefined> {
  const { rows } = await env.tx.query<AckRow>(
    `SELECT id, action_id, rental_id, asset_id, movement_id, method, signer_name, actor_id FROM rental.handover_ack WHERE org_id = $1 AND rental_line_id = $2`,
    [env.orgId, request.lineId],
  );
  const ack = rows[0];
  if (!ack) return undefined;
  const same = ack.actor_id === env.actor.id && ack.method === request.method && ack.signer_name === request.signerName;
  if (!same) return fail('INVALID_TRANSITION', differentFactsDetail);
  const state = await env.tx.query<{ action_state: string; rental_status: string }>(
    `SELECT a.state AS action_state, r.status AS rental_status FROM actions.smart_action a, rental.rental r WHERE a.org_id = $1 AND a.id = $2 AND r.org_id = $1 AND r.id = $3`,
    [env.orgId, ack.action_id, ack.rental_id],
  );
  return ok(summary(ack, request.lineId, state.rows[0]?.action_state ?? '', state.rows[0]?.rental_status ?? '', true));
}

interface Unresolved {
  accessories: string[];
}

// GP-012, GP-080, CMD-022: only answers and waivers recorded after the line's latest accepted scan count. An answer is placed by its device time (client_created_at) and the scan
// by its own, so an offline answer that syncs late keeps its true order; a record with no device time is placed by the server time. A waiver is online-only (GP-OQ-10): server time.
async function unresolvedAccessories(tx: Tx, orgId: string, lineId: string, required: readonly string[], since: Date): Promise<Unresolved> {
  if (required.length === 0) return { accessories: [] };
  const answers = await tx.query<{ item_name: string; answer: string }>(
    `SELECT DISTINCT ON (item_name) item_name, answer FROM rental.handover_accessory WHERE org_id = $1 AND rental_line_id = $2 AND coalesce(client_created_at, recorded_at) > $3 ORDER BY item_name, seq DESC`,
    [orgId, lineId, since],
  );
  const waived = await tx.query<{ item_name: string }>('SELECT DISTINCT item_name FROM rental.handover_waiver WHERE org_id = $1 AND rental_line_id = $2 AND waived_at > $3', [orgId, lineId, since]);
  const packed = new Set(answers.rows.filter((row) => row.answer === 'packed').map((row) => row.item_name));
  const waivedNames = new Set(waived.rows.map((row) => row.item_name));
  return { accessories: required.filter((name) => !packed.has(name) && !waivedNames.has(name)) };
}

// GP-013, GP-080, CMD-022: at least one stored photo or video of this line, captured after the line's latest accepted scan. The spec counts evidence per laptop (GP-068, GP-S12 "photos per laptop"),
// so evidence of another line or of the whole action does not stand in for this one. captured_at is the device time of the capture and the scan is placed by its device time, so a photo
// stored before a late scan arrives still counts. A signature image is not handover evidence.
async function hasHandoverEvidence(tx: Tx, orgId: string, lineId: string, since: Date): Promise<boolean> {
  const { rows } = await tx.query(
    `SELECT 1 FROM evidence.evidence_item
      WHERE org_id = $1 AND step = 'handover' AND status = 'stored' AND kind IN ('photo', 'video') AND captured_at > $3 AND rental_line_id = $2 LIMIT 1`,
    [orgId, lineId, since],
  );
  return rows.length > 0;
}

// The one acknowledgement both the on-device command and the link run (GP-016, GP-043). Per line: one acknowledgement row, one custody movement from the stock
// location to the recipient, the unit moves to out, the line to out, the rental to active on its first dispatch (GP-008), and the DELIVER completes with the
// last open line (SA-063, B20). Lock order is action, rental, unit, so two devices on one line queue on the action and the second sees the first one's rows.
export async function acknowledgeLine(env: AcknowledgeEnv, request: AcknowledgeRequest): Promise<Result<Record<string, unknown>, DomainError>> {
  const { tx, orgId } = env;
  const action = await lockActionRow(tx, orgId, request.actionId);
  if (!action) return fail('NOT_FOUND');
  const line = await loadActionLine(tx, orgId, action.id, request.lineId);
  if (!line) return fail('VALIDATION_FAILED', 'Invalid fields: rental_line_id (not a line of this action)');
  if (request.onlyRecipientId !== undefined && line.recipient_id !== request.onlyRecipientId) return fail('FORBIDDEN');

  const earlier = await existingAck(env, request);
  if (earlier) return earlier;

  if (action.type !== 'DELIVER') return fail('VALIDATION_FAILED', 'Invalid fields: action_id (not a DELIVER)');
  if (action.state !== 'executing') return fail('INVALID_TRANSITION', `A ${action.state} action takes no acknowledgement`);
  if (line.status !== 'reserved') return fail('INVALID_TRANSITION', `A ${line.status} line cannot be acknowledged`);

  const rental = await lockRental(tx, orgId, line.rental_id);
  if (!rental) return fail('NOT_FOUND', 'rental');
  const locked = await tx.query<{ status: string }>('SELECT status FROM rental.rental_line WHERE org_id = $1 AND id = $2 FOR UPDATE', [orgId, line.id]);
  if (locked.rows[0]?.status !== 'reserved') return fail('INVALID_TRANSITION', `A ${locked.rows[0]?.status ?? 'missing'} line cannot be acknowledged`);
  if (rental.status !== 'reserved' && rental.status !== 'active') return fail('INVALID_TRANSITION', `A ${rental.status} rental takes no handover`);

  const scan = await activeScan(tx, orgId, line.id);
  if (!scan) return fail('INVALID_TRANSITION', 'The unit has no accepted scan');

  const priorAcks = await tx.query('SELECT 1 FROM rental.handover_ack WHERE org_id = $1 AND rental_id = $2 LIMIT 1', [orgId, rental.id]);
  const firstAck = (priorAcks.rowCount ?? 0) === 0;
  if (firstAck && !request.acceptTerms) return fail('VALIDATION_FAILED', 'Invalid fields: accept_terms (the first acknowledgement accepts the terms)');

  if (request.signatureEvidenceId !== undefined) {
    const evidence = await tx.query(`SELECT 1 FROM evidence.evidence_item WHERE org_id = $1 AND id = $2 AND kind = 'signature' AND status = 'stored'`, [orgId, request.signatureEvidenceId]);
    if ((evidence.rowCount ?? 0) === 0) return fail('VALIDATION_FAILED', 'Invalid fields: signature_evidence_id');
  }

  const unresolved = await unresolvedAccessories(tx, orgId, line.id, line.required_accessories.map((item) => item.name), scan.effective_at);
  if (unresolved.accessories.length > 0) return fail('ACCESSORY_UNRESOLVED', `Unresolved: ${unresolved.accessories.join(', ')}`, { accessories: unresolved.accessories });
  if (!(await hasHandoverEvidence(tx, orgId, line.id, scan.effective_at))) return fail('EVIDENCE_MISSING', 'Missing: handover evidence');

  const unit = await tx.query<{ state: Parameters<typeof transitionAsset>[0] }>('SELECT state FROM catalog.asset_unit WHERE org_id = $1 AND id = $2 FOR UPDATE', [orgId, line.asset_id]);
  const unitState = unit.rows[0]?.state;
  if (!unitState) return fail('NOT_FOUND', 'asset');
  const move = transitionAsset(unitState, 'out');
  if (!move.ok) return fail('INVALID_TRANSITION', `${unitState} to out`);

  const now = env.clock.now();
  const custody = await tx.query<{ to_custody_type: string; to_custody_ref: string | null }>(
    'SELECT to_custody_type, to_custody_ref FROM catalog.movement WHERE org_id = $1 AND asset_id = $2 ORDER BY seq DESC LIMIT 1',
    [orgId, line.asset_id],
  );
  const from = custody.rows[0] ?? { to_custody_type: 'stock_location', to_custody_ref: null };
  await tx.query('SAVEPOINT acknowledge_line');
  const movement = await tx.query<{ id: string }>(
    `INSERT INTO catalog.movement (org_id, asset_id, from_custody_type, from_custody_ref, to_custody_type, to_custody_ref, method, actor_id, command_id, occurred_at, client_created_at)
     VALUES ($1, $2, $3, $4, 'recipient', $5, $6, $7, $8, $9, $10) RETURNING id`,
    [orgId, line.asset_id, from.to_custody_type, from.to_custody_ref, line.recipient_id, request.method, env.actor.id, env.commandId, now, request.occurredAt ?? null],
  );
  const movementId = movement.rows[0]?.id ?? '';
  await tx.query(`UPDATE catalog.asset_unit SET state = 'out' WHERE org_id = $1 AND id = $2`, [orgId, line.asset_id]);
  await tx.query(`UPDATE rental.reservation SET status = 'active' WHERE org_id = $1 AND rental_line_id = $2 AND status = 'held'`, [orgId, line.id]);
  await tx.query(`UPDATE rental.rental_line SET status = 'out', dispatched_at = $3, updated_at = $3 WHERE org_id = $1 AND id = $2`, [orgId, line.id, now]);
  if (rental.status === 'reserved') await tx.query(`UPDATE rental.rental SET status = 'active' WHERE org_id = $1 AND id = $2`, [orgId, rental.id]);

  const terms = await tx.query<{ terms_version: string | null }>('SELECT terms_version FROM rental.rental WHERE org_id = $1 AND id = $2', [orgId, rental.id]);
  const termsVersion = terms.rows[0]?.terms_version ?? 'unpinned';
  let inserted;
  try {
      inserted = await tx.query<AckRow>(
      `INSERT INTO rental.handover_ack (org_id, action_id, rental_id, rental_line_id, asset_id, recipient_id, movement_id, method, signer_name, signature_evidence_id, typed_confirmed,
                                        terms_version, terms_accepted, actor_type, actor_id, command_id, client_created_at, acknowledged_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
       RETURNING id, action_id, rental_id, asset_id, movement_id, method, signer_name, actor_id`,
      [
        orgId,
        action.id,
        rental.id,
        line.id,
        line.asset_id,
        line.recipient_id,
        movementId,
        request.method,
        request.signerName,
        request.signatureEvidenceId ?? null,
        request.typedConfirmed,
        termsVersion,
        firstAck,
        env.actor.type,
        env.actor.id,
        env.commandId,
        request.occurredAt ?? null,
        now,
      ],
    );
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    await tx.query('ROLLBACK TO SAVEPOINT acknowledge_line');
    return (await existingAck(env, request)) ?? fail('INVALID_TRANSITION', 'This line is already acknowledged');
  }
  const ack = inserted.rows[0];
  if (!ack) return fail('INTERNAL');

  const eventContext = { tx, commandId: env.commandId, clock: env.clock, actor: { orgId, userId: env.actor.id } };
  await appendActionEvent(eventContext, {
    actionId: action.id,
    kind: 'effect_recorded',
    fromState: 'executing',
    toState: 'executing',
    actorType: env.actor.type,
    effect: { kind: 'handover', movement_id: movementId, rental_line_id: line.id },
    ...(request.occurredAt === undefined ? {} : { clientOccurredAt: request.occurredAt }),
  });

  const open = await tx.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM actions.smart_action_line sl JOIN rental.rental_line l ON l.org_id = sl.org_id AND l.id = sl.rental_line_id
      WHERE sl.org_id = $1 AND sl.action_id = $2 AND sl.removed_at IS NULL AND l.status NOT IN ('out', 'released', 'returned')`,
    [orgId, action.id],
  );
  let actionState: string = action.state;
  if ((open.rows[0]?.n ?? 0) === 0) {
    const completed = await completeDeliver({ ...eventContext, outbox: env.outbox, actorType: env.actor.type }, action, { kind: 'handover', movement_id: movementId, rental_line_id: line.id });
    if (!completed.ok) return completed;
    actionState = 'completed';
  }

  if (firstAck) {
    const rendered = await tx.query('SELECT 1 FROM rental.contract_document WHERE org_id = $1 AND rental_id = $2 AND terms_version = $3', [orgId, rental.id, termsVersion]);
    if ((rendered.rowCount ?? 0) === 0) {
      await env.outbox.add({ topic: 'rental.contract.render', payload: { rentalId: rental.id, termsVersion }, idempotencyKey: `${env.commandId}:${rental.id}` });
    }
    await enqueueNotice(
      tx,
      { tx, commandId: env.commandId, outbox: env.outbox, clock: env.clock, actor: { orgId, userId: env.actor.id } },
      { type: 'handover_done', rentalId: rental.id, commandType: env.actor.type === 'link' ? 'handover.acknowledge' : 'handover.acknowledgeOnDevice' },
    );
  }

  return ok(summary(ack, line.id, actionState, rental.status === 'reserved' ? 'active' : rental.status, false));
}
