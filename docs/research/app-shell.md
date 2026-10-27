# Research note: app shell

- **Spec:** [app-shell](../specs/app-shell/spec.md)
- **Date:** 2026-10-27
- **Sources:** public documentation only. No employer material was read.
- **Non-overlap verdict:** **CLEAR.** The shell adds no business object, no messaging and no inbox. See spec §2.1.

## Findings

| Topic | Public source | What we take from it | Used in |
|---|---|---|---|
| Bottom tabs with a stack per tab | React Navigation docs: "Bottom Tabs Navigator", "Nesting navigators", "Tab bar badges" | Each tab hosts its own stack; tab screens keep state when you switch; tapping the active tab pops to the root; tabs can be conditionally rendered from state, which fits hiding a tab by permission; badges accept text. | SHL-001, 002, 005, 011 |
| Deep and universal links | React Navigation docs: "Configuring links", "Deep linking"; Apple "Supporting Universal Links"; Android "Verify App Links" | A `linking` config maps `https://<domain>/q/:code` to a screen; iOS needs an apple-app-site-association file and Android needs `assetlinks.json` for verified links; when the app is not installed the URL opens in the browser, which gives the public report page fallback. | SHL-006, 008, 009 |
| Auth flow and route guards (mobile) | React Navigation docs: "Authentication flows" | Render different navigators by auth state; keep the intended target and continue after sign-in. | SHL-008, SHL-027 |
| Route guards and error components (web) | TanStack Router docs: "Authenticated routes", `beforeLoad`, "Route context", `errorComponent`, `notFoundComponent`, `staticData` | `beforeLoad` runs before loaders and can redirect or throw; per-route error and not-found components exist; `staticData` can carry a breadcrumb label per route. | SHL-014, 018, 019, 031 |
| Sidebar | shadcn/ui docs: "Sidebar" | `collapsible="icon"` gives an icon rail, `offcanvas` becomes a drawer on mobile, a `SidebarProvider` holds state, a `SidebarTrigger` toggles it; breakpoint behaviour is configurable. Radix primitives underneath. | SHL-012, 015 |
| Breadcrumb | shadcn/ui docs: "Breadcrumb"; WAI-ARIA Authoring Practices "Breadcrumb pattern" | A `nav` with an accessible name; the current page is marked `aria-current="page"` and is not a link. | SHL-014, 046 |
| Landmarks and skip links | W3C WAI-ARIA Authoring Practices "Landmark Regions"; WCAG 2.1 SC 2.4.1 Bypass Blocks | Use banner, navigation, main, search, contentinfo; name repeated landmarks (two navs); provide a skip link as the first focusable element; one main per page. | SHL-045, 046 |
| Focus on route change | W3C guidance on single-page apps; WCAG 2.1 SC 2.4.3 Focus Order, 4.1.3 Status Messages | After client-side navigation, update the title and move focus to the page heading, and announce through a polite live region. | SHL-047 |
| Mobile tab accessibility | React Native Accessibility docs: `accessibilityRole="tab"`, `accessibilityState` | Tabs need role, selected state and a label; position ("tab 1 of 5") is added by label because it is not automatic on every platform. | SHL-048 |
| Link page headers | OWASP Secure Headers project; MDN: `Referrer-Policy`, `Content-Security-Policy`, `X-Robots-Tag` | `no-referrer` stops a token in the URL leaking via Referer; a strict CSP (`default-src 'none'`, `script-src 'self'`, `frame-ancestors 'none'`) limits injection; `noindex` keeps pages out of search; `no-store` avoids caching. | SHL-037 |
| Link unfurl bots | General practice (chat apps and mail scanners prefetch URLs with GET) | A GET must be side-effect free; consuming happens on a script-initiated POST, which prefetchers do not run. Detail owned by `secure-links`. | SHL-039 |
| Locale and formatting | MDN: `Intl.DateTimeFormat` (`timeZone`), `Intl.NumberFormat` (`en-IN` grouping), `Intl.PluralRules`; i18next docs: namespaces and lazy loading | `en-IN` groups as 1,50,000; the time zone is an explicit option; namespaces load on demand. | SHL-041, 042, 043 |
| Presence | Architecture doc §6.3 and ADR-0008 (internal) | WebSocket for ephemeral state, Valkey TTL keys, never the source of truth. | SHL-033, 034 |

## Decisions this research supports

- Hide tabs and sidebar items from `useCan` read scope, and guard the same routes, because hidden UI has no security value (ADR-0006).
- Keep the link shell as a separate entry bundle so it never ships the SDK or admin code (ADR-0007), with a hard 150 KB gzipped budget enforced in CI.
- Show a count badge only for unsynced commands, so nothing in the shell resembles an inbox or notification bell.
- Treat a missing record and an out-of-scope record identically (404) so nothing leaks existence.

## Gaps

- React Navigation and RN Reusables on **React Native CLI** (not Expo) are covered by the separate spike `spikes/rn-reusables-cli/` (PLAN fix #5). The tab bar rendering here assumes that spike passes.
- The exact CSP for the link shell depends on how fonts and styles are bundled (self-hosted only); to confirm when ADR-0015 lands.
