import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  commandRegistry,
  commandTypes,
  contactChangeProposeSchema,
  contactResendVerificationSchema,
  contactVerifySchema,
  customerCreateSchema,
  customerUpdateSchema,
  errorRegistry,
  recipientCreateSchema,
  recipientDeactivateSchema,
  recipientUpdateSchema,
} from '@gearlivo/contracts';
import { can } from '@gearlivo/domain';
import { assertRecipientLinkable, readContactHistory, requireVerifiedContact, resolveContact } from '../src/modules/customers/index.ts';
import type { ReadContext } from '../src/modules/customers/index.ts';
import { keptPayloadKeys, redactCustomerPayload } from '../src/modules/customers/pii.ts';
import { withOrgTx } from '../src/pipeline/db.ts';
import { createCustomersHarness, envelopeFor, fixedNow, orgA, orgB, roleTokens, userOps } from './support/customers-harness.ts';
import type { CustomersHarness, Outcome } from './support/customers-harness.ts';

const customerCommands = [
  'customer.create',
  'customer.update',
  'recipient.create',
  'recipient.update',
  'recipient.deactivate',
  'contact.change.propose',
  'contact.verify',
  'contact.resendVerification',
] as const;

let h: CustomersHarness;
let n = 0;

beforeAll(async () => {
  h = await createCustomersHarness();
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

function detailOf(outcome: Outcome): string {
  return outcome.status === 'rejected' ? outcome.detail : '';
}

function str(value: unknown): string {
  if (typeof value !== 'string') throw new Error(`expected string, got ${typeof value}`);
  return value;
}

function uniq(): number {
  n += 1;
  return n;
}

interface MadeCustomer {
  customerId: string;
  versionId: string;
  email: string;
}

async function makeCustomer(overrides: Record<string, unknown> = {}, token = 'ops-a'): Promise<MadeCustomer> {
  const i = uniq();
  const email = `billing${String(i)}@acme${String(i)}.test`;
  const result = synced(
    await h.send('customer.create', { legal_name: `Acme Industries ${String(i)} Pvt Ltd`, billing_contact: { name: `Meera ${String(i)}`, email }, ...overrides }, { token }),
  );
  return { customerId: str(result['customer_id']), versionId: str(result['contact_version_id']), email };
}

async function sentCode(versionId: string): Promise<string> {
  const { rows } = await h.db.admin.query<{ code: string | null }>(
    `SELECT payload->>'code' AS code FROM platform.outbox WHERE topic = 'contact.verification.email' AND idempotency_key LIKE $1 ORDER BY created_at DESC, id DESC LIMIT 1`,
    [`%:${versionId}`],
  );
  const code = rows[0]?.code;
  if (!code) throw new Error('no code in the outbox');
  return code;
}

async function verify(kind: 'customer' | 'recipient', ownerId: string, versionId: string, token = 'ops-a'): Promise<Outcome> {
  return h.send('contact.verify', { owner_kind: kind, owner_id: ownerId, code: await sentCode(versionId) }, { token });
}

async function verifiedCustomer(overrides: Record<string, unknown> = {}): Promise<MadeCustomer> {
  const made = await makeCustomer(overrides);
  synced(await verify('customer', made.customerId, made.versionId));
  return made;
}

interface MadeRecipient {
  recipientId: string;
  versionId: string;
  email: string;
}

async function makeRecipient(customerId: string, overrides: Record<string, unknown> = {}): Promise<MadeRecipient> {
  const i = uniq();
  const email = `rohan${String(i)}@acme.test`;
  const result = synced(await h.send('recipient.create', { customer_id: customerId, name: `Rohan ${String(i)}`, email, ...overrides }));
  return { recipientId: str(result['recipient_id']), versionId: str(result['contact_version_id']), email };
}

async function row(sql: string, values: unknown[]): Promise<Record<string, unknown>> {
  const { rows } = await h.db.admin.query<Record<string, unknown>>(sql, values);
  return rows[0] ?? {};
}

async function rows(sql: string, values: unknown[]): Promise<Record<string, unknown>[]> {
  const { rows: found } = await h.db.admin.query<Record<string, unknown>>(sql, values);
  return found;
}

async function rowVersion(table: 'customer' | 'recipient', id: string): Promise<number> {
  return Number((await row(`SELECT row_version FROM customers.${table} WHERE id = $1`, [id]))['row_version']);
}

async function statuses(ownerId: string): Promise<string[]> {
  const history = await readCtx((ctx) => readContactHistory(ctx, 'customer', ownerId));
  return history.map((item) => item.status);
}

async function readCtx<T>(fn: (context: ReadContext) => Promise<T>, org = orgA): Promise<T> {
  return withOrgTx(h.db.app, { orgId: org, userId: userOps }, (tx) => fn({ tx, actor: { userId: userOps, orgId: org, role: 'operations' }, clock: { now: () => h.clockRef.now } }));
}

describe('command registry and permissions', () => {
  it('CUR-006: no command deletes a customer or recipient, and app_user cannot DELETE their rows', async () => {
    expect(commandTypes.filter((type) => /^(customer|recipient|contact)\./.test(type) && /delete|remove|erase/i.test(type))).toEqual([]);
    const made = await makeCustomer();
    await expect(h.db.app.query('DELETE FROM customers.customer WHERE id = $1', [made.customerId])).rejects.toThrow(/permission denied/);
    await expect(h.db.app.query('DELETE FROM customers.recipient')).rejects.toThrow(/permission denied/);
  });

  it('CUR-033: every customers command is online-only and needs a customer or contact permission that only owner and operations hold', () => {
    for (const type of customerCommands) expect(commandRegistry[type]).toBe('online-only');
    for (const key of ['customer.manage', 'recipient.manage', 'contact.change'] as const) {
      expect(can('owner', key)).toBe(true);
      expect(can('operations', key)).toBe(true);
      expect(can('warehouse', key)).toBe(false);
      expect(can('technician', key)).toBe(false);
    }
  });

  it('CUR-033: warehouse and technician get FORBIDDEN for every command and each denial is audited (CMD-021, STD-TEST-26)', async () => {
    const before = Number((await row(`SELECT count(*)::int AS n FROM platform.audit_log WHERE action = 'command.denied' AND command_type = ANY($1)`, [customerCommands]))['n']);
    for (const token of [roleTokens.warehouse, roleTokens.technician]) {
      for (const type of customerCommands) expect(codeOf(await h.send(type, {}, { token }))).toBe('FORBIDDEN');
    }
    const after = Number((await row(`SELECT count(*)::int AS n FROM platform.audit_log WHERE action = 'command.denied' AND command_type = ANY($1)`, [customerCommands]))['n']);
    expect(after - before).toBe(16);
  });

  it('CUR-033: owner and operations are not forbidden on any command (STD-TEST-26)', async () => {
    const made = await verifiedCustomer();
    for (const token of [roleTokens.owner, roleTokens.operations]) {
      const created = synced(await h.send('customer.create', { legal_name: `Role Co ${String(uniq())}`, billing_contact: { name: 'Role', email: `role${String(uniq())}@x.test` } }, { token }));
      expect(created['customer_id']).toBeTruthy();
      const recipient = await makeRecipient(made.customerId);
      synced(await h.send('recipient.update', { recipient_id: recipient.recipientId, expected_version: 1, employee_id: `E${String(uniq())}` }, { token }));
      synced(await h.send('recipient.deactivate', { recipient_id: recipient.recipientId, expected_version: 2 }, { token }));
      synced(await h.send('contact.change.propose', { owner_kind: 'customer', owner_id: made.customerId, email: `new${String(uniq())}@x.test` }, { token }));
      synced(await h.send('contact.resendVerification', { owner_kind: 'customer', owner_id: made.customerId }, { token }));
      expect(codeOf(await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code: '000000' }, { token }))).not.toBe('FORBIDDEN');
      synced(await h.send('customer.update', { customer_id: made.customerId, expected_version: await rowVersion('customer', made.customerId), legal_name: `Renamed ${String(uniq())}` }, { token }));
    }
  });

  it('CUR-031: no session is 401, a limited caller is 429 with Retry-After, and an org mismatch is ORG_MISMATCH', async () => {
    const env = envelopeFor('customer.create', { legal_name: 'X', billing_contact: { name: 'a', email: 'a@x.test' } }, 'ops-a');
    expect((await h.post([env], 'nobody')).status).toBe(401);
    h.limiter.allow = false;
    const limited = await h.post([env], 'ops-a');
    h.limiter.allow = true;
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('7');
    expect(await row('SELECT count(*)::int AS n FROM platform.command_log WHERE command_id = $1', [env['command_id']])).toMatchObject({ n: 0 });
    const wrongOrg = { ...envelopeFor('customer.create', {}, 'ops-a'), org_id: orgB };
    const res = await h.post([wrongOrg], 'ops-a');
    const body = (await res.json()) as { results: { problem: { code: string } }[] };
    expect(body.results[0]?.problem.code).toBe('ORG_MISMATCH');
  });
});

describe('idempotency', () => {
  it('CUR-001: the same command_id and payload replays the stored result once; another payload or actor is IDEMPOTENCY_KEY_REUSED', async () => {
    const commandId = randomUUID();
    const payload = { legal_name: `Replay Co ${String(uniq())}`, billing_contact: { name: 'Rep', email: `rep${String(uniq())}@x.test` } };
    const first = synced(await h.send('customer.create', payload, { commandId }));
    const second = synced(await h.send('customer.create', payload, { commandId }));
    expect(second).toEqual(first);
    expect(await row('SELECT count(*)::int AS n FROM customers.customer WHERE legal_name = $1', [payload.legal_name])).toMatchObject({ n: 1 });
    expect(await row(`SELECT count(*)::int AS n FROM platform.outbox WHERE command_id = $1`, [commandId])).toMatchObject({ n: 1 });
    expect(codeOf(await h.send('customer.create', { ...payload, legal_name: 'Other' }, { commandId }))).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(codeOf(await h.send('customer.create', payload, { commandId, token: 'owner-a' }))).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('CUR-017: a rejected wrong code replays as the same rejection and counts once', async () => {
    const made = await makeCustomer();
    const commandId = randomUUID();
    const payload = { owner_kind: 'customer', owner_id: made.customerId, code: '000000' };
    const first = await h.send('contact.verify', payload, { commandId });
    const again = await h.send('contact.verify', payload, { commandId });
    expect(codeOf(first)).toBe('OTP_INVALID');
    expect(codeOf(again)).toBe('OTP_INVALID');
    expect(await row('SELECT attempts FROM customers.verification_code WHERE contact_version_id = $1', [made.versionId])).toMatchObject({ attempts: 1 });
  });

  it('CUR-001: two parallel sends of one command_id create one customer', async () => {
    const commandId = randomUUID();
    const payload = { legal_name: `Parallel Co ${String(uniq())}`, billing_contact: { name: 'Par', email: `par${String(uniq())}@x.test` } };
    const results = await Promise.all([h.send('customer.create', payload, { commandId }), h.send('customer.create', payload, { commandId })]);
    expect(results.map(codeOf)).toEqual(['synced', 'synced']);
    expect(await row('SELECT count(*)::int AS n FROM customers.customer WHERE legal_name = $1', [payload.legal_name])).toMatchObject({ n: 1 });
  });
});

describe('4.1 customers', () => {
  it('CUR-001: a customer needs a legal name and a billing contact with email; it starts with a pending version and one code email', async () => {
    const made = await makeCustomer({ gstin: undefined });
    expect(await row('SELECT row_version, created_by FROM customers.customer WHERE id = $1', [made.customerId])).toMatchObject({ row_version: 1, created_by: userOps });
    expect(await statuses(made.customerId)).toEqual(['pending_verification']);
    const mail = await rows(`SELECT payload FROM platform.outbox WHERE topic = 'contact.verification.email' AND idempotency_key LIKE $1`, [`%:${made.versionId}`]);
    expect(mail).toHaveLength(1);
    expect(mail[0]?.['payload']).toMatchObject({ to: made.email, purpose: 'first' });
    expect(codeOf(await h.send('customer.create', { billing_contact: { name: 'a', email: 'a@x.test' } }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('customer.create', { legal_name: 'No Email Co' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('customer.create', { legal_name: 'Bad Email Co', billing_contact: { name: 'a', email: 'not-an-email' } }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('customer.create', { legal_name: 'Bad Phone Co', billing_contact: { name: 'a', email: 'a@x.test', phone: 'call-me' } }))).toBe('VALIDATION_FAILED');
  });

  it('CUR-002: a GSTIN is stored uppercased after a 15-character check; 14 characters or a symbol are VALIDATION_FAILED', async () => {
    const made = await makeCustomer({ gstin: '36abcde1234f1z5' });
    expect(await row('SELECT gstin FROM customers.customer WHERE id = $1', [made.customerId])).toMatchObject({ gstin: '36ABCDE1234F1Z5' });
    const short = await h.send('customer.create', { legal_name: 'G Co', gstin: '36ABCDE1234F1Z', billing_contact: { name: 'a', email: 'g1@x.test' } });
    expect(codeOf(short)).toBe('VALIDATION_FAILED');
    expect(detailOf(short)).toContain('cur.field.gstinInvalid');
    expect(codeOf(await h.send('customer.create', { legal_name: 'G Co', gstin: '36ABCDE1234F1Z!', billing_contact: { name: 'a', email: 'g2@x.test' } }))).toBe('VALIDATION_FAILED');
  });

  it('CUR-003: a same normalized name or the same GSTIN succeeds with POSSIBLE_DUPLICATE naming the match by id only and the audit event records it', async () => {
    const i = uniq();
    const first = await makeCustomer({ legal_name: `Zenith Infra ${String(i)} Pvt Ltd`, gstin: '29AAAAA0000A1Z5' });
    const byName = synced(await h.send('customer.create', { legal_name: `ZENITH infra ${String(i)} pvt. ltd.`, billing_contact: { name: 'a', email: `d${String(uniq())}@x.test` } }));
    expect(byName['warnings']).toEqual([{ code: 'POSSIBLE_DUPLICATE', matches: [{ customer_id: first.customerId }] }]);
    expect(JSON.stringify(byName['warnings'])).not.toContain('Zenith');
    const byGstin = synced(await h.send('customer.create', { legal_name: `Totally Different ${String(i)}`, gstin: '29aaaaa0000a1z5', billing_contact: { name: 'a', email: `d${String(uniq())}@x.test` } }));
    expect(JSON.stringify(byGstin['warnings'])).toContain(first.customerId);
    const audit = await row(`SELECT detail FROM platform.audit_log WHERE action = 'customer.created' AND detail->>'customer_id' = $1`, [str(byName['customer_id'])]);
    expect(audit['detail']).toMatchObject({ warnings_shown: ['POSSIBLE_DUPLICATE'], duplicate_customer_ids: [first.customerId] });
    const other = await makeCustomer();
    const renamed = synced(await h.send('customer.update', { customer_id: other.customerId, expected_version: 1, legal_name: `zenith  infra ${String(i)} PVT LTD` }));
    expect(JSON.stringify(renamed['warnings'])).toContain('POSSIBLE_DUPLICATE');
    expect(codeOf(await h.send('customer.create', { legal_name: `Zenith Infra ${String(i)} Pvt Ltd`, billing_contact: { name: 'a', email: 'o@x.test' }, preferences: {} }, { token: 'ops-b' }))).toBe('synced');
  });

  it('CUR-004: a delivery address that a recipient uses is only retired: it stays on the recipient and cannot be chosen again', async () => {
    const made = await makeCustomer({
      delivery_addresses: [
        { label: 'HQ', lines: '1 Main Rd', city: 'Hyderabad', state: 'Telangana', pin: '500001' },
        { label: 'Lab', lines: '2 Side Rd', city: 'Pune', state: '27', pin: '411001' },
        { label: 'Store', lines: '3 Back Rd', city: 'Chennai', state: 'Tamil Nadu', pin: '600001' },
      ],
    });
    const addresses = await rows('SELECT id, state FROM customers.customer_address WHERE customer_id = $1 ORDER BY created_at, label', [made.customerId]);
    expect(addresses).toHaveLength(3);
    expect(addresses.map((a) => a['state']).sort()).toEqual(['27', '33', '36']);
    const used = str(addresses[0]?.['id']);
    const recipient = await makeRecipient(made.customerId, { delivery_address_id: used });
    synced(await h.send('customer.update', { customer_id: made.customerId, expected_version: 1, retire_address_ids: [used] }));
    expect(await row('SELECT retired_at, customer_id FROM customers.customer_address WHERE id = $1', [used])).toMatchObject({ customer_id: made.customerId });
    expect((await row('SELECT retired_at FROM customers.customer_address WHERE id = $1', [used]))['retired_at']).toBeInstanceOf(Date);
    expect(await row('SELECT delivery_address_id FROM customers.recipient WHERE id = $1', [recipient.recipientId])).toMatchObject({ delivery_address_id: used });
    const again = await h.send('recipient.create', { customer_id: made.customerId, name: 'Late', email: `late${String(uniq())}@x.test`, delivery_address_id: used });
    expect(codeOf(again)).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('customer.update', { customer_id: made.customerId, expected_version: 2, retire_address_ids: [randomUUID()] }))).toBe('NOT_FOUND');
  });

  it('CUR-005: a stale expected_version is STALE_STATE, an email in the payload is VALIDATION_FAILED, and each accepted change is audited', async () => {
    const made = await makeCustomer();
    synced(await h.send('customer.update', { customer_id: made.customerId, expected_version: 1, legal_name: 'Renamed Once Co' }));
    expect(codeOf(await h.send('customer.update', { customer_id: made.customerId, expected_version: 1, legal_name: 'Renamed Twice Co' }))).toBe('STALE_STATE');
    const emailTry = await h.send('customer.update', { customer_id: made.customerId, expected_version: 2, billing_contact: { email: 'other@x.test' } });
    expect(codeOf(emailTry)).toBe('VALIDATION_FAILED');
    expect(await rowVersion('customer', made.customerId)).toBe(2);
    expect(codeOf(await h.send('customer.update', { customer_id: made.customerId, expected_version: 2 }))).toBe('VALIDATION_FAILED');
    const audit = await rows(`SELECT detail FROM platform.audit_log WHERE action = 'customer.updated' AND detail->>'customer_id' = $1`, [made.customerId]);
    expect(audit).toHaveLength(1);
    expect(audit[0]?.['detail']).toMatchObject({ fields: ['legal_name'] });
  });

  it('CUR-048: a billing address needs a state from the GST table; a table code or name is stored as the code; a GSTIN of another state warns and still saves', async () => {
    const missing = await h.send('customer.create', { legal_name: 'S Co', billing_address: { lines: '1 Rd', city: 'Pune', pin: '411001' }, billing_contact: { name: 'a', email: 's1@x.test' } });
    expect(codeOf(missing)).toBe('VALIDATION_FAILED');
    expect(detailOf(missing)).toContain('cur.field.stateRequired');
    const free = await h.send('customer.create', { legal_name: 'S Co', billing_address: { lines: '1 Rd', city: 'Pune', state: 'Hyderabadistan', pin: '411001' }, billing_contact: { name: 'a', email: 's2@x.test' } });
    expect(detailOf(free)).toContain('cur.field.stateRequired');
    const badPin = await h.send('customer.create', { legal_name: 'S Co', billing_address: { lines: '1 Rd', city: 'Pune', state: '27', pin: '41100' }, billing_contact: { name: 'a', email: 's3@x.test' } });
    expect(detailOf(badPin)).toContain('cur.field.pin');
    const ok = synced(await h.send('customer.create', { legal_name: `S Co ${String(uniq())}`, billing_address: { lines: '1 Rd', city: 'Hyderabad', state: 'Telangana', pin: '500001' }, billing_contact: { name: 'a', email: `s4${String(uniq())}@x.test` } }));
    expect(await row('SELECT billing_state FROM customers.customer WHERE id = $1', [str(ok['customer_id'])])).toMatchObject({ billing_state: '36' });
    const mismatch = synced(
      await h.send('customer.create', {
        legal_name: `S Co ${String(uniq())}`,
        gstin: '29AAAAA0000A1Z5',
        billing_address: { lines: '1 Rd', city: 'Hyderabad', state: '36', pin: '500001' },
        billing_contact: { name: 'a', email: `s5${String(uniq())}@x.test` },
      }),
    );
    expect(mismatch['warnings']).toContainEqual({ code: 'cur.field.stateMismatch' });
  });

  it('CUR-048: the customers module computes no tax and calls no network', async () => {
    const { readdirSync, readFileSync } = await import('node:fs');
    const dir = new URL('../src/modules/customers/', import.meta.url);
    const files = [...readdirSync(dir), ...readdirSync(new URL('commands/', dir)).map((f) => `commands/${f}`)].filter((f) => f.endsWith('.ts'));
    for (const file of files) {
      const source = readFileSync(new URL(file, dir), 'utf8');
      expect(source, file).not.toMatch(/\bfetch\(|node:https?|\b(tax|gst)Amount\b|\bigst\b|\bcgst\b|\bsgst\b/i);
    }
  });
});

describe('4.2 recipients', () => {
  it('CUR-007: a recipient belongs to one customer; another customer\'s address or a taken employee ID is VALIDATION_FAILED', async () => {
    const a = await makeCustomer({ delivery_addresses: [{ label: 'HQ', lines: '1 Rd', city: 'Pune', state: '27', pin: '411001' }] });
    const b = await makeCustomer({ delivery_addresses: [{ label: 'HQ', lines: '9 Rd', city: 'Pune', state: '27', pin: '411001' }] });
    const addressA = str((await row('SELECT id FROM customers.customer_address WHERE customer_id = $1', [a.customerId]))['id']);
    const addressB = str((await row('SELECT id FROM customers.customer_address WHERE customer_id = $1', [b.customerId]))['id']);
    const made = await makeRecipient(a.customerId, { delivery_address_id: addressA, employee_id: 'E-1', phone: '+91 98765 43210' });
    expect(await row('SELECT customer_id, status, employee_id FROM customers.recipient WHERE id = $1', [made.recipientId])).toMatchObject({ customer_id: a.customerId, status: 'active', employee_id: 'E-1' });
    expect(codeOf(await h.send('recipient.create', { customer_id: a.customerId, name: 'X', email: 'x1@x.test', delivery_address_id: addressB }))).toBe('VALIDATION_FAILED');
    const dup = await h.send('recipient.create', { customer_id: a.customerId, name: 'X', email: 'x2@x.test', employee_id: 'E-1' });
    expect(codeOf(dup)).toBe('VALIDATION_FAILED');
    expect(detailOf(dup)).toContain('cur.field.employeeIdTaken');
    expect(codeOf(await h.send('recipient.create', { customer_id: b.customerId, name: 'X', email: 'x3@x.test', employee_id: 'E-1' }))).toBe('synced');
    expect(codeOf(await h.send('recipient.create', { customer_id: randomUUID(), name: 'X', email: 'x4@x.test' }))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('recipient.create', { customer_id: a.customerId, name: 'X', email: 'x5@x.test', phone: 'abc' }))).toBe('VALIDATION_FAILED');
  });

  it('CUR-008: name, phone, employee ID, address and preferences are saved and audited; an email is VALIDATION_FAILED; a stale version is STALE_STATE', async () => {
    const c = await verifiedCustomer({ delivery_addresses: [{ label: 'HQ', lines: '1 Rd', city: 'Pune', state: '27', pin: '411001' }] });
    const address = str((await row('SELECT id FROM customers.customer_address WHERE customer_id = $1', [c.customerId]))['id']);
    const r = await makeRecipient(c.customerId);
    synced(await verify('recipient', r.recipientId, r.versionId));
    const updated = synced(
      await h.send('recipient.update', {
        recipient_id: r.recipientId,
        expected_version: 1,
        name: 'Rohan K',
        phone: '9876543210',
        employee_id: 'E-77',
        delivery_address_id: address,
        preferences: { email_enabled: false, opted_out_notice_types: ['return_due_soon'] },
      }),
    );
    expect(updated['row_version']).toBe(2);
    expect(await row('SELECT employee_id, delivery_address_id, email_enabled, opted_out_notice_types FROM customers.recipient WHERE id = $1', [r.recipientId])).toMatchObject({
      employee_id: 'E-77',
      delivery_address_id: address,
      email_enabled: false,
      opted_out_notice_types: ['return_due_soon'],
    });
    expect(await row('SELECT name, phone FROM customers.contact_version WHERE id = $1', [str(updated['contact_version_id'])])).toMatchObject({ name: 'Rohan K', phone: '9876543210' });
    expect(await rows(`SELECT 1 FROM platform.audit_log WHERE action = 'recipient.updated' AND detail->>'recipient_id' = $1`, [r.recipientId])).toHaveLength(1);
    expect(codeOf(await h.send('recipient.update', { recipient_id: r.recipientId, expected_version: 2, email: 'new@x.test' }))).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('recipient.update', { recipient_id: r.recipientId, expected_version: 1, name: 'Stale' }))).toBe('STALE_STATE');
  });

  it('CUR-009: a recipient who holds devices cannot be deactivated; RECIPIENT_HOLDS_DEVICES lists them and nothing changes', async () => {
    const c = await verifiedCustomer();
    const r = await makeRecipient(c.customerId);
    const model = str((await row(`INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', $2, $3) RETURNING id`, [orgA, `Hold ${String(uniq())}`, `dell|hold${String(uniq())}`]))['id']);
    const units: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      const k = uniq();
      units.push(
        str(
          (
            await row(
              `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
               VALUES ($1, $2, $3, $4, $5, $6, 'available', 'A', 'catalog') RETURNING id`,
              [orgA, model, `GL-${String(800000 + k)}`, String(6000000000 + k), `HSER-${String(k)}`, `HSER${String(k)}`],
            )
          )['id'],
        ),
      );
    }
    for (const asset of [units[0], units[1]]) {
      await h.db.admin.query(
        `INSERT INTO catalog.movement (org_id, asset_id, to_custody_type, to_custody_ref, method, actor_id, command_id) VALUES ($1, $2, 'recipient', $3, 'handover', $4, gen_random_uuid())`,
        [orgA, asset, r.recipientId, userOps],
      );
    }
    const rental = str((await row(`INSERT INTO rental.rental (org_id, customer_id, rate_basis, start_on, end_on, created_by) VALUES ($1, $2, 'daily', '2030-01-01', '2030-01-05', $3) RETURNING id`, [orgA, c.customerId, userOps]))['id']);
    await h.db.admin.query(`INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on) VALUES ($1, $2, $3, $4, '2030-01-01', '2030-01-05')`, [orgA, rental, units[2], r.recipientId]);

    const blocked = await h.send('recipient.deactivate', { recipient_id: r.recipientId, expected_version: 1 });
    expect(codeOf(blocked)).toBe('RECIPIENT_HOLDS_DEVICES');
    expect(detailOf(blocked)).toContain('Holds 3');
    expect(await row('SELECT status, row_version FROM customers.recipient WHERE id = $1', [r.recipientId])).toMatchObject({ status: 'active', row_version: 1 });
    expect(await rows('SELECT 1 FROM catalog.movement WHERE to_custody_ref = $1', [r.recipientId])).toHaveLength(2);

    await h.db.admin.query(
      `INSERT INTO catalog.movement (org_id, asset_id, from_custody_type, from_custody_ref, to_custody_type, method, actor_id, command_id) VALUES ($1, $2, 'recipient', $3, 'stock_location', 'return', $4, gen_random_uuid())`,
      [orgA, units[0], r.recipientId, userOps],
    );
    expect(detailOf(await h.send('recipient.deactivate', { recipient_id: r.recipientId, expected_version: 1 }))).toContain('Holds 2');
  });

  it('CUR-010: a recipient who holds nothing is deactivated, drops out of pickers and notices, and can be reactivated; linking an inactive one is RECIPIENT_INACTIVE', async () => {
    const c = await verifiedCustomer();
    const other = await verifiedCustomer();
    const r = await makeRecipient(c.customerId, { employee_id: 'E-9' });
    synced(await verify('recipient', r.recipientId, r.versionId));
    expect(await readCtx((ctx) => resolveContact(ctx, 'recipient', r.recipientId))).toMatchObject({ email: r.email });
    synced(await h.send('recipient.deactivate', { recipient_id: r.recipientId, expected_version: 1 }));
    expect(await row('SELECT status FROM customers.recipient WHERE id = $1', [r.recipientId])).toMatchObject({ status: 'inactive' });
    expect(codeOf(await h.send('recipient.deactivate', { recipient_id: r.recipientId, expected_version: 2 }))).toBe('VALIDATION_FAILED');
    expect(await readCtx((ctx) => resolveContact(ctx, 'recipient', r.recipientId))).toBeUndefined();
    expect((await readCtx((ctx) => assertRecipientLinkable(ctx, c.customerId, r.recipientId))).ok).toBe(false);
    const inactive = await readCtx((ctx) => assertRecipientLinkable(ctx, c.customerId, r.recipientId));
    expect(!inactive.ok && inactive.error.code).toBe('RECIPIENT_INACTIVE');
    const crossCustomer = await readCtx((ctx) => assertRecipientLinkable(ctx, other.customerId, r.recipientId));
    expect(!crossCustomer.ok && crossCustomer.error.code).toBe('VALIDATION_FAILED');
    expect(codeOf(await h.send('contact.change.propose', { owner_kind: 'recipient', owner_id: r.recipientId, email: 'zz@x.test' }))).toBe('RECIPIENT_INACTIVE');
    synced(await h.send('recipient.update', { recipient_id: r.recipientId, expected_version: 2, status: 'active' }));
    expect(await row('SELECT status FROM customers.recipient WHERE id = $1', [r.recipientId])).toMatchObject({ status: 'active' });
    expect((await readCtx((ctx) => assertRecipientLinkable(ctx, c.customerId, r.recipientId))).ok).toBe(true);
    const wrongCustomer = await makeRecipient(other.customerId);
    const mismatch = await readCtx((ctx) => assertRecipientLinkable(ctx, c.customerId, wrongCustomer.recipientId));
    expect(!mismatch.ok && mismatch.error.code).toBe('VALIDATION_FAILED');
  });

  it('CUR-007: reactivating into a taken employee ID is VALIDATION_FAILED', async () => {
    const c = await verifiedCustomer();
    const first = await makeRecipient(c.customerId, { employee_id: 'E-5' });
    synced(await h.send('recipient.deactivate', { recipient_id: first.recipientId, expected_version: 1 }));
    await makeRecipient(c.customerId, { employee_id: 'E-5' });
    const back = await h.send('recipient.update', { recipient_id: first.recipientId, expected_version: 2, status: 'active' });
    expect(codeOf(back)).toBe('VALIDATION_FAILED');
    expect(detailOf(back)).toContain('cur.field.employeeIdTaken');
  });

  it('CUR-029: recipient.display_name mirrors the current verified name; a pending change leaves it alone', async () => {
    const made = await verifiedCustomer();
    const r = await makeRecipient(made.customerId, { name: 'Asha First' });
    expect(await row('SELECT display_name FROM customers.recipient WHERE id = $1', [r.recipientId])).toMatchObject({ display_name: 'Asha First' });
    synced(await verify('recipient', r.recipientId, r.versionId));
    expect(await row('SELECT display_name FROM customers.recipient WHERE id = $1', [r.recipientId])).toMatchObject({ display_name: 'Asha First' });

    const pending = synced(await h.send('contact.change.propose', { owner_kind: 'recipient', owner_id: r.recipientId, email: `asha${String(uniq())}@x.test`, name: 'Asha Pending' }));
    expect(await row('SELECT display_name FROM customers.recipient WHERE id = $1', [r.recipientId])).toMatchObject({ display_name: 'Asha First' });
    synced(await verify('recipient', r.recipientId, str(pending['contact_version_id'])));
    expect(await row('SELECT display_name FROM customers.recipient WHERE id = $1', [r.recipientId])).toMatchObject({ display_name: 'Asha Pending' });

    synced(await h.send('recipient.update', { recipient_id: r.recipientId, expected_version: await rowVersion('recipient', r.recipientId), name: 'Asha Carried' }));
    expect(await row('SELECT display_name FROM customers.recipient WHERE id = $1', [r.recipientId])).toMatchObject({ display_name: 'Asha Carried' });
  });
});

describe('4.3 versioned, verified contacts', () => {
  it('CUR-013: versions and events cannot be updated or deleted by app_user, and every status change is a new event row', async () => {
    const made = await verifiedCustomer();
    await expect(h.db.app.query('UPDATE customers.contact_version SET name = $1', ['x'])).rejects.toThrow(/permission denied/);
    await expect(h.db.app.query('DELETE FROM customers.contact_version')).rejects.toThrow(/permission denied/);
    await expect(h.db.app.query(`UPDATE customers.contact_event SET kind = 'erased'`)).rejects.toThrow(/permission denied/);
    await expect(h.db.app.query('DELETE FROM customers.contact_event')).rejects.toThrow(/permission denied/);
    const events = await rows('SELECT kind FROM customers.contact_event WHERE contact_version_id = $1 ORDER BY seq', [made.versionId]);
    expect(events.map((e) => e['kind'])).toEqual(['proposed', 'verified']);
  });

  it('CUR-014: a second proposal cancels the first; one pending and one active version at most', async () => {
    const made = await verifiedCustomer();
    const first = synced(await h.send('contact.change.propose', { owner_kind: 'customer', owner_id: made.customerId, email: 'rohan1@acme.test' }));
    const second = synced(await h.send('contact.change.propose', { owner_kind: 'customer', owner_id: made.customerId, email: 'rohan2@acme.test' }));
    expect(second['cancelled_version_id']).toBe(first['contact_version_id']);
    expect(await statuses(made.customerId)).toEqual(['pending_verification', 'cancelled', 'active']);
    expect(await row('SELECT count(*)::int AS n FROM customers.verification_code WHERE contact_version_id = $1 AND used_at IS NULL AND invalidated_at IS NULL', [str(first['contact_version_id'])])).toMatchObject({ n: 0 });
    const oldCode = await sentCode(str(first['contact_version_id']));
    expect(codeOf(await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code: oldCode }))).toBe('OTP_INVALID');
  });

  it('CUR-015: a new customer and a new recipient each have one pending version, no active version, and a code email', async () => {
    const c = await makeCustomer();
    const r = await makeRecipient(c.customerId);
    for (const [kind, id, versionId] of [['customer', c.customerId, c.versionId] as const, ['recipient', r.recipientId, r.versionId] as const]) {
      const history = await readCtx((ctx) => readContactHistory(ctx, kind, id));
      expect(history.map((v) => v.status)).toEqual(['pending_verification']);
      expect(await readCtx((ctx) => resolveContact(ctx, kind, id))).toBeUndefined();
      expect(await rows(`SELECT 1 FROM platform.outbox WHERE topic = 'contact.verification.email' AND idempotency_key LIKE $1`, [`%:${versionId}`])).toHaveLength(1);
    }
  });

  it('CUR-016: a proposal sends one code to the new email only; the code is not in any response, log line, audit event or table; the same email is VALIDATION_FAILED', async () => {
    const made = await verifiedCustomer();
    const before = (await rows(`SELECT 1 FROM platform.outbox WHERE topic = 'contact.verification.email'`, [])).length;
    const result = await h.send('contact.change.propose', { owner_kind: 'customer', owner_id: made.customerId, email: 'Rohan.New@Acme.test' });
    const proposed = synced(result);
    const versionId = str(proposed['contact_version_id']);
    expect((await rows(`SELECT 1 FROM platform.outbox WHERE topic = 'contact.verification.email'`, [])).length).toBe(before + 1);
    const mail = await row(`SELECT payload FROM platform.outbox WHERE idempotency_key LIKE $1`, [`%:${versionId}`]);
    expect(mail['payload']).toMatchObject({ to: 'rohan.new@acme.test', purpose: 'change' });
    const code = await sentCode(versionId);
    expect(JSON.stringify(result)).not.toContain(`"${code}"`);
    expect(JSON.stringify(h.logs.lines)).not.toContain(`"${code}"`);
    expect(JSON.stringify(await rows('SELECT detail FROM platform.audit_log', []))).not.toContain(`"${code}"`);
    const stored = await row('SELECT * FROM customers.verification_code WHERE contact_version_id = $1', [versionId]);
    expect(JSON.stringify(stored)).not.toContain(`"${code}"`);
    expect(stored['code_hash']).toMatch(/^[0-9a-f]{64}$/);
    const log = await row(`SELECT payload FROM platform.command_log WHERE type = 'contact.change.propose' ORDER BY seq DESC LIMIT 1`, []);
    expect(JSON.stringify(log['payload'])).not.toContain('rohan.new');
    const same = await h.send('contact.change.propose', { owner_kind: 'customer', owner_id: made.customerId, email: made.email.toUpperCase() });
    expect(codeOf(same)).toBe('VALIDATION_FAILED');
    expect(detailOf(same)).toContain('cur.field.sameEmail');
  });

  it('CUR-017: the 5th wrong code is RATE_LIMITED and invalidates the code, even the right code then fails; expired, used and wrong codes give the same OTP_INVALID', async () => {
    const made = await makeCustomer();
    const code = await sentCode(made.versionId);
    const wrong = code === '123456' ? '654321' : '123456';
    const answers: string[] = [];
    for (let i = 0; i < 5; i += 1) answers.push(codeOf(await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code: wrong })));
    expect(answers).toEqual(['OTP_INVALID', 'OTP_INVALID', 'OTP_INVALID', 'OTP_INVALID', 'RATE_LIMITED']);
    const right = await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code });
    expect(codeOf(right)).toBe('OTP_INVALID');
    expect(await statuses(made.customerId)).toEqual(['pending_verification']);

    synced(await h.send('contact.resendVerification', { owner_kind: 'customer', owner_id: made.customerId }));
    const fresh = await sentCode(made.versionId);
    expect(fresh).toBeTruthy();
    const wrongOne = await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code: fresh === wrong ? '111111' : wrong });
    const wrongProblem = wrongOne.status === 'rejected' ? wrongOne.detail : '';
    synced(await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code: fresh }));
    const used = await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code: fresh });
    expect(codeOf(used)).toBe('OTP_INVALID');
    expect(used.status === 'rejected' && used.detail).toBe(wrongProblem);
  });

  it('CUR-017: parallel wrong guesses are counted atomically; the code dies at 5 and the right code then fails', async () => {
    const made = await makeCustomer();
    const code = await sentCode(made.versionId);
    const wrong = code === '222222' ? '333333' : '222222';
    const answers = await Promise.all(Array.from({ length: 8 }, () => h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code: wrong })));
    expect(answers.map(codeOf).filter((c) => c === 'RATE_LIMITED').length).toBeGreaterThanOrEqual(1);
    expect(Number((await row('SELECT attempts FROM customers.verification_code WHERE contact_version_id = $1', [made.versionId]))['attempts'])).toBeLessThanOrEqual(5);
    expect(codeOf(await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code }))).toBe('OTP_INVALID');
  });

  it('CUR-017: a rejected verify still counts the wrong guess, though its own transaction rolled back', async () => {
    const made = await makeCustomer();
    const code = await sentCode(made.versionId);
    const wrong = code === '444444' ? '555555' : '444444';
    expect(codeOf(await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code: wrong }))).toBe('OTP_INVALID');
    expect(Number((await row('SELECT attempts FROM customers.verification_code WHERE contact_version_id = $1', [made.versionId]))['attempts'])).toBe(1);
    expect(codeOf(await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code: wrong }))).toBe('OTP_INVALID');
    expect(Number((await row('SELECT attempts FROM customers.verification_code WHERE contact_version_id = $1', [made.versionId]))['attempts'])).toBe(2);
  });

  it('CUR-017: a code is valid for 10 minutes only', async () => {
    const made = await makeCustomer();
    const code = await sentCode(made.versionId);
    h.clockRef.now = new Date(fixedNow.getTime() + 10 * 60_000 + 1000);
    try {
      const late = await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code });
      expect(codeOf(late)).toBe('OTP_INVALID');
      h.clockRef.now = new Date(fixedNow.getTime() + 9 * 60_000);
      synced(await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code }));
    } finally {
      h.clockRef.now = fixedNow;
    }
  });

  it('CUR-017: resend issues a fresh code and kills the old one, at most 3 times; the 4th is RATE_LIMITED', async () => {
    const made = await makeCustomer();
    const first = await sentCode(made.versionId);
    for (let i = 0; i < 3; i += 1) {
      const before = await sentCode(made.versionId);
      synced(await h.send('contact.resendVerification', { owner_kind: 'customer', owner_id: made.customerId }));
      const after = await sentCode(made.versionId);
      expect(after).not.toBe(before);
    }
    expect(codeOf(await h.send('contact.resendVerification', { owner_kind: 'customer', owner_id: made.customerId }))).toBe('RATE_LIMITED');
    expect(await rows('SELECT 1 FROM customers.verification_code WHERE contact_version_id = $1', [made.versionId])).toHaveLength(4);
    expect(await rows('SELECT 1 FROM customers.verification_code WHERE contact_version_id = $1 AND used_at IS NULL AND invalidated_at IS NULL', [made.versionId])).toHaveLength(1);
    if (first !== (await sentCode(made.versionId))) expect(codeOf(await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code: first }))).toBe('OTP_INVALID');
  });

  it('CUR-017: a proposal not verified within 24 hours becomes expired and its code stops working', async () => {
    const made = await makeCustomer();
    const code = await sentCode(made.versionId);
    h.clockRef.now = new Date(fixedNow.getTime() + 25 * 3_600_000);
    try {
      expect(codeOf(await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code }))).toBe('OTP_INVALID');
      expect(await statuses(made.customerId)).toEqual(['expired']);
      expect((await rows('SELECT kind FROM customers.contact_event WHERE contact_version_id = $1 ORDER BY seq', [made.versionId])).map((e) => e['kind'])).toEqual(['proposed', 'expired']);
      expect(codeOf(await h.send('contact.resendVerification', { owner_kind: 'customer', owner_id: made.customerId }))).toBe('OTP_INVALID');
    } finally {
      h.clockRef.now = fixedNow;
    }
  });

  it('CUR-018: verify makes the pending version active and the previous one superseded in one transaction, records who and when, and writes an audit event', async () => {
    const made = await verifiedCustomer();
    const proposed = synced(await h.send('contact.change.propose', { owner_kind: 'customer', owner_id: made.customerId, email: 'rohan@acme.test', name: 'Rohan' }));
    const versionId = str(proposed['contact_version_id']);
    const done = synced(await verify('customer', made.customerId, versionId, 'owner-a'));
    expect(done['superseded_version_id']).toBe(made.versionId);
    expect(await statuses(made.customerId)).toEqual(['active', 'superseded']);
    const verified = await row(`SELECT actor_id FROM customers.contact_event WHERE contact_version_id = $1 AND kind = 'verified'`, [versionId]);
    expect(verified['actor_id']).toBe('00000000-0000-4000-8000-0000000000c3');
    expect(await rows(`SELECT 1 FROM platform.audit_log WHERE action = 'contact.verified' AND detail->>'contact_version_id' = $1`, [versionId])).toHaveLength(1);
    const active = await rows(
      `SELECT v.id FROM customers.contact_version v WHERE v.owner_id = $1
         AND EXISTS (SELECT 1 FROM customers.contact_event e WHERE e.contact_version_id = v.id AND e.kind = 'verified')
         AND NOT EXISTS (SELECT 1 FROM customers.contact_event e WHERE e.contact_version_id = v.id AND e.kind = 'superseded')`,
      [made.customerId],
    );
    expect(active).toHaveLength(1);
  });

  it('CUR-019: while a proposal is pending the previous version stays the contact; after verify the new one is', async () => {
    const made = await verifiedCustomer();
    const proposed = synced(await h.send('contact.change.propose', { owner_kind: 'customer', owner_id: made.customerId, email: 'rohan@acme.test' }));
    expect(await readCtx((ctx) => resolveContact(ctx, 'customer', made.customerId))).toMatchObject({ email: made.email });
    synced(await verify('customer', made.customerId, str(proposed['contact_version_id'])));
    expect(await readCtx((ctx) => resolveContact(ctx, 'customer', made.customerId))).toMatchObject({ email: 'rohan@acme.test' });
  });

  it('CUR-020: the send-time resolver returns none for a never-verified contact; CUR-024: requireVerifiedContact is CONTACT_UNVERIFIED then succeeds', async () => {
    const made = await makeCustomer();
    expect(await readCtx((ctx) => resolveContact(ctx, 'customer', made.customerId))).toBeUndefined();
    const refused = await readCtx((ctx) => requireVerifiedContact(ctx, 'customer', made.customerId));
    expect(!refused.ok && refused.error.code).toBe('CONTACT_UNVERIFIED');
    synced(await verify('customer', made.customerId, made.versionId));
    expect((await readCtx((ctx) => requireVerifiedContact(ctx, 'customer', made.customerId))).ok).toBe(true);
  });

  it('CUR-021: a name or phone change keeps the email and appends a carried active version, with no code email', async () => {
    const made = await verifiedCustomer();
    const mails = (await rows(`SELECT 1 FROM platform.outbox WHERE topic LIKE 'contact.%'`, [])).length;
    const result = synced(await h.send('customer.update', { customer_id: made.customerId, expected_version: 1, billing_contact: { name: 'Meera Rao', phone: '+91 99999 00000' } }));
    expect(await statuses(made.customerId)).toEqual(['active', 'superseded']);
    const carried = await row('SELECT name, phone, email, verification_method FROM customers.contact_version WHERE id = $1', [str(result['contact_version_id'])]);
    expect(carried).toMatchObject({ name: 'Meera Rao', phone: '+919999900000', email: made.email, verification_method: 'carried' });
    expect((await rows(`SELECT 1 FROM platform.outbox WHERE topic LIKE 'contact.%'`, [])).length).toBe(mails);
  });

  it('CUR-021: a name change before the first code is verified replaces the pending proposal with a fresh code', async () => {
    const made = await makeCustomer();
    const result = synced(await h.send('customer.update', { customer_id: made.customerId, expected_version: 1, billing_contact: { name: 'Renamed Person' } }));
    expect(await statuses(made.customerId)).toEqual(['pending_verification', 'cancelled']);
    synced(await verify('customer', made.customerId, str(result['contact_version_id'])));
    expect(await readCtx((ctx) => resolveContact(ctx, 'customer', made.customerId))).toMatchObject({ name: 'Renamed Person', email: made.email });
  });

  it('CUR-022: replacing a verified email sends exactly one contact_changed email to the previous address with the customer name and date; the first verification sends none', async () => {
    const made = await makeCustomer();
    synced(await verify('customer', made.customerId, made.versionId));
    expect(await rows(`SELECT 1 FROM platform.outbox WHERE topic = 'contact.changed.email' AND payload->>'to' = $1`, [made.email])).toHaveLength(0);
    synced(await h.send('customer.update', { customer_id: made.customerId, expected_version: 1, preferences: { opted_out_notice_types: ['return_overdue'] } }));
    const proposed = synced(await h.send('contact.change.propose', { owner_kind: 'customer', owner_id: made.customerId, email: 'rohan@acme.test' }));
    synced(await verify('customer', made.customerId, str(proposed['contact_version_id'])));
    const notices = await rows(`SELECT payload FROM platform.outbox WHERE topic = 'contact.changed.email' AND payload->>'to' = $1`, [made.email]);
    expect(notices).toHaveLength(1);
    expect(Object.keys(notices[0]?.['payload'] as object).sort()).toEqual(['changedOn', 'customerName', 'to']);
    expect(notices[0]?.['payload']).toMatchObject({ changedOn: '2026-12-10' });
  });

  it('CUR-023: the history lists every version newest first with name, email, phone, status, proposer, times and method', async () => {
    const made = await verifiedCustomer();
    const proposed = synced(await h.send('contact.change.propose', { owner_kind: 'customer', owner_id: made.customerId, email: 'rohan@acme.test', name: 'Rohan', phone: '9876543210' }));
    synced(await verify('customer', made.customerId, str(proposed['contact_version_id'])));
    synced(await h.send('customer.update', { customer_id: made.customerId, expected_version: 1, billing_contact: { name: 'Rohan K' } }));
    const history = await readCtx((ctx) => readContactHistory(ctx, 'customer', made.customerId));
    expect(history.map((v) => [v.name, v.status, v.method])).toEqual([
      ['Rohan K', 'active', 'carried'],
      ['Rohan', 'superseded', 'code'],
      [expect.stringContaining('Meera'), 'superseded', 'code'],
    ]);
    expect(history[1]).toMatchObject({ email: 'rohan@acme.test', phone: '9876543210', proposedBy: userOps });
    expect(history[1]?.verifiedAt).toBeInstanceOf(Date);
  });

  it('CUR-044: verifying a phone is VALIDATION_FAILED with cur.error.phoneVerifyUnavailable and sends nothing', async () => {
    const made = await makeCustomer();
    const before = (await rows(`SELECT 1 FROM platform.outbox`, [])).length;
    const phone = await h.send('contact.verify', { owner_kind: 'customer', owner_id: made.customerId, code: '123456', channel: 'phone' });
    expect(codeOf(phone)).toBe('VALIDATION_FAILED');
    expect(detailOf(phone)).toContain('cur.error.phoneVerifyUnavailable');
    expect((await rows(`SELECT 1 FROM platform.outbox`, [])).length).toBe(before);
  });
});

describe('4.5 preferences (CUR-028)', () => {
  it('CUR-028 NTF-033: preferences persist across contact versions; otp, contact_changed, member_invite and link_issued cannot be opted out', async () => {
    const made = await verifiedCustomer();
    synced(await h.send('customer.update', { customer_id: made.customerId, expected_version: 1, preferences: { email_enabled: false, opted_out_notice_types: ['return_overdue'] } }));
    const proposed = synced(await h.send('contact.change.propose', { owner_kind: 'customer', owner_id: made.customerId, email: 'rohan@acme.test' }));
    synced(await verify('customer', made.customerId, str(proposed['contact_version_id'])));
    expect(await row('SELECT email_enabled, opted_out_notice_types FROM customers.customer WHERE id = $1', [made.customerId])).toMatchObject({ email_enabled: false, opted_out_notice_types: ['return_overdue'] });
    for (const type of ['otp', 'contact_changed', 'member_invite', 'link_issued']) {
      expect(codeOf(await h.send('customer.update', { customer_id: made.customerId, expected_version: 2, preferences: { opted_out_notice_types: [type] } }))).toBe('VALIDATION_FAILED');
      expect(codeOf(await h.send('customer.create', { legal_name: 'P Co', billing_contact: { name: 'a', email: 'p@x.test' }, preferences: { opted_out_notice_types: [type] } }))).toBe('VALIDATION_FAILED');
    }
  });
});

describe('4.6 isolation, audit and privacy', () => {
  it('CUR-031: another organization\'s customer, recipient and contact are NOT_FOUND for every command, and RLS hides their rows', async () => {
    const made = await verifiedCustomer();
    const r = await makeRecipient(made.customerId);
    const other = { token: 'ops-b' };
    expect(codeOf(await h.send('customer.update', { customer_id: made.customerId, expected_version: 1, legal_name: 'Hijack' }, other))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('recipient.create', { customer_id: made.customerId, name: 'x', email: 'x@x.test' }, other))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('recipient.update', { recipient_id: r.recipientId, expected_version: 1, name: 'x' }, other))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('recipient.deactivate', { recipient_id: r.recipientId, expected_version: 1 }, other))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('contact.change.propose', { owner_kind: 'customer', owner_id: made.customerId, email: 'x@x.test' }, other))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('contact.verify', { owner_kind: 'recipient', owner_id: r.recipientId, code: '123456' }, other))).toBe('NOT_FOUND');
    expect(codeOf(await h.send('contact.resendVerification', { owner_kind: 'customer', owner_id: made.customerId }, other))).toBe('NOT_FOUND');
    const seen = await withOrgTx(h.db.app, { orgId: orgB, userId: userOps }, async (tx) => {
      const customers = await tx.query('SELECT 1 FROM customers.customer WHERE id = $1', [made.customerId]);
      const versions = await tx.query('SELECT 1 FROM customers.contact_version WHERE owner_id = $1', [made.customerId]);
      const codes = await tx.query('SELECT 1 FROM customers.verification_code WHERE contact_version_id = $1', [made.versionId]);
      return [customers.rowCount, versions.rowCount, codes.rowCount ?? 0];
    });
    expect(seen).toEqual([0, 0, 0]);
    expect(await rowVersion('customer', made.customerId)).toBe(1);
    expect(await readCtx((ctx) => resolveContact(ctx, 'customer', made.customerId), orgB)).toBeUndefined();
  });

  it('CUR-032: every command writes an audit event with ids and field names, and never an email, phone, name or code', async () => {
    const made = await verifiedCustomer();
    const r = await makeRecipient(made.customerId, { phone: '9123456780' });
    synced(await h.send('recipient.update', { recipient_id: r.recipientId, expected_version: 1, name: 'Audit Name', employee_id: 'E-A' }));
    const proposed = synced(await h.send('contact.change.propose', { owner_kind: 'recipient', owner_id: r.recipientId, email: 'audit.new@x.test' }));
    synced(await h.send('contact.resendVerification', { owner_kind: 'recipient', owner_id: r.recipientId }));
    synced(await verify('recipient', r.recipientId, str(proposed['contact_version_id'])));
    synced(await h.send('recipient.deactivate', { recipient_id: r.recipientId, expected_version: 2 }));
    const actions = (await rows(`SELECT DISTINCT action FROM platform.audit_log WHERE action NOT LIKE 'command.%' AND action NOT LIKE 'member.%' AND action NOT LIKE 'org.%'`, [])).map((a) => a['action']);
    expect(actions).toEqual(expect.arrayContaining(['customer.created', 'customer.updated', 'recipient.created', 'recipient.updated', 'recipient.deactivated', 'contact.proposed', 'contact.verified', 'contact.codeResent']));
    const all = JSON.stringify(await rows('SELECT detail FROM platform.audit_log', []));
    for (const personal of ['audit.new@x.test', made.email, r.email, 'Audit Name', '9123456780', 'E-A']) expect(all).not.toContain(personal);
  });

  it('CUR-035: command_log keeps no email, phone, name, employee ID, GSTIN, address or code, and no log line holds them', async () => {
    const i = uniq();
    const made = synced(
      await h.send('customer.create', {
        legal_name: `Privacy Works ${String(i)}`,
        gstin: '27AAAAA0000A1Z5',
        billing_address: { lines: '77 Secret Lane', city: 'Pune', state: '27', pin: '411001' },
        billing_contact: { name: `Priya Person ${String(i)}`, email: `priya${String(i)}@private.test`, phone: '9000000001' },
      }),
    );
    const versionId = str(made['contact_version_id']);
    const code = await sentCode(versionId);
    synced(await h.send('contact.verify', { owner_kind: 'customer', owner_id: str(made['customer_id']), code }));
    const log = JSON.stringify(await rows(`SELECT payload, result FROM platform.command_log WHERE type IN ('customer.create', 'contact.verify') ORDER BY seq DESC LIMIT 4`, []));
    for (const personal of [`priya${String(i)}@private.test`, `Priya Person ${String(i)}`, '9000000001', '77 Secret Lane', `"${code}"`]) expect(log).not.toContain(personal);
    for (const dropped of ['27AAAAA0000A1Z5', `Privacy Works ${String(i)}`, '411001', 'Pune']) expect(log).not.toContain(dropped);
    const lines = JSON.stringify(h.logs.lines);
    for (const personal of [`priya${String(i)}@private.test`, `Priya Person ${String(i)}`, '9000000001', code]) expect(lines).not.toContain(personal);
  });

  it('CUR-035: a POSSIBLE_DUPLICATE result is stored with ids only; command_log.result holds no legal name', async () => {
    const i = uniq();
    const name = `Hidden Legal Name ${String(i)} Pvt Ltd`;
    const first = await makeCustomer({ legal_name: name });
    const commandId = randomUUID();
    const second = synced(await h.send('customer.create', { legal_name: name.toUpperCase(), billing_contact: { name: 'a', email: `dup${String(uniq())}@x.test` } }, { commandId }));
    expect(second['warnings']).toEqual([{ code: 'POSSIBLE_DUPLICATE', matches: [{ customer_id: first.customerId }] }]);
    const stored = JSON.stringify((await row('SELECT result FROM platform.command_log WHERE command_id = $1', [commandId]))['result']);
    expect(stored).toContain(first.customerId);
    expect(stored.toLowerCase()).not.toContain('hidden legal name');
  });

  it('CUR-034: every key kept in command_log.payload is on the command allow-list, and every other schema key is absent', async () => {
    const schemas = {
      'customer.create': customerCreateSchema,
      'customer.update': customerUpdateSchema,
      'recipient.create': recipientCreateSchema,
      'recipient.update': recipientUpdateSchema,
      'recipient.deactivate': recipientDeactivateSchema,
      'contact.change.propose': contactChangeProposeSchema,
      'contact.verify': contactVerifySchema,
      'contact.resendVerification': contactResendVerificationSchema,
    };
    expect(Object.keys(schemas).sort()).toEqual([...customerCommands].sort());
    for (const [type, schema] of Object.entries(schemas)) {
      const schemaKeys = Object.keys(schema.shape);
      const kept = keptPayloadKeys(type);
      for (const key of kept) expect(schemaKeys, `${type}: allow-listed ${key} is not a schema key`).toContain(key);
      const everything = Object.fromEntries(schemaKeys.map((key) => [key, 'value']));
      const stored = Object.keys(redactCustomerPayload(type)(everything) as Record<string, unknown>);
      expect(stored.sort(), type).toEqual([...kept].sort());
      for (const key of schemaKeys.filter((candidate) => !kept.includes(candidate))) expect(stored, `${type}: ${key}`).not.toContain(key);
    }
    const logged = await rows('SELECT type, payload FROM platform.command_log WHERE type = ANY($1)', [customerCommands]);
    expect(logged.length).toBeGreaterThan(0);
    for (const entry of logged) {
      const allowed = keptPayloadKeys(String(entry['type']));
      for (const key of Object.keys(entry['payload'] as Record<string, unknown>)) expect(allowed, `${String(entry['type'])}: ${key}`).toContain(key);
    }
  });

  it('CUR-035: the redacted payload hash still replays: the same command_id with the same payload returns the stored result', async () => {
    const commandId = randomUUID();
    const payload = { legal_name: `Hash Co ${String(uniq())}`, billing_contact: { name: 'Hash', email: `hash${String(uniq())}@x.test` } };
    const first = synced(await h.send('customer.create', payload, { commandId }));
    expect(synced(await h.send('customer.create', payload, { commandId }))).toEqual(first);
    const stored = await row('SELECT payload_hash FROM platform.command_log WHERE command_id = $1', [commandId]);
    expect(stored['payload_hash']).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('error registry', () => {
  it('CUR-009: the new codes are in the registry with their cur copy keys', () => {
    const find = (code: string) => errorRegistry.find((e) => e.code === code);
    expect(find('CONTACT_UNVERIFIED')).toMatchObject({ status: 409, copyKey: 'cur.error.contactUnverified' });
    expect(find('RECIPIENT_HOLDS_DEVICES')).toMatchObject({ status: 409, copyKey: 'cur.error.recipientHoldsDevices' });
    expect(find('RECIPIENT_INACTIVE')).toMatchObject({ status: 409, copyKey: 'cur.error.recipientInactive' });
  });
});

describe('connection discipline', () => {
  it('CUR-017: with a pool of one connection, ten parallel wrong codes all settle as OTP_INVALID or RATE_LIMITED and are counted, with no deadlock', async () => {
    const small = await createCustomersHarness({ appPoolSize: 1 });
    try {
      const created = synced(await small.send('customer.create', { legal_name: 'Pool Of One Pvt Ltd', billing_contact: { name: 'Pool', email: 'pool@x.test' } }));
      const versionId = str(created['contact_version_id']);
      const sent = await small.db.admin.query<{ code: string }>(`SELECT payload->>'code' AS code FROM platform.outbox WHERE topic = 'contact.verification.email'`);
      const code = sent.rows[0]?.code ?? '';
      const wrong = code === '666666' ? '777777' : '666666';
      const answers = await Promise.all(Array.from({ length: 10 }, () => small.send('contact.verify', { owner_kind: 'customer', owner_id: str(created['customer_id']), code: wrong })));
      for (const answer of answers) expect(['OTP_INVALID', 'RATE_LIMITED']).toContain(codeOf(answer));
      expect(answers.map(codeOf)).toContain('RATE_LIMITED');
      const counted = await small.db.admin.query<{ attempts: number; invalidated_at: Date | null }>('SELECT attempts, invalidated_at FROM customers.verification_code WHERE contact_version_id = $1', [versionId]);
      expect(counted.rows[0]?.attempts).toBe(5);
      expect(counted.rows[0]?.invalidated_at).not.toBeNull();
    } finally {
      await small.close();
    }
  });
});
