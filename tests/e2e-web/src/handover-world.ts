import { randomUUID } from 'node:crypto';
import type { BrowserContext } from '@playwright/test';
import pg from 'pg';
import { payloadHash } from '@gearlivo/domain';
import { urls } from './config.ts';

// --- link (S2-T19) ---
// The "API harness": a staff session sends real commands to the API (propose, start, scan, accessories, issue link). The few rows that other screens
// create in the product but no web page does yet (customer, recipient with a verified email, a reserved rental, a stored photo) are written as the superuser.

export interface StaffApi {
  readonly orgId: string;
  readonly userId: string;
  send(type: string, payload: Record<string, unknown>): Promise<Record<string, unknown>>;
}

interface Claims {
  readonly sub: string;
  readonly org_id: string;
}

function claimsOf(jwt: string): Claims {
  const part = jwt.split('.')[1];
  if (part === undefined) throw new Error('The access token has no payload');
  return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Claims;
}

// The session cookie of the browser context buys a short access token, the same way the page's SDK does.
export async function staffApi(context: BrowserContext): Promise<StaffApi> {
  const exchanged = await context.request.post(`${urls.api}/auth/token`, { headers: { origin: urls.web } });
  if (!exchanged.ok()) throw new Error(`/auth/token answered ${String(exchanged.status())}`);
  const token = ((await exchanged.json()) as { token: string }).token;
  const claims = claimsOf(token);
  return {
    orgId: claims.org_id,
    userId: claims.sub,
    async send(type, payload) {
      const response = await context.request.post(`${urls.api}/v1/commands/batch`, {
        headers: { authorization: `Bearer ${token}` },
        data: {
          commands: [
            {
              command_id: randomUUID(),
              org_id: claims.org_id,
              actor_id: claims.sub,
              device_id: 'e2e-device',
              type,
              schema_version: 1,
              payload,
              payload_hash: payloadHash(payload),
              client_created_at: new Date().toISOString(),
            },
          ],
        },
      });
      const body = (await response.json()) as { results?: { status: string; result?: Record<string, unknown>; problem?: { code: string; detail?: string } }[] };
      const first = body.results?.[0];
      if (first?.status !== 'synced' || first.result === undefined) throw new Error(`${type} was rejected: ${first?.problem?.code ?? String(response.status())} ${first?.problem?.detail ?? ''}`);
      return first.result;
    },
  };
}

async function asAdmin<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: urls.adminDatabase });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

export interface ReservedRental {
  readonly rentalId: string;
  readonly lineId: string;
  readonly assetId: string;
  readonly serial: string;
  readonly recipientEmail: string;
}

async function oneId(client: pg.Client, text: string, values: unknown[]): Promise<string> {
  const id = (await client.query<{ id: string }>(text, values)).rows[0]?.id;
  if (id === undefined) throw new Error(`No row came back for: ${text.slice(0, 60)}`);
  return id;
}

// One customer, one recipient whose email is verified, one laptop that needs a charger, and a rental that is reserved for them.
export async function seedReservedRental(staff: StaffApi, recipientEmail: string): Promise<ReservedRental> {
  const tag = randomUUID().slice(0, 8);
  const serial = `LNK-${tag.toUpperCase()}`;
  return asAdmin(async (client) => {
    const org = staff.orgId;
    const customer = await oneId(client, `INSERT INTO customers.customer (org_id, legal_name, legal_name_key, created_by) VALUES ($1, $2, $3, $4) RETURNING id`, [org, `Link Co ${tag}`, `link co ${tag}`, staff.userId]);
    const recipient = await oneId(client, `INSERT INTO customers.recipient (org_id, customer_id, created_by) VALUES ($1, $2, $3) RETURNING id`, [org, customer, staff.userId]);
    const version = await oneId(
      client,
      `INSERT INTO customers.contact_version (org_id, owner_kind, owner_id, name, email, proposed_by, command_id) VALUES ($1, 'recipient', $2, 'Priya Sharma', $3, $4, gen_random_uuid()) RETURNING id`,
      [org, recipient, recipientEmail, staff.userId],
    );
    await client.query(`INSERT INTO customers.contact_event (org_id, contact_version_id, kind) VALUES ($1, $2, 'verified')`, [org, version]);
    const model = await oneId(
      client,
      `INSERT INTO catalog.model (org_id, category, make, name, name_key, required_accessories) VALUES ($1, 'laptop', 'Dell', $2, $3, $4::jsonb) RETURNING id`,
      [org, `Latitude ${tag}`, `dell|latitude ${tag}`, JSON.stringify([{ name: 'Charger', quantity: 1 }])],
    );
    const asset = await oneId(
      client,
      `INSERT INTO catalog.asset_unit (org_id, model_id, business_id, public_code, serial, serial_key, state, condition_grade, grade_source)
       VALUES ($1, $2, $3, $4, $5, $6, 'available', 'A', 'catalog') RETURNING id`,
      [org, model, `GL-${String(Math.floor(Math.random() * 900000) + 100000)}`, String(Math.floor(Math.random() * 9e9) + 1e9), serial, serial.replaceAll('-', '')],
    );
    await client.query(`INSERT INTO catalog.movement (org_id, asset_id, to_custody_type, method, actor_id, command_id) VALUES ($1, $2, 'stock_location', 'system', $3, gen_random_uuid())`, [org, asset, staff.userId]);
    const rental = await oneId(
      client,
      `INSERT INTO rental.rental (org_id, customer_id, status, rate_basis, start_on, end_on, terms_version, created_by) VALUES ($1, $2, 'reserved', 'daily', '2029-01-01', '2029-01-05', 'platform-terms-test', $3) RETURNING id`,
      [org, customer, staff.userId],
    );
    const line = await oneId(client, `INSERT INTO rental.rental_line (org_id, rental_id, asset_id, recipient_id, start_on, end_on, line_no) VALUES ($1, $2, $3, $4, '2029-01-01', '2029-01-05', 0) RETURNING id`, [org, rental, asset, recipient]);
    await client.query(`INSERT INTO rental.reservation (org_id, rental_id, rental_line_id, asset_id, start_on, end_on, created_by) VALUES ($1, $2, $3, $4, '2029-01-01', '2029-01-05', $5)`, [org, rental, line, asset, staff.userId]);
    return { rentalId: rental, lineId: line, assetId: asset, serial, recipientEmail };
  });
}

// Staff do the handover through the API up to the point where only the recipient is missing: propose, start, scan, accessories, one stored photo.
export async function readyForAcknowledgement(staff: StaffApi, rental: ReservedRental, accessories: readonly string[] = ['Charger']): Promise<{ actionId: string }> {
  const proposed = await staff.send('action.propose', {
    type: 'DELIVER',
    rental_id: rental.rentalId,
    rental_line_ids: [rental.lineId],
    assignee_id: staff.userId,
    due_at: new Date(Date.now() + 86_400_000).toISOString(),
  });
  const actionId = String(proposed['action_id']);
  await staff.send('action.start', { action_id: actionId, expected_version: Number(proposed['row_version']) });
  await staff.send('handover.scanOut', { action_id: actionId, rental_line_id: rental.lineId, serial: rental.serial, method: 'scan' });
  await staff.send('handover.recordAccessories', { action_id: actionId, rental_line_id: rental.lineId, items: accessories.map((name) => ({ name, answer: 'packed' })) });
  await asAdmin(async (client) => {
    const id = randomUUID();
    const hash = Buffer.alloc(32, 7);
    await client.query(
      `INSERT INTO evidence.evidence_item (org_id, id, kind, step, status, rental_id, rental_line_id, action_id, storage_key, content_type, size_bytes_declared, sha256_declared, size_bytes_stored, sha256_computed,
          captured_at, captured_by, upload_expires_at, command_id)
       VALUES ($1, $2, 'photo', 'handover', 'stored', $3, $4, $5, $6, 'image/jpeg', 10, $7, 10, $7, now(), $8, now(), gen_random_uuid())`,
      [staff.orgId, id, rental.rentalId, rental.lineId, actionId, `org/${staff.orgId}/evidence/${id}/p.jpg`, hash, staff.userId],
    );
  });
  return { actionId };
}

export interface Acknowledgement {
  readonly method: string;
  readonly signerName: string;
  readonly termsAccepted: boolean;
  readonly lineStatus: string;
  readonly actionState: string;
}

// What the staff detail screens will read: the acknowledgement row, the line and the DELIVER action.
export async function acknowledgementOf(lineId: string): Promise<Acknowledgement | undefined> {
  return asAdmin(async (client) => {
    const row = (
      await client.query<{ method: string; signer_name: string; terms_accepted: boolean; line_status: string; action_state: string }>(
        `SELECT a.method, a.signer_name, a.terms_accepted, l.status AS line_status, s.state AS action_state
           FROM rental.handover_ack a
           JOIN rental.rental_line l ON l.org_id = a.org_id AND l.id = a.rental_line_id
           JOIN actions.smart_action s ON s.org_id = a.org_id AND s.id = a.action_id
          WHERE a.rental_line_id = $1`,
        [lineId],
      )
    ).rows[0];
    return row === undefined ? undefined : { method: row.method, signerName: row.signer_name, termsAccepted: row.terms_accepted, lineStatus: row.line_status, actionState: row.action_state };
  });
}

export interface RentalLineRow {
  readonly lineId: string;
  readonly assetId: string;
  readonly serial: string;
  readonly businessId: string;
}

// The lines of a rental the screens made, in order. The proof needs their ids to drive the one step no screen has (issuing the acknowledgement link).
export async function rentalLinesOf(rentalId: string): Promise<RentalLineRow[]> {
  return asAdmin(async (client) => {
    const found = await client.query<{ line_id: string; asset_id: string; serial: string; business_id: string }>(
      `SELECT l.id AS line_id, l.asset_id, a.serial, a.business_id FROM rental.rental_line l JOIN catalog.asset_unit a ON a.org_id = l.org_id AND a.id = l.asset_id WHERE l.rental_id = $1 ORDER BY l.line_no`,
      [rentalId],
    );
    return found.rows.map((row) => ({ lineId: row.line_id, assetId: row.asset_id, serial: row.serial, businessId: row.business_id }));
  });
}
