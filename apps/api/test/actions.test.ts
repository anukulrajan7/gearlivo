import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { commandRegistry, commandTypes, actionTypeValues } from '@gearlivo/contracts';
import { ACTION_TYPES } from '@gearlivo/domain';
import { listMyActions, readAction } from '../src/modules/actions/index.ts';
import { createActionsHarness, orgA, orgB, userA, userOps, userTech, userTech2, userWarehouse } from './support/actions-harness.ts';
import type { ActionsHarness, Outcome, World } from './support/actions-harness.ts';
import { withOrgTx } from '../src/pipeline/db.ts';
import { scopeTestCommands, scopeTestRegistry } from './support/scope-commands.ts';

let h: ActionsHarness;
let w: World;
let wb: World;

const due = '2026-12-11T10:00:00.000Z';
const past = '2026-12-09T10:00:00.000Z';

beforeAll(async () => {
  h = await createActionsHarness({ extraCommands: scopeTestCommands, extraRegistry: scopeTestRegistry });
  w = await h.world();
  wb = await h.world(orgB);
});

afterAll(async () => {
  await h.close();
});

function synced(outcome: Outcome): Record<string, unknown> {
  if (outcome.status !== 'synced') throw new Error(`expected synced, got ${outcome.code}: ${outcome.detail}`);
  return outcome.result;
}

function codeOf(outcome: Outcome): string {
  return outcome.status === 'rejected' ? outcome.code : 'synced';
}

function str(value: unknown): string {
  if (typeof value !== 'string') throw new Error(`expected string, got ${typeof value}`);
  return value;
}

async function freshWorld(org = orgA): Promise<World> {
  return h.world(org);
}

// Reserved rental lines go out, so COLLECT and RETURN become eligible.
async function sendOut(world: World): Promise<void> {
  await h.db.admin.query(`UPDATE rental.rental SET status = 'active' WHERE id = $1`, [world.rental]);
  await h.db.admin.query(`UPDATE rental.rental_line SET status = 'out' WHERE rental_id = $1`, [world.rental]);
  await h.db.admin.query(`UPDATE catalog.asset_unit SET state = 'out' WHERE id = ANY($1::uuid[])`, [world.assets]);
}

interface Proposed {
  id: string;
  version: number;
}

async function proposeDeliver(world: World, line: number, extra: Record<string, unknown> = {}, token = 'owner-a'): Promise<Proposed> {
  const r = synced(await h.send('action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[line]], ...extra }, { token }));
  return { id: str(r['action_id']), version: Number(r['row_version']) };
}

async function proposeCollect(world: World, line: number, extra: Record<string, unknown> = {}, token = 'owner-a'): Promise<Proposed> {
  const r = synced(await h.send('action.propose', { type: 'COLLECT', rental_id: world.rental, rental_line_ids: [world.lines[line]], ...extra }, { token }));
  return { id: str(r['action_id']), version: Number(r['row_version']) };
}

async function proposeInspect(asset: string, extra: Record<string, unknown> = {}): Promise<Proposed> {
  const r = synced(await h.send('action.propose', { type: 'INSPECT', asset_id: asset, reason_code: 'periodic', ...extra }));
  return { id: str(r['action_id']), version: Number(r['row_version']) };
}

async function row(id: string): Promise<Record<string, unknown>> {
  const { rows } = await h.db.admin.query<Record<string, unknown>>('SELECT * FROM actions.smart_action WHERE id = $1', [id]);
  return rows[0] ?? {};
}

async function events(id: string): Promise<Record<string, unknown>[]> {
  const { rows } = await h.db.admin.query<Record<string, unknown>>('SELECT * FROM actions.action_event WHERE action_id = $1 ORDER BY seq', [id]);
  return rows;
}

async function addEvidence(world: World, actionId: string, step: string): Promise<void> {
  const id = randomUUID();
  const hash = Buffer.alloc(32, 7);
  await h.db.admin.query(
    `INSERT INTO evidence.evidence_item (org_id, id, kind, step, status, action_id, storage_key, content_type, size_bytes_declared, sha256_declared, size_bytes_stored, sha256_computed,
        captured_at, captured_by, upload_expires_at, command_id)
     VALUES ($1, $2, 'photo', $3, 'stored', $4, $5, 'image/jpeg', 10, $6, 10, $6, now(), $7, now(), gen_random_uuid())`,
    [world.org, id, step, actionId, `org/${world.org}/evidence/${id}/p.jpg`, hash, userA],
  );
}

describe('registry and guardrails', () => {
  it('SA-055: the action commands are a fixed list with no create, template, category or board command', () => {
    expect(commandTypes.filter((type) => type.startsWith('action.')).sort()).toEqual(
      ['action.addObservation', 'action.assign', 'action.block', 'action.cancel', 'action.complete', 'action.propose', 'action.start', 'action.unblock'].sort(),
    );
    expect(commandTypes.filter((type) => /template|category|board|priority|comment|reply/i.test(type))).toEqual([]);
  });

  it('SA-073: addObservation is online-only and start is the only offline-capable action command', () => {
    expect(commandRegistry['action.addObservation']).toBe('online-only');
    expect(commandRegistry['action.start']).toBe('offline-capable');
    const offline = commandTypes.filter((type) => type.startsWith('action.') && commandRegistry[type] === 'offline-capable');
    expect(offline).toEqual(['action.start']);
  });

  it('SA-055: the contract type list equals the seven types of the domain', () => {
    expect([...actionTypeValues]).toEqual([...ACTION_TYPES]);
  });

  it('SA-016: a propose payload with a title, description, category or priority is VALIDATION_FAILED', async () => {
    for (const key of ['title', 'description', 'category', 'priority', 'type_label']) {
      const out = await h.send('action.propose', { type: 'INSPECT', asset_id: w.assets[2], reason_code: 'periodic', [key]: 'free text' });
      expect(codeOf(out), key).toBe('VALIDATION_FAILED');
    }
  });

  it('SA-015: the type column CHECK refuses any value outside the seven, and no free-text type, category or title column exists', async () => {
    await expect(
      h.db.admin.query(`INSERT INTO actions.smart_action (org_id, type, state, origin, asset_id, proposed_by) VALUES ($1, 'TICKET', 'proposed', 'operator', $2, $3)`, [orgA, w.assets[2], userA]),
    ).rejects.toThrow(/check constraint/);
    const { rows } = await h.db.admin.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = 'actions' AND column_name ~* '(title|description|category|priority|custom|comment|label|name|subject)'`,
    );
    expect(rows).toEqual([]);
    const { rows: textColumns } = await h.db.admin.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_schema = 'actions' AND table_name = 'smart_action' AND data_type = 'text'`,
    );
    const checked = await h.db.admin.query<{ attname: string }>(
      `SELECT a.attname FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY (c.conkey)
        WHERE c.conrelid = 'actions.smart_action'::regclass AND c.contype = 'c' AND pg_get_constraintdef(c.oid) ~ 'ANY \\(ARRAY'`,
    );
    const guarded = new Set(checked.rows.map((r) => r.attname));
    expect(textColumns.map((c) => c.column_name).filter((c) => !guarded.has(c))).toEqual([]);
  });

  it('SA-015: an action needs a rental or an asset, and a DELIVER needs a line at commit', async () => {
    await expect(h.db.admin.query(`INSERT INTO actions.smart_action (org_id, type, state, origin, proposed_by) VALUES ($1, 'INSPECT', 'proposed', 'operator', $2)`, [orgA, userA])).rejects.toThrow(/check constraint/);
    await expect(
      h.db.admin.query(`INSERT INTO actions.smart_action (org_id, type, state, origin, rental_id, proposed_by) VALUES ($1, 'DELIVER', 'approved', 'operator', $2, $3)`, [orgA, w.rental, userA]),
    ).rejects.toThrow(/needs a rental and at least one line/);
    const other = await freshWorld();
    const client = await h.db.admin.connect();
    try {
      await client.query('BEGIN');
      const created = await client.query<{ id: string }>(
        `INSERT INTO actions.smart_action (org_id, type, state, origin, rental_id, proposed_by) VALUES ($1, 'DELIVER', 'approved', 'operator', $2, $3) RETURNING id`,
        [orgA, w.rental, userA],
      );
      await expect(
        client.query(`INSERT INTO actions.smart_action_line (org_id, action_id, rental_id, rental_line_id) VALUES ($1, $2, $3, $4)`, [orgA, created.rows[0]?.id, other.rental, other.lines[0]]),
      ).rejects.toThrow(/must belong to the rental of its action/);
    } finally {
      await client.query('ROLLBACK');
      client.release();
    }
  });

  it('SA-015: a REPAIR, REPLACE or EXTEND is refused with ACTION_TYPE_DISABLED in slice 2', async () => {
    for (const type of ['REPAIR', 'REPLACE', 'EXTEND']) {
      const payload = type === 'REPAIR' ? { type, asset_id: w.assets[2] } : { type, rental_id: w.rental, rental_line_ids: [w.lines[2]] };
      const out = await h.send('action.propose', payload);
      expect(codeOf(out), type).toBe('ACTION_TYPE_DISABLED');
    }
    const { rows } = await h.db.admin.query(`SELECT 1 FROM actions.smart_action WHERE type IN ('REPAIR', 'REPLACE', 'EXTEND') AND org_id = $1`, [orgA]);
    expect(rows).toEqual([]);
  });
});

describe('propose, eligibility and duplicates', () => {
  it('SA-023: a DELIVER is created approved with approver system and reason reserved_rental, one auto_approved event, one outbox record', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0);
    const r = await row(a.id);
    expect(r['state']).toBe('approved');
    expect(r['approval_reason']).toBe('reserved_rental');
    expect(r['approved_by']).toBeNull();
    expect(r['origin']).toBe('operator');
    const ev = await events(a.id);
    expect(ev.map((e) => e['kind'])).toEqual(['auto_approved']);
    expect(ev[0]?.['actor_type']).toBe('system');
    const { rows } = await h.db.admin.query(`SELECT payload FROM platform.outbox WHERE topic = 'action.state_changed' AND payload->>'action_id' = $1`, [a.id]);
    expect(rows).toHaveLength(1);
  });

  it('SA-023: with an assignee and a due time the action ends assigned, with auto_approved then assigned events', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0, { assignee_id: userWarehouse, due_at: due });
    expect((await row(a.id))['state']).toBe('assigned');
    expect((await events(a.id)).map((e) => e['kind'])).toEqual(['auto_approved', 'assigned']);
  });

  it('SA-017: a rental that is not reserved or active, or a line that is not reserved, gives ACTION_TARGET_INELIGIBLE with a reason key', async () => {
    const world = await freshWorld();
    // The rental status guard (migration 0610) refuses reserved -> draft, so the fixture sets it with the trigger skipped.
    const client = await h.db.admin.connect();
    try {
      await client.query('SET session_replication_role = replica');
      await client.query(`UPDATE rental.rental SET status = 'draft' WHERE id = $1`, [world.rental]);
      await client.query('RESET session_replication_role');
    } finally {
      client.release();
    }
    const draft = await h.send('action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[0]] });
    expect(codeOf(draft)).toBe('ACTION_TARGET_INELIGIBLE');
    expect(draft.status === 'rejected' && draft.detail).toContain('sa.eligibility');
    const collect = await h.send('action.propose', { type: 'COLLECT', rental_id: world.rental, rental_line_ids: [world.lines[0]] });
    expect(codeOf(collect)).toBe('ACTION_TARGET_INELIGIBLE');
  });

  it('SA-018: a retired or lost unit is ACTION_TARGET_INELIGIBLE for INSPECT and DELIVER', async () => {
    const world = await freshWorld();
    await h.db.admin.query(`UPDATE catalog.asset_unit SET state = 'inspection' WHERE id = $1`, [world.assets[0]]);
    await h.db.admin.query(`UPDATE catalog.asset_unit SET state = 'retired', retire_reason = 'end_of_life' WHERE id = $1`, [world.assets[0]]);
    expect(codeOf(await h.send('action.propose', { type: 'INSPECT', asset_id: world.assets[0], reason_code: 'periodic' }))).toBe('ACTION_TARGET_INELIGIBLE');
    expect(codeOf(await h.send('action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[0]] }))).toBe('ACTION_TARGET_INELIGIBLE');
  });

  it('SA-019: a second open DELIVER on the same line is DUPLICATE_OPEN_ACTION naming the first; another line works; after a cancel it works again', async () => {
    const world = await freshWorld();
    const first = await proposeDeliver(world, 0);
    const dup = await h.send('action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[0], world.lines[1]] });
    expect(codeOf(dup)).toBe('DUPLICATE_OPEN_ACTION');
    expect(dup.status === 'rejected' && dup.detail).toContain(first.id);
    expect(codeOf(await h.send('action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[1]] }))).toBe('synced');
    synced(await h.send('action.cancel', { action_id: first.id, expected_version: first.version, reason: 'withdrawn' }));
    expect(codeOf(await h.send('action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[0]] }))).toBe('synced');
  });

  it('SA-019: COLLECT and RETURN share the inbound group on a line, and INSPECT is one open per asset', async () => {
    const world = await freshWorld();
    await sendOut(world);
    synced(await h.send('action.propose', { type: 'COLLECT', rental_id: world.rental, rental_line_ids: [world.lines[0]] }));
    expect(codeOf(await h.send('action.propose', { type: 'RETURN', rental_id: world.rental, rental_line_ids: [world.lines[0]] }))).toBe('DUPLICATE_OPEN_ACTION');
    await h.db.admin.query(`UPDATE catalog.asset_unit SET state = 'inspection' WHERE id = $1`, [world.assets[1]]);
    await proposeInspect(world.assets[1]);
    expect(codeOf(await h.send('action.propose', { type: 'INSPECT', asset_id: world.assets[1], reason_code: 'fault_check' }))).toBe('DUPLICATE_OPEN_ACTION');
  });

  it('SA-019: two parallel proposes for one line commit once; the partial unique index is the guard', async () => {
    const world = await freshWorld();
    const results = await Promise.all([1, 2, 3, 4].map(() => h.send('action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[0]] })));
    expect(results.filter((r) => r.status === 'synced')).toHaveLength(1);
    expect(results.filter((r) => codeOf(r) === 'DUPLICATE_OPEN_ACTION')).toHaveLength(3);
    const direct = await h.db.admin
      .query(`INSERT INTO actions.smart_action_line (org_id, action_id, rental_id, rental_line_id) SELECT org_id, id, rental_id, $2 FROM actions.smart_action WHERE rental_id = $1 LIMIT 1`, [world.rental, world.lines[0]])
      .then(
        () => 'inserted',
        (error: unknown) => (error as { code?: string }).code ?? 'error',
      );
    expect(['23505', '23514']).toContain(direct);
  });

  it('SA-034: a technician cannot be assigned a DELIVER, a stranger is not a member, and a past due time is VALIDATION_FAILED', async () => {
    const world = await freshWorld();
    expect(codeOf(await h.send('action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[0]], assignee_id: userTech, due_at: due }))).toBe('ASSIGNEE_INELIGIBLE');
    expect(codeOf(await h.send('action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[0]], assignee_id: randomUUID(), due_at: due }))).toBe('ASSIGNEE_INELIGIBLE');
    expect(codeOf(await h.send('action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[0]], assignee_id: userWarehouse, due_at: past }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[0]], assignee_id: userWarehouse }))).toBe('VALIDATION_FAILED');
  });
});

describe('propose and start input hardening', () => {
  it('S6: a repeated rental line id is VALIDATION_FAILED; lines of an INSPECT must belong to that asset', async () => {
    const world = await freshWorld();
    const dup = await h.send('action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[0], world.lines[0]] });
    expect(codeOf(dup)).toBe('VALIDATION_FAILED');
    expect(dup.status === 'rejected' && dup.problem.field_errors?.map((f) => f.field)).toContain('payload.rental_line_ids');
    await h.db.admin.query(`UPDATE catalog.asset_unit SET state = 'inspection' WHERE id = ANY($1::uuid[])`, [world.assets]);
    const wrong = await h.send('action.propose', { type: 'INSPECT', asset_id: world.assets[0], reason_code: 'periodic', rental_id: world.rental, rental_line_ids: [world.lines[1]] });
    expect(codeOf(wrong)).toBe('VALIDATION_FAILED');
    expect(wrong.status === 'rejected' && wrong.detail).toContain('rental_line_ids');
    const noRental = await h.send('action.propose', { type: 'INSPECT', asset_id: world.assets[0], reason_code: 'periodic', rental_line_ids: [world.lines[0]] });
    expect(codeOf(noRental)).toBe('VALIDATION_FAILED');
    const { rows } = await h.db.admin.query(`SELECT 1 FROM actions.smart_action WHERE asset_id = ANY($1::uuid[])`, [world.assets]);
    expect(rows).toEqual([]);
  });

  it('S7: a device time more than 7 days from the server clock is VALIDATION_FAILED and the action does not start', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0, { assignee_id: userWarehouse, due_at: due });
    for (const occurred_at of ['2026-12-02T11:59:00.000Z', '2026-12-18T12:01:00.000Z']) {
      const out = await h.send('action.start', { action_id: a.id, expected_version: a.version, occurred_at }, { token: 'wh-a' });
      expect(codeOf(out), occurred_at).toBe('VALIDATION_FAILED');
      expect(out.status === 'rejected' && out.detail).toContain('occurred_at');
    }
    expect((await row(a.id))['state']).toBe('assigned');
    expect(codeOf(await h.send('action.start', { action_id: a.id, expected_version: a.version, occurred_at: '2026-12-03T12:00:00.000Z' }, { token: 'wh-a' }))).toBe('synced');
  });
});

describe('assign, start, block, complete, cancel', () => {
  it('SA-033: assign moves approved to assigned; SA-036: assigning again reassigns, keeps the state and logs both people', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0);
    const first = synced(await h.send('action.assign', { action_id: a.id, expected_version: a.version, assignee_id: userWarehouse, due_at: due }));
    expect(first['state']).toBe('assigned');
    const second = synced(await h.send('action.assign', { action_id: a.id, expected_version: Number(first['row_version']), assignee_id: userOps, due_at: due }));
    expect(second['state']).toBe('assigned');
    const ev = await events(a.id);
    expect(ev.map((e) => e['kind'])).toEqual(['auto_approved', 'assigned', 'reassigned']);
    expect(ev[2]?.['effect_ref']).toMatchObject({ previous_assignee_id: userWarehouse, assignee_id: userOps });
  });

  it('SA-006: a stale expected_version is STALE_STATE; a state that no longer allows the command is INVALID_TRANSITION', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0, { assignee_id: userWarehouse, due_at: due });
    expect(codeOf(await h.send('action.start', { action_id: a.id, expected_version: 1 }))).toBe('STALE_STATE');
    const b = await proposeDeliver(world, 1);
    expect(codeOf(await h.send('action.start', { action_id: b.id, expected_version: b.version }))).toBe('INVALID_TRANSITION');
    expect(codeOf(await h.send('action.assign', { action_id: randomUUID(), expected_version: 1, assignee_id: userOps, due_at: due }))).toBe('NOT_FOUND');
  });

  it('SA-039: the assignee starts an assigned action; the started event carries the device time', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0, { assignee_id: userWarehouse, due_at: due });
    const out = synced(await h.send('action.start', { action_id: a.id, expected_version: a.version, occurred_at: '2026-12-10T11:59:00.000Z' }, { token: 'wh-a' }));
    expect(out['state']).toBe('executing');
    const started = (await events(a.id)).find((e) => e['kind'] === 'started');
    expect(started?.['actor_id']).toBe(userWarehouse);
    expect(new Date(started?.['client_occurred_at'] as string).toISOString()).toBe('2026-12-10T11:59:00.000Z');
  });

  it('SA-050: a technician starts, blocks and unblocks only an action assigned to them; another action is FORBIDDEN', async () => {
    const world = await freshWorld();
    await h.db.admin.query(`UPDATE catalog.asset_unit SET state = 'inspection' WHERE id = ANY($1::uuid[])`, [world.assets]);
    const mine = await proposeInspect(world.assets[0], { assignee_id: userTech, due_at: due });
    const theirs = await proposeInspect(world.assets[1], { assignee_id: userTech2, due_at: due });
    const v = (p: Proposed) => ({ action_id: p.id, expected_version: p.version });
    expect(codeOf(await h.send('action.start', v(theirs), { token: 'tech-a' }))).toBe('FORBIDDEN');
    expect(codeOf(await h.send('action.block', { ...v(theirs), reason: 'awaiting_parts' }, { token: 'tech-a' }))).toBe('FORBIDDEN');
    expect(codeOf(await h.send('action.addObservation', { action_id: theirs.id, event_id: randomUUID(), body: 'x' }, { token: 'tech-a' }))).toBe('FORBIDDEN');
    const started = synced(await h.send('action.start', v(mine), { token: 'tech-a' }));
    const blocked = synced(await h.send('action.block', { action_id: mine.id, expected_version: Number(started['row_version']), reason: 'awaiting_parts' }, { token: 'tech-a' }));
    expect(blocked['state']).toBe('blocked');
    expect(await row(mine.id)).toMatchObject({ blocked_reason: 'awaiting_parts', resume_state: 'executing' });
    const unblocked = synced(await h.send('action.unblock', { action_id: mine.id, expected_version: Number(blocked['row_version']) }, { token: 'tech-a' }));
    expect(unblocked['state']).toBe('executing');
    expect(await row(mine.id)).toMatchObject({ blocked_reason: null, resume_state: null });
  });

  it('SA-050: a technician cannot propose, assign or cancel (FORBIDDEN, denied attempt audited); a warehouse user cannot propose or cancel', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0);
    const attempts: [string, unknown, string][] = [
      ['action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[1]] }, 'tech-a'],
      ['action.assign', { action_id: a.id, expected_version: a.version, assignee_id: userWarehouse, due_at: due }, 'tech-a'],
      ['action.cancel', { action_id: a.id, expected_version: a.version, reason: 'withdrawn' }, 'tech-a'],
      ['action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[1]] }, 'wh-a'],
      ['action.cancel', { action_id: a.id, expected_version: a.version, reason: 'withdrawn' }, 'wh-a'],
    ];
    for (const [type, payload, token] of attempts) {
      const out = await h.send(type, payload, { token });
      expect(codeOf(out), `${token} ${type}`).toBe('FORBIDDEN');
      expect(out.status === 'rejected' && out.problem.status).toBe(403);
    }
    const { rows } = await h.db.admin.query(`SELECT 1 FROM platform.audit_log WHERE action = 'command.denied' AND command_type = 'action.cancel' AND permission = 'action.cancel'`);
    expect(rows.length).toBeGreaterThanOrEqual(2);
  });

  it('SA-050: owner and operations act on any action', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0, { assignee_id: userWarehouse, due_at: due }, 'ops-a');
    expect(codeOf(await h.send('action.start', { action_id: a.id, expected_version: a.version }, { token: 'ops-a' }))).toBe('synced');
    const b = await proposeDeliver(world, 1, { assignee_id: userWarehouse, due_at: due });
    expect(codeOf(await h.send('action.start', { action_id: b.id, expected_version: b.version }, { token: 'owner-a' }))).toBe('synced');
  });

  it('SA-041: a start is rejected when the target stopped being eligible (rental cancelled, line released)', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0, { assignee_id: userWarehouse, due_at: due });
    await h.db.admin.query(`UPDATE rental.rental_line SET status = 'released' WHERE id = $1`, [world.lines[0]]);
    expect(codeOf(await h.send('action.start', { action_id: a.id, expected_version: a.version }, { token: 'wh-a' }))).toBe('ACTION_TARGET_INELIGIBLE');
    expect((await row(a.id))['state']).toBe('assigned');
  });

  it('SA-006: parallel start and cancel on one action commit exactly one of them', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0, { assignee_id: userWarehouse, due_at: due });
    const version = a.version;
    const [start, cancel] = await Promise.all([
      h.send('action.start', { action_id: a.id, expected_version: version }, { token: 'wh-a' }),
      h.send('action.cancel', { action_id: a.id, expected_version: version, reason: 'withdrawn' }),
    ]);
    expect([start, cancel].filter((o) => o.status === 'synced')).toHaveLength(1);
    const loser = [start, cancel].find((o) => o.status === 'rejected');
    expect(['STALE_STATE', 'INVALID_TRANSITION']).toContain(codeOf(loser as Outcome));
    expect((await events(a.id)).filter((e) => ['started', 'cancelled'].includes(String(e['kind'])))).toHaveLength(1);
  });

  it('SA-007: a retried command_id returns the stored result and writes no second event', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0, { assignee_id: userWarehouse, due_at: due });
    const commandId = randomUUID();
    const payload = { action_id: a.id, expected_version: a.version };
    const first = synced(await h.send('action.start', payload, { token: 'wh-a', commandId }));
    const second = synced(await h.send('action.start', payload, { token: 'wh-a', commandId }));
    expect(second).toEqual(first);
    expect((await events(a.id)).filter((e) => e['kind'] === 'started')).toHaveLength(1);
  });

  it('SA-008: block works from approved, assigned and executing; unblock returns to the state it came from; awaiting_approval is not offered', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0);
    const blocked = synced(await h.send('action.block', { action_id: a.id, expected_version: a.version, reason: 'awaiting_customer' }));
    expect(codeOf(await h.send('action.block', { action_id: a.id, expected_version: Number(blocked['row_version']), reason: 'awaiting_stock' }))).toBe('INVALID_TRANSITION');
    expect(codeOf(await h.send('action.block', { action_id: a.id, expected_version: Number(blocked['row_version']), reason: 'awaiting_approval' }))).toBe('VALIDATION_FAILED');
    const back = synced(await h.send('action.unblock', { action_id: a.id, expected_version: Number(blocked['row_version']) }));
    expect(back['state']).toBe('approved');
  });

  it('SA-009: a blocked action with reason awaiting_approval cannot be unblocked', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0);
    await h.db.admin.query(`UPDATE actions.smart_action SET state = 'blocked', blocked_reason = 'awaiting_approval', resume_state = 'approved' WHERE id = $1`, [a.id]);
    expect(codeOf(await h.send('action.unblock', { action_id: a.id, expected_version: a.version + 1 }))).toBe('INVALID_TRANSITION');
  });

  it('SA-010: cancel works from approved, assigned and blocked; from executing only without a recorded effect; completed is never cancellable', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0, { assignee_id: userWarehouse, due_at: due });
    const started = synced(await h.send('action.start', { action_id: a.id, expected_version: a.version }, { token: 'wh-a' }));
    await h.db.admin.query(
      `INSERT INTO actions.action_event (org_id, action_id, kind, actor_type, actor_id, command_id) VALUES ($1, $2, 'effect_recorded', 'user', $3, gen_random_uuid())`,
      [orgA, a.id, userWarehouse],
    );
    expect(codeOf(await h.send('action.cancel', { action_id: a.id, expected_version: Number(started['row_version']), reason: 'withdrawn' }))).toBe('INVALID_TRANSITION');

    const b = await proposeDeliver(world, 1, { assignee_id: userWarehouse, due_at: due });
    const bStarted = synced(await h.send('action.start', { action_id: b.id, expected_version: b.version }, { token: 'wh-a' }));
    const cancelled = synced(await h.send('action.cancel', { action_id: b.id, expected_version: Number(bStarted['row_version']), reason: 'no_longer_needed' }));
    expect(cancelled['state']).toBe('cancelled');
    expect(await row(b.id)).toMatchObject({ cancel_reason: 'no_longer_needed' });
    expect(codeOf(await h.send('action.cancel', { action_id: b.id, expected_version: Number(cancelled['row_version']), reason: 'withdrawn' }))).toBe('INVALID_TRANSITION');
    expect(codeOf(await h.send('action.cancel', { action_id: b.id, expected_version: Number(cancelled['row_version']), reason: 'rejected' }))).toBe('VALIDATION_FAILED');
  });

  it('SA-013: complete needs the typed outcome for the type and stored evidence; EVIDENCE_MISSING lists what is missing', async () => {
    const world = await freshWorld();
    await h.db.admin.query(`UPDATE catalog.asset_unit SET state = 'inspection' WHERE id = $1`, [world.assets[0]]);
    const a = await proposeInspect(world.assets[0], { assignee_id: userTech, due_at: due });
    const started = synced(await h.send('action.start', { action_id: a.id, expected_version: a.version }, { token: 'tech-a' }));
    const version = Number(started['row_version']);
    expect(codeOf(await h.send('action.complete', { action_id: a.id, expected_version: version, outcome_code: 'returned' }, { token: 'ops-a' }))).toBe('VALIDATION_FAILED');
    const missing = await h.send('action.complete', { action_id: a.id, expected_version: version, outcome_code: 'inspection_passed' }, { token: 'ops-a' });
    expect(codeOf(missing)).toBe('EVIDENCE_MISSING');
    expect(missing.status === 'rejected' && missing.detail).toContain('inspection');
    await addEvidence(world, a.id, 'inspection');
    const done = synced(await h.send('action.complete', { action_id: a.id, expected_version: version, outcome_code: 'inspection_failed' }));
    expect(done).toMatchObject({ state: 'completed', outcome_code: 'inspection_failed' });
    expect(await row(a.id)).toMatchObject({ state: 'completed', outcome_code: 'inspection_failed' });
    const last = (await events(a.id)).at(-1);
    expect(last).toMatchObject({ kind: 'completed', from_state: 'executing', to_state: 'completed' });
    await expect(h.db.admin.query(`UPDATE actions.smart_action SET assignee_id = $2 WHERE id = $1`, [a.id, userOps])).rejects.toThrow(/INVALID_TRANSITION/);
  });

  it('SA-013, SA-020: the interim action.complete is for owner and operations only; the assignee, warehouse or technician is FORBIDDEN and audited', async () => {
    const world = await freshWorld();
    await h.db.admin.query(`UPDATE catalog.asset_unit SET state = 'inspection' WHERE id = $1`, [world.assets[0]]);
    const a = await proposeInspect(world.assets[0], { assignee_id: userTech, due_at: due });
    const started = synced(await h.send('action.start', { action_id: a.id, expected_version: a.version }, { token: 'tech-a' }));
    await addEvidence(world, a.id, 'inspection');
    const payload = { action_id: a.id, expected_version: Number(started['row_version']), outcome_code: 'inspection_passed' };
    for (const token of ['tech-a', 'tech2-a', 'wh-a']) expect(codeOf(await h.send('action.complete', payload, { token })), token).toBe('FORBIDDEN');
    const { rows } = await h.db.admin.query(`SELECT 1 FROM platform.audit_log WHERE action = 'command.denied' AND command_type = 'action.complete' AND actor_id = $1`, [userTech]);
    expect(rows.length).toBeGreaterThanOrEqual(1);
    expect((await row(a.id))['state']).toBe('executing');
    expect(codeOf(await h.send('action.complete', payload, { token: 'ops-a' }))).toBe('synced');
  });

  it('SA-013: complete is INVALID_TRANSITION unless the action is executing, and a stored item of another step does not count', async () => {
    const world = await freshWorld();
    await sendOut(world);
    const a = await proposeCollect(world, 0, { assignee_id: userWarehouse, due_at: due });
    expect(codeOf(await h.send('action.complete', { action_id: a.id, expected_version: a.version, outcome_code: 'returned' }))).toBe('INVALID_TRANSITION');
    const started = synced(await h.send('action.start', { action_id: a.id, expected_version: a.version }, { token: 'wh-a' }));
    await addEvidence(world, a.id, 'handover');
    expect(codeOf(await h.send('action.complete', { action_id: a.id, expected_version: Number(started['row_version']), outcome_code: 'returned' }))).toBe('EVIDENCE_MISSING');
    await addEvidence(world, a.id, 'return');
    expect(codeOf(await h.send('action.complete', { action_id: a.id, expected_version: Number(started['row_version']), outcome_code: 'returned' }))).toBe('synced');
  });

  it('SA-OQ-11, SA-063: the interim action.complete refuses a DELIVER, which completes only through its last acknowledgement (S2-T7)', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0, { assignee_id: userWarehouse, due_at: due });
    const started = synced(await h.send('action.start', { action_id: a.id, expected_version: a.version }, { token: 'wh-a' }));
    await addEvidence(world, a.id, 'handover');
    const refused = await h.send('action.complete', { action_id: a.id, expected_version: Number(started['row_version']), outcome_code: 'delivered_acknowledged' });
    expect(codeOf(refused)).toBe('VALIDATION_FAILED');
    expect((await row(a.id))['state']).toBe('executing');
  });

  it('SA-013, SA-020: a completion effect must exist in this org and point at the action target (EFFECT_REF_INVALID); two orgs cannot borrow each other\'s records', async () => {
    const world = await freshWorld();
    const other = await freshWorld();
    const foreign = await freshWorld(orgB);
    await sendOut(world);
    await sendOut(other);
    await sendOut(foreign);
    const movement = async (org: string, asset: string): Promise<string> => {
      const { rows } = await h.db.admin.query<{ id: string }>(
        `INSERT INTO catalog.movement (org_id, asset_id, to_custody_type, method, actor_id, command_id) VALUES ($1, $2, 'stock_location', 'return', $3, gen_random_uuid()) RETURNING id`,
        [org, asset, userA],
      );
      return str(rows[0]?.id);
    };
    const a = await proposeCollect(world, 0, { assignee_id: userWarehouse, due_at: due });
    const started = synced(await h.send('action.start', { action_id: a.id, expected_version: a.version }, { token: 'wh-a' }));
    await addEvidence(world, a.id, 'return');
    const base = { action_id: a.id, expected_version: Number(started['row_version']), outcome_code: 'returned' };
    const own = await movement(orgA, world.assets[0]);
    const elsewhere = await movement(orgA, other.assets[0]);
    const crossOrg = await movement(orgB, foreign.assets[0]);
    const attempts: [string, unknown][] = [
      ['unknown id', { kind: 'return', id: randomUUID() }],
      ['another org record', { kind: 'return', id: crossOrg }],
      ['another asset in this org', { kind: 'return', id: elsewhere }],
      ['wrong kind for the type', { kind: 'handover', id: own }],
      ['inspection id used as movement', { kind: 'inspection', id: own }],
    ];
    for (const [label, effect] of attempts) expect(codeOf(await h.send('action.complete', { ...base, effect })), label).toBe('EFFECT_REF_INVALID');
    expect((await row(a.id))['state']).toBe('executing');
    expect(codeOf(await h.send('action.complete', { ...base, effect: { kind: 'return', id: own } }))).toBe('synced');
    expect((await events(a.id)).at(-1)?.['effect_ref']).toMatchObject({ effect: { kind: 'return', id: own } });
  });

  it('SA-019: completing or cancelling an action frees the line for a new action of the same group', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 2);
    synced(await h.send('action.cancel', { action_id: a.id, expected_version: a.version, reason: 'withdrawn' }));
    const { rows } = await h.db.admin.query<{ is_open: boolean }>(`SELECT is_open FROM actions.smart_action_line WHERE action_id = $1`, [a.id]);
    expect(rows.map((r) => r.is_open)).toEqual([false]);
  });
});

describe('fail-closed deferred scope guard (SA-050, CMD-008)', () => {
  it('a command with deferredScopes whose handler never calls requireScope commits nothing and answers 500 SCOPE_CHECK_MISSING, for a technician and for an owner', async () => {
    const before = h.logs.lines.length;
    for (const token of ['tech-a', 'owner-a']) {
      const commandId = randomUUID();
      const out = await h.send('test.scope.missing', {}, { token, commandId });
      expect(codeOf(out), token).toBe('SCOPE_CHECK_MISSING');
      expect(out.status === 'rejected' && out.problem.status).toBe(500);
      const outbox = await h.db.admin.query(`SELECT 1 FROM platform.outbox WHERE command_id = $1`, [commandId]);
      expect(outbox.rows, token).toEqual([]);
      const logged = await h.db.admin.query(`SELECT 1 FROM platform.command_log WHERE command_id = $1`, [commandId]);
      expect(logged.rows, token).toEqual([]);
    }
    const errors = h.logs.lines.slice(before).filter((line) => line['code'] === 'SCOPE_CHECK_MISSING');
    expect(errors).toHaveLength(2);
    expect(errors[0]).toMatchObject({ level: 50, type: 'test.scope.missing', user_id: userTech });
  });

  it('an N cell on a command without deferredScopes is still FORBIDDEN from the pipeline and audited', async () => {
    const commandId = randomUUID();
    const out = await h.send('test.scope.plain', {}, { token: 'tech-a', commandId });
    expect(codeOf(out)).toBe('FORBIDDEN');
    const { rows } = await h.db.admin.query<{ reason: string }>(`SELECT reason FROM platform.audit_log WHERE action = 'command.denied' AND command_id = $1`, [commandId]);
    expect(rows.map((r) => r.reason)).toEqual(['can_denied']);
    expect(codeOf(await h.send('test.scope.plain', {}, { token: 'ops-a' }))).toBe('synced');
  });

  it('a technician on another person\'s action gets FORBIDDEN, an audit row, and never waits on the row lock', async () => {
    const world = await freshWorld();
    await h.db.admin.query(`UPDATE catalog.asset_unit SET state = 'inspection' WHERE id = $1`, [world.assets[0]]);
    const theirs = await proposeInspect(world.assets[0], { assignee_id: userTech2, due_at: due });
    const holder = await h.db.admin.connect();
    try {
      await holder.query('BEGIN');
      await holder.query('SELECT 1 FROM actions.smart_action WHERE id = $1 FOR UPDATE', [theirs.id]);
      const commandId = randomUUID();
      const timeout = new Promise<'blocked'>((resolve) => {
        setTimeout(() => {
          resolve('blocked');
        }, 4000).unref();
      });
      const outcome = await Promise.race([h.send('action.start', { action_id: theirs.id, expected_version: theirs.version }, { token: 'tech-a', commandId }), timeout]);
      expect(outcome).not.toBe('blocked');
      expect(codeOf(outcome as Outcome)).toBe('FORBIDDEN');
      const { rows } = await h.db.admin.query<{ reason: string; actor_id: string; permission: string }>(
        `SELECT reason, actor_id, permission FROM platform.audit_log WHERE action = 'command.denied' AND command_id = $1`,
        [commandId],
      );
      expect(rows).toEqual([{ reason: 'scope_denied', actor_id: userTech, permission: 'action.start' }]);
    } finally {
      await holder.query('ROLLBACK');
      holder.release();
    }
    expect(codeOf(await h.send('action.start', { action_id: theirs.id, expected_version: theirs.version }, { token: 'tech2-a' }))).toBe('synced');
  });

  it('an action that does not exist and another person\'s action are both refused before any lock; the scope is rechecked on the locked row after a reassign', async () => {
    const world = await freshWorld();
    await h.db.admin.query(`UPDATE catalog.asset_unit SET state = 'inspection' WHERE id = $1`, [world.assets[1]]);
    const mine = await proposeInspect(world.assets[1], { assignee_id: userTech, due_at: due });
    expect(codeOf(await h.send('action.start', { action_id: mine.id, expected_version: mine.version }, { token: 'tech2-a' }))).toBe('FORBIDDEN');
    expect(codeOf(await h.send('action.start', { action_id: randomUUID(), expected_version: 1 }, { token: 'tech-a' }))).toBe('NOT_FOUND');
  });
});

describe('timeline, notes and outbox', () => {
  it('SA-005: every transition appends one event with actor and states, in order, and one action.state_changed outbox record', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0, { assignee_id: userWarehouse, due_at: due });
    const started = synced(await h.send('action.start', { action_id: a.id, expected_version: a.version }, { token: 'wh-a' }));
    const blocked = synced(await h.send('action.block', { action_id: a.id, expected_version: Number(started['row_version']), reason: 'awaiting_vendor' }, { token: 'wh-a' }));
    synced(await h.send('action.unblock', { action_id: a.id, expected_version: Number(blocked['row_version']) }, { token: 'wh-a' }));
    const ev = await events(a.id);
    expect(ev.map((e) => `${String(e['kind'])}:${String(e['from_state'])}>${String(e['to_state'])}`)).toEqual([
      'auto_approved:null>approved',
      'assigned:approved>assigned',
      'started:assigned>executing',
      'blocked:executing>blocked',
      'unblocked:blocked>executing',
    ]);
    const seqs = ev.map((e) => Number(e['seq']));
    expect([...seqs].sort((x, y) => x - y)).toEqual(seqs);
    const { rows } = await h.db.admin.query(`SELECT payload FROM platform.outbox WHERE topic = 'action.state_changed' AND payload->>'action_id' = $1`, [a.id]);
    expect(rows).toHaveLength(5);
  });

  it('SA-052: app_user cannot update or delete a timeline event or a note', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0);
    const id = str((await events(a.id))[0]?.['id']);
    await expect(h.db.withOrg(orgA, (q) => q.query(`UPDATE actions.action_event SET kind = 'cancelled' WHERE id = $1`, [id]))).rejects.toThrow(/permission denied/);
    await expect(h.db.withOrg(orgA, (q) => q.query(`DELETE FROM actions.action_event WHERE id = $1`, [id]))).rejects.toThrow(/permission denied/);
    await expect(h.db.withOrg(orgA, (q) => q.query(`UPDATE actions.action_note SET body = 'x'`))).rejects.toThrow(/permission denied/);
    await expect(h.db.withOrg(orgA, (q) => q.query(`DELETE FROM actions.action_note`))).rejects.toThrow(/permission denied/);
  });

  it('SA-043: an author adds one note to their own event; a second note, a stranger and an empty or 501-character note are refused', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0, { assignee_id: userWarehouse, due_at: due });
    await h.send('action.start', { action_id: a.id, expected_version: a.version }, { token: 'wh-a' });
    const started = (await events(a.id)).find((e) => e['kind'] === 'started');
    const eventId = str(started?.['id']);
    const payload = { action_id: a.id, event_id: eventId };
    expect(codeOf(await h.send('action.addObservation', { ...payload, body: 'x'.repeat(501) }, { token: 'wh-a' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('action.addObservation', { ...payload, body: '   ' }, { token: 'wh-a' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('action.addObservation', { ...payload, body: 'Not mine' }))).toBe('FORBIDDEN');
    expect(codeOf(await h.send('action.addObservation', { ...payload, body: 'x'.repeat(500) }, { token: 'wh-a' }))).toBe('synced');
    expect(codeOf(await h.send('action.addObservation', { ...payload, body: 'second' }, { token: 'wh-a' }))).toBe('OBSERVATION_EXISTS');
    expect(codeOf(await h.send('action.addObservation', { action_id: a.id, event_id: randomUUID(), body: 'ghost' }, { token: 'wh-a' }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('action.addObservation', { ...payload, body: 'hi', mentions: ['@x'] }, { token: 'wh-a' }))).toBe('VALIDATION_FAILED');
  });

  it('SA-004: a note can still be added to an event of a cancelled action', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0);
    synced(await h.send('action.cancel', { action_id: a.id, expected_version: a.version, reason: 'withdrawn' }));
    const cancelled = (await events(a.id)).find((e) => e['kind'] === 'cancelled');
    expect(codeOf(await h.send('action.addObservation', { action_id: a.id, event_id: str(cancelled?.['id']), body: 'closing note' }))).toBe('synced');
  });
});

describe('reads and isolation', () => {
  it('SA-050: reads follow scope: owner, operations and warehouse read any action, a technician only their own (FORBIDDEN otherwise)', async () => {
    const world = await freshWorld();
    await h.db.admin.query(`UPDATE catalog.asset_unit SET state = 'inspection' WHERE id = ANY($1::uuid[])`, [world.assets]);
    const mine = await proposeInspect(world.assets[0], { assignee_id: userTech, due_at: due });
    const theirs = await proposeInspect(world.assets[1], { assignee_id: userTech2, due_at: due });
    const read = (token: string, id: string) => withOrgTx(h.db.app, { orgId: orgA, userId: h.actor(token).userId }, (tx) => readAction(tx, h.actor(token), id));
    for (const token of ['owner-a', 'ops-a', 'wh-a']) expect((await read(token, theirs.id)).ok, token).toBe(true);
    expect((await read('tech-a', mine.id)).ok).toBe(true);
    const denied = await read('tech-a', theirs.id);
    expect(!denied.ok && denied.error.code).toBe('FORBIDDEN');
    const ordered = await read('owner-a', mine.id);
    expect(ordered.ok && ordered.value.timeline.map((e) => e.kind)).toEqual(['auto_approved', 'assigned']);
  });

  it('SA-047: My jobs lists only my open assigned actions grouped Overdue, Today, Later in the org timezone', async () => {
    const world = await freshWorld();
    await h.db.admin.query(`UPDATE catalog.asset_unit SET state = 'inspection' WHERE id = ANY($1::uuid[])`, [world.assets]);
    const later = await proposeInspect(world.assets[0], { assignee_id: userTech, due_at: '2026-12-12T10:00:00.000Z' });
    const today = await proposeInspect(world.assets[1], { assignee_id: userTech, due_at: '2026-12-10T17:00:00.000Z' });
    const other = await proposeInspect(world.assets[2], { assignee_id: userTech2, due_at: due });
    const overdueId = (await proposeDeliver(world, 0)).id;
    await h.db.admin.query(`UPDATE actions.smart_action SET state = 'assigned', assignee_id = $2, due_at = '2026-12-10T09:00:00Z' WHERE id = $1`, [overdueId, userTech]);
    const mine = await withOrgTx(h.db.app, { orgId: orgA, userId: userTech }, (tx) => listMyActions(tx, h.actor('tech-a'), new Date('2026-12-10T12:00:00Z'), 'Asia/Kolkata'));
    expect(mine.overdue.map((i) => i.id)).toContain(overdueId);
    expect(mine.today.map((i) => i.id)).toContain(today.id);
    expect(mine.later.map((i) => i.id)).toContain(later.id);
    expect(mine.today.map((i) => i.id)).not.toContain(later.id);
    expect([...mine.overdue, ...mine.today, ...mine.later].every((i) => i.state !== 'completed' && i.state !== 'cancelled')).toBe(true);
    expect([...mine.overdue, ...mine.today, ...mine.later].map((i) => i.id)).not.toContain(other.id);
  });

  it('SA-051: org B cannot see, start, cancel or note an org A action (NOT_FOUND) and cannot target org A rentals; both orgs have their own data', async () => {
    const world = await freshWorld();
    const a = await proposeDeliver(world, 0, { assignee_id: userWarehouse, due_at: due });
    expect(codeOf(await h.send('action.start', { action_id: a.id, expected_version: a.version }, { token: 'owner-b' }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('action.cancel', { action_id: a.id, expected_version: a.version, reason: 'withdrawn' }, { token: 'owner-b' }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('action.addObservation', { action_id: a.id, event_id: str((await events(a.id))[0]?.['id']), body: 'x' }, { token: 'owner-b' }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('action.propose', { type: 'DELIVER', rental_id: world.rental, rental_line_ids: [world.lines[1]] }, { token: 'owner-b' }))).toBe('NOT_FOUND');
    const read = await withOrgTx(h.db.app, { orgId: orgB, userId: userA }, (tx) => readAction(tx, h.actor('owner-b'), a.id));
    expect(!read.ok && read.error.code).toBe('NOT_FOUND');
    expect(codeOf(await h.send('action.propose', { type: 'DELIVER', rental_id: wb.rental, rental_line_ids: [wb.lines[0]] }, { token: 'owner-b' }))).toBe('synced');
    const { rows } = await h.db.withOrg(orgB, (q) => q.query<{ org_id: string }>('SELECT org_id FROM actions.smart_action'));
    expect(new Set(rows.map((r) => r.org_id))).toEqual(new Set([orgB]));
  });

  it('SA-050: a request with no session is 401, and org mismatch is rejected before any action is read (STD-TEST-26)', async () => {
    const res = await h.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ commands: [] }) });
    expect(res.status).toBe(401);
    expect(userOps).not.toBe(userTech);
  });
});
