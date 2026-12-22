import { approvalPolicyUpdateSchema, orgCreateSchema, orgSettingsUpdateSchema } from '@gearlivo/contracts';
import type { ApprovalPolicyPoints } from '@gearlivo/contracts';
import { err, ok } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { AnyCommand } from '../../../pipeline/define-command.ts';
import { lifecycleBlock, writeAudit } from '../shared.ts';

// WSP-023: deposit adjustment is always on. Charges and fees start on at ₹2,000 (RF-OQ-04, founder 2026-12-18). The others are off until the owner turns them on.
export const defaultApprovalPoints: ApprovalPolicyPoints = {
  depositAdjustment: { enabled: true, thresholdPaise: null },
  chargeFee: { enabled: true, thresholdPaise: 200_000 },
  cancellationAfterReservation: { enabled: false, thresholdPaise: null },
  replacement: { enabled: false, thresholdPaise: null },
  extension: { enabled: false, thresholdPaise: null },
  vendorCostOverEstimate: { enabled: false, thresholdPaise: null },
};

// Personal fields keep only the field name and a changed flag in the audit event (WSP-059).
const settingColumns = {
  name: { column: 'name', personal: false },
  businessContactEmail: { column: 'business_contact_email', personal: true },
  businessPhone: { column: 'business_phone', personal: true },
  timezone: { column: 'timezone', personal: false },
  workingHours: { column: 'working_hours', personal: false },
  operationsCanSetRates: { column: 'operations_can_set_rates', personal: false },
} as const;

type SettingKey = keyof typeof settingColumns;

const settingKeys = Object.keys(settingColumns) as SettingKey[];

export function createOrgCommands(): AnyCommand[] {
  // Runs in a user-scope transaction whose organization context is the new organization (user-commands.ts).
  const create = defineCommand({
    type: 'org.create',
    permission: 'org.create',
    schemaVersion: 1,
    schema: orgCreateSchema,
    rules: async ({ tx, input, actor, commandId }) => {
      if (!input.termsAccepted) return err({ code: 'LEGAL_ACCEPTANCE_REQUIRED', detail: 'Accept the Terms to create a workspace.' });
      const orgId = actor.orgId;
      await tx.query(
        `INSERT INTO identity.organization (org_id, name, kind, lifecycle_state, timezone, business_contact_email, business_phone, fleet_size_band, start_choice, created_by)
         VALUES ($1, $2, 'real', 'trial', $3, $4, $5, $6, $7, $8)`,
        [orgId, input.name, input.timezone, input.businessContactEmail, input.businessPhone ?? null, input.fleetSizeBand ?? null, input.startChoice, actor.userId],
      );
      await tx.query('SELECT identity.create_org_owner_member($1)', [actor.userId]);
      await tx.query(`INSERT INTO identity.org_lifecycle_event (org_id, old_state, new_state, reason_code, requested_by) VALUES ($1, NULL, 'trial', 'trial_started', 'system')`, [orgId]);
      await tx.query('INSERT INTO identity.approval_policy (org_id, version, points, created_by) VALUES ($1, 1, $2::jsonb, $3)', [orgId, JSON.stringify(defaultApprovalPoints), actor.userId]);
      await writeAudit(tx, { actorId: actor.userId, orgId, commandId }, 'org.created', 'org.create', {
        timezone: input.timezone,
        fleetSizeBand: input.fleetSizeBand ?? null,
        startChoice: input.startChoice,
        termsAccepted: true,
      });
      return ok({ orgId, lifecycleState: 'trial', startChoice: input.startChoice });
    },
  });

  const updateSettings = defineCommand({
    type: 'org.settings.update',
    permission: 'org.settings.manage',
    schemaVersion: 1,
    schema: orgSettingsUpdateSchema,
    rules: async ({ tx, input, actor, commandId }) => {
      const blocked = await lifecycleBlock(tx, 'org.settings.update');
      if (blocked) return err(blocked);
      const { rows } = await tx.query<Record<string, unknown>>(
        'SELECT name, business_contact_email, business_phone, timezone, working_hours, operations_can_set_rates FROM identity.organization FOR UPDATE',
      );
      const before = rows[0];
      if (!before) return err({ code: 'NOT_FOUND' });

      const sets: string[] = [];
      const values: unknown[] = [];
      const changes: Record<string, unknown>[] = [];
      for (const key of settingKeys) {
        const next = input[key];
        if (next === undefined) continue;
        const { column, personal } = settingColumns[key];
        const old = before[column];
        if (JSON.stringify(old) === JSON.stringify(next)) continue;
        values.push(column === 'working_hours' ? JSON.stringify(next) : next);
        sets.push(`${column} = $${String(values.length)}${column === 'working_hours' ? '::jsonb' : ''}`);
        changes.push(personal ? { field: column, changed: true } : { field: column, old, new: next });
      }
      if (sets.length === 0) return ok({ changed: [] });
      await tx.query(`UPDATE identity.organization SET ${sets.join(', ')}`, values);
      await writeAudit(tx, { actorId: actor.userId, orgId: actor.orgId, commandId }, 'org.settings.updated', 'org.settings.update', { changes });
      return ok({ changed: changes.map((change) => change['field']) });
    },
  });

  // WSP-025: every save is a new version row. Earlier versions are never edited.
  const updateApprovalPolicy = defineCommand({
    type: 'approvalPolicy.update',
    permission: 'approvalPolicy.manage',
    schemaVersion: 1,
    schema: approvalPolicyUpdateSchema,
    rules: async ({ tx, input, actor, commandId }) => {
      const blocked = await lifecycleBlock(tx, 'approvalPolicy.update');
      if (blocked) return err(blocked);
      await tx.query('SELECT org_id FROM identity.organization FOR UPDATE');
      const latest = await tx.query<{ version: number; points: unknown }>('SELECT version, points FROM identity.approval_policy ORDER BY version DESC LIMIT 1');
      const previous = latest.rows[0];
      const version = (previous?.version ?? 0) + 1;
      await tx.query('INSERT INTO identity.approval_policy (org_id, version, points, created_by) VALUES ($1, $2, $3::jsonb, $4)', [actor.orgId, version, JSON.stringify(input.points), actor.userId]);
      await writeAudit(tx, { actorId: actor.userId, orgId: actor.orgId, commandId }, 'approvalPolicy.updated', 'approvalPolicy.update', {
        oldVersion: previous?.version ?? null,
        newVersion: version,
        old: previous?.points ?? null,
        new: input.points,
      });
      return ok({ version });
    },
  });

  return [create, updateSettings, updateApprovalPolicy];
}
