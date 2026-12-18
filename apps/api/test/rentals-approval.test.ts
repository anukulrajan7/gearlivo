import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { defaultApprovalPoints } from '../src/modules/workspace/index.ts';
import type { RateLimiter } from '../src/pipeline/rate-limit.ts';
import { codeOf, createRentalsHarness, orgA, orgB, roleTokens, str, synced, userOps, userOwner2, userWarehouse } from './support/rentals-harness.ts';
import type { Outcome, RentalsHarness } from './support/rentals-harness.ts';

let h: RentalsHarness;
let policyVersion = 0;

beforeAll(async () => {
  h = await createRentalsHarness();
  await h.addMember(userOps, 'operations');
  await h.addMember(userWarehouse, 'warehouse');
});

afterAll(async () => {
  await h.close();
});

async function setPoint(enabled: boolean, thresholdPaise: number | null = null): Promise<void> {
  policyVersion += 1;
  await h.sql(`INSERT INTO identity.approval_policy (org_id, version, points, created_by) VALUES ($1, $2, $3::jsonb, $4)`, [
    orgA,
    policyVersion,
    JSON.stringify({ ...defaultApprovalPoints, cancellationAfterReservation: { enabled, thresholdPaise } }),
    '00000000-0000-4000-8000-0000000000c3',
  ]);
}

let day = 0;
async function reserved(token = 'owner-a'): Promise<string> {
  day += 1;
  const { customer, recipient } = await h.newCustomer();
  const model = await h.newModel();
  const unit = await h.newUnit(model);
  const start = `2029-${String(1 + Math.floor(day / 25)).padStart(2, '0')}-${String(1 + (day % 25)).padStart(2, '0')}`;
  const created = synced(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: start, end_on: start, lines: [{ asset_id: unit, recipient_id: recipient }] }, { token }));
  const rental = str(created['rental_id']);
  synced(await h.send('rental.reserve', { rental_id: rental, preview_hash: (created['preview'] as { preview_hash: string }).preview_hash }, { token }));
  return rental;
}

async function status(rental: string): Promise<string> {
  return str((await h.sql('SELECT status FROM rental.rental WHERE id = $1', [rental]))[0]?.['status']);
}

function proposalOf(out: Outcome): string {
  if (out.status !== 'rejected') throw new Error('expected a rejection');
  return str((out.problem.extensions as { proposal_id: string }).proposal_id);
}

describe('GP-OQ-08 / A1: cancel after reserve with the approval point on', () => {
  it('GP-OQ-08: with the point off, a reserved rental cancels at once', async () => {
    const rental = await reserved();
    synced(await h.send('rental.cancel', { rental_id: rental }));
    expect(await status(rental)).toBe('cancelled');
  });

  it('GP-OQ-08: with the point on, cancel answers APPROVAL_REQUIRED, creates one pending proposal and changes nothing else', async () => {
    await setPoint(true);
    const rental = await reserved();
    const out = await h.send('rental.cancel', { rental_id: rental }, { token: 'ops-a' });
    expect(codeOf(out)).toBe('APPROVAL_REQUIRED');
    expect(await status(rental)).toBe('reserved');
    expect(await h.sql(`SELECT count(*)::int AS n FROM rental.reservation WHERE rental_id = $1 AND status = 'held'`, [rental])).toEqual([{ n: 1 }]);
    const proposals = await h.sql('SELECT id, proposed_by, policy_version FROM rental.cancellation_proposal WHERE rental_id = $1', [rental]);
    expect(proposals).toHaveLength(1);
    expect(proposals[0]).toMatchObject({ id: proposalOf(out), proposed_by: userOps, policy_version: policyVersion });
    const again = await h.send('rental.cancel', { rental_id: rental }, { token: 'ops-a' });
    expect(proposalOf(again)).toBe(proposalOf(out));
    expect(await h.sql('SELECT 1 FROM rental.cancellation_proposal WHERE rental_id = $1', [rental])).toHaveLength(1);
  });

  it('GP-OQ-08: the approval point has a threshold: a rental below it cancels at once', async () => {
    await setPoint(true, 10_000_000);
    const rental = await reserved();
    synced(await h.send('rental.cancel', { rental_id: rental }));
    expect(await status(rental)).toBe('cancelled');
    await setPoint(true);
  });

  it('GP-OQ-08: a total exactly equal to the threshold needs approval; one paise above the total does not', async () => {
    await setPoint(true, 100_000);
    const atThreshold = await reserved();
    expect(codeOf(await h.send('rental.cancel', { rental_id: atThreshold }))).toBe('APPROVAL_REQUIRED');
    expect(await status(atThreshold)).toBe('reserved');
    await setPoint(true, 100_001);
    const below = await reserved();
    synced(await h.send('rental.cancel', { rental_id: below }));
    expect(await status(below)).toBe('cancelled');
    await setPoint(true);
  });

  it('CMD-010: replaying a rejected APPROVAL_REQUIRED cancel returns the same proposal and stores one', async () => {
    await setPoint(true);
    const rental = await reserved();
    const commandId = randomUUID();
    const one = await h.send('rental.cancel', { rental_id: rental }, { commandId });
    const two = await h.send('rental.cancel', { rental_id: rental }, { commandId });
    expect(codeOf(two)).toBe('APPROVAL_REQUIRED');
    expect(proposalOf(two)).toBe(proposalOf(one));
    expect(await h.sql('SELECT 1 FROM rental.cancellation_proposal WHERE rental_id = $1', [rental])).toHaveLength(1);
  });

  it('GP-OQ-08: a draft never needs approval', async () => {
    const { customer, recipient } = await h.newCustomer();
    const unit = await h.newUnit(await h.newModel());
    const created = synced(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2029-09-01', end_on: '2029-09-01', lines: [{ asset_id: unit, recipient_id: recipient }] }));
    synced(await h.send('rental.cancel', { rental_id: str(created['rental_id']) }));
  });

  it('WSP-024: the proposer cannot approve; when another owner exists the refusal says solo_eligible false', async () => {
    const rental = await reserved();
    const proposal = proposalOf(await h.send('rental.cancel', { rental_id: rental }));
    await h.addMember(userOwner2, 'owner');
    const out = await h.send('rental.cancel.approve', { proposal_id: proposal });
    expect(codeOf(out)).toBe('FORBIDDEN');
    expect(out.status === 'rejected' ? out.detail : '').toContain('solo_eligible: false');
    expect(await status(rental)).toBe('reserved');
  });

  it('GP-OQ-08: another owner approves: the rental is cancelled through the shared cancellation, one decision row, reservations released', async () => {
    const rental = await reserved();
    const proposal = proposalOf(await h.send('rental.cancel', { rental_id: rental }));
    const done = synced(await h.send('rental.cancel.approve', { proposal_id: proposal }, { token: 'owner2-a' }));
    expect(done).toMatchObject({ status: 'cancelled', self_approved: false, released_reservations: 1 });
    expect(await status(rental)).toBe('cancelled');
    expect(await h.sql('SELECT decision, decided_by, solo_approval FROM rental.cancellation_decision WHERE proposal_id = $1', [proposal])).toEqual([{ decision: 'approved', decided_by: userOwner2, solo_approval: false }]);
    expect(codeOf(await h.send('rental.cancel.approve', { proposal_id: proposal }, { token: 'owner2-a' }))).toBe('STALE_STATE');
  });

  it('WSP-024: operations and warehouse cannot approve, with an audit row for the denied command', async () => {
    const rental = await reserved();
    const proposal = proposalOf(await h.send('rental.cancel', { rental_id: rental }));
    const before = Number((await h.sql('SELECT count(*)::int AS n FROM platform.audit_log'))[0]?.['n']);
    expect(codeOf(await h.send('rental.cancel.approve', { proposal_id: proposal }, { token: 'wh-a' }))).toBe('FORBIDDEN');
    expect(codeOf(await h.send('rental.cancel.approve', { proposal_id: proposal }, { token: 'ops-a' }))).toBe('FORBIDDEN');
    expect(Number((await h.sql('SELECT count(*)::int AS n FROM platform.audit_log'))[0]?.['n'])).toBeGreaterThanOrEqual(before + 2);
    expect(await status(rental)).toBe('reserved');
  });
});

describe('WSP-053..055: solo-owner approval', () => {
  it('WSP-053: a lone owner who proposed needs soloApproval: without it FORBIDDEN solo_eligible true; with it the cancel runs and is flagged self-approved and audited', async () => {
    const solo = await createRentalsHarness();
    try {
      await solo.sql(`INSERT INTO identity.approval_policy (org_id, version, points, created_by) VALUES ($1, 1, $2::jsonb, $3)`, [
        orgA,
        JSON.stringify({ ...defaultApprovalPoints, cancellationAfterReservation: { enabled: true, thresholdPaise: null } }),
        '00000000-0000-4000-8000-0000000000c3',
      ]);
      const { customer, recipient } = await solo.newCustomer();
      const unit = await solo.newUnit(await solo.newModel());
      const created = synced(await solo.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2029-10-01', end_on: '2029-10-01', lines: [{ asset_id: unit, recipient_id: recipient }] }));
      const rental = str(created['rental_id']);
      synced(await solo.send('rental.reserve', { rental_id: rental, preview_hash: (created['preview'] as { preview_hash: string }).preview_hash }));
      const proposal = proposalOf(await solo.send('rental.cancel', { rental_id: rental }));

      const refused = await solo.send('rental.cancel.approve', { proposal_id: proposal });
      expect(codeOf(refused)).toBe('FORBIDDEN');
      expect(refused.status === 'rejected' ? refused.detail : '').toContain('solo_eligible: true');
      expect(codeOf(await solo.send('rental.cancel.approve', { proposal_id: proposal, soloApproval: { reason: 'too short', confirmed: true } }))).toBe('VALIDATION_FAILED');

      const done = synced(await solo.send('rental.cancel.approve', { proposal_id: proposal, soloApproval: { reason: 'Only owner, customer withdrew', confirmed: true } }));
      expect(done).toMatchObject({ status: 'cancelled', self_approved: true });
      expect(await solo.sql('SELECT solo_approval, solo_reason FROM rental.cancellation_decision WHERE proposal_id = $1', [proposal])).toEqual([{ solo_approval: true, solo_reason: 'Only owner, customer withdrew' }]);
      const audit = await solo.sql(`SELECT detail FROM platform.audit_log WHERE action = 'rental.cancel.self_approved'`);
      expect(audit[0]?.['detail']).toMatchObject({ self_approved: true, eligible_approvers: 1, rental_id: rental });
    } finally {
      await solo.close();
    }
  });
});

describe('STD-TEST-26 / RF-050: 401, 403, 429, audit and two-org isolation', () => {
  it('GP-038: owner and operations may create, reserve and cancel; warehouse and technician are FORBIDDEN with an audit row each', async () => {
    const { customer, recipient } = await h.newCustomer();
    const unit = await h.newUnit(await h.newModel());
    const body = { customer_id: customer, rate_basis: 'daily', start_on: '2029-11-01', end_on: '2029-11-01', lines: [{ asset_id: unit, recipient_id: recipient }] };
    for (const role of ['warehouse', 'technician'] as const) {
      const before = Number((await h.sql('SELECT count(*)::int AS n FROM platform.audit_log'))[0]?.['n']);
      expect(codeOf(await h.send('rental.createDraft', body, { token: roleTokens[role] })), role).toBe('FORBIDDEN');
      expect(codeOf(await h.send('rental.reserve', { rental_id: randomUUID(), preview_hash: 'a'.repeat(64) }, { token: roleTokens[role] })), role).toBe('FORBIDDEN');
      expect(codeOf(await h.send('rental.cancel', { rental_id: randomUUID() }, { token: roleTokens[role] })), role).toBe('FORBIDDEN');
      expect(Number((await h.sql('SELECT count(*)::int AS n FROM platform.audit_log'))[0]?.['n'])).toBe(before + 3);
    }
    const [row] = await h.sql(`SELECT action, command_type, permission, reason FROM platform.audit_log ORDER BY occurred_at DESC LIMIT 1`);
    expect(row).toMatchObject({ action: 'command.denied', command_type: 'rental.cancel', permission: 'rental.cancel', reason: 'can_denied' });
    expect(codeOf(await h.send('rental.createDraft', body, { token: 'ops-a' }))).toBe('synced');
  });

  it('GP-038: a request with no session is 401', async () => {
    const res = await h.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ commands: [{}] }) });
    expect(res.status).toBe(401);
  });

  it('GP-038: a rental of org A is invisible to org B: reserve, cancel and approve answer NOT_FOUND and change nothing', async () => {
    const rental = await reserved();
    expect(codeOf(await h.send('rental.reserve', { rental_id: rental, preview_hash: 'b'.repeat(64) }, { token: 'owner-b' }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('rental.cancel', { rental_id: rental }, { token: 'owner-b' }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('rental.cancel.approve', { proposal_id: randomUUID() }, { token: 'owner-b' }))).toBe('NOT_FOUND');
    expect(await status(rental)).toBe('reserved');
    const { customer } = await h.newCustomer(orgB);
    const unitA = await h.newUnit(await h.newModel());
    const { recipient } = await h.newCustomer(orgB);
    expect(codeOf(await h.send('rental.createDraft', { customer_id: customer, rate_basis: 'daily', start_on: '2029-12-01', end_on: '2029-12-01', lines: [{ asset_id: unitA, recipient_id: recipient }] }, { token: 'owner-b' }))).toBe('NOT_FOUND');
  });

  it('GP-038: the command route is rate limited per actor (429 with Retry-After)', async () => {
    const hits = new Map<string, number>();
    const limiter: RateLimiter = {
      hit: (key, limit) => {
        const count = (hits.get(key) ?? 0) + 1;
        hits.set(key, count);
        return Promise.resolve({ allowed: count <= limit, retryAfterSeconds: 9 });
      },
    };
    const limited = await createRentalsHarness({ rateLimiter: limiter, rateLimits: { actorPerMinute: 2 } });
    try {
      const body = { commands: [] as unknown[] };
      const post = () => limited.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer owner-a' }, body: JSON.stringify(body) });
      await post();
      await post();
      const third = await post();
      expect(third.status).toBe(429);
      expect(third.headers.get('retry-after')).toBe('9');
    } finally {
      await limited.close();
    }
  });
});

describe('GP-007, GP-S05: GET /v1/rentals/{rental_id}/cancellation', () => {
  async function read(path: string, token: string): Promise<{ status: number; body: unknown }> {
    const res = await h.app.request(path, { headers: { authorization: `Bearer ${token}` } });
    return { status: res.status, body: await res.json() };
  }

  it('GP-007: it names the undecided proposal, and null when the rental has none; warehouse is FORBIDDEN and another organization is 404', async () => {
    await setPoint(true);
    const rental = await reserved();
    const clean = await read(`/v1/rentals/${rental}/cancellation`, 'owner-a');
    expect(clean).toEqual({ status: 200, body: { rental_id: rental, pending_proposal_id: null } });
    const out = await h.send('rental.cancel', { rental_id: rental }, { token: 'ops-a' });
    const waiting = await read(`/v1/rentals/${rental}/cancellation`, 'ops-a');
    expect(waiting).toEqual({ status: 200, body: { rental_id: rental, pending_proposal_id: proposalOf(out) } });
    expect((await read(`/v1/rentals/${rental}/cancellation`, 'wh-a')).status).toBe(403);
    expect((await read(`/v1/rentals/${rental}/cancellation`, 'owner-b')).status).toBe(404);
    expect((await read(`/v1/rentals/${randomUUID()}/cancellation`, 'owner-a')).status).toBe(404);
    await setPoint(false);
  });
});
