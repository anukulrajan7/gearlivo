# @gearlivo/i18n: How it works

Message catalogues (`locales/<locale>/<prefix>.json`), the i18next factory, the locale resolver, the money and org-date formatters, the pseudo-locale generator, the catalogue check and the Hermes polyfills (ADR-0016).

Imports no other `@gearlivo` package (boundary rule `i18n-imports-no-gearlivo-package`). `ui-web`, `ui-native`, the apps and the workbench import it. `sdk` never does.

## The idea

Think of a phrasebook with one booklet per topic. The app opens the booklets for the screen it is on (`common` and `shl` always, `wsp`, `cat` or `cmd` when a route needs them). If a phrase is missing in Hindi, the reader falls back to the English booklet and tells us once.

```
device / user / org locale
        |
  resolveLocale({ surface, ... })  ->  en-IN | hi-IN  (hi-IN only on field and link surfaces, and only when the draft flag is on)
        |
  createI18n()  ->  loads common + shl, enterRoute(['wsp']) loads more
        |
  t('shl.tab.today', { count })  ->  ICU message  ->  text
```

## Main files

| File | What it does | Requirement |
|---|---|---|
| `locales/en-IN/{common,shl,wsp,cat,cmd}.json` | English copy. Flat dotted keys `<pfx>.<screen>.<element>`, ICU messages | SHL-042, DS-039 |
| `locales/hi-IN/*.json`, `_meta.json` | Hindi DRAFT for field-app and sign-in keys only (`"status": "draft"`) | SHL-059 |
| `src/resolver.ts` | `enabledFor(surface, { hindiEnabled })` (the one place that says which locales a surface may use), `resolveLocale` (user, org, device, `en-IN`; needs `surface`), `offeredLocales`, `localeFallbackChain` | SHL-041, SHL-059 |
| `src/create-i18n.ts` | `createI18n` factory, `enterRoute`, `setLocale`, missing-key report hook (once per key and locale) | SHL-043 |
| `src/format-money.ts` | `formatPaise(bigint, locale)`: integer maths, Indian grouping, Latin digits, `−₹500.00` | DS-030 |
| `src/format-date.ts` | `formatOrgDate(instant, orgTimeZone, style)` and `formatPlainDate` (never the device zone) | DS-031 |
| `src/pseudo.ts` | `en-XA` generator: accents, `[ ]`, at least 40% longer, ICU kept valid | DS-039 |
| `src/catalogue-check.ts`, `scripts/check-catalogues.ts` | Key shape, ICU parse, hi-IN parity and placeholders, used-key list (missing and unused) | SHL-044 |
| `polyfills/hermes.ts` | `Intl.PluralRules` and `Intl.RelativeTimeFormat` with en and hi data, installed only when missing | ADR-0016, spike S-12 |

Decisions worth knowing:

- Keys are flat strings (`keySeparator: false`) because some keys are both a message and a parent (`shl.firstSync` and `shl.firstSync.failed`). Nested JSON cannot hold that.
- `t()` never throws. A key missing in the current locale uses English and is reported through `onMissingKey`. A key missing everywhere returns the key and is reported.
- `hi-IN` is off unless the caller passes `hindiEnabled: true`. Office web is `en-IN` only: `enabledFor('office', ...)` drives both `offeredLocales` and `resolveLocale`, so a Hindi device never opens office web in Hindi.
- Money never touches `Number` or `Intl`, so a total beyond 2^53 stays exact and Hermes needs no `Intl.NumberFormat`.

## Pinned versions

Checked with `npm view` on 2026-12-12.

| Package | Version |
|---|---|
| `i18next` | 27.2.12 |
| `i18next-icu` | 2.7.1 |
| `intl-messageformat` | 12.2.1 |
| `@formatjs/icu-messageformat-parser` | 3.5.23 |
| `@formatjs/intl-pluralrules` | 7.2.1 |
| `@formatjs/intl-relativetimeformat` | 13.0.6 |

## Run

- Tests: `pnpm --filter @gearlivo/i18n test` (runs the date and money tests again under `TZ=UTC` and `TZ=Pacific/Kiritimati`, STD-TEST-32).
- Catalogue check: `pnpm --filter @gearlivo/i18n check:catalogues` (add `-- --used keys.txt` to compare with the keys the code uses).

## Translator brief

- The `hi-IN` files are a machine-assisted DRAFT. They mix English terms into Hindi sentences and need a human translator before the flag is switched on for real users (SHL-059).
- The glossary keeps `laptop`, `serial` and `asset` in English (DS-039, tested with warehouse staff before launch, DS-074).
- Keep ICU placeholders (`{count}`, plural and select blocks) unchanged; `check:catalogues` fails a draft that drops or renames one.

## Not done here

- The key extractor that produces `keys.txt` (`i18next-parser` or the i18next CLI) and `eslint-plugin-i18next`: they belong with the UI packages (T5, T6).
- Translator context (max length, notes) is not stored in the JSON files; the specs hold it.

`package.json` sets `sideEffects` to the polyfill folders only (`./polyfills/*`, `./src/polyfills/*`). Everything else is pure, so a bundler may drop unused i18n code (the recipient link entry has a 150 KB budget, SHL-035), and the Hermes polyfill import is never dropped.
