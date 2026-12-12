# ADR-0015: UI stack and design tokens

- **Status:** Accepted (founder, 2026-10-30). Web half final. Mobile half accepted as "RNR + NativeWind on RN CLI, or the written fallback (NativeWind + thin wrappers over `@rn-primitives`)"; the spike below picks which of the two, and both keep the same composites and tokens.
- **Date:** 2026-10-27
- **PRD drivers:** §3.4 UX rules, §9.4 accessibility (keyboard-friendly admin, readable touch targets, status text independent of colour), AST-04 scanning, HND-02 evidence; plan decisions H-2, H-3, H-4, H-5, H-7. Spec: [design-system](../../specs/design-system/spec.md)
- **Spike:** [`spikes/rn-reusables-cli/`](../../../spikes/rn-reusables-cli/README.md) chooses RNR or the fallback for mobile; its `RESULT.md` records the choice. It no longer blocks acceptance (founder, 2026-10-30).

## Context

The product has two internal clients, a React 19 + Vite web admin and a React Native **CLI** mobile app ([ADR-0007](0007-clients-and-sdk.md)), plus lightweight link pages on web. We need:
- one visual language across both, with light and dark themes that follow the system;
- accessible primitives (WCAG 2.1 AA, keyboard, focus management) we do not write ourselves;
- composites with identical names and slots on both platforms ([design-system](../../specs/design-system/spec.md));
- a small team, no Expo (no OTA updates, team standard is bare RN CLI), and no vendor lock-in on UI code;
- a placeholder brand (the primary hue will change) and Indian-language support (Devanagari).

Constraints: public design references only (Twilio Paste, Fluent 2, Atlassian Design System, shadcn/ui, RNR, WCAG 2.1); no employer designs. TypeScript throughout. The SDK is the only data layer ([ARCHITECTURE §8](../ARCHITECTURE.md#8-client-sdk--packagessdk)); UI packages must stay presentational.

Load assumptions: tens of components, a few dozen screens, lists of thousands of rows (served from local SQLite), a handful of developers.

## Options considered

### Option A: shadcn/ui on Radix (web) + React Native Reusables on NativeWind (mobile), shared tokens

- How it works: shadcn/ui is copy-in components over Radix primitives and Tailwind. React Native Reusables (RNR) is the RN counterpart: copy-in components over `@rn-primitives` (a Radix-style API for RN) styled with NativeWind (Tailwind classes on RN). A new package `packages/tokens` (DTCG JSON, primitive → semantic → component) emits CSS variables in shadcn naming, a Tailwind preset and a NativeWind config with the **same variable names**. Composites live in `packages/ui-web` and `packages/ui-native`, with the same names and slots, implemented separately.
- Pros:
  - Components are copied into our repo, so we own and edit them (grid, tokens, copy keys, targets). No upstream breaking-change risk.
  - Same mental model and class vocabulary on both platforms; `@rn-primitives` mirrors Radix, which keeps web and mobile accessibility semantics close.
  - Largest ecosystem and documentation for web. Strong accessibility baseline from Radix.
  - Tokens map to the variable names both libraries already use.
- Cons:
  - RNR documents mainly Expo; **bare RN CLI with the New Architecture is not verified** (spike).
  - RNR lacks a data table, command palette, sidebar, date picker, bottom sheet and toast; we supply substitutes (design-system Appendix D).
  - Two Tailwind majors may coexist (web Tailwind 4, NativeWind v4 on Tailwind 3), see Decision.
  - Not a single codebase: composites are written twice.
- Failure mode / what breaks it: NativeWind v4 or `PortalHost` misbehaves on the New Architecture, or portals render under native modals; vision-camera conflicts with the NativeWind Babel/Metro setup. The spike tests exactly these.

### Option B: Tamagui (one universal component library and compiler)

- How it works: one set of components, styled with Tamagui's token system and an optional optimizing compiler, compiled for web and native from a single source.
- Pros: genuinely shared components; built-in themes and tokens; strong performance story on web via the compiler.
- Cons:
  - Heavier tooling (compiler plugin for Vite and Metro) and a proprietary styling API; leaving Tamagui later means rewriting every component.
  - Accessibility of its primitives is less proven than Radix, and we would still need to audit each.
  - Less alignment with shadcn-style copy-in ownership; fewer ready examples for dense admin tables.
  - Smaller community; bus-factor risk for a small team.
- Failure mode / what breaks it: compiler or version drift between Vite, Metro and the New Architecture; an accessibility gap in a primitive that we cannot patch locally.

### Option C: Mantine (web) + gluestack-ui (mobile)

- How it works: Mantine is a full-featured React component library with its own theming and hooks for web. gluestack-ui provides universal and NativeWind-based components for React Native. Two libraries, each with its own theme.
- Pros: Mantine ships many admin components (tables, date pickers, notifications) out of the box; gluestack-ui targets both web and RN and has a copy-in variant.
- Cons:
  - Two different theming systems, so the token pipeline needs two adapters instead of one; the web and mobile libraries look and behave differently.
  - Mantine is a dependency, not our code: upgrading changes our UI; its default look is hard to bring to our grid and token rules.
  - Mantine includes notification and rich-text patterns that tempt features we have banned (non-overlap).
- Failure mode / what breaks it: visual and behavioural drift between web and mobile; theming divergence.

## Decision

**Option A, in two parts.**

1. **Web: shadcn/ui on Radix primitives + Tailwind.** Decision H-3. Radix over Base UI because `@rn-primitives` follows Radix's API, which keeps web and mobile semantics aligned. shadcn now offers a Base UI variant; we do not use it. Revisit if RNR or `@rn-primitives` moves.
2. **Mobile: React Native Reusables + NativeWind on React Native CLI. Pending the spike.** If the spike fails, the fallback is NativeWind plus thin wrappers over `@rn-primitives` that we write, still on RN CLI, with the same composites and tokens. Tamagui and gluestack-ui would be re-evaluated only if that fallback also fails.

Reason: it keeps component source in our repo, gives one token vocabulary on both platforms, and builds on the most accessible web primitives.

### Token pipeline

- `packages/tokens` is the single source: DTCG JSON in three tiers (primitive, semantic, component); light and dark semantic files with identical keys.
- Build tool: Style Dictionary v4 (DTCG-aware). Fallback: Terrazzo. *Verify in spike (non-blocking).*
- Outputs from one resolved model: CSS variables in shadcn naming (HSL channels), a Tailwind preset (JS, for NativeWind v4) and `@theme` CSS (Tailwind 4, web), a NativeWind `global.css`, a JS theme object for non-class values (icon colours), a contrast pair list, TypeScript types.
- Two Tailwind majors: web follows shadcn's current default (Tailwind 4); NativeWind v4 requires Tailwind 3. This is acceptable because both read the same CSS variable names. If NativeWind v5 (Tailwind 4) is stable at implementation time, move mobile to it. *Verify in spike.*
- Theme: follow the system; contrast-checked in both themes by a script in CI (design-system DS-005, DS-006).
- Grid and targets: 8px grid with a 4px inline half-step; lint enforces. Targets ≥ 48dp mobile, ≥ 24px web, 44px primary.
- One placeholder brand ramp behind `primary` tokens (decision H-5).

### Router, table, forms, workbench (decision H-7)

| Concern | Choice | Notes |
|---|---|---|
| Web routing | **TanStack Router** | Type-safe routes and search params; search params carry table sort/filter state |
| Data table | **TanStack Table in manual mode** | Sorting, filtering and pagination are SQL (local SQLite via SDK) or server; never JS on rows (ARCHITECTURE §8 rule) |
| Mobile lists | **FlashList** | Virtualised; receives ordered rows from the SDK query. *Verify v2 on the New Architecture in spike* |
| Forms | **react-hook-form + zod** | zod schemas come from `packages/contracts`, the same ones the server validates with |
| Workbench | **Storybook** (React + Vite) in `apps/workbench`; on-device Storybook in a mobile dev build | *On-device Storybook: verify in spike.* Hosts the accessibility, contrast and visual gates |
| Icons | lucide-react / lucide-react-native | One set, names tested |
| Fonts | Inter, Noto Sans Devanagari, JetBrains Mono | Self-hosted and bundled |
| Mobile gaps | `@gorhom/bottom-sheet`, native date picker, `sonner-native` (evaluate) | See design-system Appendix D |

### Packages

New: `packages/ui-web`, `packages/ui-native` (presentational composites; may import `tokens` and `contracts` types only, never `sdk` or `db`), `apps/workbench`. The integrator adds them to ARCHITECTURE §3.

## Consequences

- What becomes easier:
  - Specs say `RecordHeader` or `StateBadge` and get the same slots on both platforms.
  - Re-branding is one primitive file.
  - Accessibility and contrast regress loudly in CI, not in production.
  - We can patch any component locally because the source is ours.
- What becomes harder:
  - Composites are implemented twice and kept in parity by a script and shared stories.
  - We own upgrades of copied shadcn/RNR code; an upstream fix must be re-applied by hand.
  - Two Tailwind majors until mobile can move.
  - The mobile gaps (table, sheet, date picker, toast) need our own wrappers.
- What we must test:
  - The spike matrix (PortalHost above native modals, vision-camera, New Architecture, dark mode, fonts, FlashList).
  - Design-system DS-002 (identical variable names), DS-005 (contrast), DS-037 (axe), DS-011 (reduced motion).
  - PRD §5.2 scenarios are not changed by this ADR; the UI shows the queued/synced/rejected states of the offline-handover scenario via `StatusChip`.
- When we would revisit this:
  - The spike fails or only partly passes.
  - NativeWind v5 or RNR changes materially; or Base UI gains an `@rn-primitives` counterpart.
  - Tamagui or another universal library reaches a clearly better accessibility and bare-CLI story.
  - We add a third client (for example a desktop app).

## Amendment 2026-10-30: default palette Ink + Indigo on Radix Colors v3 (D-10, H-31)

- The primitive tier of `packages/tokens` uses Radix Colors v3 scales (replaces H-5's placeholder ramp). Neutrals are `sand`; `primary` is ink (sand step 12).
- `indigo` is only for the focus ring, links, the selected-navigation marker, charts and the marketing hero band, never for state.
- Status colours: `grass` success, `amber` warning, `tomato` danger, `blue` info, `violet` AI.
- A solid fill that carries white text uses **step 11**; step 9 never carries text on grass or tomato. Amber uses step 9 with amber step 12 text in both themes.
- A disabled primary uses `muted` / `muted-foreground` and always shows `DisabledReason` text.
- The declared contrast pairs (design-system DS-058, Appendix A.6) are gated in CI, including a failing negative fixture.
- Directions B (Sand + Jade) and C (Graphite + Iris) stay documented alternatives (DS-057).
- Fonts: add the per-script Noto families from the ADR-0016 amendment of the same date.

## Amendment 2026-12-12: mobile half chosen

The founder accepted the spike verdict in [`spikes/rn-reusables-cli/RESULT.md`](../../../spikes/rn-reusables-cli/RESULT.md) ("Founder verdict") on Android emulator evidence: the mobile half is **React Native Reusables + NativeWind v4 (Tailwind 3) on bare RN CLI**. The written fallback is not used. The six workarounds listed in that verdict are build rules. iOS is still parked and gets its own check before the first iOS release.

## Amendment 2026-12-12: `packages/i18n` (founder)

A new package `@gearlivo/i18n` holds the message catalogues, the i18next factory, the locale resolver, the money and org-date formatters and the Hermes polyfills (ADR-0016). `ui-web` and `ui-native` may import `@gearlivo/i18n` as well as `@gearlivo/tokens` and contract types; they still never import `sdk`, `db` or `domain`. `@gearlivo/i18n` imports no `@gearlivo` package. The design-system state map (role, icon name, copy key per state) lives as platform-neutral data in `@gearlivo/tokens`. Source: [client slice 1 plan](../../plans/2026-12-12-slice-1-client.md) §2 and §7 point 1.

