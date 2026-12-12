# Workspace and team (server commands)

## 1. What it does

An owner creates a workspace, invites people by email link, changes roles, removes members and ends their sessions. Settings, working hours and the approval policy are saved with an audit trail. No UI in this slice.

## 2. Requirement IDs

WSP-006, 007, 009 to 016, 019, 020 to 026, 028 to 032, 038 to 041, 043, 045 to 047, 053 to 055, 057 to 059, 064, 065. Tests: WST-006, 007, 009 to 017, 021, 024, 026, 029, 031 to 033, 040, 041, 043, 048 to 050, 064, 066, 069, 079.

## 3. Flow

Screen (later) -> SDK (later) -> `POST /v1/commands/batch` (or `/account/commands` for `org.create` and `member.acceptInvite`) -> `defineCommand` rules -> `identity.*` tables -> `platform.outbox` (invite email) and `platform.audit_log` -> `platform.command_log`.

Invite link token: 32 random bytes in the URL, SHA-256 hash in `identity.invite_token.token_hash` (moved out of `identity.invite` by migration 0402 so the replicated invite table holds no secret; only the two SECURITY DEFINER functions read it). Accepting calls the SECURITY DEFINER function `identity.accept_invite`.

## 4. Where data lives

| Table | Holds | Notes |
|---|---|---|
| `identity.organization` | name, timezone, hours, lifecycle state, rates setting | `org_id` is the organization id. Not synced yet (T6). |
| `identity.member` | user, email, display name, role, status | Name and email are copied from the auth table at join time. Removed rows stay (WSP-017). |
| `identity.invite` | email, role, token hash, expiry, resend count | Token hash is globally unique, so an invite is found by token alone. |
| `identity.approval_policy` | versioned points | Insert only. |
| `identity.org_lifecycle_event` | old state, new state, reason | Insert only. |
| `identity.session_org` | which organization a session is bound to | Lets removal end only that organization's sessions. |

All have FORCE RLS with the `app.org_id` policy. Three narrow policies `TO migrator` exist for the definer functions.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| `INVITE_INVALID` for a fresh link | Invite resent (old link replaced), revoked, expired, or token copied wrong | `identity.invite` row: `revoked_at`, `expires_at`, `resend_count` | `command_id`, `type` |
| 401 for a removed member | Their session is revoked on purpose (WSP-015) | `identity.session`, `identity.session_org` | `request_id` |
| `LAST_OWNER` | The change would leave no active owner | `identity.member` where role = owner | `command_id` |
| `ORG_LIFECYCLE_BLOCKED` | Org is in `custody_safe` or `closed` | `identity.organization.lifecycle_state` | `command_id` |
| Role change not seen | Token still carries the old role | The live authenticator re-reads it; check `identity.member.role` | `user_id` |

## 6. Local debugging

Run `pnpm --filter @gearlivo/api test -- workspace`. Read the invite email payload with `SELECT payload FROM platform.outbox WHERE topic = 'member.invite.email'`. Audit events: `SELECT action, detail FROM platform.audit_log ORDER BY occurred_at`.

## 7. Official docs used

PostgreSQL 17: CREATE FUNCTION (SECURITY DEFINER, SET clause on functions), CREATE POLICY (policies apply to the table owner under FORCE). Better Auth 1.7.29 session and JWT behaviour is described in `apps/api/src/modules/identity/auth/README.md`.
