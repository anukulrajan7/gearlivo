# Gearlivo prototype (dummy UI)

A clickable walkthrough of every feature in the specs: 38 screens in 17 chapters, from sign-in to vendor links. Each screen has a notes panel naming the spec and requirement IDs it illustrates.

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
- **Theme:** light / dark (design-system tokens, Appendix A.5).
- **Navigation:** ← / → keys, the chapter list, or deep links such as `#inspection`.

When a spec changes, update the matching screen here in the same PR.
