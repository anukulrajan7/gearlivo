# Research: smart actions

- **Spec:** [smart-actions](../specs/smart-actions/spec.md)
- **Date:** 2026-10-27
- **Non-overlap verdict:** **RESHAPE → CLEAR.** A work item with an assignee, a due date, statuses and a timeline is the core of task and ticket software, so the first shape of this feature overlapped. After the reshapes below, every action is a typed rental operation tied to an asset or rental, with a fixed state machine and no free-form work item. No employer material was read or used.

## Job to be done

A small rental operator needs to know who is delivering, collecting, inspecting or repairing which device, who agreed to a swap, and whether a repair was really checked before the laptop goes out again (PRD §3.3, §5.1 #4, #5).

## Public sources consulted

| Source | Used for |
|---|---|
| Harel, "Statecharts: a visual formalism for complex systems" (1987) and the statecharts.dev site | Explicit states, guarded transitions, hierarchical "blocked with a resume state". We keep one flat machine plus a remembered `resume_state` instead of nested states. |
| XState documentation (stately.ai): finite state machines, guards, context, event-driven transitions | Modelling the transition table as data (from, event, guard, to); illegal events are no-ops that we turn into `INVALID_TRANSITION`. Guards for separation of duties and eligibility map to guard functions. |
| PostgreSQL docs: `CHECK` constraints, partial unique indexes, constraint triggers, row-level security | Enforcing "no blank action", "no duplicate open action" and the transition table in the database, not only in code. |
| PRD §2.4 competitor table (Kivotex, Booqable, EZRentOut, Rentman, SPURGE), official public positioning | Contrast only. EZRentOut lists work orders, service workshops and maintenance; Rentman lists repairs and inspections. They are record types inside a rental ERP. We took the lesson that repairs and inspections belong in the rental flow, not the pattern of a configurable work-order queue. |
| PRD §3.3, §3.4, §4.5, §4.13, §5.1, §5.2; scope-and-guardrails §2 | Owned IDs, invariants, banned list and exact allowed limits for Smart Actions |
| WAI-ARIA Authoring Practices (dialog, list, live regions) and WCAG 2.1 SC 1.4.1 | Icon plus text for every state and changed marker; polite announcements for decisions |

## Findings that shaped the spec

1. **A fixed machine beats a configurable one.** Generic work-order tools let admins define statuses and fields. Ours is code: nine states, one transition table (Appendix B), so "illegal skips are rejected" is testable and cannot be configured away (SA-001, SA-002).
2. **Approval and execution are separate steps.** Nothing is reserved or sent until approval; allocation happens inside the approval transaction (SA-024). Separation of duties is a guard that no setting removes (SA-025).
3. **`verified` exists because vendors self-report.** A vendor saying "done" is only an event; an internal user must verify with stored evidence (SA-012, SA-014). This is scenario #7.
4. **Concurrency by version, not last-writer-wins.** Approve vs cancel races resolve by `expected_version`; the loser sees the current state (SA-006), consistent with ADR-0004.
5. **Duplicates are a database concern.** A partial unique index per conflict group prevents two open COLLECTs even under concurrent requests (SA-019).
6. **Suggestions must reuse eligibility.** One pure function feeds propose, the picker and suggestions, so the UI cannot offer what the server rejects (SA-017, SA-046).

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| "My actions" as a task list with a New button and a title | List of typed operations assigned to you, grouped by due; no create control, no title field | SA-016, SA-047 |
| Comments or replies on an action | Event-only timeline; one note of at most 500 characters on your own event; no replies, mentions, reactions or notifications | SA-042, SA-043, SA-044 |
| Board view of actions by status | `DataTable` with fixed columns and filters; no board, no custom statuses, no saved views | SA-048, SA-055 |
| Priority field, custom categories, custom fields | None. Seven types in code. Due time is the only scheduling field | SA-016, SA-055 |
| SLA timers and escalation trees (ACT-08) | Not built. Overdue is a computed label. ACT-08 stays a P1 outline, reshaped to typed rental rules | SA-038, SA-055 |
| Assign anything to anyone | Assignee must be an active member whose role can execute that type | SA-034 |
| Workflow builder for approvals | Fixed points from the approval policy, one decision, separation of duties always on | SA-022, SA-025 |
| Templates that change the state model (ACT-09) | Templates may only prefill typed inputs; the state model never changes | §2.1 |

## Open points carried into the spec

See SA-OQ-01…10, especially the solo-owner approval case, in-house REPAIR verification, and how EXTEND maps onto the extensions spec.
