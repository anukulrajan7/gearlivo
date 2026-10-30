# Product design

- **Date:** 2026-10-30 · **Status:** Proposal (not yet applied to the specs)
- **Owners:** lead product designer (web, design language, components); mobile designer (`mobile-*`, `flows-mobile.md`)
- **Logo:** Finder-G from [`docs/brand/`](../brand/BRAND.md) (founder decision H-33 #1). This folder places the logo; it never redraws it.

## What this folder is

The product-level design of the **real Gearlivo product** (not the prototype): how it looks, how screens are laid out, and how people move through the main jobs. The founder's brief: easy to use, easy to understand, simple, modern. The idea that ties it together is **"the ledger"**: quiet ink on warm paper, numbers that line up, serials in a typewriter face, and colour only where something needs you ([design-language §1](design-language.md#1-the-idea-in-one-paragraph-the-ledger)).

## How it relates to the specs

| Question | Source of truth |
|---|---|
| What the system does, who may do it, which commands run, which rules and invariants hold | **The specs** in [`docs/specs/`](../specs/README.md) |
| How it looks, how a screen is laid out, how an interaction feels, what the words say | **This folder** |
| Where this folder and a spec disagree | The spec wins for behaviour until the spec writer applies [spec-change-list.md](spec-change-list.md). Every disagreement is listed there by requirement or screen ID |

Nothing here changes a PRD §5.1 invariant: money and custody stay append-only, AI never commits, every query stays inside one organization, approvals keep separation of duties, and links stay scoped and expiring. Ideas that would have weakened one are listed at the end of the change list and in [flows-web.md](flows-web.md#deliberately-not-simplified).

## Reading order

| # | File | Read it for |
|---|---|---|
| 1 | [design-language.md](design-language.md) | Principles, the refined tokens (colour, spacing, radius, elevation, type per script, icons, motion, density), voice and microcopy with the Hindi word list, "Familiar vs better", logo placement |
| 2 | [components.md](components.md) | Anatomy, variants, the seven standard states, do and don't, and accessibility for each core composite |
| 3 | [web-ia-and-layouts.md](web-ia-and-layouts.md) | Web navigation per role, the five page templates with desktop and narrow wireframes, grid and breakpoints, keyboard model, search placement |
| 4 | [flows-web.md](flows-web.md) | The redesigned web flows (signup → first rental, new rental with a conflict, counter handover, return and inspection, extend, money, Home) with step counts against today's specs |
| 5 | [mobile-ia-and-patterns.md](mobile-ia-and-patterns.md) · [flows-mobile.md](flows-mobile.md) | The field app (mobile designer), built on this design language |
| 6 | [spec-change-list.md](spec-change-list.md) | Every change the spec writer must apply, web and mobile (§9 is the merged mobile list). [spec-change-list-mobile.md](spec-change-list-mobile.md) is only a pointer now |

## Inputs

Design-system and app-shell specs (in full); ADR-0015 and ADR-0016 amendments; [ux-review](../strategy/ux-review.md); PLAN §3 and §5; §6 of rental-golden-path, rental-finance, smart-actions, home-and-reports, onboarding-and-import and plans-and-subscription (plus extensions, evidence-video-ai and workspace-and-team where a flow needed them); [react-web standards](../standards/react-web.md); the [product design research](../research/product-design.md) (findings F1–F25 and the market teardown); [BRAND.md](../brand/BRAND.md). Founder references: Twilio Paste, Fluent UI and Atlassian; the 8 px grid; semantic tokens; WCAG 2.1 AA; composition APIs.

## Founder decisions this folder applies

H-31 (Ink + Indigo) and **H-33** (2026-10-30): Finder-G logo; quiet neutral stamps for normal states in tables and lists, colour for exceptions and in detail headers; English + Hindi on field screens and secure-link pages at launch, English on office web; one-way link sharing through the OS share sheet; Inter stays; one-page everyday rental with a sticky price and "Reserve for ₹X", the wizard as the narrow-screen fallback. Plus the founder's rulings of 2026-10-30 on the mobile conflicts (spec-change-list §9.1).

## Quality bar every screen here meets

Exactly one primary action · status is always icon + text · no colour-only meaning · targets ≥ 32 px on web (primary 48) and ≥ 48 dp on mobile (primary 56) · text contrast AA in both themes · no tickets, boards, kanban, chat, comment threads, bell or inbox · no plan UI on custody or money screens (DS-052) · plain language.

## Open items

| # | Item | Who |
|---|---|---|
| 1 | Apply [spec-change-list.md](spec-change-list.md) (137 rows; 7 groups are the same change seen from web and mobile) | Spec writer |
| 2 | Confirm the Hindi word list with a native translator and 3–5 warehouse staff, including which loanwords stay in Latin letters (research Q6) | Founder, translator |
| 3 | Owner test: may `CountTile` say "₹4.2 lakh" or must it show the full figure (research Q7)? Full figure until then | Founder |
| 4 | Run a 5-person hallway test of the counter handover (web) and the phone handover in sunlight before the RN UI spike verdict (research Q11) | Founder |
| 5 | Define how a wrongly accepted committed scan is undone on the web (SC-GP-11) | rental-golden-path writer |
| 6 | Measure the app binary with Noto 400 + 600 only (DSC-09, DS-OQ-15) | Mobile spike |
| 7 | Trademark and domain check for the name; a rename means a logo redraw (BRAND.md §8) | Founder |
