# Smart actions — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-27
- **Amended:** 2026-10-29 (Wave 7, [ux-review](../../strategy/ux-review.md) recommendation 9): the bottom Scan button on SA-S01 (SA-065). The new requirement carries the tag `v1`. Also 2026-10-29 (Wave 7 integration): the solo-owner approval exception of [workspace-and-team](../workspace-and-team/spec.md) WSP-053..055 on `action.approve` (SA-025 amended, SA-OQ-01 answered, SAT-028 and SAT-068 adjusted, new SAT-076; D-1, H-31).
- **Amended (design):** 2026-10-30, from [spec-change-list](../../design/spec-change-list.md) rows SC-SA-01…03 and SA-C1…C4 (H-33; rulings: a charge or action is approved from Home in a side sheet, the owner approves on the phone, merged field Today with Scan as the ink primary on Today only). Changed requirements are marked "(amended 2026-10-30, design)"; new requirements SA-066…071 carry the tag `v1`; new tests are SAT-077…082. Same change seen twice and applied once: SC-SA-01 with SC-HOM-03. SA-040 is unchanged: the tap on Start is the explicit start. No new command, error code or permission key. Status stays Draft.
- **Amended (integration):** 2026-12-01 (queue #103, #107, #110, #113): the SA-049 pending-approvals selector also returns a solo-eligible owner's own proposals, flagged `solo_eligible` (D-1, H-31); new SA-072 routes the web "Open step" to GP-S12 (DELIVER), GP-S14 (COLLECT, RETURN) and GP-S09 (INSPECT); new SA-073 makes `action.addObservation` online-only in v1 (queue #107; confirmed by the founder 2026-12-01; no related open question remained); stale "default, pending D-1" tags reworded to "(D-1, H-31)". Changed requirements are marked "(amended 2026-12-01, integration)"; new tests SAT-083…085. No new command, error code or permission key. Status stays Draft.
- **PRD IDs owned:** ACT-01, ACT-02, ACT-03, ACT-04, ACT-05, ACT-06
- **PRD IDs contributed:** RPT-02 (pending approvals and failed actions surfaced on Home; Home is owned by home-and-reports)
- **§5.2 scenarios tested:** #5 and #7, the state-machine part only (owners: service-and-replacement for #5, vendors for #7). SAT-056 and SAT-057 cover them.
- **Research:** [`docs/research/smart-actions.md`](../../research/smart-actions.md), non-overlap verdict RESHAPE → CLEAR
- **ADRs:** [0004 sync and write paths](../../architecture/adr/0004-sync-powersync-and-write-paths.md) · [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md) · [0015 UI stack](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed) · [0016 i18n](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md), [workspace-and-team](../workspace-and-team/spec.md), [rental-golden-path](../rental-golden-path/spec.md), [evidence-video-ai](../evidence-video-ai/spec.md)
- **Platforms:**
  - Mobile (RN CLI): My actions, action detail, start, observation, propose, assign, approve.
  - Web admin: actions table, action detail, approval review, propose, assign.
- **Prefixes:** requirements `SA-` · tests `SAT-` · screens `SA-S` · open questions `SA-OQ-` · copy namespace `sa.`
- **Design system version:** design-system Draft 2026-10-27

Vocabulary: [_vocabulary.md](../_vocabulary.md). This spec owns the **generic lifecycle** of a Smart Action. The business effect of each type (custody, money, asset state, dates) is owned by the feature specs listed in [Appendix C](#appendix-c-per-type-definitions). This spec never writes custody, ledger or asset state.

## 1. Job to be done

A rental operator has 40 laptops out. Ravi in operations decides a laptop in Pune must come back on Friday. He opens the rental, taps "Create COLLECT" for that line, picks Arjun and a due time. Arjun sees it on his phone under "Today". He drives there, starts it, scans the unit in, and the action closes with proof.

Another day a customer's screen fails. Ravi proposes a REPLACE. Because replacements need a second person, Priya, the owner, sees the diff and approves it. Nothing is reserved or sent before she does. Later the vendor says the repair is done, but the inspection fails, so the action stays open.

Today this lives in WhatsApp groups and a shared sheet: nobody knows who owns the job, who agreed to the swap, or whether the repair was ever checked.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| The state machine for the seven action types, with transition table, guards and illegal-skip rejection | The business effect of each type: custody and returns, handover → [rental-golden-path](../rental-golden-path/spec.md); repair, replacement → `service-and-replacement`; date changes → `extensions`; vendor execution → `vendors` |
| Per-type definitions: required links, inputs, completion outcome, evidence, approval point | The evidence capture and upload mechanics → [evidence-video-ai](../evidence-video-ai/spec.md) |
| Approval: policy evaluation, separation of duties, diff, re-approval, policy version | Approval **settings** (points, thresholds) → [workspace-and-team](../workspace-and-team/spec.md) WSP-023..025 |
| Assignment: one assignee, due time, reassign, "Assignee no longer in team" | Org calendar and hours → WSP-022 |
| Event-only timeline and the single capped observation | Timeline component → [design-system](../design-system/spec.md) `ActionTimeline` |
| Suggested next actions on asset and rental detail | The asset and rental detail pages themselves → `asset-catalog`, rental-golden-path (they host the SA-S09 panel) |
| My actions (mobile), actions table (web), propose, review, assign, reason and observation sheets | Home tiles and exception rows → `home-and-reports` (this spec supplies selectors, SA-049) |
| Duplicate-open-action prevention; link to a real asset or rental | Creating `requested` actions from links or AI → `service-and-replacement` (`issue.report`), `extensions` (`extension.request`), `ai-intake` |
| Pending-approval and failure signals for Home (RPT-02) | Delivery of any notice → `notifications` |
| Policy rules for timing, SLA and escalation (ACT-08, P1) | Outline `policies-templates-and-custom-roles`, reshaped (see §2.1) |
| Action templates per equipment type (ACT-09, P1) | Same outline |
| Vendor assignment link (ACT-07) | `vendors` |

### 2.1 Non-overlap check

This is the spec most at risk of drifting into task and ticket software. The reshapes below are mandatory. Full reasoning is in the [research note](../../research/smart-actions.md).

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | No. A DB check rejects an action with neither `asset_id` nor `rental_id` (SA-015). There is no title or description field, so nothing can stand alone as a "to-do". |
| Can people send free-form messages to each other here? | No. The timeline is events only. The one allowed free text is a single note of at most 500 characters attached to one of your own events. It has no replies, mentions or reactions, and it notifies nobody (SA-043). |
| Would this look at home in a generic project or helpdesk tool? | The words "assign", "due" and "status" would. The shape would not: seven fixed types, fixed states, a fixed transition table, completion only with typed outcome and evidence, and no board. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| "My actions" becomes a task list | It lists **typed operations** on assets and rentals assigned to you. No "New" button, no free title, no custom statuses or columns, no priority field beyond due time (SA-016, SA-047, SA-055). |
| Observations become comments | One capped note per event, written by that event's author. No replies, mentions, reactions or notifications (SA-043, SA-044). |
| Actions table becomes a board | `DataTable` only. No kanban, swimlane or drag-to-change-state view on any platform (SA-048). |
| Approval grows into a workflow builder | Fixed approval points from WSP-023, one approver decision, separation of duties always on. No chains, no parallel approvals, no custom steps (SA-022, SA-025). |
| Due time grows into an SLA engine | Due time is one timestamp. Overdue is a computed label. No timers, breach states, escalation trees or auto-reassignment (SA-038, SA-055). ACT-08 stays a P1 outline, reshaped to typed rental rules. |
| Custom action categories or templates | The seven types are code. No admin-defined types, fields or checklists. ACT-09 templates (P1) may prefill inputs only and never change the state model (PRD §4.13). |
| "Assign anything to anyone" | Assignee must be an active member whose role can execute that type (SA-034). No standalone assignment exists. |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `action.read`, `action.propose`, `action.approve` (not own proposal, except the solo-owner exception of WSP-053), `action.reject` (not own proposal; the proposer cancels instead), `action.assign`, `action.cancel`, `action.block`, `action.unblock`, `action.amend`, `action.start`, `action.addObservation` | Approve or reject their own proposal (SA-025) |
| `operations` | Same keys as owner. `action.approve` and `action.reject` are scoped: approval policy, not the proposer | Approve own proposal. Change the approval policy (WSP) |
| `warehouse` | `action.read` (all), `action.start`, `action.addObservation`, `action.block` and `action.unblock` scoped to actions assigned to them | Propose, approve, assign, cancel, amend |
| `technician` | `action.read` (assigned only), `action.start`, `action.addObservation`, `action.block` and `action.unblock` scoped to actions assigned to them | Propose, approve, assign, cancel, amend. See actions not assigned to them |

Notes:
- The defaults are in [Appendix A](#appendix-a-action-permission-defaults). Existing keys match workspace-and-team Appendix A.4 exactly. Four new keys are requested in §5.x.
- Type-specific permissions stay in the owning spec (for example `handover.scanOut`). Starting an action does not grant them.
- A hidden button is not a permission check; every command is checked by `can()` on the server (CMD-008).

## 4. Requirements (EARS)

### 4.1 Lifecycle and state machine

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SA-001 | The system shall give every action exactly one `action.state` (`requested`, `proposed`, `approved`, `assigned`, `executing`, `verified`, `completed`, `blocked`, `cancelled`) and shall let only the lifecycle service write it. A database trigger shall reject any `state` change not listed in [Appendix B](#appendix-b-transition-table). | ubiquitous | ACT-02 | v1 |
| SA-002 | If a command would move an action by any transition not in Appendix B (for example `proposed → assigned`, `approved → executing`, `assigned → completed`, `executing → approved`), then the system shall reject it with `INVALID_TRANSITION`, leave the action unchanged, and audit the denied attempt. | unwanted | ACT-02 | v1 |
| SA-003 | The system shall treat an action's `type`, `rental_id`, `asset_id` and line set as fixed after creation, except removal of unaffected lines (SA-029) and the narrowing allowed when an operator proposes from a customer request (SA-061). To change them the user shall cancel and propose a new action. Any other edit to approved terms shall go through `action.amend` (SA-028). | ubiquitous | ACT-02 | v1 |
| SA-004 | While an action is `completed` or `cancelled`, the system shall accept no command that changes its state, assignee, due time or terms. Only `action.addObservation` on an existing event remains allowed. | state | ACT-02 | v1 |
| SA-005 | When a transition succeeds, the system shall append exactly one insert-only event in the same transaction, holding the actor, server time, typed event kind, from/to state, `command_id` and any linked evidence or effect. | event | ACT-05, FND-06 | v1 |
| SA-006 | When two commands race on one action (for example `action.approve` and `action.cancel`), the system shall let the first commit win. Every state-changing command carries `expected_version`. The other receives `STALE_STATE` (version moved) or `INVALID_TRANSITION` (state no longer permits it), with the current state in the response. | event | ACT-02, §5.1 #7 | v1 |
| SA-007 | If a command is retried with a `command_id` already processed, then the system shall return the stored result and write no second event or effect (CMD-011). | unwanted | §5.1 #7 | v1 |
| SA-008 | When `action.block` succeeds, the system shall set `state = blocked` with exactly one `action.blocked_reason` and remember the state it came from (`resume_state`). `action.block` is valid from `approved`, `assigned` and `executing`. `action.unblock` shall return the action to `resume_state`. | event | ACT-02 | v1 |
| SA-009 | The system shall use `blocked_reason = awaiting_approval` only for a pending amendment (SA-028). It shall reject `action.unblock` for that reason with `INVALID_TRANSITION`; the amendment's approve or reject command leaves the block. | ubiquitous | ACT-02, ACT-04 | v1 |
| SA-010 | When `action.cancel` is submitted with a cancel reason code, the system shall move the action to `cancelled` from `requested`, `proposed`, `approved`, `assigned` or `blocked`. From `executing` it shall do so only if the owning spec reports no committed business effect; otherwise it shall reject with `INVALID_TRANSITION`. `completed` is never cancellable. | event | ACT-02 | v1 |
| SA-011 | The system shall require `verified` before `completed` for: vendor-executed REPAIR (always, VND-05). For all other types it shall go directly `executing → completed` on the type's completion outcome ([Appendix C](#appendix-c-per-type-definitions)). If a completion command arrives for a type that requires `verified` while the state is not `verified`, then the system shall reject it with `INVALID_TRANSITION`. | ubiquitous | ACT-02, §5.1 #4 | v1 |
| SA-012 | The system shall allow `executing → verified` only from a command run by an authorized internal user, with the type's verification evidence in status `stored` (EVD-016). A vendor update, capability link, AI result or `system` actor shall never verify or complete an action. | ubiquitous | ACT-02, §5.1 #4 | v1 |
| SA-013 | When a completion command is submitted, the system shall require a typed `outcome_code` and all evidence the type mandates (Appendix C). If any mandated evidence is not `stored`, it shall reject with `EVIDENCE_MISSING` listing what is missing. The completion event shall link the resulting effect (for example the movement or inspection id). | event | ACT-02, ACT-05 | v1 |
| SA-014 | If a verification check fails (for example an inspection after a vendor repair), then the system shall keep the action in `executing`, append a `verification_failed` event, and not move it backward or forward. The owning spec keeps the asset unavailable (GP-028). | unwanted | §5.1 #4, ACT-02 | v1 |

### 4.2 Types, links and eligibility

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SA-015 | The system shall enforce with a database `CHECK` that every action has a non-null `asset_id` or `rental_id`, and with a deferred constraint that DELIVER, COLLECT, RETURN, REPLACE and EXTEND have a `rental_id` and at least one `smart_action_line` row. Required links per type are in Appendix C. A `rental_line_id` shall belong to the action's rental. | ubiquitous | ACT-01, §3.3 | v1 |
| SA-016 | The system shall provide no title, description, category, priority or custom field on an action. Its only free text is the optional note of at most 500 characters on an event (SA-043). Everything else is a typed code, an id, a date, an amount or a count. | ubiquitous | ACT-01, §4.13 | v1 |
| SA-017 | The system shall decide eligibility of every (type, target) pair with one pure function in `packages/domain`, used identically by propose, start, the type picker and suggested next actions. A target that fails it gets `ACTION_TARGET_INELIGIBLE` with a reason key. | ubiquitous | ACT-01, ACT-06 | v1 |
| SA-018 | If the target asset is `retired` or `lost`, then `action.propose` and `action.start` shall be rejected with `ACTION_TARGET_INELIGIBLE`. If an asset becomes `retired` or `lost` while it has open actions, the system shall cancel those actions with reason `asset_retired` or `asset_lost` and an event, after its owning spec has confirmed no committed effect. | unwanted | ACT-01, §5.1 #2 | v1 |
| SA-019 | If a proposal would create a second open action (state not `completed` or `cancelled`) in the same conflict group on the same target, then the system shall reject it with `DUPLICATE_OPEN_ACTION` and name the existing action when the caller may read it. Groups and keys are in [Appendix D](#appendix-d-conflict-groups). A partial unique index shall enforce it, not only application code. | unwanted | ACT-01, §5.1 #1, #7 | v1 |
| SA-020 | The system shall let the feature specs listed in Appendix C own each type's business effect. When a feature command succeeds on an action's target while the action is `executing`, the lifecycle service shall record the linked effect on the timeline and apply the completion rule. Smart-actions shall not write custody, ledger, reservation or asset state itself. | ubiquitous | ACT-01, ACT-05 | v1 |
| SA-021 | The system shall record `action.origin` (`operator`, `ai_proposal`, `link_request`, `system`). Actions created by `link_request` or `system` start in `requested`. An `ai_proposal` becomes an action only when a human submits `action.propose`; the system shall have no code path from an AI result to `approved`. | ubiquitous | ACT-01, §6 AI never commits | v1 |

### 4.3 Approval

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SA-022 | When `action.propose` is submitted, the system shall evaluate the approval policy with one shared function: approval is required only if the type's approval point (WSP-023) is on and its threshold, if any, is met. It shall record the evaluated policy version (WSP-025), the point and the result on the revision. | event | ACT-04 | v1 |
| SA-023 | Where the evaluation says approval is not required, the system shall create the action `approved` with approver `system` and a reason code (`reserved_rental`, `active_rental`, `no_approval_point`, `point_off`, `below_threshold`), then `assigned` in the same transaction if an assignee and due time were given (GP-009, GP-021). It shall append the `auto_approved` event with the policy version. | event | ACT-04, ACT-02 | v1 |
| SA-024 | While an action is `requested` or `proposed`, the system shall allocate nothing: no reservation, custody change, ledger entry or asset state change. Any allocation (for example reserving a replacement unit) happens inside the approval transaction. If it fails (`RESERVATION_CONFLICT`), the action stays `proposed`. | state | ACT-04, §5.1 #5 | v1 |
| SA-025 | When `action.approve` is submitted, the system shall reject it with `FORBIDDEN` and reason `separation_of_duties` if the caller proposed (or last amended) that revision. No setting turns this off. The only exception is the solo-owner approval of WSP-053..055, which is not a setting: when the caller is an `owner` and the only active member who can approve this revision under Appendix A and the approval policy (pending invites do not count), evaluated inside the decision transaction with the memberships locked, the command may carry `soloApproval { reason, confirmed: true }` with a reason of 10 to 200 characters. Without it the answer is `FORBIDDEN` with `solo_eligible: true`; with it the approval proceeds and is recorded with `self_approved = true`, the reason and eligible count 1 (WSP-054). A reason outside 10 to 200 characters returns `VALIDATION_FAILED`. Otherwise it shall move the action to `approved` and record approver, time and policy version. This applies to amendment approvals (SA-030) and to the aliases that run through `action.approve` (`rental.amendDates.approve`). (amended 2026-10-29, Wave 7; D-1, H-31) | event | ACT-04, WSP-024 | v1 |
| SA-026 | When `action.reject` is submitted by an authorized user other than the proposer, with a decision reason code, the system shall move a `proposed` action to `cancelled` with cancel reason `rejected`. The proposer withdraws with `action.cancel` instead. | event | ACT-04 | v1 |
| SA-027 | The system shall evaluate a pending proposal under the policy version recorded when it was proposed. Later policy changes shall not alter decisions already made or the approval requirement of pending proposals. | ubiquitous | ACT-04, WSP-025 | v1 |
| SA-028 | When `action.amend` changes approved terms (the type's inputs in Appendix C), the system shall store a new revision and re-evaluate the policy under the current version. If approval is required, the action moves to `blocked(awaiting_approval)` and the previously approved revision stays in force until a different user approves. If not required, the revision is auto-approved. The UI shall show proposed vs approved side by side. | event | ACT-04, ACT-02 | v1 |
| SA-029 | The system shall allow `action.amend` only in `approved`, `assigned` and `blocked` (reasons other than `awaiting_approval`), and in `executing` only to **remove** lines that have no committed effect while at least one line remains. Narrowing needs no re-approval. In any other state it shall return `INVALID_TRANSITION`. | unwanted | ACT-02 | v1 |
| SA-030 | When an amendment is approved, the system shall make its revision the approved terms and return the action to `resume_state`. When it is rejected, the system shall keep the previously approved revision and return to `resume_state`. Both append events with the diff. | event | ACT-04 | v1 |
| SA-031 | Where a type's business effect is itself the approval outcome (EXTEND: the date change), the approval transaction shall call the owning spec's effect, and approve and effect shall commit or roll back together. If the effect fails (for example `RESERVATION_CONFLICT`), the action stays `proposed`. | optional | ACT-04, §5.1 #9 | v1 |
| SA-032 | The system shall expose the evaluation function, separation-of-duties rule and `ApprovalBanner` contract to other specs, so approval points that are not action types (deposit adjustment, charge or fee, cancellation after reservation) behave the same way. | ubiquitous | ACT-04 | v1 |

### 4.4 Assignment and due time

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SA-033 | When `action.assign` is submitted with an assignee and a due time, the system shall set exactly one assignee and one due time, and move `approved → assigned`. Assignment is valid only for an approved action. One action has one assignee at a time. | event | ACT-03 | v1 |
| SA-034 | If the chosen member is not an active member whose role can execute the type (Appendix C), then the system shall reject `action.assign` with `ASSIGNEE_INELIGIBLE`. | unwanted | ACT-03 | v1 |
| SA-035 | The system shall prefill the due time from the org calendar (WSP-022): the line's contractual date at close of the working day for COLLECT, RETURN and DELIVER, otherwise the close of the next working day. The user may change it. A due time in the past shall be rejected with `VALIDATION_FAILED`. | ubiquitous | ACT-03 | v1 |
| SA-036 | When `action.assign` targets an action that already has an assignee (in `assigned`, `blocked` or `executing`), the system shall reassign it, keep the state, and append a `reassigned` event naming the previous and new assignee. The previous assignee's device shall stop receiving it at the next sync and their queued commands shall be rejected with `FORBIDDEN`. | event | ACT-03 | v1 |
| SA-037 | While an assignee's membership is not active, the system shall keep the action assigned, derive the flag "Assignee no longer in team" (WSP-018), show it in My actions counts, the table, detail and Home selectors, and never reassign automatically. | state | ACT-03 | v1 |
| SA-038 | The system shall compute overdue in the organization's timezone: **Overdue** = open, due time before now; **Today** = due later on today's org date; **Upcoming** = a later org date. A timezone change (WSP-021) re-evaluates these labels and never edits the stored due instants. | ubiquitous | ACT-03, §5.1 #8 | v1 |

### 4.5 Execution

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SA-039 | When the assignee (or an owner or operations user) submits `action.start` for an `assigned` action, the system shall move it to `executing` and record who started it. The command is offline-capable and writes the event with the device-reported time and the server time. | event | ACT-02, ACT-03 | v1 |
| SA-040 | If a feature command that records a physical fact (for example `handover.scanOut`, `return.scanIn`, `inspection.record`) targets an action that is not `executing`, then the system shall reject it with `INVALID_TRANSITION`. Starting is never implicit. | unwanted | ACT-02, §5.1 #3 | v1 |
| SA-041 | If a queued `action.start` reaches the server after the action was cancelled, blocked, reassigned or its target became ineligible, then the server shall reject it (`INVALID_TRANSITION`, `FORBIDDEN` or `ACTION_TARGET_INELIGIBLE`), the outbox shall show it as rejected with the reason (CMD-037), and the action shall stay as the server holds it. Physical-fact commands queued behind it follow CMD-022. | unwanted | ACT-02, §5.1 #7 | v1 |

### 4.6 Timeline, observations and evidence

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SA-042 | The system shall show each action's history as `ActionTimeline`: typed events only, each with actor, server time in the org timezone, event kind, summary and links to evidence or effect. It shall contain no input, composer or reply. | ubiquitous | ACT-05, DS-020 | v1 |
| SA-043 | When `action.addObservation` is submitted, the system shall attach one plain-text note of 1–500 characters to one event that the caller authored and that has no note yet. A saved note cannot be edited, deleted, replied to or reacted to. It does not mention, link or notify anyone, and `@` has no meaning. | event | ACT-05 | v1 |
| SA-044 | If a note is longer than 500 characters or empty, then the system shall reject it with `VALIDATION_FAILED`. If the event already has a note or is not the caller's, then it shall reject with `OBSERVATION_EXISTS` or `FORBIDDEN`. | unwanted | ACT-05 | v1 |
| SA-045 | The system shall list evidence on an action only through the evidence commands of [evidence-video-ai](../evidence-video-ai/spec.md), and shall show an item as proof only when its status is `stored`; other statuses show their `StateBadge`. | ubiquitous | ACT-05 | v1 |

### 4.7 Lists, suggestions and Home

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SA-046 | The system shall compute suggested next actions on asset and rental detail from current state and the SA-017 eligibility function only. It shall never offer an invalid type, shall show an existing open conflicting action instead of a duplicate offer, shall order by urgency (overdue first) and then type, and shall work from the local replica offline. | ubiquitous | ACT-06 | v1.x |
| SA-047 | The mobile "My actions" list shall show only open actions assigned to the signed-in user, grouped Overdue / Today / Later ("Upcoming" is renamed "Later"). It shall have no "New" button and no free-title entry. In mobile v1 it is shown inside Today as "My jobs" (SA-069, HOM-053) and the Scan button is Today's (SA-065). (amended 2026-10-29, Wave 7; amended 2026-10-30, design) | ubiquitous | ACT-03, ACT-01 | v1 |
| SA-048 | The web actions view shall be a `DataTable` with fixed columns and server-side filters by type, state, assignee and due, plus a fixed "Awaiting my approval" quick filter. Quick filters are chips with counts, and active filters show as removable chips (SA-068). It shall have no board, kanban, custom columns, custom statuses or saved views. (amended 2026-10-30, design) | ubiquitous | ACT-03, §4.13 | v1 |
| SA-049 | The system shall provide Home selectors for pending approvals (`proposed` and amendments, for users who may approve and did not propose, **plus the viewer's own proposals while the viewer is a solo-eligible owner** under WSP-053, returned with `solo_eligible = true`; D-1, H-31; amended 2026-12-01, integration), `requested` items awaiting review, overdue, `blocked`, "Assignee no longer in team", and rejected action commands, each visible only to roles with read scope. Solo eligibility in the selector is computed from the replica's memberships and the approval policy and is a display hint only; `action.approve` re-evaluates it in the decision transaction with the memberships locked (SA-025, WSP-055). | ubiquitous | RPT-02, ACT-03 | v1 |

### 4.8 Authorization, isolation, audit, money visibility

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SA-050 | The system shall check the command's permission and scope on the server before anything else (CMD-008), for every command in §5. A technician or warehouse user can act only on actions assigned to them. | ubiquitous | ACT-04, §9.2 | v1 |
| SA-051 | The system shall isolate actions by `org_id` with forced row-level security. A request for another organization's action id shall return `404 NOT_FOUND`. A technician's sync scope shall contain only actions assigned to them and the assets linked to them (A.1). | ubiquitous | §9.2 | v1 |
| SA-052 | The system shall write an append-only audit entry for every transition, amendment, approval decision and denied attempt. The event table shall reject `UPDATE` and `DELETE`. | ubiquitous | FND-06 | v1 |
| SA-053 | When an action changes state, the system shall write an `action.state_changed` outbox record (ADR-0010) with action id, type, from/to and assignee. It shall send no message itself; `notifications` decides what, if anything, to send. | event | ACT-05 | v1 |
| SA-054 | The system shall return cost fields on an action (estimated cost, price impact) only to users with the matching `finance.read` scope; others see the field as hidden, not zero. | ubiquitous | §9.2 | v1 |
| SA-055 | The system shall expose no API or UI for custom action types, statuses, categories, priorities, SLA timers, escalation rules, board layouts, comment threads or free-title actions. | ubiquitous | §4.13, guardrails §2 | v1 |

### 4.9 UI behaviour

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| SA-056 | The action detail shall show exactly one primary next step in `PrimaryActionBar`, chosen from state and role by the table in §6.2 (SA-S02). When the user's next step belongs to someone else, it shall show `DisabledReason` with who and why. | ubiquitous | §3.4 | v1 |
| SA-057 | While offline, the propose, approve, reject, assign, cancel, block, unblock and amend controls shall be disabled with `common.offline.needsConnection`. Start shall work and show `queued` then `synced` or `rejected` (CMD-034). In v1 "Add note" is online-only (SA-073); queueing a note offline is v1.x. (amended 2026-12-01, integration) | state | §3.4, ADR-0004 | v1 |
| SA-058 | Before cancel or reject, the UI shall use `ConfirmDangerous` with the consequence text in §6.5, and require a reason code. | event | §3.4 | v1 |
| SA-059 | Where an action has more than one revision, the detail and approval review shall show a field-by-field proposed vs approved comparison; changed fields are marked by icon and text, not colour alone. | optional | ACT-04 | v1 |
| SA-060 | The propose sheet shall open only from an asset or rental detail (or from an accepted AI proposal), with the target preset and a type picker listing only types that pass SA-017 for it. It shall preview "Will be created as approved" or "Needs approval (policy version N)". | ubiquitous | ACT-01, ACT-06 | v1 |
| SA-061 | When an operator moves a `requested` action to `proposed` or `approved` (B4, B5), the system shall let them narrow the line set (remove lines, never add) and, for EXTEND, change the new end date. It shall record the changed fields as the first revision and keep the customer's original request visible. Other types keep the line set fixed (SA-003). | event | ACT-02, RNT-06 | v1.x |
| SA-062 | When `action.propose` carries `supersedes_action_id` naming a `requested` action of a different type on the same target (for example REPAIR superseding a requested REPLACE, or REPLACE superseding a REPAIR), the system shall, in one transaction, create the new action, cancel the named one with reason `superseded` and re-point links that referenced it. Otherwise it shall respond `ACTION_TARGET_INELIGIBLE`. | event | ACT-01, ACT-02 | v1.x |
| SA-063 | When the handover of the last open line of a DELIVER completes (per-line `handover.complete` and that line's acknowledgement, GP-016, or the line is released), the system shall move the DELIVER `executing → completed` with outcome `delivered_acknowledged`. While any line is open it stays `executing` (GP-045). | event | ACT-01, HND-01 | v1 |
| SA-064 | While a vendor REPAIR is `executing`, the system shall take a vendor cost above the estimate through the vendors spec's `vendorAssignment.cost.*` commands on the shared approval function (SA-032), not through `action.amend`, because `action.amend` is blocked in `executing` (SA-029). | state | ACT-04, VND-05 | v1.x |
| SA-065 | The mobile Today screen (HOM-S02) shall carry the shell's Scan button (SHL-004, HOM-046): a full-width button of at least 56dp with icon and text at the bottom of the screen in the thumb zone, directly above the tab bar, as Today's primary action. It shall open the `ScanSheet` in lookup mode (`single`, CAT-028) with the manual serial alternative, shall work offline and shall hide while the on-screen keyboard is open. The list it sits under adds no create control or free-title entry (SA-047, SA-055). It moved from SA-S01 to Today, which absorbs SA-S01 in mobile v1. `v1`. (amended 2026-10-29, Wave 7; amended 2026-10-30, design) | state | ACT-03, §3.4 | v1 |

### 4.10 Design changes (2026-10-30)

From [spec-change-list](../../design/spec-change-list.md) SC-SA-01…03 and SA-C1…C4. They change entry points, layout and wording only. The approval policy, separation of duties, the solo-owner exception and the lifecycle are unchanged.

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| SA-066 | On web, the approval review (SA-S04) shall open as a side sheet over Home and over the action or record it was opened from; the route `/actions/:actionId/review` stays for links and opens the same review as a page. Closing the sheet returns to the page underneath. Separation of duties (SA-025) and the solo-owner exception apply unchanged, and the server decides. | event | ACT-04, §5.1 #5 | v1 |
| SA-067 | The UI shall show an action's type as a word in every user-facing string: Delivery, Pickup, Return, Inspection, Repair, Replacement, Extension (for `DELIVER`, `COLLECT`, `RETURN`, `INSPECT`, `REPAIR`, `REPLACE`, `EXTEND`). The codes stay in data, commands, logs and the audit trail. | ubiquitous | ACT-01, §3.4 | v1 |
| SA-068 | The actions table (SA-S05) shall render normal states (assigned, on time, completed) with the `quiet` stamp and exceptions (overdue, blocked, assignee no longer in team) with state colour, each with icon and text. It shall show the quick filters of SA-048 as chips with counts from the same server query, and show active filters as removable chips. A count shall never be shown without its filter, and no filter shall hide rows by a read or assigned state of its own (HOM-008). | ubiquitous | ACT-03 | v1 |
| SA-069 | In mobile v1, My actions shall be shown inside Today as "My jobs", grouped Overdue / Today / Later, and there shall be no Actions tab (the tab returns in v1.x). The list rules of SA-047 are unchanged: assigned-only, no "New" button and no free-title entry. | state | ACT-03, ACT-01 | v1 |
| SA-070 | When the assignee of an `assigned` or `executing` DELIVER, COLLECT, RETURN or INSPECT taps "Start" or "Continue" on Today or on a scan result (CAT-C1), the system shall send `action.start` when the action is `assigned` and then open the type's step directly. SA-S02 stays reachable as "Job details" in the flow header. The tap is the explicit start (SA-040 is unchanged): no feature command shall start an action implicitly. | event | ACT-02, ACT-03, §5.1 #3 | v1 |
| SA-071 | The approval review (SA-S04) shall stay on mobile in v1 for `owner` and `operations`, opened from Today "Needs your approval" (HOM-055). It is online-only; separation of duties and the solo-owner rule (SA-025) are unchanged. | ubiquitous | ACT-04, §5.1 #5 | v1 |
| SA-072 | When a user who may run the step opens "Open step" on the web action detail (SA-S02) of an `executing` action, the system shall open the web screen of that type's step: a DELIVER opens the counter handover GP-S12 (`/actions/:actionId/handover`, SHL-056), a COLLECT or RETURN opens the counter return GP-S14 (`/actions/:actionId/return`), and an INSPECT opens the web inspection GP-S09 (`/assets/:assetId/inspection` for the action's asset). On mobile the deep link to the type's step is unchanged (SA-070). "Open step" sends no command and starts nothing (SA-040); a user without the step's permissions sees no "Open step" (§3, Appendix A). (amended 2026-12-01, integration; rental-golden-path §5.z #13, #21) | event | ACT-02, ACT-03 | v1 |
| SA-073 | In v1, the system shall send `action.addObservation` online-only: while the device is offline, "Add note" on SA-S02 shall be disabled with `common.offline.needsConnection` and no note shall be put in `command_queue`. `action.start` stays offline-capable, because it opens the handover, return and inspection steps that work offline. The offline path for notes (SA-057 as written before 2026-12-01) is v1.x. Reason: the v1 cut allows offline only for scan, handover, return, inspection and photo ([cto-review §8.6](../../strategy/cto-review.md) item 2; queue #107). (amended 2026-12-01, integration) | state | ACT-02, §3.4, ADR-0004 | v1 |

## 5. Commands

All commands follow [Commands & sync](../commands-and-sync/spec.md). Every state-changing command carries `expected_version` (SA-006).

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `action.propose` | online-only | `action.propose` | New action `approved` / `proposed`; or `requested → proposed / approved` | `ACTION_TARGET_INELIGIBLE`, `DUPLICATE_OPEN_ACTION`, `VALIDATION_FAILED`, `RESERVATION_CONFLICT` | SA-015..019, SA-021..024 |
| `action.approve` (optional input `soloApproval { reason, confirmed }`, Wave 7) | online-only | `action.approve` (not proposer, or solo-owner exception WSP-053) | `proposed → approved` (or amendment approved); a solo approval is flagged `self_approved` | `FORBIDDEN` (`separation_of_duties`; detail `solo_eligible`), `VALIDATION_FAILED` (solo reason), `STALE_STATE`, `INVALID_TRANSITION`, `RESERVATION_CONFLICT` | SA-024..027, SA-030, SA-031 |
| `action.reject` | online-only | `action.reject` (not proposer) | `proposed → cancelled`; or amendment rejected | `FORBIDDEN`, `STALE_STATE`, `INVALID_TRANSITION`, `VALIDATION_FAILED` | SA-026, SA-030 |
| `action.assign` | online-only | `action.assign` | `approved → assigned`; or reassign | `ASSIGNEE_INELIGIBLE`, `INVALID_TRANSITION`, `STALE_STATE`, `VALIDATION_FAILED` | SA-033..037 |
| `action.cancel` | online-only | `action.cancel` | Open states → `cancelled` | `INVALID_TRANSITION`, `STALE_STATE`, `VALIDATION_FAILED` | SA-010 |
| `action.block` | online-only | `action.block` (assigned scope for warehouse, technician) | `approved / assigned / executing → blocked` | `INVALID_TRANSITION`, `STALE_STATE`, `VALIDATION_FAILED` | SA-008 |
| `action.unblock` | online-only | `action.unblock` (assigned scope) | `blocked → resume_state` | `INVALID_TRANSITION`, `STALE_STATE` | SA-008, SA-009 |
| `action.amend` | online-only | `action.amend` | New revision; auto-approved or `blocked(awaiting_approval)` | `INVALID_TRANSITION`, `ACTION_TARGET_INELIGIBLE`, `VALIDATION_FAILED`, `STALE_STATE` | SA-028, SA-029 |
| `action.start` | offline-capable | `action.start` (assigned scope) | `assigned → executing` | `INVALID_TRANSITION`, `FORBIDDEN`, `ACTION_TARGET_INELIGIBLE`, `STALE_STATE` | SA-039, SA-041 |
| `action.addObservation` | online-only in v1 (SA-073); offline-capable in v1.x | `action.addObservation` (own event) | One note on one event | `VALIDATION_FAILED`, `OBSERVATION_EXISTS`, `FORBIDDEN` | SA-043, SA-044, SA-073 |

### Completion and verification commands (owned elsewhere)

These move `executing → completed` or `executing → verified` by calling the lifecycle service in their own transaction. Names marked *proposed* are not yet registered by their owner.

| Type | Command | Owner spec | Effect on the action | Requirements |
|---|---|---|---|---|
| DELIVER | `handover.acknowledge` (link-api or on-device) | rental-golden-path | `executing → completed` when the last line's handover completes (per-line `handover.complete`, acknowledgement GP-016; SA-063) | SA-013, SA-020 |
| COLLECT, RETURN | `return.scanIn` | rental-golden-path | `completed` when every line of the action is returned (GP-022, GP-024) | SA-013, SA-020 |
| INSPECT | `inspection.record` | rental-golden-path | `completed` on a recorded result, pass or fail (GP-026, GP-028) | SA-013, SA-020 |
| REPAIR (in-house) | `repair.recordResult` *(proposed)* | service-and-replacement | `executing → completed` with outcome | SA-011, SA-013 |
| REPAIR (vendor) | `repair.verify` *(proposed)*, then `repair.recordResult` | service-and-replacement, vendors | `executing → verified → completed`. `vendor.reportDone` only adds an event | SA-011, SA-012, SA-014 |
| REPLACE | `replacement.complete` *(proposed)*; replacement hand-over uses `handover.*` | service-and-replacement | `completed` when the replacement is acknowledged | SA-013, SA-020 |
| EXTEND | `rental.amendDates.approve` / effect hook *(EXN to confirm)* | extensions | Effect runs inside `action.approve` (SA-031); `approved → completed` | SA-031 |

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1, online-only | `action.reject`, `action.block`, `action.unblock`, `action.amend`. (`action.propose`, `action.approve`, `action.assign`, `action.cancel` are already registered; `action.start` and `action.addObservation` are already offline-capable.) **Amended 2026-12-01 (integration, queue #107):** `action.addObservation` is online-only in v1 (SA-073); ask the registry to note "online-only in v1; offline-capable from v1.x (cto-review §8.6 item 2)". `action.start` stays offline-capable in v1. |
| CMD §5.2 errors | `409 DUPLICATE_OPEN_ACTION` (`sa.error.duplicateOpen`) · `409 ACTION_TARGET_INELIGIBLE` (`sa.error.targetIneligible`) · `422 ASSIGNEE_INELIGIBLE` (`sa.error.assigneeIneligible`) · `409 OBSERVATION_EXISTS` (`sa.error.observationExists`). `FORBIDDEN` gains a `reason` detail `separation_of_duties` → copy `sa.error.selfApproval`. No change to other codes. |
| Permission keys | `action.reject`, `action.block`, `action.unblock`, `action.amend`. Role defaults in [Appendix A](#appendix-a-action-permission-defaults) |
| `_vocabulary.md` | See §5.z |
| Wave 7 (2026-10-29) | **None.** SA-065 adds a bottom Scan button to SA-S01 that mounts the shell's `ScanDock` (SHL-004). No new command, error code or permission key. SA-023 and SA-035 are used unchanged by "Hand over now" (GP-063); the web "Open step" of SA-S02 for an `executing` DELIVER should open GP-S12 (asked in GP §5.z #13; applied 2026-12-01 as SA-072, with COLLECT and RETURN opening GP-S14, GP §5.z #21) |

### 5.y Design-system requests

- `FieldDiff`: a two-column proposed vs approved list. Each row has a label, the two values (`MoneyAmount`, `OrgDate` or text), and a "Changed" marker with icon and text. Used by SA-S02 and SA-S04 (SA-059). If the design system prefers, it can be a documented pattern of `RecordList`/`Table`; the requirement is the marker, not a new visual.
- `DateRangeField` single-date mode plus a time `Select` for due time (same pattern as WSP holidays). No new composite requested.

### 5.z Cross-spec asks

- **_vocabulary.md (integrator):**
  - Add `action_event.kind`: `requested`, `proposed`, `auto_approved`, `approved`, `rejected`, `assigned`, `reassigned`, `started`, `blocked`, `unblocked`, `amended`, `amendment_approved`, `amendment_rejected`, `effect_recorded`, `evidence_attached`, `verified`, `verification_failed`, `vendor_reported`, `completed`, `cancelled`.
  - Add `action.outcome_code` per type: DELIVER `delivered_acknowledged`; COLLECT/RETURN `returned`; INSPECT `inspection_passed`, `inspection_failed`; REPAIR `repaired`, `not_repairable`; REPLACE `replacement_delivered`; EXTEND `dates_extended`.
  - Add `action.cancel_reason`: `withdrawn`, `no_longer_needed`, `customer_changed_mind`, `superseded`, `rejected`, and system-only `rental_cancelled`, `asset_retired`, `asset_lost`. Add `action.decision_reason` (for reject): `not_needed`, `wrong_details`, `cost_too_high`, `policy`.
  - Add `action.approval_reason` (auto-approval): `reserved_rental`, `active_rental`, `no_approval_point`, `point_off`, `below_threshold`.
- **workspace-and-team:** add the four new keys to Appendix A.4 with the defaults in this spec's Appendix A. Confirm WSP-018's derived flag is read from membership status at query time.
- **rental-golden-path:**
  - GP-009 and GP-021 should cite SA-023 for auto-approval; the reservation is the authorization.
  - `handover.*`, `return.*`, `inspection.record` must require the action to be `executing` (SA-040) and call the completion rule.
  - `rental.cancel` should call the system-cancel with reason `rental_cancelled` for open DELIVER actions of released lines.
  - GP's table lists `action.start` as offline for `DELIVER` only; it applies to all types.
- **service-and-replacement:** own `repair.recordResult`, `repair.verify`, `replacement.complete` (renamed in Wave 5, #20; `supersedes_action_id` added as SA-062); own the REPAIR/REPLACE input schemas and reason codes; confirm in-house REPAIR does not need `verified` (SA-OQ-02).
- **vendors:** `vendor.reportDone` must only append `vendor_reported` (SA-012); vendor cost over estimate does not use `action.amend`, which is blocked while `executing` (SA-029). It uses `vendorAssignment.cost.*` on the shared approval function (SA-032, SA-064; Wave 5 #17).
- **extensions:** *Confirmed (Wave 5, #1, #2):* EXTEND is system-executed inside `action.approve` (SA-031, SA-OQ-03); eligibility includes `partially_returned` rentals (Appendix C); narrowing and date change on `requested → proposed` are SA-061.
- **ai-intake:** `ai.proposal.accept` creates and proposes in one transaction under the accepting human (SA-021).
- **asset-catalog:** hosts SA-S09 on asset detail; `asset.retire` should reject while open committed actions exist, and call the system-cancel otherwise (SA-018).
- **home-and-reports:** consume the SA-049 selectors for exception rows.
- **notifications:** consume `action.state_changed` (SA-053); decide recipients for `action_status_changed`. Observation notes are never sent.
- **search-and-history:** index events (kind, actor, time), but not observation text beyond the owner's own search scope.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. Mobile v1 has no Actions tab: the assigned list is the "My jobs" section of Today (SA-069; the tab returns in v1.x). Web has **Actions** in the sidebar. (amended 2026-10-30, design)

### 6.1 Screen inventory

| Screen ID | Name | Platform | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| SA-S01 | My actions (in mobile v1, the "My jobs" section of Today) | M | Inside Today (v1); Actions tab root (v1.x) | owner, operations, warehouse, technician | Open the first item | Today (v1); tab (v1.x) | SA-037, SA-038, SA-047, SA-057, SA-065, SA-069, SA-070 |
| SA-S02 | Action detail | M, W | M: `Actions/:actionId`. W: `/actions/:actionId` | by read scope | One next step (SA-056) | S01, S05, asset and rental detail, Home | SA-005, SA-042, SA-045, SA-056, SA-059 |
| SA-S03 | Propose action (sheet / dialog; amend mode) | M, W | Over asset detail or rental detail | owner, operations | Propose | SA-S09 rows; asset and rental detail; accepted AI proposal | SA-017, SA-021, SA-022, SA-023, SA-028, SA-060 |
| SA-S04 | Approval review | M, W | M: `Actions/:actionId/review`. W: side sheet over Home or the record; `/actions/:actionId/review` for links | owner, operations (not the proposer, except a solo owner, WSP-053) | Approve | `ApprovalBanner` on S02; S05 filter; Home (side sheet on web, SA-066); Today "Needs your approval" (mobile, SA-071) | SA-024..026, SA-030, SA-058, SA-059 |
| SA-S05 | Actions table | W | `/actions` | owner, operations, warehouse (read), technician (own) | Open action | Sidebar; Home; member detail count | SA-048, SA-037, SA-049, SA-067, SA-068 |
| SA-S06 | Assign / reassign (sheet / dialog) | M, W | Over S02 or S05 row | owner, operations | Assign | S02 primary; S05 row | SA-033..036 |
| SA-S07 | Reason dialog (cancel, reject, block, unblock) | M, W | Over S02 or S04 | by command | Confirm | S02 secondary; S04 | SA-008..010, SA-026, SA-058 |
| SA-S08 | Add note (observation sheet) | M, W | Over S02, from an event row | event author | Save note | Event row "Add note" | SA-043, SA-044 |
| SA-S09 | Suggested next actions and open actions panel | M, W | Section inside asset detail and rental detail | owner, operations (propose); warehouse, technician (read) | Propose (on a row) | Asset detail; rental detail | SA-046, SA-017, SA-019, SA-060 |

### 6.2 Per-screen spec

#### SA-S01 My actions (mobile)

In mobile v1 this list is the "My jobs" section of Today (HOM-053, SA-069), grouped Overdue / Today / Later, and the Scan button below is Today's primary (SA-065). Tapping a row's "Start" or "Continue" follows SA-070. (amended 2026-10-30, design)

- **Purpose:** *What's next* for me.
- **Content priority:**
  1. Group **Overdue** (count), then **Today**, then **Later** (was Upcoming)
  2. Each row: type `StateBadge`, linked asset or rental label, due (org time), state, flags (blocked reason, "Assignee no longer in team" never shown here because the list is mine)
  3. Offline and sync status via the shell
- **Actions:** tap row → S02. No create button. Pull to refresh. The bottom of Today has a full-width Scan button (SA-065, HOM-046) directly above the tab bar, so a one-handed user can scan inside the thumb zone. (amended 2026-10-29, Wave 7; amended 2026-10-30, design)
- **Data:** `useMyActions()` selector over the local replica (assigned = me, state ∈ requested..executing, blocked). Groups from SA-038.

```
Mobile S01
┌──────────────────────────┐
│ My actions            ⌖  │
│ Overdue (1)              │
│ ▸ ⛟ Collect · DL-0412    │
│   Rental R-1093 · due Mon │
│   In progress             │
│ Today (2)                │
│ ▸ ⛟ Deliver · 3 laptops  │
│   R-1101 · 5:00 pm        │
│ ▸ ⚙ Inspect · DL-0388    │
│   Today 6:00 pm · Blocked │
│ Later (4)                │
│ [ ▢  Scan a laptop    ]  │
└──────────────────────────┘
```

#### SA-S02 Action detail

- **Purpose:** *Who has it, what's next, what changed.*
- **Content priority:**
  1. `RecordHeader`: type, `StateBadge` (+ blocked reason), linked asset and rental links
  2. `ApprovalBanner` when `proposed` or awaiting approval
  3. One primary next step (`PrimaryActionBar`); `DisabledReason` if it is someone else's
  4. Assignee, due time (overdue label), "Assignee no longer in team" flag
  5. Terms: proposed vs approved (`FieldDiff` when there is more than one revision), policy version
  6. Evidence (`EvidenceGrid`, only `stored` as proof)
  7. `ActionTimeline` (events only); your own events show "Add note" if no note yet
- **Primary next step by state and role:**

| State | Assignee / actor | Operations / owner | Others |
|---|---|---|---|
| `requested` | n/a | "Review and propose" | none |
| `proposed` | n/a | If not the proposer: "Review approval" (S04). If proposer: none + `DisabledReason` "Another person must approve"; a solo owner (WSP-053, Wave 7) gets "Review approval" instead | none |
| `approved` | n/a | "Assign" (S06) | none |
| `assigned` | "Start" | "Reassign" | none |
| `executing` | Type step, for example "Scan out" (deep link to the owning spec's screen) | "Open step" (web: GP-S12 for DELIVER, GP-S14 for COLLECT and RETURN, GP-S09 for INSPECT, SA-072) | none |
| `blocked` | none | "Unblock" (or "Review amendment" if `awaiting_approval`) | none |
| `verified` | n/a | "Complete" (type's completion step) | none |
| `completed`, `cancelled` | none, history only | none | none |

- **Secondary:** Add note (own event), Amend (S03 amend mode), Block (S07), Cancel (S07, `ConfirmDangerous`).
- **Mobile v1 (SA-070):** the assignee normally reaches the type's step from "Start" or "Continue" on Today or a scan result; this screen stays reachable as "Job details" in the flow header. (amended 2026-10-30, design)
- **Layout:** Mobile single scroll, `PrimaryActionBar` pinned at the bottom (`DetailLayout.Footer`). Web two panes: record and terms on the left, side pane with timeline.
- **Data:** `useAction(id)`, `useActionEvents(id)`, `useEvidence(actionId)`; commands per §5.

```
Web S02 (lg+)
┌ Actions / COLLECT · DL-0412 ─────────────────────────────────────────┐
│ ⛟ Collect          [In progress]      Rental R-1093 · Laptop DL-0412  │
│ Assignee Arjun K · Due Mon 4 Nov, 6:00 pm (overdue 1 day)             │
│ ┌ Terms ─────────────────────────┐ ┌ History ───────────────────────┐ │
│ │ Lines  DL-0412                  │ │ Mon 9:02 Arjun · Started       │ │
│ │ Policy v3 · auto: active rental │ │   Note: "Customer not home…"   │ │
│ │ Evidence  4 stored              │ │ Sun 6:10 Ravi · Assigned Arjun │ │
│ └─────────────────────────────────┘ │ Sun 6:09 System · Auto-approved│ │
│                                     └────────────────────────────────┘ │
│ [ Open step: Scan in ]   Block · Cancel                               │
└───────────────────────────────────────────────────────────────────────┘
```

#### SA-S03 Propose action (and amend mode)

- **Purpose:** turn a decision about this asset or rental into a typed action.
- **Content priority:**
  1. Target (preset, read-only): asset or rental, with line checkboxes for DELIVER/COLLECT/RETURN/EXTEND
  2. Type picker (only valid types; each with a one-line description)
  3. Type-specific inputs (Appendix C): typed fields only, plus an optional reason code
  4. Optional assignee and due time (prefilled, SA-035)
  5. Preview: "Will be created as approved" or "Needs approval (policy version N)"
  6. Optional note, 500 characters
- **Primary:** "Propose" (label "Create" when the preview says approved). Amend mode: pre-filled with current terms; primary "Submit change"; shows the diff before submit.
- **Errors inline:** `DUPLICATE_OPEN_ACTION` with link to the open action; `ACTION_TARGET_INELIGIBLE` with the reason; `RESERVATION_CONFLICT` with `ConflictAlternatives` for REPLACE and EXTEND.
- **Data:** `isEligible(type, target)`, `evaluateApproval(...)` (preview only; the server decides). Command: `action.propose` / `action.amend`.

#### SA-S04 Approval review

On web it opens as a side sheet over Home or the record (SA-066); on mobile v1 it opens from Today "Needs your approval" for owner and operations (SA-071). (amended 2026-10-30, design)

- **Purpose:** *What changed* and who decides.
- **Content priority:**
  1. What is proposed, by whom, when, and the linked asset or rental
  2. `FieldDiff`: proposed vs currently approved (or "New" for a first proposal)
  3. Policy reason: "Replacement needs approval (policy version 3)"; impact summary (cost shown only with `finance.read`)
  4. Evidence or reported fault, if linked
  5. Primary "Approve"; secondary "Reject" (S07)
- If the viewer is the proposer: Approve and Reject are replaced by `DisabledReason` "You proposed this. Another person must approve." (SA-025). **Solo owner (Wave 7; D-1, H-31):** when the server marks the viewer as the only eligible approver (`solo_eligible`), Approve stays and opens `ConfirmDangerous` with `wsp.approvals.soloConfirm` and a required reason (`wsp.approvals.soloReason`, 10 to 200 characters, with a counter); Reject stays replaced (the proposer cancels instead); the decided action shows `wsp.approvals.selfApproved` with icon and text in its timeline (WSP-054, WSP-055).
- **Data:** `useAction(id)` with revisions; commands `action.approve`, `action.reject`.

#### SA-S05 Actions table (web)

- **Purpose:** the team's open work by type, state, owner, due.
- **Columns (fixed):** Type, Target (asset or rental), State (`StateBadge`), Assignee (with "Assignee no longer in team" flag), Due (`OrgDate`, overdue marked), Updated.
- **Filters (server-side):** type, state, assignee, due (overdue / today / next 7 days / range). Quick filters, as chips with counts: "Awaiting my approval", "Overdue", "Assignee no longer in team", "Mine"; active filters show as removable chips; normal states use the `quiet` stamp (SA-068). Type shows as a word (SA-067). (amended 2026-10-30, design)
- **Actions:** row → S02. No bulk actions, no inline state change, no board toggle.
- **Data:** `useActionsTable(filters, sort, page)` server-side.

#### SA-S06 Assign / reassign

- **Content:** assignee picker (active members whose role can execute the type; each shows their count of open actions), due date + time (default SA-035), a hint when the choice is outside working hours or a holiday (WSP-022). Primary "Assign" (or "Reassign").
- **Data:** `action.assign`.

#### SA-S07 Reason dialog

- **Content:** a variant per command: cancel (`cancel_reason`), reject (`decision_reason`), block (`blocked_reason`), unblock (confirmation only). Optional note 500 characters. Cancel and reject use `ConfirmDangerous` with consequence text.
- **Data:** `action.cancel`, `action.reject`, `action.block`, `action.unblock`.

#### SA-S08 Add note

- **Purpose:** the one allowed free text. Entered here, in the event's own form, not in the timeline (DS-020).
- **Content:** the event it attaches to (kind and time), a text area with a live counter (max 500), a line "One note per event. It can't be edited or replied to, and nobody is notified." Primary "Save note".
- **Offline:** works; shows `queued`.

#### SA-S09 Suggested next actions and open actions panel

- **Purpose:** *What's next* on a record.
- **Content priority:**
  1. Open actions on this record (type, state badge, assignee, due), linking to S02
  2. "Suggested next" rows (at most 3): type, target, one-line reason, "Propose" button (opens S03 preset)
  3. If nothing is valid: nothing (no empty prompt) on the asset page. On a rental that is `completed`, a quiet line "No actions available".
- **Rules:** [Appendix E](#appendix-e-suggested-next-actions). Hosted in asset detail and rental detail; this spec owns the panel contents.
- **Data:** `selectSuggestedActions(record)` (pure, offline).

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Header, links | `Card` | `Card` | `RecordHeader`, `DetailLayout` | Type + state shown by `StateBadge` |
| Scan dock (S01) | n/a | RNR `Button` (icon + text), full width, 56dp, above the tab bar | `ScanSheet` | SA-065; secondary appearance; lookup only, no create |
| State, type, blocked reason | `Badge` | `Badge` | `StateBadge`, `StatusChip` | Icon + text, mapped in DS |
| Primary next step | `Button` | `Button` | `PrimaryActionBar` | One primary (DS-027) |
| Unavailable step | `Tooltip` (not alone) | text | `DisabledReason` | Visible text (DS-028) |
| Approval prompt | `Alert` | `Alert` | `ApprovalBanner` | Approve/Reject slots appear only if `can()` allows |
| Proposed vs approved | `Table` | `Card` rows | `FieldDiff` (DS request §5.y) | Marker by icon and text |
| Evidence | — | — | `EvidenceGrid`, `EvidenceCapture` (from the owning step) | Only `stored` is proof |
| Timeline | — | — | `ActionTimeline` | No input slot; "Add note" is a button on an event row |
| Actions table | TanStack Table + `Table` | — (web only) | `DataTable` | Server-side filters |
| My actions list | — | `FlashList` rows in `Card` | `RecordList` (section headers with counts) | Groups Overdue / Today / Upcoming |
| Filters | `Select`, `Popover`, `Command` | — | — | Fixed filter set |
| Propose, assign, reason, note | `Dialog` | bottom sheet substitute (DS table) | — | Sheets on mobile |
| Type picker | `RadioGroup` | `RadioGroup` | — | Each option with a one-line description |
| Line selection | `Checkbox` | `Checkbox` | `AssetCard` (compact) | Only eligible lines enabled |
| Assignee picker | `Select` / `Command` | native picker sheet | — | Eligible members only |
| Due date and time | `Calendar` in `Popover` + `Select` | native pickers | `DateRangeField` (single-date), `OrgDate` | Org timezone |
| Reasons | `Select` | `Select` | — | Typed codes |
| Note | `Textarea` | `Textarea` | — | 500-character counter, live region |
| Dangerous confirm | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | Cancel, reject |
| Conflict on propose | — | — | `ConflictAlternatives` | REPLACE, EXTEND |
| Money | — | — | `MoneyAmount` | Hidden without `finance.read` |
| Empty, error, loading | — | — | `EmptyState`, `ErrorState`, `LoadingSkeleton`, `OfflineBanner`, `StaleLabel` | — |
| Suggested panel | `Card` | `Card` | `RecordList`, `StateBadge` | No custom composite |

Screen coverage: SA-S01 ✓ SA-S02 ✓ SA-S03 ✓ SA-S04 ✓ SA-S05 ✓ SA-S06 ✓ SA-S07 ✓ SA-S08 ✓ SA-S09 ✓ (all use the rows above).

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5. "Queued" applies only to offline-capable commands (`action.start`; `action.addObservation` from v1.x only, SA-073). All other commands are online-only (CMD-004).

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| SA-S01 | `LoadingSkeleton` rows | `sa.my.empty` (in Today: `hom.today.noJobs`) | n/a | grouped list | `StaleLabel` | works from replica, the Scan dock too; `OfflineBanner` | n/a | row shows queued start marker | row updates | `sa.error.*` on row from outbox (CMD-037) | n/a | tab hidden without `action.read` | Scan (header and dock) disabled while the camera is denied: `shl.scan.denied` | `ErrorState` |
| SA-S02 | skeleton | n/a | `common.timeline.empty` | detail | `StaleLabel` | read; online-only steps disabled `common.offline.needsConnection` | "Saving…" | "Saved on this phone" (start; note from v1.x, SA-073) | toast `sa.detail.saved` | `INVALID_TRANSITION` → `cmd.error.invalidTransition`; `STALE_STATE` → `cmd.error.staleState`; `FORBIDDEN` → `cmd.error.forbidden` | `STALE_STATE`: banner "Updated by someone else", reload | technician not assigned: SHL-S09 Not available (404) | proposer on own proposal: `sa.approval.proposerReason` | `ErrorState` |
| SA-S03 | skeleton | form, preset target | n/a | form | n/a | Propose disabled `common.offline.needsConnection` | "Saving…" | n/a (online-only) | → S02 | `DUPLICATE_OPEN_ACTION` → `sa.error.duplicateOpen`; `ACTION_TARGET_INELIGIBLE` → `sa.error.targetIneligible`; `VALIDATION_FAILED` per field | `RESERVATION_CONFLICT` → `ConflictAlternatives` | hidden for warehouse, technician | Propose until valid | `sa.error.generic` |
| SA-S04 | skeleton | n/a | n/a | diff + decision | `StaleLabel` | Approve/Reject disabled | "Approving…" | n/a (online-only) | → S02, toast `sa.approval.approved` | `FORBIDDEN` → `sa.error.selfApproval`; `FORBIDDEN` with `solo_eligible` → `wsp.error.soloEligible` (Wave 7); `VALIDATION_FAILED` (solo reason) per field; `STALE_STATE` → `cmd.error.staleState` | `RESERVATION_CONFLICT` → `ConflictAlternatives` | hidden without `action.approve` | proposer: `sa.approval.proposerReason`; solo owner: Approve until the reason is 10 to 200 characters | `ErrorState` |
| SA-S05 | table skeleton | `sa.table.empty` | `common.empty.filtered.title` | table | `StaleLabel` | read (synced copy) + banner | n/a | n/a | n/a | n/a | n/a | hidden without `action.read`; technician sees own only | n/a | `ErrorState` |
| SA-S06 | skeleton | n/a | n/a | form | n/a | Assign disabled | "Assigning…" | n/a (online-only) | toast `sa.assign.saved` | `ASSIGNEE_INELIGIBLE` → `sa.error.assigneeIneligible`; `VALIDATION_FAILED` (past due) | `STALE_STATE` → `cmd.error.staleState` | hidden for warehouse, technician | Assign until assignee and due valid | `sa.error.generic` |
| SA-S07 | n/a | form | n/a | form | n/a | Confirm disabled | "Saving…" | n/a (online-only) | toast `sa.reason.saved` | `INVALID_TRANSITION` → `cmd.error.invalidTransition` | `STALE_STATE` | by command permission | Confirm until reason chosen | `sa.error.generic` |
| SA-S08 | n/a | empty text area | n/a | text + counter | n/a | works | "Saving…" | "Saved on this phone" | toast `sa.note.saved` | `OBSERVATION_EXISTS` → `sa.error.observationExists`; `VALIDATION_FAILED` → `sa.note.tooLong` | n/a | own events only | Save until 1–500 characters | `sa.error.generic` |
| SA-S09 | skeleton rows | n/a (renders nothing) | n/a | open + suggested rows | `StaleLabel` | works from replica; Propose disabled | n/a | n/a | n/a | n/a | n/a | Propose hidden for warehouse, technician | Duplicate shown as link, not offer | `ErrorState` |

### 6.5 Copy

Type and state labels come from `common.state.actionType.*` and `common.state.action.*` (design-system). Error copy reuses `cmd.error.*` keys where the code is not new.

| Key | English | Context / translator note | Max length | ICU |
|---|---|---|---|---|
| `sa.tab.title` | Actions | Tab and sidebar label | 12 | — |
| `sa.my.title` | My actions | S01 heading | 20 | — |
| `sa.my.group.overdue` | Overdue ({count}) | Group header | 24 | `count` |
| `sa.my.group.today` | Today ({count}) | Group header | 24 | `count` |
| `sa.my.group.upcoming` | Later ({count}) | Group header (renamed from Upcoming; key kept; amended 2026-10-30, design) | 24 | `count` |
| `sa.type.label` | {type, select, deliver {Delivery} collect {Pickup} return {Return} inspect {Inspection} repair {Repair} replace {Replacement} other {Extension}} | Action type as a word everywhere in the UI (SA-067) | 14 | `type` |
| `sa.table.chipCount` | {label} · {count} | Quick filter chip with its count (SA-068) | 30 | `label`, `count` |
| `sa.table.removeFilter` | Remove filter: {label} | Accessible name of a removable chip | 40 | `label` |
| `sa.action.jobDetails` | Job details | Link in the mobile flow header (SA-070) | 14 | — |
| `sa.my.empty` | Nothing is assigned to you right now. | S01 first run | 50 | — |
| `sa.row.due` | Due {when} | Row | 24 | `when` (org date/time) |
| `sa.row.overdueBy` | {days, plural, one {# day overdue} other {# days overdue}} | Row | 30 | `days` |
| `sa.detail.assignee` | Assigned to {name} | Detail | 40 | `name` |
| `sa.detail.unassigned` | Not assigned yet | Detail | 25 | — |
| `sa.detail.policyVersion` | Approval policy version {n} | Terms | 40 | `n` |
| `sa.detail.autoApproved` | Approved automatically: {reason} | Event/terms | 60 | `reason` |
| `sa.detail.saved` | Saved | Toast | 12 | — |
| `sa.detail.start` | Start | Primary (assignee) | 12 | — |
| `sa.detail.reviewAndPropose` | Review and propose | Primary for `requested` | 25 | — |
| `sa.detail.reviewApproval` | Review approval | Primary for `proposed` | 25 | — |
| `sa.detail.assign` | Assign | Primary for `approved` | 12 | — |
| `sa.detail.reassign` | Reassign | Secondary | 12 | — |
| `sa.detail.unblock` | Unblock | Primary for `blocked` | 12 | — |
| `sa.detail.complete` | Complete | Primary for `verified` | 12 | — |
| `sa.detail.addNote` | Add note | Event row button | 15 | — |
| `sa.detail.block` | Block | Secondary | 12 | — |
| `sa.detail.cancel` | Cancel action | Secondary | 20 | — |
| `sa.detail.amend` | Change terms | Secondary | 20 | — |
| `sa.detail.waitingApproval` | Waiting for another person to approve. | `DisabledReason` for proposer | 50 | — |
| `sa.event.requested` | Requested | Timeline kind | 20 | — |
| `sa.event.proposed` | Proposed by {name} | Timeline | 40 | `name` |
| `sa.event.autoApproved` | Approved automatically | Timeline | 30 | — |
| `sa.event.approved` | Approved by {name} | Timeline | 40 | `name` |
| `sa.event.rejected` | Rejected by {name} | Timeline | 40 | `name` |
| `sa.event.assigned` | Assigned to {name} | Timeline | 40 | `name` |
| `sa.event.reassigned` | Reassigned from {from} to {to} | Timeline | 60 | `from`, `to` |
| `sa.event.started` | Started by {name} | Timeline | 40 | `name` |
| `sa.event.blocked` | Blocked: {reason} | Timeline | 50 | `reason` |
| `sa.event.unblocked` | Unblocked | Timeline | 20 | — |
| `sa.event.amended` | Terms changed by {name} | Timeline | 40 | `name` |
| `sa.event.amendmentApproved` | Change approved by {name} | Timeline | 45 | `name` |
| `sa.event.amendmentRejected` | Change rejected by {name} | Timeline | 45 | `name` |
| `sa.event.verified` | Verified by {name} | Timeline | 40 | `name` |
| `sa.event.verificationFailed` | Check failed. Still open. | Timeline | 40 | — |
| `sa.event.vendorReported` | Vendor reported done (not yet checked) | Timeline | 50 | — |
| `sa.event.completed` | Completed: {outcome} | Timeline | 50 | `outcome` |
| `sa.event.cancelled` | Cancelled: {reason} | Timeline | 50 | `reason` |
| `sa.event.effect` | Recorded: {effect} | Linked effect | 50 | `effect` |
| `sa.event.deviceTime` | Done offline at {time} | Detail line when device and server times differ | 35 | `time` |
| `sa.approval.title` | Review approval | S04 heading | 25 | — |
| `sa.approval.reason` | {point} needs approval (policy version {n}). | Policy reason | 70 | `point`, `n` |
| `sa.approval.approve` | Approve | Primary | 12 | — |
| `sa.approval.reject` | Reject | Secondary | 12 | — |
| `sa.approval.proposerReason` | You proposed this. Another person must approve. | `DisabledReason` | 60 | — |
| `sa.approval.approved` | Approved | Toast | 12 | — |
| `sa.approval.diffTitle` | Proposed vs approved | Section | 30 | — |
| `sa.approval.changed` | Changed | Diff marker | 12 | — |
| `sa.approval.new` | New | Diff marker | 10 | — |
| `sa.propose.title` | Propose an action | S03 | 25 | — |
| `sa.propose.create` | Create | Primary when auto-approved | 12 | — |
| `sa.propose.propose` | Propose | Primary when approval needed | 12 | — |
| `sa.propose.preview.approved` | Will be created as approved. | Preview | 40 | — |
| `sa.propose.preview.needsApproval` | Needs approval (policy version {n}). | Preview | 45 | `n` |
| `sa.propose.noTypes` | No action is available for this right now. | Picker empty | 50 | — |
| `sa.propose.amendTitle` | Change terms | S03 amend mode | 20 | — |
| `sa.propose.submitChange` | Submit change | Primary, amend | 18 | — |
| `sa.assign.title` | Assign | S06 | 12 | — |
| `sa.assign.openCount` | {count, plural, one {# open action} other {# open actions}} | Picker row | 25 | `count` |
| `sa.assign.outsideHours` | This time is outside working hours. | Hint | 45 | — |
| `sa.assign.saved` | Assigned | Toast | 12 | — |
| `sa.reason.cancelTitle` | Cancel this action? | `ConfirmDangerous` | 30 | — |
| `sa.reason.cancelBody` | Cancel {type} for {target}? Nothing already recorded is undone. It stays in history. | Consequence | 100 | `type`, `target` |
| `sa.reason.rejectTitle` | Reject this proposal? | `ConfirmDangerous` | 30 | — |
| `sa.reason.rejectBody` | The proposal is closed and nothing is reserved or changed. {name} is told its status changed. | Consequence | 100 | `name` |
| `sa.reason.blockTitle` | Block this action | S07 | 25 | — |
| `sa.reason.saved` | Saved | Toast | 12 | — |
| `sa.reason.cancel.withdrawn` | I proposed it by mistake | Cancel reason | 40 | — |
| `sa.reason.cancel.noLongerNeeded` | No longer needed | Cancel reason | 30 | — |
| `sa.reason.cancel.customerChangedMind` | Customer changed their mind | Cancel reason | 40 | — |
| `sa.reason.cancel.superseded` | Replaced by another action | Cancel reason | 40 | — |
| `sa.reason.decision.notNeeded` | Not needed | Reject reason | 20 | — |
| `sa.reason.decision.wrongDetails` | Details are wrong | Reject reason | 30 | — |
| `sa.reason.decision.costTooHigh` | Cost is too high | Reject reason | 30 | — |
| `sa.reason.decision.policy` | Against company policy | Reject reason | 30 | — |
| `sa.note.title` | Add note | S08 | 15 | — |
| `sa.note.helper` | One note per event. It can't be edited or replied to, and nobody is notified. | Helper | 85 | — |
| `sa.note.counter` | {count} of 500 | Counter | 15 | `count` |
| `sa.note.save` | Save note | Primary | 15 | — |
| `sa.note.saved` | Note saved | Toast | 15 | — |
| `sa.note.tooLong` | Notes can be up to 500 characters. | Error | 40 | — |
| `sa.table.empty` | No actions yet. Propose one from an asset or rental. | S05 first run | 60 | — |
| `sa.table.filterAwaitingMe` | Awaiting my approval | Quick filter chip | 25 | — |
| `sa.table.filterOverdue` | Overdue | Quick filter | 12 | — |
| `sa.table.filterAssigneeGone` | Assignee no longer in team | Quick filter (matches `wsp.team.assigneeGone`) | 30 | — |
| `sa.suggest.title` | Next steps | S09 section | 15 | — |
| `sa.suggest.open` | Open actions | S09 section | 15 | — |
| `sa.suggest.none` | No actions available | S09 completed rental | 25 | — |
| `sa.suggest.reason.collectDue` | Return is overdue. | Row reason | 30 | — |
| `sa.suggest.reason.deliverReserved` | Reserved and not yet delivered. | Row reason | 40 | — |
| `sa.suggest.reason.inspectQuarantine` | Waiting for inspection. | Row reason | 30 | — |
| `sa.suggest.reason.repairFailed` | Inspection failed. | Row reason | 25 | — |
| `sa.suggest.existing` | {type} already open | Duplicate link | 30 | `type` |
| `sa.flag.blockedReason` | Blocked: {reason} | Row flag | 40 | `reason` |
| `sa.error.duplicateOpen` | A {type} is already open for this. Open it instead. | `DUPLICATE_OPEN_ACTION` | 60 | `type` |
| `sa.error.targetIneligible` | This can't be done right now: {reason}. | `ACTION_TARGET_INELIGIBLE` | 70 | `reason` |
| `sa.error.assigneeIneligible` | {name} can't be assigned this type of action. | `ASSIGNEE_INELIGIBLE` | 55 | `name` |
| `sa.error.observationExists` | This event already has a note. | `OBSERVATION_EXISTS` | 40 | — |
| `sa.error.selfApproval` | You proposed this, so another person must approve. | `FORBIDDEN` / `separation_of_duties` | 60 | — |
| `sa.error.generic` | Something went wrong. Try again. | Fallback | 40 | — |

Rules from the template apply. Observation text is user content and is never used in a message key.

### 6.6 Accessibility checklist

| Check | SA-S01 | SA-S02 | SA-S03 | SA-S04 | SA-S05 | SA-S06 | SA-S07 | SA-S08 | SA-S09 |
|---|---|---|---|---|---|---|---|---|---|
| Focus order defined (first control focused on load) | ✓ (heading → first group) | ✓ (heading → primary) | ✓ (type picker) | ✓ (diff → Approve) | ✓ (filters → table) | ✓ (assignee) | ✓ (reason) | ✓ (text area) | ✓ |
| Keyboard path (web): all actions without a mouse | n/a (mobile) | ✓ | ✓ (Esc closes) | ✓ | ✓ (row → Enter) | ✓ | ✓ | ✓ | ✓ |
| Accessible names / labels | ✓ (row: "Collect, DL-0412, due Monday, overdue") | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ (counter announced at 450 and 500) | ✓ |
| Polite live region for status and errors | ✓ | ✓ (state changes, queued/synced) | ✓ | ✓ (decision result) | ✓ (filter result count) | ✓ | ✓ | ✓ | ✓ |
| Targets ≥ 48dp mobile / ≥ 24px web, 44px primary | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tokens only; never colour alone (state, overdue, changed marker have icon and text) | ✓ | ✓ | ✓ | ✓ (changed marker) | ✓ | ✓ | ✓ | ✓ | ✓ |
| Reduced motion | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 200% text without clipping | ✓ | ✓ | ✓ | ✓ | ✓ (table scrolls) | ✓ | ✓ | ✓ | ✓ |
| Errors associated with fields | n/a | ✓ | ✓ | n/a | n/a | ✓ | ✓ | ✓ | n/a |
| Scan / signature alternatives | ✓ (header Scan and the bottom Scan dock open the sheet with manual serial entry, SHL-004, SA-065) | n/a (steps are in the owning spec) | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| SA-S01 | n/a | n/a | n/a | n/a | n/a | Single column, two-line rows; Scan dock 56dp full width above the tab bar | Single column; Scan dock full width |
| SA-S02 | Two panes (terms · history) | Two panes | One pane, history below | One pane | n/a | One pane, pinned `PrimaryActionBar` | Same |
| SA-S03 | Dialog 560px | Dialog 560px | Dialog 560px | Full-screen sheet | n/a | Full-height sheet | 90% height sheet |
| SA-S04 | Two columns (diff · decision) | Two columns | One column | One column | n/a | Full screen | Full screen |
| SA-S05 | All columns | Hides "Updated" | Hides "Target" id (shown under type) | Stacked rows (`DataTable` card mode) | n/a | n/a (web only) | n/a |
| SA-S06 | Dialog 480px | Dialog 480px | Dialog 480px | Full-screen sheet | n/a | Full-height sheet | 70% height sheet |
| SA-S07 | Dialog 480px | same | same | Full-screen sheet | n/a | Sheet | Sheet |
| SA-S08 | Dialog 480px | same | same | Full-screen sheet | n/a | Keyboard-aware sheet | Keyboard-aware sheet |
| SA-S09 | Card in side pane | same | Card in main flow | Card in main flow | n/a | Section, rows stack | Section |

### 6.8 Offline and permission variants

| Screen | Works offline? | "Needs connection" actions | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| SA-S01 | Yes (replica); the Scan dock works offline | none | full | full | full | full (assigned only) |
| SA-S02 | Read and Start (Add note from v1.x, SA-073) | Propose, Approve, Reject, Assign, Cancel, Block, Unblock, Change terms; Add note in v1 | full | full | read-only; Start, Add note, Block on own | read-only; Start, Add note, Block on own (assigned only) |
| SA-S03 | No | Propose, Submit change | full | full | hidden | hidden |
| SA-S04 | No | Approve, Reject | full (not own proposal) | full (not own proposal) | hidden | hidden |
| SA-S05 | Read (synced copy) | none | full | full | read-only | read-only (own only) |
| SA-S06 | No | Assign | full | full | hidden | hidden |
| SA-S07 | No | Confirm | full | full | disabled (reason: Block/Unblock on own only; Cancel hidden) | disabled (reason: Block/Unblock on own only; Cancel hidden) |
| SA-S08 | Yes | none | full (own events) | full (own events) | full (own events, assigned) | full (own events, assigned) |
| SA-S09 | Read (replica) | Propose | full | full | read-only (open actions only) | read-only (assigned records only) |

### 6.9 Instrumentation

`action_proposed` (type, auto_approved), `action_approved` (time from proposal), `action_started`, `action_completed` (type, time from approval), `action_cancelled` (reason), `action_blocked` (reason), `action_rejected_command` (code). These feed the north-star metric (PRD §8.1). No names, serials or note text in events.

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| SAT-001 | unit | **Given** the transition table in `packages/domain` **when** every (from, to) pair of the nine states is tested **then** exactly the pairs in Appendix B are legal. | SA-001, SA-002 |
| SAT-002 | integration | **Given** an action in `proposed` **when** `action.assign` is sent **then** `INVALID_TRANSITION`, state unchanged, a denied attempt audited. Same for `approved → executing`, `assigned → completed`, `executing → approved`. | SA-002, SA-052 |
| SAT-003 | integration | **Given** any action **when** SQL tries `UPDATE ... SET state` outside the lifecycle service **then** the trigger rejects illegal pairs. | SA-001 |
| SAT-004 | integration | **Given** an approved COLLECT **when** a client tries to change its `type`, `rental_id` or lines **then** the change is rejected; cancel + propose is the only path. | SA-003 |
| SAT-005 | integration | **Given** a `completed` action and a `cancelled` action **when** assign, start, block, amend or cancel is sent **then** each fails `INVALID_TRANSITION`; `action.addObservation` on an existing event succeeds. | SA-004, SA-043 |
| SAT-006 | integration | **Given** any successful transition **when** the event table is read **then** exactly one event exists with actor, server time, kind, from/to and `command_id`; `UPDATE` and `DELETE` on events fail. | SA-005, SA-052 |
| SAT-007 | integration | **Given** a `proposed` REPLACE **when** `action.approve` and `action.cancel` are submitted at the same instant **then** exactly one commits; the other returns `STALE_STATE` or `INVALID_TRANSITION` with the current state; no half-applied effect remains. | SA-006 |
| SAT-008 | integration | **Given** a command sent twice with one `command_id` **when** processed **then** one event and one effect exist, and the second returns the stored result. | SA-007 |
| SAT-009 | integration | **Given** an `executing` action **when** `action.block` with `awaiting_parts` then `action.unblock` run **then** it returns to `executing`. Blocking from `proposed` fails. | SA-008 |
| SAT-010 | integration | **Given** an amendment pending (`blocked(awaiting_approval)`) **when** `action.unblock` is sent **then** `INVALID_TRANSITION`; approving the amendment leaves the block. | SA-009, SA-030 |
| SAT-011 | integration | **Given** actions in `proposed`, `assigned`, `blocked` and `executing` (no effect) and `executing` (custody moved) **when** each is cancelled **then** the first four succeed with a reason code and the last returns `INVALID_TRANSITION`. | SA-010 |
| SAT-012 | integration | **Given** a vendor-route REPAIR in `executing` **when** `repair.recordResult` is sent **then** `INVALID_TRANSITION`. **When** verified then completed **then** it succeeds. An in-house REPAIR completes directly. | SA-011 |
| SAT-013 | integration | **Given** a vendor link, an AI result and a system job **when** each tries to verify or complete an action **then** each is rejected; only an internal authorized user can verify, and only with `stored` evidence. | SA-012, SA-021 |
| SAT-014 | integration | **Given** a DELIVER with one mandated photo still `uploading` **when** the completion command runs **then** `EVIDENCE_MISSING` lists it; once `stored`, the action completes with `outcome_code = delivered_acknowledged` and the movement linked on the event. | SA-013, SA-045 |
| SAT-015 | integration | **Given** a vendor REPAIR where the vendor reported done **when** the post-receipt inspection fails **then** the action stays `executing`, a `verification_failed` event is added, and the asset stays unavailable. | SA-014 |
| SAT-016 | integration | **Given** the database **when** an insert has neither `asset_id` nor `rental_id` **then** the `CHECK` rejects it. A DELIVER with no line rows fails the deferred constraint; a line from another rental is rejected. | SA-015 |
| SAT-017 | integration | **Given** the propose payload schema **when** a title, description, category or priority field is sent **then** it is rejected `VALIDATION_FAILED`, and the OpenAPI document has no such field. | SA-016, SA-055 |
| SAT-018 | unit | **Given** the eligibility table of Appendix C **when** each type is checked against every asset state and rental/line status **then** results equal the table, and propose, start, picker and suggestions all call the same function. | SA-017 |
| SAT-019 | integration | **Given** an asset in `retired` and one in `lost` **when** `action.propose` is sent for each **then** `ACTION_TARGET_INELIGIBLE`. **Given** an open action whose asset is then retired **then** it is cancelled with reason `asset_retired` and an event. | SA-018 |
| SAT-020 | integration | **Given** an open COLLECT on line L1 **when** a second COLLECT or a RETURN on L1 is proposed **then** `DUPLICATE_OPEN_ACTION` naming the first. **When** the first completes **then** a new one is accepted. Two simultaneous proposals create exactly one. | SA-019 |
| SAT-021 | integration | **Given** an open REPAIR on asset A **when** a REPLACE on the same asset's line, an INSPECT, and a COLLECT for a different line are proposed **then** all succeed (different groups or targets). | SA-019 |
| SAT-022 | integration | **Given** an executing COLLECT **when** `return.scanIn` succeeds for its only line **then** the action completes and the timeline links the movement, while smart-actions wrote no custody row itself (verified by test double on the custody table). | SA-020, SA-013 |
| SAT-023 | integration | **Given** a capability link submission (`issue.report`) and a system job **when** each creates an action **then** it starts `requested` with the right `origin`. An accepted AI proposal becomes `proposed` or `approved` only through a human `action.propose`. | SA-021 |
| SAT-024 | unit | **Given** policy v3 with replacement on, extension off, and thresholds **when** the evaluation function runs for REPLACE, EXTEND, INSPECT and for amounts above and below a threshold **then** it returns required/not-required, the point and version as expected. | SA-022 |
| SAT-025 | integration | **Given** a reserved rental **when** an operator proposes a DELIVER with assignee and due time **then** the action is `approved` (reason `reserved_rental`) then `assigned`, with an `auto_approved` event holding the policy version. Same for COLLECT and RETURN on active lines. | SA-023 |
| SAT-026 | integration | **Given** the approval policy turned to require approval for a type **when** GP-009's DELIVER path and the shared evaluator both run **then** they agree (one function), and a policy change never alters an already auto-approved action. | SA-023, SA-027, SA-032 |
| SAT-027 | integration | **Given** a `proposed` REPLACE with a suggested replacement unit **when** the proposal exists **then** no reservation, custody or asset-state change exists. **When** approved **then** the unit is reserved in the same transaction. **When** the unit was taken meanwhile **then** `RESERVATION_CONFLICT` and the action stays `proposed`. | SA-024 |
| SAT-028 | integration | **Given** a proposal by user P **when** P calls `action.approve`, under every policy configuration and also as owner **then** `FORBIDDEN` with reason `separation_of_duties`. **When** another authorized user approves **then** it succeeds and records approver and version. **Amended 2026-10-29, Wave 7 (D-1, H-31):** "under every policy configuration and also as owner" holds whenever another active member can approve; then the `FORBIDDEN` carries no `solo_eligible`. The solo-owner exception is SAT-076. | SA-025 |
| SAT-029 | integration | **Given** a proposal **when** a non-proposer rejects it with a decision reason **then** it is `cancelled` with reason `rejected`; the proposer's `action.reject` fails and `action.cancel` works. | SA-026 |
| SAT-030 | integration | **Given** a proposal under v2 **when** the policy becomes v3 (point off) **then** the pending proposal still records v2 and still needs approval; decided actions are unchanged. | SA-027 |
| SAT-031 | integration | **Given** an `assigned` REPLACE **when** the operator amends the replacement model **then** a new revision exists, the action is `blocked(awaiting_approval)`, the approved revision is still the effective terms, and the diff is returned. The amender cannot approve it. | SA-028, SA-025 |
| SAT-032 | integration | **Given** an `executing` action **when** `action.amend` changes terms **then** `INVALID_TRANSITION`. **When** it only removes an unaffected line **then** it succeeds without re-approval. Removing the last line fails. | SA-029 |
| SAT-033 | integration | **Given** a pending amendment **when** it is approved **then** the new revision is the approved terms and the action returns to its previous state. **When** it is rejected **then** the old revision stays and the action returns to its previous state. | SA-030 |
| SAT-034 | integration | **Given** a proposed EXTEND with approval **when** approved and the new dates conflict with the next reservation **then** `RESERVATION_CONFLICT`, action stays `proposed`, no dates changed. **When** no conflict **then** approve and date change commit together and the action is `completed`. | SA-031 |
| SAT-035 | integration | **Given** a deposit adjustment proposal (not an action type) **when** it is evaluated and approved **then** it uses the same evaluator, the same separation-of-duties rule and the same policy-version recording. | SA-032 |
| SAT-036 | integration | **Given** an `approved` COLLECT **when** `action.assign` runs with a warehouse member and a due time **then** it is `assigned`. A `proposed` action cannot be assigned. | SA-033 |
| SAT-037 | integration | **Given** types and roles **when** assigning INSPECT to a warehouse member, DELIVER to a technician, or any action to a removed member **then** `ASSIGNEE_INELIGIBLE`. | SA-034 |
| SAT-038 | unit | **Given** a rental line ending Fri and working hours Mon–Sat 09:00–18:00 with a holiday **when** the default due time is computed **then** it is the line date at 18:00 (or the next working day if a holiday), and a past due time is rejected. | SA-035 |
| SAT-039 | integration | **Given** an `executing` action **when** reassigned **then** state stays, the event names both people, the old assignee stops receiving it at next sync, and their queued commands upload as `FORBIDDEN`. | SA-036 |
| SAT-040 | integration | **Given** an assignee removed from the team while their actions are `assigned` and `executing` **when** lists load **then** both show "Assignee no longer in team", nothing is reassigned automatically, and an operator can reassign both. | SA-037 |
| SAT-041 | unit | **Given** due times around midnight in Asia/Kolkata and a server in UTC **when** groups are computed at 23:50 and 00:10 org time **then** Overdue / Today / Upcoming follow the org date. **When** the org timezone changes **then** labels recompute and stored instants are unchanged. | SA-038 |
| SAT-042 | e2e-mobile | **Given** an offline phone with an `assigned` action **when** the assignee taps Start **then** it shows "Saved on this phone", then "Synced" on reconnect, and the action is `executing` with both device and server time. | SA-039, SA-057 |
| SAT-043 | integration | **Given** an `assigned` action **when** `handover.scanOut` is sent before `action.start` **then** `INVALID_TRANSITION`. After start it is accepted. | SA-040 |
| SAT-044 | integration | **Given** an offline start queued, then the server cancels the action **when** the device reconnects **then** `action.start` is rejected `INVALID_TRANSITION`, the outbox shows it as rejected with the reason, the action remains `cancelled`. A `handover.scanOut` queued behind it creates a custody discrepancy (CMD-022). | SA-041 |
| SAT-045 | integration | **Given** an offline start after a reassign, and another after the asset was retired **when** uploaded **then** `FORBIDDEN` and `ACTION_TARGET_INELIGIBLE` respectively, both visible in the outbox. | SA-041, SA-018 |
| SAT-046 | unit | **Given** `ActionTimeline` rendered for an action **when** its API is inspected **then** it has no input, composer or reply slot; events show actor, org-timezone server time, kind and links. | SA-042 |
| SAT-047 | integration | **Given** a started action **when** the author adds a 500-character note to their start event **then** it saves. A second note on the same event returns `OBSERVATION_EXISTS`; a note on someone else's event returns `FORBIDDEN`; 501 characters or empty returns `VALIDATION_FAILED`; there is no edit or delete route. | SA-043, SA-044 |
| SAT-048 | integration | **Given** a note containing "@priya" and a URL **when** saved **then** the text is stored as plain text, no link or mention is produced, and no outbox notice or notification is created. | SA-043, SA-053 |
| SAT-049 | integration | **Given** evidence in `uploading`, `stored` and `integrity_failed` **when** the detail loads **then** only `stored` counts as proof; the others show their status. | SA-045 |
| SAT-050 | integration | **Given** an asset with an open EXTEND-able line but an inbound COLLECT open **when** suggestions and propose are asked **then** neither offers EXTEND, and a direct propose returns `ACTION_TARGET_INELIGIBLE`. | SA-017, SA-046 |
| SAT-051 | unit | **Given** records in each asset state and rental/line status (table in Appendix E) **when** suggestions are computed **then** each lists exactly the expected types, in overdue-first order, and every suggestion passes the eligibility function and would not hit `DUPLICATE_OPEN_ACTION`. | SA-046 |
| SAT-052 | e2e-mobile | **Given** a signed-in technician with 3 assigned actions (1 overdue, 1 today, 1 next week) and one not theirs **when** the Actions tab opens **then** three rows show in Overdue / Today / Upcoming, there is no create control, and the other action is absent from the device. | SA-047, SA-051 |
| SAT-053 | e2e-web | **Given** 60 actions **when** an operations user filters by type, state, assignee and due, and uses "Awaiting my approval" **then** results match server-side, columns are fixed, and there is no board toggle, custom column or saved view. | SA-048 |
| SAT-054 | integration | **Given** a mix of proposed, requested, overdue, blocked, assignee-gone and rejected-command actions **when** the Home selectors run for owner, operations, warehouse and technician **then** each role gets only its allowed set, and approvers see pending approvals not proposed by themselves. | SA-049, SA-037 |
| SAT-055 | integration | **Given** a technician and a warehouse user **when** each sends propose, approve, reject, assign, cancel, amend, or acts on an action not assigned to them **then** each gets `FORBIDDEN`. Block, start and note on their own action succeed. A user in org B requesting org A's action id gets `404 NOT_FOUND`. | SA-050, SA-051 |
| SAT-056 | integration | **Given** a fault found on an `out` asset (scenario #5) **when** a REPAIR and a REPLACE are proposed **then** the REPLACE needs approval under policy, nothing is reserved until then, the asset state does not change from the proposal, and neither action is completable without its evidence. | SA-024, SA-011 |
| SAT-057 | integration | **Given** a vendor REPAIR where the vendor reports done and the inspection fails (scenario #7) **when** completion is attempted **then** it is rejected, the action stays `executing`, `vendor_reported` and `verification_failed` events exist, and the asset stays unavailable. | SA-012, SA-014 |
| SAT-058 | integration | **Given** a user in org A and another in org B **when** each queries every action table **then** zero rows of the other org appear, even without the `org_id` filter (RLS). A technician's sync stream contains only assigned actions and their linked assets (leak test). | SA-051 |
| SAT-059 | integration | **Given** every auditable event of SA-052 **when** the audit log is read **then** one append-only entry exists per transition, amendment, approval decision and denied attempt. | SA-052 |
| SAT-060 | integration | **Given** a state change **when** the transaction commits **then** one `action.state_changed` outbox record exists, and smart-actions sends no message by itself. | SA-053 |
| SAT-061 | integration | **Given** an operations user without `finance.read` for full ledger **when** a REPAIR with an estimated cost loads **then** the cost field is hidden, not zero; the owner sees it. | SA-054 |
| SAT-062 | e2e-web | **Given** each state and role **when** the detail opens **then** exactly one primary step shows as per the table in §6.2; for the proposer of a `proposed` action it shows `DisabledReason` "Another person must approve". | SA-056 |
| SAT-063 | e2e-mobile | **Given** airplane mode **when** the detail is opened **then** Propose, Approve, Assign, Cancel, Block and Change terms are disabled with `common.offline.needsConnection`, while Start works and shows queued, then synced or rejected. **Amended 2026-12-01, integration:** in v1 Add note is disabled with `common.offline.needsConnection` (SAT-085). | SA-057 |
| SAT-064 | e2e-web | **Given** an owner **when** they cancel or reject **then** `ConfirmDangerous` with the §6.5 text and a reason selection appears before anything is sent. | SA-058 |
| SAT-065 | e2e-web | **Given** an action with an approved revision and a pending amendment **when** S04 opens **then** each changed field shows old and new values with the "Changed" marker as icon and text. | SA-059 |
| SAT-066 | e2e-web | **Given** asset detail and rental detail **when** the propose sheet opens **then** the target is preset, only valid types appear, and the preview reads "Will be created as approved" for a reserved-rental DELIVER and "Needs approval (policy version N)" for a REPLACE. No propose entry exists outside those pages. | SA-060, SA-017 |
| SAT-067 | a11y | **Given** every SA screen **when** axe runs on web, a screen reader runs on mobile, and text is scaled to 200% **then** there are no violations or clipped text; state, overdue and changed markers have icon and text; counter and decision results are announced politely. | SA-042, SA-056, SA-059 |
| SAT-068 | e2e-web | **Given** an owner who proposed a REPLACE that needs approval, in an org where an operations user may also approve **when** the owner opens it **then** Approve and Reject are replaced by `DisabledReason` "You proposed this. Another person must approve." and the server still returns `FORBIDDEN` (no `solo_eligible`) if forced. **Amended 2026-10-29, Wave 7 (D-1, H-31):** **given** a solo owner (no other active member can approve) **when** they open it **then** Approve opens `ConfirmDangerous` with a required reason of 10 to 200 characters and a counter, Reject stays replaced, and after approval the timeline shows "Self-approved (only approver)" with icon and text. | SA-025, SA-056 |
| SAT-069 | integration | **Given** a `requested` EXTEND on 3 lines **when** the operator proposes it with 2 lines and an earlier end date **then** the action is `proposed` with those lines and date as revision 1, the original request stays visible, and adding a fourth line returns `VALIDATION_FAILED`. For a `requested` REPLACE the line set cannot change. Also, an EXTEND on a `partially_returned` rental passes eligibility. | SA-003, SA-017, SA-061 |
| SAT-070 | integration | **Given** a `requested` REPLACE **when** a REPAIR is proposed with its `supersedes_action_id` **then** the REPLACE is `cancelled` with reason `superseded`, links point to the REPAIR, all in one transaction. With an id of another target or a non-`requested` action it returns `ACTION_TARGET_INELIGIBLE` and changes nothing. | SA-062 |
| SAT-071 | integration | **Given** a DELIVER on 3 lines **when** two lines complete handover and acknowledgement **then** it stays `executing`. **When** the third completes (or is released) **then** it is `completed` with `delivered_acknowledged`. | SA-063 |
| SAT-072 | integration | **Given** a vendor REPAIR in `executing` **when** `action.amend` is sent for a higher cost **then** `INVALID_TRANSITION`. **When** the cost is approved through `vendorAssignment.cost.*` by another user **then** it succeeds via the SA-032 function, and the proposer is refused (`FORBIDDEN`). | SA-064, SA-029 |
| SAT-073 | e2e-mobile | **Given** each role on SA-S01 **when** it is shown **then** a full-width Scan button of at least 56dp sits directly above the tab bar, the header Scan control is still present, both open the `ScanSheet` in lookup `single` mode with manual serial entry, the dock works offline and hides while the keyboard is open, no create or free-title control appears, and scanning a known label opens the asset (CAT-028). **Amended 2026-10-30, design:** the list is the "My jobs" section of Today, the Scan button is Today's ink primary, the header has no Scan control on Today, and the group is named Later. | SA-065, SA-047 |
| SAT-074 | a11y | **Given** SA-S01 (as Today's "My jobs") with a screen reader and at 200% text **when** it is walked **then** the dock is reached after the list, labelled "Scan", stays at least 56dp, covers no row, and with the camera denied it is disabled with `shl.scan.denied` as visible text. | SA-065 |
| SAT-075 | visual | **Given** SA-S01 (as Today's "My jobs") at 360dp and 412dp, light and dark, `en-IN` and `ta-IN`, empty and populated **when** snapshots are taken **then** the dock and the tab bar do not overlap or clip and match the baselines. | SA-065 |
| SAT-076 | integration | **Given** an org with one owner and one warehouse user and a REPLACE proposed by the owner that needs approval **when** the owner sends `action.approve` without `soloApproval` **then** `FORBIDDEN` with `separation_of_duties` and `solo_eligible: true`; **with** a 9-character reason **then** `VALIDATION_FAILED`; **with** a valid reason and `confirmed` **then** the action is `approved` and the event carries `self_approved`, the reason and eligible count 1. **Given** a second owner accepts an invite in the same instant **then** exactly one outcome holds (never both). The same holds for an amendment approval (SA-030). (Wave 7; D-1, H-31) | SA-025, SA-030 |
| SAT-077 | e2e-web | **Given** a proposed action by operations and the owner on Home **when** the owner opens the approval row **then** SA-S04 opens as a side sheet over Home, and over the record when opened from it, closing returns to the same position, the proposer sees `DisabledReason` instead of Approve, and `/actions/:actionId/review` opens the same review as a page; exactly one approval event is written (SAT-028). (2026-10-30, design) | SA-066, SA-025 |
| SAT-078 | unit | **Given** the copy lint over every `sa.`, `hom.`, `gp.` and `exn.` string and the rendered web and mobile screens **when** action types are shown **then** they read Delivery, Pickup, Return, Inspection, Repair, Replacement or Extension and no user-facing string contains `DELIVER`, `COLLECT`, `RETURN`, `INSPECT`, `REPAIR`, `REPLACE` or `EXTEND`, while commands, logs and the audit trail keep the codes. (2026-10-30, design) | SA-067 |
| SAT-079 | e2e-web | **Given** actions in several states **when** SA-S05 loads **then** normal states show the `quiet` stamp with icon and text, overdue, blocked and assignee-gone rows carry state colour, quick filters are chips with counts equal to the server result, an active filter shows as a removable chip whose removal restores the rows, and there is no board, saved view or custom column. (2026-10-30, design) | SA-068, SA-048 |
| SAT-080 | e2e-mobile | **Given** each role on a phone **when** the tab bar and Today are shown **then** there is no Actions tab, the assigned list appears as "My jobs" grouped Overdue / Today / Later, it holds only the user's open actions, and no "New" button or free-title entry exists. (2026-10-30, design) | SA-069, SA-047 |
| SAT-081 | integration | **Given** an `assigned` DELIVER, an `executing` COLLECT and an RETURN assigned to someone else **when** the assignee taps Start on Today and Continue on a scan result **then** `action.start` is sent once for the `assigned` action (and none for the `executing` one), the type's step opens, a physical-fact command sent to a not-`executing` action is still refused with `INVALID_TRANSITION` (SAT-043), and SA-S02 opens from "Job details". (2026-10-30, design) | SA-070, SA-040 |
| SAT-082 | e2e-mobile | **Given** an owner and an operations user on a phone with a pending approval by another user and one by themselves **when** they open Today "Needs your approval" **then** SA-S04 opens, Approve works online only ("Needs connection" offline), the own proposal shows `DisabledReason`, a solo owner still gives the reason (SAT-076), and a warehouse user sees no approval section. (2026-10-30, design) | SA-071, SA-025 |
| SAT-083 | e2e-web | **Given** an `executing` DELIVER, COLLECT, RETURN and INSPECT and an operations user who holds each step's permissions **when** "Open step" is chosen on each SA-S02 **then** the DELIVER opens GP-S12 at `/actions/{id}/handover`, the COLLECT and RETURN open GP-S14 at `/actions/{id}/return`, the INSPECT opens GP-S09 at `/assets/{assetId}/inspection`, and the network log shows no command sent by the click. **Given** a technician on the DELIVER **then** no "Open step" is shown. **Given** the same actions on mobile **then** the mobile deep links are unchanged. (amended 2026-12-01, integration) | SA-072 |
| SAT-084 | integration | **Given** an org with one owner and one warehouse user and a REPLACE proposed by the owner that needs approval **when** the pending-approvals selector of SA-049 runs for the owner **then** it returns the REPLACE once with `solo_eligible = true`, and nothing for the warehouse user. **Given** a second active owner **then** the first owner gets no row for their own proposal and the second owner gets it with `solo_eligible = false`. **Given** the row was listed as solo-eligible and a second owner joins before the decision **when** the first owner sends `action.approve` with `soloApproval` **then** `FORBIDDEN` without `solo_eligible` (WSP-055). Org B sees nothing. (amended 2026-12-01, integration) | SA-049, SA-025 |
| SAT-085 | e2e-mobile | **Given** a v1 build, airplane mode and an `executing` COLLECT assigned to the user **when** SA-S02 opens **then** "Add note" is disabled with "Needs connection", no `action.addObservation` is written to `command_queue`, and Start on another `assigned` action still queues; **when** back online **then** a note is saved once on the user's own event. (amended 2026-12-01, integration) | SA-073, SA-057 |

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| SA-OQ-01 | A solo owner cannot approve their own proposals (WSP-024). Should the app warn when an approval point is on but the org has only one eligible approver? | Yes, a warning on the approvals settings screen and in the preview. Do not weaken separation of duties. | Answered 2026-10-29 (Wave 7; D-1, H-31): follow WSP-053..055. A solo owner may approve their own proposal with a mandatory reason, a confirm step and a `self_approved` flag, only while no other active member can approve (SA-025). Separation of duties stays the rule for every other case. The settings line and count of WSP-037 replace the warning. |
| SA-OQ-02 | Should in-house REPAIR also need `verified`? | No: a passing inspection is needed before the asset is available anyway (GP-027). Vendor REPAIR always. | |
| SA-OQ-03 | Does EXTEND have a separate `rental.amendDates.approve` step or is it the effect inside `action.approve`? | Inside `action.approve` (SA-031); one approval, no double step. | Resolved by Wave 5 (#1, #2): EXTEND is system-executed inside `action.approve`, as extensions confirmed (EXN-004, EXN-006). |
| SA-OQ-04 | Should operations be limited by amount (owner-only above a limit)? | No in P0; WSP-023 has only on/off and threshold. | |
| SA-OQ-05 | How long may a DELIVER wait for acknowledgement before staff may close it differently? | No automatic close. Staff blocks with `awaiting_customer`; owner may cancel only with no committed effect. | |
| SA-OQ-06 | Should the retire of an asset with an open action be rejected rather than cancel the action? | Reject while a committed effect exists; otherwise cancel with reason `asset_retired` (SA-018). A new `blocked_reason` is not added. | |
| SA-OQ-07 | Should a failed offline `action.start` itself create a custody discrepancy (CMD-022)? | No. Start records no physical fact. Discrepancies come from the physical commands behind it. | |
| SA-OQ-08 | Do owner and operations get a "whole team" scope on the mobile Actions tab? | No in P0: mobile is "My actions". The team view is on web and on each record. | |
| SA-OQ-09 | Max length of the note | 500 characters | |
| SA-OQ-10 | Should a technician be allowed to propose an INSPECT or REPAIR from a fault they find? | No in P0; they report through the owning flow and operations proposes. | |
| SA-OQ-11 | Interim deviation (S2-T5, 2026-12-18), closed by S2-T8 (2026-12-18): SA-013, SA-020 and SA-063 say the owning feature commands complete an action. Until they existed, slice 2 shipped `action.complete` (online-only) so an action could reach `completed`. | Closed. `handover.acknowledgeOnDevice` and the link `handover.acknowledge` complete a DELIVER (S2-T7, B20), `return.scanIn` completes a COLLECT or RETURN with `returned` when its last line is returned, and `inspection.record` completes an INSPECT with `inspection_passed` or `inspection_failed` (S2-T8, B21), all in the same transaction as their effect. `action.complete` now refuses all four enabled types with `VALIDATION_FAILED` naming the owning command, so it completes nothing. The command and its permission key stay registered until a later cleanup removes them with the registry row; no role gains a right. SA-013's evidence rule is not applied to a return (GP-S14 captures no photos in v1) or an inspection (web photos wait for amendment A3). | Closed (S2-T8); not a change to SA-020 |

### 8.1 Decided defaults 2026-12-18 (wave 2 approval packet)

Added 2026-12-18 from the [wave 2 approval packet](../../plans/2026-12-18-wave-2-approval-packet.md) §2.3. Founder decision 2026-12-18: every proposed default below is accepted (Decided). Decision cells above are unchanged.

| OQ | Proposed default | Reason |
|---|---|---|
| SA-OQ-02 | Decided 2026-12-18 (founder: all defaults accepted): Keep: in-house REPAIR needs no `verified`; vendor REPAIR always does | A passing inspection is already required before the unit is available (GP-027) |
| SA-OQ-04 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no amount limit for operations in v1 | WSP-023 has on/off and one threshold only; more is a policy engine |
| SA-OQ-05 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no automatic close; staff block with `awaiting_customer`; owner cancels only with no committed effect | An auto-close would hide a custody fact and turn due time into an SLA |
| SA-OQ-06 | Decided 2026-12-18 (founder: all defaults accepted): Keep: reject the retire while a committed effect exists; otherwise cancel with `asset_retired` | Never loses a committed custody or money effect |
| SA-OQ-07 | Decided 2026-12-18 (founder: all defaults accepted): Keep: a failed offline `action.start` creates no discrepancy | Start records no physical fact |
| SA-OQ-08 | Decided 2026-12-18 (founder: all defaults accepted): Keep: mobile shows only "My jobs"; the team view is on web | The field app is a job runner (H-33 #7) |
| SA-OQ-09 | Decided 2026-12-18 (founder: all defaults accepted): Keep: 500 characters | The guardrail cap that keeps notes from becoming comments (SA-043) |
| SA-OQ-10 | Decided 2026-12-18 (founder: all defaults accepted): Keep: technicians report through the owning flow; operations proposes | Keeps proposals typed and with the role that owns them |

## 9. Traceability

All 73 requirements (SA-001…073) are proven by at least one test (SAT-001…085); integration 2026-12-01: SA-072 by SAT-083, the amended SA-049 by SAT-084, SA-073 and the amended SA-057 by SAT-063 and SAT-085; design changes 2026-10-30: SA-066 by SAT-077; SA-067 by SAT-078; SA-068 by SAT-079 (and the amended SA-048 by SAT-079); SA-069 by SAT-080; SA-070 by SAT-081; SA-071 by SAT-082; the amended SA-047 and SA-065 by SAT-073, SAT-074, SAT-075 and SAT-080; the amended SA-047 and the new SA-065 are proven by SAT-073, SAT-074 and SAT-075; the Wave 7 amended SA-025 by SAT-028, SAT-068 and SAT-076. Every test proves at least one requirement. Every screen (SA-S01…S09) appears in §6.3 (coverage line), §6.4, §6.6, §6.7 and §6.8. Registry additions are in §5.x; cross-spec asks are in §5.z.

## Appendix A: `action.*` permission defaults

The workspace-and-team Appendix A is the single source (WSP-019). This table is this spec's request to it. Rows marked **existing** match A.4 exactly; rows marked **new** are requested in §5.x. Separation of duties applies to approve and reject (WSP-024).

| Permission | owner | operations | warehouse | technician | Status |
|---|---|---|---|---|---|
| `action.read` | yes | yes | yes | scoped: assigned to them | existing (A.1) |
| `action.propose` | yes | yes | no | no | existing |
| `action.approve` | yes | scoped: approval policy, not proposer, or solo-owner exception (WSP-053; D-1, H-31) | no | no | existing |
| `action.reject` | yes | scoped: approval policy, not proposer | no | no | new |
| `action.assign` | yes | yes | no | no | existing |
| `action.cancel` | yes | yes | no | no | existing |
| `action.start` | yes | yes | scoped: assigned to them | scoped: assigned to them | existing |
| `action.addObservation` | yes | yes | scoped: assigned to them (own event) | scoped: assigned to them (own event) | existing |
| `action.block` | yes | yes | scoped: assigned to them | scoped: assigned to them | new |
| `action.unblock` | yes | yes | scoped: assigned to them | scoped: assigned to them | new |
| `action.amend` | yes | yes | no | no | new |
| `action.complete` | yes | yes | no | no | closed by S2-T8 (SA-OQ-11): refuses every enabled type; the owning commands complete their actions |

"Assigned to them" is evaluated at the time of the recorded event for offline commands; a note stays valid on the author's own event.

## Appendix B: Transition table

States: `requested` · `proposed` · `approved` · `assigned` · `executing` · `verified` · `completed` · `blocked` · `cancelled`. `∅` = no action yet. Every other from/to pair is illegal (`INVALID_TRANSITION`, SA-002). Every row appends one event (SA-005).

| # | From | To | Command | Permission | Guard |
|---|---|---|---|---|---|
| B1 | ∅ | `requested` | Owning command (`issue.report`, `extension.request`, system job) via lifecycle service | link scope or system | Origin `link_request` or `system`; target valid (SA-015); no duplicate (SA-019) |
| B2 | ∅ | `proposed` | `action.propose` | `action.propose` | Eligible (SA-017); no duplicate; approval required (SA-022) |
| B3 | ∅ | `approved` | `action.propose` | `action.propose` | Eligible; approval not required; approver `system` with reason (SA-023) |
| B4 | `requested` | `proposed` | `action.propose` | `action.propose` | Inputs complete; approval required |
| B5 | `requested` | `approved` | `action.propose` | `action.propose` | Inputs complete; approval not required |
| B6 | `proposed` | `approved` | `action.approve` | `action.approve` | Approver ≠ proposer, or the solo-owner exception with `soloApproval` (WSP-053; Wave 7); policy version recorded; allocation succeeds (SA-024, SA-025) |
| B7 | `proposed` | `cancelled` | `action.reject` | `action.reject` | Rejector ≠ proposer; decision reason (SA-026) |
| B8 | `requested`, `proposed`, `approved`, `assigned`, `blocked` | `cancelled` | `action.cancel` | `action.cancel` | Cancel reason code (SA-010) |
| B9 | `executing` | `cancelled` | `action.cancel` | `action.cancel` | Owning spec reports no committed effect (SA-010) |
| B10 | `approved` | `assigned` | `action.assign` | `action.assign` | Assignee eligible; due time valid (SA-033, SA-034). Also runs automatically after B3/B6 when a proposed assignee exists |
| B11 | `assigned`, `blocked`, `executing` | same state | `action.assign` (reassign) | `action.assign` | New assignee eligible; event names both (SA-036) |
| B12 | `approved`, `assigned`, `executing` | `blocked` | `action.block` | `action.block` | Typed reason; stores `resume_state` (SA-008) |
| B13 | `blocked` | `resume_state` | `action.unblock` | `action.unblock` | Reason ≠ `awaiting_approval` (SA-009) |
| B14 | `approved`, `assigned`, `blocked` (not `awaiting_approval`) | `blocked(awaiting_approval)` | `action.amend` | `action.amend` | Re-evaluation requires approval (SA-028, SA-029) |
| B15 | `approved`, `assigned`, `blocked` (not `awaiting_approval`) | same state | `action.amend` | `action.amend` | Re-evaluation does not require approval; revision auto-approved |
| B16 | `blocked(awaiting_approval)` | `resume_state` | `action.approve` / `action.reject` | `action.approve` / `action.reject` | Decider ≠ amender, except a solo owner's `action.approve` with `soloApproval` (WSP-053; Wave 7) (SA-030) |
| B17 | `executing` | `executing` | `action.amend` | `action.amend` | Only removes lines with no committed effect; ≥ 1 line remains (SA-029) |
| B18 | `assigned` | `executing` | `action.start` | `action.start` | Caller is the assignee, or owner or operations; target still eligible (SA-039, SA-041) |
| B19 | `executing` | `verified` | Verification command of the owning spec | Owner spec's permission | Internal authorized user; evidence `stored` (SA-012) |
| B20 | `executing` | `completed` | Completion command of the owning spec | Owner spec's permission | Type does not require `verified`; `outcome_code` and evidence (SA-011, SA-013) |
| B21 | `verified` | `completed` | Completion command of the owning spec | Owner spec's permission | `outcome_code`; evidence (SA-013) |
| B22 | `proposed` | `completed` (via `approved`, two events) | `action.approve` | `action.approve` + `rental.amendDates.approve` | EXTEND only; effect and approval commit together (SA-031) |
| B23 | `approved` | `completed` (via `approved`, two events) | `action.propose` | `action.propose` | EXTEND auto-approved; effect commits with creation (SA-031) |
| B24 | any open state | `cancelled` | System via lifecycle service | system | Reason `rental_cancelled`, `asset_retired` or `asset_lost`; no committed effect (SA-018) |

Terminal: `completed`, `cancelled`. No transition leaves them (SA-004). There is no `verified → executing`, no `completed → *`, and no `blocked → cancelled` by any command except B8.

## Appendix C: Per-type definitions

**Amendment under SA-013 (2026-12-18, S2-T8 review, GP-OQ-32):** the "Evidence required to complete" cells of COLLECT, RETURN and INSPECT below are not enforced in v1. `return.scanIn` and `inspection.record` complete their action with no stored evidence, because GP-S14 captures no photos in v1 and the web inspection photos wait for amendment A3. SA-013 still holds for DELIVER and for any type whose owner command captures evidence. Open until the founder rules (GP-OQ-32).

Smart-actions owns the lifecycle. The business effect is owned by the spec named in the last column.

| Type | Required links | Typed inputs | Eligible when (SA-017) | Approval point / auto-approval | Assignee roles | Completion: command → `outcome_code` | `verified`? | Evidence required to complete | Effect owner |
|---|---|---|---|---|---|---|---|---|---|
| `DELIVER` | `rental_id`; ≥1 line with status `reserved`; assets = the reserved units | Lines; optional assignee, due | Rental `reserved` or `active`; line `reserved`; asset not `retired`/`lost`; no open DELIVER on the line | No approval point. Auto-approved `reserved_rental` (GP-009) | owner, operations, warehouse | Last line's handover completes (per-line `handover.complete`, acknowledgement GP-016; SA-063) → `delivered_acknowledged` | No | Handover checklist evidence `stored` (GP-013, EVD-016); acknowledgement record | rental-golden-path |
| `COLLECT` | `rental_id`; ≥1 line with status `out` | Lines; optional assignee, due | Rental `active` or `partially_returned`; line `out`; no open COLLECT or RETURN on the line | No approval point. Auto-approved `active_rental` (GP-021) | owner, operations, warehouse | `return.scanIn` for all lines → `returned` | No | Return evidence and accessory record (GP-022, GP-023) | rental-golden-path |
| `RETURN` | `rental_id`; ≥1 line with status `out` | Lines; optional assignee, due | Same as COLLECT | No approval point. Auto-approved `active_rental` (GP-021) | owner, operations, warehouse | `return.scanIn` for all lines → `returned` | No | Same as COLLECT | rental-golden-path |
| `INSPECT` | `asset_id`; optional `rental_line_id` | Reason code (`post_return`, `post_repair`, `fault_check`, `periodic`) | Asset state `inspection`, `repair` or `available`; not `out`, `retired`, `lost`; no open INSPECT on the asset | No approval point. Auto-approved `no_approval_point` | owner, operations, technician | `inspection.record` → `inspection_passed` or `inspection_failed` | No | Checklist, condition grade and evidence refs (GP-026) | rental-golden-path |
| `REPAIR` | `asset_id`; optional `rental_id` | Route (`in_house`, `vendor`); fault reason code; optional estimated cost; vendor (vendor route) | Asset state `out`, `inspection`, `repair` or `available`; not `retired`/`lost`; no open REPAIR on the asset. **Start** also needs the asset not `out` | No approval point at propose; auto-approved `no_approval_point`. A vendor cost above estimate is approved through `vendorAssignment.cost.*` under the "vendor cost over estimate" point (SA-064) | owner, operations, technician | In-house: `repair.recordResult` → `repaired` or `not_repairable`. Vendor: `repair.verify` then `repair.recordResult` | **Always for vendor route.** In-house: no (SA-OQ-02) | Repair evidence (`repair`); for vendor route also `vendor_pickup` and `vendor_completion`, plus a passing inspection after receipt | service-and-replacement; vendors for vendor execution |
| `REPLACE` | `rental_id`; one `out` line; faulty `asset_id` | Reason code (`fault`, `damage`, `customer_request`); suggested replacement unit (a suggestion only) | Rental `active` or `partially_returned`; line `out`; no open REPLACE on the line | Approval point **replacement** (WSP-023). Auto-approved `point_off` or `below_threshold` only if the org turned it off | owner, operations, warehouse | `replacement.complete` once the replacement is acknowledged → `replacement_delivered` | No | Replacement handover evidence and acknowledgement. Collection of the faulty unit is a separate COLLECT | service-and-replacement |
| `EXTEND` | `rental_id`; ≥1 `out` line | New end date (a contractual calendar date); line set | Rental `active` or `partially_returned`; line `out`; no open EXTEND on the line; no open COLLECT or RETURN on the line | Approval point **extension** (WSP-023). Auto-approved `point_off`. Conflict check always runs (RESERVATION_CONFLICT) | none: system-executed in the approval transaction (SA-031) | Date change → `dates_extended` | No | The approval record and date change event (no physical proof) | extensions |

Common rules:
- A type input never carries free text. `reason code` values live in the owning spec and are registered in `_vocabulary.md` (§5.z).
- Money fields (estimated cost, price impact) are paise and follow SA-054.
- "Eligible when" is evaluated on propose, on `action.start` and in the type picker, with one function.

## Appendix D: Conflict groups

At most one **open** action (state not `completed`/`cancelled`) per group per key (SA-019). Enforced by partial unique indexes.

| Group | Types | Key | Note |
|---|---|---|---|
| `outbound` | DELIVER | rental line | One delivery per line at a time |
| `inbound` | COLLECT, RETURN | rental line | A line cannot be collected twice or both ways |
| `fix` | REPAIR | asset | |
| `swap` | REPLACE | rental line | |
| `check` | INSPECT | asset | |
| `term` | EXTEND | rental line | |

Cross-group rules (not duplicates, but eligibility): EXTEND is not offered while an `inbound` action is open on the line. DELIVER and COLLECT cannot coexist on one line because their eligible line statuses differ.

## Appendix E: Suggested next actions

Computed from the records in the local replica. Only rows that pass SA-017 and SA-019 appear (SA-046). Order: overdue first, then the order below.

| Record state | Suggested types (max 3 shown) | Reason shown |
|---|---|---|
| Rental `reserved`, lines `reserved`, no open DELIVER | DELIVER | `sa.suggest.reason.deliverReserved` |
| Rental `active` / `partially_returned`, line `out`, end date passed, no open inbound | COLLECT (then RETURN), EXTEND, REPLACE | `sa.suggest.reason.collectDue` |
| Rental `active`, line `out`, not due | COLLECT, EXTEND, REPLACE | none (neutral) |
| Rental `completed`, `cancelled`, `draft` | none | `sa.suggest.none` on a completed rental only |
| Asset `inspection`, no open INSPECT | INSPECT | `sa.suggest.reason.inspectQuarantine` |
| Asset `inspection` or `repair`, last inspection failed, no open REPAIR | REPAIR | `sa.suggest.reason.repairFailed` |
| Asset `out`, no open REPAIR | REPAIR (fault found), REPLACE (on the rental) | none |
| Asset `available`, `repair` | INSPECT (periodic), REPAIR if in `repair` | none |
| Asset `retired`, `lost` | none | none |

Existing open actions of a conflicting type are shown in the "Open actions" list instead (`sa.suggest.existing`).
