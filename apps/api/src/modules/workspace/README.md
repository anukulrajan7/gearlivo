# workspace: How it works

Organizations, members, invites, settings, the approval policy, profiles and session revocation. Our own tables in schema `identity`, all with `org_id` and forced row-level security (ADR-0006, amended 2026-12-10).

Analogy: the organization is a building, a member row is a key card, an invite is a sealed envelope with a one-time code. Only the hash of the code is kept, so a stolen database cannot open the door.

Requirements: WSP-006 to 026, 028, 030 to 032, 038 to 041, 043, 045 to 047, 053 to 055, 057 to 059, 064, 065. Spec: `docs/specs/workspace-and-team/spec.md`. Explainer: `docs/explainers/workspace-and-team.md`.

```
staff batch  POST /v1/commands/batch      member.invite|resendInvite|revokeInvite|changeRole|remove|leave,
                                          org.settings.update, approvalPolicy.update, profile.update, session.revoke
user scope   POST /account/commands       org.create, member.acceptInvite   (signed in, no organization yet)
system       transitionOrgLifecycle()     SUB and LGL only, not a command
```

## Files

| File | Job |
|---|---|
| `index.ts` | `createWorkspaceCommands(deps)` returns `{ staff, user }`; exports the helpers other specs use |
| `commands/*.ts` | One `defineCommand` per command (CMD-008 order is in the pipeline) |
| `user-commands.ts` | The route and runner for commands sent before the caller has an organization |
| `shared.ts` | Gate classes (WSP-040), audit writer, seat count, last-owner lock, session ending |
| `lifecycle.ts` | The only writer of `lifecycle_state` (WSP-039) |
| `live-authenticator.ts` | Re-reads the role on every request, so a role change or removal applies at once |
| `approval-members.ts` | Loads members under lock for the domain solo-owner predicate (WSP-055) |
| `limits.ts`, `ports.ts` | `LimitsPort` (default: no limit), `SessionRevoker` |

## Things to know

- Three SECURITY DEFINER functions exist (migration `0202`): `identity.accept_invite`, `identity.find_active_memberships`, `identity.create_org_owner_member`. Each is a founder-review item.
- Sessions end only through the auth module's `revokeSession` and `revokeAllSessions`. Never raw SQL.
- A session is bound to an organization when its first token is issued (`identity.session_org`).
- Known item: `platform.outbox.payload` for `member.invite.email` holds the invite URL with the raw token (`member.invite`, `member.resendInvite`). `identity.invite` keeps only the hash, so the URL cannot be rebuilt from the invite id at send time, and there is no relay yet. Closing it needs the notifications spec (NTF-016, notice type `member_invite`) to decide how the token reaches the sender without sitting in a table. Until then outbox rows for this topic are as sensitive as the token (valid 7 days, one use).
- Rejected user-scope commands are returned but not stored: there is no organization row to hold them.

## Run and test

`pnpm --filter @gearlivo/api test` (Docker needed). Tests: `test/workspace-*.test.ts`. DB tests: `packages/db/test/workspace-definer.test.ts`.
