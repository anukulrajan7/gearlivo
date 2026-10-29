# Research: policies, action templates and custom roles

- **Spec:** [policies-templates-and-custom-roles](../specs/policies-templates-and-custom-roles/spec.md) (outline)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **RESHAPE → CLEAR.** "Policies" and "custom checklists" are the two places where a rental tool grows into SLA engines, escalation trees and checklist builders, which is ticket and task software. The outline already reshapes them: policies are a fixed rule shape that can only propose a typed action or mark it overdue, templates attach to one category and one action type, and custom roles are bundles of existing permission keys. Research agrees with that shape and adds three tightenings (see the last section). No employer material was read or used.

## Job to be done

An owner of a 200-unit rental business wants the shop to run the same way every week without being there: every returned laptop gets an INSPECT in time, every DELIVER follows the same checklist, and a senior warehouse person can print labels and mark a unit lost but cannot see money (PRD ACT-08, ACT-09, CFG-02).

## Public sources consulted

| Source | Used for |
|---|---|
| NIST Role Based Access Control project page (csrc.nist.gov), and the ANSI/INCITS 359 standard it describes | The standard model: users get roles, roles get permissions, and the model is built from users, roles, permissions, operations and objects. A custom role as a named set of permissions is the textbook shape. The page did not describe separation-of-duty features, so we do not cite NIST for them |
| OWASP Authorization Cheat Sheet | Least privilege, deny by default, check every request, server-side only, test authorization logic, log access control events. It says ABAC and ReBAC "should typically be preferred" over RBAC and warns that chained role checks are easy to get wrong |
| Booqable help center, "Team accounts" | A direct competitor's public model: per-action tick-boxes chosen when inviting a team member (products and stock, settings, reports and exports, order status changes, invoice deletion), a seat limit by plan, and only the owner can transfer ownership. No role-builder article was found |
| PRD §2.4 competitor table (Kivotex, Booqable, EZRentOut, Rentman, SPURGE), public positioning only | Contrast. EZRentOut and Rentman list inspections and maintenance as record types. We did not open their policy or scheduling pages, so no claim is made about them |
| Smart-actions research note (statecharts, XState) | The state machine that policies must not change |
| PRD §4.13, §5.1 #5, #9; scope-and-guardrails §2; AGENTS.md "Permissions" rule; ADR-0006 | Owned IDs, approval versus execution, audit, banned list, "never check roles by name" |

## Findings that shaped the spec

1. **Roles as permission bundles is the standard model.** NIST RBAC and Booqable both reduce to "a set of permission checks". Our custom role is that and nothing more (PTR-K09). We invent no new concept.
2. **The OWASP warning about role chains matches our own rule.** OWASP says chained role checks go wrong. AGENTS.md already forbids checking roles by name; handlers call `can(permission)`. A custom role therefore must never appear in code. It only changes which permission keys a person holds (PTR-K09, PTR-K11).
3. **Deny by default has a consequence the outline misses.** When a later spec adds a new permission key, an existing custom role must not receive it automatically. Otherwise a custom role silently gains power on release day. See proposed change 1.
4. **Server-side checks and tests are the whole security story.** Hiding a button is not a permission (PTR-K11). OWASP says test authorization. We need a test that every permission key is enforced by a command and that a role change shows up in sync scope inside the token lifetime (PTR-OQ-07).
5. **Competitors keep it flat.** Booqable gives tick-boxes per action and a seat limit by plan, with no role hierarchy and no inheritance. That supports our cap of 10 roles (PTR-OQ-02) and no role-inherits-role feature.
6. **Money visibility is the permission operators care about most.** Booqable lists reports and exports as a permission, which fits PTR-K12: a role that hides money also hides it in exports.
7. **Only-owner creation makes PTR-K10 partly redundant.** If only `owner` creates roles and the owner holds every permission, "cannot grant more than its creator holds" is always true today. Keep it as a guard for the day role editing is delegated, but do not count it as a control now.
8. **No public source supports policy simulation or follow-on chains.** Simulation (PTR-K03) and versioned forward-only policies (PTR-K04) are our own design, taken from the owner's need "what would this rule have done last month?". They are unverified against any competitor and should be treated as a product bet, not a norm.

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| Policy as a generic SLA engine with timers on anything | Fixed rule: seven `action.type` values, a date the system already holds, an offset in working days | PTR-K02 |
| Escalation levels and routing to managers | One overdue flag and one fixed owner notice. No levels, no auto-reassign | PTR-K06 |
| If-this-then-that workflow builder | Only output is a proposal or an overdue flag. No branching, no arbitrary conditions | PTR-K01, PTR-K02 |
| Template as a standalone or recurring checklist builder | One category, one action type, applied when that action starts. Snapshot on the action | PTR-K07, PTR-K08 |
| Template that weakens required evidence | Union of system minimum and template. Add, never subtract | PTR-K07 |
| Custom roles that invent powers or create assignments | Picker of existing keys only. Roles never create assignments | PTR-K09 |
| ACT-10 automation chains | PARKED. If promoted, "follow-on proposals" only, never auto-approve or auto-execute | §5 of the outline |

## Open points carried into the spec

PTR-OQ-02 (role cap), PTR-OQ-05 (owner notice for policy flags), PTR-OQ-07 (retroactive visibility). Unverified: whether EZRentOut or Rentman offer preventive-maintenance schedules that act like policies (we did not open those pages), and the exact Booqable plan tiers.

## Proposed changes for the integrator

1. **PTR-K09 (add a sentence).** A permission key added after a custom role was saved is **off** for that role until the owner turns it on. The role editor shows "new since you last saved" keys. Source: OWASP deny by default.
2. **PTR-K10 (note).** Mark as a forward guard. Today only `owner` edits roles, so the rule is always satisfied. No change to the rule needed.
3. **PTR-OQ-07 (add a test line).** Require a test for each custom-role change that a revoked permission is rejected by the server on the next command and that synced data leaves scope within the token lifetime (CMD-028).
4. **Promotion criteria.** State that policy simulation (PTR-K03) is unproven in the market and should be judged by owner use in pilots, not assumed to be wanted.
