import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import pg from 'pg';
import { parse } from 'yaml';
import { mintToken, openDevice, slice2Tables, syncedTables } from '../src/device.ts';
import type { Device } from '../src/device.ts';
import { roles } from '../src/fixtures.ts';
import type { Role } from '../src/fixtures.ts';
import { findStrings } from '../src/scan.ts';
import { expectedSlice2, markersFor, seedSlice2Org, slice2Orgs, slice2User } from '../src/slice2.ts';
import type { Slice2Seed } from '../src/slice2.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const config = parse(readFileSync(path.resolve(here, '../../../packages/db/sync/sync-config.yaml'), 'utf8')) as { streams: Record<string, { query?: string; queries?: string[] }> };

const forbiddenColumn = /^code$|^salt$|token|storage_key|secret|_hash$|^sha256/;
const moneyColumns = ['rate_paise', 'expected_deposit_paise', 'billable_periods', 'late_fee_bp', 'policy_id', 'rate_basis', 'schedule_rule', 'anchor_on', 'period_count', 'total_paise'];

let admin: pg.Pool;
const seeds = new Map<string, Slice2Seed>();
const devices: Device[] = [];

async function deviceFor(role: Role, org: string, who: Role | 'warehouse2' | 'technician2' = role): Promise<Device> {
  const device = await openDevice({
    powersyncUrl: inject('powersyncUrl'),
    token: () => mintToken(inject('privateJwk'), { userId: slice2User(org, who), orgId: org, role }),
  });
  devices.push(device);
  return device;
}

async function settled(device: Device, role: Role): Promise<void> {
  const want = expectedSlice2[role];
  await device.waitFor(async () => {
    const counts = await device.slice2Counts();
    return slice2Tables.every((table) => counts[table] === want[table]);
  });
  await device.db.waitForFirstSync();
  await new Promise((resolve) => setTimeout(resolve, 1000));
  expect(await device.slice2Counts()).toEqual(want);
}

beforeAll(async () => {
  admin = new pg.Pool({ connectionString: inject('adminUrl'), max: 2 });
  for (const org of Object.values(slice2Orgs)) seeds.set(org, await seedSlice2Org(admin, org));
});

afterAll(async () => {
  for (const device of devices) await device.close();
  await admin.end();
});

function ownOrgRows(rows: Record<string, unknown>[], org: string): boolean {
  return rows.every((row) => row['org_id'] === org);
}

describe.each(roles)('slice-2 streams, role %s', (role) => {
  for (const org of Object.values(slice2Orgs)) {
    const label = org === slice2Orgs.a ? 'org A' : 'org B';
    const other = markersFor(org === slice2Orgs.a ? slice2Orgs.b : slice2Orgs.a);
    const own = markersFor(org);

    it(`CUR-029, CUR-030, SA-051, RF-043: a ${role} of ${label} receives exactly the rows of the role and no row of the other org`, async () => {
      const device = await deviceFor(role, org);
      await settled(device, role);

      expect(await device.slice2Counts()).toEqual(expectedSlice2[role]);
      for (const table of slice2Tables) expect(ownOrgRows(await device.rows(table), org), table).toBe(true);
      for (const table of [...syncedTables, ...slice2Tables]) {
        if (table === 'organization' || table === 'org_basics') continue;
        expect(ownOrgRows(await device.rows(table), org), `${table} org`).toBe(true);
      }

      const raw = device.rawBytes();
      const otherOrgStrings = Object.values(other).filter((v): v is string => typeof v === 'string').concat([String(other.ratePaise), String(other.depositPaise), String(other.effectAmountPaise), slice2Orgs.a === org ? slice2Orgs.b : slice2Orgs.a]);
      expect(findStrings(raw, otherOrgStrings)).toEqual([]);
      expect(findStrings(raw, [own.linkTokenHash, own.codeHash, own.codeSalt, own.previewHash, own.storageKeyTag, own.linkRef, 'token_hash', 'storage_key', 'code_hash', 'preview_hash', 'scope_marker', 'resource-'])).toEqual([]);
    });
  }
});

describe('owner and operations', () => {
  it.each(['owner', 'operations'] as const)('CUR-025, GP-051, SA-051: %s receives customer, contact and money columns in full', async (role) => {
    const org = slice2Orgs.a;
    const own = markersFor(org);
    const device = await deviceFor(role, org);
    await settled(device, role);
    const raw = device.rawBytes();
    expect(findStrings(raw, [own.legalName, own.gstin, own.contactEmail, own.contactPhone, own.recipientName, own.addressLine, own.employeeId, String(own.ratePaise), String(own.depositPaise), own.noteBody])).toHaveLength(10);
    expect((await device.rows('rental_line')).map((r) => Number(r['rate_paise'])).sort()).toEqual([own.ratePaise, own.ratePaise, own.ratePaise]);
  });

  it('EVD-012: evidence items carry metadata only, never the storage key or a checksum', async () => {
    const own = markersFor(slice2Orgs.a);
    const device = await deviceFor('operations', slice2Orgs.a);
    await settled(device, 'operations');
    const keys = await device.storedKeys('evidence_item');
    expect(keys).not.toContain('storage_key');
    expect(keys.filter((k) => k.startsWith('sha256') || k.endsWith('_hash'))).toEqual([]);
    expect(findStrings(device.rawBytes(), [own.storageKeyTag, '/evidence/'])).toEqual([]);
  });

  it('CUR-016, RF-043: verification codes and the preview check value never reach a device', async () => {
    const own = markersFor(slice2Orgs.a);
    const device = await deviceFor('owner', slice2Orgs.a);
    await settled(device, 'owner');
    expect(await device.storedKeys('rental')).not.toContain('preview_hash');
    expect(findStrings(device.rawBytes(), [own.codeHash, own.codeSalt, own.previewHash])).toEqual([]);
  });
});

describe('warehouse', () => {
  it('GP-051, CUR-029: the warehouse rental rows hold no money column at all, not even as null', async () => {
    const own = markersFor(slice2Orgs.a);
    const device = await deviceFor('warehouse', slice2Orgs.a);
    await settled(device, 'warehouse');
    const lineKeys = await device.storedKeys('rental_line');
    for (const key of moneyColumns) expect(lineKeys, `rental_line.${key}`).not.toContain(key);
    expect(lineKeys).toEqual(['asset_id', 'created_at', 'dispatched_at', 'end_on', 'id', 'org_id', 'recipient_id', 'rental_id', 'returned_at', 'start_on', 'status', 'updated_at']);
    expect(await device.storedKeys('rental')).toEqual(['created_at', 'end_on', 'id', 'org_id', 'row_version', 'start_on', 'status', 'terms_version', 'updated_at']);
    for (const row of await device.rows('rental_line')) for (const key of moneyColumns) expect(row[key] ?? null, key).toBeNull();
    expect(findStrings(device.rawBytes(), [String(own.ratePaise), String(own.depositPaise), String(own.effectAmountPaise)])).toEqual([]);
  });

  it('CUR-029: the warehouse receives only the name and delivery address of the recipient on its own assigned action', async () => {
    const own = markersFor(slice2Orgs.a);
    const device = await deviceFor('warehouse', slice2Orgs.a);
    await settled(device, 'warehouse');
    expect(await device.storedKeys('recipient')).toEqual(['delivery_address_id', 'display_name', 'id', 'org_id', 'status']);
    expect(await device.rows('contact_version')).toEqual([]);
    expect((await device.rows('recipient')).map((r) => r['display_name'])).toEqual([own.recipientName]);
    expect(await device.storedKeys('customer_address')).toEqual(['city', 'id', 'label', 'lines', 'org_id', 'pin', 'state']);
    const raw = device.rawBytes();
    expect(findStrings(raw, [own.recipientName, own.addressLine])).toHaveLength(2);
    expect(findStrings(raw, [own.supersededRecipientName, own.otherRecipientName, own.otherAddressLine, own.legalName, own.gstin, own.billingLine, own.contactEmail, own.contactPhone, own.employeeId])).toEqual([]);
  });

  it('SA-050, SA-051: the warehouse receives only actions assigned to it and no effect amounts', async () => {
    const seed = seeds.get(slice2Orgs.a);
    const own = markersFor(slice2Orgs.a);
    const wh1 = await deviceFor('warehouse', slice2Orgs.a);
    await settled(wh1, 'warehouse');
    expect((await wh1.rows('smart_action')).map((r) => r['id'])).toEqual([seed?.actions.deliverWh1]);
    expect(await wh1.storedKeys('action_event')).not.toContain('effect_ref');
    expect(findStrings(wh1.rawBytes(), [String(own.effectAmountPaise)])).toEqual([]);

    const wh2 = await deviceFor('warehouse', slice2Orgs.a, 'warehouse2');
    await wh2.waitFor(async () => (await wh2.rows('smart_action')).length === 1);
    expect((await wh2.rows('smart_action')).map((r) => r['id'])).toEqual([seed?.actions.deliverWh2]);
    expect((await wh2.rows('recipient')).map((r) => r['display_name'])).toEqual([own.otherRecipientName]);
    expect(await wh2.rows('contact_version')).toEqual([]);
    expect(findStrings(wh2.rawBytes(), [own.recipientName, own.addressLine])).toEqual([]);
  });
});

describe('technician', () => {
  it('SA-051: the technician receives only INSPECT actions assigned to it, and their asset, never REPAIR or another technician work', async () => {
    const seed = seeds.get(slice2Orgs.a);
    const own = markersFor(slice2Orgs.a);
    const t1 = await deviceFor('technician', slice2Orgs.a);
    await settled(t1, 'technician');
    expect((await t1.rows('smart_action')).map((r) => [r['id'], r['type']])).toEqual([[seed?.actions.inspectTech1, 'INSPECT']]);
    await t1.waitFor(async () => (await t1.counts()).asset_unit === 1);
    const counts = await t1.counts();
    expect(counts.asset_unit).toBe(1);
    expect(counts.model).toBe(1);
    expect(counts.asset_financial).toBe(0);
    expect(await t1.storedKeys('action_event')).not.toContain('effect_ref');
    expect(findStrings(t1.rawBytes(), [String(own.effectAmountPaise), 'S2-SERIAL-a2', 'S2-SERIAL-a3'])).toEqual([]);

    const t2 = await deviceFor('technician', slice2Orgs.a, 'technician2');
    await t2.waitFor(async () => (await t2.rows('smart_action')).length === 1);
    expect((await t2.rows('smart_action')).map((r) => r['id'])).toEqual([seed?.actions.inspectTech2]);
    expect(findStrings(t2.rawBytes(), ['S2-SERIAL-a1'])).toEqual([]);
  });
});

const sorted = (columns: string[]): string[] => [...columns].sort();
const smartActionKeys = sorted(['id', 'org_id', 'type', 'state', 'origin', 'rental_id', 'asset_id', 'assignee_id', 'due_at', 'blocked_reason', 'resume_state', 'cancel_reason', 'approval_reason', 'approved_by', 'policy_version', 'proposed_by', 'row_version', 'created_at', 'updated_at']);
const actionEventKeys = sorted(['id', 'org_id', 'seq', 'action_id', 'kind', 'actor_type', 'actor_id', 'from_state', 'to_state', 'occurred_at', 'client_occurred_at']);
const evidenceKeys = sorted(['id', 'org_id', 'kind', 'step', 'status', 'checklist_item', 'rental_id', 'rental_line_id', 'action_id', 'asset_id', 'content_type', 'size_bytes_stored', 'captured_at', 'captured_by', 'supersedes_id', 'supersede_reason', 'created_at', 'updated_at']);
const actionNoteKeys = sorted(['id', 'org_id', 'event_id', 'author_id', 'body', 'created_at']);
const reservationKeys = sorted(['id', 'org_id', 'rental_id', 'rental_line_id', 'asset_id', 'start_on', 'end_on', 'status', 'created_by', 'created_at', 'updated_at']);

describe('exact stored key lists', () => {
  it.each(['warehouse', 'technician'] as const)('STD-TEST-13: the %s device stores exactly the declared columns of the action, evidence and reservation tables', async (role) => {
    const device = await deviceFor(role, slice2Orgs.a);
    await settled(device, role);
    expect(await device.storedKeys('reservation')).toEqual(role === 'warehouse' ? reservationKeys : []);
    expect(await device.storedKeys('smart_action')).toEqual(smartActionKeys);
    expect(await device.storedKeys('action_event')).toEqual(actionEventKeys);
    expect(await device.storedKeys('evidence_item')).toEqual(evidenceKeys);
    expect(await device.storedKeys('action_note')).toEqual(actionNoteKeys);
  });
});

describe('assignment scope', () => {
  it('SA-051, EVD-012: the technician gets no evidence, event or note of its REPAIR action or of a DELIVER action assigned to it', async () => {
    const seed = seeds.get(slice2Orgs.a);
    const device = await deviceFor('technician', slice2Orgs.a);
    await settled(device, 'technician');
    const hidden = [seed?.actions.repairTech1 ?? '', seed?.actions.deliverTech1 ?? ''];
    expect(hidden.every((id) => id !== '')).toBe(true);
    for (const table of ['smart_action', 'action_event', 'evidence_item'] as const) {
      expect((await device.rows(table)).filter((r) => hidden.includes(r['id'] as string) || hidden.includes(r['action_id'] as string)), table).toEqual([]);
    }
    expect((await device.rows('evidence_item')).map((r) => r['action_id'])).toEqual([seed?.actions.inspectTech1]);
    expect(findStrings(device.rawBytes(), hidden)).toEqual([]);
  });

  it('SA-050: reassigning an action away from the warehouse user removes it and its dependent rows from the device', async () => {
    const seed = seeds.get(slice2Orgs.a);
    const actionId = seed?.actions.deliverWh2 ?? '';
    const warehouse2 = slice2User(slice2Orgs.a, 'warehouse2');
    const warehouse1 = slice2User(slice2Orgs.a, 'warehouse');
    const device = await deviceFor('warehouse', slice2Orgs.a, 'warehouse2');
    await device.waitFor(async () => (await device.rows('smart_action')).length === 1 && (await device.rows('evidence_item')).length === 1);
    try {
      await admin.query(`UPDATE actions.smart_action SET assignee_id = $3 WHERE org_id = $1 AND id = $2`, [slice2Orgs.a, actionId, warehouse1]);
      await device.waitFor(async () => {
        const counts = await device.slice2Counts();
        return counts.smart_action === 0 && counts.smart_action_line === 0 && counts.action_event === 0 && counts.action_note === 0 && counts.evidence_item === 0 && counts.recipient === 0;
      });
    } finally {
      await admin.query(`UPDATE actions.smart_action SET assignee_id = $3 WHERE org_id = $1 AND id = $2`, [slice2Orgs.a, actionId, warehouse2]);
    }
  });
});

describe('every stream', () => {
  it('STD-TEST-13: no slice-2 stream selects a secret, hash, code or storage-key column', () => {
    const selected: string[] = [];
    for (const definition of Object.values(config.streams)) {
      for (const sql of [...(definition.query ? [definition.query] : []), ...(definition.queries ?? [])]) {
        const list = /^\s*SELECT\s+([\s\S]+?)\s+FROM\s/i.exec(sql)?.[1] ?? '';
        selected.push(...list.split(',').map((c) => (/\s+AS\s+(\w+)$/i.exec(c.trim())?.[1] ?? c.trim())));
      }
    }
    expect(selected.length).toBeGreaterThan(100);
    expect(selected.filter((c) => forbiddenColumn.test(c))).toEqual([]);
  });

  const partialClaims: [string, { orgId?: string; role?: string }][] = [
    ['no org and no role', {}],
    ['an org but no role', { orgId: slice2Orgs.a }],
    ['a role but no org', { role: 'owner' }],
    ['an unknown role viewer', { orgId: slice2Orgs.a, role: 'viewer' }],
  ];

  it.each(partialClaims)('CMD-027: a token with %s syncs none of the slice-2 tables', async (_label, claims) => {
    const device = await openDevice({
      powersyncUrl: inject('powersyncUrl'),
      token: () => mintToken(inject('privateJwk'), { userId: slice2User(slice2Orgs.a, 'owner'), ...claims }),
    });
    devices.push(device);
    await device.db.waitForFirstSync();
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const counts = await device.slice2Counts();
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(0);
    for (const table of slice2Tables) expect((await device.rows(table)).length, table).toBe(0);
  });
});
