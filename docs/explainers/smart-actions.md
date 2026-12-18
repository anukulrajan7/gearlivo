# Smart actions: how it works

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `apps/api/src/modules/actions`, `packages/domain` (`action-transition.ts`, `action-rules.ts`), `packages/contracts/src/action-commands.ts`, migrations 0600 and 0601

## 1. What it does, in simple English

A smart action is a typed job tied to one rental or one asset: deliver it, collect it, take it back, inspect it. Think of a delivery slip in a warehouse: it names what to move, who moves it and by when, and it is closed with proof. Unlike a to-do list, a slip cannot exist without the goods it is about, and it has only the fixed steps below.

**Non-overlap statement.** Smart actions are not tasks, tickets, boards, an inbox or a chat. There are seven fixed types (DELIVER, COLLECT, RETURN, INSPECT, REPAIR, REPLACE, EXTEND) and no way to add an eighth. An action has no title, description, category or priority. The only free text is one note of at most 500 characters on one of your own timeline events; it has no replies, mentions or notifications (scope-and-guardrails section 2, SA-016, SA-043, SA-055).

**Completion paths (SA-OQ-11 closed by S2-T8).** The owning feature commands complete an action in the same transaction as their effect (SA-013, SA-020, SA-063). A DELIVER completes with its last acknowledgement (`handover.acknowledgeOnDevice` and the link call `completeDeliver`, B20). A COLLECT or RETURN completes with `returned` when `return.scanIn` returns its last line (`completeReturn`, B21). An INSPECT completes with `inspection_passed` or `inspection_failed` when `inspection.record` stores its result (`completeInspect`, B21). All three live in `modules/actions/completion.ts`; smart-actions writes the lifecycle row and nothing of custody, money or assets. `action.complete` is registered but now refuses every enabled type with `VALIDATION_FAILED` naming the owning command, so it completes nothing. See [`handover.md`](handover.md) and [`return-inspection.md`](return-inspection.md).

Slice 2 turns on DELIVER, COLLECT, RETURN and INSPECT. REPAIR, REPLACE and EXTEND stay registered and are refused with `ACTION_TYPE_DISABLED`. The four enabled types need no approval, so `action.propose` creates the action as `approved` (approver `system`) and, when an assignee and due time are given, `assigned` in the same transaction.

Transition diagram (Appendix B, state changes only):

```
 requested --> proposed --> approved --> assigned --> executing --> completed
     |   \         |           |  \         |  \         |  \         ^
     |    \--------+---------->|   \        |   \        |   \--> verified
     |                         v    v       v    v       v         (EXTEND: approved --> completed)
     +-----------------> cancelled   blocked <-----------+
                              ^          |  returns only to its resume_state
                              +----------+  (or cancelled)
 blocked is entered from approved, assigned or executing. completed and cancelled are final.
 Reassign (assigned, blocked, executing) and a narrowing amend keep the state: they write an event, not a transition.
```

The same 20 pairs (plus approved to completed for EXTEND) live in two places that must agree: `transitionAction` in `packages/domain` and `actions.is_valid_action_transition` with the `smart_action_guard` trigger in the database.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| SA-001, SA-002 | Only Appendix B transitions; domain table and trigger agree for every type and pair | `apps/api/test/action-transition-parity.test.ts`, `packages/domain/test/action-transition.test.ts` |
| SA-003, SA-004 | Type, target, origin fixed; final states accept no update | `apps/api/test/action-transition-parity.test.ts` |
| SA-005, SA-052 | One insert-only event per transition, ordered by `seq`; app_user cannot update or delete | `apps/api/test/actions.test.ts` |
| SA-006, SA-007 | `expected_version` race: first commit wins; replay returns the stored result | `apps/api/test/actions.test.ts` |
| SA-008, SA-009, SA-010 | Block remembers the resume state; awaiting_approval is not unblockable; cancel rules | `apps/api/test/actions.test.ts` |
| SA-013 | Complete needs a typed outcome per type and stored evidence (`EVIDENCE_MISSING`) | `apps/api/test/actions.test.ts` |
| SA-015, SA-016, SA-055 | Closed list of seven types, CHECKs, deferred line rule, no free-text fields | `apps/api/test/actions.test.ts` |
| SA-017, SA-018, SA-041 | One eligibility function for propose and start | `packages/domain/test/action-transition.test.ts`, `apps/api/test/actions.test.ts` |
| SA-019 | At most one open action per conflict group and key (partial unique indexes) | `apps/api/test/actions.test.ts` |
| SA-023, SA-033 to SA-036 | Auto-approval, assign, reassign, assignee eligibility, due in the future | `apps/api/test/actions.test.ts` |
| SA-039, SA-043, SA-044, SA-073 | Start; one note per own event; notes online-only | `apps/api/test/actions.test.ts` |
| SA-047, SA-038, SA-050, SA-051 | "My jobs" buckets; assigned scope; org isolation | `apps/api/test/actions.test.ts` |
| SA-053 | `action.state_changed` outbox record per transition | `apps/api/test/actions.test.ts` |

## 3. The step-by-step flow

1. **Screen:** the web screens (SA-S01 to SA-S09) are in section 3.1 below; mobile screens come later.
2. **SDK:** `useOpenActions`, `useTargetActions`, `useAssignableMembers` and the `action-screens.selector.ts` helpers read the local replica; the read shape is below.
3. **API:** `apps/api/src/modules/actions/commands/*.ts`. The pipeline runs authenticate, org check, replay lookup, `can()`, validate, then the transaction. Commands whose permission cell is scoped to "assigned" (`action.start`, `action.block`, `action.unblock`, `action.addObservation`) declare `deferredScopes: ['assigned']`. The pipeline lets them through the `can()` step; the handler must then call `context.requireScope(permission, { assigneeId })`. The pipeline, not the handler, owns that method and remembers that it passed. After `rules()` returns ok, a command with `deferredScopes` whose check never passed is rolled back and answered `500 SCOPE_CHECK_MISSING` (fail closed, logged at error level, nothing committed or stored). Handlers read the action unlocked, check scope, and only then take `FOR UPDATE` (`lockActionInScope`), so a technician never locks or waits on another person's row and gets the same `FORBIDDEN` for any action that is not theirs. A handler-level `FORBIDDEN` writes a `command.denied` audit row with reason `scope_denied`, like the pipeline's `can_denied`. Owner and operations pass on role; warehouse and technician only on an action whose `assignee_id` is them. `action.complete` (interim) has no assigned scope: owner and operations only.
4. **DB:** one transaction per command: `SELECT ... FOR UPDATE` on the action, compare `expected_version` (`STALE_STATE`), check the pair with `transitionAction` (`INVALID_TRANSITION`), write the row, append the `action_event`, add the outbox record. The trigger is the backstop if a handler is bypassed.
5. **Outbox:** topic `action.state_changed` with action id, type, from, to and assignee. It sends nothing itself; notifications decides (SA-053).

Commands: `action.propose`, `action.assign`, `action.start` (offline-capable), `action.complete` (a stub since the interim path closed: every enabled type completes through its owning command, so it only answers `VALIDATION_FAILED` naming that command), `action.cancel`, `action.block`, `action.unblock`, `action.addObservation` (online-only, SA-073). `action.approve`, `action.reject` and `action.amend` are not built: the four enabled types never need approval.

Permission keys: the existing `action.*` keys of Appendix A, plus one interim key `action.complete` (owner and operations yes, warehouse and technician no).

Read shape for the SDK ("My jobs", SA-047, SA-069): open actions with `assignee_id = me` and state in `assigned`, `executing`, `blocked`, each `{ id, type, state, rental_id, asset_id, due_at, blocked_reason }`, grouped by `dueBucket(due_at, now, toOrgDate)` from `packages/domain` into `overdue`, `today`, `later` using the org timezone. The server reference is `listMyActions` and the detail with timeline is `readAction` in `apps/api/src/modules/actions/reads.ts`. No sync stream exists yet (S2-T12).

Error codes added: `DUPLICATE_OPEN_ACTION`, `ACTION_TARGET_INELIGIBLE` (detail is an `sa.eligibility.*` key), `ASSIGNEE_INELIGIBLE`, `OBSERVATION_EXISTS`, `ACTION_TYPE_DISABLED`, `EVIDENCE_MISSING`, `EFFECT_REF_INVALID` (the effect of `action.complete` is not this org's or not on the action's target), `SCOPE_CHECK_MISSING` (500, a server bug).

Input limits: `rental_line_ids` has no repeats and, for INSPECT, are lines of that asset; the device time on `action.start` (`occurred_at`) must be within 7 days of server time, else `VALIDATION_FAILED`. Copy lives in `packages/i18n/locales/en-IN/sa.json`.

### 3.1 Web screens (S2-T17)

Routes under `apps/web/src/routes/_app/actions/`:

| Route | What it shows |
|---|---|
| `/actions` | The typed list, search `view=mine\|all` and `by=due\|type` |
| `/actions/propose?assetId=` or `?rentalId=` | Propose form (SA-S03); the target is preset and read-only |
| `/actions/approvals` | Proposals and pending deposit adjustments that need your approval |
| `/actions/$actionId` | Detail: assignee, due, typed steps, photos, history, and the one primary next step |
| `/actions/$actionId/handover`, `/return` | The counter flows that complete DELIVER, COLLECT and RETURN (S2-T18) |

- **List grouping.** `groupActions` splits the rows by due bucket (overdue, today, later, not scheduled) or by type. It is a typed list with headings, not a board: no drag, no columns, no free categories.
- **Typed steps and completion routing.** `selectActionSteps` gives the steps of the action's type, and `completionTarget` names the owning screen: DELIVER opens handover, COLLECT and RETURN open return, INSPECT opens `/assets/$assetId/inspection`. The detail page has no generic Complete button (SA-072); the step link is shown only when the viewer holds that screen's permission. Permission checks use `useCan` with the `assigned` scope when the viewer is the assignee; the server re-checks.
- **Propose and approvals.** The form lists only the types the target can take (SA-017) and sends `action.propose`; the server decides (SA-023). The four enabled types are created approved. After commit the page waits for the new row to reach the replica, then opens its detail, so the detail never reads "not available" for a record just made. Approvals is a list with approve and reject actions; the proposer cannot approve their own proposal.
- **Evidence upload (`EvidenceCapture`).** Online-only. The page calls `useEvidenceUpload` (the S2-T18 uploader in `packages/sdk/src/core/evidence/upload.ts`): check the type and size, hash the bytes with `crypto.subtle`, `evidence.createUpload` for a signed slip, PUT the bytes to the store, then `evidence.completeUpload`. Nothing is queued. The item is `uploading` until the worker verifies it; only `stored` photos count (EVD-016). The browser check is on the declared MIME type only: a renamed file passes it, and the server sniffs the stored bytes and rejects a mismatch (EVD-009).

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `actions.smart_action` | The action: type, state, target, assignee, due, outcome. Guarded by `smart_action_guard` (pairs, immutables, final states) | `tenant_isolation` on `org_id` | no (UPDATE by the lifecycle commands only) |
| `actions.smart_action_line` | Rental lines of an action, with `conflict_group` and `is_open` for Appendix D | `tenant_isolation` | `is_open` is cleared by a definer trigger, not by app_user |
| `actions.action_event` | The timeline | `tenant_isolation` | yes |
| `actions.action_note` | One note per event | `tenant_isolation` | yes |

Conflict indexes (migration 0601): `smart_action_line_one_open_per_group` (outbound, inbound, swap, term, keyed by rental line) and `smart_action_one_open_per_asset_type` (REPAIR and INSPECT, keyed by asset).

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| `DUPLICATE_OPEN_ACTION` on a fresh line | An earlier action on the line is not completed or cancelled | `smart_action_line.is_open`, detail names the open action | `request_id`, `org_id`, `command_id` |
| `23514` "needs a rental and at least one line" at commit | A rental-type action was inserted without lines (deferred check) | `actions.require_action_lines` | same |
| `INVALID_TRANSITION` from a raw SQL error | A statement bypassed the handler and the guard trigger refused it | `actions.smart_action_guard` | same |
| Technician gets `FORBIDDEN` on start | Action is assigned to someone else, or not assigned yet | `smart_action.assignee_id`, `lockActionInScope`; audit row `command.denied` reason `scope_denied` | same |
| `SCOPE_CHECK_MISSING` (500) | A handler with `deferredScopes` returned ok without calling `context.requireScope`; nothing was committed | Error log line "deferred scope check missing" with `type`, `command_id`; fix the handler | `request_id`, `org_id`, `user_id`, `command_id`, `type`, `code` |
| `FORBIDDEN` on `action.complete` for the assignee | Only owner and operations hold the key, and it now completes nothing (SA-OQ-11 closed by S2-T8) | `action.complete` row in `permission-matrix.ts`; audit row `command.denied` reason `can_denied` | same |
| `VALIDATION_FAILED` on `action.complete` naming an owning command | Intended: DELIVER, COLLECT, RETURN and INSPECT complete through `handover.acknowledge*`, `return.scanIn` and `inspection.record` | `actions/commands/complete.ts` | same |
| `VALIDATION_FAILED` on start with `occurred_at` | Device clock more than 7 days from server time | `checkClientTime` in `shared.ts` | same |
| `EVIDENCE_MISSING` on a handover acknowledgement | No stored photo of the line after the scan (the return and the inspection ask for none in v1) | `evidence.evidence_item` (step handover) | same |
| `STALE_STATE` right after a propose with an assignee | Client used version 1; the assigned row is version 2. Use the returned `row_version` | command result | same |
| Propose shows "Saved. Waiting for it to sync." with a link to `/actions` | The command committed but the new `smart_action` row did not reach the replica within 8 seconds (sync stream down or slow) | Sync indicator; `ProposeForm` waits on `useAction(created)`; the row appears in the list once sync recovers | `command_id`, `request_id` |
| Photo upload fails at once with "could not be sent", no request in the network tab | `crypto.subtle` is missing: the page is served over plain HTTP, and browsers expose it only on HTTPS or localhost | Serve the web app over HTTPS; `sha256Hex` in `packages/sdk/src/core/evidence/upload.ts` | none (client only) |
| Photo upload says "could not be sent" after the slip was issued | The PUT to the store failed (network, expired slip, store down); no `completeUpload` was sent, so no item reaches `stored` | Browser network tab for the PUT; `evidence.evidence_item` stays `uploading` and the worker expires it | `evidence_id`, `command_id` |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/api exec vitest run test/actions.test.ts test/action-transition-parity.test.ts
pnpm --filter @gearlivo/domain test
pnpm --filter @gearlivo/db test
```

Replay a transition decision in SQL: `SELECT actions.is_valid_action_transition('DELIVER', 'assigned', 'executing');`.

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| PostgreSQL CREATE TRIGGER | 17 | https://www.postgresql.org/docs/17/sql-createtrigger.html | `CREATE CONSTRAINT TRIGGER ... DEFERRABLE INITIALLY DEFERRED` runs at commit; BEFORE row triggers run before NOT NULL and CHECK |
| PostgreSQL partial indexes | 17 | https://www.postgresql.org/docs/17/indexes-partial.html | A partial unique index enforces uniqueness only for rows matching its predicate; NULL keys are never equal |
| PostgreSQL session_replication_role | 17 | https://www.postgresql.org/docs/17/runtime-config-client.html | `replica` skips ordinary triggers; used only by tests to seed a row in any state |
| Smart-actions spec | Approved 2026-12-18 | `docs/specs/smart-actions/spec.md` | Appendix B transitions, Appendix C per type, Appendix D conflict groups |
