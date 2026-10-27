# <Feature name> — spec

- **Status:** Draft | Reviewed | Approved | Superseded
- **Date:**
- **PRD drivers:** <RNT-02, HND-01, §5.2 …>
- **Research:** `docs/research/<feature>.md`, non-overlap verdict: CLEAR / RESHAPE
- **ADRs:** <links, or "no architecture impact">
- **Depends on specs:** <e.g. [Commands & sync](commands-and-sync/spec.md)>
- **Platforms:** Mobile (RN) / Web admin / External link page

## 1. Job to be done

Who does this, when, what they use today, and what "done" looks like for them. 3–5 lines, in the words a rental operator would use.

## 2. Scope

| In | Out (and where it goes) |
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

## 5. Commands

| Command | Path (online RPC / offline queue) | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|

All commands follow the [Commands & sync spec](commands-and-sync/spec.md) (`CMD-`). Cite it; don't restate it.

## 6. Screens and states

For each platform, describe:
- the primary action
- the empty, loading and error states
- the stale-data label
- the command status, per the status contract: `Reserving…` (online wait), `Queued`, `Synced`, `Rejected: <reason>`

Disabled actions show the reason (PRD §3.4).

## 7. Acceptance tests

| ID | Given / When / Then | Proves |
|---|---|---|
| XXT-001 | **Given** … **when** … **then** … | XXX-001 |

Must cover the happy path, every failure path, offline behaviour, a revoked permission, tenant isolation, and the related PRD §5.2 scenarios.

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|

## 9. Traceability

Every requirement has a test, or is marked *verified by review*. Every test proves at least one requirement.
