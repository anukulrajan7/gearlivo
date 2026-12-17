# @gearlivo/workbench: How it works

Storybook (React and Vite) for the web composites in `@gearlivo/ui-web`, plus the quality gates that run against it. Explainer: [`docs/explainers/workbench.md`](../../docs/explainers/workbench.md).

Think of a test kitchen. Every dish (composite) is plated in each state it can be in (loading, empty, error, offline...), in light and dark, then inspected by four inspectors: accessibility (axe), keyboard, looks (screenshots) and long-text (pseudo-locale). Where the analogy breaks: the inspectors never taste the real app, only these plates.

```
ui-web slots.json ──> src/stories/**  (one story per variant and state, parameters.covers)
                          |
                  storybook build  ──> storybook-static/
                          |
       gates/serve.ts (static server) <── Playwright (Chromium only)
          |         |          |            |
        axe.spec  keyboard  visual.spec  overflow.spec
                              |
                       gates/baselines/*.png (committed)

ui-web + ui-native slots.json ──> parity/compare.ts ──> test/parity.test.ts (Vitest, no browser)
```

## Main files

| Path | Purpose |
|---|---|
| `.storybook/preview.tsx` | Theme toolbar (toggles the `dark` class), locale toolbar (`en-IN`, `en-XA`), `UiProvider` decorator, async i18n loader |
| `.storybook/fonts.css` | Self-hosted Inter and JetBrains Mono (`@fontsource-variable`, OFL-1.1), no CDN (DS-009) |
| `src/stories/composites/*.stories.tsx` | One file per composite. `parameters.covers: ['axis:value']` names the variant or state a story proves |
| `src/stories/primitives/overlays.stories.tsx` | Dialog, AlertDialog, Sheet, DropdownMenu, Select (closed and open), used by the keyboard gate |
| `parity/` | `compare.ts` (the check), `allowlist.json` (documented web-only, native-only and variant differences), `load.ts` |
| `test/` | Vitest, browserless: `parity.test.ts` (DST-090), `coverage.test.ts` (DST-023, DST-063) |
| `gates/axe.spec.ts`, `axe-allowlist.json` | axe at WCAG 2.1 A and AA, every story, light and dark (DST-049) |
| `gates/keyboard.spec.ts`, `focus-ring.ts` | Real-keyboard paths and focus ring contrast of at least 3:1 (DST-048, DST-063 OtpInput) |
| `gates/visual.spec.ts`, `baselines/` | Screenshots: light and dark, compact (375) and regular (1024), plus en-XA light compact (DST-053, DST-056) |
| `gates/overflow.spec.ts` | en-XA: no text container with `scrollWidth > clientWidth`, no sideways page scroll (DST-053) |

## Run it

```sh
pnpm --filter @gearlivo/workbench storybook          # http://localhost:6006
pnpm --filter @gearlivo/workbench build-storybook    # storybook-static/ (git-ignored)
pnpm --filter @gearlivo/workbench test               # parity + story coverage, no browser (runs in `pnpm turbo run test`)
pnpm --filter @gearlivo/workbench test:gates         # build once, then axe + keyboard + visual + overflow
```

First time on a machine: `pnpm --filter @gearlivo/workbench exec playwright install chromium`.

## Updating baselines

A visual diff is either a bug or an intended change. Look at the diff in `test-results/` first. If it is intended:

```sh
pnpm --filter @gearlivo/workbench test:gates:update   # rebuilds, rewrites gates/baselines/*.png
git diff --stat apps/workbench/gates/baselines        # review, then commit with the change that caused it
```

Baselines carry the platform in the file name (`-darwin`, `-linux`) because font rendering differs. The committed set is macOS. CI on Linux needs its own set, created once with `test:gates:update` on that platform (or in the Playwright Docker image) and committed.

## Adding a composite

Add `src/stories/composites/<name>.stories.tsx` titled `Composites/<Name>` with a story per variant and state in its `slots.json`. `test/coverage.test.ts` fails until every `axis:value` is covered. Add the slots file to native too, or list the composite in `parity/allowlist.json` with a reason.

## Rules

- Stories use copy keys through `useT()` where a key exists; sample data (serials, names) is plain text. Lint ignores literals in stories but still checks titles (DST-057).
- Same boundaries as every app: no other app, no `react-native`, no sync engine, no `fetch`.
- `axe-allowlist.json` entries need a reason, and fail when they stop matching (no rot).

Versions (2026-12-17): storybook and @storybook/react-vite 11.0.5, @playwright/test 1.66.0, @axe-core/playwright 4.14.1, @tailwindcss/vite 4.3.5, @fontsource-variable/inter 5.3.2, @fontsource-variable/jetbrains-mono 5.3.1.
