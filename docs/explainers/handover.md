# Handover and custody: how it works

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `apps/api/src/modules/handover/`, `apps/api/src/modules/actions/completion.ts`, `packages/contracts/src/handover-commands.ts`, `packages/db/migrations/0620` to `0623`

## 1. What it does, in simple English

A handover is the moment a laptop leaves the shop. Think of a courier's parcel slip: the courier checks the parcel is the right one (scan), ticks what is in the box (accessories), photographs it (evidence), and the receiver signs. The signature is what moves the parcel from "ours" to "theirs". Unlike a paper slip, here the signature and the custody change are one database transaction, so they cannot disagree.

Staff scan each unit against its line on a DELIVER action. A wrong serial is refused. Accessories are answered "packed" or "missing"; a missing one needs an operations waiver. The recipient then acknowledges, on the staff device (typed name or drawn signature) or through a secure link. Each acknowledgement writes one custody movement (stock location to recipient), moves the unit to `out`, marks the line `out`, makes the rental `active` on its first dispatch, and completes the DELIVER when its last line is done. Doing it twice never makes a second movement.

This task is the server only. The screens (GP-S12 counter handover, GP-S07 stepper) come later. The notice to the recipient is queued through the notices module (S2-T11).

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| GP-010, GP-011, GP-OQ-24 | Scan checks the serial against the line's unit; manual entry only with reason `label unreadable` | `apps/api/test/handover.test.ts` |
| GP-012, GP-072, GP-OQ-10 | Every required accessory answered; a missing one needs an operations waiver; warehouse cannot waive | `apps/api/test/handover.test.ts` |
| GP-013 | No stored photo for the line: `EVIDENCE_MISSING` | `apps/api/test/handover.test.ts` |
| GP-015, GP-016, GP-019 | One acknowledgement = one movement, unit out, line out, rental active | `apps/api/test/handover.test.ts` |
| GP-017, GP-018 | The link acknowledges only its own line; a link for another rental is `FORBIDDEN`; a spent link answers the neutral 404 | `apps/api/test/handover.test.ts`, `apps/api/test/links/links-api.test.ts` |
| GP-043, GP-OQ-09, PRD 5.2 #2 | Two parallel acknowledgements leave one movement; same facts again is a silent success | `apps/api/test/handover.test.ts` |
| GP-044, GP-078, GP-080, GP-OQ-23 | A scan is removed by a new row; records made before the removal do not count | `apps/api/test/handover.test.ts` |
| GP-047 | Typed name needs the confirmation; drawn signature is a stored signature image | `apps/api/test/handover.test.ts` |
| GP-OQ-07 | The first acknowledgement of a rental accepts its pinned terms | `apps/api/test/handover.test.ts` |
| GP-OQ-13, SA-063, GP-045 | 100 units per action (tested at 20); the DELIVER completes with the last line | `apps/api/test/handover.test.ts` |
| GP-OQ-17, STD-TEST-26 | Warehouse only for an action assigned to them; 401, 403, 429, two orgs, replay, mismatch, parallel | `apps/api/test/handover.test.ts` |
| GP-043, CMD-022 | Different facts on an acknowledged line are `INVALID_TRANSITION` and, on the device path, write a `custody_fact_rejected` discrepancy (S2-T8) | `apps/api/test/handover.test.ts` |
| SA-020, SA-OQ-11 | `action.complete` refuses DELIVER; completion belongs to the acknowledgement | `apps/api/test/handover.test.ts`, `apps/api/test/actions.test.ts` |
| STD-TEST-12 | Movements, scans, removals, answers, waivers, acknowledgements: no UPDATE or DELETE as `app_user` | `apps/api/test/handover.test.ts` |

## 3. The step-by-step flow

Commands (all under `apps/api/src/modules/handover/commands/`):

| Command | Path | Permission key | What it writes |
|---|---|---|---|
| `handover.scanOut` | offline-capable | `handover.scanOut` | one `rental.handover_scan` row |
| `handover.removeScan` | online-only | `handover.removeScan` | one `rental.handover_scan_removal` row and a `scan_removed` action event |
| `handover.recordAccessories` | offline-capable | `handover.recordCondition` | one `rental.handover_accessory` row per required item |
| `handover.waive` | online-only | `accessory.waiveAtDispatch` | one `rental.handover_waiver` row |
| `handover.acknowledgeOnDevice` | offline-capable | `handover.complete` | the acknowledgement (below) |
| `handover.acknowledge` (link) | link-api | link grant | the same acknowledgement, method `link_ack` |

Acknowledgement, in one transaction (`acknowledge.ts`):

1. **Screen / SDK:** n/a here. The client makes the `command_id`; one command per line (GP-073).
2. **API gate:** `lockActionInScope` takes the DELIVER row `FOR UPDATE` after checking scope (a warehouse user must be the assignee).
3. **Same facts?** If the line already has an acknowledgement from the same actor, signer and method, return it (GP-043). Different facts: `INVALID_TRANSITION`; for `handover.acknowledgeOnDevice`, `onRejected` then writes a `custody_fact_rejected` row in `rental.discrepancy` in its own transaction (CMD-022, S2-T8). TODO: the link path has no `onRejected` hook yet, so a link with other facts is rejected without a discrepancy.
4. **Checks:** action `executing`, line `reserved`, rental `reserved` or `active`, an active scan, first-ack terms, accessories resolved (`ACCESSORY_UNRESOLVED`), a stored photo or video of the line captured after the latest scan (`EVIDENCE_MISSING`). "After" compares device times (CMD-022): the evidence `captured_at` against the scan's `client_created_at`, falling back to the server `scanned_at`; accessory answers use their own `client_created_at` the same way. Evidence is per line, not per action: GP-068 and GP-S12 count photos per laptop, and GP-OQ-13 only caps the batch size, so an action-level photo does not satisfy other lines.
5. **Writes:** movement (`catalog.movement`), unit `available` to `out` (the CAT-018 `transitionAsset` rule, and the SQL trigger), reservation `active`, line `out` with `dispatched_at`, rental `active` on the first line, the `rental.handover_ack` row, an `effect_recorded` event.
6. **Completion:** when no line of the action is still open, `completeDeliver` (smart-actions) moves the action to `completed` with `delivered_acknowledged` (B20).
7. **Outbox:** on the first acknowledgement of a rental, `rental.contract.render` `{ rentalId, termsVersion }` if no contract exists; `action.state_changed` on completion; and `notice.handover_done.email` through `enqueueNotice` (one per rental, deduped by the outbox key, so later lines add nothing).

Link path: `links/routes.ts` runs the eight link checks, then `handover/link-acknowledge.ts` compares the payload line with the link scope (`FORBIDDEN` on any mismatch), finds the DELIVER that holds the line, and calls the same `acknowledgeLine`. The link id is the actor id.

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `rental.handover_scan` | one accepted scan of a unit against a line (method, manual reason) | `tenant_isolation` by `org_id` | yes |
| `rental.handover_scan_removal` | closes one scan; one removal per scan | `tenant_isolation` | yes |
| `rental.handover_accessory` | packed or missing, per line and item | `tenant_isolation` | yes |
| `rental.handover_waiver` | operations waiver of a required item, with reason | `tenant_isolation` | yes |
| `rental.handover_ack` | one acknowledgement per line (`UNIQUE (org_id, rental_line_id)`), signer, method, terms | `tenant_isolation` | yes |
| `catalog.movement` | the custody chain (reused, from asset-catalog) | `tenant_isolation` | yes |

A line counts as scanned while it has a scan with no removal. Records made before the line's latest scan do not count (GP-080). The order is by device time when the record has one (`client_created_at`, evidence `captured_at`), else by the `clock_timestamp()` the database wrote. A second device that races to insert the same line's acknowledgement gets SQLSTATE 23505 on `UNIQUE (org_id, rental_line_id)`; the handler rolls back to its savepoint and answers as for any repeat (same facts: the original result; other facts: `INVALID_TRANSITION`), never a 500.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| 409 `SERIAL_MISMATCH` | The serial is not the line's reserved unit; detail names the expected business id | `commands/scan-out.ts`, `catalog.asset_unit.serial_key` | `request_id`, `org_id`, `command_id` |
| 422 `ACCESSORY_UNRESOLVED` | A required accessory is missing, unanswered, or was answered before the latest scan | `rental.handover_accessory`, `rental.handover_waiver` | same |
| 422 `EVIDENCE_MISSING` | No stored photo or video of this line captured (device time) after the scan's device time; a signature image or another line's photo does not count | `evidence.evidence_item` (step `handover`) | same |
| 409 `INVALID_TRANSITION` on acknowledge | No active scan, action not `executing`, unit not `available`, or the line is acknowledged with other facts | `rental.handover_scan`, `rental.handover_ack` | same |
| 409 `INVALID_TRANSITION` / 422 `VALIDATION_FAILED` / 403 `FORBIDDEN` on a late-arriving acknowledgement (CMD-022) | The command was made offline and synced after the action was cancelled, the unit retired, or the action reassigned (or `occurred_at` is more than 7 days off server time). Nothing moves; reassignment writes a `scope_denied` audit row | `actions.smart_action`, `catalog.asset_unit.state`, `platform.audit_log` | `command_id`, `actor_id` |
| 403 `FORBIDDEN` for a warehouse user | The action is not assigned to them (GP-OQ-17), or they tried to waive | `actions.smart_action.assignee_id`, `platform.audit_log` | `actor_id` |
| 403 `FORBIDDEN` on the link | The payload line is not the line the link was issued for | `links.secure_link.scope` | `link_ref` |
| 404 on the link after success | The single use was spent (neutral answer by design) | `links.secure_link.use_count` | `link_ref` |
| `action.complete` on a DELIVER is `VALIDATION_FAILED` | Intended: DELIVER completes through its last acknowledgement | `actions/commands/complete.ts` | same |
| Contract PDF missing after handover | The worker is off or storage unset; the outbox row waits | `platform.outbox` topic `rental.contract.render` | `command_id` |

## 6. How to debug it locally

```sh
docker ps                                    # Docker must be up for the Postgres container
pnpm --filter @gearlivo/api exec vitest run test/handover.test.ts
psql "$DATABASE_URL" -c "SELECT line.id, ack.method, ack.movement_id FROM rental.rental_line line LEFT JOIN rental.handover_ack ack ON ack.rental_line_id = line.id WHERE line.rental_id = '<rental id>'"
```

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| PostgreSQL | 17 | https://www.postgresql.org/docs/17/explicit-locking.html | `SELECT ... FOR UPDATE` makes a second transaction wait, then read the committed row; a unique constraint refuses a second insert |
| PostgreSQL | 17 | https://www.postgresql.org/docs/17/sql-createtable.html | `GENERATED ALWAYS AS IDENTITY` for `seq`; composite foreign keys with a NULL column are not enforced (MATCH SIMPLE) |
