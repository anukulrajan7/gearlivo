# Design tokens: how they work

- **Status:** Current
- **Last updated:** 2026-12-12
- **Owner area:** `packages/tokens`

## 1. What it does, in simple English

Think of a paint catalogue. Designers write each colour, size and font once, in one place, and every app gets it in the format it understands: CSS for the web, a Tailwind theme, a NativeWind preset, and plain TypeScript values for native code. Where the analogy breaks: the catalogue also checks itself. If a text colour is too faint on its background, the build fails and names the pair.

The package also holds the state map: one table that says, for every status value (such as `overdue` or `available`), which colour role, icon and English label to show. A new status is one row in one file.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| DST-001, DST-003 | Components reference semantic or component tokens only; a bad reference fails the build and names the token | `packages/tokens/test/build.test.ts` |
| DST-002 | Web and native outputs use the same variable names | `packages/tokens/test/build.test.ts` |
| DST-006, DST-007 | Every declared pair passes in light and dark; weak pairs and unpaired `-foreground` tokens fail; translucent tokens cannot be pairs | `packages/tokens/test/contrast.test.ts` |
| DST-008, DS-007 | The brand ramp can be swapped without touching components | `packages/tokens/test/build.test.ts` |
| DST-016 | The state map is complete and consistent (Appendix B) | `packages/tokens/test/scale.test.ts` |
| DST-074, DST-076, DST-082 | Ink + Indigo resolves as decided; added pairs are declared; surface tokens and nav marker | `packages/tokens/test/contrast.test.ts` |
| DST-083 | Tinted text is step 12 in light, at the measured ratios | `packages/tokens/test/contrast.test.ts` |
| DST-084, DST-086 | Layout tokens; type roles and per-script line heights | `packages/tokens/test/scale.test.ts` |
| n/a | Every `package.json` export target exists after the build | `packages/tokens/test/exports.test.ts` |

## 3. The step-by-step flow

1. **Source:** JSON files in DTCG format under `packages/tokens/src/`. `primitive/` holds raw values (Radix Colors v3 ramps, space, radius, font, motion, shadow, breakpoint). `semantic/` holds meaning (`color.light.json` and `color.dark.json` with the same keys, plus layout, type, motion). `component/` holds sizes a component owns and may reference semantic or component tokens only.
2. **Parse and check:** `src/pipeline/source.ts` checks light and dark have the same keys (DS-003) and that tiers only reference downward (DS-001). Style Dictionary resolves aliases and cycles.
3. **Emit:** `src/pipeline/emit.ts` writes every output from one resolved model: `dist/css/tokens.css`, `dist/tailwind/theme.css` (Tailwind 4), `dist/tailwind/preset.cjs` (Tailwind 3 for NativeWind), `dist/native/global.css`, `dist/native/theme.ts`, `dist/types/tokens.d.ts`, `dist/contrast/pairs.resolved.json`. `dist/` is git-ignored.
4. **Contrast check:** `src/pipeline/contrast.ts` reads `contrast.pairs.json` and checks each foreground/background pair in light and dark. `text` pairs need 4.5:1, `ui` pairs need 3:1 (WCAG 2.1 SC 1.4.3 and 1.4.11). It also fails when a `-foreground` token has no pair, when a required role pair is missing, and when a pair names a token with alpha below 1 (the raw hex would give a wrong ratio). The build script exits non-zero on any problem. Run alone: `pnpm --filter @gearlivo/tokens contrast`.
5. **State map:** `state-map.json` has one entry per state value: role, lucide icon name, English label, copy key, and an `unknown` fallback. `src/index.ts` exports `stateMap`, `lookupState`, `unknownState` and `lineHeightFor(size, script)`.

Naming: `color.muted-foreground` becomes `--muted-foreground`; `type.body.web.size` becomes `--text-body-size`. Tokens with `web` and `mobile` children give the web value to `tokens.css` and the mobile value to `native/global.css`.

Two naming exceptions from the spec appendix A.5: the neutral role's solid fill is `color.neutral-fill`, emitted as `--neutral`, because `color.neutral` is the primitive sand ramp. Light `input` is sand 10 and dark `ai-border` is violet 10, because step 9 failed 3:1 (the contrast script is authoritative).

### How to add a token

1. Raw value: add it to the right `src/primitive/*.json` file.
2. Meaning: add a semantic token that aliases it. Colours need the same key in `color.light.json` and `color.dark.json`, or the build fails.
3. A `-foreground` colour needs a pair in `contrast.pairs.json`. A new role needs the `-subtle`, `-subtle-foreground` and `-icon` pairs; the check lists any that are missing.
4. Component size or spacing: add it under `src/component/` and reference a semantic token.
5. Run `pnpm --filter @gearlivo/tokens build` then `pnpm --filter @gearlivo/tokens test`.

## 4. Where the data lives

n/a: no database table. Tokens are build-time files; nothing reads tenant data, so there is no `org_id` or RLS. The state map is a JSON file, not a table.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| Build fails: `x on y (text) in dark: 3.9:1, needs 4.5:1` | A colour step is too faint for its background | `contrast.pairs.json`, `semantic/color.*.json` | n/a |
| Build fails: `x has no declared contrast pair` | A new `-foreground` token has no pair | `contrast.pairs.json` | n/a |
| Build fails: `has alpha below 1` | A pair names a translucent token such as `scrim` | `contrast.pairs.json` | n/a |
| Build fails naming a token missing in dark | Light and dark files have different keys | `semantic/color.light.json`, `color.dark.json` | n/a |
| Import of `@gearlivo/tokens/css/tokens.css` fails | `dist/` not built yet | run the build; turbo does it before tests of dependents | n/a |
| Component picks a raw ramp colour | A component token references a primitive | `src/component/`, DST-001 test | n/a |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/tokens build
pnpm --filter @gearlivo/tokens contrast
pnpm --filter @gearlivo/tokens test
```

`contrast` accepts `--src` and `--pairs` to check a copy of the source. Example failure line: `muted-foreground on background (text) in light: 3.90:1, needs 4.5:1`.

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| Style Dictionary | 5.8.0 | https://styledictionary.com/ | Reads DTCG with `usesDtcg: true`; resolves aliases and cycles. Emitters are our own, because light and dark are two source files |
| Radix Colors | 3.0.0 | https://www.radix-ui.com/colors | 12-step scales with light and dark sets; step 9 is the solid, 11 and 12 are text steps. Hex values are copied into `src/primitive/color.json` |
| WCAG 2.1 contrast minimum | 2.1 | https://www.w3.org/TR/WCAG21/#contrast-minimum | 4.5:1 for text; 3:1 for large text and UI components |
| Design Tokens Community Group format | Draft | https://www.designtokens.org/ | `$value`, `$type`, `$description` and `{alias}` references |
| Tailwind CSS theme | 4 | https://tailwindcss.com/docs/theme | `@theme inline` maps utilities to CSS variables |
| NativeWind | 4 | https://www.nativewind.dev/ | Reads CSS variables and Tailwind presets for native. **[unverified]** that every variable form in `native/global.css` works at runtime (a spike item for the mobile app) |
