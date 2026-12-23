import { enabledNoticeLocales, optOutNoticeTypes, orgNoticeTypes } from '@gearlivo/contracts';
import { deliveryStatuses } from '@gearlivo/domain';
import { createTestDatabase } from '@gearlivo/db/testing';
import type { TestDatabase } from '@gearlivo/db/testing';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';

let db: TestDatabase;

beforeAll(async () => {
  db = await createTestDatabase(inject('adminUrl'), { appPassword: inject('appPassword') });
});

afterAll(async () => {
  await db.close();
});

async function allowed(constraint: string): Promise<string[]> {
  const { rows } = await db.admin.query<{ def: string }>(`SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE connamespace = 'comms'::regnamespace AND conname = $1`, [constraint]);
  return [...(rows[0]?.def ?? '').matchAll(/'([^']+)'::text/g)].map((match) => match[1] ?? '').sort();
}

// The lists live twice, in code and in CHECK constraints. If they drift, an insert fails only once a real notice needs the new value.
describe('comms tables match the notice catalogue', () => {
  it('NTF-003: the table accepts exactly the catalogue types', async () => {
    expect(await allowed('notice_type_check')).toEqual([...orgNoticeTypes].sort());
  });

  it('NTF-033: only the types that can be switched off can be stored as a preference', async () => {
    expect(await allowed('preference_event_notice_type_check')).toEqual([...optOutNoticeTypes].sort());
  });

  it('NTF-024: the table accepts exactly the delivery statuses the rules rank', async () => {
    expect(await allowed('delivery_event_status_check')).toEqual([...deliveryStatuses].sort());
  });

  it('NTF-011: every enabled locale can be stored on an attempt', async () => {
    expect(await allowed('delivery_attempt_locale_check')).toEqual(expect.arrayContaining([...enabledNoticeLocales]));
  });
});
