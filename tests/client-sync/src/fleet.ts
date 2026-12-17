import { randomUUID } from 'node:crypto';
import type pg from 'pg';

const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export const fleetSize = 5000;

export const known = {
  publicCode: '7K3M9QX2PD',
  publicCodeUnit: 7,
  businessIdUnit: 123,
  serialEntered: '7XK 2M91',
  serialUnit: 9,
  tagEntered: 'AC-0007',
  tagUnit: 7,
} as const;

export function businessId(n: number): string {
  return `GL-${String(n).padStart(6, '0')}`;
}

function publicCodeFor(n: number): string {
  if (n === known.publicCodeUnit) return known.publicCode;
  let value = n + 1_000_000;
  let code = '';
  for (let i = 0; i < 10; i += 1) {
    code = alphabet.charAt(value % 32) + code;
    value = Math.floor(value / 32);
  }
  return code;
}

function serialFor(n: number): string {
  return n === known.serialUnit ? known.serialEntered : `SN${String(n).padStart(6, '0')}`;
}

function tagFor(n: number): string | null {
  return n % 50 === 7 ? `AC-${String(n).padStart(4, '0')}` : null;
}

// 5,000 units seeded straight into Postgres (the way a bulk import would land), each with a create event and a first movement.
export async function seedFleet(admin: pg.Pool, orgId: string, actorId: string): Promise<{ modelIds: string[] }> {
  const models = [
    ['laptop', 'Dell', 'Latitude 7440'],
    ['laptop', 'Lenovo', 'ThinkPad T14'],
    ['desktop', 'HP', 'EliteDesk 800'],
    ['desktop', 'Dell', 'OptiPlex 7010'],
    ['monitor', 'Samsung', 'Odyssey G5'],
    ['monitor', 'LG', 'UltraFine 27'],
  ] as const;
  const modelIds: string[] = [];
  for (const [category, make, name] of models) {
    const { rows } = await admin.query<{ id: string }>(
      `INSERT INTO catalog.model (org_id, category, make, name, name_key) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [orgId, category, make, name, `${make.toLowerCase()}|${name.toLowerCase()}`],
    );
    modelIds.push(rows[0]?.id ?? '');
  }
  const numbers = Array.from({ length: fleetSize }, (_, index) => index + 1);
  await admin.query(
    `WITH src AS (
       SELECT n::int AS n, c AS code, s AS serial, t AS tag
         FROM unnest($3::text[], $4::text[], $5::text[]) WITH ORDINALITY AS u(c, s, t, n)
     ), typed AS (
       SELECT *, CASE WHEN n % 11 = 0 THEN 'repair' WHEN n % 7 = 0 THEN 'inspection' ELSE 'available' END AS state FROM src
     )
     INSERT INTO catalog.asset_unit
       (org_id, model_id, business_id, public_code, serial, serial_key, asset_tag, asset_tag_key, state, state_before_lost, retire_reason, condition_grade, grade_source, warranty_end, created_at, updated_at)
     SELECT $1, ($2::uuid[])[1 + (n % 6)], 'GL-' || lpad(n::text, 6, '0'), code, serial, upper(replace(serial, ' ', '')), tag, upper(tag), state,
            NULL, NULL,
            (ARRAY['A', 'B', 'C', 'D'])[1 + (n % 4)], 'catalog', CASE WHEN n % 3 = 0 THEN current_date + (n % 120) END,
            now() - (n || ' seconds')::interval, now() - (n || ' seconds')::interval
       FROM typed`,
    [orgId, modelIds, numbers.map(publicCodeFor), numbers.map(serialFor), numbers.map(tagFor)],
  );
  const number = "substr(business_id, 4)::int";
  await admin.query(`UPDATE catalog.asset_unit SET state = 'out' WHERE org_id = $1 AND state = 'available' AND ${number} % 5 = 0 AND ${number} % 13 <> 0 AND ${number} % 17 <> 0`, [orgId]);
  await admin.query(`UPDATE catalog.asset_unit SET state = 'lost', state_before_lost = state WHERE org_id = $1 AND ${number} % 17 = 0 AND state IN ('available', 'inspection', 'repair')`, [orgId]);
  await admin.query(`UPDATE catalog.asset_unit SET state = 'retired', retire_reason = 'sold' WHERE org_id = $1 AND ${number} % 13 = 0 AND state IN ('available', 'inspection', 'repair')`, [orgId]);
  await admin.query(
    `INSERT INTO catalog.movement (org_id, asset_id, to_custody_type, method, actor_id, command_id)
     SELECT org_id, id, 'stock_location', 'system', $2, gen_random_uuid() FROM catalog.asset_unit WHERE org_id = $1`,
    [orgId, actorId],
  );
  await admin.query(
    `INSERT INTO catalog.movement (org_id, asset_id, from_custody_type, to_custody_type, to_custody_ref, method, actor_id, command_id)
     SELECT org_id, id, 'stock_location', 'recipient', gen_random_uuid(), 'handover', $2, gen_random_uuid() FROM catalog.asset_unit WHERE org_id = $1 AND state = 'out'`,
    [orgId, actorId],
  );
  await admin.query(
    `INSERT INTO catalog.asset_event (org_id, subject_type, subject_id, kind, actor_id, command_id, after)
     SELECT org_id, 'asset', id, 'asset_created', $2, gen_random_uuid(), '{}'::jsonb FROM catalog.asset_unit WHERE org_id = $1`,
    [orgId, actorId],
  );
  return { modelIds };
}

export function newMarker(label: string): string {
  return `${label}-${randomUUID().slice(0, 8).toUpperCase()}`;
}
