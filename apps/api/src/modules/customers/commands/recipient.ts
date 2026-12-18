import { recipientCreateSchema, recipientDeactivateSchema, recipientUpdateSchema } from '@gearlivo/contracts';
import { normalizePhone, ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { AnyCommand, BaseContext } from '../../../pipeline/define-command.ts';
import { redactCustomerPayload } from '../pii.ts';
import { activeVersion, carryContact, describeProblems, fail, insertVersion, issueCode, loadVersions, lockOwner, reproposeFirst, setRecipientDisplayName, settleLapsed, writeAudit } from '../shared.ts';
import type { CustomerDeps, FieldProblem } from '../shared.ts';

// CUR-004: only an address of this customer that has not been retired can be chosen.
async function addressIsChoosable(context: BaseContext, customerId: string, addressId: string): Promise<boolean> {
  const { rows } = await context.tx.query(`SELECT 1 FROM customers.customer_address WHERE org_id = $1 AND customer_id = $2 AND id = $3 AND retired_at IS NULL`, [
    context.actor.orgId,
    customerId,
    addressId,
  ]);
  return rows.length > 0;
}

// CUR-007: one active recipient per employee ID within a customer.
async function employeeIdTaken(context: BaseContext, customerId: string, employeeId: string, exceptRecipientId?: string): Promise<boolean> {
  const { rows } = await context.tx.query(
    `SELECT 1 FROM customers.recipient WHERE org_id = $1 AND customer_id = $2 AND employee_id = $3 AND status = 'active' AND ($4::uuid IS NULL OR id <> $4)`,
    [context.actor.orgId, customerId, employeeId, exceptRecipientId ?? null],
  );
  return rows.length > 0;
}

export function createRecipientCreate(deps: CustomerDeps): AnyCommand {
  return defineCommand({
    type: 'recipient.create',
    permission: 'recipient.manage',
    schemaVersion: 1,
    schema: recipientCreateSchema,
    redact: redactCustomerPayload('recipient.create'),
    rules: async (context) => {
      const { input, tx, actor, clock } = context;
      const customer = await lockOwner(context, 'customer', input.customer_id);
      if (!customer) return fail('NOT_FOUND');

      const problems: FieldProblem[] = [];
      let phone: string | null = null;
      if (input.phone !== undefined) {
        const parsed = normalizePhone(input.phone);
        if (parsed.ok) phone = parsed.value;
        else problems.push({ field: 'phone', key: 'cmd.error.validationFailed' });
      }
      if (input.delivery_address_id !== undefined && !(await addressIsChoosable(context, customer.id, input.delivery_address_id))) {
        problems.push({ field: 'delivery_address_id', key: 'cmd.error.validationFailed' });
      }
      if (input.employee_id !== undefined && (await employeeIdTaken(context, customer.id, input.employee_id))) {
        problems.push({ field: 'employee_id', key: 'cur.field.employeeIdTaken' });
      }
      if (problems.length > 0) return fail('VALIDATION_FAILED', describeProblems(problems));

      const inserted = await tx.query<{ id: string }>(
        `INSERT INTO customers.recipient (org_id, customer_id, employee_id, delivery_address_id, email_enabled, opted_out_notice_types, created_by, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8) RETURNING id`,
        [
          actor.orgId,
          customer.id,
          input.employee_id ?? null,
          input.delivery_address_id ?? null,
          input.preferences?.email_enabled ?? true,
          input.preferences?.opted_out_notice_types ?? [],
          actor.userId,
          clock.now(),
        ],
      );
      const recipientId = inserted.rows[0]?.id ?? '';
      const versionId = await insertVersion(context, { kind: 'recipient', ownerId: recipientId, name: input.name, email: input.email, phone, method: 'code' });
      await setRecipientDisplayName(context, recipientId, input.name);
      await issueCode(context, deps, versionId, input.email, 'first');
      await writeAudit(context, 'recipient.created', 'recipient.create', { recipient_id: recipientId, customer_id: customer.id, contact_version_id: versionId });
      return ok({ recipient_id: recipientId, row_version: 1, contact_version_id: versionId });
    },
  });
}

export function createRecipientUpdate(deps: CustomerDeps): AnyCommand {
  return defineCommand({
    type: 'recipient.update',
    permission: 'recipient.manage',
    schemaVersion: 1,
    schema: recipientUpdateSchema,
    redact: redactCustomerPayload('recipient.update'),
    rules: async (context) => {
      const { input, tx, actor, clock } = context;
      const owner = await lockOwner(context, 'recipient', input.recipient_id);
      if (!owner) return fail('NOT_FOUND');
      if (owner.row_version !== input.expected_version) return fail('STALE_STATE');

      const { rows } = await tx.query<{ employee_id: string | null; delivery_address_id: string | null }>(
        'SELECT employee_id, delivery_address_id FROM customers.recipient WHERE org_id = $1 AND id = $2',
        [actor.orgId, owner.id],
      );
      const current = rows[0];
      if (!current) return fail('NOT_FOUND');

      const problems: FieldProblem[] = [];
      let phone: string | null | undefined;
      if (input.phone !== undefined) {
        if (input.phone === null) phone = null;
        else {
          const parsed = normalizePhone(input.phone);
          if (parsed.ok) phone = parsed.value;
          else problems.push({ field: 'phone', key: 'cmd.error.validationFailed' });
        }
      }
      const employeeId = input.employee_id === undefined ? current.employee_id : input.employee_id;
      const reactivating = input.status === 'active' && owner.status !== 'active';
      const willBeActive = owner.status === 'active' || reactivating;
      if (willBeActive && employeeId !== null && (input.employee_id !== undefined || reactivating) && (await employeeIdTaken(context, owner.customer_id, employeeId, owner.id))) {
        problems.push({ field: 'employee_id', key: 'cur.field.employeeIdTaken' });
      }
      const addressId = input.delivery_address_id === undefined ? current.delivery_address_id : input.delivery_address_id;
      if (input.delivery_address_id && !(await addressIsChoosable(context, owner.customer_id, input.delivery_address_id))) {
        problems.push({ field: 'delivery_address_id', key: 'cmd.error.validationFailed' });
      }
      if (problems.length > 0) return fail('VALIDATION_FAILED', describeProblems(problems));

      const contactChanged = input.name !== undefined || phone !== undefined;
      const changed: string[] = [];
      if (input.employee_id !== undefined) changed.push('employee_id');
      if (input.delivery_address_id !== undefined) changed.push('delivery_address_id');
      if (input.preferences !== undefined) changed.push('preferences');
      if (reactivating) changed.push('status');
      if (!contactChanged && changed.length === 0) return fail('VALIDATION_FAILED', 'Nothing to change');

      const updated = await tx.query<{ row_version: number }>(
        `UPDATE customers.recipient
            SET employee_id = $3, delivery_address_id = $4, status = $5,
                email_enabled = coalesce($6::boolean, email_enabled), opted_out_notice_types = coalesce($7::text[], opted_out_notice_types),
                row_version = row_version + 1, updated_at = $8
          WHERE org_id = $1 AND id = $2
          RETURNING row_version`,
        [
          actor.orgId,
          owner.id,
          employeeId,
          addressId,
          willBeActive ? 'active' : 'inactive',
          input.preferences?.email_enabled ?? null,
          input.preferences?.opted_out_notice_types ?? null,
          clock.now(),
        ],
      );

      let versionId: string | undefined;
      if (contactChanged) {
        const versions = await loadVersions(context, 'recipient', owner.id);
        await settleLapsed(context, versions);
        const change = { name: input.name, phone };
        versionId = activeVersion(versions) ? await carryContact(context, 'recipient', owner.id, versions, change) : await reproposeFirst(context, deps, 'recipient', owner.id, versions, change);
        if (versionId) changed.push('contact');
      }
      await writeAudit(context, 'recipient.updated', 'recipient.update', { recipient_id: owner.id, fields: changed, contact_version_id: versionId ?? null });
      return ok({ recipient_id: owner.id, row_version: updated.rows[0]?.row_version ?? owner.row_version + 1, contact_version_id: versionId ?? null });
    },
  });
}

interface HeldItem {
  kind: 'asset' | 'line';
  id: string;
}

// CUR-009: the recipient is the current custodian of an asset, or is linked to a line that is reserved or out.
async function heldItems(context: BaseContext, recipientId: string): Promise<HeldItem[]> {
  const { rows } = await context.tx.query<HeldItem>(
    `SELECT 'asset' AS kind, m.asset_id AS id
       FROM (SELECT DISTINCT ON (asset_id) asset_id, to_custody_type, to_custody_ref
               FROM catalog.movement
              WHERE org_id = $1 AND asset_id IN (SELECT asset_id FROM catalog.movement WHERE org_id = $1 AND to_custody_type = 'recipient' AND to_custody_ref = $2)
              ORDER BY asset_id, seq DESC) m
      WHERE m.to_custody_type = 'recipient' AND m.to_custody_ref = $2
     UNION ALL
     SELECT 'line' AS kind, l.id FROM rental.rental_line l WHERE l.org_id = $1 AND l.recipient_id = $2 AND l.status IN ('reserved', 'out')`,
    [context.actor.orgId, recipientId],
  );
  return rows;
}

export function createRecipientDeactivate(): AnyCommand {
  return defineCommand({
    type: 'recipient.deactivate',
    permission: 'recipient.manage',
    schemaVersion: 1,
    schema: recipientDeactivateSchema,
    redact: redactCustomerPayload('recipient.deactivate'),
    rules: async (context) => {
      const { input, tx, actor, clock } = context;
      const owner = await lockOwner(context, 'recipient', input.recipient_id);
      if (!owner) return fail('NOT_FOUND');
      if (owner.row_version !== input.expected_version) return fail('STALE_STATE');
      if (owner.status !== 'active') return fail('VALIDATION_FAILED', 'The recipient is already inactive');

      const held = await heldItems(context, owner.id);
      if (held.length > 0) return fail('RECIPIENT_HOLDS_DEVICES', `Holds ${String(held.length)}: ${held.map((item) => `${item.kind}:${item.id}`).join(', ')}`);

      const updated = await tx.query<{ row_version: number }>(
        `UPDATE customers.recipient SET status = 'inactive', row_version = row_version + 1, updated_at = $3 WHERE org_id = $1 AND id = $2 RETURNING row_version`,
        [actor.orgId, owner.id, clock.now()],
      );
      await writeAudit(context, 'recipient.deactivated', 'recipient.deactivate', { recipient_id: owner.id });
      return ok({ recipient_id: owner.id, row_version: updated.rows[0]?.row_version ?? owner.row_version + 1 });
    },
  });
}
