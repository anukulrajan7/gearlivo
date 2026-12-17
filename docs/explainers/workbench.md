# Workbench gates: how it works

- **Status:** Current
- **Last updated:** 2026-12-17
- **Owner area:** `apps/workbench`

## 1. What it does, in simple English

A test kitchen for the web composites. Each composite is shown in every state it can have, in light and dark and in a pseudo-locale with 40% longer text. Four inspectors then check it: axe (accessibility rules), a real keyboard (Tab, arrows, Escape, focus return, focus ring), screenshots (looks), and an overflow check (long text must not clip). A separate script checks that the web and phone composites have the same slot names. It never tests real screens, only these plates.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| DST-023, DST-063 | Every variant and state has a story | `test/coverage.test.ts` |
| DST-048 | Keyboard paths and focus ring at least 3:1 | `gates/keyboard.spec.ts` |
| DST-049 | Zero axe violations, light and dark | `gates/axe.spec.ts` |
| DST-053 | en-XA: no overflow, matches baseline | `gates/overflow.spec.ts`, `gates/visual.spec.ts` |
| DST-056 | Every story matches its baseline, light and dark, two sizes | `gates/visual.spec.ts` |
| DST-090 | Web and native slot manifests match | `test/parity.test.ts` |

## 3. The step-by-step flow

1. `pnpm build-storybook` builds `storybook-static/` from `src/stories/**`.
2. `gates/serve.ts` serves it; Playwright (Chromium, en-IN, Asia/Kolkata, reduced motion) opens `iframe.html?id=<story>&globals=theme:dark;locale:en-XA`.
3. `gates/stories.ts` reads `storybook-static/index.json`, so the gates test exactly what was built.
4. Each spec makes one test per story (and theme, size) and fails with the offending selector or pixel diff.
5. Parity and coverage run in Vitest with no browser, so `pnpm turbo run test` stays fast. `test:gates` is its own turbo task.

Screen, SDK, API, DB and outbox: n/a. The workbench has no data.

## 4. Where the data lives

No tables. Files: `gates/baselines/*.png` (committed, one per story, theme, size and platform), `parity/allowlist.json`, `gates/axe-allowlist.json`.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| Whole visual suite fails on another machine | Baselines are per platform | `gates/baselines/*-darwin.png` vs `-linux` | file name suffix |
| Focus ring missing in the browser, jsdom tests pass | `outline-none` or `outline-hidden` beside `focus-visible:outline-2` sets outline-style none in Tailwind 4 | `packages/ui-web/test/css.test.ts` (DS-036 guard) | n/a |
| en-XA page scrolls sideways | Padding or a nowrap chip cannot wrap | `packages/i18n/src/pseudo.ts` (breakable padding), the composite's `whitespace-nowrap` | overflow spec offender list |
| `Story ... failed to render` | Story threw, or an i18n key is missing | Storybook error display text in the message | story id |
| axe `aria-hidden-focus` on an open Select or DropdownMenu | Radix modal hides the page, trigger stays focusable | `gates/axe-allowlist.json` (two entries, with reason; decision pending in DS-OQ-19) | story id |
| ConfirmDangerous loses focus after Escape | No Radix Trigger, so Radix has nothing to return to | `confirm-dangerous.tsx` `opener` ref | n/a |
| Parity fails with "stale" | An allowlist entry no longer matches | `parity/allowlist.json` | composite name |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/workbench storybook
pnpm --filter @gearlivo/workbench build-storybook
cd apps/workbench && pnpm exec playwright test --config gates/playwright.config.ts gates/keyboard.spec.ts --headed
pnpm --filter @gearlivo/workbench test:gates:update   # intended visual change
```

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| Storybook Vitest addon and test-runner | 11.0.7 (addon), 0.26.1 (runner) | https://storybook.js.org/docs/writing-tests/integrations/vitest-addon | The Vitest addon is the current runner and needs `@vitest/browser-playwright` and storybook ^11.0.7. The Jest test-runner is the legacy path. This slice does not use either: keyboard paths are Playwright specs against the static build, which also checks real focus order and focus ring. Revisit if play functions are wanted in the Interactions panel. |
| Storybook globals URL | 11.0.5 | https://storybook.js.org/docs/essentials/toolbars-and-globals | `globals=theme:dark;locale:en-XA` sets toolbar globals from the URL **[inferred from working behaviour, confirmed by running]** |
| Playwright `toHaveScreenshot` | 1.66.0 | https://playwright.dev/docs/test-snapshots | `snapshotPathTemplate`, `animations: 'disabled'`, `maxDiffPixelRatio` |
| `@axe-core/playwright` | 4.14.1 | https://github.com/dequelabs/axe-core-npm | `withTags` for WCAG 2.1 A and AA |
| Tailwind CSS 4 | 4.3.5 | https://tailwindcss.com/docs/outline-style | `outline-none` and `outline-hidden` set `outline-style: none`; `outline-2` reads `--tw-outline-style` **[confirmed by computed style in Chromium]** |
| Fonts | Inter 5.3.2, JetBrains Mono 5.3.1 | npm `@fontsource-variable/*` | OFL-1.1, files copied into the build, family renamed to `Inter` and `JetBrains Mono` to match the tokens |
