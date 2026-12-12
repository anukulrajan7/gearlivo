# ADR-0016: Internationalisation and content

- **Status:** Accepted (founder, 2026-10-30). The Hermes `Intl` risks are handled by the polyfills named below; the spike's secondary checks confirm them and do not block acceptance. Launch locale timing follows H-31 (English app at launch; the seven-language goal of H-24 stays).
- **Date:** 2026-10-27
- **PRD drivers:** §3.4 UX rules (Hindi/multilingual output must not change stored contract meaning), §9.4 accessibility, RNT-09 contract terms; plan decision H-8. Spec: [design-system](../../specs/design-system/spec.md) (Appendix G)

## Context

Gearlivo serves independent Indian B2B rental providers. P0 ships an English UI, but Hindi (Devanagari) is a near-term need and users read money and dates that carry contractual meaning. We need:
- stable, human-readable copy keys that specs can cite (`gp.handover.scanTitle`, `common.state.asset.available`);
- ICU MessageFormat for plurals and selects, with no string concatenation;
- money from integer paise shown with Indian digit grouping (₹1,50,000), Latin digits for amounts and serials;
- contractual dates shown in the **organization timezone**, not the device timezone (an "overdue" label must agree on every device);
- 40% text expansion tolerance and Devanagari rendering without clipping;
- the same mechanism on web (React 19 + Vite) and mobile (React Native CLI on Hermes).

Constraints: no machine translation of contract text without operator confirmation (PRD §3.4); copy is code, reviewed in pull requests; bundle size matters on cheap Android phones.

## Options considered

### Option A: i18next + react-i18next with ICU (i18next-icu)

- How it works: i18next holds resources per locale; the `i18next-icu` plugin parses ICU MessageFormat; `react-i18next` provides hooks. Keys are dotted paths. Extraction with `i18next-parser` (or the i18next CLI; verify current tooling) and lint with `eslint-plugin-i18next` (`no-literal-string`). Pseudo-locale via a post-processor or a small generator.
- Pros: works on web and React Native with the same API; large ecosystem; dotted keys match our `<pfx>.<screen>.<element>` format directly; lazy loading by prefix; mature interpolation and fallback handling; easy to unit-test.
- Cons: ICU is a plugin, not native; two layers (i18next + ICU) to configure; runtime message parsing costs a little on low-end devices; extraction tooling is separate.
- Failure mode / what breaks it: Hermes `Intl` gaps (plural rules, `en-IN` number formatting, time zones) on some Android builds; mitigated by polyfills (`intl-pluralrules`, `@formatjs/intl-*`) and the spike's secondary checks.

### Option B: FormatJS / react-intl

- How it works: ICU MessageFormat native; `react-intl` components and hooks; the `formatjs` CLI extracts messages and compiles them; message IDs are explicit or auto-generated.
- Pros: ICU is first class; good extraction and compile pipeline; pseudo-locale (`en-XA`) generation is built into the CLI; strict typing of messages.
- Cons: ID-per-message style fits dotted-key catalogues less naturally; React Native support relies on polyfills for `Intl` and is more manual; fewer React Native examples; heavier if many polyfills are needed.
- Failure mode / what breaks it: missing `Intl` locale data on Hermes causes wrong plurals or number formats unless polyfilled correctly on both OSes.

### Option C: Lingui

- How it works: ICU MessageFormat with a macro/Babel plugin; messages are extracted from source into catalogues, then compiled; message IDs are generated from the source text or set explicitly.
- Pros: very small runtime; good DX with macros; ICU native; compiled catalogues.
- Cons: relies on a Babel/SWC macro in both Vite and Metro (another build step on the NativeWind-sensitive Babel config); source-text IDs fight our rule that keys are stable and cited by specs; smaller community on React Native.
- Failure mode / what breaks it: macro plugin ordering conflicts with NativeWind's Babel preset on mobile.

## Decision

**Option A: i18next + react-i18next + `i18next-icu`.** It gives dotted keys that match the spec convention on both platforms with the least build-tool risk. The Hermes `Intl` risks are the same for all options and are covered by polyfills and the spike.

### Rules

- **Key format:** `<pfx>.<screen>.<element>`; prefix lowercase, element camelCase; shared strings under `common.*`; state labels under `common.state.<group>.<value>`. One JSON file per prefix (`locales/en/common.json`, `gp.json`, …) merged into one resource bundle per locale; `keySeparator` is `.` and namespaces are not used in call sites (the prefix is the first key segment). Keys are never reused for a different meaning; removing a key needs a spec change.
- **Messages:** ICU only. No concatenation. Plurals through `plural`, variants through `select`.
- **Money:** stored as integer paise. `MoneyAmount` splits rupees and paise by integer arithmetic (BigInt-safe), groups the whole part with `Intl.NumberFormat('en-IN')` (numbering system `latn`), and never converts a total to a floating-point number. Qualifier word (Estimated, Billed, Collected) accompanies non-final amounts. If Hermes `Intl` cannot do `en-IN` grouping, a small deterministic grouping function replaces it (spike secondary check).
- **Dates:** the organization has an IANA timezone (default `Asia/Kolkata`) in session context. Contractual instants are formatted with `Intl.DateTimeFormat` and that `timeZone`; calendar dates (rental start and end) have no time and never shift. Date arithmetic and "overdue" boundaries are computed in `packages/domain` in org time, not in UI. Use `Intl` first; add a small date library only if arithmetic needs it (candidate `@date-fns/tz`; verify at implementation). Hermes time-zone support: verify in spike.
- **Digits:** Latin digits for serials, amounts and dates in every locale (`-u-nu-latn`).
- **Devanagari:** Noto Sans Devanagari bundled as the fallback font; line height ≥ 1.5; tested by a visual story. P0 ships `en` only; a `hi` catalogue is P1 (DS-OQ-06). Hindi AI output never replaces stored contract text; the operator confirms (PRD §3.4).
- **Pseudo-localisation in CI:** a generated `en-XA` locale (accented letters, +40% length, `[` `]` markers) renders every Storybook story; a visual test and an overflow check fail on clipped essential text. i18next post-processor `i18next-pseudo` or a small script, whichever the implementation picks; the output must be at least 40% longer.
- **Extraction and lint:** `eslint-plugin-i18next` `no-literal-string` runs on `packages/ui-*` and `apps/*` and fails on user-visible literals. A catalogue check fails when a used key is missing from `en`, when an `en` key is unused, or when an ICU message does not parse. Extraction uses `i18next-parser` (or the i18next CLI) in CI to produce the list of used keys; this is a check, not an auto-writer.
- **Translator context:** every copy table row in a spec carries context, max length and placeholders (template §6.5); the same fields travel as comments in the JSON catalogue.

## Consequences

- What becomes easier:
  - Specs cite keys directly and tests assert on them.
  - Adding Hindi is a catalogue and font task, not a refactor.
  - Pseudo-locale finds layout and hard-coded-string bugs before translation.
  - Money and date display are identical on every device for the same organization.
- What becomes harder:
  - Hermes `Intl` completeness must be checked and polyfilled on both OSes.
  - ICU through a plugin needs its own tests (plural and select per locale).
  - Copy changes are code changes and need review.
- What we must test:
  - design-system DS-030 (money), DS-031 (org timezone), DS-039 (no literals, pseudo-locale), DS-040 (Devanagari, Latin digits).
  - Spike secondary checks: `en-IN` grouping and `timeZone` on Hermes, iOS and Android.
  - PRD §5.2 scenarios unchanged; the "overdue" label must agree across devices in different timezones.
- When we would revisit this:
  - Hermes `Intl` proves unreliable even with polyfills (consider FormatJS polyfill set as the base).
  - We need translator tooling beyond JSON catalogues.
  - A second language ships and message-extraction ergonomics become the bottleneck (Lingui or FormatJS CLI).

## Amendment 2026-10-28: seven launch languages (H-24)

The founder decided on **English + Hindi, Telugu, Tamil, Kannada, Marathi and Bengali** across the whole product ([guardrails §5](../../product/scope-and-guardrails.md#5-languages-h-24-people-use-gearlivo-in-their-own-language)).

| Locale | Script | Font (Noto family) |
|---|---|---|
| `en-IN` | Latin | Inter |
| `hi-IN`, `mr-IN` | Devanagari | Noto Sans Devanagari |
| `te-IN` | Telugu | Noto Sans Telugu |
| `ta-IN` | Tamil | Noto Sans Tamil |
| `kn-IN` | Kannada | Noto Sans Kannada |
| `bn-IN` | Bengali | Noto Sans Bengali |

**Consequences for this ADR:**

- **Font loading:** the font stack loads per-script subsets on demand. The bundle never ships all scripts at once.
- **Line height:** each script gets its own line-height token, because Indic scripts need more vertical room than Latin.
- **Translation workflow:** per-locale ICU message catalogues, with a human translator review step for each.
- **CI checks:** pseudo-localisation, plus a missing-key check across all 7 locales.
- **Plurals and gender:** ICU rules per locale.
- **Digits:** serials, IDs and amounts stay in Latin digits in every locale; money uses `en-IN` grouping.
- **Locale fallback chain:** user preference → org default → `en-IN`.

AI understanding, speech and translation are covered in [ADR-0018](0018-multilingual-ai-speech-and-text.md).

## Amendment 2026-10-30: script-aware typography and shaped PDFs

- **Line height:** a per-script token chosen from the text node's script, not the UI locale: `lh-latin` 1.5, `lh-devanagari` 1.6, `lh-bengali` 1.6, `lh-tamil` 1.6, `lh-telugu` 1.7, `lh-kannada` 1.7, rounded up to 4 px. Fixed-height controls use min-height plus padding (design-system DS-040). This replaces "line height ≥ 1.5".
- **Spacing and case:** no letter-spacing or case transforms on Indic text (DS-059). Real `ta-IN` and `te-IN` snapshot tests.
- **PDFs:** every product PDF is rendered by an engine with complex-script (OpenType) shaping, with subset Noto fonts embedded, text kept extractable, and no network fetch while rendering. A PDF library without shaping is not used for any string that can hold Indic script. Proved by the DST-080 fixtures (DS-060, PTI-028, MKT-018). The engine is chosen in a small ADR after a spike (PTI-OQ-24).

## Implementation note 2026-12-12: flat dotted keys

Catalogues use flat dotted keys (`"shl.firstSync": "..."`) with i18next `keySeparator: false`. Nested JSON cannot hold a key that is both a message and a parent (for example `shl.firstSync` and `shl.firstSync.failed`). The key naming `<pfx>.<screen>.<element>` is unchanged.
