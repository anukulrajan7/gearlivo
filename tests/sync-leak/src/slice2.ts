import { createHash, randomUUID } from 'node:crypto';
import type pg from 'pg';
import { insertAsset, roles } from './fixtures.ts';
import type { Role } from './fixtures.ts';
import type { Slice2Table } from './device.ts';

export const slice2Orgs = {
  a: '00000000-0000-4000-8000-0000000051a1',
  b: '00000000-0000-4000-8000-0000000051b2',
} as const;

export type Slice2Org = (typeof slice2Orgs)[keyof typeof slice2Orgs];

export function slice2User(org: string, who: Role | 'warehouse2' | 'technician2'): string {
  const orgDigit = org === slice2Orgs.a ? '1' : '2';
  const index = who === 'warehouse2' ? 4 : who === 'technician2' ? 5 : roles.indexOf(who);
  return `00000000-0000-4000-8000-5${orgDigit}${String(index)}000000000`;
}

export interface Slice2Markers {
  legalName: string;
  gstin: string;
  billingLine: string;
  contactEmail: string;
  contactPhone: string;
  recipientName: string;
  otherRecipientName: string;
  supersededRecipientName: string;
  addressLine: string;
  otherAddressLine: string;
  employeeId: string;
  ratePaise: number;
  depositPaise: number;
  effectAmountPaise: number;
  previewHash: string;
  storageKeyTag: string;
  linkTokenHash: string;
  linkRef: string;
  codeHash: string;
  codeSalt: string;
  noteBody: string;
}

function sha(label: string): string {
  return createHash('sha256').update(label).digest('hex');
}

export function markersFor(org: string): Slice2Markers {
  const t = org === slice2Orgs.a ? 'S2A' : 'S2B';
  const n = org === slice2Orgs.a ? 0 : 1;
  return {
    legalName: `${t}-Legal-Name-Marker`,
    gstin: org === slice2Orgs.a ? '29AAAAA1111A1Z5' : '27BBBBB2222B2Z6',
    billingLine: `${t}-billing-street-marker`,
    contactEmail: `contact-${t.toLowerCase()}@slice2.test`,
    contactPhone: `+91-90000-${String(10000 + n)}`,
    recipientName: `${t}-Recipient-One`,
    otherRecipientName: `${t}-Recipient-Two`,
    supersededRecipientName: `${t}-Recipient-Old-Name`,
    addressLine: `${t}-delivery-street-one`,
    otherAddressLine: `${t}-delivery-street-two`,
    employeeId: `${t}-EMP-001`,
    ratePaise: 6100777 + n * 222,
    depositPaise: 7200888 - n * 333,
    effectAmountPaise: 8300111 + n * 444,
    previewHash: sha(`preview-${t}`),
    storageKeyTag: `${t}-storage-marker`,
    linkTokenHash: sha(`link-${t}`),
    linkRef: `${t}-LINKREF`,
    codeHash: sha(`code-${t}`),
    codeSalt: `${t}-salt-marker`,
    noteBody: `${t}-note-body-marker`,
  };
}

export interface Slice2Seed {
  org: string;
  actions: { inspectTech1: string; inspectTech2: string; repairTech1: string; deliverTech1: string; deliverWh1: string; deliverWh2: string };
}

async function one(db: pg.Pool | pg.PoolClient, sql: string, values: unknown[]): Promise<string> {
  const { rows } = await db.query<{ id: string }>(sql, values);
  return rows[0]?.id ?? '';
}

export async function seedSlice2Org(pool: pg.Pool, org: string): Promise<Slice2Seed> {
  const m = markersFor(org);
  const owner = slice2User(org, 'owner');
  const tag = org === slice2Orgs.a ? 'a' : 'b';
  await pool.query(
    `INSERT INTO identity.organization (org_id, name, lifecycle_state, timezone, business_contact_email, business_phone, created_by)
     VALUES ($1, $2, 'trial', 'Asia/Kolkata', $3, $4, $5)`,
    [org, `slice2-${tag}`, `contact-slice2-${tag}@private.test`, `PHONE-slice2-${tag}`, owner],
  );
  const model = await one(pool, `INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', $2, $3) RETURNING id`, [org, `Slice2Model-${tag}`, `dell|slice2model-${tag}`]);
  const assets: string[] = [];
  for (const n of [1, 2, 3]) {
    assets.push(await insertAsset(pool, { org, modelId: model, serial: `S2-SERIAL-${tag}${String(n)}`, businessId: `GL-${String(n).padStart(6, '0')}`, publicCode: `${tag.toUpperCase()}2${String(n).padStart(8, '0')}`, costPaise: 5000000 + n }));
  }
  const [asset1, asset2, asset3] = assets as [string, string, string];

  const customer = await one(
    pool,
    `INSERT INTO customers.customer (org_id, legal_name, legal_name_key, gstin, billing_address_lines, billing_city, billing_state, billing_pin, created_by)
     VALUES ($1, $2, $3, $4, $5, 'Hyderabad', 'Telangana', '500001', $6) RETURNING id`,
    [org, m.legalName, m.legalName.toLowerCase(), m.gstin, m.billingLine, owner],
  );
  const address1 = await one(pool, `INSERT INTO customers.customer_address (org_id, customer_id, label, lines, city, state, pin) VALUES ($1, $2, 'Site one', $3, 'Pune', 'Maharashtra', '411001') RETURNING id`, [org, customer, m.addressLine]);
  const address2 = await one(pool, `INSERT INTO customers.customer_address (org_id, customer_id, label, lines, city, state, pin) VALUES ($1, $2, 'Site two', $3, 'Pune', 'Maharashtra', '411002') RETURNING id`, [org, customer, m.otherAddressLine]);
  const recipient1 = await one(pool, `INSERT INTO customers.recipient (org_id, customer_id, employee_id, delivery_address_id, display_name, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, [org, customer, m.employeeId, address1, m.recipientName, owner]);
  const recipient2 = await one(pool, `INSERT INTO customers.recipient (org_id, customer_id, employee_id, delivery_address_id, display_name, created_by) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`, [org, customer, `${m.employeeId}-2`, address2, m.otherRecipientName, owner]);

  async function contact(ownerKind: 'customer' | 'recipient', ownerId: string, name: string, withCode: boolean, events: string[]): Promise<void> {
    const version = await one(
      pool,
      `INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, phone, verification_method, proposed_by, command_id)
       VALUES ($1, $2, $3, $4, $5, $6, 'code', $7, gen_random_uuid()) RETURNING id`,
      [org, ownerKind, ownerId, name, m.contactEmail, m.contactPhone, owner],
    );
    for (const kind of events) {
      await pool.query(`INSERT INTO customers.contact_event (org_id, contact_version_id, kind, actor_id, command_id) VALUES ($1, $2, $3, $4, gen_random_uuid())`, [org, version, kind, owner]);
    }
    if (withCode) {
      await pool.query(
        `INSERT INTO customers.verification_code (org_id, contact_version_id, salt, code_hash, issued_at, expires_at, command_id)
         VALUES ($1, $2, $3, $4, now(), now() + interval '1 hour', gen_random_uuid())`,
        [org, version, m.codeSalt, m.codeHash],
      );
    }
  }
  await contact('customer', customer, m.legalName, true, ['proposed']);
  await contact('recipient', recipient1, m.supersededRecipientName, false, ['proposed', 'verified', 'superseded']);
  await contact('recipient', recipient1, m.recipientName, false, ['proposed', 'verified']);
  await contact('recipient', recipient2, m.otherRecipientName, false, ['proposed']);

  const rental = await one(
    pool,
    `INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, preview_hash, created_by)
     VALUES ($1, $2, 'reserved', 'daily', '2031-01-01', '2031-01-05', $3, $4) RETURNING id`,
    [org, customer, m.previewHash, owner],
  );
  async function line(asset: string, recipient: string): Promise<string> {
    const id = await one(
      pool,
      `INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, status, start_on, end_on, policy_id, rate_basis, rate_paise, billable_periods, late_fee_bp, expected_deposit_paise)
       VALUES ($1, $2, $3, $4, 'reserved', '2031-01-01', '2031-01-05', gen_random_uuid(), 'daily', $5, 5, 1500, $6) RETURNING id`,
      [org, rental, asset, recipient, m.ratePaise, m.depositPaise],
    );
    await pool.query(`INSERT INTO rental.reservation (org_id, rental_id, rental_line_id, asset_id, start_on, end_on, created_by) VALUES ($1, $2, $3, $4, '2031-01-01', '2031-01-05', $5)`, [org, rental, id, asset, owner]);
    return id;
  }
  const line1 = await line(asset1, recipient1);
  const line2 = await line(asset2, recipient2);
  const line3 = await line(asset3, recipient2);

  const client = await pool.connect();
  const created = {} as Slice2Seed['actions'];
  try {
    async function action(key: keyof Slice2Seed['actions'], type: string, assignee: string, assetId: string | null, lineId: string | null, effect: unknown): Promise<void> {
      await client.query('BEGIN');
      const id = await one(
        client,
        `INSERT INTO actions.smart_action (org_id, type, state, origin, rental_id, asset_id, assignee_id, proposed_by)
         VALUES ($1, $2, 'approved', 'operator', $3, $4, $5, $6) RETURNING id`,
        [org, type, rental, assetId, assignee, owner],
      );
      if (lineId) await client.query(`INSERT INTO actions.smart_action_line (org_id, action_id, rental_id, rental_line_id) VALUES ($1, $2, $3, $4)`, [org, id, rental, lineId]);
      await client.query('COMMIT');
      await client.query(`UPDATE actions.smart_action SET state = 'assigned', due_at = now() + interval '1 day' WHERE org_id = $1 AND id = $2`, [org, id]);
      const event = await one(
        client,
        `INSERT INTO actions.action_event (org_id, action_id, kind, actor_type, actor_id, to_state, command_id, effect_ref)
         VALUES ($1, $2, 'assigned', 'user', $3, 'assigned', gen_random_uuid(), $4::jsonb) RETURNING id`,
        [org, id, owner, JSON.stringify(effect)],
      );
      await client.query(`INSERT INTO actions.action_note (org_id, event_id, author_id, body) VALUES ($1, $2, $3, $4)`, [org, event, owner, m.noteBody]);
      created[key] = id;
    }
    const effect = { amount_paise: m.effectAmountPaise };
    await action('inspectTech1', 'INSPECT', slice2User(org, 'technician'), asset1, null, effect);
    await action('inspectTech2', 'INSPECT', slice2User(org, 'technician2'), asset2, null, effect);
    await action('repairTech1', 'REPAIR', slice2User(org, 'technician'), asset3, null, effect);
    await action('deliverTech1', 'DELIVER', slice2User(org, 'technician'), null, line3, effect);
    await action('deliverWh1', 'DELIVER', slice2User(org, 'warehouse'), null, line1, effect);
    await action('deliverWh2', 'DELIVER', slice2User(org, 'warehouse2'), null, line2, effect);
  } finally {
    client.release();
  }

  for (const [kind, actionId, assetId] of [
    ['inspectTech1', created.inspectTech1, asset1],
    ['inspectTech2', created.inspectTech2, asset2],
    ['repairTech1', created.repairTech1, asset3],
    ['deliverTech1', created.deliverTech1, null],
    ['deliverWh1', created.deliverWh1, null],
    ['deliverWh2', created.deliverWh2, null],
  ] as const) {
    const id = randomUUID();
    await pool.query(
      `INSERT INTO evidence.evidence_item (org_id, id, kind, step, status, rental_id, action_id, asset_id, storage_key, content_type, size_bytes_declared, sha256_declared, captured_at, captured_by, upload_expires_at, command_id)
       VALUES ($1, $2, 'photo', 'inspection', 'uploading', $3, $4, $5, $6, 'image/jpeg', 1000, decode($7, 'hex'), now(), $8, now() + interval '1 hour', gen_random_uuid())`,
      [org, id, rental, actionId, assetId, `org/${org}/evidence/${id}/${m.storageKeyTag}-${kind}.jpg`, sha(`evidence-${id}`), owner],
    );
  }

  for (const revoked of [false, true]) {
    await pool.query(
      `INSERT INTO links.secure_link (org_id, link_ref, token_hash, purpose, resource_key, scope, expires_at, revoked_at, revoke_reason, issued_by, command_id)
       VALUES ($1, $2, decode($3, 'hex'), 'handover_ack', $4, '{"scope_marker": true}'::jsonb, now() + interval '1 day', CASE WHEN $5::boolean THEN now() END, CASE WHEN $5::boolean THEN 'manual' END, $6, gen_random_uuid())`,
      [org, `${m.linkRef}${revoked ? '-R' : ''}`, revoked ? sha(`link-revoked-${m.linkRef}`) : m.linkTokenHash, `resource-${m.linkRef}${revoked ? '-R' : ''}`, revoked, owner],
    );
  }
  return { org, actions: created };
}

export const expectedSlice2: Record<Role, Record<Slice2Table, number>> = {
  owner: { customer: 1, customer_address: 2, recipient: 2, contact_version: 4, contact_event: 7, rental: 1, rental_line: 3, reservation: 3, smart_action: 6, smart_action_line: 3, action_event: 6, action_note: 6, evidence_item: 6 },
  operations: { customer: 1, customer_address: 2, recipient: 2, contact_version: 4, contact_event: 7, rental: 1, rental_line: 3, reservation: 3, smart_action: 6, smart_action_line: 3, action_event: 6, action_note: 6, evidence_item: 6 },
  warehouse: { customer: 0, customer_address: 1, recipient: 1, contact_version: 0, contact_event: 0, rental: 1, rental_line: 3, reservation: 3, smart_action: 1, smart_action_line: 1, action_event: 1, action_note: 1, evidence_item: 1 },
  technician: { customer: 0, customer_address: 0, recipient: 0, contact_version: 0, contact_event: 0, rental: 0, rental_line: 0, reservation: 0, smart_action: 1, smart_action_line: 0, action_event: 1, action_note: 1, evidence_item: 1 },
};
