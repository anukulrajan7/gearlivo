# Policies, action templates and custom roles — outline spec

- **Kind:** Outline
- **Status:** Outline
- **Date:** 2026-10-29
- **Research:** [notes](../../research/policies-templates-and-custom-roles.md)
- **PRD IDs owned:** ACT-08 (P1), ACT-09 (P1), ACT-10 (P2), CFG-02 (P1), per [COVERAGE.md](../COVERAGE.md)
- **Reserved prefix:** `PTR-` (requirements, when promoted) · key rules `PTR-K`
- **Non-overlap verdict:** **RESHAPE** (CLEAR after the reshape, per the research note). No generic SLA engine, no escalation trees, no workflow builder. Policies are per-type due offsets and overdue surfacing, simulated before activation. Custom roles are composed from existing permissions only. ACT-10 (P2) is reshaped to "follow-on proposals" and is **PARKED** until evidence exists (see §5).

An outline records intent, rules and risks so nothing is forgotten. It is **not** buildable: promote it to a full spec ([_template.md](../_template.md)) first.

## 1. Job to be done

The owner of a 200-unit rental business wants the shop to behave the same way every week without being there:

- every returned laptop gets an INSPECT within a set time;
- every DELIVER of a laptop follows the same checklist;
- a senior warehouse person can print labels and mark a unit lost, but cannot see money.

**Evidence that would show the need:**
- owners at P0 pilots hand-edit due times on the same action type week after week (due-time edit rate per action type);
- operators ask support for "a role between warehouse and operations";
- the same accessory is missed on one equipment category (a repeat `accessory_missing` discrepancy by category);
- owners ask "what would this rule have done last month?" before they trust any rule.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| **Policies (ACT-08):** per-`action.type` rules of the form "create or propose a typed action N working days after an anchor date", and "show as overdue after N working days". Owner-only. Versioned. **Simulated** on past data before activation | A generic SLA engine, escalation levels or ladders, "if X then Y" builders, workflow builder, custom triggers → **banned** ([guardrails §2.1](../../product/scope-and-guardrails.md#21-banned-never-build-even-small)) |
| **Action templates (ACT-09):** per equipment category (AST-01), a prefilled checklist, required evidence steps and default due offset for a Smart Action type | Free-form checklist or project builders not tied to a device → banned. Changing the action state machine → [smart-actions](../smart-actions/spec.md) |
| **Custom roles (CFG-02):** a named role built from existing permission keys, plus per-role visibility (read scope, money visibility) that the default matrix already supports | New permission keys invented in the UI; per-branch permissions → [branches-and-stock-locations](../branches-and-stock-locations/spec.md) (FND-08) |
| **Custom checklists (CFG-02):** these are the same thing as action templates and accessory lists per category, and nothing else | Standalone checklists, recurring checklists, anything not attached to an asset or an action → banned |
| **Follow-on proposals (ACT-10, P2, parked):** a completed action may propose the next typed action | Chains that execute by themselves, rollback engines → not built. Money and custody are corrected only by new events or reversals |
| Policy and template version history, audit | Notifying people about overdue items → [reminders-and-channels](../reminders-and-channels/spec.md) (fixed types only) |

## 3. Key rules and invariants

| ID | Rule |
|---|---|
| PTR-K01 | A policy only ever **creates a proposal** (`action.origin = system`, state `proposed`) or **marks an item overdue**. It never approves, assigns, executes or completes anything. Approval and execution stay separate (PRD §5.1 #5). |
| PTR-K02 | A policy rule is a fixed shape: `action.type` + anchor date (rental end date, action created, inspection started) + offset in working days (org calendar, CFG-01) + optional equipment category. There is no free expression language. |
| PTR-K03 | **Simulate before activate.** Activation is blocked until the owner has run a simulation on a past window (default last 30 days). The simulation is read-only and shows how many proposals would have been created and how many would be overdue now. |
| PTR-K04 | Policies are **versioned and immutable once active**. A change creates a new version that applies **forward only**. It never rewrites due times on existing actions. Each created proposal stores the policy version that made it. |
| PTR-K05 | A policy cannot create duplicate proposals. One proposal per (policy, anchor record). A retry or a re-run is idempotent (PRD §5.1 #7). |
| PTR-K06 | Overdue surfacing means a flag on the action, a line in the Home exceptions list and an existing fixed notice to the owner. There are **no levels, no chains of owners and no auto-reassign**. |
| PTR-K07 | A template may **add** checklist items and **reorder** them. It cannot remove or weaken what a P0 spec requires (for example the serial-label photo at dispatch, the signature or typed name, accessory reconciliation). Required evidence is the union of the system minimum and the template. |
| PTR-K08 | A template is attached to one equipment category and one `action.type`. The action stores a **snapshot** of the template version at creation, so later edits never change an action in progress. |
| PTR-K09 | A custom role contains **only permission keys that exist in the default matrix** (WSP Appendix A). The editor offers a list, not free text. The role cannot hold `role.manage`, ownership transfer or workspace export unless it is `owner`. A permission key added after a custom role was saved is **off** for that role until the owner turns it on, so a release never silently widens a role. The editor marks keys that are "new since you last saved". |
| PTR-K10 | A custom role cannot grant more than its creator holds, and only the `owner` role can create or edit roles. At least one `owner` must always exist (WSP last-owner rule). The first rule is a forward guard: while only `owner` edits roles and holds every key, it is always satisfied. |
| PTR-K11 | Every command is still checked on the server with `can()` (CMD-008). Hiding a button is not a permission. A role change reaches sync scope within the sync-token lifetime (CMD-028). |
| PTR-K12 | Per-role visibility is limited to the existing switches: read scope per resource, and money visibility (owner-only amounts stay owner-only unless the matrix already lets another role see them). A role that hides money also hides it in exports. |
| PTR-K13 | Policies and roles are changes to records and are audited with old value, new value, actor and reason (PRD §5.1 #9). Deleting is "retire", never remove. |

## 4. Dependencies

- **Specs (P0 prerequisites):** [smart-actions](../smart-actions/spec.md) (types, states, proposals, due time ACT-03), [workspace-and-team](../workspace-and-team/spec.md) (role × permission matrix, CFG-01 calendar), [rental-golden-path](../rental-golden-path/spec.md) (required handover evidence, accessory checklist), [asset-catalog](../asset-catalog/spec.md) (categories), [commands-and-sync](../commands-and-sync/spec.md) (permission checks, scope changes), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md). Home exceptions come from `home-and-reports` (planned).
- **ADRs:** [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md), [0010 jobs, outbox](../../architecture/adr/0010-jobs-outbox-email.md) (scheduled policy evaluation), [0016 i18n](../../architecture/adr/0016-i18n-and-content.md).
- **External:** none. No provider, registration or legal review.

## 5. Non-overlap

This is the most important section of this outline. Every row below is a place where a "small configuration feature" grows into a banned one.

| Drift risk | Reshape, or why it's parked |
|---|---|
| "Policy" becomes a **generic SLA engine** (response and resolution timers on anything) | Policy rules exist for the seven `action.type` values only, with an offset from a date the system already holds. No timers on free-form objects, no pause/resume clocks, no business-hour calendars beyond the org calendar. |
| "Escalation" becomes **escalation trees** (L1, L2, L3, notify manager then director) | One overdue flag and one fixed notice to the owner. No levels, no routing by team, no on-call. A second step is a promotion trigger, not a setting. |
| Policies grow an **if-this-then-that workflow builder** | Rule shape is fixed (PTR-K02). The only output is a proposal or an overdue flag. No branching, no conditions on arbitrary fields, no actions other than "propose". |
| Templates become a **checklist builder** for anything | A template exists only for one category and one action type, and is applied only when that action starts. No standalone checklists, no recurring checklists. |
| Templates **weaken evidence** to speed up handovers | The system minimum always applies (PTR-K07). The owner can add, not subtract. |
| Custom roles let the owner **invent powers** | Permissions come from the default matrix only (PTR-K09). New permissions arrive with the feature spec that owns them. |
| Custom roles become **free "assign anything to anyone"** | Roles control what a person may do. They never create assignments. Assignment stays inside a typed Smart Action (ACT-03). |
| ACT-10 **automation chains** become a no-code automation product | **PARKED.** If promoted, only "follow-on proposals": when an action completes, propose the next typed action (for example COLLECT completed → propose INSPECT). Never auto-approve, never auto-execute. "Rollback" is not an engine: a failed or wrong outcome is fixed by a new action or a reversal event, and the failure stays visible (PRD ACT-10 acceptance). |
| Simulation becomes **what-if analytics** | Simulation only replays one policy over a past window and prints counts and a list. It does not forecast. Reporting stays in [insights-and-analytics](../insights-and-analytics/spec.md). |

## 6. UI sketch

Prototype: `policies` (Roles, templates and policies). Web admin only, owner only. Mobile shows no settings.

| Screen (proposed ID) | Place in the [app shell](../app-shell/spec.md) | Composites reused |
|---|---|---|
| PTR-S01 Roles, templates and policies (tabbed page) | Settings → `/settings/policies` (web, owner) | `RecordHeader`, `DetailLayout`, `DataTable`, `EmptyState`, `DisabledReason` |
| PTR-S02 Custom role editor | Settings → Roles → role | `DetailLayout`, `ConfirmDangerous` (save a role that reduces access for current members) |
| PTR-S03 Action template editor | Settings → Templates → category and type | `AccessoryChecklist` (edit mode), `DetailLayout`, `ConfirmDangerous` |
| PTR-S04 Policy editor with simulation | Settings → Policies → rule | `DetailLayout`, `DataTable` (simulated list), `CountTile`, `ApprovalBanner` (activation), `ConfirmDangerous` |

The applied-by-policy origin shows on an action as a `StatusChip` "Created by policy v3", and as a line in `ActionTimeline`. Non-owners see `DisabledReason`, not a hidden page, where an option is on but not theirs. Needs from the design system, to raise in §5.y when promoted: a permission-picker list (grouped checklist) and a version-diff view.

### 6.1 Languages (H-24)

- **UI** of the settings pages is localised in all 7 locales ([guardrails §5](../../product/scope-and-guardrails.md#5-languages-h-24-people-use-gearlivo-in-their-own-language)).
- **Template item labels** are free text written by the owner in one language. Each item has a `default` label and optional per-locale labels. Missing locales fall back to the default and show a "not translated" `StatusChip` to the owner. No machine translation is applied to checklist labels shown to recipients or vendors. Staff on mobile see items in their own language when a label exists.
- **Role and permission names** are code-defined and translated in the catalog. A custom role's own name is the owner's text, shown as written.
- **Policy sentences** ("Create COLLECT 2 working days after end date") are built from ICU messages, so numbers and dates follow the viewer's locale while codes (`COLLECT`) and digits stay in Latin script.
- **Simulation output** is language-neutral data, displayed through locale formatting.

## 7. Open questions

| ID | Question | Proposed default |
|---|---|---|
| PTR-OQ-01 | Should a policy be able to create an action at `proposed`, or also pre-assign it to a role? | Proposed only, no pre-assign. Assignment happens when someone approves. |
| PTR-OQ-02 | How many custom roles per org? | 10. Beyond that, the owner is probably modelling people, not roles. |
| PTR-OQ-03 | Can a template require evidence **stricter** than the system minimum for a high-value category (for example video on handover)? | Yes. Stricter only (PTR-K07). Video follows the rules in [evidence-video-ai](../evidence-video-ai/spec.md). |
| PTR-OQ-04 | Should a policy support a "per customer" override? | No in P1. Per-customer rules become a drift risk. Revisit with evidence. |
| PTR-OQ-05 | Does overdue surfacing need an owner notice at all, or is Home enough? | Home plus one fixed owner notice (`return_overdue`-style), off by default for policy flags. Decided in [reminders-and-channels](../reminders-and-channels/spec.md). |
| PTR-OQ-06 | Should ACT-10 be dropped from the PRD instead of parked? | Park it. Revisit only if follow-on proposals show up as a repeated manual step in the first 6 months of P1. |
| PTR-OQ-07 | Is a per-role visibility change retroactive for synced devices? | Yes, within the sync-token lifetime (CMD-028). Data already on a device is wiped by the normal scope change. Each custom-role change needs a test that a revoked permission is rejected by the server on the next command and that synced data leaves scope within the token lifetime. |

## 8. Promotion criteria

Promote to a full spec when **all** hold:
- P0 is live with at least 5 paying orgs, and the Smart Actions state machine has not changed for one release;
- at least 3 orgs ask for roles beyond the four defaults, **or** at least 3 orgs edit due times by hand for the same action type more than weekly;
- the role × permission matrix is stable enough that a picker will not churn;
- the non-overlap check in §5 is re-run and the founder confirms RESHAPE still holds.

ACT-10 stays parked until follow-on proposals are asked for by at least 3 orgs.

Policy simulation (PTR-K03) and forward-only policy versions (PTR-K04) are our own design, not found in any competitor. Judge them by owner use in pilots; do not assume they are wanted.
