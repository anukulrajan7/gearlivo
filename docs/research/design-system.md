# Research note: design system

- **Date:** 2026-10-27
- **Spec:** [design-system](../specs/design-system/spec.md)
- **Method:** public documentation only. Sources were consulted from their public sites and from background knowledge of them; no employer material was read or used. Library details that could not be re-checked today are marked "verify in spike" in the spec. Re-open each link before the spec moves to Approved (gate H-21).

## Non-overlap verdict: CLEAR

The three questions from [scope-and-guardrails §2.3](../product/scope-and-guardrails.md#23-how-to-check-a-new-idea):

| Question | Answer |
|---|---|
| Could any object exist without a specific asset or rental? | No. The design system holds no business objects. |
| Can people send free-form messages here? | No. `ActionTimeline` has no input; `AISuggestionPanel` has no prompt box; no composite accepts message text. |
| Would it look at home in a generic project or helpdesk tool? | Only the generic primitives would. The composites are rental-specific, and no board, kanban, inbox, bell or chat pattern is exported (lint-enforced, DS-043). |

## What we took from each public source

| Source | URL | Used for |
|---|---|---|
| Twilio Paste design system | https://paste.twilio.design | Composition (compound-component) APIs over prop-heavy components; accessibility-first documentation per component; semantic token naming by role |
| Microsoft Fluent 2 | https://fluent2.microsoft.design | Status and severity iconography paired with text; focus-visible rules; density options (comfortable and dense) |
| Atlassian Design System | https://atlassian.design | Status indicator ("lozenge") guidance: short labels, never colour alone; token tiers; content guidelines (sentence case, verb-led buttons) |
| shadcn/ui documentation | https://ui.shadcn.com | Copy-in component model; CSS-variable theming and variable names; Radix primitives; Form with react-hook-form and zod; Sidebar, Command, Sonner |
| React Native Reusables docs | https://reactnativereusables.com | The RN counterpart to shadcn/ui; NativeWind and `@rn-primitives`; component list (to be verified in the spike) |
| WCAG 2.1 | https://www.w3.org/TR/WCAG21/ | 1.4.3 text contrast 4.5:1; 1.4.11 non-text contrast 3:1; 1.4.1 use of colour; 1.4.4 resize text to 200%; 2.1.1 keyboard; 2.4.7 focus visible; 2.5.5 target size (we exceed it); 4.1.3 status messages |
| WAI-ARIA Authoring Practices | https://www.w3.org/WAI/ARIA/apg/ | Patterns for dialog and alertdialog, table sort headers, grid, combobox, live regions |
| Material Design 3 / Android accessibility | https://m3.material.io and https://developer.android.com/guide/topics/ui/accessibility | 48dp minimum touch target |
| Apple Human Interface Guidelines | https://developer.apple.com/design/human-interface-guidelines | Touch target guidance, accessibility labels, reduce motion |
| Design Tokens Community Group format | https://www.designtokens.org | DTCG JSON: `$value`, `$type`, aliases |
| Radix Primitives | https://www.radix-ui.com/primitives | Accessibility behaviour behind shadcn components |
| Storybook documentation | https://storybook.js.org | Component workbench, accessibility and interaction testing |
| TanStack Router / Table / Virtual | https://tanstack.com | Type-safe routing; headless table in manual mode |
| i18next and ICU MessageFormat | https://www.i18next.com and https://unicode-org.github.io/icu/userguide/format_parse/messages/ | Key-based catalogues; plurals and selects |
| Unicode CLDR / ECMA-402 | https://cldr.unicode.org and https://tc39.es/ecma402/ | `en-IN` number grouping; time zones in `Intl` |
| Tailwind CSS and NativeWind | https://tailwindcss.com and https://www.nativewind.dev | Utility classes on web and React Native; CSS variables |

## Findings that shaped the spec

1. **Colour is never the only signal.** WCAG 1.4.1 and the Atlassian and Fluent guidance agree: pair role colour with an icon and a text label. This is why every vocabulary enum value gets an icon and a label (DS-013, DS-014).
2. **Copy-in beats dependency for a small team.** shadcn and RNR are copied into the repo, which lets us enforce the 8px grid, targets and copy keys (DS-008, DS-035).
3. **RNR has gaps** (data table, command palette, sidebar, date picker, bottom sheet, toast), and its documentation centres on Expo. Both are recorded in the primitive inventory and the spike.
4. **Mobile target size is 48dp** (Material), above WCAG 2.5.5's 44 px; the web minimum of 24px matches WCAG 2.2 target-size minimum, with 44px for primary actions.
5. **Reduced motion** should remove movement, not just slow it; spinners become static icons plus text.
6. **Status messages** (WCAG 4.1.3) are announced without moving focus; hence the polite live region on `StatusChip` (DS-015).
7. **Sorting and filtering belong in the data layer.** TanStack Table's manual mode lets the table remain presentation-only, consistent with the SDK rule in ARCHITECTURE §8 (DS-021).

## Not used

- Any employer design material or internal pattern library.
- Competitor products' private UI. No screenshots or teardown of closed products.
- Board, kanban, comment or inbox patterns from generic work-management tools.

## Open items for the spec author

- Confirm RNR component availability and the NativeWind v4 setup on bare RN CLI (spike).
- Confirm Style Dictionary v4 DTCG support and the Hermes `Intl` behaviour (spike secondary checks).
- Re-verify the URLs above before Approval.
