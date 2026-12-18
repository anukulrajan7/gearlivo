import type { RandomSource } from '@gearlivo/domain';
import type { Tx } from '../../pipeline/db.ts';
import { hashBytes, newOtpCode, otpHash, sameBytes, sealSecret } from './crypto.ts';
import type { LinkKeys } from './crypto.ts';
import type { LinkLimits } from './config.ts';
import { currentVerifiedContact, writeAudit } from './store.ts';
import type { LinkRow } from './store.ts';

export type OtpRequestOutcome = { kind: 'sent'; email: string; expiresInSeconds: number } | { kind: 'contact_unavailable' };

interface OtpDeps {
  keys: LinkKeys;
  limits: LinkLimits;
  random: RandomSource;
}

// LNK-017, LNK-018: the code goes to the contact record's current verified email, read now, never to an address stored on the link. An earlier
// outstanding code is invalidated, so only the newest code can work. The email rides in platform.outbox with the code sealed (ADR-0010, LNK-009).
export async function requestCode(tx: Tx, deps: OtpDeps, orgId: string, link: LinkRow, orgName: string, now: Date): Promise<OtpRequestOutcome> {
  if (link.contactOwnerKind === null || link.contactOwnerId === null) return { kind: 'contact_unavailable' };
  const contact = await currentVerifiedContact(tx, orgId, link.contactOwnerKind, link.contactOwnerId);
  if (!contact) return { kind: 'contact_unavailable' };

  await tx.query('UPDATE links.link_otp SET invalidated_at = $3 WHERE org_id = $1 AND link_id = $2 AND used_at IS NULL AND invalidated_at IS NULL', [orgId, link.id, now]);
  const code = newOtpCode(deps.random);
  const expiresAt = new Date(now.getTime() + deps.limits.otpCodeLifetimeSeconds * 1000);
  const { rows } = await tx.query<{ id: string }>(
    'INSERT INTO links.link_otp (org_id, link_id, contact_version_id, code_hash, requested_at, expires_at) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
    [orgId, link.id, contact.versionId, otpHash(deps.keys, link.id, code), now, expiresAt],
  );
  const otpId = rows[0]?.id;
  if (otpId === undefined) throw new Error('otp insert returned no row');
  await tx.query(`INSERT INTO platform.outbox (org_id, command_id, actor_id, topic, payload, idempotency_key) VALUES ($1, gen_random_uuid(), $2, 'link.otp.email', $3::jsonb, $4)`, [
    orgId,
    link.id,
    JSON.stringify({ to: contact.email, orgName, sealedCode: sealSecret(deps.keys, 'code', code, deps.random) }),
    otpId,
  ]);
  await writeAudit(tx, { orgId, linkId: link.id, linkRef: link.linkRef, kind: 'otp_requested', actor: { kind: 'link' }, at: now });
  return { kind: 'sent', email: contact.email, expiresInSeconds: deps.limits.otpCodeLifetimeSeconds };
}

export type OtpVerifyOutcome = { kind: 'granted'; grant: string; expiresAt: Date } | { kind: 'invalid' };

// LNK-019: a wrong, expired, used or superseded code all end as 'invalid' and the caller cannot tell which. Five wrong attempts invalidate the code.
// The newest code row is locked, so two parallel verifies of the right code produce exactly one grant. A wrong attempt is committed (no throw).
export async function verifyCode(tx: Tx, deps: OtpDeps, orgId: string, link: LinkRow, code: string, now: Date): Promise<OtpVerifyOutcome> {
  const { rows } = await tx.query<{ id: string; code_hash: Buffer; contact_version_id: string; attempts: number; expires_at: Date }>(
    `SELECT id, code_hash, contact_version_id, attempts, expires_at FROM links.link_otp
      WHERE org_id = $1 AND link_id = $2 AND used_at IS NULL AND invalidated_at IS NULL
      ORDER BY requested_at DESC LIMIT 1 FOR UPDATE`,
    [orgId, link.id],
  );
  const otp = rows[0];
  if (!otp || otp.expires_at.getTime() <= now.getTime()) return { kind: 'invalid' };

  if (!sameBytes(otp.code_hash, otpHash(deps.keys, link.id, code))) {
    const attempts = otp.attempts + 1;
    const locked = attempts >= deps.limits.otpWrongAttempts;
    await tx.query('UPDATE links.link_otp SET attempts = $3, invalidated_at = $4 WHERE org_id = $1 AND id = $2', [orgId, otp.id, attempts, locked ? now : null]);
    await writeAudit(tx, { orgId, linkId: link.id, linkRef: link.linkRef, kind: locked ? 'otp_locked' : 'otp_failed', actor: { kind: 'link' }, at: now });
    return { kind: 'invalid' };
  }

  // LNK-021: the code was issued to a contact version. If the verified email changed since, the code is dead.
  const contact = link.contactOwnerKind !== null && link.contactOwnerId !== null ? await currentVerifiedContact(tx, orgId, link.contactOwnerKind, link.contactOwnerId) : undefined;
  if (contact?.versionId !== otp.contact_version_id) {
    await tx.query('UPDATE links.link_otp SET invalidated_at = $3 WHERE org_id = $1 AND id = $2', [orgId, otp.id, now]);
    return { kind: 'invalid' };
  }

  await tx.query('UPDATE links.link_otp SET used_at = $3 WHERE org_id = $1 AND id = $2', [orgId, otp.id, now]);
  const grantBytes = Buffer.from(deps.random.bytes(32));
  const expiresAt = new Date(Math.min(now.getTime() + deps.limits.grantLifetimeSeconds * 1000, link.expiresAt.getTime()));
  await tx.query('INSERT INTO links.link_grant (org_id, link_id, contact_version_id, grant_hash, created_at, expires_at) VALUES ($1, $2, $3, $4, $5, $6)', [
    orgId,
    link.id,
    contact.versionId,
    hashBytes(grantBytes),
    now,
    expiresAt,
  ]);
  await writeAudit(tx, { orgId, linkId: link.id, linkRef: link.linkRef, kind: 'otp_verified', actor: { kind: 'link' }, at: now });
  return { kind: 'granted', grant: grantBytes.toString('base64url'), expiresAt };
}
