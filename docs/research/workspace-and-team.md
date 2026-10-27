# Research: workspace & team

- **Spec:** [workspace-and-team](../specs/workspace-and-team/spec.md)
- **Date:** 2026-10-27
- **Non-overlap verdict:** **CLEAR.** Account administration only: membership, roles, settings. No messaging, tasks or tickets. Built from public sources and rental-domain needs; no employer material used.

## Job to be done

A small rental owner must add and remove staff quickly. Today, removing someone from shared spreadsheets and chat groups is unreliable. Removal must cut access immediately (PRD §9.2 identity, §9.4 revocation).

## Public sources consulted

| Source | Used for |
|---|---|
| Better Auth documentation: organization plugin, email OTP, magic link | Org, membership, invite and session model (ADR-0006) |
| OWASP Authentication Cheat Sheet | Neutral responses that don't reveal accounts; rate limits on code requests and attempts |
| OWASP Session Management Cheat Sheet | Server-side sessions, revocation, inactivity timeout |
| WAI-ARIA Authoring Practices: dialog, radio group, switch | Accessible invite dialog, role choice, locked policy rows |
| MDN `autocomplete="one-time-code"`; Apple and Android one-time-code autofill docs | Code entry autofill (WSP-034) |
| PRD §4.1, §4.12, §5.1, §7.1 | Owned IDs, invariants, plan user limits |

## Findings that shaped the spec

1. **Email codes instead of passwords:** no password-reset flow to build, which suits a self-serve product. Passkeys are deferred (WSP-OQ-01).
2. **Separation of duties as a fixed rule, not a setting:** keeps approvals meaningful and avoids becoming a workflow builder (non-overlap).
3. **Removal never rewrites history:** custody and money records must keep the original actor (PRD §5.1 #3, #9). Hence the "Former member" label.
4. **Timezone changes don't move contract dates:** contractual dates are calendar dates (PRD §5.1 #8).
