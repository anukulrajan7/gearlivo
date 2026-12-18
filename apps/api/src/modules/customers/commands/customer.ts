import { customerCreateSchema, customerUpdateSchema } from '@gearlivo/contracts';
import type { CustomerCreate, CustomerUpdate } from '@gearlivo/contracts';
import { gstinStateCode, isPin, legalNameKey, normalizeGstin, normalizePhone, ok, resolveGstState } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { AnyCommand, BaseContext } from '../../../pipeline/define-command.ts';
import { redactCustomerPayload } from '../pii.ts';
import { activeVersion, carryContact, describeProblems, fail, insertVersion, issueCode, loadVersions, lockOwner, reproposeFirst, settleLapsed, writeAudit } from '../shared.ts';
import type { CustomerDeps, FieldProblem } from '../shared.ts';

interface AddressInput {
  label?: string | undefined;
  lines?: string | undefined;
  city?: string | undefined;
  state?: string | undefined;
  pin?: string | undefined;
}

// state is stored as the GST table code (CUR-048). Free text that is not in the table is refused.
function checkAddress(field: string, address: AddressInput, problems: FieldProblem[], stateKey: string): string | undefined {
  const code = address.state === undefined || address.state === '' ? undefined : resolveGstState(address.state);
  if (code === undefined) problems.push({ field: `${field}.state`, key: stateKey });
  if (address.pin !== undefined && !isPin(address.pin)) problems.push({ field: `${field}.pin`, key: 'cur.field.pin' });
  return code;
}

interface Duplicate {
  customer_id: string;
}

// CUR-003: same normalized legal name or same GSTIN in the organization. A warning, never a block. Ids only: the result is copied to command_log (CUR-035).
async function findDuplicates(context: BaseContext, selfId: string | undefined, key: string, gstin: string | null): Promise<Duplicate[]> {
  const { rows } = await context.tx.query<Duplicate>(
    `SELECT id AS customer_id FROM customers.customer
      WHERE org_id = $1 AND ($4::uuid IS NULL OR id <> $4) AND (legal_name_key = $2 OR ($3::text IS NOT NULL AND gstin = $3))
      ORDER BY created_at LIMIT 10`,
    [context.actor.orgId, key, gstin, selfId ?? null],
  );
  return rows;
}

function warningsFor(duplicates: readonly Duplicate[], gstin: string | null, stateCode: string | null | undefined): Record<string, unknown>[] {
  const warnings: Record<string, unknown>[] = [];
  if (duplicates.length > 0) warnings.push({ code: 'POSSIBLE_DUPLICATE', matches: duplicates });
  if (gstin !== null && stateCode !== null && stateCode !== undefined && gstinStateCode(gstin) !== stateCode) warnings.push({ code: 'cur.field.stateMismatch' });
  return warnings;
}

interface CustomerRow {
  id: string;
  legal_name: string;
  gstin: string | null;
  billing_address_lines: string | null;
  billing_city: string | null;
  billing_state: string | null;
  billing_pin: string | null;
  row_version: number;
}

export function createCustomerCreate(deps: CustomerDeps): AnyCommand {
  return defineCommand({
    type: 'customer.create',
    permission: 'customer.manage',
    schemaVersion: 1,
    schema: customerCreateSchema,
    redact: redactCustomerPayload('customer.create'),
    rules: async (context) => {
      const { input, tx, actor, clock } = context;
      const problems: FieldProblem[] = [];
      let gstin: string | null = null;
      if (input.gstin !== undefined && input.gstin !== '') {
        const parsed = normalizeGstin(input.gstin);
        if (parsed.ok) gstin = parsed.value;
        else problems.push({ field: 'gstin', key: parsed.error });
      }
      let phone: string | null = null;
      if (input.billing_contact.phone !== undefined) {
        const parsed = normalizePhone(input.billing_contact.phone);
        if (parsed.ok) phone = parsed.value;
        else problems.push({ field: 'billing_contact.phone', key: 'cmd.error.validationFailed' });
      }
      const billingState = input.billing_address ? checkAddress('billing_address', input.billing_address, problems, 'cur.field.stateRequired') : undefined;
      const delivery = (input.delivery_addresses ?? []).map((address, index) => ({ address, state: checkAddress(`delivery_addresses.${String(index)}`, address, problems, 'cur.field.stateRequired') }));
      if (problems.length > 0) return fail('VALIDATION_FAILED', describeProblems(problems));

      const key = legalNameKey(input.legal_name);
      if (key === '') return fail('VALIDATION_FAILED', describeProblems([{ field: 'legal_name', key: 'cmd.error.validationFailed' }]));
      const duplicates = await findDuplicates(context, undefined, key, gstin);

      const inserted = await tx.query<{ id: string }>(
        `INSERT INTO customers.customer (org_id, legal_name, legal_name_key, gstin, billing_address_lines, billing_city, billing_state, billing_pin,
                                         email_enabled, opted_out_notice_types, created_by, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12) RETURNING id`,
        [
          actor.orgId,
          input.legal_name,
          key,
          gstin,
          input.billing_address?.lines ?? null,
          input.billing_address?.city ?? null,
          billingState ?? null,
          input.billing_address?.pin ?? null,
          input.preferences?.email_enabled ?? true,
          input.preferences?.opted_out_notice_types ?? [],
          actor.userId,
          clock.now(),
        ],
      );
      const customerId = inserted.rows[0]?.id ?? '';
      for (const { address, state } of delivery) {
        await tx.query(
          `INSERT INTO customers.customer_address (org_id, customer_id, label, lines, city, state, pin, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [actor.orgId, customerId, address.label, address.lines, address.city, state, address.pin, clock.now()],
        );
      }
      const versionId = await insertVersion(context, { kind: 'customer', ownerId: customerId, name: input.billing_contact.name, email: input.billing_contact.email, phone, method: 'code' });
      await issueCode(context, deps, versionId, input.billing_contact.email, 'first');

      const warnings = warningsFor(duplicates, gstin, billingState);
      await writeAudit(context, 'customer.created', 'customer.create', {
        customer_id: customerId,
        contact_version_id: versionId,
        warnings_shown: warnings.map((w) => w['code']),
        duplicate_customer_ids: duplicates.map((d) => d.customer_id),
      });
      return ok({ customer_id: customerId, row_version: 1, contact_version_id: versionId, warnings });
    },
  });
}

export function createCustomerUpdate(deps: CustomerDeps): AnyCommand {
  return defineCommand({
    type: 'customer.update',
    permission: 'customer.manage',
    schemaVersion: 1,
    schema: customerUpdateSchema,
    redact: redactCustomerPayload('customer.update'),
    rules: async (context) => {
      const { input, tx, actor, clock } = context;
      const owner = await lockOwner(context, 'customer', input.customer_id);
      if (!owner) return fail('NOT_FOUND');
      if (owner.row_version !== input.expected_version) return fail('STALE_STATE');

      const { rows } = await tx.query<CustomerRow>(
        `SELECT id, legal_name, gstin, billing_address_lines, billing_city, billing_state, billing_pin, row_version FROM customers.customer WHERE org_id = $1 AND id = $2`,
        [actor.orgId, input.customer_id],
      );
      const current = rows[0];
      if (!current) return fail('NOT_FOUND');

      const problems: FieldProblem[] = [];
      const changed: string[] = [];
      let gstin = current.gstin;
      if (input.gstin !== undefined) {
        if (input.gstin === null || input.gstin === '') gstin = null;
        else {
          const parsed = normalizeGstin(input.gstin);
          if (parsed.ok) gstin = parsed.value;
          else problems.push({ field: 'gstin', key: parsed.error });
        }
        if (gstin !== current.gstin) changed.push('gstin');
      }
      const legalName = input.legal_name ?? current.legal_name;
      if (legalName !== current.legal_name) changed.push('legal_name');
      const key = legalNameKey(legalName);
      if (key === '') problems.push({ field: 'legal_name', key: 'cmd.error.validationFailed' });

      let billing = { lines: current.billing_address_lines, city: current.billing_city, state: current.billing_state, pin: current.billing_pin };
      if (input.billing_address !== undefined) {
        if (input.billing_address === null) billing = { lines: null, city: null, state: null, pin: null };
        else {
          const state = checkAddress('billing_address', input.billing_address, problems, 'cur.field.stateRequired');
          billing = { lines: input.billing_address.lines, city: input.billing_address.city, state: state ?? null, pin: input.billing_address.pin };
        }
        changed.push('billing_address');
      }

      const additions = (input.add_addresses ?? []).map((address, index) => ({ address, state: checkAddress(`add_addresses.${String(index)}`, address, problems, 'cur.field.stateRequired') }));
      const patches = (input.update_addresses ?? []).map((patch, index) => {
        const field = `update_addresses.${String(index)}`;
        const state = patch.state === undefined ? undefined : checkAddress(field, patch, problems, 'cur.field.stateRequired');
        if (patch.state === undefined && patch.pin !== undefined && !isPin(patch.pin)) problems.push({ field: `${field}.pin`, key: 'cur.field.pin' });
        return { patch, state };
      });

      let phone: string | null | undefined;
      if (input.billing_contact?.phone !== undefined) {
        if (input.billing_contact.phone === null) phone = null;
        else {
          const parsed = normalizePhone(input.billing_contact.phone);
          if (parsed.ok) phone = parsed.value;
          else problems.push({ field: 'billing_contact.phone', key: 'cmd.error.validationFailed' });
        }
      }
      if (problems.length > 0) return fail('VALIDATION_FAILED', describeProblems(problems));

      const retireIds = input.retire_address_ids ?? [];
      const addressIds = [...patches.map((p) => p.patch.address_id), ...retireIds];
      if (addressIds.length > 0) {
        const found = await tx.query<{ id: string }>(`SELECT id FROM customers.customer_address WHERE org_id = $1 AND customer_id = $2 AND id = ANY($3::uuid[])`, [
          actor.orgId,
          current.id,
          addressIds,
        ]);
        if (new Set(found.rows.map((r) => r.id)).size !== new Set(addressIds).size) return fail('NOT_FOUND');
      }

      const prefsChanged = input.preferences !== undefined;
      const contactChanged = input.billing_contact?.name !== undefined || phone !== undefined;
      const addressesChanged = additions.length > 0 || patches.length > 0 || retireIds.length > 0;
      if (changed.length === 0 && !prefsChanged && !contactChanged && !addressesChanged) return fail('VALIDATION_FAILED', 'Nothing to change');

      const duplicates = changed.includes('legal_name') || changed.includes('gstin') ? await findDuplicates(context, current.id, key, gstin) : [];

      const updated = await tx.query<{ row_version: number }>(
        `UPDATE customers.customer
            SET legal_name = $3, legal_name_key = $4, gstin = $5, billing_address_lines = $6, billing_city = $7, billing_state = $8, billing_pin = $9,
                email_enabled = coalesce($10::boolean, email_enabled), opted_out_notice_types = coalesce($11::text[], opted_out_notice_types),
                row_version = row_version + 1, updated_at = $12
          WHERE org_id = $1 AND id = $2
          RETURNING row_version`,
        [
          actor.orgId,
          current.id,
          legalName,
          key,
          gstin,
          billing.lines,
          billing.city,
          billing.state,
          billing.pin,
          input.preferences?.email_enabled ?? null,
          input.preferences?.opted_out_notice_types ?? null,
          clock.now(),
        ],
      );
      if (prefsChanged) changed.push('preferences');

      for (const { address, state } of additions) {
        await tx.query(`INSERT INTO customers.customer_address (org_id, customer_id, label, lines, city, state, pin, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, [
          actor.orgId,
          current.id,
          address.label,
          address.lines,
          address.city,
          state,
          address.pin,
          clock.now(),
        ]);
      }
      for (const { patch, state } of patches) {
        await tx.query(
          `UPDATE customers.customer_address
              SET label = coalesce($3, label), lines = coalesce($4, lines), city = coalesce($5, city), state = coalesce($6, state), pin = coalesce($7, pin)
            WHERE org_id = $1 AND id = $2`,
          [actor.orgId, patch.address_id, patch.label ?? null, patch.lines ?? null, patch.city ?? null, state ?? null, patch.pin ?? null],
        );
      }
      if (retireIds.length > 0) {
        await tx.query(`UPDATE customers.customer_address SET retired_at = $3 WHERE org_id = $1 AND id = ANY($2::uuid[]) AND retired_at IS NULL`, [actor.orgId, retireIds, clock.now()]);
      }
      if (addressesChanged) changed.push('delivery_addresses');

      let carriedVersionId: string | undefined;
      if (contactChanged) {
        const versions = await loadVersions(context, 'customer', current.id);
        await settleLapsed(context, versions);
        const change = { name: input.billing_contact?.name, phone };
        carriedVersionId = activeVersion(versions) ? await carryContact(context, 'customer', current.id, versions, change) : await reproposeFirst(context, deps, 'customer', current.id, versions, change);
        if (carriedVersionId) changed.push('billing_contact');
      }

      const warnings = warningsFor(duplicates, gstin, billing.state);
      await writeAudit(context, 'customer.updated', 'customer.update', {
        customer_id: current.id,
        fields: changed,
        contact_version_id: carriedVersionId ?? null,
        warnings_shown: warnings.map((w) => w['code']),
        duplicate_customer_ids: duplicates.map((d) => d.customer_id),
      });
      return ok({ customer_id: current.id, row_version: updated.rows[0]?.row_version ?? current.row_version + 1, contact_version_id: carriedVersionId ?? null, warnings });
    },
  });
}

export type { CustomerCreate, CustomerUpdate };
