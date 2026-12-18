import type { Row, SqlParam } from '@gearlivo/sdk';
import type { World } from './harness.tsx';

export const acmeId = '30000000-0000-4000-8000-000000000001';
export const brightId = '30000000-0000-4000-8000-000000000002';
export const meeraId = '40000000-0000-4000-8000-000000000001';
export const devId = '40000000-0000-4000-8000-000000000002';
export const newCustomerId = '30000000-0000-4000-8000-0000000000aa';
export const newRecipientId = '40000000-0000-4000-8000-0000000000aa';
export const addressId = '50000000-0000-4000-8000-000000000001';

export interface CustomerSeed {
  customers: Row[];
  addresses: Row[];
  recipients: Row[];
  recipientDetail: Row[];
  versions: Row[];
  events: Row[];
  customerDevices: Row[];
  recipientDevices: Row[];
  rentals: Row[];
  duplicates: Row[];
  total: number | undefined;
  readonly calls: { readonly sql: string; readonly params: readonly SqlParam[] }[];
}

export function customerRow(id: string, name: string, extra: Row = {}): Row {
  return {
    id,
    legal_name: name,
    gstin: '36AABCA1234A1Z5',
    billing_address_lines: 'Plot 4, Madhapur',
    billing_city: 'Hyderabad',
    billing_state: '36',
    billing_pin: '500081',
    email_enabled: 1,
    opted_out_notice_types: '[]',
    row_version: 3,
    devices_out: 2,
    open_rentals: 1,
    last_rental_on: '2026-10-20',
    has_verified_contact: 1,
    ...extra,
  };
}

export function recipientRow(id: string, name: string, extra: Row = {}): Row {
  return {
    id,
    customer_id: acmeId,
    employee_id: 'E-7',
    delivery_address_id: addressId,
    display_name: name,
    status: 'active',
    email_enabled: 1,
    opted_out_notice_types: '[]',
    row_version: 2,
    devices_out: 0,
    has_verified_contact: 1,
    customer_name: 'Acme Infra Pvt Ltd',
    ...extra,
  };
}

export function versionRow(id: string, seq: number, name: string, email: string, proposedAt: string, extra: Row = {}): Row {
  return { id, seq, owner_kind: 'customer', owner_id: acmeId, name, email, phone: null, verification_method: 'code', proposed_by: 'u1', proposed_at: proposedAt, ...extra };
}

export const acmeVersionId = '60000000-0000-4000-8000-000000000001';

export const defaultCustomers: Row[] = [customerRow(acmeId, 'Acme Infra Pvt Ltd'), customerRow(brightId, 'Bright Labs', { gstin: null, devices_out: 0, open_rentals: 0, last_rental_on: null, has_verified_contact: 0 })];

// The fake adapter runs no SQL; the SDK tests run these queries on a real SQLite. These handlers return what the replica would hold and record every query asked.
export function seedCustomers(world: World, initial: Partial<Omit<CustomerSeed, 'calls'>> = {}): CustomerSeed {
  const seed: CustomerSeed = {
    customers: initial.customers ?? defaultCustomers,
    addresses: initial.addresses ?? [{ id: addressId, customer_id: acmeId, label: 'Warehouse', lines: 'Plot 9', city: 'Pune', state: '27', pin: '411001', retired_at: null }],
    recipients: initial.recipients ?? [recipientRow(meeraId, 'Meera S.'), recipientRow(devId, 'Dev P.', { status: 'inactive', employee_id: null })],
    recipientDetail: initial.recipientDetail ?? [recipientRow(meeraId, 'Meera S.')],
    versions: initial.versions ?? [versionRow(acmeVersionId, 1, 'Rohan K.', 'rohan@acme.in', '2026-12-01T10:00:00.000Z')],
    events: initial.events ?? [{ contact_version_id: acmeVersionId, kind: 'verified', occurred_at: '2026-12-01T10:05:00.000Z', seq: 2 }],
    customerDevices: initial.customerDevices ?? [],
    recipientDevices: initial.recipientDevices ?? [],
    rentals: initial.rentals ?? [],
    duplicates: initial.duplicates ?? [],
    total: initial.total,
    calls: [],
  };
  const on = (match: RegExp, produce: (sql: string, params: readonly SqlParam[]) => readonly Row[]): void => {
    world.adapter.onQuery(match, (sql, params) => {
      seed.calls.push({ sql, params });
      return produce(sql, params);
    });
  };
  on(/COUNT\(\*\) AS total FROM customer c/, () => [{ total: seed.total ?? seed.customers.length }]);
  on(/WHERE c\.id = \? LIMIT 1/, (_sql, params) => seed.customers.filter((row) => row['id'] === params[0]));
  on(/FROM customer c.*ORDER BY c\.legal_name_key/s, () => seed.customers);
  on(/SELECT id, legal_name FROM customer WHERE/, () => seed.duplicates);
  on(/FROM customer_address/, () => seed.addresses);
  on(/WHERE r\.customer_id = \? AND l\.status = 'out'/, () => seed.customerDevices);
  on(/WHERE l\.recipient_id = \? AND l\.status IN/, () => seed.recipientDevices);
  on(/FROM recipient rc WHERE rc\.customer_id = \?/, () => seed.recipients);
  on(/FROM recipient rc LEFT JOIN customer c/, (_sql, params) => seed.recipientDetail.filter((row) => row['id'] === params[0]));
  on(/FROM contact_version v WHERE v\.owner_kind = \?/, () => seed.versions);
  on(/FROM contact_event e JOIN contact_version v/, () => seed.events);
  on(/FROM rental r LEFT JOIN customer c/, () => seed.rentals);
  return seed;
}

export function refresh(world: World): void {
  world.adapter.upsertRow('noop', { id: 'refresh' });
}
