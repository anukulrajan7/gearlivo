# Gearlivo prototype (dummy UI)

A clickable walkthrough of every feature in the specs: 78 screens, made up of 60 P0 screens, a roadmap, 16 future (P1/P2) screens, and the guardrails page. It runs from sign-in to the future storefront. Each screen has a notes panel naming the spec and requirement IDs it illustrates.

The chapter **Sellable v1 (Wave 7)** holds 21 screens: the public landing and pricing pages, the free tools (QR labels, inventory sheet checker, quote calculator) and the tool-to-trial handoff, workspace creation with Terms, the first-rental quick start, the web counter handover, plan and billing (usage, choose a plan, order and payment, cancel, upgrade sheet, Limited mode), the founder console (org directory, org and plan panel), owner-side support access, account deletion and the privacy request form. The bottom Scan dock (HOM-046, SA-065) is added to the existing field-role Home and My actions screens: switch Role to Warehouse or Technician.

**Docs tooling only.** This is a visual mock, not product code. The spec gate in `AGENTS.md` still applies to the real app.

## Run

```bash
cd docs/prototype
pnpm install   # first time only
pnpm dev       # http://localhost:5180 (opens the browser)
```

## Controls

- **Role:** owner / operations / warehouse / technician. Navigation and permissions follow the app-shell role matrix and the workspace-and-team Appendix A.
- **Network:** online / offline. Shows the offline banner, "Needs connection" reasons, and queued (not faked) results.
- **Phase:** Now (P0 only) / Future (P1/P2 outlines) / All.
- **Palette:** Ink + Indigo (recommended) / Sand + Jade / Graphite + Iris / v1 Teal. All palettes use Radix Colors v3 scales, with steps 3, 7 and 11 for badges (AA).
- **Theme:** light / dark.
- **Navigation:** ← / → keys, the chapter list, or deep links such as `#inspection` or `#site-landing`.

The Wave 7 public pages ignore Role and Network (they are static, and the tools run in the browser). The counter handover shows "Needs connection" when Offline, and the plan, console and privacy screens follow the role rules in their notes.

When a spec changes, update the matching screen here in the same PR.
