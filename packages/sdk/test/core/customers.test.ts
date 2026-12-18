import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import {
  contactEventsQuery,
  contactVersionsQuery,
  customerAddressesQuery,
  customerCountQuery,
  customerDetailQuery,
  customerDevicesQuery,
  customerDuplicatesQuery,
  customerListQuery,
  customerRecipientsQuery,
  recipientDetailQuery,
  recipientDevicesQuery,
} from '../../src/core/queries/customers.sql.ts';
import type { Query } from '../../src/core/queries/probe.sql.ts';
import { maskPhone, selectContactHistory, selectCustomerDetail, selectCustomerList, selectRecipientDetail, selectRecipientDevices, selectRecipients } from '../../src/core/selectors/customer.selector.ts';
import type { Row } from '../../src/core/sync-adapter.ts';

const customerA = 'aaaaaaaa-0000-4000-8000-000000000001';
const customerB = 'aaaaaaaa-0000-4000-8000-000000000002';
const recipientA = 'bbbbbbbb-0000-4000-8000-000000000001';
const versionA = 'cccccccc-0000-4000-8000-000000000001';
const versionB = 'cccccccc-0000-4000-8000-000000000002';
const versionC = 'cccccccc-0000-4000-8000-000000000003';
const versionR = 'cccccccc-0000-4000-8000-000000000004';

function replica(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE customer (id TEXT, legal_name TEXT, legal_name_key TEXT, gstin TEXT, billing_address_lines TEXT, billing_city TEXT, billing_state TEXT, billing_pin TEXT, email_enabled INTEGER, opted_out_notice_types TEXT, row_version INTEGER);
    CREATE TABLE customer_address (id TEXT, customer_id TEXT, label TEXT, lines TEXT, city TEXT, state TEXT, pin TEXT, retired_at TEXT, created_at TEXT);
    CREATE TABLE recipient (id TEXT, customer_id TEXT, employee_id TEXT, delivery_address_id TEXT, display_name TEXT, status TEXT, email_enabled INTEGER, opted_out_notice_types TEXT, row_version INTEGER);
    CREATE TABLE contact_version (id TEXT, seq INTEGER, owner_kind TEXT, owner_id TEXT, name TEXT, email TEXT, phone TEXT, verification_method TEXT, proposed_by TEXT, proposed_at TEXT);
    CREATE TABLE contact_event (seq INTEGER, contact_version_id TEXT, kind TEXT, occurred_at TEXT);
    CREATE TABLE rental (id TEXT, customer_id TEXT, status TEXT, start_on TEXT);
    CREATE TABLE rental_line (id TEXT, rental_id TEXT, asset_id TEXT, recipient_id TEXT, status TEXT, end_on TEXT, returned_at TEXT);
    CREATE TABLE asset_unit (id TEXT, business_id TEXT, serial TEXT, model_id TEXT);
    CREATE TABLE model (id TEXT, make TEXT, name TEXT);
    CREATE TABLE member (user_id TEXT, display_name TEXT, status TEXT);
    INSERT INTO member VALUES ('u1', 'Asha Rao', 'active');
    INSERT INTO customer VALUES ('${customerA}', 'Acme Infra Pvt Ltd', 'acmeinfrapvtltd', '36AABCA1234A1Z5', 'Plot 4', 'Hyderabad', '36', '500081', 1, '["link_issued"]', 3);
    INSERT INTO customer VALUES ('${customerB}', 'Bright Labs', 'brightlabs', NULL, NULL, NULL, NULL, NULL, 1, '[]', 1);
    INSERT INTO customer_address VALUES ('dddddddd-0000-4000-8000-000000000001', '${customerA}', 'Warehouse', 'Plot 9', 'Pune', '27', '411001', NULL, '2026-12-01');
    INSERT INTO recipient VALUES ('${recipientA}', '${customerA}', 'E-7', NULL, 'Meera S.', 'active', 1, '[]', 2);
    INSERT INTO contact_version VALUES ('${versionA}', 1, 'customer', '${customerA}', 'Meera S.', 'meera@acme.in', NULL, 'code', 'u1', '2026-12-01T10:00:00Z');
    INSERT INTO contact_event VALUES (1, '${versionA}', 'proposed', '2026-12-01T10:00:00Z');
    INSERT INTO contact_event VALUES (2, '${versionA}', 'verified', '2026-12-01T10:05:00Z');
    INSERT INTO contact_version VALUES ('${versionB}', 2, 'customer', '${customerB}', 'Rohan K.', 'rohan@bright.in', NULL, 'code', 'u1', '2026-12-17T10:00:00Z');
    INSERT INTO contact_event VALUES (3, '${versionB}', 'proposed', '2026-12-17T10:00:00Z');
    INSERT INTO contact_version VALUES ('${versionR}', 3, 'recipient', '${recipientA}', 'Meera S.', 'meera.s@acme.in', NULL, 'code', 'u1', '2026-12-02T10:00:00Z');
    INSERT INTO contact_event VALUES (4, '${versionR}', 'verified', '2026-12-02T10:05:00Z');
    INSERT INTO rental VALUES ('r1', '${customerA}', 'active', '2026-10-20');
    INSERT INTO rental VALUES ('r2', '${customerA}', 'completed', '2026-09-01');
    INSERT INTO rental VALUES ('r3', '${customerA}', 'draft', '2026-12-30');
    INSERT INTO asset_unit VALUES ('a1', 'GL-0001', 'SER-1', 'm1');
    INSERT INTO model VALUES ('m1', 'Dell', 'Latitude');
    INSERT INTO rental_line VALUES ('l1', 'r1', 'a1', '${recipientA}', 'out', '2026-12-30', NULL);
    INSERT INTO rental_line VALUES ('l2', 'r2', 'a1', '${recipientA}', 'returned', '2026-09-10', '2026-09-09');
  `);
  return db;
}

function run(db: DatabaseSync, query: Query): Row[] {
  return db.prepare(query.sql).all(...query.params);
}

describe('customer list query (CUR-036)', () => {
  const db = replica();

  it('CUR-036: lists customers by name with devices out, open rentals, last rental and the verified-contact flag', () => {
    const items = selectCustomerList(run(db, customerListQuery()));
    expect(items.map((item) => item.legalName)).toEqual(['Acme Infra Pvt Ltd', 'Bright Labs']);
    expect(items[0]).toMatchObject({ devicesOut: 1, openRentals: 1, lastRentalOn: '2026-10-20', hasVerifiedContact: true });
    expect(items[1]).toMatchObject({ devicesOut: 0, openRentals: 0, lastRentalOn: null, hasVerifiedContact: false });
  });

  it('CUR-036: search matches the legal name, the GSTIN, a recipient name and a recipient email', () => {
    const found = (search: string): string[] => selectCustomerList(run(db, customerListQuery({ search }))).map((item) => item.legalName);
    expect(found('acme')).toEqual(['Acme Infra Pvt Ltd']);
    expect(found('aabca')).toEqual(['Acme Infra Pvt Ltd']);
    expect(found('Meera')).toEqual(['Acme Infra Pvt Ltd']);
    expect(found('meera.s@')).toEqual(['Acme Infra Pvt Ltd']);
    expect(found('nobody')).toEqual([]);
    expect(found('100%')).toEqual([]);
  });

  it('CUR-036: the filters keep only customers with devices out, or with no verified contact; the count follows the same filters', () => {
    const names = (filters: Parameters<typeof customerListQuery>[0]): string[] => selectCustomerList(run(db, customerListQuery(filters))).map((item) => item.legalName);
    expect(names({ hasDevices: true })).toEqual(['Acme Infra Pvt Ltd']);
    expect(names({ unverified: true })).toEqual(['Bright Labs']);
    expect(run(db, customerCountQuery({ unverified: true }))[0]?.['total']).toBe(1);
    expect(run(db, customerCountQuery())[0]?.['total']).toBe(2);
  });

  it('CUR-036: paging uses LIMIT and OFFSET after the name order', () => {
    expect(selectCustomerList(run(db, customerListQuery({ limit: 1, offset: 1 }))).map((item) => item.legalName)).toEqual(['Bright Labs']);
  });

  it('CUR-003: duplicates match the normalized name or the GSTIN and skip the customer being edited', () => {
    expect(run(db, customerDuplicatesQuery('acmeinfrapvtltd', undefined)).map((row) => row['legal_name'])).toEqual(['Acme Infra Pvt Ltd']);
    expect(run(db, customerDuplicatesQuery('other', '36AABCA1234A1Z5')).map((row) => row['id'])).toEqual([customerA]);
    expect(run(db, customerDuplicatesQuery('acmeinfrapvtltd', undefined, customerA))).toEqual([]);
    expect(run(db, customerDuplicatesQuery('', undefined))).toEqual([]);
  });
});

describe('customer detail, recipients and devices (CUR-025, CUR-012)', () => {
  const db = replica();

  it('CUR-025: the detail carries the billing address, preferences and delivery addresses', () => {
    const detail = selectCustomerDetail(run(db, customerDetailQuery(customerA)), run(db, customerAddressesQuery(customerA)));
    expect(detail).toMatchObject({ legalName: 'Acme Infra Pvt Ltd', gstin: '36AABCA1234A1Z5', rowVersion: 3, devicesOut: 1, hasVerifiedContact: true });
    expect(detail?.billingAddress).toEqual({ lines: 'Plot 4', city: 'Hyderabad', state: '36', pin: '500081' });
    expect(detail?.preferences).toEqual({ emailEnabled: true, optedOutNoticeTypes: ['link_issued'] });
    expect(detail?.addresses).toHaveLength(1);
    expect(selectCustomerDetail(run(db, customerDetailQuery('missing')), [])).toBeUndefined();
  });

  it('CUR-012: a recipient shows its devices out and the customer name; devices come from lines still out', () => {
    const recipient = selectRecipientDetail(run(db, recipientDetailQuery(recipientA)));
    expect(recipient).toMatchObject({ displayName: 'Meera S.', customerName: 'Acme Infra Pvt Ltd', devicesOut: 1, active: true, hasVerifiedContact: true });
    expect(selectRecipients(run(db, customerRecipientsQuery(customerA)))).toHaveLength(1);
    expect(run(db, recipientDevicesQuery(recipientA)).map((row) => row['business_id'])).toEqual(['GL-0001']);
    expect(selectRecipientDevices(run(db, customerDevicesQuery(customerA)))).toMatchObject([{ businessId: 'GL-0001', recipientName: 'Meera S.', modelName: 'Dell Latitude' }]);
  });

  it('CUR-029: a warehouse row with only the display name, delivery address and status reads null elsewhere and does not break', () => {
    const warehouseRow: Row = { id: recipientA, delivery_address_id: 'x', display_name: 'Meera S.', status: 'active' };
    const [item] = selectRecipients([warehouseRow]);
    expect(item).toMatchObject({ displayName: 'Meera S.', deliveryAddressId: 'x', customerId: null, employeeId: null, rowVersion: null, devicesOut: 0, hasVerifiedContact: false });
    expect(item?.preferences).toEqual({ emailEnabled: true, optedOutNoticeTypes: [] });
  });
});

describe('contact history (CUR-013, CUR-023, CUR-039)', () => {
  const db = replica();
  const now = new Date('2026-12-18T10:00:00Z');

  it('CUR-023: versions list newest first with a status derived from events; the verified one is active, a masked email is never the full address', () => {
    const history = selectContactHistory(run(db, contactVersionsQuery('customer', customerA)), run(db, contactEventsQuery('customer', customerA)), now);
    expect(history.active).toMatchObject({ id: versionA, status: 'active', statusLabelKey: 'cur.contact.verified', maskedEmail: 'm•••@•••.in', verifiedAt: '2026-12-01T10:05:00Z' });
    expect(history.pending).toBeUndefined();
  });

  it('CUR-019: a proposal waiting for its code is pending and does not replace the active contact', () => {
    const pendingRows: Row[] = [{ id: versionC, seq: 5, name: 'Rohan K.', email: 'rohan@acme.in', verification_method: null, proposed_at: '2026-12-18T09:00:00Z' }, ...run(db, contactVersionsQuery('customer', customerA))];
    const history = selectContactHistory(pendingRows, run(db, contactEventsQuery('customer', customerA)), now);
    expect(history.pending).toMatchObject({ id: versionC, status: 'pending_verification', statusLabelKey: 'cur.contact.pending' });
    expect(history.active?.id).toBe(versionA);
  });

  it('CUR-013: a proposal older than 24 hours reads expired before the server appends the event', () => {
    const rows: Row[] = [{ id: versionC, seq: 5, name: 'Rohan K.', email: 'rohan@acme.in', proposed_at: '2026-12-16T09:00:00Z' }];
    expect(selectContactHistory(rows, [], now).versions[0]?.status).toBe('expired');
  });

  it('CUR-039: a carried version reads "Verified earlier", never "Verified"', () => {
    const rows: Row[] = [{ id: versionC, seq: 5, name: 'Rohan K.', email: 'rohan@acme.in', verification_method: 'carried', proposed_at: '2026-12-17T09:00:00Z' }];
    const events: Row[] = [{ contact_version_id: versionC, kind: 'verified', occurred_at: '2026-12-17T09:00:00Z', seq: 9 }];
    expect(selectContactHistory(rows, events, now).active?.statusLabelKey).toBe('cur.contact.carried');
  });

  it('CUR-014: a superseded version is replaced and the later verified one is the only active contact', () => {
    const rows: Row[] = [
      { id: versionB, seq: 2, name: 'New', email: 'new@acme.in', verification_method: 'code', proposed_at: '2026-12-10T09:00:00Z' },
      { id: versionA, seq: 1, name: 'Old', email: 'old@acme.in', verification_method: 'code', proposed_at: '2026-12-01T09:00:00Z' },
    ];
    const events: Row[] = [
      { contact_version_id: versionA, kind: 'verified', seq: 1 },
      { contact_version_id: versionA, kind: 'superseded', seq: 3 },
      { contact_version_id: versionB, kind: 'verified', seq: 2 },
    ];
    const history = selectContactHistory(rows, events, now);
    expect(history.active?.id).toBe(versionB);
    expect(history.versions.map((version) => version.status)).toEqual(['active', 'superseded']);
  });
});

describe('holds, distinct assets and contact history fields (CUR-009, CUR-023, CUR-026)', () => {
  it('CUR-009: a recipient with only a reserved line still holds a device and the devices query lists it', () => {
    const db = replica();
    db.exec(`
      INSERT INTO asset_unit VALUES ('a2', 'GL-0002', 'SER-2', 'm1');
      UPDATE rental_line SET status = 'returned', returned_at = '2026-12-01' WHERE id = 'l1';
      INSERT INTO rental_line VALUES ('l3', 'r1', 'a2', '${recipientA}', 'reserved', '2027-01-10', NULL);
    `);
    expect(selectRecipientDetail(run(db, recipientDetailQuery(recipientA)))?.devicesOut).toBe(1);
    expect(selectRecipients(run(db, customerRecipientsQuery(customerA)))[0]?.devicesOut).toBe(1);
    expect(run(db, recipientDevicesQuery(recipientA)).map((row) => row['business_id'])).toEqual(['GL-0002']);
    expect(selectRecipientDevices(run(db, recipientDevicesQuery(recipientA)))[0]).toMatchObject({ status: 'reserved', rentalId: 'r1' });
  });

  it('CUR-026: the customer devices-out count is distinct assets, so one unit on two out lines counts once', () => {
    const db = replica();
    db.exec(`INSERT INTO rental_line VALUES ('l4', 'r1', 'a1', '${recipientA}', 'out', '2026-12-31', NULL);`);
    expect(selectCustomerList(run(db, customerListQuery()))[0]?.devicesOut).toBe(1);
    expect(selectCustomerDetail(run(db, customerDetailQuery(customerA)), [])?.devicesOut).toBe(1);
  });

  it('CUR-023: a version carries who proposed it and its phone masked to the last digits', () => {
    const db = replica();
    db.exec(`UPDATE contact_version SET phone = '+91 98765 43210' WHERE id = '${versionA}';`);
    const history = selectContactHistory(run(db, contactVersionsQuery('customer', customerA)), run(db, contactEventsQuery('customer', customerA)), new Date('2026-12-18T00:00:00Z'));
    expect(history.versions[0]).toMatchObject({ proposedByName: 'Asha Rao', maskedPhone: '••••3210' });
    expect(maskPhone('12345')).toBe('••••45');
    expect(maskPhone(null)).toBeNull();
  });
});
