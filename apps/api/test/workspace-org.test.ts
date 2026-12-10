import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { commandRegistry } from '@gearlivo/contracts';
import { can } from '@gearlivo/domain';
import { loadOrgSettings, transitionOrgLifecycle } from '../src/modules/workspace/index.ts';
import { withOrgTx } from '../src/pipeline/db.ts';
import { count, createWorkspaceHarness, problemCode } from './support/workspace-harness.ts';
import type { Member, WorkspaceHarness } from './support/workspace-harness.ts';

let h: WorkspaceHarness;
let orgA: string;
let owner: Member;
let orgB: string;
let ownerB: Member;

beforeAll(async () => {
  h = await createWorkspaceHarness();
  const a = await h.signIn('owner-a@acme.test');
  const createdA = await h.createWorkspace(a, 'Acme Rentals');
  orgA = createdA.orgId;
  owner = { user: a, jwt: createdA.jwt };
  const b = await h.signIn('owner-b@beta.test');
  const createdB = await h.createWorkspace(b, 'Beta Hire');
  orgB = createdB.orgId;
  ownerB = { user: b, jwt: createdB.jwt };
});

afterAll(async () => {
  await h.close();
});

const settings = (member: Member, org: string, payload: unknown) => h.staff(member.jwt, org, member.user.userId, 'org.settings.update', payload);

describe('workspace: create, isolation, lifecycle', () => {
  it('WST-006: a signed-in user creates a workspace, gets INR, state trial and is the only owner', async () => {
    const { rows } = await h.db.admin.query<{ currency: string; lifecycle_state: string; timezone: string; start_choice: string }>(
      'SELECT currency, lifecycle_state, timezone, start_choice FROM identity.organization WHERE org_id = $1',
      [orgA],
    );
    expect(rows[0]).toEqual({ currency: 'INR', lifecycle_state: 'trial', timezone: 'Asia/Kolkata', start_choice: 'my_file' });
    const members = await h.db.admin.query('SELECT user_id, role FROM identity.member WHERE org_id = $1', [orgA]);
    expect(members.rows).toEqual([{ user_id: owner.user.userId, role: 'owner' }]);
    expect(await count(h.db, 'identity.approval_policy', 'org_id = $1 AND version = 1', [orgA])).toBe(1);
    expect(await count(h.db, 'identity.org_lifecycle_event', `org_id = $1 AND new_state = 'trial' AND reason_code = 'trial_started'`, [orgA])).toBe(1);
  });

  it('WST-050: without the Terms checkbox org.create is 428 LEGAL_ACCEPTANCE_REQUIRED and no org exists', async () => {
    const user = await h.signIn('no-terms@acme.test');
    const before = await count(h.db, 'identity.organization');
    const result = await h.userCommand(await h.mint(user), user.userId, 'org.create', { name: 'Nope', businessContactEmail: user.email, termsAccepted: false });
    expect(problemCode(result)).toBe('LEGAL_ACCEPTANCE_REQUIRED');
    expect(result.status === 'rejected' ? result.problem.status : 0).toBe(428);
    expect(await count(h.db, 'identity.organization')).toBe(before);
    expect(await count(h.db, 'identity.member', 'user_id = $1', [user.userId])).toBe(0);
  });

  it('WST-050: a retried org.create with the same command_id returns the stored result and creates one org', async () => {
    const user = await h.signIn('retry@acme.test');
    const jwt = await h.mint(user);
    const commandId = randomUUID();
    const payload = { name: 'Retry Hire', businessContactEmail: user.email, termsAccepted: true };
    const first = await h.userCommand(jwt, user.userId, 'org.create', payload, commandId);
    const second = await h.userCommand(jwt, user.userId, 'org.create', payload, commandId);
    expect(first).toEqual(second);
    expect(await count(h.db, 'identity.organization', `name = 'Retry Hire'`)).toBe(1);
  });

  it('WST-064: the fleet size is optional, each of the 5 bands is stored and anything else is VALIDATION_FAILED', async () => {
    for (const band of ['up_to_50', '51_150', '151_250', '251_500', 'over_500']) {
      const user = await h.signIn(`fleet-${band}@acme.test`);
      const result = await h.userCommand(await h.mint(user), user.userId, 'org.create', { name: `Fleet ${band}`, businessContactEmail: user.email, termsAccepted: true, fleetSizeBand: band });
      expect(result.status).toBe('synced');
      expect(await count(h.db, 'identity.organization', 'name = $1 AND fleet_size_band = $2', [`Fleet ${band}`, band])).toBe(1);
    }
    const user = await h.signIn('fleet-bad@acme.test');
    const bad = await h.userCommand(await h.mint(user), user.userId, 'org.create', { name: 'Bad fleet', businessContactEmail: user.email, termsAccepted: true, fleetSizeBand: '9000' });
    expect(problemCode(bad)).toBe('VALIDATION_FAILED');
    expect(await count(h.db, 'identity.organization', `name = 'Bad fleet'`)).toBe(0);
  });

  it('WSP-058: the start choice is stored as a hint', async () => {
    const user = await h.signIn('start@acme.test');
    const result = await h.userCommand(await h.mint(user), user.userId, 'org.create', { name: 'One Laptop', businessContactEmail: user.email, termsAccepted: true, startChoice: 'one_laptop' });
    expect(result.status).toBe('synced');
    expect(await count(h.db, 'identity.organization', `name = 'One Laptop' AND start_choice = 'one_laptop'`)).toBe(1);
  });

  it('WST-007: a user of org A querying every tenant table with no org filter sees zero rows of org B', async () => {
    const { rows } = await h.db.admin.query<{ name: string }>(
      `SELECT n.nspname || '.' || c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname IN ('identity', 'platform') AND c.relkind = 'r'
          AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'org_id' AND NOT a.attisdropped)`,
    );
    expect(rows.length).toBeGreaterThan(5);
    for (const { name } of rows) {
      const seen = await h.db.withOrg(orgA, (q) => q.query(`SELECT 1 FROM ${name} WHERE org_id = $1`, [orgB]));
      expect(seen.rowCount, name).toBe(0);
      const all = await h.db.withOrg(orgA, (q) => q.query<{ org_id: string }>(`SELECT org_id FROM ${name}`));
      expect(all.rows.every((r) => r.org_id === orgA), name).toBe(true);
    }
  });

  it('WST-040: a new real org is in trial; a demo org has no state and is never gated', async () => {
    const demoOrg = randomUUID();
    await h.db.admin.query(`INSERT INTO identity.organization (org_id, name, kind, timezone, business_contact_email, created_by) VALUES ($1, 'Demo', 'demo', 'Asia/Kolkata', 'd@x.test', $2)`, [demoOrg, owner.user.userId]);
    const state = await h.db.admin.query('SELECT lifecycle_state FROM identity.organization WHERE org_id = $1', [demoOrg]);
    expect(state.rows[0]).toEqual({ lifecycle_state: null });
    const moved = await transitionOrgLifecycle(h.db.app, { orgId: demoOrg, reason: 'payment_failed', requestedBy: 'SUB', requestId: 'r' });
    expect(moved.ok).toBe(false);
    const real = await h.db.admin.query('SELECT lifecycle_state FROM identity.organization WHERE org_id = $1', [orgA]);
    expect(real.rows[0]).toEqual({ lifecycle_state: 'trial' });
  });

  it('WST-041: there is no command that writes the state, and settings cannot carry it', async () => {
    expect(Object.keys(commandRegistry).filter((type) => type.includes('lifecycle'))).toEqual([]);
    const result = await settings(owner, orgA, { name: 'Acme Rentals', lifecycleState: 'closed' });
    expect(result.status).toBe('synced');
    const row = await h.db.admin.query('SELECT lifecycle_state FROM identity.organization WHERE org_id = $1', [orgA]);
    expect(row.rows[0]).toEqual({ lifecycle_state: 'trial' });
  });

  it('WST-041: SUB and LGL transitions store old state, new state, reason and time, and one audit event each', async () => {
    const steps = [
      ['trial_converted', 'SUB', 'trial', 'active'],
      ['payment_failed', 'SUB', 'active', 'past_due'],
      ['payment_recovered', 'SUB', 'past_due', 'active'],
      ['owner_closed', 'LGL', 'active', 'closed'],
      ['owner_reopened', 'LGL', 'closed', 'active'],
    ] as const;
    for (const [reason, by, from, to] of steps) {
      const result = await transitionOrgLifecycle(h.db.app, { orgId: orgB, reason, requestedBy: by, requestId: `t-${reason}` });
      expect(result).toEqual({ ok: true, value: { oldState: from, newState: to } });
    }
    expect(await count(h.db, 'identity.org_lifecycle_event', 'org_id = $1', [orgB])).toBe(6);
    expect(await count(h.db, 'platform.audit_log', `org_id = $1 AND action = 'org.lifecycle.changed'`, [orgB])).toBe(5);
    const invalid = await transitionOrgLifecycle(h.db.app, { orgId: orgB, reason: 'trial_expired', requestedBy: 'SUB', requestId: 'bad' });
    expect(invalid.ok ? undefined : invalid.error.code).toBe('INVALID_TRANSITION');
  });

  it('WST-069: a lifecycle change in one org changes nothing in another, and one org cannot read the other', async () => {
    const closed = await transitionOrgLifecycle(h.db.app, { orgId: orgB, reason: 'owner_closed', requestedBy: 'LGL', requestId: 'close-b' });
    expect(closed.ok).toBe(true);
    const a = await h.db.admin.query('SELECT lifecycle_state FROM identity.organization WHERE org_id = $1', [orgA]);
    expect(a.rows[0]).toEqual({ lifecycle_state: 'trial' });
    const seen = await h.db.withOrg(orgA, (q) => q.query('SELECT org_id FROM identity.organization'));
    expect(seen.rows).toEqual([{ org_id: orgA }]);
    const eventsSeenByA = await h.db.withOrg(orgA, (q) => q.query('SELECT 1 FROM identity.org_lifecycle_event WHERE org_id = $1', [orgB]));
    expect(eventsSeenByA.rowCount).toBe(0);
    const wrongOrg = await h.staff(owner.jwt, orgB, owner.user.userId, 'org.settings.update', { name: 'x' });
    expect(problemCode(wrongOrg)).toBe('ORG_MISMATCH');
    await transitionOrgLifecycle(h.db.app, { orgId: orgB, reason: 'owner_reopened', requestedBy: 'LGL', requestId: 'reopen-b' });
  });
});

describe('workspace: settings and approval policy', () => {
  it('WST-021: hours and contact are saved, the audit holds old and new values, and personal fields hold a flag only', async () => {
    const hours = { mon: { open: '09:00', close: '18:00' }, sat: { open: '10:00', close: '14:00' } };
    const result = await settings(owner, orgA, { workingHours: hours, businessContactEmail: 'new-contact@acme.test', businessPhone: '+91 99999 00000' });
    expect(result.status).toBe('synced');
    const row = await h.db.admin.query('SELECT working_hours, business_contact_email FROM identity.organization WHERE org_id = $1', [orgA]);
    expect(row.rows[0]).toEqual({ working_hours: hours, business_contact_email: 'new-contact@acme.test' });
    const audit = await h.db.admin.query<{ detail: { changes: Record<string, unknown>[] } }>(
      `SELECT detail FROM platform.audit_log WHERE org_id = $1 AND action = 'org.settings.updated' ORDER BY occurred_at DESC LIMIT 1`,
      [orgA],
    );
    const changes = audit.rows[0]?.detail.changes ?? [];
    expect(changes).toContainEqual({ field: 'working_hours', old: {}, new: hours });
    expect(changes).toContainEqual({ field: 'business_contact_email', changed: true });
    expect(changes).toContainEqual({ field: 'business_phone', changed: true });
    expect(JSON.stringify(audit.rows[0])).not.toContain('new-contact@acme.test');
  });

  it('WST-066: a contact email change audits the field name and a flag only, then a timezone change audits old and new', async () => {
    await settings(owner, orgA, { businessContactEmail: 'first@acme.test' });
    await settings(owner, orgA, { timezone: 'Asia/Dubai' });
    const { rows } = await h.db.admin.query<{ detail: { changes: Record<string, unknown>[] } }>(
      `SELECT detail FROM platform.audit_log WHERE org_id = $1 AND action = 'org.settings.updated' ORDER BY occurred_at DESC LIMIT 2`,
      [orgA],
    );
    expect(rows[1]?.detail.changes).toEqual([{ field: 'business_contact_email', changed: true }]);
    expect(rows[0]?.detail.changes).toEqual([{ field: 'timezone', old: 'Asia/Kolkata', new: 'Asia/Dubai' }]);
  });

  it('WST-021: an invalid timezone or hours are VALIDATION_FAILED and change nothing', async () => {
    expect(problemCode(await settings(owner, orgA, { timezone: 'Mars/Olympus' }))).toBe('VALIDATION_FAILED');
    expect(problemCode(await settings(owner, orgA, { workingHours: { mon: { open: '18:00', close: '09:00' } } }))).toBe('VALIDATION_FAILED');
  });

  it('WST-024: deposit adjustment cannot be turned off, other points toggle and thresholds are saved in paise', async () => {
    const points = (deposit: boolean) => ({
      depositAdjustment: { enabled: deposit, thresholdPaise: null },
      chargeFee: { enabled: true, thresholdPaise: 500_000 },
      cancellationAfterReservation: { enabled: false },
      replacement: { enabled: true, thresholdPaise: 0 },
      extension: { enabled: false },
      vendorCostOverEstimate: { enabled: true, thresholdPaise: 1_000_000 },
    });
    const off = await h.staff(owner.jwt, orgA, owner.user.userId, 'approvalPolicy.update', { points: points(false) });
    expect(problemCode(off)).toBe('VALIDATION_FAILED');
    const on = await h.staff(owner.jwt, orgA, owner.user.userId, 'approvalPolicy.update', { points: points(true) });
    expect(on.status).toBe('synced');
    const row = await h.db.admin.query<{ points: { chargeFee: { thresholdPaise: number } } }>('SELECT points FROM identity.approval_policy WHERE org_id = $1 ORDER BY version DESC LIMIT 1', [orgA]);
    expect(row.rows[0]?.points.chargeFee.thresholdPaise).toBe(500_000);
  });

  it('WST-026: each save is a new version and earlier versions stay unchanged', async () => {
    const base = {
      depositAdjustment: { enabled: true },
      chargeFee: { enabled: false },
      cancellationAfterReservation: { enabled: false },
      replacement: { enabled: false },
      extension: { enabled: false },
      vendorCostOverEstimate: { enabled: false },
    };
    const before = await h.db.admin.query<{ version: number; points: unknown }>('SELECT version, points FROM identity.approval_policy WHERE org_id = $1 ORDER BY version', [orgA]);
    const latest = before.rows.at(-1)?.version ?? 0;
    const saved = await h.staff(owner.jwt, orgA, owner.user.userId, 'approvalPolicy.update', { points: { ...base, extension: { enabled: true, thresholdPaise: 100 } } });
    expect(saved.status === 'synced' ? saved.result['version'] : undefined).toBe(latest + 1);
    const after = await h.db.admin.query<{ version: number; points: unknown }>('SELECT version, points FROM identity.approval_policy WHERE org_id = $1 ORDER BY version', [orgA]);
    expect(after.rows.slice(0, before.rows.length)).toEqual(before.rows);
    expect(after.rows).toHaveLength(before.rows.length + 1);
    await expect(h.db.withOrg(orgA, (q) => q.query('UPDATE identity.approval_policy SET points = $1::jsonb', ['{}']))).rejects.toThrow(/permission denied/);
  });

  it('WST-079: the rates setting is owner-only, takes effect on the next check without sign-in and is isolated per org', async () => {
    const ops = await h.join(owner, orgA, 'ops@acme.test', 'operations');
    const warehouse = await h.join(owner, orgA, 'wh@acme.test', 'warehouse');
    const read = () => withOrgTx(h.db.app, { orgId: orgA, userId: ops.user.userId }, loadOrgSettings);
    expect(can('operations', 'pricePolicy.manage', { orgSettings: await read() })).toBe(false);

    for (const member of [ops, warehouse]) {
      const denied = await h.staff(member.jwt, orgA, member.user.userId, 'org.settings.update', { operationsCanSetRates: true });
      expect(problemCode(denied)).toBe('FORBIDDEN');
    }
    expect(can('operations', 'pricePolicy.manage', { orgSettings: await read() })).toBe(false);

    const on = await settings(owner, orgA, { operationsCanSetRates: true });
    expect(on.status).toBe('synced');
    const audit = await h.db.admin.query<{ detail: { changes: unknown[] } }>(`SELECT detail FROM platform.audit_log WHERE org_id = $1 AND action = 'org.settings.updated' ORDER BY occurred_at DESC LIMIT 1`, [orgA]);
    expect(audit.rows[0]?.detail.changes).toEqual([{ field: 'operations_can_set_rates', old: false, new: true }]);
    const settingOn = await read();
    expect(can('operations', 'pricePolicy.manage', { orgSettings: settingOn })).toBe(true);
    expect(can('warehouse', 'pricePolicy.manage', { orgSettings: settingOn })).toBe(false);
    expect(can('technician', 'pricePolicy.manage', { orgSettings: settingOn })).toBe(false);
    const otherOrg = await withOrgTx(h.db.app, { orgId: orgB, userId: ownerB.user.userId }, loadOrgSettings);
    expect(can('operations', 'pricePolicy.manage', { orgSettings: otherOrg })).toBe(false);

    await settings(owner, orgA, { operationsCanSetRates: false });
    expect(can('operations', 'pricePolicy.manage', { orgSettings: await read() })).toBe(false);
  });
});
