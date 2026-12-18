import { TERMS_V1 } from '@gearlivo/domain';
import pg from 'pg';
import { urls } from './config.ts';

async function withAdmin<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: urls.adminDatabase });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

// No sender relays invite emails yet (platform.outbox topic member.invite.email, NTF-016), so the "emailed link" is read from the row the command wrote.
export async function inviteUrlFor(email: string, timeoutMs = 10_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const found = await withAdmin((client) =>
      client.query<{ url: string }>(`SELECT payload->>'inviteUrl' AS url FROM platform.outbox WHERE topic = 'member.invite.email' AND payload->>'to' = $1 ORDER BY created_at DESC LIMIT 1`, [email]),
    );
    const url = found.rows[0]?.url;
    if (url !== undefined) return url;
    if (Date.now() > deadline) throw new Error(`No invite email row for ${email}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

export async function expireInvite(email: string): Promise<void> {
  await withAdmin((client) => client.query(`UPDATE identity.invite SET expires_at = now() - interval '1 day' WHERE email = $1 AND accepted_at IS NULL AND revoked_at IS NULL`, [email]));
}

// --- counter (S2-T18) ---
// The counter flows start from a reserved rental and an executing action. Creating those through the rentals and actions screens is another task, so the rows are written the way the
// API handover harness writes them (apps/api/test/support/handover-harness.ts), as the superuser, for the owner of an e2e workspace.
export interface CounterRental {
  readonly orgId: string;
  readonly ownerId: string;
  readonly rentalId: string;
  readonly lineId: string;
  readonly assetId: string;
  readonly serial: string;
  readonly businessId: string;
}

async function oneId(client: pg.Client, text: string, values: unknown[]): Promise<string> {
  const id = (await client.query<{ id: string }>(text, values)).rows[0]?.id;
  if (id === undefined) throw new Error(`no row for ${text}`);
  return id;
}

async function startAction(client: pg.Client, input: { orgId: string; ownerId: string; type: 'DELIVER' | 'RETURN'; rentalId: string; lineId: string }): Promise<string> {
  const reason = input.type === 'DELIVER' ? 'reserved_rental' : 'active_rental';
  await client.query('BEGIN');
  const actionId = await oneId(
    client,
    `INSERT INTO actions.smart_action (org_id, type, state, origin, rental_id, approval_reason, proposed_by) VALUES ($1, $2, 'approved', 'operator', $3, $4, $5) RETURNING id`,
    [input.orgId, input.type, input.rentalId, reason, input.ownerId],
  );
  await client.query(`INSERT INTO actions.smart_action_line (org_id, action_id, rental_id, rental_line_id) VALUES ($1, $2, $3, $4)`, [input.orgId, actionId, input.rentalId, input.lineId]);
  await client.query(`UPDATE actions.smart_action SET state = 'assigned', assignee_id = $3, due_at = now() + interval '1 day' WHERE org_id = $1 AND id = $2`, [input.orgId, actionId, input.ownerId]);
  await client.query(`UPDATE actions.smart_action SET state = 'executing' WHERE org_id = $1 AND id = $2`, [input.orgId, actionId]);
  await client.query('COMMIT');
  return actionId;
}

export async function seedCounterRental(orgName: string, ownerEmail: string): Promise<CounterRental & { readonly actionId: string }> {
  return withAdmin(async (client) => {
    const orgId = await oneId(client, `SELECT org_id AS id FROM identity.organization WHERE name = $1`, [orgName]);
    const ownerId = await oneId(client, `SELECT user_id AS id FROM identity.member WHERE org_id = $1 AND email = $2`, [orgId, ownerEmail]);
    const suffix = Math.floor(Math.random() * 90_000) + 10_000;
    const serial = `E2E-${String(suffix)}`;
    const businessId = `GL-${String(800_000 + suffix)}`;
    const customerId = await oneId(client, `INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, 'Northwind Tech', $2, $3) RETURNING id`, [orgId, `northwind tech ${String(suffix)}`, ownerId]);
    const recipientId = await oneId(client, `INSERT INTO customers.recipient (org_id, customer_id, display_name, created_by) VALUES ($1, $2, 'Riya Sharma', $3) RETURNING id`, [orgId, customerId, ownerId]);
    const modelId = await oneId(
      client,
      `INSERT INTO catalog.model (org_id, category, make, name, name_key, required_accessories) VALUES ($1, 'laptop', 'Dell', $2, $3, $4::jsonb) RETURNING id`,
      [orgId, `Counter ${String(suffix)}`, `dell|counter ${String(suffix)}`, JSON.stringify([{ name: 'Charger 65W', quantity: 1 }])],
    );
    const rentalId = await oneId(
      client,
      `INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, terms_version, created_by) VALUES ($1, $2, 'reserved', 'daily', '2029-01-01', '2029-01-05', $3, $4) RETURNING id`,
      [orgId, customerId, TERMS_V1.version, ownerId],
    );
    const assetId = await oneId(
      client,
      `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source) VALUES ($1, $2, $3, $4, $5, $6, 'available', 'A', 'catalog') RETURNING id`,
      [orgId, modelId, businessId, String(6_000_000_000 + suffix), serial, serial.replaceAll('-', '')],
    );
    await client.query(`INSERT INTO catalog.movement (org_id, asset_id, to_custody_type, method, actor_id, command_id) VALUES ($1, $2, 'stock_location', 'system', $3, gen_random_uuid())`, [orgId, assetId, ownerId]);
    const lineId = await oneId(
      client,
      `INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on, line_no) VALUES ($1, $2, $3, $4, '2029-01-01', '2029-01-05', 0) RETURNING id`,
      [orgId, rentalId, assetId, recipientId],
    );
    await client.query(`INSERT INTO rental.reservation (org_id, rental_id, rental_line_id, asset_id, start_on, end_on, created_by) VALUES ($1, $2, $3, $4, '2029-01-01', '2029-01-05', $5)`, [orgId, rentalId, lineId, assetId, ownerId]);
    const actionId = await startAction(client, { orgId, ownerId, type: 'DELIVER', rentalId, lineId });
    return { orgId, ownerId, rentalId, lineId, assetId, serial, businessId, actionId };
  });
}

// After the handover the rental is active and the unit is out; the return action is what the "Receive return" button of the rentals screen would have proposed.
export async function seedReturnAction(rental: CounterRental): Promise<string> {
  return withAdmin((client) => startAction(client, { orgId: rental.orgId, ownerId: rental.ownerId, type: 'RETURN', rentalId: rental.rentalId, lineId: rental.lineId }));
}

// No worker runs in the e2e stack, so the verification code (CUR-016) is read from the outbox row the command wrote, before a relay would strip it.
export async function verificationCodeFor(email: string, timeoutMs = 20_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const found = await withAdmin((client) =>
      client.query<{ code: string | null }>(`SELECT payload->>'code' AS code FROM platform.outbox WHERE topic = 'contact.verification.email' AND payload->>'to' = $1 ORDER BY created_at DESC LIMIT 1`, [email]),
    );
    const code = found.rows[0]?.code;
    if (code !== undefined && code !== null) return code;
    if (Date.now() > deadline) throw new Error(`No verification code row for ${email}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

// --- rentals (S2-T16) ---
// No customer screen exists yet in this web build (the customers routes belong to another task), so a test customer and one recipient are written as rows, the way an import would.
export async function seedCustomer(orgName: string, legalName: string, recipientName: string): Promise<void> {
  await withAdmin(async (client) => {
    const org = await client.query<{ id: string }>('SELECT org_id AS id FROM identity.organization WHERE name = $1 ORDER BY created_at DESC LIMIT 1', [orgName]);
    const orgId = org.rows[0]?.id;
    if (orgId === undefined) throw new Error(`No organization named ${orgName}`);
    const actor = await client.query<{ user_id: string }>('SELECT user_id FROM identity.member WHERE org_id = $1 LIMIT 1', [orgId]);
    const createdBy = actor.rows[0]?.user_id;
    if (createdBy === undefined) throw new Error(`No member in ${orgName}`);
    const customer = await client.query<{ id: string }>(
      'INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, $2, lower($2), $3) RETURNING id',
      [orgId, legalName, createdBy],
    );
    await client.query('INSERT INTO customers.recipient (org_id, customer_id, display_name, created_by) VALUES ($1, $2, $3, $4)', [orgId, customer.rows[0]?.id, recipientName, createdBy]);
  });
}
