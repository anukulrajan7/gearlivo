import { contactChangeProposeSchema, contactResendVerificationSchema, contactVerifySchema } from '@gearlivo/contracts';
import type { ContactVerify } from '@gearlivo/contracts';
import { OTP_MAX_RESENDS, OTP_MAX_WRONG, normalizePhone, ok, otpMatches } from '@gearlivo/domain';
import { defineCommand } from '../../../pipeline/define-command.ts';
import type { AnyCommand, BaseContext, CommandContext, DomainError } from '../../../pipeline/define-command.ts';
import { redactCustomerPayload } from '../pii.ts';
import {
  activeVersion,
  appendContactEvent,
  customerName,
  fail,
  insertVersion,
  invalidateLiveCodes,
  issueCode,
  loadVersions,
  lockOwner,
  pendingVersion,
  publish,
  retireProposal,
  setRecipientDisplayName,
  settleLapsed,
  writeAudit,
} from '../shared.ts';
import type { CustomerDeps, OwnerKind, VersionRow } from '../shared.ts';

interface CodeRow {
  id: string;
  salt: string;
  code_hash: string;
  expires_at: Date;
  attempts: number;
}

// Runs in the onRejected transaction: a refused command rolled back, but its lapsed proposals must still be closed.
async function closeLapsedAfterRejection(context: BaseContext, kind: OwnerKind, ownerId: string): Promise<VersionRow[]> {
  const versions = await loadVersions(context, kind, ownerId);
  await settleLapsed(context, versions);
  return versions;
}

async function ownerDetails(context: BaseContext, kind: OwnerKind, ownerId: string): Promise<{ customerId: string; status: string } | undefined> {
  const owner = await lockOwner(context, kind, ownerId);
  return owner ? { customerId: owner.customer_id, status: owner.status } : undefined;
}

export function createContactChangePropose(deps: CustomerDeps): AnyCommand {
  return defineCommand({
    type: 'contact.change.propose',
    permission: 'contact.change',
    schemaVersion: 1,
    schema: contactChangeProposeSchema,
    redact: redactCustomerPayload('contact.change.propose'),
    rules: async (context) => {
      const { input } = context;
      const owner = await ownerDetails(context, input.owner_kind, input.owner_id);
      if (!owner) return fail('NOT_FOUND');
      if (owner.status !== 'active') return fail('RECIPIENT_INACTIVE');

      let phone: string | null | undefined;
      if (input.phone !== undefined) {
        if (input.phone === null) phone = null;
        else {
          const parsed = normalizePhone(input.phone);
          if (!parsed.ok) return fail('VALIDATION_FAILED', 'Invalid fields: phone (cmd.error.validationFailed)');
          phone = parsed.value;
        }
      }

      const versions = await loadVersions(context, input.owner_kind, input.owner_id);
      const active = activeVersion(versions);
      if (active?.email === input.email) return fail('VALIDATION_FAILED', 'Invalid fields: email (cur.field.sameEmail)');

      await settleLapsed(context, versions);
      const earlier = pendingVersion(versions);
      if (earlier) await retireProposal(context, earlier);

      const base = active ?? earlier;
      const name = input.name ?? base?.name;
      if (name === undefined) return fail('VALIDATION_FAILED', 'Invalid fields: name (cmd.error.validationFailed)');
      const versionId = await insertVersion(context, {
        kind: input.owner_kind,
        ownerId: input.owner_id,
        name,
        email: input.email,
        phone: phone === undefined ? (base?.phone ?? null) : phone,
        method: 'code',
      });
      await issueCode(context, deps, versionId, input.email, active ? 'change' : 'first');
      if (input.owner_kind === 'recipient' && !active) await setRecipientDisplayName(context, input.owner_id, name);
      await writeAudit(context, 'contact.proposed', 'contact.change.propose', {
        owner_kind: input.owner_kind,
        owner_id: input.owner_id,
        contact_version_id: versionId,
        cancelled_version_id: earlier?.id ?? null,
        fields: ['email', ...(input.name !== undefined ? ['name'] : []), ...(phone !== undefined ? ['phone'] : [])],
      });
      return ok({ contact_version_id: versionId, status: 'pending_verification', cancelled_version_id: earlier?.id ?? null });
    },
  });
}

// CUR-017: a wrong guess is counted even though the command was refused. The counter moves in one atomic UPDATE, so parallel guesses cannot undercount.
async function countWrongGuess(context: CommandContext<ContactVerify>, rejection: DomainError): Promise<DomainError | undefined> {
  const { input, tx, actor, clock } = context;
  const versions = await closeLapsedAfterRejection(context, input.owner_kind, input.owner_id);
  if (rejection.code !== 'OTP_INVALID') return undefined;
  const pending = pendingVersion(versions);
  if (!pending) return undefined;
  const { rows } = await tx.query<CodeRow>(
    `SELECT id, salt, code_hash, expires_at, attempts FROM customers.verification_code
      WHERE org_id = $1 AND contact_version_id = $2 AND used_at IS NULL AND invalidated_at IS NULL`,
    [actor.orgId, pending.id],
  );
  const live = rows[0];
  if (!live || live.expires_at.getTime() <= clock.now().getTime() || otpMatches(live.salt, input.code, live.code_hash)) return undefined;
  const counted = await tx.query<{ attempts: number }>(
    `UPDATE customers.verification_code
        SET attempts = attempts + 1, invalidated_at = CASE WHEN attempts + 1 >= $3 THEN $4::timestamptz ELSE invalidated_at END
      WHERE org_id = $1 AND id = $2 AND used_at IS NULL AND invalidated_at IS NULL
      RETURNING attempts`,
    [actor.orgId, live.id, OTP_MAX_WRONG, clock.now()],
  );
  return (counted.rows[0]?.attempts ?? OTP_MAX_WRONG) >= OTP_MAX_WRONG ? { code: 'RATE_LIMITED' } : undefined;
}

export function createContactVerify(): AnyCommand {
  return defineCommand({
    type: 'contact.verify',
    permission: 'contact.change',
    schemaVersion: 1,
    schema: contactVerifySchema,
    redact: redactCustomerPayload('contact.verify'),
    onRejected: countWrongGuess,
    rules: async (context) => {
      const { input, tx, actor, clock } = context;
      if (input.channel === 'phone') return fail('VALIDATION_FAILED', 'Invalid fields: channel (cur.error.phoneVerifyUnavailable)');
      const owner = await ownerDetails(context, input.owner_kind, input.owner_id);
      if (!owner) return fail('NOT_FOUND');

      const versions = await loadVersions(context, input.owner_kind, input.owner_id);
      await settleLapsed(context, versions);
      const pending = pendingVersion(versions);
      if (!pending) return fail('OTP_INVALID');

      const { rows } = await tx.query<CodeRow>(
        `SELECT id, salt, code_hash, expires_at, attempts FROM customers.verification_code
          WHERE org_id = $1 AND contact_version_id = $2 AND used_at IS NULL AND invalidated_at IS NULL`,
        [actor.orgId, pending.id],
      );
      const live = rows[0];
      if (!live || live.expires_at.getTime() <= clock.now().getTime()) return fail('OTP_INVALID');

      if (!otpMatches(live.salt, input.code, live.code_hash)) return fail('OTP_INVALID');

      const claimed = await tx.query(`UPDATE customers.verification_code SET used_at = $3 WHERE org_id = $1 AND id = $2 AND used_at IS NULL AND invalidated_at IS NULL`, [
        actor.orgId,
        live.id,
        clock.now(),
      ]);
      if (claimed.rowCount === 0) return fail('OTP_INVALID');

      const previous = activeVersion(versions);
      await appendContactEvent(context, pending.id, 'verified');
      if (previous) await appendContactEvent(context, previous.id, 'superseded');
      if (input.owner_kind === 'recipient') await setRecipientDisplayName(context, input.owner_id, pending.name);
      if (previous && previous.email !== pending.email) {
        const name = await customerName(context, owner.customerId);
        await publish(context, 'contact.changed.email', previous.id, { to: previous.email, customerName: name, changedOn: clock.now().toISOString().slice(0, 10) });
      }
      await writeAudit(context, 'contact.verified', 'contact.verify', {
        owner_kind: input.owner_kind,
        owner_id: input.owner_id,
        contact_version_id: pending.id,
        superseded_version_id: previous?.id ?? null,
      });
      return ok({ contact_version_id: pending.id, status: 'active', superseded_version_id: previous?.id ?? null });
    },
  });
}

export function createContactResendVerification(deps: CustomerDeps): AnyCommand {
  return defineCommand({
    type: 'contact.resendVerification',
    permission: 'contact.change',
    schemaVersion: 1,
    schema: contactResendVerificationSchema,
    redact: redactCustomerPayload('contact.resendVerification'),
    onRejected: async (context) => {
      await closeLapsedAfterRejection(context, context.input.owner_kind, context.input.owner_id);
      return undefined;
    },
    rules: async (context) => {
      const { input, tx, actor } = context;
      const owner = await ownerDetails(context, input.owner_kind, input.owner_id);
      if (!owner) return fail('NOT_FOUND');

      const versions = await loadVersions(context, input.owner_kind, input.owner_id);
      await settleLapsed(context, versions);
      const pending = pendingVersion(versions);
      if (!pending) return fail('OTP_INVALID');

      const issued = await tx.query<{ n: string }>('SELECT count(*)::text AS n FROM customers.verification_code WHERE org_id = $1 AND contact_version_id = $2', [actor.orgId, pending.id]);
      if (Number(issued.rows[0]?.n ?? '0') > OTP_MAX_RESENDS) return fail('RATE_LIMITED');

      await invalidateLiveCodes(context, pending.id);
      await issueCode(context, deps, pending.id, pending.email, activeVersion(versions) ? 'change' : 'first');
      await writeAudit(context, 'contact.codeResent', 'contact.resendVerification', { owner_kind: input.owner_kind, owner_id: input.owner_id, contact_version_id: pending.id });
      return ok({ contact_version_id: pending.id, resends_left: OTP_MAX_RESENDS - Number(issued.rows[0]?.n ?? '0') });
    },
  });
}
