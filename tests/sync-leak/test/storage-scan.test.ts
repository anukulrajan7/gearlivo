import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import pg from 'pg';
import { mintToken, openDevice } from '../src/device.ts';
import type { Device } from '../src/device.ts';
import { inviteEmailFor, inviteHashFor, orgA, userIdFor } from '../src/fixtures.ts';

let storage: pg.Pool;
let device: Device;

const secretKinds = ['pending', 'expired', 'revoked', 'accepted'] as const;

async function storageHits(needles: string[]): Promise<string[]> {
  const columns = await storage.query<{ table_schema: string; table_name: string; column_name: string; data_type: string }>(
    `SELECT c.table_schema, c.table_name, c.column_name, c.data_type
       FROM information_schema.columns c
       JOIN information_schema.tables t ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
      WHERE c.table_schema NOT IN ('pg_catalog', 'information_schema')
        AND c.data_type IN ('text', 'character varying', 'bytea', 'json', 'jsonb')`,
  );
  const hits: string[] = [];
  for (const col of columns.rows) {
    const ref = `"${col.column_name}"`;
    const asText = col.data_type === 'bytea' ? `encode(${ref}, 'escape')` : `${ref}::text`;
    const asHex = col.data_type === 'bytea' ? `encode(${ref}, 'hex')` : `encode(convert_to(${ref}::text, 'UTF8'), 'hex')`;
    for (const needle of needles) {
      const hex = Buffer.from(needle, 'utf8').toString('hex');
      const { rows } = await storage.query<{ n: string }>(
        `SELECT count(*) AS n FROM "${col.table_schema}"."${col.table_name}" WHERE ${asText} LIKE $1 OR ${asHex} LIKE $2`,
        [`%${needle}%`, `%${hex}%`],
      );
      if (Number(rows[0]?.n ?? 0) > 0) hits.push(`${col.table_schema}.${col.table_name}.${col.column_name}:${needle}`);
    }
  }
  return hits;
}

beforeAll(async () => {
  const url = new URL(inject('adminUrl'));
  url.pathname = '/gearlivo_powersync';
  storage = new pg.Pool({ connectionString: url.toString(), max: 2 });
  device = await openDevice({
    powersyncUrl: inject('powersyncUrl'),
    token: () => mintToken(inject('privateJwk'), { userId: userIdFor(orgA, 'owner'), orgId: orgA, role: 'owner' }),
  });
  await device.waitFor(async () => (await device.rows('invite')).length > 0);
  await device.db.waitForFirstSync();
});

afterAll(async () => {
  await device.close();
  await storage.end();
});

describe('PowerSync storage database', () => {
  it('WSP-012: positive control, a synced invitee email is found in storage', async () => {
    expect(await storageHits([inviteEmailFor('orga')])).not.toEqual([]);
  });

  it('WSP-012: no invite token hash is stored in the PowerSync storage database', async () => {
    const hashes = ['orga', 'orgb'].flatMap((name) => secretKinds.map((kind) => inviteHashFor(name, kind)));
    expect(await storageHits(hashes)).toEqual([]);
  });
});
