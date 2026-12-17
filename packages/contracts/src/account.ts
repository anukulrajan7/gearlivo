import { z } from 'zod';
import { locales, memberRoles } from './workspace.ts';

// WSP-056, WSP-063: what a signed-in user sees before and between organizations. Allow-lists only (STD-SEC-04).
export const accountMeSchema = z.object({
  user: z.object({ id: z.uuid(), email: z.string(), name: z.string(), emailVerified: z.boolean() }),
  memberships: z.array(
    z.object({
      orgId: z.uuid(),
      orgName: z.string(),
      role: z.enum(memberRoles),
      memberId: z.uuid(),
      displayName: z.string(),
      preferredLocale: z.enum(locales),
    }),
  ),
  pendingInvites: z.array(
    z.object({
      inviteId: z.uuid(),
      orgName: z.string(),
      role: z.enum(memberRoles),
      inviterName: z.string().nullable(),
      expiresAt: z.iso.datetime(),
    }),
  ),
});
export type AccountMe = z.infer<typeof accountMeSchema>;

// WSP-012: the same body for an unknown, expired, revoked or used token, so the route is no oracle.
export const invitePreviewSchema = z.discriminatedUnion('valid', [
  z.object({ valid: z.literal(true), orgName: z.string(), role: z.enum(memberRoles), inviterName: z.string().nullable() }),
  z.object({ valid: z.literal(false) }),
]);
export type InvitePreview = z.infer<typeof invitePreviewSchema>;

export const clientConfigSchema = z.object({
  min_app_version: z.object({ android: z.string(), ios: z.string(), web: z.string() }),
});
export type ClientConfig = z.infer<typeof clientConfigSchema>;
