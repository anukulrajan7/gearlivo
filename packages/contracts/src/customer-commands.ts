import { z } from 'zod';

// Payload shapes of the customers commands (spec section 5). Strict objects: an unknown key is VALIDATION_FAILED.
// The email of an existing contact is never a field of an update (CUR-005, CUR-008): the key is declared as `never` so the
// field error names the contact change flow instead of "unrecognized key".

const uuid = z.uuid();
const expectedVersion = z.number().int().min(1);
const email = z.email().max(254).transform((value) => value.trim().toLowerCase());
const emailLocked = z.never({ error: 'cur.form.emailLocked' }).optional();
const personName = z.string().trim().min(1).max(200);
const phone = z.string().trim().min(1).max(30);

export const ownerKinds = ['customer', 'recipient'] as const;

// notice.type values a contact may opt out of (CUR-028). `otp` and `contact_changed` are not here on purpose: they can never be opted out.
export const optOutNoticeTypes = ['rental_reserved', 'handover_acknowledged', 'line_returned', 'return_due_soon', 'return_overdue', 'action_status_changed', 'link_issued'] as const;

const preferences = z.strictObject({
  email_enabled: z.boolean().optional(),
  opted_out_notice_types: z.array(z.enum(optOutNoticeTypes)).max(optOutNoticeTypes.length).optional(),
});

const address = z.strictObject({
  label: z.string().trim().min(1).max(60),
  lines: z.string().trim().min(1).max(300),
  city: z.string().trim().min(1).max(80),
  state: z.string().trim().min(1).max(80),
  pin: z.string().trim(),
});

// state is optional here so a missing one reaches the rules and gets the field error cur.field.stateRequired (CUR-048).
const billingAddress = z.strictObject({
  lines: z.string().trim().min(1).max(300),
  city: z.string().trim().min(1).max(80),
  state: z.string().trim().max(80).optional(),
  pin: z.string().trim(),
});

const addressPatch = z.strictObject({
  address_id: uuid,
  label: z.string().trim().min(1).max(60).optional(),
  lines: z.string().trim().min(1).max(300).optional(),
  city: z.string().trim().min(1).max(80).optional(),
  state: z.string().trim().min(1).max(80).optional(),
  pin: z.string().trim().optional(),
});

export const customerCreateSchema = z.strictObject({
  legal_name: z.string().trim().min(1).max(200),
  gstin: z.string().trim().optional(),
  billing_address: billingAddress.optional(),
  billing_contact: z.strictObject({ name: personName, email, phone: phone.optional() }),
  delivery_addresses: z.array(address).max(50).optional(),
  preferences: preferences.optional(),
});

export const customerUpdateSchema = z.strictObject({
  customer_id: uuid,
  expected_version: expectedVersion,
  legal_name: z.string().trim().min(1).max(200).optional(),
  gstin: z.string().trim().nullable().optional(),
  billing_address: billingAddress.nullable().optional(),
  billing_contact: z.strictObject({ name: personName.optional(), phone: phone.nullable().optional(), email: emailLocked }).optional(),
  add_addresses: z.array(address).max(50).optional(),
  update_addresses: z.array(addressPatch).max(50).optional(),
  retire_address_ids: z.array(uuid).max(50).optional(),
  preferences: preferences.optional(),
});

export const recipientCreateSchema = z.strictObject({
  customer_id: uuid,
  name: personName,
  email,
  phone: phone.optional(),
  employee_id: z.string().trim().min(1).max(60).optional(),
  delivery_address_id: uuid.optional(),
  preferences: preferences.optional(),
});

export const recipientUpdateSchema = z.strictObject({
  recipient_id: uuid,
  expected_version: expectedVersion,
  name: personName.optional(),
  phone: phone.nullable().optional(),
  employee_id: z.string().trim().min(1).max(60).nullable().optional(),
  delivery_address_id: uuid.nullable().optional(),
  preferences: preferences.optional(),
  status: z.literal('active').optional(),
  email: emailLocked,
});

export const recipientDeactivateSchema = z.strictObject({
  recipient_id: uuid,
  expected_version: expectedVersion,
});

export const contactChangeProposeSchema = z.strictObject({
  owner_kind: z.enum(ownerKinds),
  owner_id: uuid,
  email,
  name: personName.optional(),
  phone: phone.nullable().optional(),
});

export const contactVerifySchema = z.strictObject({
  owner_kind: z.enum(ownerKinds),
  owner_id: uuid,
  code: z.string().regex(/^\d{6}$/),
  channel: z.enum(['email', 'phone']).default('email'),
});

export const contactResendVerificationSchema = z.strictObject({
  owner_kind: z.enum(ownerKinds),
  owner_id: uuid,
});

export type CustomerCreate = z.output<typeof customerCreateSchema>;
export type CustomerUpdate = z.output<typeof customerUpdateSchema>;
export type RecipientCreate = z.output<typeof recipientCreateSchema>;
export type RecipientUpdate = z.output<typeof recipientUpdateSchema>;
export type RecipientDeactivate = z.output<typeof recipientDeactivateSchema>;
export type ContactChangePropose = z.output<typeof contactChangeProposeSchema>;
export type ContactVerify = z.output<typeof contactVerifySchema>;
export type ContactResendVerification = z.output<typeof contactResendVerificationSchema>;
