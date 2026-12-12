# @gearlivo/tokens: How it works

Design tokens shared by web and native, plus the state map. Think of it as one paint catalogue: designers write each colour once, and every app gets the same colour in the format it understands (CSS, Tailwind 4, Tailwind 3 or NativeWind, TypeScript).

Imports no other `@gearlivo` package. `ui-web`, `ui-native`, the apps and the workbench import it (ADR-0015). Requirements: DST-001, 002, 003, 006, 007, 008, 016, 074, 076, 082 to 084, 086.

## Flow

```
src/primitive/*.json   raw values: Radix Colors v3 ramps, space, radius, font, motion, shadow, breakpoint
src/semantic/*.json    meaning: color.light.json + color.dark.json (same keys), layout, type, motion
src/component/*.json   sizes a component owns (may reference semantic or component tokens only)
        |
        v  src/pipeline/source.ts   parity check (DS-003), tier check (DS-001), Style Dictionary resolves aliases
        v  src/pipeline/emit.ts     one resolved model, written to every output
        v  src/pipeline/contrast.ts contrast.pairs.json checked in light and dark (DS-005, DS-006)
dist/ (git-ignored)
  css/tokens.css            :root, .dark and prefers-color-scheme blocks, shadcn variable names (HSL channels)
  tailwind/theme.css        Tailwind 4 @theme inline, maps utilities to the variables
  tailwind/preset.cjs       Tailwind 3 preset (NativeWind)
  native/global.css         the same variable names with mobile values, for NativeWind
  native/theme.ts           plain values per theme for icon colours, StatusBar, camera overlay
  types/tokens.d.ts         ColorToken, TypeRole, CssVariable
  contrast/pairs.resolved.json
```

Also exported from the entry point `src/index.ts`: the state map (`stateMap`, `lookupState`, `unknownState`) and `lineHeightFor(size, script)`.

## Main files

| File | Purpose |
|---|---|
| `contrast.pairs.json` | The declared foreground/background pairs, `text` (4.5:1) or `ui` (3:1) |
| `state-map.json` | Appendix B: every state value with role, lucide icon name, English label and copy key (156 entries) and the `unknown` fallback |
| `scripts/build.ts` | `pnpm --filter @gearlivo/tokens build`: builds `dist/`, fails on a contrast problem |
| `scripts/contrast.ts` | `pnpm --filter @gearlivo/tokens contrast`: only the contrast check. Options `--src`, `--pairs` |
| `src/pipeline/` | The build library the scripts and tests call |

The pipeline lives in `src/pipeline/` and the scripts in `scripts/` because the root `.gitignore` ignores every directory named `build/`.

## How to add a token

1. Raw value (a new colour ramp step, a new size): add it to the right `src/primitive/*.json` file.
2. Meaning: add a semantic token that aliases it. Colours need the same key in `color.light.json` and `color.dark.json`, or the build fails and names the token.
3. A `-foreground` colour needs a pair in `contrast.pairs.json`. A new role needs the `-subtle`, `-subtle-foreground` and `-icon` pairs (the script lists any that are missing).
4. Component size or spacing: add it under `src/component/` and reference a semantic token. A reference to a primitive fails the build.
5. Run `pnpm --filter @gearlivo/tokens build test`.

CSS variable names come from the token path: `color.muted-foreground` becomes `--muted-foreground`, `type.body.web.size` becomes `--text-body-size`, `layout.page-gutter.*` becomes `--page-gutter`. Tokens with a `web` and a `mobile` child get the web value in `tokens.css` and the mobile value in `native/global.css`. `md`, `lg` and `xl` children are web min-width steps. A role with no `web` child (`mono-xl`) exists in the native outputs only, which is the one allowed difference between the two variable sets (DST-002).

To re-brand, change only `color.brand` and `color.neutral` in `src/primitive/color.json` and, if needed, the semantic aliases (DS-007, DST-008).

## Pinned versions

| Package | Version | Note |
|---|---|---|
| `style-dictionary` | 5.8.0 | The plan named v4. v5 is current (`npm view style-dictionary version`) and reads DTCG natively with `usesDtcg: true`, so Terrazzo was not needed. Used to parse DTCG and resolve aliases and cycles; the emitters are our own because light and dark are two source files |
| `@radix-ui/colors` | 3.0.0 | Hex values are copied into `src/primitive/color.json`; `build.test.ts` swaps in `iris` from this package as the alternate brand ramp |
| Node | 24.15 | Scripts run as TypeScript with `node scripts/build.ts` (type stripping) |

## Decisions where the spec was unclear

- `input` in light is sand step 10 (spec A.5 says step 9), and `ai-border` in dark is violet step 10 (spec says step 9). Reason: with step 9 the pairs `input` on `muted` (2.93:1) and `ai-border` on `ai-subtle` (2.84:1) fail 3:1, and A.5 says the contrast script is authoritative.
- The `neutral` feedback role's solid fill is stored as `color.neutral-fill` and emitted as `--neutral`, because `color.neutral` is the primitive ramp of DS-007. Its `-foreground`, `-subtle` and other tokens are `color.neutral-foreground` and so on.
- DST-083 reference ratios are checked to one decimal place against the measured values. Blue measures 11.26 here against 11.55 in the spec, and violet 11.99 against 12.17, so the test uses the measured values; the script is authoritative.
- Dark block of `tokens.css` holds the colour and elevation variables only, since everything else is the same in both themes.
- Not verified here: that NativeWind 4 reads every variable form in `native/global.css` at runtime (the plan marks this as a spike item for the mobile app), and that every lucide icon name resolves in the pinned lucide export (DS-041 belongs to the packages that depend on lucide).

Run its tests: `pnpm --filter @gearlivo/tokens test`.
