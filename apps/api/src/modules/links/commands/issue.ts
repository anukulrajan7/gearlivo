import { linkIssueSchema } from '@gearlivo/contracts';
import type { LinkIssue } from '@gearlivo/contracts';
import { LINK_PURPOSE_CATALOG, computeLinkExpiry, ok } from '@gearlivo/domain';
import type { RandomSource } from '@gearlivo/domain';
import { defineCommand, transientResultKey } from '../../../pipeline/define-command.ts';
import type { BaseContext, RuleResult } from '../../../pipeline/define-command.ts';
import { newToken, sealSecret } from '../crypto.ts';
import type { LinkKeys } from '../crypto.ts';
import { fail, linkUrl } from '../shared.ts';
import { currentVerifiedContact, loadOrg, writeAudit } from '../store.ts';
import type { ContactOwnerKind } from '../store.ts';

export interface LinkIssueDeps {
  random: RandomSource;
  keys: LinkKeys;
  baseUrl: string;
}

interface Target {
  resourceKey: string;
  scope: Record<string, unknown>;
  contact: { kind: ContactOwnerKind; id: string };
}

// LNK-002: the target names exactly one resource, and it must be this organization's (RLS hides another organization's row, which gives NOT_FOUND).
// Slice 2 enables only handover_ack. Its resource is one rental line, the recipient on that line is the contact, and a returned or released line takes no link.
async function resolveTarget(context: BaseContext, input: LinkIssue): Promise<{ target: Target } | { error: RuleResult }> {
  if (input.purpose !== 'handover_ack') return { error: fail('VALIDATION_FAILED', 'Invalid fields: purpose') };
  const { rows } = await context.tx.query<{ id: string; rental_id: string; recipient_id: string; status: string }>(
    'SELECT id, rental_id, recipient_id, status FROM rental.rental_line WHERE org_id = $1 AND id = $2',
    [context.actor.orgId, input.target.rental_line_id],
  );
  const line = rows[0];
  if (!line) return { error: fail('NOT_FOUND') };
  if (line.status !== 'reserved' && line.status !== 'out') return { error: fail('VALIDATION_FAILED', 'Invalid fields: target') };
  return {
    target: {
      resourceKey: `rental_line:${line.id}`,
      scope: { rental_line_id: line.id, rental_id: line.rental_id, recipient_id: line.recipient_id, operations: [...LINK_PURPOSE_CATALOG.handover_ack.operations] },
      contact: { kind: 'recipient', id: line.recipient_id },
    },
  };
}

export function createLinkIssue(deps: LinkIssueDeps) {
  return defineCommand({
    type: 'link.issue',
    permission: 'link.issue',
    schemaVersion: 1,
    schema: linkIssueSchema,
    rules: async (context) => {
      const { input, tx, actor, clock } = context;
      const rule = LINK_PURPOSE_CATALOG[input.purpose];
      if (!rule.enabled) return fail('VALIDATION_FAILED', 'Invalid fields: purpose');

      const org = await loadOrg(tx, actor.orgId);
      if (!org) return fail('NOT_FOUND');
      const now = clock.now();

      const expiry = computeLinkExpiry({ now, rule, timeZone: org.timezone, hours: input.expires_in_hours, day: input.expires_on });
      if (!expiry.ok) return fail('VALIDATION_FAILED', `Invalid fields: ${input.expires_on === undefined ? 'expires_in_hours' : 'expires_on'}`);

      const maxUses = input.max_uses === undefined ? rule.defaultMaxUses : input.max_uses;
      if (rule.maxUsesCap !== null && (maxUses === null || maxUses > rule.maxUsesCap)) return fail('VALIDATION_FAILED', 'Invalid fields: max_uses');

      const requiresOtp = input.requires_otp ?? rule.otpMin;
      if (!requiresOtp && rule.otpMin) return fail('VALIDATION_FAILED', 'Invalid fields: requires_otp');

      const resolved = await resolveTarget(context, input);
      if ('error' in resolved) return resolved.error;
      const { target } = resolved;

      const contact = await currentVerifiedContact(tx, actor.orgId, target.contact.kind, target.contact.id);
      if (!contact) return fail('CONTACT_UNVERIFIED');

      // LNK-008: one live link per purpose and resource. The lock serializes concurrent issues so the revoke and the insert never interleave.
      await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`link-issue:${actor.orgId}:${input.purpose}:${target.resourceKey}`]);
      const replaced = await tx.query<{ id: string; link_ref: string }>(
        `UPDATE links.secure_link SET revoked_at = $4, revoke_reason = 'reissued'
          WHERE org_id = $1 AND purpose = $2 AND resource_key = $3 AND revoked_at IS NULL
          RETURNING id, link_ref`,
        [actor.orgId, input.purpose, target.resourceKey, now],
      );

      const { token, hash } = newToken(deps.random);
      const linkRef = `lnk_${Buffer.from(deps.random.bytes(8)).toString('hex')}`;
      const inserted = await tx.query<{ id: string }>(
        `INSERT INTO links.secure_link (org_id, link_ref, token_hash, purpose, resource_key, scope, contact_owner_kind, contact_owner_id, requires_otp, max_uses, expires_at, issued_by, command_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING id`,
        [actor.orgId, linkRef, hash, input.purpose, target.resourceKey, JSON.stringify(target.scope), target.contact.kind, target.contact.id, requiresOtp, maxUses, expiry.value, actor.userId, context.commandId, now],
      );
      const linkId = inserted.rows[0]?.id;
      if (linkId === undefined) throw new Error('link insert returned no row');

      for (const old of replaced.rows) {
        await writeAudit(tx, { orgId: actor.orgId, linkId: old.id, linkRef: old.link_ref, kind: 'reissue_revoked', actor: { kind: 'user', id: actor.userId }, commandId: context.commandId, at: now });
      }
      await writeAudit(tx, { orgId: actor.orgId, linkId, linkRef, kind: 'issued', actor: { kind: 'user', id: actor.userId }, commandId: context.commandId, at: now });

      const url = linkUrl(deps.baseUrl, token);
      if (input.email_it === true) {
        await context.outbox.add({
          topic: 'link.issued.email',
          payload: { to: contact.email, orgName: org.name, purpose: input.purpose, timezone: org.timezone, expiresAt: expiry.value.toISOString(), sealedUrl: sealSecret(deps.keys, 'url', url, deps.random) },
          idempotencyKey: linkRef,
        });
      }

      return ok({
        link_ref: linkRef,
        purpose: input.purpose,
        state: 'active',
        expires_at: expiry.value.toISOString(),
        max_uses: maxUses,
        requires_otp: requiresOtp,
        replaced_link_refs: replaced.rows.map((row) => row.link_ref),
        emailed: input.email_it === true,
        url_available: false,
        [transientResultKey]: { url, url_available: true },
      });
    },
  });
}
