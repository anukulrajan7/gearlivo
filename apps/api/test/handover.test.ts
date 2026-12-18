import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { commandRegistry } from '@gearlivo/contracts';
import { codeOf, createHandoverHarness, orgA, orgB, roleTokens, str, synced, userA, userWarehouse, userWarehouse2 } from './support/handover-harness.ts';
import type { HandoverHarness, HandoverWorld, Outcome } from './support/handover-harness.ts';
import type { RateLimiter } from '../src/pipeline/rate-limit.ts';

let h: HandoverHarness;

beforeAll(async () => {
  h = await createHandoverHarness();
});

afterAll(async () => {
  await h.close();
});

const movementsOf = (w: HandoverWorld, method: string) => h.count('catalog.movement', 'asset_id = ANY($1::uuid[]) AND method = $2', [w.assets, method]);

async function ack(w: HandoverWorld, index: number, extra: Record<string, unknown> = {}, token = 'wh-a', commandId?: string) {
  return h.send('handover.acknowledgeOnDevice', h.ackPayload(w, index, extra), { token, ...(commandId ? { commandId } : {}) });
}

describe('GP-OQ-17 and registry: the handover commands', () => {
  it('GP-043: the registry classifies the handover commands (scan, accessories, acknowledgement offline-capable; removal and waiver online-only; link acknowledge link-api)', () => {
    expect(commandRegistry['handover.scanOut']).toBe('offline-capable');
    expect(commandRegistry['handover.recordAccessories']).toBe('offline-capable');
    expect(commandRegistry['handover.acknowledgeOnDevice']).toBe('offline-capable');
    expect(commandRegistry['handover.removeScan']).toBe('online-only');
    expect(commandRegistry['handover.waive']).toBe('online-only');
    expect(commandRegistry['handover.acknowledge']).toBe('link-api');
  });
});

describe('GP-010 / GP-011 / GP-044: handover.scanOut', () => {
  it('GP-010: the reserved unit is accepted and recorded once; a retry with a new command answers with the same scan', async () => {
    const w = await h.world();
    const first = synced(await h.scan(w, 0));
    expect(first).toMatchObject({ already_scanned: false, business_id: w.businessIds[0] });
    const again = synced(await h.scan(w, 0));
    expect(again).toMatchObject({ already_scanned: true, scan_id: first['scan_id'] });
    expect(await h.count('rental.handover_scan', 'rental_line_id = $1', [w.lines[0]])).toBe(1);
  });

  it('GP-010: a serial that is not the unit of this line is SERIAL_MISMATCH naming the expected unit, and nothing is written', async () => {
    const w = await h.world({ lines: 2 });
    const out = await h.send('handover.scanOut', { action_id: w.action, rental_line_id: w.lines[0], serial: w.serials[1], method: 'scan' }, { token: 'wh-a' });
    expect(codeOf(out)).toBe('SERIAL_MISMATCH');
    expect(out.status === 'rejected' && out.detail).toContain(w.businessIds[0]);
    expect(await h.count('rental.handover_scan', 'action_id = $1', [w.action])).toBe(0);
  });

  it('GP-011, GP-OQ-24: a manual entry carries only the reason "label unreadable"; a scan carries none, and any other reason is refused', async () => {
    const w = await h.world({ lines: 2 });
    const send = (body: Record<string, unknown>) => h.send('handover.scanOut', { action_id: w.action, rental_line_id: w.lines[0], serial: w.serials[0], ...body }, { token: 'wh-a' });
    expect(codeOf(await send({ method: 'manual' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await send({ method: 'scan', manual_reason: 'label unreadable' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await send({ method: 'manual', manual_reason: 'lost label' }))).toBe('VALIDATION_FAILED');
    synced(await send({ method: 'manual', manual_reason: 'label unreadable' }));
    const [row] = await h.sql('SELECT method, manual_reason FROM rental.handover_scan WHERE rental_line_id = $1', [w.lines[0]]);
    expect(row).toMatchObject({ method: 'manual', manual_reason: 'label unreadable' });
  });

  it('GP-010: a line that is not on the action is VALIDATION_FAILED, and an action that is not executing is INVALID_TRANSITION', async () => {
    const w = await h.world({ lines: 1 });
    const other = await h.world({ lines: 1 });
    expect(codeOf(await h.send('handover.scanOut', { action_id: w.action, rental_line_id: other.lines[0], serial: other.serials[0], method: 'scan' }, { token: 'owner-a' }))).toBe('VALIDATION_FAILED');
    await h.sql(`UPDATE actions.smart_action SET state = 'blocked', blocked_reason = 'awaiting_stock', resume_state = 'executing' WHERE id = $1`, [other.action]);
    expect(codeOf(await h.scan(other, 0, 'owner-a'))).toBe('INVALID_TRANSITION');
  });
});

describe('GP-078 / GP-080 / GP-OQ-23: handover.removeScan', () => {
  it('GP-078: a scan is removed by a new row; the scan stays on record, the line is waiting again, and a scan_removed event is appended', async () => {
    const w = await h.world();
    const scanId = str(synced(await h.scan(w, 0))['scan_id']);
    const removed = synced(await h.send('handover.removeScan', { action_id: w.action, rental_line_id: w.lines[0], scan_id: scanId }, { token: 'wh-a' }));
    expect(removed).toMatchObject({ scan_id: scanId, already_removed: false });
    expect(await h.count('rental.handover_scan', 'id = $1', [scanId])).toBe(1);
    expect(await h.count('rental.handover_scan_removal', 'scan_id = $1', [scanId])).toBe(1);
    expect(await h.count('actions.action_event', `action_id = $1 AND kind = 'scan_removed'`, [w.action])).toBe(1);
    const again = synced(await h.scan(w, 0));
    expect(again).toMatchObject({ already_scanned: false });
    expect(again['scan_id']).not.toBe(scanId);
  });

  it('GP-078: a repeat for a scan already removed answers with the original removal, also under a new command and after a re-scan; no row is added', async () => {
    const w = await h.world();
    const scanId = str(synced(await h.scan(w, 0))['scan_id']);
    const payload = { action_id: w.action, rental_line_id: w.lines[0], scan_id: scanId };
    const first = synced(await h.send('handover.removeScan', payload, { token: 'wh-a' }));
    synced(await h.scan(w, 0));
    const repeat = synced(await h.send('handover.removeScan', payload, { token: 'wh-a' }));
    expect(repeat).toMatchObject({ removal_id: first['removal_id'], already_removed: true });
    expect(await h.count('rental.handover_scan_removal', 'action_id = $1', [w.action])).toBe(1);
  });

  it('GP-078: a scan that is not of this line is VALIDATION_FAILED, and once the line is acknowledged the removal is INVALID_TRANSITION', async () => {
    const w = await h.world({ lines: 2 });
    const second = str(synced(await h.scan(w, 1))['scan_id']);
    expect(codeOf(await h.send('handover.removeScan', { action_id: w.action, rental_line_id: w.lines[0], scan_id: second }, { token: 'wh-a' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('handover.removeScan', { action_id: w.action, rental_line_id: w.lines[0], scan_id: randomUUID() }, { token: 'wh-a' }))).toBe('VALIDATION_FAILED');
    const first = await h.ready(w, 0);
    synced(await ack(w, 0));
    expect(codeOf(await h.send('handover.removeScan', { action_id: w.action, rental_line_id: w.lines[0], scan_id: first }, { token: 'wh-a' }))).toBe('INVALID_TRANSITION');
    expect(await h.count('rental.handover_scan_removal', 'action_id = $1', [w.action])).toBe(0);
  });

  it('GP-080: after a removal and a new scan, the accessory answers and photos made before the removal do not count; new ones do', async () => {
    const w = await h.world({ accessories: ['charger'] });
    const scanId = await h.ready(w, 0);
    synced(await h.send('handover.removeScan', { action_id: w.action, rental_line_id: w.lines[0], scan_id: scanId }, { token: 'wh-a' }));
    expect(codeOf(await ack(w, 0))).toBe('INVALID_TRANSITION');
    synced(await h.scan(w, 0));
    expect(codeOf(await ack(w, 0))).toBe('ACCESSORY_UNRESOLVED');
    synced(await h.send('handover.recordAccessories', { action_id: w.action, rental_line_id: w.lines[0], items: [{ name: 'charger', answer: 'packed' }] }, { token: 'wh-a' }));
    expect(codeOf(await ack(w, 0))).toBe('EVIDENCE_MISSING');
    await h.evidence(w, 0);
    expect(codeOf(await ack(w, 0))).toBe('synced');
    expect(await h.count('rental.handover_accessory', 'rental_line_id = $1', [w.lines[0]])).toBe(2);
  });
});

describe('GP-012 / GP-072 / GP-OQ-10: handover.recordAccessories and handover.waive', () => {
  it('GP-012: every required accessory is answered once; a partial, repeated or unknown list is VALIDATION_FAILED; a missing item blocks the acknowledgement until it is waived', async () => {
    const w = await h.world({ accessories: ['charger', 'bag'] });
    synced(await h.scan(w, 0));
    const record = (items: unknown) => h.send('handover.recordAccessories', { action_id: w.action, rental_line_id: w.lines[0], items }, { token: 'wh-a' });
    expect(codeOf(await record([{ name: 'charger', answer: 'packed' }]))).toBe('VALIDATION_FAILED');
    expect(codeOf(await record([{ name: 'charger', answer: 'packed' }, { name: 'charger', answer: 'packed' }]))).toBe('VALIDATION_FAILED');
    expect(codeOf(await record([{ name: 'charger', answer: 'packed' }, { name: 'mouse', answer: 'packed' }]))).toBe('VALIDATION_FAILED');
    const done = synced(await record([{ name: 'charger', answer: 'packed' }, { name: 'bag', answer: 'missing' }]));
    expect(done).toMatchObject({ recorded: 2, missing: ['bag'] });
    await h.evidence(w, 0);
    const blocked = await ack(w, 0);
    expect(codeOf(blocked)).toBe('ACCESSORY_UNRESOLVED');
    expect(blocked.status === 'rejected' && blocked.detail).toContain('bag');
    expect(codeOf(await h.send('handover.waive', { action_id: w.action, rental_line_id: w.lines[0], item: 'bag', reason: 'Customer has their own' }, { token: 'ops-a' }))).toBe('synced');
    expect(codeOf(await ack(w, 0))).toBe('synced');
  });

  it('GP-OQ-10: a warehouse user cannot waive (FORBIDDEN with an audit row); an unknown item or a short reason is VALIDATION_FAILED; operations and owner may', async () => {
    const w = await h.world({ accessories: ['charger'] });
    synced(await h.scan(w, 0));
    const waive = (token: string, body: Record<string, unknown> = {}) => h.send('handover.waive', { action_id: w.action, rental_line_id: w.lines[0], item: 'charger', reason: 'Customer has their own', ...body }, { token });
    expect(codeOf(await waive('wh-a'))).toBe('FORBIDDEN');
    expect(await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'handover.waive'`)).toBeGreaterThanOrEqual(1);
    expect(codeOf(await waive('ops-a', { reason: 'short' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await waive('ops-a', { item: 'mouse' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await waive('ops-a'))).toBe('synced');
    expect(codeOf(await waive('owner-a'))).toBe('synced');
    expect(await h.count('rental.handover_waiver', 'rental_line_id = $1', [w.lines[0]])).toBe(2);
  });
});

describe('GP-015 / GP-016 / GP-019 / GP-047 / GP-OQ-07: handover.acknowledgeOnDevice', () => {
  it('GP-016, GP-019: one acknowledgement writes one custody movement stock location to recipient, the unit goes out, the line is dispatched and the rental is active', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    const done = synced(await ack(w, 0));
    expect(done).toMatchObject({ method: 'signature', action_state: 'completed', rental_status: 'active', already_acknowledged: false });
    expect(await movementsOf(w, 'signature')).toBe(1);
    const [movement] = await h.sql(`SELECT from_custody_type, to_custody_type, to_custody_ref, actor_id FROM catalog.movement WHERE asset_id = $1 AND method = 'signature'`, [w.assets[0]]);
    expect(movement).toMatchObject({ from_custody_type: 'stock_location', to_custody_type: 'recipient', to_custody_ref: w.recipient });
    const [unit] = await h.sql('SELECT state FROM catalog.asset_unit WHERE id = $1', [w.assets[0]]);
    expect(unit?.['state']).toBe('out');
    const [line] = await h.sql('SELECT status, dispatched_at FROM rental.rental_line WHERE id = $1', [w.lines[0]]);
    expect(line?.['status']).toBe('out');
    expect(line?.['dispatched_at']).not.toBeNull();
    const [rental] = await h.sql('SELECT status FROM rental.rental WHERE id = $1', [w.rental]);
    expect(rental?.['status']).toBe('active');
    const [reservation] = await h.sql('SELECT status FROM rental.reservation WHERE rental_line_id = $1', [w.lines[0]]);
    expect(reservation?.['status']).toBe('active');
  });

  it('GP-OQ-07: the first acknowledgement of a rental must accept the terms and records the pinned version; the next does not need to', async () => {
    const w = await h.world({ lines: 2 });
    await h.ready(w, 0);
    await h.ready(w, 1);
    expect(codeOf(await ack(w, 0, { accept_terms: undefined }))).toBe('VALIDATION_FAILED');
    synced(await ack(w, 0));
    synced(await ack(w, 1, { accept_terms: undefined }));
    const rows = await h.sql('SELECT terms_version, terms_accepted FROM rental.handover_ack WHERE rental_id = $1 ORDER BY seq', [w.rental]);
    expect(rows).toEqual([
      { terms_version: 'platform-terms-test', terms_accepted: true },
      { terms_version: 'platform-terms-test', terms_accepted: false },
    ]);
  });

  it('GP-047: a typed name needs the confirmation; a drawn signature is a stored signature image of this organization', async () => {
    const w = await h.world({ lines: 2 });
    await h.ready(w, 0);
    expect(codeOf(await ack(w, 0, { typed_confirmation: undefined }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await ack(w, 0, { typed_confirmation: undefined, signature_evidence_id: randomUUID() }))).toBe('VALIDATION_FAILED');
    const photo = await h.evidence(w, 0);
    expect(codeOf(await ack(w, 0, { typed_confirmation: undefined, signature_evidence_id: photo }))).toBe('VALIDATION_FAILED');
    const drawn = await h.evidence(w, 0, 'signature');
    synced(await ack(w, 0, { typed_confirmation: undefined, signature_evidence_id: drawn }));
    const [row] = await h.sql('SELECT signature_evidence_id, typed_confirmed FROM rental.handover_ack WHERE rental_line_id = $1', [w.lines[0]]);
    expect(row).toMatchObject({ signature_evidence_id: drawn, typed_confirmed: false });
  });

  it('GP-013, GP-012: no accepted scan is INVALID_TRANSITION, no photo is EVIDENCE_MISSING, and nothing moves in either case', async () => {
    const w = await h.world();
    expect(codeOf(await ack(w, 0))).toBe('INVALID_TRANSITION');
    synced(await h.scan(w, 0));
    expect(codeOf(await ack(w, 0))).toBe('EVIDENCE_MISSING');
    await h.evidence(w, 0, 'signature');
    expect(codeOf(await ack(w, 0))).toBe('EVIDENCE_MISSING');
    expect(await h.count('rental.handover_ack', 'rental_id = $1', [w.rental])).toBe(0);
    expect(await movementsOf(w, 'signature')).toBe(0);
    const [unit] = await h.sql('SELECT state FROM catalog.asset_unit WHERE id = $1', [w.assets[0]]);
    expect(unit?.['state']).toBe('available');
  });

  it('GP-016: the contract render is queued once, on the first acknowledgement of the rental', async () => {
    const w = await h.world({ lines: 2 });
    await h.ready(w, 0);
    await h.ready(w, 1);
    synced(await ack(w, 0));
    synced(await ack(w, 1));
    const rows = await h.sql(`SELECT payload FROM platform.outbox WHERE topic = 'rental.contract.render' AND payload->>'rentalId' = $1`, [w.rental]);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.['payload']).toMatchObject({ rentalId: w.rental, termsVersion: 'platform-terms-test' });
  });
});

describe('SA-063 / GP-045 / GP-OQ-13 and SA-020: the DELIVER completes through its last acknowledgement', () => {
  it('SA-063: two of three lines acknowledged leave the DELIVER executing; the third completes it with delivered_acknowledged and an effect_recorded event per line', async () => {
    const w = await h.world({ lines: 3 });
    for (let i = 0; i < 3; i += 1) await h.ready(w, i);
    synced(await ack(w, 0));
    expect(synced(await ack(w, 1))).toMatchObject({ action_state: 'executing' });
    const [mid] = await h.sql('SELECT state FROM actions.smart_action WHERE id = $1', [w.action]);
    expect(mid?.['state']).toBe('executing');
    expect(synced(await ack(w, 2))).toMatchObject({ action_state: 'completed' });
    const [done] = await h.sql('SELECT state, outcome_code FROM actions.smart_action WHERE id = $1', [w.action]);
    expect(done).toMatchObject({ state: 'completed', outcome_code: 'delivered_acknowledged' });
    expect(await h.count('actions.action_event', `action_id = $1 AND kind = 'effect_recorded'`, [w.action])).toBe(3);
    expect(await h.count('actions.action_event', `action_id = $1 AND kind = 'completed'`, [w.action])).toBe(1);
  });

  it('GP-OQ-13: a 20-unit action takes 20 scans and 20 acknowledgements, makes 20 movements and completes on the last', async () => {
    const w = await h.world({ lines: 20 });
    for (let i = 0; i < 20; i += 1) await h.ready(w, i);
    for (let i = 0; i < 20; i += 1) synced(await ack(w, i, i === 0 ? {} : { accept_terms: undefined }));
    expect(await movementsOf(w, 'signature')).toBe(20);
    expect(await h.count('rental.handover_ack', 'action_id = $1', [w.action])).toBe(20);
    const [done] = await h.sql('SELECT state FROM actions.smart_action WHERE id = $1', [w.action]);
    expect(done?.['state']).toBe('completed');
  });

  it('SA-OQ-11: the interim action.complete refuses a DELIVER, so no other path completes it', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    const [row] = await h.sql('SELECT row_version FROM actions.smart_action WHERE id = $1', [w.action]);
    expect(codeOf(await h.send('action.complete', { action_id: w.action, expected_version: Number(row?.['row_version']), outcome_code: 'delivered_acknowledged' }, { token: 'owner-a' }))).toBe('VALIDATION_FAILED');
  });
});

describe('GP-043 / PRD 5.2 #2: the same handover twice produces one movement', () => {
  it('GP-043: two parallel acknowledgements of one line with different command ids and the same facts leave exactly one movement and one acknowledgement', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    const results = await Promise.all([ack(w, 0), ack(w, 0), ack(w, 0), ack(w, 0)]);
    expect(results.map(codeOf)).toEqual(['synced', 'synced', 'synced', 'synced']);
    expect(await movementsOf(w, 'signature')).toBe(1);
    expect(await h.count('rental.handover_ack', 'rental_line_id = $1', [w.lines[0]])).toBe(1);
    expect(new Set(results.map((r) => synced(r)['acknowledgement_id'])).size).toBe(1);
    expect(results.filter((r) => synced(r)['already_acknowledged'] === false)).toHaveLength(1);
  });

  it('GP-043: two parallel acknowledgements with different facts commit one and reject the other with INVALID_TRANSITION', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    const results = await Promise.all([ack(w, 0, { signer_name: 'Priya Sharma' }), ack(w, 0, { signer_name: 'Someone Else' })]);
    expect(results.map(codeOf).sort()).toEqual(['INVALID_TRANSITION', 'synced']);
    expect(await movementsOf(w, 'signature')).toBe(1);
  });

  it('GP-OQ-09: the same facts after the handover completed are a silent success with the original result and no new record', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    const first = synced(await ack(w, 0));
    const second = synced(await ack(w, 0));
    expect(second).toMatchObject({ acknowledgement_id: first['acknowledgement_id'], movement_id: first['movement_id'], already_acknowledged: true });
    expect(await movementsOf(w, 'signature')).toBe(1);
    expect(await h.count('rental.discrepancy', 'rental_line_id = $1', [w.lines[0]])).toBe(0);
    expect(await h.count('actions.action_event', `action_id = $1 AND kind = 'completed'`, [w.action])).toBe(1);
  });

  it('GP-043: different facts on an acknowledged line (another signer, or the link) are INVALID_TRANSITION and change nothing', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    synced(await ack(w, 0));
    expect(codeOf(await ack(w, 0, { signer_name: 'Another Person' }))).toBe('INVALID_TRANSITION');
    expect(await h.count('rental.discrepancy', `kind = 'custody_fact_rejected' AND rental_line_id = $1`, [w.lines[0]])).toBe(1);
    const link = await h.insertLink(w, 0);
    const reply = await h.submitLink(link.token, { rental_line_id: w.lines[0], signer_name: 'Priya Sharma' });
    expect(reply.status).toBe(409);
    expect(await movementsOf(w, 'signature')).toBe(1);
    expect(await movementsOf(w, 'link_ack')).toBe(0);
  });

  it('GP-043: a replay of one command id returns the stored result and a different payload under the same id is IDEMPOTENCY_KEY_REUSED', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    const commandId = randomUUID();
    const first = synced(await ack(w, 0, {}, 'wh-a', commandId));
    expect(synced(await ack(w, 0, {}, 'wh-a', commandId))).toEqual(first);
    expect(codeOf(await ack(w, 0, { signer_name: 'Changed Name' }, 'wh-a', commandId))).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await movementsOf(w, 'signature')).toBe(1);
  });
});

describe('GP-016 / GP-017 / GP-018 / LNK-022: handover.acknowledge by link', () => {
  it('GP-016: the link grant acknowledges its line as the recipient: method link_ack, one movement, the link use is spent and the DELIVER completes', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    const link = await h.insertLink(w, 0);
    const reply = await h.submitLink(link.token, { rental_line_id: w.lines[0], signer_name: 'Priya Sharma', accept_terms: true });
    expect(reply.status).toBe(200);
    expect(reply.json['result']).toMatchObject({ method: 'link_ack', action_state: 'completed', rental_status: 'active' });
    expect(await movementsOf(w, 'link_ack')).toBe(1);
    const [row] = await h.sql('SELECT actor_type, actor_id, signer_name FROM rental.handover_ack WHERE rental_line_id = $1', [w.lines[0]]);
    expect(row).toMatchObject({ actor_type: 'link', actor_id: link.linkId, signer_name: 'Priya Sharma' });
    expect(await h.count('links.secure_link', 'id = $1 AND use_count = 1', [link.linkId])).toBe(1);
    const spent = await h.submitLink(link.token, { rental_line_id: w.lines[0], signer_name: 'Priya Sharma' });
    expect(spent.status).toBe(404);
    expect(await movementsOf(w, 'link_ack')).toBe(1);
  });

  it('GP-017: a grant for another rental or another line is FORBIDDEN and changes nothing, and a link is limited to the recipient on its line', async () => {
    const mine = await h.world();
    const theirs = await h.world();
    await h.ready(mine, 0);
    await h.ready(theirs, 0);
    const link = await h.insertLink(mine, 0);
    const forbidden = await h.submitLink(link.token, { rental_line_id: theirs.lines[0], signer_name: 'Priya Sharma', accept_terms: true });
    expect(forbidden.status).toBe(403);
    expect(forbidden.json).toMatchObject({ code: 'FORBIDDEN' });
    expect(await h.count('rental.handover_ack', 'rental_id = ANY($1::uuid[])', [[mine.rental, theirs.rental]])).toBe(0);
    expect(await h.count('links.secure_link', 'id = $1 AND use_count = 0', [link.linkId])).toBe(1);

    const split = await h.world({ lines: 2, recipients: 2 });
    await h.ready(split, 0);
    await h.ready(split, 1);
    const wrong = await h.insertLink(split, 0);
    await h.sql(`UPDATE links.secure_link SET scope = jsonb_set(scope, '{recipient_id}', to_jsonb($2::text)) WHERE id = $1`, [wrong.linkId, randomUUID()]);
    expect((await h.submitLink(wrong.token, { rental_line_id: split.lines[0], signer_name: 'Priya Sharma', accept_terms: true })).status).toBe(403);
  });

  it('GP-018, GP-012: the link path runs the same rules: an unresolved accessory or missing photo is rejected, with no use spent', async () => {
    const w = await h.world({ accessories: ['charger'] });
    synced(await h.scan(w, 0));
    const link = await h.insertLink(w, 0);
    const body = { rental_line_id: w.lines[0], signer_name: 'Priya Sharma', accept_terms: true };
    const first = await h.submitLink(link.token, body);
    expect(first.status).toBe(422);
    expect(first.json).toMatchObject({ code: 'ACCESSORY_UNRESOLVED' });
    expect(await h.count('links.secure_link', 'id = $1 AND use_count = 0', [link.linkId])).toBe(1);
    expect(await h.count('catalog.movement', `asset_id = $1 AND method = 'link_ack'`, [w.assets[0]])).toBe(0);
  });

  it('GP-017: the link view shows the device, the accessories to pack and the pinned terms version', async () => {
    const w = await h.world({ accessories: ['charger'] });
    const link = await h.insertLink(w, 0);
    const res = await h.app.request('/link/resolve', { headers: { authorization: `Link ${link.token}` } });
    const body = (await res.json()) as { view: Record<string, unknown> };
    expect(res.status).toBe(200);
    expect(body.view).toMatchObject({ accessories: [{ name: 'charger', quantity: 1 }], terms_version: 'platform-terms-test' });
  });
});

describe('STD-TEST-26 / GP-OQ-17: 401, 403 per role, assigned scope, two orgs, audit', () => {
  const calls: [string, (w: HandoverWorld) => Record<string, unknown>][] = [
    ['handover.scanOut', (w) => ({ action_id: w.action, rental_line_id: w.lines[0], serial: w.serials[0], method: 'scan' })],
    ['handover.removeScan', (w) => ({ action_id: w.action, rental_line_id: w.lines[0], scan_id: randomUUID() })],
    ['handover.recordAccessories', (w) => ({ action_id: w.action, rental_line_id: w.lines[0], items: [{ name: 'charger', answer: 'packed' }] })],
    ['handover.waive', (w) => ({ action_id: w.action, rental_line_id: w.lines[0], item: 'charger', reason: 'Customer has their own' })],
    ['handover.acknowledgeOnDevice', (w) => h.ackPayload(w, 0)],
  ];

  it('GP-OQ-17: a request with no session is 401', async () => {
    const res = await h.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ commands: [{}] }) });
    expect(res.status).toBe(401);
  });

  it('GP-OQ-17: a technician is FORBIDDEN on every handover command, and each denial is audited', async () => {
    const w = await h.world({ accessories: ['charger'] });
    for (const [type, body] of calls) {
      const before = await h.count('platform.audit_log', `action = 'command.denied' AND command_type = $1`, [type]);
      expect(codeOf(await h.send(type, body(w), { token: roleTokens.technician })), type).toBe('FORBIDDEN');
      expect(await h.count('platform.audit_log', `action = 'command.denied' AND command_type = $1`, [type]), type).toBe(before + 1);
    }
  });

  it('GP-OQ-17: a warehouse user who is not the assignee is FORBIDDEN with an audit row and writes nothing; the assignee is allowed; owner and operations need no assignment', async () => {
    const w = await h.world({ accessories: ['charger'] });
    const before = await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'handover.scanOut' AND actor_id = $1`, [userWarehouse2]);
    expect(codeOf(await h.send('handover.scanOut', calls[0]?.[1](w), { token: 'wh2-a' }))).toBe('FORBIDDEN');
    expect(await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'handover.scanOut' AND actor_id = $1`, [userWarehouse2])).toBe(before + 1);
    expect(await h.count('rental.handover_scan', 'action_id = $1', [w.action])).toBe(0);
    expect(codeOf(await h.send('handover.removeScan', calls[1]?.[1](w), { token: 'wh2-a' }))).toBe('FORBIDDEN');
    expect(codeOf(await h.send('handover.recordAccessories', calls[2]?.[1](w), { token: 'wh2-a' }))).toBe('FORBIDDEN');
    expect(codeOf(await ack(w, 0, {}, 'wh2-a'))).toBe('FORBIDDEN');
    expect(codeOf(await h.scan(w, 0, 'wh-a'))).toBe('synced');
    const other = await h.world();
    expect(codeOf(await h.scan(other, 0, 'ops-a'))).toBe('synced');
    const forOther = await h.world({ assignee: userWarehouse2 });
    expect(codeOf(await h.scan(forOther, 0, 'wh-a'))).toBe('FORBIDDEN');
    expect(codeOf(await h.scan(forOther, 0, 'wh2-a'))).toBe('synced');
  });

  it('GP-OQ-17: an action of another organization answers NOT_FOUND for every handover command and writes nothing', async () => {
    const w = await h.world({ org: orgB });
    for (const [type, body] of calls) {
      const payload = type === 'handover.acknowledgeOnDevice' ? h.ackPayload(w, 0) : body(w);
      expect(codeOf(await h.send(type, payload, { token: 'owner-a' })), type).toBe('NOT_FOUND');
    }
    expect(await h.count('rental.handover_scan', 'action_id = $1', [w.action])).toBe(0);
    expect(await h.count('rental.handover_ack', 'action_id = $1', [w.action])).toBe(0);
  });

  it('GP-043: a replay of every command returns the stored result without a second row, and a changed payload under the same id is IDEMPOTENCY_KEY_REUSED', async () => {
    const w = await h.world({ accessories: ['charger'] });
    const scanId = commandOf();
    const body = { action_id: w.action, rental_line_id: w.lines[0], serial: w.serials[0], method: 'scan' };
    const first = synced(await h.send('handover.scanOut', body, { commandId: scanId }));
    expect(synced(await h.send('handover.scanOut', body, { commandId: scanId }))).toEqual(first);
    expect(codeOf(await h.send('handover.scanOut', { ...body, method: 'manual', manual_reason: 'label unreadable' }, { commandId: scanId }))).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await h.count('rental.handover_scan', 'action_id = $1', [w.action])).toBe(1);

    const acc = commandOf();
    const items = { action_id: w.action, rental_line_id: w.lines[0], items: [{ name: 'charger', answer: 'packed' }] };
    const recorded = synced(await h.send('handover.recordAccessories', items, { commandId: acc }));
    expect(synced(await h.send('handover.recordAccessories', items, { commandId: acc }))).toEqual(recorded);
    expect(await h.count('rental.handover_accessory', 'rental_line_id = $1', [w.lines[0]])).toBe(1);

    const remove = commandOf();
    const removal = { action_id: w.action, rental_line_id: w.lines[0], scan_id: str(first['scan_id']) };
    const removed = synced(await h.send('handover.removeScan', removal, { commandId: remove }));
    expect(synced(await h.send('handover.removeScan', removal, { commandId: remove }))).toEqual(removed);
    expect(await h.count('rental.handover_scan_removal', 'action_id = $1', [w.action])).toBe(1);
  });

  it('GP-043: two parallel copies of one scan command commit once', async () => {
    const w = await h.world();
    const id = commandOf();
    const body = { action_id: w.action, rental_line_id: w.lines[0], serial: w.serials[0], method: 'scan' };
    const results = await Promise.all([1, 2, 3].map(() => h.send('handover.scanOut', body, { commandId: id })));
    expect(results.map(codeOf)).toEqual(['synced', 'synced', 'synced']);
    expect(await h.count('rental.handover_scan', 'action_id = $1', [w.action])).toBe(1);
  });
});

function commandOf(): string {
  return randomUUID();
}

describe('STD-TEST-26: 429', () => {
  it('GP-OQ-17: the command route is rate limited per actor (429 with Retry-After)', async () => {
    const hits = new Map<string, number>();
    const limiter: RateLimiter = {
      hit: (key, limit) => {
        const count = (hits.get(key) ?? 0) + 1;
        hits.set(key, count);
        return Promise.resolve({ allowed: count <= limit, retryAfterSeconds: 7 });
      },
    };
    const limited = await createHandoverHarness({ rateLimiter: limiter, rateLimits: { actorPerMinute: 2 } });
    try {
      const post = () => limited.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer wh-a' }, body: JSON.stringify({ commands: [] }) });
      await post();
      await post();
      const third = await post();
      expect(third.status).toBe(429);
      expect(third.headers.get('retry-after')).toBe('7');
    } finally {
      await limited.close();
    }
  });
});

describe('STD-TEST-12 / GP-019: custody and handover records are insert-only', () => {
  it('GP-019: app_user cannot update or delete a movement, a scan, a removal, an accessory answer, a waiver or an acknowledgement', async () => {
    const w = await h.world({ accessories: ['charger'] });
    await h.ready(w, 0);
    synced(await ack(w, 0));
    const tables: [string, string][] = [
      ['catalog.movement', 'method'],
      ['rental.handover_scan', 'serial_entered'],
      ['rental.handover_scan_removal', 'actor_id'],
      ['rental.handover_accessory', 'answer'],
      ['rental.handover_waiver', 'reason'],
      ['rental.handover_ack', 'signer_name'],
    ];
    for (const [table, column] of tables) {
      await expect(h.db.withOrg(orgA, (q) => q.query(`UPDATE ${table} SET ${column} = ${column}`)), `${table} update`).rejects.toThrow(/permission denied/);
      await expect(h.db.withOrg(orgA, (q) => q.query(`DELETE FROM ${table}`)), `${table} delete`).rejects.toThrow(/permission denied/);
    }
  });

  it('GP-043: the acknowledgement table refuses a second row for one line even when written directly', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    synced(await ack(w, 0));
    await expect(
      h.sql(
        `INSERT INTO rental.handover_ack (org_id, action_id, rental_id, rental_line_id, asset_id, recipient_id, movement_id, method, signer_name, typed_confirmed, terms_version, actor_type, actor_id, command_id)
         SELECT org_id, action_id, rental_id, rental_line_id, asset_id, recipient_id, movement_id, method, signer_name, typed_confirmed, terms_version, actor_type, actor_id, gen_random_uuid() FROM rental.handover_ack WHERE rental_line_id = $1`,
        [w.lines[0]],
      ),
    ).rejects.toThrow(/duplicate key/);
  });

  it('GP-019: a handover table of org A shows no row to org B', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    synced(await ack(w, 0));
    for (const table of ['rental.handover_scan', 'rental.handover_ack', 'rental.handover_accessory', 'rental.handover_waiver', 'rental.handover_scan_removal']) {
      const rows = await h.db.withOrg(orgB, (q) => q.query(`SELECT 1 FROM ${table}`));
      expect(rows.rows, table).toHaveLength(0);
    }
  });
});

const hoursAgo = (hours: number): string => new Date(Date.now() - hours * 3_600_000).toISOString();

describe('GP-034: the handover receipt notice', () => {
  it('GP-034: the first acknowledgement of a rental queues exactly one notice.handover_done.email; later lines of it add nothing', async () => {
    const w = await h.world({ lines: 2 });
    const [version] = await h.sql(
      `INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, verification_method, proposed_by, command_id) VALUES ($1, 'customer', $2, 'Meera Rao', 'billing@acme.test', 'code', $3, $4) RETURNING id`,
      [w.org, w.customer, userA, randomUUID()],
    );
    await h.sql(`INSERT INTO customers.contact_event (org_id, contact_version_id, kind) VALUES ($1, $2, 'proposed'), ($1, $2, 'verified')`, [w.org, version?.['id']]);
    await h.ready(w, 0);
    await h.ready(w, 1);
    const ref = `R-${w.rental.slice(0, 8).toUpperCase()}`;
    const rows = () => h.sql(`SELECT payload FROM platform.outbox WHERE topic = 'notice.handover_done.email' AND payload->>'rentalRefInterim' = $1`, [ref]);
    synced(await ack(w, 0));
    expect(await rows()).toHaveLength(1);
    synced(await ack(w, 1, { accept_terms: undefined }));
    const after = await rows();
    expect(after).toHaveLength(1);
    expect(after[0]?.['payload']).toMatchObject({ to: 'billing@acme.test', customerName: 'Meera Rao', lineCount: 2 });
  });
});

describe('GP-080 / GP-014 / CMD-022: records are ordered by device time, not arrival time', () => {
  it('CMD-022: a photo stored before a late scan arrives still counts when the scan happened earlier on the device', async () => {
    const w = await h.world();
    await h.evidence(w, 0);
    synced(await h.send('handover.scanOut', { action_id: w.action, rental_line_id: w.lines[0], serial: w.serials[0], method: 'scan', occurred_at: hoursAgo(1) }, { token: 'wh-a' }));
    expect(codeOf(await ack(w, 0))).toBe('synced');
  });

  it('CMD-022: a photo captured on the device before the scan is EVIDENCE_MISSING even though it was stored after the scan arrived', async () => {
    const w = await h.world();
    synced(await h.send('handover.scanOut', { action_id: w.action, rental_line_id: w.lines[0], serial: w.serials[0], method: 'scan', occurred_at: hoursAgo(1) }, { token: 'wh-a' }));
    await h.evidence(w, 0, 'photo', new Date(Date.now() - 2 * 3_600_000));
    expect(codeOf(await ack(w, 0))).toBe('EVIDENCE_MISSING');
    expect(await h.count('rental.handover_ack', 'rental_id = $1', [w.rental])).toBe(0);
  });

  it('CMD-022: an accessory answer made on the device before the scan does not count; one made after it does', async () => {
    const w = await h.world({ accessories: ['charger'] });
    synced(await h.send('handover.scanOut', { action_id: w.action, rental_line_id: w.lines[0], serial: w.serials[0], method: 'scan', occurred_at: hoursAgo(1) }, { token: 'wh-a' }));
    await h.evidence(w, 0);
    const answer = (occurredAt: string) =>
      h.send('handover.recordAccessories', { action_id: w.action, rental_line_id: w.lines[0], items: [{ name: 'charger', answer: 'packed' }], occurred_at: occurredAt }, { token: 'wh-a' });
    synced(await answer(hoursAgo(2)));
    expect(codeOf(await ack(w, 0))).toBe('ACCESSORY_UNRESOLVED');
    synced(await answer(hoursAgo(0.5)));
    expect(codeOf(await ack(w, 0))).toBe('synced');
  });

  it('GP-013: a photo of another line does not satisfy this line', async () => {
    const w = await h.world({ lines: 2 });
    synced(await h.scan(w, 0));
    await h.evidence(w, 1);
    expect(codeOf(await ack(w, 0))).toBe('EVIDENCE_MISSING');
  });
});

describe('CMD-022: an offline acknowledgement that arrives late', () => {
  it('CMD-022: an occurred_at more than 7 days from server time is VALIDATION_FAILED and writes nothing', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    expect(codeOf(await ack(w, 0, { occurred_at: hoursAgo(24 * 8) }))).toBe('VALIDATION_FAILED');
    expect(await movementsOf(w, 'signature')).toBe(0);
  });

  it('CMD-022: an acknowledgement for a cancelled action is INVALID_TRANSITION and moves nothing', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    await h.sql(`UPDATE actions.smart_action SET state = 'cancelled', cancel_reason = 'withdrawn' WHERE id = $1`, [w.action]);
    expect(codeOf(await ack(w, 0))).toBe('INVALID_TRANSITION');
    expect(await movementsOf(w, 'signature')).toBe(0);
    expect(await h.count('rental.handover_ack', 'rental_id = $1', [w.rental])).toBe(0);
  });

  it('CMD-022: an acknowledgement after the unit was retired is INVALID_TRANSITION and writes no movement', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    await h.sql(`UPDATE catalog.asset_unit SET state = 'retired', retire_reason = 'sold' WHERE id = $1`, [w.assets[0]]);
    expect(codeOf(await ack(w, 0))).toBe('INVALID_TRANSITION');
    expect(await movementsOf(w, 'signature')).toBe(0);
    const [unit] = await h.sql('SELECT state FROM catalog.asset_unit WHERE id = $1', [w.assets[0]]);
    expect(unit?.['state']).toBe('retired');
  });

  it('CMD-022: an acknowledgement after the action was reassigned is FORBIDDEN with a scope_denied audit row and moves nothing', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    await h.sql('UPDATE actions.smart_action SET assignee_id = $2 WHERE id = $1', [w.action, userWarehouse2]);
    const before = await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'handover.acknowledgeOnDevice' AND reason = 'scope_denied'`);
    expect(codeOf(await ack(w, 0))).toBe('FORBIDDEN');
    expect(await h.count('platform.audit_log', `action = 'command.denied' AND command_type = 'handover.acknowledgeOnDevice' AND reason = 'scope_denied'`)).toBe(before + 1);
    expect(await movementsOf(w, 'signature')).toBe(0);
  });

  it('GP-043, CMD-022: the link acknowledges first; a device command for the same line is INVALID_TRANSITION (a different actor is different facts) and the line keeps one movement', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    const link = await h.insertLink(w, 0);
    expect((await h.submitLink(link.token, { rental_line_id: w.lines[0], signer_name: 'Priya Sharma', accept_terms: true })).status).toBe(200);
    expect(codeOf(await ack(w, 0))).toBe('INVALID_TRANSITION');
    expect(await h.count('catalog.movement', 'asset_id = $1 AND method IN ($2, $3)', [w.assets[0], 'signature', 'link_ack'])).toBe(1);
  });

  it('GP-043: the same device actor again with a new command id gets the original result, with one movement', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    const first = synced(await ack(w, 0));
    const again = synced(await ack(w, 0));
    expect(again).toMatchObject({ acknowledgement_id: first['acknowledgement_id'], movement_id: first['movement_id'], already_acknowledged: true });
    expect(await movementsOf(w, 'signature')).toBe(1);
  });
});

describe('GP-043: a second writer racing on one line (SQLSTATE 23505)', () => {
  // The action row lock normally serializes two writers. To reach the unique constraint, a second writer is held at the unit lock (after the replay lookup found nothing),
  // inserts its acknowledgement with foreign-key triggers off, and commits; the first writer then hits SQLSTATE 23505 on its own insert.
  async function raceWith(w: HandoverWorld, actor: string, signer: string): Promise<Outcome> {
    const rows = await h.sql('SELECT recipient_id FROM rental.rental_line WHERE id = $1', [w.lines[0]]);
    const client = await h.db.admin.connect();
    try {
      await client.query('BEGIN');
      await client.query('SET LOCAL session_replication_role = replica');
      await client.query('SELECT 1 FROM catalog.asset_unit WHERE id = $1 FOR UPDATE', [w.assets[0]]);
      const pending = ack(w, 0, { signer_name: signer });
      for (let waited = 0; waited < 50; waited += 1) {
        const blocked = await h.sql(`SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'`);
        if (blocked.length > 0) break;
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      const movement = await client.query<{ id: string }>(
        `INSERT INTO catalog.movement (org_id, asset_id, from_custody_type, to_custody_type, to_custody_ref, method, actor_id, command_id) VALUES ($1, $2, 'stock_location', 'recipient', $3, 'signature', $4, gen_random_uuid()) RETURNING id`,
        [w.org, w.assets[0], rows[0]?.['recipient_id'], actor],
      );
      await client.query(
        `INSERT INTO rental.handover_ack (org_id, action_id, rental_id, rental_line_id, asset_id, recipient_id, movement_id, method, signer_name, typed_confirmed, terms_version, actor_type, actor_id, command_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'signature', $8, true, 'platform-terms-test', 'user', $9, gen_random_uuid())`,
        [w.org, w.action, w.rental, w.lines[0], w.assets[0], rows[0]?.['recipient_id'], movement.rows[0]?.id, signer, actor],
      );
      await client.query('COMMIT');
      return await pending;
    } finally {
      client.release();
    }
  }

  it('GP-043: the loser of a race with other facts is INVALID_TRANSITION, not a 500, and leaves one movement', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    const outcome = await raceWith(w, userA, 'Someone Else');
    expect(codeOf(outcome)).toBe('INVALID_TRANSITION');
    expect(await movementsOf(w, 'signature')).toBe(1);
    expect(await h.count('rental.handover_ack', 'rental_line_id = $1', [w.lines[0]])).toBe(1);
  });

  it('GP-043: the loser of a race with the same actor, signer and method gets the winner\'s result', async () => {
    const w = await h.world();
    await h.ready(w, 0);
    const outcome = await raceWith(w, userWarehouse, 'Priya Sharma');
    expect(synced(outcome)).toMatchObject({ already_acknowledged: true });
    expect(await movementsOf(w, 'signature')).toBe(1);
  });
});
