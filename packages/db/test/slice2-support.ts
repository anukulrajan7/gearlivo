import type pg from 'pg';

export const actor = '00000000-0000-4000-8000-0000000000c3';

export interface World {
  org: string;
  customer: string;
  address: string;
  recipient: string;
  contactVersion: string;
  model: string;
  asset: string;
  rental: string;
  line: string;
  action: string;
  event: string;
  ledger: string;
  discrepancy: string;
  adjustment: string;
}

async function one(db: pg.Pool, sql: string, values: unknown[]): Promise<string> {
  const { rows } = await db.query<{ id: string }>(sql, values);
  const id = rows[0]?.id;
  if (id === undefined) throw new Error(`no row returned for ${sql}`);
  return id;
}

let unitCounter = 0;

export async function newUnit(db: pg.Pool, org: string, model: string): Promise<string> {
  unitCounter += 1;
  const n = unitCounter;
  return one(
    db,
    `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
     VALUES ($1, $2, $3, $4, $5, $6, 'available', 'A', 'catalog') RETURNING id`,
    [org, model, `GL-${String(900000 + n)}`, String(7000000000 + n), `WSER-${String(n)}-${org.slice(-2)}`, `WSER${String(n)}${org.slice(-2)}`],
  );
}

export async function newLine(db: pg.Pool, ids: { org: string; rental: string; recipient: string }, asset: string, start: string, end: string): Promise<string> {
  return one(
    db,
    `INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [ids.org, ids.rental, asset, ids.recipient, start, end],
  );
}

export async function buildWorld(db: pg.Pool, org: string): Promise<World> {
  const customer = await one(db, `INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, 'World Co', 'world co', $2) RETURNING id`, [org, actor]);
  const address = await one(
    db,
    `INSERT INTO customers.customer_address (org_id, customer_id, label, lines, city, state, pin) VALUES ($1, $2, 'HQ', '1 Main Rd', 'Hyderabad', 'Telangana', '500001') RETURNING id`,
    [org, customer],
  );
  const recipient = await one(db, `INSERT INTO customers.recipient (org_id, customer_id, created_by) VALUES ($1, $2, $3) RETURNING id`, [org, customer, actor]);
  const contactVersion = await one(
    db,
    `INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, proposed_by, command_id) VALUES ($1, 'recipient', $2, 'Rita', 'rita@example.test', $3, gen_random_uuid()) RETURNING id`,
    [org, recipient, actor],
  );
  const model = await one(
    db,
    `INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, 'laptop', 'Dell', 'World Latitude', 'dell|world latitude') RETURNING id`,
    [org],
  );
  const asset = await newUnit(db, org, model);
  const rental = await one(
    db,
    `INSERT INTO rental.rental (org_id, customer_id, rate_basis, start_on, end_on, created_by) VALUES ($1, $2, 'daily', '2029-01-01', '2029-01-05', $3) RETURNING id`,
    [org, customer, actor],
  );
  const line = await newLine(db, { org, rental, recipient }, asset, '2029-01-01', '2029-01-05');
  const action = await one(
    db,
    `INSERT INTO actions.smart_action (org_id, type, state, origin, asset_id, rental_id, proposed_by) VALUES ($1, 'INSPECT', 'proposed', 'operator', $2, $3, $4) RETURNING id`,
    [org, asset, rental, actor],
  );
  const event = await one(
    db,
    `INSERT INTO actions.action_event (org_id, action_id, kind, actor_type, actor_id, command_id) VALUES ($1, $2, 'proposed', 'user', $3, gen_random_uuid()) RETURNING id`,
    [org, action, actor],
  );
  const ledger = await one(
    db,
    `INSERT INTO finance.ledger_entry (org_id, type, amount_paise, customer_id, rental_id, rental_line_id, actor_id, command_id)
     VALUES ($1, 'deposit_held', 500000, $2, $3, $4, $5, gen_random_uuid()) RETURNING id`,
    [org, customer, rental, line, actor],
  );
  const discrepancy = await one(
    db,
    `INSERT INTO rental.discrepancy (org_id, kind, rental_id, rental_line_id, asset_id, action_id, source_command_type, actor_id, command_id)
     VALUES ($1, 'custody_fact_rejected', $2, $3, $4, $5, 'handover.acknowledgeOnDevice', $6, gen_random_uuid()) RETURNING id`,
    [org, rental, line, asset, action, actor],
  );
  const adjustment = await one(
    db,
    `INSERT INTO finance.deposit_adjustment (org_id, rental_id, rental_line_id, amount_paise, reason_code, discrepancy_id, proposed_by, command_id)
     VALUES ($1, $2, $3, 1000, 'missing_charger', $5, $4, gen_random_uuid()) RETURNING id`,
    [org, rental, line, actor, discrepancy],
  );
  return { org, customer, address, recipient, contactVersion, model, asset, rental, line, action, event, ledger, discrepancy, adjustment };
}

export interface Seed {
  sql: string;
  values: unknown[];
}

const day = (n: number, offset = 0): string => {
  const base = Date.UTC(2030, 0, 1) + (n * 10 + offset) * 86_400_000;
  return new Date(base).toISOString().slice(0, 10);
};

const hash32 = (org: string, n: number): string => `decode(md5('${org}-${String(n)}-a') || md5('${org}-${String(n)}-b'), 'hex')`;

export const seeds: Record<string, (org: string, n: number, w: World) => Seed> = {
  'customers.customer': (org, n) => ({
    sql: `INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, $2, $3, $4)`,
    values: [org, `Seed Co ${String(n)}`, `seed co ${String(n)}`, actor],
  }),
  'customers.customer_address': (org, _n, w) => ({
    sql: `INSERT INTO customers.customer_address (org_id, customer_id, label, lines, city, state, pin) VALUES ($1, $2, 'Depot', '2 Side St', 'Pune', 'Maharashtra', '411001')`,
    values: [org, w.customer],
  }),
  'customers.recipient': (org, _n, w) => ({
    sql: `INSERT INTO customers.recipient (org_id, customer_id, created_by) VALUES ($1, $2, $3)`,
    values: [org, w.customer, actor],
  }),
  'customers.contact_version': (org, n, w) => ({
    sql: `INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, proposed_by, command_id) VALUES ($1, 'recipient', $2, $3, 'x@example.test', $4, gen_random_uuid())`,
    values: [org, w.recipient, `Name ${String(n)}`, actor],
  }),
  'customers.contact_event': (org, n, w) => ({
    sql: `INSERT INTO customers.contact_event (org_id, contact_version_id, kind) VALUES ($1, $2, $3)`,
    values: [org, w.contactVersion, ['proposed', 'verified', 'superseded', 'cancelled', 'expired', 'erased'][n % 6]],
  }),
  // --- customers (S2-T1) ---
  'customers.verification_code': (org, n, w) => ({
    sql: `INSERT INTO customers.verification_code (org_id, contact_version_id, salt, code_hash, issued_at, expires_at, used_at, command_id)
          VALUES ($1, $2, 'salt', md5($3) || md5($3), now(), now() + interval '10 minutes', now(), gen_random_uuid())`,
    values: [org, w.contactVersion, `code-${String(n)}`],
  }),
  'rental.rental': (org, _n, w) => ({
    sql: `INSERT INTO rental.rental (org_id, customer_id, rate_basis, start_on, end_on, created_by) VALUES ($1, $2, 'daily', '2029-02-01', '2029-02-03', $3)`,
    values: [org, w.customer, actor],
  }),
  'rental.rental_line': (org, _n, w) => ({
    sql: `INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on) VALUES ($1, $2, $3, $4, '2029-02-01', '2029-02-03')`,
    values: [org, w.rental, w.asset, w.recipient],
  }),
  'rental.reservation': (org, n, w) => ({
    sql: `INSERT INTO rental.reservation (org_id, rental_id, rental_line_id, asset_id, start_on, end_on, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    values: [org, w.rental, w.line, w.asset, day(n), day(n, 3), actor],
  }),
  // --- contract PDF (S2-T10) ---
  'rental.contract_document': (org, n, w) => ({
    sql: `WITH k AS (SELECT 'terms-seed-' || $3::text AS v)
          INSERT INTO rental.contract_document (org_id, rental_id, terms_version, storage_key, sha256, snapshot_hash, byte_size)
          SELECT $1::uuid, $2::uuid, v, 'org/' || $1::text || '/contracts/' || $2::text || '/' || v || '.pdf', ${hash32(org, n)}, ${hash32(org, n + 1)}, 1000 FROM k`,
    values: [org, w.rental, String(n)],
  }),
  'rental.cancellation_proposal': (org, _n, w) => ({
    sql: `INSERT INTO rental.cancellation_proposal (org_id, rental_id, proposed_by, command_id) VALUES ($1, $2, $3, gen_random_uuid())`,
    values: [org, w.rental, actor],
  }),
  'rental.cancellation_decision': (org, _n, w) => ({
    sql: `WITH p AS (
            INSERT INTO rental.cancellation_proposal (org_id, rental_id, proposed_by, command_id) VALUES ($1, $2, $3, gen_random_uuid()) RETURNING id
          )
          INSERT INTO rental.cancellation_decision (org_id, proposal_id, decision, decided_by, command_id) SELECT $1, id, 'approved', $3, gen_random_uuid() FROM p`,
    values: [org, w.rental, actor],
  }),
  // --- handover (S2-T7) ---
  'rental.handover_scan': (org, n, w) => ({
    sql: `INSERT INTO rental.handover_scan (org_id, action_id, rental_line_id, asset_id, serial_entered, method, actor_id, command_id) VALUES ($1, $2, $3, $4, $5, 'scan', $6, gen_random_uuid())`,
    values: [org, w.action, w.line, w.asset, `SER-${String(n)}`, actor],
  }),
  'rental.handover_scan_removal': (org, _n, w) => ({
    sql: `WITH s AS (
            INSERT INTO rental.handover_scan (org_id, action_id, rental_line_id, asset_id, serial_entered, method, actor_id, command_id) VALUES ($1, $2, $3, $4, 'SER-R', 'scan', $5, gen_random_uuid()) RETURNING id
          )
          INSERT INTO rental.handover_scan_removal (org_id, scan_id, action_id, rental_line_id, actor_id, command_id) SELECT $1, id, $2, $3, $5, gen_random_uuid() FROM s`,
    values: [org, w.action, w.line, w.asset, actor],
  }),
  'rental.handover_accessory': (org, n, w) => ({
    sql: `INSERT INTO rental.handover_accessory (org_id, action_id, rental_line_id, item_name, answer, actor_id, command_id) VALUES ($1, $2, $3, $4, 'packed', $5, gen_random_uuid())`,
    values: [org, w.action, w.line, `charger ${String(n)}`, actor],
  }),
  'rental.handover_waiver': (org, _n, w) => ({
    sql: `INSERT INTO rental.handover_waiver (org_id, action_id, rental_line_id, item_name, reason, actor_id, command_id) VALUES ($1, $2, $3, 'charger', 'Customer has their own', $4, gen_random_uuid())`,
    values: [org, w.action, w.line, actor],
  }),
  'rental.handover_ack': (org, n, w) => ({
    sql: `WITH l AS (
            INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on) VALUES ($1, $2, $3, $4, '2029-04-01', '2029-04-03') RETURNING id
          ), m AS (
            INSERT INTO catalog.movement (org_id, asset_id, from_custody_type, to_custody_type, to_custody_ref, method, actor_id, command_id) VALUES ($1, $3, 'stock_location', 'recipient', $4, 'signature', $6, gen_random_uuid()) RETURNING id
          )
          INSERT INTO rental.handover_ack (org_id, action_id, rental_id, rental_line_id, asset_id, recipient_id, movement_id, method, signer_name, typed_confirmed, terms_version, actor_type, actor_id, command_id)
          SELECT $1, $5, $2, l.id, $3, $4, m.id, 'signature', $7, true, 'terms-seed', 'user', $6, gen_random_uuid() FROM l, m`,
    values: [org, w.rental, w.asset, w.recipient, w.action, actor, `Signer ${String(n)}`],
  }),
  // --- return and inspection (S2-T8) ---
  'rental.return_scan': (org, n, w) => ({
    sql: `WITH l AS (
            INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on) VALUES ($1, $2, $3, $4, '2029-05-01', '2029-05-03') RETURNING id
          ), m AS (
            INSERT INTO catalog.movement (org_id, asset_id, from_custody_type, to_custody_type, method, actor_id, command_id) VALUES ($1, $3, 'recipient', 'stock_location', 'scan', $6, gen_random_uuid()) RETURNING id
          )
          INSERT INTO rental.return_scan (org_id, action_id, rental_id, rental_line_id, asset_id, movement_id, serial_entered, method, actor_id, command_id, returned_at, returned_on)
          SELECT $1, $5, $2, l.id, $3, m.id, $7, 'scan', $6, gen_random_uuid(), now() - interval '1 second', '2029-05-03' FROM l, m`,
    values: [org, w.rental, w.asset, w.recipient, w.action, actor, `SER-${String(n)}`],
  }),
  'rental.inspection': (org, _n, w) => ({
    sql: `INSERT INTO rental.inspection (org_id, action_id, asset_id, grade, outcome, actor_id, command_id) VALUES ($1, $2, $3, 'B', 'ready', $4, gen_random_uuid())`,
    values: [org, w.action, w.asset, actor],
  }),
  'rental.inspection_check': (org, _n, w) => ({
    sql: `WITH a AS (
            INSERT INTO actions.smart_action (org_id, type, state, origin, rental_id, proposed_by) VALUES ($1, 'INSPECT', 'proposed', 'operator', $2, $4) RETURNING id
          ), i AS (
            INSERT INTO rental.inspection (org_id, action_id, asset_id, grade, outcome, actor_id, command_id) SELECT $1, id, $3, 'B', 'ready', $4, gen_random_uuid() FROM a RETURNING id
          )
          INSERT INTO rental.inspection_check (org_id, inspection_id, check_key, result) SELECT $1, id, 'powers_on', 'pass' FROM i`,
    values: [org, w.rental, w.asset, actor],
  }),
  'rental.inspection_finding': (org, _n, w) => ({
    sql: `WITH a AS (
            INSERT INTO actions.smart_action (org_id, type, state, origin, rental_id, proposed_by) VALUES ($1, 'INSPECT', 'proposed', 'operator', $2, $4) RETURNING id
          ), i AS (
            INSERT INTO rental.inspection (org_id, action_id, asset_id, grade, outcome, actor_id, command_id) SELECT $1, id, $3, 'C', 'needs_repair', $4, gen_random_uuid() FROM a RETURNING id
          ), c AS (
            INSERT INTO rental.inspection_check (org_id, inspection_id, check_key, result) SELECT $1, id, 'display', 'fail' FROM i RETURNING inspection_id
          )
          INSERT INTO rental.inspection_finding (org_id, inspection_id, check_key, finding_type) SELECT $1, inspection_id, 'display', 'screen_damage' FROM c`,
    values: [org, w.rental, w.asset, actor],
  }),
  'rental.discrepancy_resolution': (org, _n, w) => ({
    sql: `INSERT INTO rental.discrepancy_resolution (org_id, discrepancy_id, resolution, resolved_by, command_id) VALUES ($1, $2, 'found', $3, gen_random_uuid())`,
    values: [org, w.discrepancy, actor],
  }),
  'rental.discrepancy': (org, _n, w) => ({
    sql: `INSERT INTO rental.discrepancy (org_id, kind, rental_id, rental_line_id, asset_id, action_id, source_command_type, actor_id, command_id)
          VALUES ($1, 'custody_fact_rejected', $2, $3, $4, $5, 'handover.acknowledgeOnDevice', $6, gen_random_uuid())`,
    values: [org, w.rental, w.line, w.asset, w.action, actor],
  }),
  'actions.smart_action': (org, _n, w) => ({
    sql: `INSERT INTO actions.smart_action (org_id, type, state, origin, rental_id, proposed_by) VALUES ($1, 'INSPECT', 'proposed', 'operator', $2, $3)`,
    values: [org, w.rental, actor],
  }),
  'actions.smart_action_line': (org, _n, w) => ({
    sql: `WITH l AS (
            INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on) VALUES ($1, $2, $3, $4, '2029-03-01', '2029-03-03') RETURNING id
          )
          INSERT INTO actions.smart_action_line (org_id, action_id, rental_id, rental_line_id) SELECT $1, $5::uuid, $2::uuid, id FROM l`,
    values: [org, w.rental, w.asset, w.recipient, w.action],
  }),
  'actions.action_event': (org, _n, w) => ({
    sql: `INSERT INTO actions.action_event (org_id, action_id, kind, actor_type, command_id) VALUES ($1, $2, 'auto_approved', 'system', gen_random_uuid())`,
    values: [org, w.action],
  }),
  'actions.action_note': (org, _n, w) => ({
    sql: `WITH e AS (
            INSERT INTO actions.action_event (org_id, action_id, kind, actor_type, command_id) VALUES ($1, $2, 'effect_recorded', 'system', gen_random_uuid()) RETURNING id
          )
          INSERT INTO actions.action_note (org_id, event_id, author_id, body) SELECT $1, id, $3, 'checked the screen' FROM e`,
    values: [org, w.action, actor],
  }),
  'finance.price_policy': (org, n, w) => ({
    sql: `INSERT INTO finance.price_policy (org_id, model_id, rate_basis, rate_paise, effective_from, effective_to, created_by) VALUES ($1, $2, 'daily', 10000, $3, $4, $5)`,
    values: [org, w.model, day(n), day(n, 5), actor],
  }),
  'finance.ledger_entry': (org, _n, w) => ({
    sql: `INSERT INTO finance.ledger_entry (org_id, type, amount_paise, customer_id, payment_method, actor_id, command_id) VALUES ($1, 'payment_recorded', 100, $2, 'upi', $3, gen_random_uuid())`,
    values: [org, w.customer, actor],
  }),
  // --- rental-finance (S2-T2) ---
  'finance.charge': (org, _n, w) => ({
    sql: `INSERT INTO finance.charge (org_id, rental_id, customer_id, kind, amount_paise, effective_from, state, proposed_by, command_id)
          VALUES ($1, $2, $3, 'service', 100, '2029-01-01', 'proposed', $4, gen_random_uuid())`,
    values: [org, w.rental, w.customer, actor],
  }),
  // --- draft invoices (S3-T2) ---
  'finance.invoice_counter': (org, _n, _w) => ({ sql: `INSERT INTO finance.invoice_counter (org_id, last_number) VALUES ($1, 1)`, values: [org] }),
  'finance.invoice_draft': (org, n, w) => ({
    sql: `INSERT INTO finance.invoice_draft (org_id, prefix, number, customer_id, rental_id, issued_on, snapshot, total_paise, created_by, command_id)
          VALUES ($1, 'INV', $5, $2, $3, '2029-01-01', '{}', 100, $4, gen_random_uuid())`,
    values: [org, w.customer, w.rental, actor, 1000 + n],
  }),
  'finance.invoice_draft_line': (org, n, w) => ({
    sql: `WITH d AS (
            INSERT INTO finance.invoice_draft (org_id, prefix, number, customer_id, rental_id, issued_on, snapshot, total_paise, created_by, command_id)
            VALUES ($1, 'INV', $5, $2, $3, '2029-01-01', '{}', 100, $4, gen_random_uuid()) RETURNING id
          ), c AS (
            INSERT INTO finance.charge (org_id, rental_id, customer_id, kind, amount_paise, effective_from, state, proposed_by, command_id)
            VALUES ($1, $3, $2, 'service', 100, '2029-01-01', 'proposed', $4, gen_random_uuid()) RETURNING id
          )
          INSERT INTO finance.invoice_draft_line (org_id, invoice_id, position, charge_id, amount_paise, snapshot) SELECT $1, d.id, 1, c.id, 100, '{}' FROM d, c`,
    values: [org, w.customer, w.rental, actor, 2000 + n],
  }),
  'finance.invoice_document': (org, n, w) => ({
    sql: `WITH d AS (
            INSERT INTO finance.invoice_draft (org_id, prefix, number, customer_id, rental_id, issued_on, snapshot, total_paise, created_by, command_id)
            VALUES ($1::uuid, 'INV', $5, $2, $3, '2029-01-01', '{}', 100, $4, gen_random_uuid()) RETURNING id
          )
          INSERT INTO finance.invoice_document (org_id, invoice_id, locale, template_version, legal_text_version, storage_key, sha256, byte_size)
          SELECT $1::uuid, id, 'en-IN', 't-1', 'l-1', 'org/' || $1::text || '/invoices/' || id::text || '/en-IN/t-1_l-1.pdf', ${hash32(org, n)}, 1000 FROM d`,
    values: [org, w.customer, w.rental, actor, 3000 + n],
  }),
  'finance.deposit_adjustment': (org, _n, w) => ({
    sql: `INSERT INTO finance.deposit_adjustment (org_id, rental_id, rental_line_id, amount_paise, reason_code, discrepancy_id, proposed_by, command_id)
          VALUES ($1, $2, $3, 100, 'scratch', $5, $4, gen_random_uuid())`,
    values: [org, w.rental, w.line, actor, w.discrepancy],
  }),
  'finance.deposit_adjustment_decision': (org, _n, w) => ({
    sql: `WITH a AS (
            INSERT INTO finance.deposit_adjustment (org_id, rental_id, rental_line_id, amount_paise, reason_code, discrepancy_id, proposed_by, command_id)
            VALUES ($1, $2, $3, 100, 'scratch', $5, $4, gen_random_uuid()) RETURNING id
          )
          INSERT INTO finance.deposit_adjustment_decision (org_id, adjustment_id, decision, decided_by, reason_code, command_id) SELECT $1, id, 'rejected', $4, 'wrong_amount', gen_random_uuid() FROM a`,
    values: [org, w.rental, w.line, actor, w.discrepancy],
  }),
  'links.secure_link': (org, n) => ({
    sql: `INSERT INTO links.secure_link (org_id, link_ref, token_hash, purpose, resource_key, scope, expires_at, issued_by, command_id)
          VALUES ($1, $2, ${hash32(org, n)}, 'handover_ack', $3, '{}'::jsonb, now() + interval '1 day', $4, gen_random_uuid())`,
    values: [org, `ref-${String(n)}`, `res-${String(n)}`, actor],
  }),
  // --- secure-links (S2-T3) ---
  'links.link_otp': (org, n) => ({
    sql: `WITH l AS (
            INSERT INTO links.secure_link (org_id, link_ref, token_hash, purpose, resource_key, scope, expires_at, issued_by, command_id)
            VALUES ($1, $2, ${hash32(org, n + 1000)}, 'handover_ack', $3, '{}'::jsonb, now() + interval '1 day', $4, gen_random_uuid()) RETURNING id
          )
          INSERT INTO links.link_otp (org_id, link_id, contact_version_id, code_hash, expires_at) SELECT $1, id, gen_random_uuid(), ${hash32(org, n + 2000)}, now() + interval '10 minutes' FROM l`,
    values: [org, `otp-ref-${String(n)}`, `otp-res-${String(n)}`, actor],
  }),
  'links.link_grant': (org, n) => ({
    sql: `WITH l AS (
            INSERT INTO links.secure_link (org_id, link_ref, token_hash, purpose, resource_key, scope, expires_at, issued_by, command_id)
            VALUES ($1, $2, ${hash32(org, n + 3000)}, 'handover_ack', $3, '{}'::jsonb, now() + interval '1 day', $4, gen_random_uuid()) RETURNING id
          )
          INSERT INTO links.link_grant (org_id, link_id, contact_version_id, grant_hash, expires_at) SELECT $1, id, gen_random_uuid(), ${hash32(org, n + 4000)}, now() + interval '15 minutes' FROM l`,
    values: [org, `grant-ref-${String(n)}`, `grant-res-${String(n)}`, actor],
  }),
  'links.link_audit': (org, n) => ({
    sql: `WITH l AS (
            INSERT INTO links.secure_link (org_id, link_ref, token_hash, purpose, resource_key, scope, expires_at, issued_by, command_id)
            VALUES ($1, $2, ${hash32(org, n + 5000)}, 'handover_ack', $3, '{}'::jsonb, now() + interval '1 day', $4, gen_random_uuid()) RETURNING id
          )
          INSERT INTO links.link_audit (org_id, link_id, link_ref, kind, actor_kind, actor_id) SELECT $1, id, $2, 'issued', 'user', $4 FROM l`,
    values: [org, `audit-ref-${String(n)}`, `audit-res-${String(n)}`, actor],
  }),
  'evidence.evidence_item': (org, n, w) => ({
    sql: `WITH i AS (SELECT gen_random_uuid() AS id)
          INSERT INTO evidence.evidence_item (org_id, id, kind, step, rental_id, storage_key, content_type, size_bytes_declared, sha256_declared, captured_at, captured_by, upload_expires_at, command_id)
          SELECT $1::uuid, id, 'photo', 'handover', $2::uuid, 'org/' || $1::text || '/evidence/' || id::text || '/photo.jpg', 'image/jpeg', 1000, ${hash32(org, n)}, now(), $3::uuid, now() + interval '1 day', gen_random_uuid() FROM i`,
    values: [org, w.rental, actor],
  }),
};

export const newSchemas = ['customers', 'rental', 'actions', 'finance', 'links', 'evidence'] as const;

export const appendOnlyTables = [
  'customers.contact_version',
  'customers.contact_event',
  'actions.action_event',
  'actions.action_note',
  'finance.ledger_entry',
  'finance.deposit_adjustment',
  'finance.deposit_adjustment_decision',
  'finance.invoice_draft',
  'finance.invoice_draft_line',
  'finance.invoice_document',
  'rental.cancellation_proposal',
  'rental.cancellation_decision',
  'links.link_audit',
  'rental.contract_document',
  'rental.handover_scan',
  'rental.handover_scan_removal',
  'rental.handover_accessory',
  'rental.handover_waiver',
  'rental.handover_ack',
  'rental.return_scan',
  'rental.inspection',
  'rental.inspection_check',
  'rental.inspection_finding',
  'rental.discrepancy',
  'rental.discrepancy_resolution',
] as const;
