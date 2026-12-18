import { contactVersionStatus, maskEmail } from '@gearlivo/domain';
import type { ContactVersionStatus } from '@gearlivo/domain';
import { memoizeLast } from '../memoize.ts';
import { num, text, textOrNull } from '../rows.ts';
import type { Row } from '../sync-adapter.ts';

export interface CustomerListItem {
  readonly id: string;
  readonly legalName: string;
  readonly gstin: string | null;
  readonly devicesOut: number;
  readonly openRentals: number;
  readonly lastRentalOn: string | null;
  readonly hasVerifiedContact: boolean;
}

export interface Address {
  readonly lines: string;
  readonly city: string;
  readonly state: string;
  readonly pin: string;
}

export interface DeliveryAddress extends Address {
  readonly id: string;
  readonly label: string;
  readonly retired: boolean;
}

export interface NoticePreferences {
  readonly emailEnabled: boolean;
  readonly optedOutNoticeTypes: readonly string[];
}

export interface CustomerDetail {
  readonly id: string;
  readonly legalName: string;
  readonly gstin: string | null;
  readonly billingAddress: Address | null;
  readonly preferences: NoticePreferences;
  readonly rowVersion: number;
  readonly devicesOut: number;
  readonly hasVerifiedContact: boolean;
  readonly addresses: readonly DeliveryAddress[];
}

export interface RecipientItem {
  readonly id: string;
  readonly customerId: string | null;
  readonly employeeId: string | null;
  readonly deliveryAddressId: string | null;
  // The name of the verified contact. Null until it has synced (CUR-013); the SDK never reads a pending version for it.
  readonly displayName: string | null;
  readonly active: boolean;
  readonly rowVersion: number | null;
  readonly devicesOut: number;
  readonly hasVerifiedContact: boolean;
  readonly preferences: NoticePreferences;
}

export interface RecipientDetail extends RecipientItem {
  readonly customerName: string | null;
}

export interface RecipientDevice {
  readonly id: string;
  readonly rentalId: string;
  readonly assetId: string;
  readonly businessId: string | null;
  readonly serial: string | null;
  readonly modelName: string | null;
  readonly recipientName: string | null;
  readonly status: 'reserved' | 'out';
  readonly endOn: string;
}

export type ContactMethod = 'code' | 'carried';

export interface ContactVersionView {
  readonly id: string;
  readonly seq: number;
  readonly name: string;
  readonly email: string | null;
  readonly maskedEmail: string | null;
  readonly phone: string | null;
  readonly method: ContactMethod | null;
  readonly status: ContactVersionStatus;
  readonly statusLabelKey: string;
  readonly proposedAt: string;
  readonly proposedBy: string | null;
  readonly proposedByName: string | null;
  readonly maskedPhone: string | null;
  readonly verifiedAt: string | null;
}

export interface ContactHistory {
  readonly versions: readonly ContactVersionView[];
  readonly active: ContactVersionView | undefined;
  readonly pending: ContactVersionView | undefined;
}

const statusLabelKeys: Readonly<Record<ContactVersionStatus, string>> = {
  active: 'cur.contact.verified',
  pending_verification: 'cur.contact.pending',
  superseded: 'cur.contact.superseded',
  cancelled: 'cur.contact.cancelled',
  expired: 'cur.contact.expired',
  erased: 'cur.contact.erased',
};

// CUR-039: the label next to a contact. A carried version reads "Verified earlier"; the rest follow the version status.
export function contactLabelKey(status: ContactVersionStatus, method: ContactMethod | null): string {
  return status === 'active' && method === 'carried' ? 'cur.contact.carried' : statusLabelKeys[status];
}

function flag(row: Row, key: string): boolean {
  const value = row[key];
  return value === 1 || value === true;
}

function noticeTypes(value: string | null): readonly string[] {
  if (value === null || value === '') return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}

function preferencesOf(row: Row): NoticePreferences {
  const emailEnabled = row['email_enabled'];
  return { emailEnabled: emailEnabled === undefined || emailEnabled === null ? true : flag(row, 'email_enabled'), optedOutNoticeTypes: noticeTypes(textOrNull(row, 'opted_out_notice_types')) };
}

export function toCustomerListItem(row: Row): CustomerListItem {
  return {
    id: text(row, 'id') ?? '',
    legalName: text(row, 'legal_name') ?? '',
    gstin: textOrNull(row, 'gstin'),
    devicesOut: num(row, 'devices_out') ?? 0,
    openRentals: num(row, 'open_rentals') ?? 0,
    lastRentalOn: textOrNull(row, 'last_rental_on'),
    hasVerifiedContact: flag(row, 'has_verified_contact'),
  };
}

export const selectCustomerList: (rows: readonly Row[]) => readonly CustomerListItem[] = memoizeLast((rows: readonly Row[]) => rows.map(toCustomerListItem));

export function selectCustomerAddresses(rows: readonly Row[]): readonly DeliveryAddress[] {
  return rows.map((row) => ({
    id: text(row, 'id') ?? '',
    label: text(row, 'label') ?? '',
    lines: text(row, 'lines') ?? '',
    city: text(row, 'city') ?? '',
    state: text(row, 'state') ?? '',
    pin: text(row, 'pin') ?? '',
    retired: textOrNull(row, 'retired_at') !== null,
  }));
}

export function selectCustomerDetail(rows: readonly Row[], addressRows: readonly Row[]): CustomerDetail | undefined {
  const row = rows[0];
  if (row === undefined) return undefined;
  const lines = textOrNull(row, 'billing_address_lines');
  return {
    id: text(row, 'id') ?? '',
    legalName: text(row, 'legal_name') ?? '',
    gstin: textOrNull(row, 'gstin'),
    billingAddress: lines === null ? null : { lines, city: text(row, 'billing_city') ?? '', state: text(row, 'billing_state') ?? '', pin: text(row, 'billing_pin') ?? '' },
    preferences: preferencesOf(row),
    rowVersion: num(row, 'row_version') ?? 1,
    devicesOut: num(row, 'devices_out') ?? 0,
    hasVerifiedContact: flag(row, 'has_verified_contact'),
    addresses: selectCustomerAddresses(addressRows),
  };
}

export function toRecipientItem(row: Row): RecipientItem {
  return {
    id: text(row, 'id') ?? '',
    customerId: textOrNull(row, 'customer_id'),
    employeeId: textOrNull(row, 'employee_id'),
    deliveryAddressId: textOrNull(row, 'delivery_address_id'),
    displayName: textOrNull(row, 'display_name'),
    active: (text(row, 'status') ?? 'active') === 'active',
    rowVersion: num(row, 'row_version') ?? null,
    devicesOut: num(row, 'devices_out') ?? 0,
    hasVerifiedContact: flag(row, 'has_verified_contact'),
    preferences: preferencesOf(row),
  };
}

export const selectRecipients: (rows: readonly Row[]) => readonly RecipientItem[] = memoizeLast((rows: readonly Row[]) => rows.map(toRecipientItem));

export function selectRecipientDetail(rows: readonly Row[]): RecipientDetail | undefined {
  const row = rows[0];
  return row === undefined ? undefined : { ...toRecipientItem(row), customerName: textOrNull(row, 'customer_name') };
}

export const selectRecipientDevices: (rows: readonly Row[]) => readonly RecipientDevice[] = memoizeLast((rows: readonly Row[]) =>
  rows.map((row) => ({
    id: text(row, 'id') ?? '',
    rentalId: text(row, 'rental_id') ?? '',
    assetId: text(row, 'asset_id') ?? '',
    businessId: textOrNull(row, 'business_id'),
    serial: textOrNull(row, 'serial'),
    modelName: [textOrNull(row, 'make'), textOrNull(row, 'model_name')].filter((part) => part !== null).join(' ') || null,
    recipientName: textOrNull(row, 'recipient_name'),
    status: text(row, 'status') === 'reserved' ? 'reserved' : 'out',
    endOn: text(row, 'end_on') ?? '',
  })),
);

// CUR-023: a phone is shown like an email, with only its last digits (4 when there are 8 or more, else 2).
export function maskPhone(phone: string | null): string | null {
  if (phone === null) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 0) return null;
  const keep = digits.length >= 8 ? 4 : 2;
  return `••••${digits.slice(-keep)}`;
}

// CUR-013, CUR-023: a version's status is derived from its appended events, never stored. A proposal older than 24 hours reads `expired` even before the server appends the event.
export function selectContactHistory(versionRows: readonly Row[], eventRows: readonly Row[], now: Date): ContactHistory {
  const kinds = new Map<string, string[]>();
  const verifiedAt = new Map<string, string>();
  for (const event of eventRows) {
    const versionId = text(event, 'contact_version_id') ?? '';
    const kind = text(event, 'kind') ?? '';
    kinds.set(versionId, [...(kinds.get(versionId) ?? []), kind]);
    if (kind === 'verified') verifiedAt.set(versionId, text(event, 'occurred_at') ?? '');
  }
  const versions = versionRows.map((row): ContactVersionView => {
    const id = text(row, 'id') ?? '';
    const proposedAt = text(row, 'proposed_at') ?? '';
    const email = textOrNull(row, 'email');
    const rawMethod = text(row, 'verification_method');
    const method: ContactMethod | null = rawMethod === 'code' || rawMethod === 'carried' ? rawMethod : null;
    const status = contactVersionStatus(kinds.get(id) ?? [], new Date(proposedAt), now);
    return {
      id,
      seq: num(row, 'seq') ?? 0,
      name: text(row, 'name') ?? '',
      email,
      maskedEmail: email === null ? null : maskEmail(email),
      phone: textOrNull(row, 'phone'),
      method,
      status,
      statusLabelKey: contactLabelKey(status, method),
      proposedAt,
      proposedBy: textOrNull(row, 'proposed_by'),
      proposedByName: textOrNull(row, 'proposed_by_name'),
      maskedPhone: maskPhone(textOrNull(row, 'phone')),
      verifiedAt: verifiedAt.get(id) ?? null,
    };
  });
  return { versions, active: versions.find((version) => version.status === 'active'), pending: versions.find((version) => version.status === 'pending_verification') };
}
