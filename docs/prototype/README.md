# Gearlivo prototype (dummy UI)

A clickable walkthrough of every feature in the specs: 55 screens, made up of 39 P0 screens, a roadmap, 15 future (P1/P2) screens, and the guardrails page. It runs from sign-in to the future storefront. Each screen has a notes panel naming the spec and requirement IDs it illustrates.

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
- **Navigation:** ← / → keys, the chapter list, or deep links such as `#inspection`.

When a spec changes, update the matching screen here in the same PR.
