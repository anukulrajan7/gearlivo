import { customerCreateSchema, customerUpdateSchema, optOutNoticeTypes } from '@gearlivo/contracts';
import { gstinStateCode, isPin, normalizeGstin, normalizePhone, resolveGstState } from '@gearlivo/sdk';
import type { CustomerDetail } from '@gearlivo/sdk';
import { z } from 'zod';

export interface AddressValues {
  label: string;
  lines: string;
  city: string;
  state: string;
  pin: string;
}

export interface CustomerFormValues {
  legalName: string;
  gstin: string;
  billingLines: string;
  billingCity: string;
  billingState: string;
  billingPin: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  addresses: AddressValues[];
  retireIds: string[];
  emailEnabled: boolean;
  optedOut: string[];
}

export type FormErrors = Readonly<Record<string, string>>;

export const emptyAddress: AddressValues = { label: '', lines: '', city: '', state: '', pin: '' };

export function emptyCustomerValues(): CustomerFormValues {
  return {
    legalName: '',
    gstin: '',
    billingLines: '',
    billingCity: '',
    billingState: '',
    billingPin: '',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    addresses: [],
    retireIds: [],
    emailEnabled: true,
    optedOut: [],
  };
}

export function valuesOfCustomer(customer: CustomerDetail, contact: { readonly name: string; readonly email: string | null; readonly phone: string | null } | undefined): CustomerFormValues {
  return {
    legalName: customer.legalName,
    gstin: customer.gstin ?? '',
    billingLines: customer.billingAddress?.lines ?? '',
    billingCity: customer.billingAddress?.city ?? '',
    billingState: customer.billingAddress?.state ?? '',
    billingPin: customer.billingAddress?.pin ?? '',
    contactName: contact?.name ?? '',
    contactEmail: contact?.email ?? '',
    contactPhone: contact?.phone ?? '',
    addresses: [],
    retireIds: [],
    emailEnabled: customer.preferences.emailEnabled,
    optedOut: [...customer.preferences.optedOutNoticeTypes],
  };
}

const required = 'common.form.error.required';
const tooLong = 'common.form.error.tooLong';
const format = 'common.form.error.format';

function blank(value: string): boolean {
  return value.trim() === '';
}

type AddressKey = 'lines' | 'city' | 'state' | 'pin';

function addressErrors(keyOf: (field: AddressKey) => string, address: { readonly lines: string; readonly city: string; readonly state: string; readonly pin: string }, errors: Record<string, string>): void {
  if (blank(address.lines)) errors[keyOf('lines')] = required;
  if (blank(address.city)) errors[keyOf('city')] = required;
  if (blank(address.state) || resolveGstState(address.state) === undefined) errors[keyOf('state')] = 'cur.field.stateRequired';
  if (!isPin(address.pin.trim())) errors[keyOf('pin')] = 'cur.field.pin';
}

const billingKeys: Readonly<Record<AddressKey, string>> = { lines: 'billingLines', city: 'billingCity', state: 'billingState', pin: 'billingPin' };

function addressUntouched(address: { readonly lines: string; readonly city: string; readonly state: string; readonly pin: string }): boolean {
  return blank(address.lines) && blank(address.city) && blank(address.state) && blank(address.pin);
}

// CUR-001..CUR-005, CUR-048: the same rules the server runs, so a mistake shows next to its field before anything is sent. The server still decides.
export function validateCustomer(values: CustomerFormValues, mode: 'create' | 'edit'): FormErrors {
  const errors: Record<string, string> = {};
  if (blank(values.legalName)) errors['legalName'] = required;
  else if (values.legalName.trim().length > 200) errors['legalName'] = tooLong;
  if (!blank(values.gstin) && !normalizeGstin(values.gstin).ok) errors['gstin'] = 'cur.field.gstinInvalid';
  const billing = { lines: values.billingLines, city: values.billingCity, state: values.billingState, pin: values.billingPin };
  if (!addressUntouched(billing)) addressErrors((field) => billingKeys[field], billing, errors);
  if (mode === 'create' || !blank(values.contactName)) {
    if (blank(values.contactName)) errors['contactName'] = required;
  }
  if (mode === 'create') {
    if (blank(values.contactEmail)) errors['contactEmail'] = required;
    else if (!z.email().safeParse(values.contactEmail.trim()).success) errors['contactEmail'] = format;
  }
  if (!blank(values.contactPhone) && !normalizePhone(values.contactPhone).ok) errors['contactPhone'] = format;
  values.addresses.forEach((address, index) => {
    const prefix = `addresses.${String(index)}`;
    if (blank(address.label)) errors[`${prefix}.label`] = required;
    addressErrors((field) => `${prefix}.${field}`, address, errors);
  });
  return errors;
}

// CUR-048: a GSTIN whose state code differs from the billing state shows a warning and never blocks Save.
export function gstinStateMismatch(values: CustomerFormValues): boolean {
  const gstin = normalizeGstin(values.gstin);
  const state = resolveGstState(values.billingState);
  return gstin.ok && state !== undefined && gstinStateCode(gstin.value) !== state;
}

function preferencesOf(values: CustomerFormValues) {
  return { email_enabled: values.emailEnabled, opted_out_notice_types: optOutNoticeTypes.filter((type) => values.optedOut.includes(type)) };
}

function newAddresses(values: CustomerFormValues) {
  return values.addresses.map((address) => ({ label: address.label, lines: address.lines, city: address.city, state: address.state, pin: address.pin }));
}

function billingOf(values: CustomerFormValues) {
  const billing = { lines: values.billingLines, city: values.billingCity, state: values.billingState, pin: values.billingPin };
  return addressUntouched(billing) ? undefined : billing;
}

export function customerCreatePayload(values: CustomerFormValues): z.output<typeof customerCreateSchema> | undefined {
  const billing = billingOf(values);
  const parsed = customerCreateSchema.safeParse({
    legal_name: values.legalName,
    ...(blank(values.gstin) ? {} : { gstin: values.gstin }),
    ...(billing === undefined ? {} : { billing_address: billing }),
    billing_contact: { name: values.contactName, email: values.contactEmail, ...(blank(values.contactPhone) ? {} : { phone: values.contactPhone }) },
    ...(values.addresses.length === 0 ? {} : { delivery_addresses: newAddresses(values) }),
    preferences: preferencesOf(values),
  });
  return parsed.success ? parsed.data : undefined;
}

// CUR-005: an update never carries the email. Only fields the person changed are sent, so a stale form cannot overwrite a newer edit.
export function customerUpdatePayload(
  values: CustomerFormValues,
  current: CustomerDetail,
  contact: { readonly name: string; readonly phone: string | null } | undefined,
): z.output<typeof customerUpdateSchema> | undefined {
  const billing = billingOf(values);
  const before = current.billingAddress;
  const billingChanged = billing === undefined ? before !== null : before?.lines !== billing.lines || before.city !== billing.city || before.state !== billing.state || before.pin !== billing.pin;
  const gstinNow = blank(values.gstin) ? null : values.gstin.trim();
  const nameChanged = !blank(values.contactName) && values.contactName.trim() !== contact?.name;
  const phoneNow = blank(values.contactPhone) ? null : values.contactPhone.trim();
  const phoneChanged = phoneNow !== (contact?.phone ?? null);
  const preferencesChanged =
    values.emailEnabled !== current.preferences.emailEnabled || optOutNoticeTypes.some((type) => values.optedOut.includes(type) !== current.preferences.optedOutNoticeTypes.includes(type));
  const parsed = customerUpdateSchema.safeParse({
    customer_id: current.id,
    expected_version: current.rowVersion,
    ...(values.legalName.trim() === current.legalName ? {} : { legal_name: values.legalName }),
    ...(gstinNow === current.gstin ? {} : { gstin: gstinNow }),
    ...(billingChanged ? { billing_address: billing ?? null } : {}),
    ...(nameChanged || phoneChanged ? { billing_contact: { ...(nameChanged ? { name: values.contactName } : {}), ...(phoneChanged ? { phone: phoneNow } : {}) } } : {}),
    ...(values.addresses.length === 0 ? {} : { add_addresses: newAddresses(values) }),
    ...(values.retireIds.length === 0 ? {} : { retire_address_ids: values.retireIds }),
    ...(preferencesChanged ? { preferences: preferencesOf(values) } : {}),
  });
  return parsed.success ? parsed.data : undefined;
}
