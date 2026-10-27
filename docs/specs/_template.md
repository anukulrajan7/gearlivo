# <Feature name> — spec

- **Kind:** Full
- **Status:** Planned | Draft | Reviewed | Approved | Superseded
- **Date:**
- **PRD IDs owned:** <exactly the IDs [COVERAGE.md](COVERAGE.md) assigns to this spec>
- **PRD IDs contributed:** <IDs owned elsewhere that this spec adds behaviour to>
- **§5.2 scenarios tested:** <#n per COVERAGE.md §2, or "none">
- **Research:** `docs/research/<spec>.md`, non-overlap verdict CLEAR / RESHAPE (required before Approved)
- **ADRs:** <links, or "no architecture impact">
- **Depends on specs:** <links>
- **Platforms:** Mobile (RN CLI) / Web admin / External link page
- **Prefixes:** requirements `<PFX>-` · tests `<TPFX>-` · screens `<PFX>-S` · open questions `<PFX>-OQ-` · copy namespace `<pfx>.`
- **Design system version:** <design-system spec version used>

Vocabulary (states, roles, composites, command names): [_vocabulary.md](_vocabulary.md). Do not invent new enum values; propose them in §5.z.

## 1. Job to be done

Who does this, when, what they use today, and what "done" looks like for them. 3–5 lines, in the words a rental operator would use.

## 2. Scope

| In | Out (and where it goes) |
|---|---|

### 2.1 Non-overlap check

Answer the three questions from [scope-and-guardrails §2.3](../product/scope-and-guardrails.md#23-how-to-check-a-new-idea) for this feature:

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | |
| Can people send free-form messages to each other here? | |
| Would this look at home in a generic project or helpdesk tool? | |

| Drift risk | Reshape that keeps it safe |
|---|---|

## 3. Roles and permissions

| Role | Permissions (`can()` keys) | Cannot |
|---|---|---|

Server-side checks are listed in §4. A hidden button is not a permission check.

## 4. Requirements (EARS)

| ID | Requirement | Type | PRD |
|---|---|---|---|
| XXX-001 | The system shall <response>. | ubiquitous | |
| XXX-002 | When <trigger>, the system shall <response>. | event | |
| XXX-003 | While <state>, the system shall <response>. | state | |
| XXX-004 | If <failure>, then the system shall <response>. | unwanted | |
| XXX-005 | Where <feature is enabled>, the system shall <response>. | optional | |

UI/UX requirements live here too, with the same ID prefix. A UI requirement may be proven by a test or marked *verified by design review* with the checklist named.

## 5. Commands

| Command | Path (online-only / offline-capable / link-api) | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|

All commands follow the [Commands & sync spec](commands-and-sync/spec.md) (`CMD-`). Cite it; don't restate it.

### 5.x Registry additions (for the integrator)

New command types (with path), error codes (with HTTP status and copy key) and permission keys this spec needs added to the CMD registries and the workspace-and-team role matrix.

### 5.y Design-system requests

New composites or variants this spec needs. Use existing composites first.

### 5.z Cross-spec asks

Changes this spec needs in other specs or in `_vocabulary.md`.

## 6. UI/UX

Uses [design-system](design-system/spec.md) tokens and composites, and the [app-shell](app-shell/spec.md) navigation. **No unmapped custom UI.**

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|

### 6.2 Per-screen spec

For each screen:
- **Purpose:** which of the five operator questions it answers (what we own / who has it / what's next / what changed / what to collect).
- **Content priority:** 1…n, most important first.
- **Layout:** per platform. An ASCII wireframe is optional.
- **Actions:** one primary action; secondary actions; dangerous actions use `ConfirmDangerous`.
- **Data:** SDK query and selector names; commands invoked.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|

### 6.4 States matrix

One row per screen. Each cell gives the copy key or the behaviour; `n/a` where not applicable.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|

### 6.5 Copy

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|

Rules: sentence case; state only verified facts; AI wording is "Possible …, needs your review"; no string concatenation; plan for 40% text expansion (Hindi). Error copy reuses the CMD error-code copy keys.

### 6.6 Accessibility checklist

For each screen:
- [ ] Focus order is defined.
- [ ] Every action is reachable by keyboard (web).
- [ ] Accessible names: `aria-*` (web) / `accessibilityLabel` (mobile).
- [ ] Status changes are announced in a polite live region.
- [ ] Touch targets ≥ 48dp (mobile); ≥ 24px on web, 44px for primary actions.
- [ ] Colours come from tokens only; contrast passes.
- [ ] State is never shown by colour alone (icon + text).
- [ ] Reduced motion is respected.
- [ ] Text scales to 200% without clipping.
- [ ] Errors are associated with their fields.
- [ ] Scanning has a manual alternative.
- [ ] A signature has a typed-name alternative.

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|

### 6.8 Offline and permission variants

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|

For each role cell, use one of: `full` · `read-only` · `disabled (reason)` · `hidden`.

### 6.9 Instrumentation (optional)

Funnel events for activation and the north-star metric (PRD §8.1). No personal data.

## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| XXT-001 | unit / integration / e2e-web / e2e-mobile / a11y / visual | **Given** … **when** … **then** … | XXX-001 |

Tests must cover:
- the happy path and every failure path
- offline behaviour
- a revoked permission
- tenant isolation
- this spec's §5.2 scenarios
- the UI states from §6.4

Tools: Vitest, Testcontainers, Playwright (web), Maestro (mobile), axe (a11y).

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| XXX-OQ-01 | | | |

## 9. Traceability

Every requirement has a test, or is marked *verified by review* / *verified by design review*. Every test proves at least one requirement. Every screen ID appears in §6.3, §6.4, §6.6, §6.7 and §6.8.
