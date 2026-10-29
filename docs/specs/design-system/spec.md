# Design system — spec

- **Kind:** Full
- **Status:** Draft
- **Approval blocked by:** [ADR-0015 UI stack and tokens](../../architecture/adr/0015-ui-stack-and-tokens.md) and [ADR-0016 i18n and content](../../architecture/adr/0016-i18n-and-content.md) (both Proposed), and the spike [`spikes/rn-reusables-cli/`](../../../spikes/rn-reusables-cli/README.md) (React Native Reusables on bare RN CLI). This spec cannot move to Approved until both ADRs are Accepted and the spike's `RESULT.md` is recorded.
- **Date:** 2026-10-27
- **Amended:** 2026-10-29 (Wave 7, [ux-review](../../strategy/ux-review.md) recommendations 7, 8 and 10): new composites DS-051…DS-056, default palette DS-057/058, Indic typography DS-039/040/059/060, Appendix E.8. Every changed requirement is marked "(amended 2026-10-29, Wave 7)"; every new one carries a tag `v1` or `v1.x` (WAVE-7-DECISIONS #9).
- **PRD IDs owned:** none (cross-cutting; every feature spec consumes this one)
- **PRD IDs contributed:** §3.4 UX rules (status display, one primary action, scan fallback, confirm dangerous, queued/synced/rejected visibility) · §9.4 Accessibility (keyboard-friendly admin flows, readable touch targets, status text independent of colour)
- **§5.2 scenarios tested:** none
- **Research:** [`docs/research/design-system.md`](../../research/design-system.md), non-overlap verdict CLEAR
- **ADRs:** [0015 UI stack and tokens](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed) · [0016 i18n and content](../../architecture/adr/0016-i18n-and-content.md) (Proposed) · [0007 clients and SDK](../../architecture/adr/0007-clients-and-sdk.md) (Accepted)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md) (status contract CMD-014, error codes). Consumed by every other spec.
- **Platforms:** Mobile (RN CLI) / Web admin / External link page / Public pages (new platform letter **P**, 2026-10-29: indexable marketing and free-tool pages, served by a separate bundle that uses tokens and a subset of `ui-web`; never the `/l/` link shell)
- **Prefixes:** requirements `DS-` · tests `DST-` · screens `DS-S` · open questions `DS-OQ-` · copy namespace `common.`
- **Design system version:** this spec defines version `0.1` (Draft). Feature specs record the version they use.

Vocabulary (states, roles, composites, command names): [_vocabulary.md](../_vocabulary.md). Do not invent new enum values; propose them in §5.z.

**How to read this spec.** §1–§9 follow the standard template. The design reference itself (tokens, state map, typography, primitive inventory, composite specs, quality gates, content rules) sits in the appendices because it is large and is the thing other specs link to.

| Appendix | Content |
|---|---|
| [A](#appendix-a-token-pipeline-and-semantic-tokens) | Token pipeline, colour roles, semantic token list |
| [B](#appendix-b-domain-state-mapping) | Domain state mapping (every vocabulary enum value) |
| [C](#appendix-c-typography-spacing-radius-elevation-motion-breakpoints-icons) | Typography, spacing, radius, elevation, motion, breakpoints, icons |
| [D](#appendix-d-primitive-inventory) | Primitive inventory (shadcn, RNR, gaps, substitutes) |
| [E](#appendix-e-composite-specs) | Composite specs (all vocabulary §12 composites, plus the Wave 7 composites in E.8) |
| [F](#appendix-f-quality-gates) | Quality gates (Storybook, axe, contrast, keyboard, visual) |
| [G](#appendix-g-content-and-i18n-rules) | Content and i18n rules |

## 1. Job to be done

An operator reads a screen between two other jobs: a warehouse member at a counter with a laptop in one hand, an owner approving a refund on a laptop at home, a recipient opening a link on a cheap phone. They need to see **what state a thing is in** and **what to do next** without learning a new pattern on every screen.

The design system gives every other spec:
- one set of tokens, so light, dark, brand and contrast are fixed once;
- one mapping from every domain state to a role, icon and label, so "Overdue" looks the same everywhere;
- one set of composites with the same names and slots on web and mobile, so specs say `RecordHeader` and not "a header with a badge";
- a workbench that proves each of these is accessible before a feature uses it.

"Done" for a feature designer: the screen is assembled from this spec's composites with no custom UI. "Done" for the system: every composite state is in Storybook, passes axe and the contrast script, and can be driven by keyboard.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Token pipeline (`packages/tokens`): DTCG source, CSS variables, Tailwind preset, NativeWind config | Brand identity, logo, final primary hue → placeholder until the brand is chosen (DS-OQ-01) |
| Colour roles, typography, spacing, radius, elevation, motion, breakpoints, icons | Marketing site and booking storefront visuals → `booking-storefront` outline |
| Domain state mapping for every vocabulary enum value | The state machines and who may change state → owning feature specs |
| Primitive inventory and gaps (shadcn on web, RNR on mobile) | Choice of libraries → [ADR-0015](../../architecture/adr/0015-ui-stack-and-tokens.md) |
| All composites in vocabulary §12 (purpose, slots, variants, states, a11y) | The screens that use them → feature specs |
| Content and i18n rules; `common.*` copy | Translation catalogue process and tooling → [ADR-0016](../../architecture/adr/0016-i18n-and-content.md) |
| Quality gates and the Storybook workbench | App navigation, sidebar, tab bar, route structure → `app-shell` |
| Accessibility contract (WCAG 2.1 AA) | Data fetching and command status logic → `packages/sdk` (`useCommandStatus`), `commands-and-sync` |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | No. The design system holds no business objects. Composites render typed records that other specs tie to an asset or rental. `ActionTimeline` shows typed events of one record. |
| Can people send free-form messages to each other here? | No. `ActionTimeline` has no input box. No composite accepts free-form message text. Short reason fields exist only as typed form fields (manual scan reason, rejection reason). |
| Would this look at home in a generic project or helpdesk tool? | Individual primitives (button, table) would. The composites are rental-specific (`AssetCard`, `ScanSheet`, `AccessoryChecklist`, `EvidenceGrid`, `ConflictAlternatives`, `DiscrepancyList`). No board, kanban, inbox or bell pattern is built (DS-043). |

| Drift risk | Reshape that keeps it safe |
|---|---|
| `ActionTimeline` grows a comment box | The component API has no input slot; lint and a unit test fail if one is added (DS-020) |
| `DataTable` gets a board or grouped-card view | Only table layout; mobile uses `RecordList`, which is a list, not a board (DS-021) |
| `DiscrepancyList` or `ApprovalBanner` grows a reply thread | They show typed fields and typed resolutions only |
| A bell icon or unread badge appears for notices | No notification-bell or unread-count composite. Notices are outbound email only; delivery state is a `StateBadge` (`delivery_attempt.status`) |
| `AISuggestionPanel` becomes a chat | It shows typed findings with confirm, edit and dismiss. No free-text prompt |

## 3. Roles and permissions

The design system has no business permissions. It renders what the SDK gives it.

| Role | Permissions (`can()` keys) | Cannot |
|---|---|---|
| Developer or designer (not a product role) | Use the workbench; no `can()` keys | n/a |
| `owner` · `operations` · `warehouse` · `technician` | None granted here. Composites receive `can` results from `useCan()` through props | Composites never read a role name. A hidden control is not a permission check; the server checks ([ARCHITECTURE §8](../../architecture/ARCHITECTURE.md#8-client-sdk--packagessdk)) |

Rule for feature specs: when an action is not permitted, either hide it (`hidden`) or show it with `DisabledReason` (`disabled (reason)`), as chosen in the feature's §6.8.


## 4. Requirements (EARS)

UI/UX requirements live here with the same prefix. Each is proven by a test in §7, or marked *verified by design review* with its checklist named (§6.6). Requirements carry PRD references only where they contribute to §3.4 or §9.4; this spec owns no PRD ID.

### 4.1 Tokens, themes, typography and motion

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| DS-001 | `packages/tokens` shall store tokens as DTCG JSON in three tiers (primitive, semantic, component); components shall reference semantic or component tokens only, never primitives. | ubiquitous |  | v1 |
| DS-002 | The token build shall emit, from the same source, (a) CSS variables in shadcn naming, (b) a Tailwind preset, and (c) a NativeWind config with `global.css`, all using identical variable names. | ubiquitous |  | v1 |
| DS-003 | If a semantic token has no value in either theme, or an alias cannot be resolved, then the token build shall fail and name the token. | unwanted |  | v1 |
| DS-004 | While the operating system theme is dark, the apps shall render the dark token set, and shall switch live when the system setting changes, without a reload or restart. | state |  | v1 |
| DS-005 | Every foreground/background token pair declared in `contrast.pairs.json` shall meet WCAG 2.1 AA in both themes: text at least 4.5:1, UI components and focus indicators at least 3:1. | ubiquitous | §9.4 | v1 |
| DS-006 | If a declared pair fails its threshold, or a `*-foreground` token has no declared pair, then CI shall fail and list the pair, the theme and the measured ratio. | unwanted | §9.4 | v1 |
| DS-007 | The brand hue shall exist only as the primitive ramp `color.brand.*` (default: Radix `indigo`, 12 steps) and the neutral ramp `color.neutral.*` (default: Radix `sand`), behind the semantic tokens, so a re-brand (Directions A, B or C of the [UX review](../../strategy/ux-review.md) §6) changes only primitive and semantic alias files and no component source file. The default is Ink + Indigo on Radix Colors v3 (DS-057), pending founder decision D-10. (amended 2026-10-29, Wave 7) | ubiquitous |  | v1 |
| DS-008 | Spacing shall follow an 8px grid; the 4px half-step shall be used only for inline gaps (icon to label, badge internals), enforced by lint. | ubiquitous |  | v1 |
| DS-009 | The apps shall set text in Inter with per-script Noto Sans fallbacks (Devanagari, Telugu, Tamil, Kannada, Bengali), set serials and IDs in JetBrains Mono, and use tabular numerals for money, counts and dates. All fonts shall be self-hosted and bundled: no build output of an app or of the public site shall request a third-party font host. (The prototype loads Inter from the Google Fonts CDN. That is a mock-only exception and shall not be copied into the apps or the public site.) (amended 2026-10-29, Wave 7) | ubiquitous | §9.4 | v1 |
| DS-010 | Application and composite code shall take colour, spacing, radius and type values from tokens only; lint shall reject raw hex/rgb colours. | ubiquitous |  | v1 |
| DS-011 | While the user has reduced motion enabled, the system shall disable non-essential animation: durations resolve to 0, spinners render as a static icon with the text label, and skeletons do not shimmer. | state | §9.4 | v1 |
| DS-012 | Web layouts shall use the breakpoints sm 640 / md 768 / lg 1024 / xl 1280, link pages shall be laid out for 360–480 px first, and mobile shall distinguish compact (< 380dp) from regular; each composite shall document its behaviour at these sizes. | ubiquitous |  | v1 |

### 4.2 Domain state display

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| DS-013 | The state map shall contain exactly one entry (feedback role, lucide icon, English label, copy key) for every enum value in `_vocabulary.md` §3–§11, and no entry for a value that is not in the vocabulary. | ubiquitous |  | v1 |
| DS-014 | StateBadge and StatusChip shall always show an icon and a text label together; state shall never be conveyed by colour alone. | ubiquitous | §3.4 | v1 |
| DS-015 | When the value shown by a StatusChip changes, the system shall announce the new label in a polite live region without moving focus. | event | §3.4 | v1 |
| DS-016 | StatusChip shall show exactly the four CMD-014 statuses with the labels in vocabulary §6, taking the pending verb and the rejection reason as inputs. | ubiquitous | §3.4 | v1 |
| DS-017 | While a record has a queued command, RecordHeader shall show the last server-confirmed StateBadge plus a queued marker, and shall not show the intended result as current state. | state | §3.4 | v1 |
| DS-018 | If StateBadge receives a value with no mapping, then it shall render the neutral "Unknown status" badge, report a development error and not throw. | unwanted |  | v1 |

### 4.3 Composites

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| DS-019 | Each composite in vocabulary §12 shall exist for its platform(s) with identical name and slot names on web and mobile, and shall have a story for every variant and state listed in its composite spec. | ubiquitous |  | v1 |
| DS-020 | ActionTimeline shall be a read-only, chronological log of typed events and shall provide no text input, composer or reply slot. | ubiquitous |  | v1 |
| DS-021 | DataTable shall run in manual mode: sort, filter and pagination state is emitted as query parameters for SQL/server execution; it shall not sort or filter rows in JavaScript, and shall offer no board or kanban layout. | ubiquitous |  | v1 |
| DS-022 | DataTable sortable headers shall be buttons exposing `aria-sort`, rows shall be reachable by keyboard, and a change of sort shall be announced. | ubiquitous |  | v1 |
| DS-023 | AISuggestionPanel shall be visually and structurally separate from human findings, shall carry the heading "AI suggestion: needs your review", and shall offer only explicit human actions (confirm, edit, dismiss); it shall never apply a change by itself. | ubiquitous |  | v1.x |
| DS-024 | SignaturePad shall offer a typed-name alternative that yields the same output shape as a drawn signature (method, signer name), reachable without pointer input. | ubiquitous |  | v1 |
| DS-025 | When a scan result is received, ScanSheet and ScanField shall give feedback by text, and also by haptic (mobile) and sound where enabled; text shall always be present. | event |  | v1 |
| DS-026 | ScanSheet and ScanField shall provide manual serial entry or selection at all times, and a manual entry shall require a reason. | ubiquitous | §3.4 | v1 |
| DS-027 | PrimaryActionBar shall render at most one primary action; further actions render as secondary or in an overflow. | ubiquitous | §3.4 | v1 |
| DS-028 | While an action is unavailable, DisabledReason shall show the reason as visible text next to the action and link it with `aria-describedby` (web) or `accessibilityHint` (mobile); a tooltip alone is not acceptable. | state | §3.4 | v1 |
| DS-029 | When a dangerous action is triggered, ConfirmDangerous shall state the consequence, label its confirm button with the action (not "OK"), and put initial focus on Cancel. | event | §3.4 | v1 |
| DS-030 | MoneyAmount shall render integer paise with en-IN grouping, Latin digits and tabular numerals, without floating-point arithmetic, with an optional qualifier (`estimated`, `billed`, `collected`) and a spoken label that reads the full amount. | ubiquitous |  | v1 |
| DS-031 | OrgDate and DateRangeField shall interpret and display contractual dates in the organization timezone, not the device timezone, and DateRangeField shall accept typed entry as well as a calendar. | ubiquitous |  | v1 |
| DS-032 | EvidenceGrid and EvidenceUploader shall show the `evidence.status` StateBadge on every item, and offer a recovery action (retry or re-capture) for `integrity_failed`, `invalid_media` and `upload_expired`. | ubiquitous |  | v1 |
| DS-033 | LinkPageShell shall render a single-column page for 360–480 px with no application navigation, and shall show a neutral page with no data when the link is invalid (`LINK_INVALID`). | ubiquitous |  | v1 |
| DS-034 | While the device is offline, OfflineBanner shall be visible with the commands-and-sync copy, and online-only actions shall show DisabledReason "Needs connection". | state | §3.4 | v1 |

### 4.4 Accessibility, content and quality gates

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| DS-035 | Interactive elements shall meet minimum target sizes: at least 48dp on mobile; at least 24px on web, and 44px for primary actions. | ubiquitous | §9.4 | v1 |
| DS-036 | Every interactive composite shall be fully operable by keyboard (web) with a visible focus indicator of at least 3:1 contrast and a documented key map. | ubiquitous | §9.4 | v1 |
| DS-037 | Every story shall pass axe with zero serious or critical violations in light and dark. | ubiquitous | §9.4 | v1 |
| DS-038 | Composites shall remain usable, without clipping or loss of function, at 200% text scale (web zoom, mobile font scale). | ubiquitous | §9.4 | v1 |
| DS-039 | Composites shall contain no user-visible string literals; all text shall come from copy keys. The pseudo-locale build (+40% length) shall show no clipped essential text, and CI shall also take visual snapshots of the ten busiest screens (Appendix F.1) in the real `ta-IN` and `te-IN` locales, because Tamil and Telugu are among the longest and tallest of the seven scripts and +40% is not enough. (amended 2026-10-29, Wave 7) | ubiquitous |  | v1 |
| DS-040 | Composites shall render every supported script without clipping, using the per-script line-height tokens of Appendix C.1 (Latin 1.5, Devanagari and Bengali 1.6, Tamil 1.6, Telugu and Kannada 1.7). The token shall be chosen from the script of the text, not from the UI locale. Row, cell, input, badge and tab heights shall grow with the text (a minimum height, never a fixed height). Indic text shall carry no letter-spacing and no case transform (DS-059). Serials and amounts keep Latin digits. (amended 2026-10-29, Wave 7) | ubiquitous | §9.4 | v1.x |
| DS-041 | Icons shall come from lucide / lucide-react-native only; decorative icons shall be hidden from assistive technology, and every status icon shall have an adjacent text label. | ubiquitous | §9.4 | v1 |
| DS-042 | Each composite state shall have a visual baseline in light and dark, at compact and regular (mobile) and at sm to xl (web). | ubiquitous |  | v1 |
| DS-043 | The design system shall export no board, kanban, comment-input, inbox, notification-bell or chat component. The only exception is the scoped one in DS-048. | ubiquitous |  | v1 |
| DS-044 | Form errors shall be associated with their fields (`aria-invalid` and `aria-describedby` on web; error text plus `accessibilityLabel` on mobile), and a failed submit shall move focus to an error summary. | ubiquitous | §9.4 | v1 |
| DS-045 | Composites shall be presentational: they accept view-model props and shall not import `packages/sdk` or `packages/db`, or call `fetch`. | ubiquitous |  | v1 |

### 4.5 Inventory and spike gate

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| DS-046 | The primitive inventory (Appendix D) shall list, for every primitive, the shadcn component, the RNR component, any gap and a named substitute. *Verified by design review: DS review checklist R-2 (inventory completeness).* | ubiquitous |  | v1 |
| DS-047 | Every library fact marked "verify in spike" shall be resolved in `spikes/rn-reusables-cli/RESULT.md` before this spec is Approved. *Verified by design review: DS review checklist R-3 (spike gate).* | ubiquitous |  | v1 |

### 4.6 Wave 5 additions

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| DS-048 | The overlap lint of DS-043 shall allow exactly two exports, `MessageList` and `MessageDraft`, and only when imported from a screen of the [rental-messaging](../rental-messaging/spec.md) spec (H-23). The lint shall fail the build if either is imported by any other spec's screen, if either is exported from the shared composite index without the `rental-messaging` scope tag, or if the IP gate for rental-messaging is not marked passed. Both stay bound to one subject, with no inbox, no cross-subject list, no staff-to-staff mode and no notification bell. The copy lint warning on "thread", "chat", "reply" and "inbox" stays on everywhere else. | unwanted | H-23, guardrails §2.4 | later (IP-gated) |
| DS-049 | The design system shall provide the composites `TranscriptView`, `AudioPlayer`, `UsageMeter`, `WizardSteps`, `FileDropzone`, `FieldDiff`, `OtpInput` and `WeekHoursEditor`, each with purpose, slots, accessibility contract and using specs as given in Appendix E.7. `TranscriptView` shall have no input, composer or reply slot (DS-020 applies). `OtpInput` shall use `autocomplete="one-time-code"` and a live-region error (DS-044). `UsageMeter` shall never convey the 80% warning by colour alone (DS-014). Wave 7: `UsageMeter`, `WizardSteps` and `FileDropzone` gain the extensions in DS-053 and DS-054. (amended 2026-10-29, Wave 7) | ubiquitous | AVR, ONB, SA, WSP | v1 |
| DS-050 | The design system shall provide a `StateBadge` group `homeSeverity` (`attention`, `warning`, `info`; icon and text, DS-014), a web `RecordList` variant `inline` (at most 8 rows in a `Card`, same slots as the mobile list), and the `CountTile` slots `.Caption` and a `derived` marker variant, as specified in Appendix E.7 and Appendix B. | ubiquitous | RPT-02 | v1 |
| DS-051 | The design system shall provide the eleven composites `PlanBanner`, `UpgradeSheet`, `PlanCard`, `PlanCompare`, `BillingSummary`, `GstinField`, `ConsentNotice`, `MarketingShell`, `PublicToolShell`, `HandoffCard` and `LocaleSwitcher`, each with purpose, slots, accessibility contract, tag and using specs as given in Appendix E.8, and shall add the platform letter **P** (public pages). Names and slot names are identical on every platform that lists the composite (DS-019). `PlanCompare` shall be a static table, not a `DataTable` (no query state). `MarketingShell` shall be indexable and separate from `LinkPageShell`, which stays `noindex` (DS-033). `PublicToolShell` shall render `.Result` before any `.Capture`, and `HandoffCard` shall render only after a result exists. `UpgradeSheet` shall always offer "Not now". `ConsentNotice` shall never be pre-ticked and never block a free result. `v1` for the billing and trial composites, `MarketingShell` and `PlanCompare`; `v1.x` for `PublicToolShell`, `HandoffCard` and `LocaleSwitcher` (tag per composite in E.8). | ubiquitous | UX review §5 | v1 |
| DS-052 | If `PlanBanner` or `UpgradeSheet` is imported, directly or through a layout, by a screen that is not on the allowlist `plan-surface.allowlist.json` (Home, Settings → Plan and billing, import review, new-rental entry, invite entry), or by any screen on the denylist `plan-surface.denylist.json` (rental-golden-path GP-S07, GP-S08, GP-S09, GP-S11, GP-S12; evidence-video-ai EVD-S01, EVD-S02, EVD-S03; smart-actions SA-S02 while executing; the Unsynced changes and outbox screen; every `/l/` link page), or is rendered inside `ConfirmDangerous`, or is rendered with an audience other than `owner`, then the lint shall fail the build and name the file. The denylist wins over the allowlist. A `warehouse` or `technician` user shall at most see the plain text `common.plan.askOwner` in a `DisabledReason` on an entry-point screen, never a plan composite. The same pattern as DS-048. `v1`. | unwanted | UX review §3.3 | v1 |
| DS-053 | `UsageMeter` shall support the billing rows assets, users, AI runs and storage: a `.Unit` slot (count, runs or bytes, formatted with Latin digits), a `.Reset` slot (period end as `OrgDate`), the variants `normal` · `warning` (from 80%) · `exceeded` · `unlimited`, and a `compact` size for lists. The 80% warning shall be icon and text, never colour alone (DS-014). At 100% it shall show `DisabledReason`-style text, not only a full bar. `v1`. | ubiquitous | UX review §5 | v1 |
| DS-054 | `WizardSteps` shall take the step count from data (a merged or skipped step lowers N and the announcement "Step n of N: name" follows), and shall add a `compact` variant (current step name plus a text progress, the list in a disclosure) for widths below `md`, for mobile widths and for public pages. `FileDropzone` shall take `accept` (extensions and the plain-language list), `maxBytes` and `maxRows` hints, shall show them as text before any file is chosen, shall keep the button as the primary path, shall hide the drop target on touch devices, and shall work at 320 px and on public pages. `v1`. | ubiquitous | UX review §5, ONB | v1 |
| DS-055 | `PriceBreakdown` shall add a variant `gst`: `.Taxable`, then either `.Cgst` and `.Sgst` or `.Igst` (never both sets), then `.Total`, each as `MoneyAmount` in integer paise, with the rate as a percentage label and an optional `.Note`. The composite shall display figures it is given and shall do no tax arithmetic (the server, or the quote calculator's shared domain function, computes them); a development error is logged if the displayed parts do not sum to the total. `v1`. | ubiquitous | UX review §5, FIN-11 | v1 |
| DS-056 | `OfflineBanner` shall add a variant `compact` for mobile: one short message (`common.offline.bannerCompact`) of at most two lines at 360dp in every shipped locale at 100% font scale, plus a "What works?" disclosure toggle (`aria-expanded` / `accessibilityState.expanded`, target at least 48dp) that reveals the full `common.offline.banner` text. The banner shall announce once per connectivity transition, not on toggle. At 200% font scale it may wrap further, but the toggle and the work below it stay reachable. The `app` and `inline` variants are unchanged on web. `v1`. | state | UX review §4.2 | v1 |
| DS-057 | The default palette shall be **Ink + Indigo on Radix Colors v3** (Appendix A.5): sand neutrals, `primary` = ink (sand step 12), indigo only for focus ring, links, the selected-navigation marker, charts and the marketing hero band, and never for state. Status colours shall be `grass` (success), `amber` (warning), `tomato` (danger), `blue` (info) and `violet` (AI). A solid status fill that carries white text shall use **step 11**; step 9 shall not carry text on `grass` or `tomato`, and amber shall use step 9 with amber step 12 text in both themes. A disabled primary action shall use the `muted` fill and `muted-foreground` text and shall be paired with `DisabledReason` text (DS-028), so it is clearly different from an enabled one. This is a default pending founder decision D-10 (DS-OQ-01); Directions B and C remain documented alternatives. `v1`. | ubiquitous | UX review §6 | v1 |
| DS-058 | `contrast.pairs.json` shall include, in addition to the pairs generated by DS-005, the pairs listed as "added 2026-10-29" in Appendix A.6, in light and dark, and CI shall fail (DS-006) if any is missing or below its threshold. A negative fixture with `grass` step 9 under white text shall fail. `v1`. | ubiquitous | §9.4 | v1 |
| DS-059 | If a text element that renders a copy key carries `letter-spacing` (`tracking-*`), an uppercase, lowercase or capitalise transform, or small caps, then the lint shall fail the build, unless the element is marked `data-latin-only` (serials, IDs, codes). The runtime shall force `letter-spacing: 0` and `text-transform: none` on any text whose script is Devanagari, Bengali, Tamil, Telugu or Kannada. Tight tracking (−1%) is allowed only on Latin text at 24 px and above. `v1`. | unwanted | UX review §4.5 | v1 |
| DS-060 | Every PDF the product renders (labels, quotes, contracts, invoices, reports) shall be produced by an engine that performs complex-script shaping (for example HTML printed by a headless browser engine), with the per-script fonts of Appendix C.1 embedded and no network fetch at render time. A PDF library without a shaping stage shall not be used for any string that can contain Indic script. Each owning spec shall prove its PDF with the script fixtures of DST-080. `v1` for the engine choice; the per-script fixtures run for every locale that has shipped (English-only at launch). | ubiquitous | UX review §4.5, H-24 | v1 |

## 5. Commands

This spec defines no commands. Composites render command status; they do not issue commands. Command logic lives in `packages/sdk` and the owning feature spec.

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| none | n/a | n/a | n/a | n/a | n/a |

### 5.x Registry additions (for the integrator)

None for commands, error codes or permissions (Wave 7, 2026-10-29: still none; the Wave 7 composites issue no commands, DS-045). New copy keys are listed in §6.5; new lint rules are DS-052, DS-059 and the font-host and PDF-library checks of Appendix F.

Copy keys for the existing error codes (`cmd.error.<code>`) are owned by commands-and-sync; this spec only requires that `StatusChip` and `ErrorState` accept them as props.

### 5.y Design-system requests

This is the design system. Requests from feature specs arrive here. Known open requests: none. Feature specs use the composites in Appendix E first and raise gaps in their own §5.y.

### 5.z Cross-spec asks

| # | Ask | To | Why |
|---|---|---|---|
| 1 | Add the code identifier `awaiting_acknowledgement` for the derived label "awaiting acknowledgement" | `_vocabulary.md` §3 | The state map needs a key without spaces. Appendix B uses `awaitingAcknowledgement` for the copy key. |
| 2 | Add `packages/ui-web`, `packages/ui-native` (composites, presentational only), `packages/i18n` (catalogues, formatters) and `apps/workbench` (Storybook) to the monorepo diagram and dependency rules. UI packages may import `tokens` and `contracts` types only; never `sdk` or `db` (DS-045) | ARCHITECTURE §3 | The tree today lists `tokens` only. |
| 3 | State in CMD §6 that the status chip is a **design-system composite** (`StatusChip`), fed by an SDK hook (`useCommandStatus`), not an SDK component | commands-and-sync | Keeps SDK free of UI, as ADR-0007 requires. |
| 4 | Each command type in the CMD registry carries a `pendingVerb` copy key (for "Reserving…" vs "Saving…") | commands-and-sync §5.1 | `StatusChip` needs the verb as input (DS-016). |
| 5 | Confirm that "on-device signature with typed name" in GP-016 means a drawn signature plus a typed signer name, and that the typed-name alternative (DS-024) is an equal method with output `{method: 'drawn' \| 'typed', name}` | rental-golden-path | `SignaturePad` output shape. |
| 6 | Organization timezone (`organization.timezone`, IANA) must be available to the client as session context. Default `Asia/Kolkata` | workspace-and-team | `OrgDate` and `DateRangeField` use it (DS-031). |
| 7 | Feature specs that need the "Unknown status" fallback copy use `common.state.unknown` | all feature specs | See DS-018. |
| 8 | Add the 11 Wave 7 composites (DS-051) to the composite list, and the platform letter P (public pages) to the platform list | `_vocabulary.md` §12, PLAN §3, README | The inventory now has 35 + 11 composites |
| 9 | Amend the stack ADRs: ADR-0015 for the Radix Colors v3 palette (Ink + Indigo default, D-10) and the solid-fill step-11 rule; ADR-0016 for per-script line-height tokens, no letter-spacing on Indic text, real `ta-IN`/`te-IN` snapshots and shaped PDF rendering (DS-060) | ADR-0015, ADR-0016 | The ADRs still name Tailwind slate and a teal placeholder, and say nothing about PDF shaping |
| 10 | Use `PlanBanner`, `UpgradeSheet`, `PlanCard`, `PlanCompare`, `BillingSummary`, `GstinField`, `LocaleSwitcher` and `UsageMeter` for billing and trial; use `MarketingShell`, `PublicToolShell`, `HandoffCard`, `ConsentNotice` for the public site; add each billing screen to `plan-surface.allowlist.json` (DS-052) | the new plans-and-subscription (SUB), marketing-and-free-tools (MKT) and legal (LGL) specs | They are the only consumers of E.8 |
| 11 | Every spec that renders a PDF (asset-catalog labels CAT-026, rental-golden-path contract GP-035, rental-finance invoices and quotes) shall cite DS-060 and prove it with the script fixtures of DST-080 | asset-catalog, rental-golden-path, rental-finance | Shaping is a rendering-engine property, not a copy property |
| 12 | The prototype (`docs/prototype/index.html`) loads Inter from the Google Fonts CDN. Per the prototype README, fix it in the prototype when the specs change (this spec does not edit it) | integrator | Spec clarification only: DS-009 and C.1 already say fonts are self-hosted |

## 6. UI/UX

This spec **is** the UI foundation. The "screens" are workbench pages (Storybook docs pages) used by developers and designers. They are not product screens, so most state columns are `n/a`. Product screens in other specs follow the [app-shell](../app-shell/spec.md) navigation (planned, not yet written).

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| DS-S01 | Tokens and colour | W (M mirror) | Workbench `/tokens` | developer, designer | Switch theme to check a pair | Workbench sidebar | DS-001, DS-002, DS-003, DS-004, DS-005, DS-006, DS-007, DS-010, DS-057, DS-058 |
| DS-S02 | Domain state map | W (M mirror) | Workbench `/states` | developer, designer | Filter by vocabulary group | Workbench sidebar | DS-013, DS-014, DS-018, DS-041 |
| DS-S03 | Typography, spacing and motion | W (M mirror) | Workbench `/foundations` | developer, designer | Toggle reduced motion and pseudo-locale | Workbench sidebar | DS-008, DS-009, DS-011, DS-012, DS-040, DS-039, DS-059, DS-060 |
| DS-S04 | Primitives gallery and inventory | W, M | Workbench `/primitives` | developer, designer | Open a primitive story | Workbench sidebar | DS-046, DS-035, DS-044, DS-047 |
| DS-S05 | Status and feedback composites | W, M, L | Workbench `/feedback` | developer, designer | Trigger a status change | Workbench sidebar | DS-015, DS-016, DS-028, DS-029, DS-034, DS-017, DS-056 |
| DS-S06 | Record and layout composites | W, M | Workbench `/records` | developer, designer | Sort a table | Workbench sidebar | DS-021, DS-022, DS-027, DS-012, DS-019 |
| DS-S07 | Capture composites | M, W | Workbench `/capture` | developer, designer | Simulate a scan | Workbench sidebar | DS-025, DS-026, DS-024, DS-032 |
| DS-S08 | AI, history and exceptions | W, M | Workbench `/review` | developer, designer | Confirm or dismiss a suggestion | Workbench sidebar | DS-023, DS-020, DS-043 |
| DS-S09 | Money and dates | W, M | Workbench `/money-dates` | developer, designer | Change device and org timezone | Workbench sidebar | DS-030, DS-031, DS-055 |
| DS-S10 | Link page kit | L | Workbench `/link` | developer, designer | Walk the OTP step | Workbench sidebar | DS-033 |
| DS-S11 | Quality dashboard | W | Workbench `/quality` | developer, designer | Open a failing check | Workbench sidebar, CI summary | DS-037, DS-036, DS-042, DS-038, DS-045, DS-052 |
| DS-S12 | Plan, billing and public-page composites | W, M, P | Workbench `/plans` | developer, designer | Switch a plan state | Workbench sidebar | DS-051, DS-052, DS-053, DS-054, DS-055 |

### 6.2 Per-screen spec

All workbench pages: **Purpose:** developer tooling. They do not answer the five operator questions; they guarantee that every product screen can answer them consistently (current state, custodian, next action, impact, history). **Data:** static stories and generated token JSON; no SDK queries, no commands. **Dangerous actions:** none.

| Screen | Content priority (most important first) | Layout (web) | Layout (mobile / link) | Actions |
|---|---|---|---|---|
| DS-S01 | 1 semantic colour swatches in light and dark side by side; 2 contrast matrix of every declared pair with ratio and pass/fail; 3 primitive ramps; 4 DTCG source link | Two-column swatch grid, matrix table below | On-device story list, one theme at a time | Primary: switch theme. Secondary: copy token name |
| DS-S02 | 1 the full state map grouped by vocabulary table; 2 a grayscale toggle; 3 the "Unknown status" fallback | Grouped table, 4 columns (role, icon, label, copy key) | Grouped `RecordList` | Primary: filter by group |
| DS-S03 | 1 type scale; 2 spacing and radius ruler; 3 elevation; 4 motion demos with reduced-motion switch; 5 pseudo-locale and per-script line-height samples (Devanagari, Bengali, Tamil, Telugu, Kannada) with the no-letter-spacing rule | Stacked sections | Stacked sections | Primary: toggle reduced motion |
| DS-S04 | 1 primitive inventory table with gap and substitute; 2 live primitive samples; 3 form error pattern | Table + sample grid | Sample list | Primary: open story |
| DS-S05 | 1 `StatusChip` (4 statuses), `StateBadge`; 2 `OfflineBanner` (`app`, `inline`, `compact`), `StaleLabel`; 3 `EmptyState`, `ErrorState`, `LoadingSkeleton`; 4 `DisabledReason`, `ConfirmDangerous` | Story canvas with controls | Same, on device | Primary: trigger status change |
| DS-S06 | 1 `RecordHeader` + `DetailLayout`; 2 `PrimaryActionBar`; 3 `AssetCard`, `CountTile`; 4 `DataTable` (web), `RecordList` (mobile) | Canvas at xl, lg, md, sm | Compact and regular | Primary: sort |
| DS-S07 | 1 `ScanField` / `ScanSheet`; 2 `AccessoryChecklist`; 3 `EvidenceCapture`, `EvidenceUploader`, `EvidenceGrid`; 4 `SignaturePad` | Canvas + scanner simulator | Camera-less simulator | Primary: simulate scan |
| DS-S08 | 1 `AISuggestionPanel` beside a human findings list; 2 `AIProposalCard`; 3 `ActionTimeline`; 4 `DiscrepancyList`, `ApprovalBanner`, `ConflictAlternatives` | Canvas | Canvas | Primary: confirm or dismiss |
| DS-S09 | 1 `MoneyAmount` table of paise inputs; 2 `PriceBreakdown` (default and `gst`); 3 `OrgDate` with device and org timezone selectors; 4 `DateRangeField` | Canvas + selectors | Same | Primary: change timezone |
| DS-S10 | 1 `LinkPageShell` at 360, 414, 480 px; 2 `OtpStep` (idle, error, resend wait); 3 invalid-link neutral page | Narrow frame on desktop | n/a | Primary: walk OTP |
| DS-S11 | 1 contrast results; 2 axe results; 3 keyboard-path results; 4 visual diff status | Table of CI checks | n/a | Primary: open failing story |
| DS-S12 | 1 `PlanBanner` (four variants) and `UpgradeSheet` with the plan-surface lint result; 2 `UsageMeter` rows (assets, users, AI runs, storage); 3 `PlanCard`, `PlanCompare`, `BillingSummary`; 4 `GstinField`, `ConsentNotice`; 5 `MarketingShell`, `PublicToolShell`, `HandoffCard`, `LocaleSwitcher`; 6 `WizardSteps` and `FileDropzone` (compact and public) | Canvas with plan-state control | Same on device (W and M composites); P composites in a browser frame | Primary: switch plan state |

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| DS-S01 swatches and matrix | `Table`, `Tabs` | `Text`, `Card` (RNR) | none (docs only) | Generated from `packages/tokens` |
| DS-S02 state table | `Table`, `Badge` | `RecordList` over `Card` | `StateBadge` | One row per vocabulary value |
| DS-S03 samples | `Switch`, `Card` | `Switch`, `Card` | `StatusChip` (motion demo) | Reduced-motion switch emulates the OS setting |
| DS-S04 inventory | `Table`, `Tabs`, `Form` | `Tabs`, `Input` | none | Inventory is Appendix D, rendered |
| DS-S05 feedback | `Alert`, `Dialog`/`AlertDialog`, `Skeleton`, `Sonner` | `Alert`, `AlertDialog`, `Skeleton` | `StatusChip`, `StateBadge`, `OfflineBanner`, `StaleLabel`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `DisabledReason`, `ConfirmDangerous` | Toast is not used for essential state |
| DS-S06 records | `Table` + TanStack Table, `Card`, `Button` | FlashList, `Card`, `Button` | `RecordHeader`, `DetailLayout`, `PrimaryActionBar`, `AssetCard`, `CountTile`, `DataTable`, `RecordList` | Server/SQL sort and filter |
| DS-S07 capture | `Input`, `Checkbox`, `Dialog` | `Input`, `Checkbox`, bottom sheet substitute, vision-camera | `ScanField`, `ScanSheet`, `AccessoryChecklist`, `EvidenceCapture`, `EvidenceUploader`, `EvidenceGrid`, `SignaturePad` | Camera is a platform module, not an RNR component |
| DS-S08 review | `Card`, `Alert`, `Button` | `Card`, `Alert`, `Button` | `AISuggestionPanel`, `AIProposalCard`, `ActionTimeline`, `DiscrepancyList`, `ApprovalBanner`, `ConflictAlternatives` | No input slot on `ActionTimeline` |
| DS-S09 money/dates | `Calendar` + `Popover`, `Input` | native date picker substitute, `Input` | `MoneyAmount`, `PriceBreakdown`, `OrgDate`, `DateRangeField` | Typed entry always available |
| DS-S10 link kit | `Card`, `InputOTP` | n/a (link pages are web) | `LinkPageShell`, `OtpStep` | `InputOTP` is the shadcn component built on `input-otp` |
| DS-S11 quality | `Table`, `Badge` | n/a | `StateBadge` (pass/fail) | Uses `success`/`danger` roles |
| DS-S12 plans and public | `Alert`, `Dialog`, `Card`, `Table`, `Input`, `Checkbox`, `Progress`, `Select` | `Alert`, bottom sheet substitute, `Card`, `Input`, `Checkbox`, `Progress` | `PlanBanner`, `UpgradeSheet`, `PlanCard`, `PlanCompare`, `BillingSummary`, `GstinField`, `ConsentNotice`, `MarketingShell`, `PublicToolShell`, `HandoffCard`, `LocaleSwitcher`, `UsageMeter`, `WizardSteps`, `FileDropzone`, `PriceBreakdown` | P composites have no mobile build; the lint (DS-052) runs on the stories |

### 6.4 States matrix

Workbench pages are static. `n/a` means the state does not exist for the page. The states each *composite* must support are in Appendix E.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| DS-S01 | `common.loading.label` while JSON loads | n/a | `common.empty.filtered.title` | swatches + matrix | n/a | works (static) | n/a | n/a | n/a | n/a | n/a | n/a | n/a | `common.error.title` if token JSON missing |
| DS-S02 | n/a | n/a | `common.empty.filtered.title` | grouped table | n/a | works | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| DS-S03 | n/a | n/a | n/a | sections | n/a | works | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| DS-S04 | n/a | n/a | `common.empty.filtered.title` | inventory + samples | n/a | works | n/a | n/a | n/a | n/a | n/a | n/a | disabled primitive samples show `common.disabled.noPermission` | n/a |
| DS-S05 | skeleton demo | empty demo | filtered demo | demos | `common.stale.lastUpdated` demo | `common.offline.banner` demo | `common.state.command.pending` | `common.state.command.queued` | `common.state.command.synced` | `common.state.command.rejected` | n/a | n/a | `common.offline.needsConnection` | `common.error.title` demo |
| DS-S06 | skeleton demo | empty demo | `common.empty.filtered.title` | sample rows | stale demo | banner demo | n/a | queued marker demo | n/a | n/a | n/a | n/a | `common.disabled.noPermission` | `common.error.title` |
| DS-S07 | n/a | n/a | n/a | simulators | n/a | `captured` evidence demo | `uploading` demo | n/a | `stored` demo | `integrity_failed` demo | n/a | n/a | `common.scan.cameraDenied` | n/a |
| DS-S08 | n/a | `common.timeline.empty` | n/a | samples | n/a | n/a | n/a | n/a | n/a | n/a | `common.conflict.alternativesTitle` | n/a | n/a | n/a |
| DS-S09 | n/a | n/a | n/a | tables | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | `common.date.endBeforeStart` demo |
| DS-S10 | n/a | n/a | n/a | frames | n/a | `common.offline.banner` | `common.state.command.pending` | n/a | n/a | `common.otp.invalid` | n/a | n/a | `common.otp.resendWait` | `common.link.invalidTitle` |
| DS-S11 | `common.loading.label` | n/a | n/a | results | build time shown | works from last build | n/a | n/a | n/a | failing check listed | n/a | n/a | n/a | `common.error.title` |
| DS-S12 | skeleton demo | `common.plan.noPlanYet` demo | n/a | demos of every plan state | n/a | `compact` offline demo | `common.state.command.pending` | n/a | n/a | `common.plan.limitReached` demo | n/a | `common.plan.askOwner` shown to field roles | UpgradeSheet primary disabled while price loads: `common.plan.priceLoading` | `common.error.title` demo |

### 6.5 Copy

Namespace `common.*`. Keys follow `<pfx>.<screen>.<element>`; for `common`, the screen segment is the *component or concept*. Rules from [Appendix G](#appendix-g-content-and-i18n-rules) apply.

**State labels.** `common.state.<group>.<value>` has 149 keys, one for every vocabulary enum value. They are listed with their English text in [Appendix B](#appendix-b-domain-state-mapping) and are part of this table by reference. Plus:

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `common.state.unknown` | Unknown status | Fallback badge when a value has no mapping | 20 | none |
| `common.action.save` | Save | Button | 12 | none |
| `common.action.cancel` | Cancel | Button; also default focus in dangerous dialogs | 12 | none |
| `common.action.confirm` | Confirm | Generic confirm; dangerous actions use their own verb | 12 | none |
| `common.action.retry` | Retry | After a failed upload or load | 12 | none |
| `common.action.discard` | Discard | Rejected command or draft | 12 | none |
| `common.action.edit` | Edit | Button | 12 | none |
| `common.action.close` | Close | Dialog and sheet close | 12 | none |
| `common.action.back` | Back | Navigation | 12 | none |
| `common.action.next` | Next | Wizard step | 12 | none |
| `common.action.done` | Done | End of a flow | 12 | none |
| `common.action.remove` | Remove | List item removal | 12 | none |
| `common.action.viewAll` | View all | Link | 16 | none |
| `common.loading.label` | Loading | Screen-reader label of skeletons and spinners | 16 | none |
| `common.error.title` | Something went wrong | `ErrorState` heading | 32 | none |
| `common.error.body` | Try again. If it keeps happening, contact support. | `ErrorState` body | 80 | none |
| `common.empty.filtered.title` | No matches | Filtered empty state | 24 | none |
| `common.empty.filtered.body` | Try changing or clearing the filters. | | 60 | none |
| `common.empty.filtered.clear` | Clear filters | | 20 | none |
| `common.offline.banner` | Offline: you can scan, hand over and inspect. Reservations, approvals and payments need connection. | Same text as the commands-and-sync banner | 110 | none |
| `common.offline.bannerCompact` | Offline. Scans and handovers save on this phone. | `compact` OfflineBanner message, mobile (DS-056); at most 2 lines at 360dp in every locale | 50 | none |
| `common.offline.whatWorks` | What works? | Toggle that shows the full `common.offline.banner` | 16 | none |
| `common.plan.askOwner` | Your workspace plan needs attention. Ask your owner. | Plain text for `warehouse` and `technician` on an entry-point screen (DS-052) | 60 | none |
| `common.plan.notNow` | Not now | Always-present secondary of `UpgradeSheet` | 12 | none |
| `common.plan.noPlanYet` | No plan chosen yet | Empty state of `BillingSummary` | 30 | none |
| `common.plan.limitReached` | You have reached the limit of your plan. | Reason line in `UpgradeSheet` | 50 | none |
| `common.plan.priceLoading` | Loading price… | Pending verb | 20 | none |
| `common.offline.needsConnection` | Needs connection | `DisabledReason` for online-only commands (CMD-005) | 24 | none |
| `common.stale.lastUpdated` | Updated {time} | `StaleLabel`; time is relative or absolute per locale | 24 | `{time}` formatted string |
| `common.stale.mayBeOutdated` | This may be out of date | `StaleLabel` when sync is behind | 40 | none |
| `common.disabled.noPermission` | You don't have permission to do this | `DisabledReason` | 48 | none |
| `common.confirm.cancel` | Cancel | `ConfirmDangerous` cancel button | 12 | none |
| `common.ai.panelTitle` | AI suggestion: needs your review | Fixed heading of `AISuggestionPanel` | 40 | none |
| `common.ai.possible` | Possible {finding}, needs your review | `{finding}` is a lowercase finding-type label | 60 | `{finding}` |
| `common.ai.confirm` | Confirm | Human decision | 12 | none |
| `common.ai.edit` | Edit | | 12 | none |
| `common.ai.dismiss` | Dismiss | | 12 | none |
| `common.ai.notApplied` | Nothing changes until you confirm. | Helper text | 48 | none |
| `common.scan.ready` | Ready to scan | | 24 | none |
| `common.scan.success` | Scanned {serial} | Announced politely | 40 | `{serial}` (mono, Latin) |
| `common.scan.notFound` | No match for {serial} | | 40 | `{serial}` |
| `common.scan.manualEntry` | Enter serial manually | | 28 | none |
| `common.scan.manualReason` | Reason for manual entry | Required field label | 32 | none |
| `common.scan.manualReasonRequired` | Enter a reason | Field error | 24 | none |
| `common.scan.cameraDenied` | Camera access is off. You can enter the serial manually. | | 70 | none |
| `common.scan.torch` | Torch | | 12 | none |
| `common.signature.title` | Signature | | 16 | none |
| `common.signature.draw` | Sign here | Pad placeholder | 16 | none |
| `common.signature.clear` | Clear | | 12 | none |
| `common.signature.typeInstead` | Type your name instead | Equal alternative to drawing | 28 | none |
| `common.signature.drawInstead` | Draw signature instead | | 28 | none |
| `common.signature.typedLabel` | Full name | | 16 | none |
| `common.signature.typedConfirm` | I confirm this is my signature | Checkbox | 40 | none |
| `common.money.spoken` | {rupees, number} rupees{paise, plural, =0 {} other { and # paise}} | Screen-reader label; pairs with the qualifier | 60 | `{rupees}`, `{paise}` plural |
| `common.money.negative` | minus {amount} | Spoken prefix for negative amounts | 24 | `{amount}` |
| `common.date.orgTz` | Shown in {timezone} | Shown when the device timezone differs from the org timezone | 40 | `{timezone}` |
| `common.date.daysOverdue` | {count, plural, one {# day overdue} other {# days overdue}} | `OrgDate` relative variant | 24 | `{count}` plural |
| `common.date.start` | Start date | `DateRangeField` | 16 | none |
| `common.date.end` | End date | | 16 | none |
| `common.date.endBeforeStart` | End date must be on or after the start date | Field error | 56 | none |
| `common.date.typedHint` | Type a date or pick from the calendar | | 48 | none |
| `common.table.sortedAsc` | Sorted by {column}, ascending | Polite announcement | 40 | `{column}` |
| `common.table.sortedDesc` | Sorted by {column}, descending | | 40 | `{column}` |
| `common.table.rows` | {count, plural, one {# row} other {# rows}} | Result count | 16 | `{count}` plural |
| `common.table.nextPage` | Next page | | 16 | none |
| `common.table.prevPage` | Previous page | | 16 | none |
| `common.evidence.retry` | Retry upload | | 20 | none |
| `common.evidence.recapture` | Re-capture | | 16 | none |
| `common.evidence.count` | {count, plural, one {# item} other {# items}} | | 16 | `{count}` plural |
| `common.accessory.present` | Present | | 12 | none |
| `common.accessory.missing` | Missing | | 12 | none |
| `common.accessory.progress` | {checked} of {total} checked | | 24 | `{checked}`, `{total}` |
| `common.timeline.title` | History | | 16 | none |
| `common.timeline.empty` | No events yet | | 24 | none |
| `common.timeline.bySystem` | System | Actor label for system events | 16 | none |
| `common.approval.banner` | Approval needed from another authorised user | `ApprovalBanner` | 52 | none |
| `common.conflict.alternativesTitle` | Other units available for these dates | `ConflictAlternatives` | 40 | none |
| `common.discrepancy.title` | Discrepancies | | 20 | none |
| `common.discrepancy.linkedTo` | Linked to {record} | | 32 | `{record}` |
| `common.discrepancy.resolve` | Resolve | | 12 | none |
| `common.count.label` | {label}: {count, number} | `CountTile` spoken label | 40 | `{label}`, `{count}` |
| `common.link.invalidTitle` | This link isn't available | Neutral page for `LINK_INVALID`; reveals nothing | 32 | none |
| `common.link.invalidBody` | It may have expired or already been used. Ask the sender for a new link. | | 80 | none |
| `common.otp.title` | Enter your code | `OtpStep` | 24 | none |
| `common.otp.instruction` | Enter the {length}-digit code we emailed to {email}. | `{email}` is masked | 56 | `{length}`, `{email}` |
| `common.otp.invalid` | That code didn't work. Check it and try again. | | 48 | none |
| `common.otp.resend` | Send a new code | | 20 | none |
| `common.otp.resendWait` | You can ask for a new code in {seconds, plural, one {# second} other {# seconds}} | Disabled-with-reason state | 60 | `{seconds}` plural |
| `common.form.errorSummary` | Fix {count, plural, one {# problem} other {# problems}} to continue | Error summary heading | 40 | `{count}` plural |
| `common.form.required` | Required | | 12 | none |
| `common.form.optional` | Optional | | 12 | none |

### 6.6 Accessibility checklist

Applies to every workbench page (DS-S01…DS-S12) and, through the composites, to every product screen.

- [ ] Focus order is defined (DOM order = visual order; no positive `tabindex`).
- [ ] Every action is reachable by keyboard (web), including sort headers, sheets and the signature typed path.
- [ ] Accessible names: `aria-*` (web) / `accessibilityLabel` (mobile) on every icon-only control.
- [ ] Status changes are announced in a polite live region (DS-015).
- [ ] Touch targets ≥ 48dp (mobile); ≥ 24px on web, 44px for primary actions (DS-035).
- [ ] Colours come from tokens only; contrast passes (DS-005, DS-010).
- [ ] State is never shown by colour alone (icon + text) (DS-014).
- [ ] Reduced motion is respected (DS-011).
- [ ] Text scales to 200% without clipping (DS-038).
- [ ] Errors are associated with their fields (DS-044).
- [ ] Scanning has a manual alternative (DS-026).
- [ ] A signature has a typed-name alternative (DS-024).

Design review checklists referenced in §9:

| ID | Checklist | Reviewer checks |
|---|---|---|
| R-1 | Device screen-reader pass | On one iOS and one Android device with VoiceOver / TalkBack: status announcements, scan feedback, signature typed path, `ConfirmDangerous` focus. Run before each design-system release |
| R-2 | Inventory completeness | Appendix D has a row per primitive used by any composite; each gap has a named substitute |
| R-3 | Spike gate | Each "verify in spike" item in this spec is answered in `RESULT.md`, or the spec text is changed to match |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| DS-S01 | Light and dark side by side, 6 swatches per row | 4 per row | 3 per row, matrix scrolls inside its container | 2 per row, one theme at a time | n/a | One theme, list | One theme, 2 per row |
| DS-S02 | 4-column table | 4-column | 3 columns (icon and label merged) | Stacked rows | n/a | Stacked rows | Stacked rows |
| DS-S03 | Sections in two columns | Two columns | One column | One column | n/a | One column | One column |
| DS-S04 | Table + sample grid | Table + grid | Table scrolls inside container | Cards | n/a | Cards | Cards |
| DS-S05 | Canvas with controls panel at right | Panel below | Panel below | Panel in a sheet | Frame at 360–480 | Full width | Full width |
| DS-S06 | `DetailLayout` two panes (record + side) | Two panes | One pane, side below | One pane | n/a | One pane, `PrimaryActionBar` sticky | Same |
| DS-S07 | Scanner simulator at right | Below | Below | Below | n/a | Full-screen `ScanSheet` | Sheet at 60% height |
| DS-S08 | Two columns: AI panel and human findings | Two columns | One column, AI panel after humans | One column | n/a | One column | One column |
| DS-S09 | Tables | Tables | Tables | Cards | n/a | Cards | Cards |
| DS-S10 | Frame centered | Frame centered | Frame centered | Full width | Full width, single column | n/a | n/a |
| DS-S11 | Table | Table | Table scrolls | Cards | n/a | n/a | n/a |
| DS-S12 | Canvas with controls panel at right | Panel below | Panel below; `PlanCompare` scrolls inside its container | Panel in a sheet; `PlanCompare` stacks into rows below 640 px | Frame at 360–480 | `UpgradeSheet` is a bottom sheet; `WizardSteps` compact | Same |

Product-screen rules these pages demonstrate: `DataTable` below `md` becomes `RecordList`-style cards (same data, same query state); `DetailLayout` stacks below `lg`; `PrimaryActionBar` sticks to the bottom on mobile and on web below `md`.

### 6.8 Offline and permission variants

Mostly n/a: the workbench is a development tool and has no roles. It runs from static files and works offline.

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| DS-S01 | Yes (static) | none | n/a | n/a | n/a | n/a |
| DS-S02 | Yes | none | n/a | n/a | n/a | n/a |
| DS-S03 | Yes | none | n/a | n/a | n/a | n/a |
| DS-S04 | Yes | none | n/a | n/a | n/a | n/a |
| DS-S05 | Yes | demo only | n/a | n/a | n/a | n/a |
| DS-S06 | Yes | demo only | n/a | n/a | n/a | n/a |
| DS-S07 | Yes | demo only | n/a | n/a | n/a | n/a |
| DS-S08 | Yes | none | n/a | n/a | n/a | n/a |
| DS-S09 | Yes | none | n/a | n/a | n/a | n/a |
| DS-S10 | Yes | none | n/a | n/a | n/a | n/a |
| DS-S11 | Reads last CI build | none | n/a | n/a | n/a | n/a |
| DS-S12 | Yes (static) | demo only | n/a | n/a | n/a | n/a |

The workbench is not shipped inside the product apps. On-device Storybook for mobile is a development build flavor only (verify in spike).

### 6.9 Instrumentation (optional)

None. The workbench collects no analytics. Product funnel events are defined in feature specs.


## 7. Acceptance tests

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| DST-001 | unit | **Given** the token source **when** the graph checker runs **then** every component-tier token resolves to semantic or component tokens, and a fixture component token that references a primitive fails the check. | DS-001 |
| DST-002 | unit | **Given** a token build **when** the variable names in the CSS, the Tailwind preset and the NativeWind config are compared **then** the three sets are identical. | DS-002 |
| DST-003 | unit | **Given** a fixture with a semantic token missing in dark, and another with an alias cycle **when** the build runs **then** it fails and names each token. | DS-003 |
| DST-004 | e2e-web | **Given** Playwright with `colorScheme: dark` **when** the page loads and the scheme then switches to light **then** the computed `--background` changes without a reload. | DS-004 |
| DST-005 | e2e-mobile | **Given** Maestro on iOS and Android **when** the system appearance changes while the app is open **then** the screen re-themes without a restart (screenshot assertion on the background colour). | DS-004 |
| DST-006 | unit | **Given** the real `contrast.pairs.json` **when** the contrast script runs **then** every pair passes 4.5:1 (text) or 3:1 (UI, focus) in light and in dark. | DS-005 |
| DST-007 | unit | **Given** a fixture with a 3.9:1 text pair and a `-foreground` token that has no pair **when** the script runs **then** it exits non-zero and lists both with theme and ratio. | DS-006 |
| DST-008 | unit | **Given** an alternate `color.brand` ramp **when** the tokens are built and `rg 'color\.brand' packages/ui-web packages/ui-native` runs **then** the build and contrast check complete and the search finds nothing. | DS-007 |
| DST-009 | unit | **Given** source containing `p-3`, `mt-[13px]` and `gap-1` on a block container **when** the spacing lint runs **then** each is an error; `gap-1` between an icon and its label passes. | DS-008 |
| DST-010 | e2e-web | **Given** a page with money, a count, a date and a serial **when** computed styles are read **then** body font-family starts with Inter and lists Noto Sans Devanagari, Telugu, Tamil, Kannada and Bengali, the serial uses JetBrains Mono, and money, count and date have `font-variant-numeric: tabular-nums`. | DS-009 |
| DST-011 | unit | **Given** source containing `#0f766e` or `rgb(15,118,110)` **when** the raw-value lint runs **then** it is an error; token classes pass. | DS-010 |
| DST-012 | e2e-web | **Given** `prefers-reduced-motion: reduce` **when** a spinner, a skeleton and a dialog render **then** computed animation and transition durations are 0 and the spinner is static with its label. | DS-011 |
| DST-013 | e2e-mobile | **Given** reduce motion enabled in the OS **when** a bottom sheet opens and a skeleton shows **then** two screenshots 300 ms apart are identical (no shimmer, no slide). | DS-011 |
| DST-014 | e2e-web | **Given** viewports 639, 640, 768, 1024 and 1280 px **when** DetailLayout, DataTable and LinkPageShell render **then** each matches the layout in §6.7, with no horizontal page scroll. | DS-012 |
| DST-015 | e2e-mobile | **Given** a 360dp and a 412dp device **when** RecordList, ScanSheet and PrimaryActionBar render **then** compact and regular layouts match §6.7. | DS-012 |
| DST-016 | unit | **Given** a parser over `_vocabulary.md` §3–§11 **when** its values are compared with the state map **then** the sets are equal, every copy key exists in the `en` catalogue, and every icon name resolves in the pinned lucide export. | DS-013, DS-041 |
| DST-017 | a11y | **Given** every state-map entry rendered as a StateBadge **when** DOM assertions and axe run, and a grayscale screenshot is taken **then** each badge has a visible text label and an icon, and no two badges in one group are identical in grayscale. | DS-014 |
| DST-018 | e2e-web | **Given** a StatusChip that changes from `queued` to `synced` **when** the change happens **then** a polite live region contains "Synced" and `document.activeElement` is unchanged. | DS-015 |
| DST-019 | unit | **Given** React Native Testing Library with a mocked `AccessibilityInfo` **when** the StatusChip changes **then** one polite announcement is made and focus is not moved (device screen-reader pass is checklist R-1). | DS-015 |
| DST-020 | unit | **Given** the four CMD-014 statuses **when** StatusChip renders with verb `reserve` / another verb, and with reason "Item no longer available" **then** labels are "Reserving…", "Saving…", "Queued: saved on this device", "Synced", "Rejected: Item no longer available". | DS-016 |
| DST-021 | unit | **Given** a RecordHeader with server state `reserved` and a queued command **when** it renders **then** it shows the `reserved` badge plus "Queued: saved on this device" and never the intended state. | DS-017 |
| DST-022 | unit | **Given** StateBadge with group `asset` and value `teleported` **when** it renders **then** it shows "Unknown status", logs a development error and does not throw. | DS-018 |
| DST-023 | unit | **Given** the slot manifests of `packages/ui-web` and `packages/ui-native` **when** the parity script runs **then** composite names and slot names match, and each composite has a story per variant/state. | DS-019 |
| DST-024 | unit | **Given** ActionTimeline with five events **when** it renders and its exported API is inspected **then** no `input`, `textarea` or `contenteditable` exists and no slot is named input, composer or reply. | DS-020 |
| DST-025 | unit | **Given** DataTable with three rows in server order **when** a sortable header is activated **then** `onQueryChange` receives the new sort, row order is unchanged until new rows arrive, and a lint rule finds no `.sort(` or `.filter(` over row data in the package. | DS-021 |
| DST-026 | a11y | **Given** DataTable **when** a sortable header is focused and Enter is pressed **then** the header is a button with `aria-sort`, and the new sort is announced politely. | DS-022 |
| DST-027 | unit | **Given** AISuggestionPanel with one finding **when** it renders **then** the heading is "AI suggestion: needs your review", the actions are confirm, edit and dismiss only, and nothing fires on mount. | DS-023 |
| DST-028 | visual | **Given** AISuggestionPanel beside a human findings list **when** screenshots are taken in light and dark **then** the panel has its own container, border style and icon, distinct from the human list. | DS-023 |
| DST-029 | e2e-web | **Given** SignaturePad **when** a keyboard-only user chooses "Type your name instead", enters a name and confirms **then** the output is `{method:'typed', name}`; a drawn signature yields `{method:'drawn', name}`. | DS-024 |
| DST-030 | e2e-mobile | **Given** SignaturePad on a device with a screen reader on **when** the user activates "Type your name instead" **then** the typed path completes without drawing. | DS-024 |
| DST-031 | e2e-mobile | **Given** ScanSheet with haptic and sound spies **when** a scan result arrives **then** text feedback shows and the haptic and sound spies are called; with sound off, only text and haptic fire. | DS-025 |
| DST-032 | e2e-web | **Given** ScanField receiving a keyboard-wedge scanner burst **when** the serial matches **then** success text appears, and the sound spy is called only when sound is enabled. | DS-025 |
| DST-033 | e2e-mobile | **Given** camera permission denied **when** ScanSheet opens **then** manual entry is visible; submitting without a reason shows an error; with a reason it emits method `manual`. | DS-026 |
| DST-034 | e2e-web | **Given** ScanField **when** a serial is typed manually **then** the reason field is required before submit and the emitted method is `manual`. | DS-026 |
| DST-035 | unit | **Given** PrimaryActionBar with two actions marked primary **when** it renders **then** one primary renders, the other is demoted, and a development error is logged. | DS-027 |
| DST-036 | a11y | **Given** a disabled action with DisabledReason **when** the action is focused by keyboard **then** the reason text is visible without hover and `aria-describedby` points to it. | DS-028 |
| DST-037 | e2e-web | **Given** ConfirmDangerous for "Retire asset" **when** it opens **then** it has `role=alertdialog`, initial focus is on Cancel, Esc cancels, and the confirm button reads "Retire asset". | DS-029 |
| DST-038 | e2e-mobile | **Given** ConfirmDangerous on Android and iOS **when** it opens **then** focus lands on Cancel, the back gesture cancels, and the confirm label names the action. | DS-029 |
| DST-039 | unit | **Given** amounts 15000000, 5, -50000 and 9007199254740993n paise **when** MoneyAmount renders **then** the output is "₹1,50,000.00", "₹0.05", "−₹500.00" and an exact grouped value; the spoken label reads rupees and paise; and the qualifier text shows when given. | DS-030 |
| DST-040 | unit | **Given** device timezone America/Los_Angeles and org timezone Asia/Kolkata **when** OrgDate renders the instant 2026-10-27T20:00:00Z and DateRangeField receives an end before the start **then** the date shows as 28 Oct 2026, the plain date 2026-10-27 is unchanged, typed entry works, and the range shows an error. | DS-031 |
| DST-041 | e2e-mobile | **Given** EvidenceCapture offline **when** a photo is taken **then** the item shows `captured` with its icon and label; **given** items in each of the seven evidence statuses **then** failed ones offer Retry or Re-capture. | DS-032 |
| DST-042 | e2e-web | **Given** EvidenceUploader and EvidenceGrid with all seven statuses **when** rendered **then** each item shows its StateBadge, and `integrity_failed`, `invalid_media` and `upload_expired` show a recovery action. | DS-032 |
| DST-043 | e2e-web | **Given** LinkPageShell at 360 px **when** a valid and an invalid link render **then** there is no horizontal scroll or app navigation, and the invalid link shows the neutral page with no data and `noindex`. | DS-033 |
| DST-044 | e2e-web | **Given** the browser goes offline **when** the page shows an online-only action **then** OfflineBanner shows the commands-and-sync copy and the action shows "Needs connection". | DS-034 |
| DST-045 | e2e-mobile | **Given** airplane mode **when** a screen with an online-only action renders **then** the banner and the "Needs connection" reason are visible. | DS-034 |
| DST-046 | e2e-web | **Given** the primitives and composites page **when** bounding boxes are measured **then** every interactive element is at least 24px and every primary action at least 44px. | DS-035 |
| DST-047 | e2e-mobile | **Given** a compact device **when** the accessibility tree frames are read **then** every interactive element is at least 48dp including hit slop. | DS-035 |
| DST-048 | a11y | **Given** each interactive composite **when** its Storybook keyboard-path test runs (Tab order, Enter, Space, Esc, arrows per its key map) **then** the path completes and the focus ring contrast is at least 3:1. | DS-036 |
| DST-049 | a11y | **Given** every Storybook story **when** `@axe-core/playwright` runs in light and dark **then** there are zero serious or critical violations. | DS-037 |
| DST-050 | e2e-web | **Given** browser zoom 200% **when** the composites page renders **then** nothing is clipped and every action is reachable. | DS-038 |
| DST-051 | e2e-mobile | **Given** font scale 2.0 on iOS and Android **when** RecordList, PrimaryActionBar and StatusChip render **then** text wraps without clipping and actions stay reachable. | DS-038 |
| DST-052 | unit | **Given** `packages/ui-web` and `packages/ui-native` **when** `i18next/no-literal-string` lint runs **then** it finds no user-visible literal, and the pseudo-locale generator output is at least 40% longer than English. | DS-039 |
| DST-053 | visual | **Given** the `en-XA` pseudo-locale **when** every composite story renders **then** no element marked essential has `scrollWidth > clientWidth`, and screenshots match baselines. | DS-039 |
| DST-054 | visual | **Given** Devanagari sample strings and a serial with digits **when** StateBadge, RecordHeader and MoneyAmount render **then** no glyph is clipped and digits are Latin. | DS-040 |
| DST-055 | unit | **Given** the component sources **when** the icon lint runs **then** only lucide imports exist, decorative icons have `aria-hidden` / hidden-from-AT, and each status icon sits next to a text label. | DS-041 |
| DST-056 | visual | **Given** every composite state **when** screenshots are taken in light and dark at each size class **then** they match the committed baselines. | DS-042 |
| DST-057 | unit | **Given** the package exports and story titles **when** the overlap lint runs **then** no name matches Board, Kanban, CommentInput, Composer, Inbox, NotificationBell or Chat. | DS-043 |
| DST-058 | a11y | **Given** a form with two invalid fields **when** it is submitted **then** focus moves to the error summary, and each field has `aria-invalid` and `aria-describedby` pointing at its error. | DS-044 |
| DST-059 | e2e-mobile | **Given** the same form on mobile **when** submitted invalid **then** each error text is shown, the field's accessibility label includes the error, and focus moves to the summary. | DS-044 |
| DST-060 | unit | **Given** the composite packages **when** the boundary lint runs **then** no import of `packages/sdk` or `packages/db` and no `fetch` call exists. | DS-045 |
| DST-061 | unit | **Given** the overlap lint **when** it scans the exports and story titles **then** `MessageList` and `MessageDraft` pass only when imported from rental-messaging screens with the IP gate marked passed, and fail when imported from any other spec's screen, exported without the scope tag, or used while the gate is unpassed; Board, Kanban, CommentInput, Composer, Inbox, NotificationBell and Chat still fail everywhere. | DS-048, DS-043 |
| DST-062 | a11y | **Given** `TranscriptView`, `AudioPlayer`, `UsageMeter`, `WizardSteps`, `FileDropzone`, `FieldDiff`, `OtpInput` and `WeekHoursEditor` in every state **when** axe and keyboard walks run, in grayscale and at 200% text **then** there are no violations, every status has icon and text, `TranscriptView` has no input control, `AudioPlayer` is keyboard-operable, `FileDropzone` has a button path, and `OtpInput` offers one-time-code autofill. | DS-049, DS-014 |
| DST-063 | unit | **Given** the story list **when** the composite coverage check runs **then** every composite named in DS-049 and DS-050 has a story for each variant and state in Appendix E.7, with identical slot names on web and mobile where both platforms are listed. | DS-049, DS-050, DS-019 |
| DST-064 | visual | **Given** `homeSeverity` badges, `RecordList inline` on web and mobile, and `CountTile` with `.Caption` and `derived` **when** screenshots are taken in light and dark **then** `attention`, `warning` and `info` differ by icon and text, the inline list shows at most 8 rows, and the derived tile carries a visible "derived" marker. | DS-050 |
| DST-065 | unit | **Given** the slot manifests of `ui-web` and `ui-native` **when** the parity script runs **then** each E.8 composite exists on every platform it lists, with identical slot names, and has a story for every variant and state in E.8 (DS-019 applied to DS-051). | DS-051 |
| DST-066 | a11y | **Given** `PlanBanner` (all four variants), `UpgradeSheet`, `PlanCard`, `PlanCompare`, `BillingSummary`, `GstinField`, `ConsentNotice`, `MarketingShell`, `PublicToolShell`, `HandoffCard` and `LocaleSwitcher` **when** axe and keyboard walks run, in grayscale and at 200% text **then** there are no violations, every status has icon and text, `UpgradeSheet` always shows "Not now" and closes on Esc, `ConsentNotice` renders its checkbox unticked, `PlanCompare` is a real table that stacks below 640 px, and each `LocaleSwitcher` item carries its own `lang`. | DS-051, DS-014 |
| DST-067 | unit | **Given** `PublicToolShell` with a result and `HandoffCard` **when** they render with no result yet **then** `.Capture` and `HandoffCard` are not rendered; **when** a result exists **then** `.Result` is in a polite live region and `.Capture` follows it in DOM order; `MarketingShell` has no `noindex`, and `LinkPageShell` still has it. | DS-051, DS-033 |
| DST-068 | unit | **Given** fixture files that import `PlanBanner` or `UpgradeSheet` from GP-S07, GP-S12, EVD-S01, SA-S02, a `/l/` link page, the outbox, a screen not on the allowlist, inside `ConfirmDangerous`, and with audience `warehouse` **when** the plan-surface lint runs **then** each fails naming the file; **given** Home and Settings → Plan and billing with audience `owner` **then** they pass; **given** a file on both lists **then** the denylist wins. | DS-052 |
| DST-069 | e2e-web | **Given** a warehouse or technician session on an entry-point screen at a plan limit **when** it renders **then** no plan composite is in the DOM and `common.plan.askOwner` shows as `DisabledReason` text; **given** the owner **then** the banner or sheet shows. | DS-052 |
| DST-070 | visual | **Given** `UsageMeter` rows for assets, users, AI runs and storage in `normal`, `warning` (80%), `exceeded` and `unlimited` **when** screenshots are taken in light, dark and grayscale **then** the warning and exceeded states differ by icon and text, the reset date shows, and digits are Latin. | DS-053 |
| DST-071 | e2e-web | **Given** `WizardSteps` with 6, then 5 steps (S05 and S06 merged) and the `compact` variant at 600 px and 360 px, and `FileDropzone` with `accept=".csv,.xlsx"` **when** rendered **then** the announcement reads "Step n of N" with the real N, the compact variant shows the name and a text progress, the accepted types and size limit show before any file is chosen, the button is the keyboard path, and on a touch emulation the drop target is hidden. | DS-054 |
| DST-072 | unit | **Given** `PriceBreakdown gst` with an intra-state case (CGST + SGST) and an inter-state case (IGST) in paise **when** it renders **then** only one tax set shows, amounts are exact `MoneyAmount` with no floating point, a total that is not the sum logs a development error, and the spoken label reads taxable value, taxes and total. | DS-055 |
| DST-073 | e2e-mobile | **Given** the `compact` `OfflineBanner` at 360dp in `en-IN`, `ta-IN` and `te-IN` **when** the device goes offline **then** the message is at most two lines, "What works?" (48dp) expands the full text and collapses it, one polite announcement is made per transition (none on toggle), and at font scale 2.0 the toggle and the content below stay reachable. | DS-056, DS-034 |
| DST-074 | unit | **Given** the real token source with Ink + Indigo **when** the build and contrast script run **then** `primary` resolves to sand 12, `ring` and `link` to indigo, each status solid fill to step 11 (amber to step 9 with amber 12), and every pair passes in light and dark; **given** a fixture swapping to Direction B **then** the rebuild changes only primitive and semantic alias files and `rg 'color\.(brand\|neutral)' packages/ui-web packages/ui-native` finds nothing. | DS-057, DS-007 |
| DST-075 | visual | **Given** a primary button enabled and disabled with `DisabledReason`, in light and dark **when** screenshots are taken **then** the disabled one differs by fill, text colour and the visible reason text, not by opacity alone. | DS-057 |
| DST-076 | unit | **Given** the pairs list of Appendix A.6 **when** the contrast script runs **then** every added pair exists and passes in both themes; **given** a fixture with `grass` step 9 under white text, and one with a missing added pair **then** the script exits non-zero and names them. | DS-058, DS-006 |
| DST-077 | visual | **Given** the ten busiest screens (Appendix F.1) with Tamil and Telugu data and UI strings in `ta-IN` and `te-IN` **when** screenshots are taken at mobile compact and web md **then** nothing is clipped or overlaps and they match the baselines; the check runs for every locale that has shipped. | DS-039 |
| DST-078 | e2e-web | **Given** text in Latin, Devanagari, Bengali, Tamil, Telugu and Kannada at 14 px and 16 px **when** computed styles are read, and on mobile the measured text heights **then** line height equals the C.1 token for that script (rounded up to a multiple of 4), a Telugu customer name inside an English screen uses the Telugu token, rows grow with wrapped text, and `letter-spacing` is `normal` on every Indic text node. | DS-040 |
| DST-079 | unit | **Given** source with `tracking-tight` or `uppercase` on a copy-key element, and on an element marked `data-latin-only` **when** the lint runs **then** the first fails, the second passes, and a heading with `tracking-tight` at 24 px in Latin passes only through the allowed Latin-size rule. | DS-059 |
| DST-080 | integration | **Given** PDF fixtures in Devanagari, Bengali, Tamil, Telugu and Kannada (conjuncts, vowel signs and a Latin serial) **when** the label, quote and contract templates render **then** each PDF embeds the script's font, extracted text and a visual diff show correct shaping (no broken conjuncts or dotted circles), no network request is made during render, and a build that imports a non-shaping PDF library for such strings fails the lint. | DS-060 |
| DST-081 | unit | **Given** the built output of the web app, the mobile bundle config and the public site **when** the font-host lint runs **then** no URL to `fonts.googleapis.com`, `fonts.gstatic.com` or another third-party font host exists, and every font file is self-hosted. | DS-009 |
Tools: Vitest, Playwright (web), Maestro (mobile), axe (a11y), Storybook interaction tests. Device screen-reader behaviour is covered by design review checklist R-1 (§6.6), because axe does not run on native.

Coverage of the template's required test areas: happy path and failure paths (state map, unknown status, failing contrast fixture, invalid dates); offline behaviour (DST-044, DST-045, DST-031); revoked permission (rendering of `DisabledReason`/hidden is a feature-spec test; this spec proves the composite: DST-036); tenant isolation (not applicable: no data access, proven by DST-060); §5.2 scenarios (none owned); the UI states from §6.4 (stories per state, DST-023).

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| DS-OQ-01 | What is the final brand hue, name and logo? | **Default recorded 2026-10-29 (Wave 7): Ink + Indigo on Radix Colors v3** (DS-057, Appendix A.5), pending founder decision **D-10**. Placeholder teal and Tailwind slate are retired. A swap is the primitive and semantic alias files only (DS-007) | Open (founder, D-10). Default adopted for the build |
| DS-OQ-02 | Does the user get a manual light/dark/system switch? | P0 follows the system only (H-2). A setting is P1 | Open |
| DS-OQ-03 | Do NativeWind v4, RNR, `@rn-primitives` `PortalHost` and vision-camera work together on bare RN CLI with the New Architecture on iOS and Android? | Assume yes until the spike says otherwise | Open (spike) |
| DS-OQ-04 | Which Tailwind major per platform? shadcn's current default is Tailwind 4; NativeWind v4 needs Tailwind 3 | Web on Tailwind 4 (`@theme` CSS), mobile on Tailwind 3 via NativeWind v4. One variable-name set feeds both (see DS-002). Check NativeWind v5 status in the spike | Open (ADR-0015) |
| DS-OQ-05 | Radix or Base UI under shadcn? | Radix (H-3), because `@rn-primitives` mirrors the Radix API. Revisit if RNR moves | Open (ADR-0015) |
| DS-OQ-06 | Is a Hindi UI in P0? | English only. Infrastructure, pseudo-locale and Devanagari render tests ship in P0; a `hi` catalogue is P1 | **Decided 2026-10-28 (H-24):** all 7 locales (en, hi, te, ta, kn, mr, bn) ship in P0, with render tests per script |
| DS-OQ-07 | Which toast on mobile, and are toasts used at all? | No toast carries essential state (DS-014). Web: Sonner via shadcn. Mobile: evaluate `sonner-native` | Open (spike) |
| DS-OQ-08 | Mobile date picking: native picker or a custom calendar sheet? | Native single-date pickers plus typed entry; a range is two fields (DS-031) | Open |
| DS-OQ-09 | Scan sound defaults in a quiet warehouse? | Sound and haptic on by default; a per-user toggle (owned by `workspace-and-team` profile). Text always on (DS-025) | Open |
| DS-OQ-10 | Visual regression: self-hosted or a vendor service? | Self-hosted Playwright snapshots in CI. No vendor | Open |
| DS-OQ-11 | Windows forced-colors (high contrast) support? | Keep borders and focus rings visible under `forced-colors`; no custom theme in P0 | Open |
| DS-OQ-12 | Does `ai-*` get its own hue or reuse `info`? | Own violet set so AI content is separable at a glance, with text and icon as the main cue (DS-023) | Open |
| DS-OQ-13 | Which organization timezones are allowed? | Any IANA zone, default `Asia/Kolkata` | Open |
| DS-OQ-14 | Do PlanBanner and the other plan surfaces use the founder-chosen price display ("+ 18% GST" or inclusive)? | `PlanCard` and `PriceBreakdown gst` show "+ 18% GST" until the founder chooses (UX review §5) | Open (founder, with SUB) |
| DS-OQ-15 | Should the Noto scripts be bundled at two weights (400 and 600) instead of three, to save app binary size on low-end Android? (UX review §4.4, not in the top ten) | Not applied now: DS-009 keeps 400, 500, 600. Measure the binary in the spike, then decide | Open |

## 9. Traceability

Every requirement has a test, or is marked *verified by design review* with its checklist (R-1…R-3 in §6.6). Every test proves at least one requirement. Requirements DS-048…050 are proven by DST-061…064. Wave 7 additions: DS-051…060 are proven by DST-065…080, and the amended DS-007, DS-009, DS-039 and DS-040 by DST-074, DST-081, DST-077 and DST-078 (see the matrix). Every screen ID (DS-S01…DS-S11) appears in §6.3, §6.4, §6.6 (applies to all), §6.7 and §6.8.


### Requirement to test matrix

| Requirement | Proven by |
|---|---|
| DS-001 | DST-001 |
| DS-002 | DST-002 |
| DS-003 | DST-003 |
| DS-004 | DST-004, DST-005 |
| DS-005 | DST-006 |
| DS-006 | DST-007 |
| DS-007 | DST-008 |
| DS-008 | DST-009 |
| DS-009 | DST-010 |
| DS-010 | DST-011 |
| DS-011 | DST-012, DST-013 |
| DS-012 | DST-014, DST-015 |
| DS-013 | DST-016 |
| DS-014 | DST-017 |
| DS-015 | DST-018, DST-019 |
| DS-016 | DST-020 |
| DS-017 | DST-021 |
| DS-018 | DST-022 |
| DS-019 | DST-023 |
| DS-020 | DST-024 |
| DS-021 | DST-025 |
| DS-022 | DST-026 |
| DS-023 | DST-027, DST-028 |
| DS-024 | DST-029, DST-030 |
| DS-025 | DST-031, DST-032 |
| DS-026 | DST-033, DST-034 |
| DS-027 | DST-035 |
| DS-028 | DST-036 |
| DS-029 | DST-037, DST-038 |
| DS-030 | DST-039 |
| DS-031 | DST-040 |
| DS-032 | DST-041, DST-042 |
| DS-033 | DST-043 |
| DS-034 | DST-044, DST-045 |
| DS-035 | DST-046, DST-047 |
| DS-036 | DST-048 |
| DS-037 | DST-049 |
| DS-038 | DST-050, DST-051 |
| DS-039 | DST-052, DST-053 |
| DS-040 | DST-054 |
| DS-041 | DST-016, DST-055 |
| DS-042 | DST-056 |
| DS-043 | DST-057, DST-061 |
| DS-044 | DST-058, DST-059 |
| DS-045 | DST-060 |
| DS-046 | verified by design review: DS review checklist R-2 (inventory completeness) |
| DS-047 | verified by design review: DS review checklist R-3 (spike gate) |
| DS-048 | DST-061 |
| DS-049 | DST-062, DST-063 |
| DS-050 | DST-063, DST-064 |
| DS-051 | DST-065, DST-066, DST-067 |
| DS-052 | DST-068, DST-069 |
| DS-053 | DST-070 |
| DS-054 | DST-071 |
| DS-055 | DST-072 |
| DS-056 | DST-073 |
| DS-057 | DST-074, DST-075 |
| DS-058 | DST-076 |
| DS-059 | DST-079 |
| DS-060 | DST-080 |
| Amended DS-007 | DST-008, DST-074 |
| Amended DS-009 | DST-010, DST-081 |
| Amended DS-039 | DST-052, DST-053, DST-077 |
| Amended DS-040 | DST-054, DST-078 |
| Amended DS-049 | DST-062, DST-063, DST-070, DST-071 |

## Appendix A. Token pipeline and semantic tokens

### A.1 Tiers

| Tier | Contains | Who may reference it | Example |
|---|---|---|---|
| Primitive | Raw values: colour ramps, space scale, radii, font sizes, durations | Semantic tokens only | `color.sand.12` = `#21201c` |
| Semantic | Meaning: surface, text, border, primary, focus, feedback roles. Colours exist per theme | Component tokens, composites, app code | `color.foreground` → light `{color.sand.12}`, dark `{color.sandDark.12}` |
| Component | Sizes and spacing a component owns | That component only | `button.height.md` → `{size.control.md}` |

Rule (DS-001): a component or app file never names a primitive. Lint and the graph checker enforce it.

### A.2 Package layout and build

```
packages/tokens/
  src/primitive/   color.json  space.json  radius.json  font.json  motion.json  shadow.json  breakpoint.json
  src/semantic/    color.light.json  color.dark.json  layout.json  type.json  motion.json
  src/component/   button.json  badge.json  input.json  ...
  contrast.pairs.json        # declared fg/bg pairs checked by the contrast script
  build/                     # Style Dictionary v4 config + emitters + checks
  dist/                      # generated, git-ignored
    css/tokens.css                 # :root + dark, shadcn variable names
    tailwind/preset.cjs            # Tailwind 3 JS preset (NativeWind v4)
    tailwind/theme.css             # Tailwind 4 @theme CSS (web), per ADR-0015
    native/global.css              # same variable names for NativeWind
    native/theme.ts                # JS values per theme (icon colours, StatusBar)
    contrast/pairs.resolved.json   # resolved hex per pair, per theme
    types/tokens.d.ts
```

Source format is the Design Tokens Community Group (DTCG) JSON format: `$value`, `$type`, `$description`, aliases in braces. Example:

```json
{
  "color": {
    "brand": { "9": { "$type": "color", "$value": "{color.indigo.9}", "$description": "Default accent: Radix indigo (DS-057, pending D-10)" } },
    "primary": { "$type": "color", "$value": "{color.neutral.12}", "$description": "Ink: sand step 12" }
  }
}
```

DTCG has no native light/dark mode, so each mode is a separate semantic file with identical keys. Build steps:
1. Parse and resolve aliases (fail on a missing key in either mode or a cycle: DS-003).
2. Run the graph check (component tokens reference semantic/component only: DS-001).
3. Emit CSS variables, Tailwind outputs and NativeWind outputs from one resolved model (DS-002).
4. Resolve every pair in `contrast.pairs.json` and run the contrast script (DS-005).

Style Dictionary v4 reads DTCG natively. Fallback if it does not fit: Terrazzo. Verify in spike (non-blocking).

### A.3 How it reaches each platform

| Output | Web (shadcn + Tailwind) | Mobile (RNR + NativeWind) |
|---|---|---|
| Variables | `tokens.css`: `:root { --background: 0 0% 100%; … }`, a `.dark` block and an `@media (prefers-color-scheme: dark)` block | `native/global.css` with the same names; NativeWind turns them into style values |
| Colour format | Space-separated HSL channels (`H S% L%`) so `hsl(var(--primary) / <alpha-value>)` works in both Tailwind majors | Same. Verify in spike whether `oklch` also works under NativeWind v4 |
| Tailwind | Tailwind 4: `theme.css` via `@theme inline` mapping `--color-primary: hsl(var(--primary))`. Tailwind 3 shape: `preset.cjs` | `preset.cjs` in `tailwind.config.js` `presets: [...]`, plus `nativewind/preset` |
| Dark mode | Follow the system: CSS media query, and a small script toggles `.dark` on `<html>` from `matchMedia` so shadcn `dark:` variants work (DS-004) | `darkMode: 'media'` follows the system. Verify in spike which form NativeWind v4 reads |
| JS access | `tokens.ts` for charts, canvas | `native/theme.ts` for values that cannot be classes (icon `color`, `StatusBar`, camera overlay) via `useColorScheme()` |

Variable names are shadcn's (`--background`, `--foreground`, `--primary`, `--muted`, `--border`, `--ring`, `--destructive`, …) plus the extensions below. This keeps shadcn and RNR component code copy-paste compatible.

### A.4 Colour roles

| Role family | Purpose | Tokens |
|---|---|---|
| Surface | Page, cards, overlays, hover | `background`, `card`, `popover`, `muted`, `accent`, `secondary` and each `*-foreground` |
| Text | Reading hierarchy | `foreground`, `muted-foreground`, `foreground-subtle`, `foreground-inverse`, `link` |
| Border | Dividers and control edges | `border` (decorative), `border-strong`, `input` (control edge, ≥ 3:1) |
| Primary | The one primary action and selected state | `primary`, `primary-foreground`, `primary-hover`, `primary-active`, `primary-subtle`, `primary-subtle-foreground` |
| Focus | Keyboard focus ring | `ring`, `ring-offset` |
| Feedback | Domain and system state | `success`, `warning`, `danger`, `info`, `neutral`, each with `-foreground`, `-subtle`, `-subtle-foreground`, `-border` |
| AI | Visually separate AI suggestions (DS-023) | `ai`, `ai-foreground`, `ai-subtle`, `ai-subtle-foreground`, `ai-border` |
| Scrim | Behind modals and sheets | `scrim` (black at 50% light, 70% dark; alpha, not contrast-checked) |

`destructive` and `destructive-foreground` are aliases of `danger` and `danger-foreground` (shadcn compatibility).

### A.5 Semantic token list (amended 2026-10-29, Wave 7)

**Default palette: Ink + Indigo on Radix Colors v3** (Direction A of the [UX review §6](../../strategy/ux-review.md)), recorded as the default pending founder decision **D-10** (DS-OQ-01, DS-057). The earlier Tailwind `slate` / `green` / `amber` / `red` / `blue` / `violet` ramps and the teal `brand` placeholder are retired; the prototype already runs on Radix.

Primitives are Radix Colors v3 12-step scales, each with a light and a dark set (Radix names the dark set `sandDark`, `indigoDark` and so on): `sand` (neutral, exposed as `color.neutral.*`), `indigo` (accent, exposed as `color.brand.*`), `grass` (success), `amber` (warning), `tomato` (danger), `blue` (info) and `violet` (AI). Hex values below come from the UX review and are reference values; **the contrast script, not this table, is authoritative** and may change a step.

Usage rule: indigo is used only for the focus ring, links, the selected-navigation marker, charts and one hero band on the marketing site. It is never used for state. The primary button is ink, so colour on a screen almost always means state and "Overdue" is the loudest thing on it.

**Surface, text, border, focus**

| Token (CSS variable) | Light | Dark | Used for |
|---|---|---|---|
| `--background` | `sand.1` (`#fdfdfc`) | `sandDark.1` (`#111110`) | Page |
| `--foreground` | `sand.12` (`#21201c`) | `sandDark.12` (`#eeeeec`) | Body text |
| `--card` / `--card-foreground` | `white` / `sand.12` | `sandDark.2` (`#191918`) / `sandDark.12` | Cards, record panels |
| `--popover` / `--popover-foreground` | `white` / `sand.12` | `sandDark.2` / `sandDark.12` | Menus, popovers, sheets |
| `--muted` / `--muted-foreground` | `sand.3` (`#f1f0ef`) / `sand.11` (`#63635e`) | `sandDark.3` (`#222221`) / `sandDark.11` (`#b5b3ad`) | Secondary surfaces and text, disabled controls |
| `--accent` / `--accent-foreground` | `sand.4` / `sand.12` | `sandDark.4` / `sandDark.12` | Hover and selected rows |
| `--secondary` / `--secondary-foreground` | `sand.3` / `sand.12` | `sandDark.3` / `sandDark.12` | Secondary buttons |
| `--foreground-subtle` | `sand.11` | `sandDark.11` | Placeholders, hints. Radix has no AA text step between 10 and 11, so this aliases `--muted-foreground` in Direction A |
| `--foreground-inverse` | `sand.1` | `sandDark.1` | Text on inverse surfaces |
| `--link` | `indigo.11` (`#3a5bc7`) | `indigoDark.11` (`#9eb1ff`) | Text links |
| `--border` | `sand.6` (`#dad9d6`) | `sandDark.6` (`#3b3a37`) | Decorative dividers (no contrast requirement) |
| `--border-strong` | `sand.7` | `sandDark.7` | Card edges |
| `--input` | `sand.9` (`#8d8d86`) | `sandDark.9` (`#6f6d66`) | Control edges (≥ 3:1 against surface) |
| `--ring` | `indigo.9` (`#3e63dd`) | `indigoDark.10` (`#5472e4`) | Focus ring (≥ 3:1 against background and control) |
| `--ring-offset` | `sand.1` | `sandDark.1` | Gap behind the ring (equals `--background`) |
| `--scrim` | `black / 50%` | `black / 70%` | Overlay backdrop |

**Primary (ink)**

| Token | Light | Dark |
|---|---|---|
| `--primary` | `sand.12` | `sandDark.12` |
| `--primary-foreground` | `sand.1` | `sandDark.1` |
| `--primary-hover` | `sand.11` | `sandDark.11` |
| `--primary-active` | `sand.11` | `sandDark.11` |
| `--primary-subtle` | `indigo.3` (`#edf2fe`) | `indigoDark.3` (`#182449`) |
| `--primary-subtle-foreground` | `indigo.11` | `indigoDark.11` |

Direction A has two primary fills (rest and hover/pressed), not three. A disabled primary uses `--muted` with `--muted-foreground` and a visible `DisabledReason` (DS-057), so it never relies on opacity alone.

**Feedback and AI** (each role has five tokens: `--<role>`, `--<role>-foreground`, `--<role>-subtle`, `--<role>-subtle-foreground`, `--<role>-border`)

| Role | Meaning | `--role` / `-foreground` (light) | `--role` / `-foreground` (dark) | `-subtle` / `-subtle-foreground` (light) | `-subtle` / `-subtle-foreground` (dark) | `-border` (L / D) |
|---|---|---|---|---|---|---|
| `success` | Done, available, healthy | `grass.11` (`#2a7e3b`) / `white` | `grassDark.11` (`#71d083`) / `grassDark.1` | `grass.3` (`#e9f6e9`) / `grass.11` | `grassDark.3` (`#1b2a1e`) / `grassDark.11` | `grass.11` / `grassDark.9` |
| `warning` | Needs attention, not failed | `amber.9` (`#ffc53d`) / `amber.12` (`#4f3422`) | `amberDark.9` (`#ffc53d`) / `amber.12` (the light value `#4f3422`) | `amber.3` / `amber.11` (`#ab6400`) | `amberDark.3` / `amberDark.11` (`#ffca16`) | `amber.11` / `amberDark.9` |
| `danger` | Failed, overdue, lost, destructive | `tomato.11` (`#d13415`) / `white` | `tomatoDark.11` (`#ff977d`) / `tomatoDark.1` | `tomato.3` (`#feebe7`) / `tomato.11` | `tomatoDark.3` (`#391714`) / `tomatoDark.11` | `tomato.11` / `tomatoDark.9` |
| `info` | In progress, informational | `blue.11` (`#0d74ce`) / `white` | `blueDark.11` (`#70b8ff`) / `blueDark.1` | `blue.3` / `blue.11` | `blueDark.3` / `blueDark.11` | `blue.11` / `blueDark.9` |
| `neutral` | Category, inactive, closed | `sand.11` / `white` | `sandDark.11` / `sandDark.1` | `sand.3` / `sand.11` | `sandDark.3` / `sandDark.11` | `sand.11` / `sandDark.9` |
| `ai` | AI-originated content only | `violet.11` (`#6550b9`) / `white` | `violetDark.11` (`#baa7ff`) / `violetDark.1` | `violet.3` / `violet.11` | `violetDark.3` / `violetDark.11` | `violet.11` / `violetDark.9` |

**Solid fills use step 11** (rule of DS-057). Radix step 9 on `grass` and `tomato` is too light under white text (below 4.5:1), so step 9 never carries text there. In the dark theme step 11 is a light tint, so the foreground is the dark scale's step 1. Step 9 is allowed as a non-text UI fill (a progress bar, a chart mark) with a step-12 label beside it. `warning` is the exception: amber 9 with amber 12 text, in both themes. Because amber 9 on a white or sand background is far below 3:1, a warning fill is never the only boundary: it always sits with `warning-border` (amber 11 in light) and its icon and text.

Badge default appearance is **subtle** (tinted background, role text, role icon, role border) because it is calmer in dense tables. The **solid** appearance is for the single most important state on a record (for example `overdue` in `RecordHeader`).

**Alternatives kept for the decision (D-10).** Direction B (Sand + Jade) maps `primary` to `jade.11` (dark `jade.9`), `link` to jade, and keeps the sand neutrals; its risk is a green primary button next to green "Available" badges. Direction C (Graphite + Iris) maps neutrals to `slate`, `primary` to `iris.9`, adds a dark sidebar in both themes, and would need the `ai` role moved off violet (for example to `plum`) and every AI screen re-tested. Either swap touches only primitive and semantic alias files (DS-007).

### A.6 Declared contrast pairs (amended 2026-10-29, Wave 7)

`contrast.pairs.json` is generated from a rule plus a hand list:
- **Auto:** every `X` with an `X-foreground`, and every `X-subtle` with `X-subtle-foreground`, for each role, as text (4.5:1). This includes `warning` (amber 9 with amber 12).
- **Hand list:** `foreground`/`background`, `foreground`/`card`, `muted-foreground`/`background`, `muted-foreground`/`muted`, `foreground-subtle`/`background`, `link`/`background`, `primary`/`background` (UI, 3:1), `ring`/`background` (3:1), `ring`/`primary` (3:1), `input`/`background` (3:1), `input`/`card` (3:1), each `X-border`/`X-subtle` (UI, 3:1), `ai`/`background` (text), `primary-foreground`/`primary-hover` and `/primary-active`.
- **Added 2026-10-29 (Wave 7), the pairs the first list missed (DS-058):**
  - `warning-foreground` (amber 12) on `warning` (amber 9), in both themes. The amber fill must always be read with amber 12 text.
  - Each solid `success`, `danger`, `info`, `neutral` and `ai` fill at step 11 with its `-foreground`, as text. A negative fixture (`grass` step 9 under white) must fail.
  - `link`/`card`, `link`/`muted`, `link`/`primary-subtle` (text).
  - `muted-foreground`/`card`, `foreground-subtle`/`muted`, `foreground-subtle`/`card` (text).
  - `ring`/`card`, `ring`/`muted`, `ring`/`primary-subtle` (UI, 3:1).
  - `input`/`muted` (UI, 3:1).
  - `success`, `danger`, `info`, `ai` solid (step 11) on `background` and on `card` as icon colour (UI, 3:1); `warning-border` (amber 11) on `background` and `card` (UI, 3:1).
  - `primary-subtle-foreground`/`primary-subtle` (text), `accent-foreground`/`accent` and `secondary-foreground`/`secondary` (text).
- Each pair is checked in light and dark (DS-005). A `-foreground` token with no pair fails CI (DS-006).
- Disabled controls are exempt from WCAG contrast, so they have no pair; DST-075 checks that a disabled primary is visibly different.

## Appendix B. Domain state mapping

Every enum value in [_vocabulary.md](../_vocabulary.md) §3–§11 maps to one feedback role, one lucide icon, one English label and one copy key (DS-013). 149 values. `StateBadge` always renders icon and label together (DS-014).

**Rules**
- **Role means urgency, not value.** `success` = done or healthy; `warning` = needs attention; `danger` = failed, lost or overdue; `info` = in progress or informational; `neutral` = category or inactive.
- **Categories are neutral.** Types, kinds, steps, rate basis, channel and movement method are not states, so they use `neutral` (except `manual`, a movement that needs a reason, which is `warning`).
- **Finding type tells severity; finding status tells process.** `confirmed` is `info` on purpose: a confirmed `new_damage` is bad news, and green would mislead. The type badge carries the severity.
- **AI wording.** A finding type label is a noun phrase. `AISuggestionPanel` prefixes it with "Possible …, needs your review" (`common.ai.possible`). The label alone is used only for human-confirmed findings.
- **Command status** uses the labels in vocabulary §6. `pending` is an ICU select on the command's pending verb (`reserve` → "Reserving…", otherwise "Saving…"); `rejected` takes `{reason}`.
- **Copy key** = `common.state.<group>.<valueInCamelCase>`. The group is shown in each heading below. Derived `awaiting acknowledgement` uses `awaitingAcknowledgement` (ask 1 in §5.z).
- **Unmapped value** → `common.state.unknown` ("Unknown status"), `neutral`, `circle-help` (DS-018).
- Icon names are lucide (web) and lucide-react-native (mobile) names. A test resolves every name in the pinned version (DS-041); a renamed icon fails CI, not production.
- Maximum label length is 32 characters in English; badges may wrap to two lines.

#### Asset stored state (`asset.state`) (vocabulary §3)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `available` | success | `circle-check` | Available | `common.state.asset.available` |
| `out` | info | `package-open` | Out | `common.state.asset.out` |
| `inspection` | warning | `scan-search` | In inspection | `common.state.asset.inspection` |
| `repair` | warning | `wrench` | In repair | `common.state.asset.repair` |
| `retired` | neutral | `archive` | Retired | `common.state.asset.retired` |
| `lost` | danger | `map-pin-off` | Lost | `common.state.asset.lost` |

#### Asset derived labels (computed, never stored) (vocabulary §3)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `reserved` | info | `calendar-clock` | Reserved | `common.state.assetDerived.reserved` |
| `returning` | info | `corner-down-left` | Returning | `common.state.assetDerived.returning` |
| `overdue` | danger | `calendar-x` | Overdue | `common.state.assetDerived.overdue` |
| `awaitingAcknowledgement` | warning | `pen-line` | Awaiting acknowledgement | `common.state.assetDerived.awaitingAcknowledgement` |

#### Condition grade (vocabulary §3)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `A` | success | `badge-check` | Grade A: as new | `common.state.grade.A` |
| `B` | success | `circle-check` | Grade B: minor wear | `common.state.grade.B` |
| `C` | warning | `circle-alert` | Grade C: visible wear | `common.state.grade.C` |
| `D` | danger | `triangle-alert` | Grade D: functional defect | `common.state.grade.D` |

#### Custody custodian type (vocabulary §3)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `stock_location` | neutral | `warehouse` | At stock location | `common.state.custodian.stockLocation` |
| `staff` | info | `user-round` | With staff | `common.state.custodian.staff` |
| `recipient` | info | `user-round-check` | With recipient | `common.state.custodian.recipient` |
| `vendor` | info | `store` | With vendor | `common.state.custodian.vendor` |

#### Movement method (vocabulary §3)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `scan` | neutral | `scan-line` | Scanned | `common.state.movement.scan` |
| `manual` | warning | `keyboard` | Entered manually | `common.state.movement.manual` |
| `link_ack` | neutral | `link` | Link acknowledgement | `common.state.movement.linkAck` |
| `signature` | neutral | `pen-tool` | Signature | `common.state.movement.signature` |
| `opening_balance` | neutral | `history` | Opening handover | `common.state.movement.openingBalance` |
| `system` | neutral | `cpu` | System | `common.state.movement.system` |

#### Rental status (`rental.status`) (vocabulary §4)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `draft` | neutral | `file-pen` | Draft | `common.state.rental.draft` |
| `reserved` | info | `calendar-check` | Reserved | `common.state.rental.reserved` |
| `active` | success | `circle-play` | Active | `common.state.rental.active` |
| `partially_returned` | warning | `package-minus` | Partly returned | `common.state.rental.partiallyReturned` |
| `completed` | success | `circle-check-big` | Completed | `common.state.rental.completed` |
| `cancelled` | neutral | `ban` | Cancelled | `common.state.rental.cancelled` |

#### Rental line status (`rental_line.status`) (vocabulary §4)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `reserved` | info | `calendar-check` | Reserved | `common.state.rentalLine.reserved` |
| `out` | info | `package-open` | Out | `common.state.rentalLine.out` |
| `returned` | success | `package-check` | Returned | `common.state.rentalLine.returned` |
| `released` | neutral | `circle-slash` | Released | `common.state.rentalLine.released` |

#### Reservation status (`reservation.status`) (vocabulary §4)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `held` | info | `hourglass` | Held | `common.state.reservation.held` |
| `active` | success | `calendar-check` | Active | `common.state.reservation.active` |
| `ended` | neutral | `check` | Ended | `common.state.reservation.ended` |
| `released` | neutral | `lock-open` | Released | `common.state.reservation.released` |

#### Rate basis (`rate_basis`) (vocabulary §4)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `daily` | neutral | `calendar` | Daily | `common.state.rateBasis.daily` |
| `weekly` | neutral | `calendar-range` | Weekly | `common.state.rateBasis.weekly` |
| `monthly` | neutral | `calendar-days` | Monthly | `common.state.rateBasis.monthly` |

#### Smart Action type (`action.type`) (vocabulary §5)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `DELIVER` | neutral | `truck` | Deliver | `common.state.actionType.DELIVER` |
| `COLLECT` | neutral | `arrow-down-to-line` | Collect | `common.state.actionType.COLLECT` |
| `RETURN` | neutral | `corner-down-left` | Return | `common.state.actionType.RETURN` |
| `INSPECT` | neutral | `scan-search` | Inspect | `common.state.actionType.INSPECT` |
| `REPAIR` | neutral | `wrench` | Repair | `common.state.actionType.REPAIR` |
| `REPLACE` | neutral | `replace` | Replace | `common.state.actionType.REPLACE` |
| `EXTEND` | neutral | `calendar-plus` | Extend | `common.state.actionType.EXTEND` |

#### Smart Action state (`action.state`) (vocabulary §5)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `requested` | neutral | `circle-dashed` | Requested | `common.state.action.requested` |
| `proposed` | info | `lightbulb` | Proposed | `common.state.action.proposed` |
| `approved` | success | `badge-check` | Approved | `common.state.action.approved` |
| `assigned` | info | `user-round-check` | Assigned | `common.state.action.assigned` |
| `executing` | info | `play` | In progress | `common.state.action.executing` |
| `verified` | success | `shield-check` | Verified | `common.state.action.verified` |
| `completed` | success | `circle-check-big` | Completed | `common.state.action.completed` |
| `blocked` | warning | `octagon-alert` | Blocked | `common.state.action.blocked` |
| `cancelled` | neutral | `ban` | Cancelled | `common.state.action.cancelled` |

#### Action blocked reason (`action.blocked_reason`) (vocabulary §5)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `awaiting_stock` | warning | `package-x` | Waiting for stock | `common.state.blockedReason.awaitingStock` |
| `awaiting_vendor` | warning | `store` | Waiting for vendor | `common.state.blockedReason.awaitingVendor` |
| `awaiting_customer` | warning | `user-round` | Waiting for customer | `common.state.blockedReason.awaitingCustomer` |
| `awaiting_approval` | warning | `stamp` | Waiting for approval | `common.state.blockedReason.awaitingApproval` |
| `awaiting_parts` | warning | `cog` | Waiting for parts | `common.state.blockedReason.awaitingParts` |

#### Action origin (`action.origin`) (vocabulary §5)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `operator` | neutral | `user-round` | Created by staff | `common.state.origin.operator` |
| `ai_proposal` | neutral | `sparkles` | AI suggestion | `common.state.origin.aiProposal` |
| `link_request` | neutral | `link` | From a link request | `common.state.origin.linkRequest` |
| `system` | neutral | `cpu` | Created by system | `common.state.origin.system` |

#### Command status (CMD-014) (vocabulary §6)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `pending` | info | `loader-circle` | {verb, select, reserve {Reserving…} other {Saving…}} | `common.state.command.pending` |
| `queued` | warning | `clock` | Queued: saved on this device | `common.state.command.queued` |
| `synced` | success | `circle-check` | Synced | `common.state.command.synced` |
| `rejected` | danger | `circle-x` | Rejected: {reason} | `common.state.command.rejected` |

#### Command path (CMD-004) (vocabulary §6)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `online-only` | neutral | `wifi` | Needs connection | `common.state.commandPath.onlineOnly` |
| `offline-capable` | neutral | `wifi-off` | Works offline | `common.state.commandPath.offlineCapable` |
| `link-api` | neutral | `link` | Link | `common.state.commandPath.linkApi` |

#### Evidence status (`evidence.status`) (vocabulary §7)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `captured` | warning | `hard-drive` | Saved on this device | `common.state.evidence.captured` |
| `uploading` | info | `cloud-upload` | Uploading | `common.state.evidence.uploading` |
| `stored` | success | `cloud-check` | Stored | `common.state.evidence.stored` |
| `integrity_failed` | danger | `shield-alert` | Integrity check failed | `common.state.evidence.integrityFailed` |
| `invalid_media` | danger | `file-warning` | Invalid media | `common.state.evidence.invalidMedia` |
| `upload_expired` | danger | `timer-off` | Upload expired | `common.state.evidence.uploadExpired` |
| `superseded` | neutral | `layers` | Replaced | `common.state.evidence.superseded` |

#### Evidence kind (`evidence.kind`) (vocabulary §7)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `photo` | neutral | `camera` | Photo | `common.state.evidenceKind.photo` |
| `video` | neutral | `video` | Video | `common.state.evidenceKind.video` |
| `document` | neutral | `file-text` | Document | `common.state.evidenceKind.document` |
| `signature` | neutral | `pen-tool` | Signature | `common.state.evidenceKind.signature` |

#### Evidence step (`evidence.step`) (vocabulary §7)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `dispatch` | neutral | `truck` | Dispatch | `common.state.evidenceStep.dispatch` |
| `handover` | neutral | `handshake` | Handover | `common.state.evidenceStep.handover` |
| `return` | neutral | `corner-down-left` | Return | `common.state.evidenceStep.return` |
| `inspection` | neutral | `scan-search` | Inspection | `common.state.evidenceStep.inspection` |
| `repair` | neutral | `wrench` | Repair | `common.state.evidenceStep.repair` |
| `vendor_pickup` | neutral | `package-open` | Vendor pickup | `common.state.evidenceStep.vendorPickup` |
| `vendor_completion` | neutral | `package-check` | Vendor completion | `common.state.evidenceStep.vendorCompletion` |
| `issue_report` | neutral | `flag` | Issue report | `common.state.evidenceStep.issueReport` |

#### Condition finding type (`ai.condition_finding.type`) (vocabulary §7)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `missing_angle` | warning | `camera-off` | Missing angle | `common.state.findingType.missingAngle` |
| `wrong_device` | danger | `monitor-x` | Wrong device | `common.state.findingType.wrongDevice` |
| `serial_unreadable` | warning | `eye-off` | Serial unreadable | `common.state.findingType.serialUnreadable` |
| `poor_quality` | warning | `image-off` | Poor quality | `common.state.findingType.poorQuality` |
| `new_damage` | danger | `triangle-alert` | New damage | `common.state.findingType.newDamage` |
| `missing_item` | danger | `package-x` | Missing item | `common.state.findingType.missingItem` |

#### Finding status (human or AI) (vocabulary §7)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `undecided` | warning | `circle-help` | Needs review | `common.state.finding.undecided` |
| `confirmed` | info | `circle-check` | Confirmed | `common.state.finding.confirmed` |
| `dismissed` | neutral | `circle-slash` | Dismissed | `common.state.finding.dismissed` |

#### AI proposal status (`ai.proposal.status`) (vocabulary §7)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `draft` | warning | `sparkles` | Draft: needs your review | `common.state.proposal.draft` |
| `accepted` | success | `circle-check` | Accepted | `common.state.proposal.accepted` |
| `edited_and_accepted` | success | `file-check` | Edited and accepted | `common.state.proposal.editedAndAccepted` |
| `rejected` | neutral | `ban` | Rejected | `common.state.proposal.rejected` |
| `expired` | neutral | `timer-off` | Expired | `common.state.proposal.expired` |

#### Link purpose (`link.purpose`) (vocabulary §8)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `handover_ack` | neutral | `pen-line` | Handover acknowledgement | `common.state.linkPurpose.handoverAck` |
| `recipient_device_page` | neutral | `smartphone` | Device page | `common.state.linkPurpose.recipientDevicePage` |
| `issue_report` | neutral | `flag` | Report an issue | `common.state.linkPurpose.issueReport` |
| `extension_request` | neutral | `calendar-plus` | Extension request | `common.state.linkPurpose.extensionRequest` |
| `vendor_assignment` | neutral | `store` | Vendor assignment | `common.state.linkPurpose.vendorAssignment` |
| `vendor_upload` | neutral | `cloud-upload` | Vendor upload | `common.state.linkPurpose.vendorUpload` |
| `preference_opt_out` | neutral | `mail-minus` | Email preferences | `common.state.linkPurpose.preferenceOptOut` |

#### Link state (`link.state`) (vocabulary §8)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `active` | success | `link` | Active | `common.state.link.active` |
| `used` | neutral | `circle-check` | Used | `common.state.link.used` |
| `expired` | neutral | `timer-off` | Expired | `common.state.link.expired` |
| `revoked` | danger | `link-2-off` | Revoked | `common.state.link.revoked` |

#### Discrepancy type (`discrepancy.type`) (vocabulary §9)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `accessory_missing` | warning | `cable` | Accessory missing | `common.state.discrepancyType.accessoryMissing` |
| `custody_fact_rejected` | danger | `shield-alert` | Custody record rejected | `common.state.discrepancyType.custodyFactRejected` |
| `wrong_unit_returned` | danger | `arrow-left-right` | Wrong unit returned | `common.state.discrepancyType.wrongUnitReturned` |
| `serial_mismatch_override` | warning | `triangle-alert` | Serial mismatch overridden | `common.state.discrepancyType.serialMismatchOverride` |

#### Discrepancy status (`discrepancy.status`) (vocabulary §9)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `open` | warning | `circle-alert` | Open | `common.state.discrepancy.open` |
| `resolved` | success | `circle-check` | Resolved | `common.state.discrepancy.resolved` |

#### Discrepancy resolution (`discrepancy.resolution`) (vocabulary §9)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `found` | success | `search-check` | Found | `common.state.resolution.found` |
| `charged_via_deposit` | info | `indian-rupee` | Charged to deposit | `common.state.resolution.chargedViaDeposit` |
| `written_off` | neutral | `file-x` | Written off | `common.state.resolution.writtenOff` |
| `data_corrected` | neutral | `pencil-line` | Data corrected | `common.state.resolution.dataCorrected` |

#### Ledger entry type (`ledger_entry.type`) (vocabulary §10)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `deposit_held` | info | `lock` | Deposit held | `common.state.ledger.depositHeld` |
| `deposit_released` | success | `lock-open` | Deposit released | `common.state.ledger.depositReleased` |
| `deposit_adjusted` | warning | `sliders-horizontal` | Deposit adjusted | `common.state.ledger.depositAdjusted` |
| `charge_posted` | neutral | `receipt-text` | Charge posted | `common.state.ledger.chargePosted` |
| `payment_recorded` | success | `indian-rupee` | Payment recorded | `common.state.ledger.paymentRecorded` |
| `reversal` | warning | `undo-2` | Reversal | `common.state.ledger.reversal` |

#### Amount qualifier (display) (vocabulary §10)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `estimated` | warning | `calculator` | Estimated | `common.state.qualifier.estimated` |
| `billed` | info | `receipt-text` | Billed | `common.state.qualifier.billed` |
| `collected` | success | `circle-check` | Collected | `common.state.qualifier.collected` |

#### Notice type (`notice.type`) (vocabulary §11)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `rental_reserved` | neutral | `calendar-check` | Rental reserved | `common.state.notice.rentalReserved` |
| `handover_acknowledged` | neutral | `pen-line` | Handover acknowledged | `common.state.notice.handoverAcknowledged` |
| `line_returned` | neutral | `package-check` | Line returned | `common.state.notice.lineReturned` |
| `return_due_soon` | warning | `calendar-clock` | Return due soon | `common.state.notice.returnDueSoon` |
| `return_overdue` | danger | `calendar-x` | Return overdue | `common.state.notice.returnOverdue` |
| `action_status_changed` | neutral | `refresh-cw` | Action status changed | `common.state.notice.actionStatusChanged` |
| `otp` | neutral | `key-round` | One-time code | `common.state.notice.otp` |

#### Delivery attempt status (`delivery_attempt.status`) (vocabulary §11)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `queued` | neutral | `clock` | Queued | `common.state.delivery.queued` |
| `sent` | info | `send` | Sent | `common.state.delivery.sent` |
| `delivered` | success | `mail-check` | Delivered | `common.state.delivery.delivered` |
| `bounced` | danger | `mail-x` | Bounced | `common.state.delivery.bounced` |
| `failed` | danger | `circle-x` | Failed | `common.state.delivery.failed` |

#### Channel (vocabulary §11)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `email` | neutral | `mail` | Email | `common.state.channel.email` |

#### Home severity (`homeSeverity`) (home-and-reports Appendix A)

| Value | Role | Icon (lucide) | English label | Copy key |
|---|---|---|---|---|
| `attention` | danger | `circle-alert` | Needs attention | `common.state.homeSeverity.attention` |
| `warning` | warning | `triangle-alert` | Warning | `common.state.homeSeverity.warning` |
| `info` | info | `info` | For information | `common.state.homeSeverity.info` |

## Appendix C. Typography, spacing, radius, elevation, motion, breakpoints, icons

### C.1 Typography

Fonts (DS-009, amended 2026-10-29, Wave 7: self-hosted only; the prototype's Google Fonts CDN link is a mock-only exception): **Inter** for UI text; **Noto Sans Devanagari / Telugu / Tamil / Kannada / Bengali** as per-script fallbacks, loaded per script on demand, with a line-height token per script (H-24, ADR-0016 amendment); **JetBrains Mono** for serials, asset IDs, `command_id` and codes. Tabular numerals (`font-variant-numeric: tabular-nums` on web; `fontVariant: ['tabular-nums']` on RN) for money, counts, dates, times and table number columns. Slashed or dotted zero in JetBrains Mono for serials. Fonts are self-hosted and bundled (no third-party font CDN); on mobile they ship in the app binary. Whether `tabular-nums` works with the bundled Inter on Android: verify in spike.

| Token | Size / line height (px) | Weight | Use |
|---|---|---|---|
| `text-xs` | 12 / 16 | 500 | Captions, badge text on dense tables. Never body text |
| `text-sm` | 14 / 20 | 400 / 500 | Web body in tables and forms, labels |
| `text-base` | 16 / 24 | 400 / 500 | Mobile body (minimum), web default body |
| `text-lg` | 18 / 28 | 600 | Card and section titles |
| `text-xl` | 20 / 28 | 600 | Page sections |
| `text-2xl` | 24 / 32 | 600 | Page title (`RecordHeader`) |
| `text-3xl` | 32 / 40 | 600 | Large numbers (`CountTile`), link-page title |
| `mono-sm` | 13 / 20 | 500 | Serials and IDs in rows |
| `mono-base` | 15 / 24 | 500 | Serials and IDs in headers and scan results |

**Per-script line-height tokens (DS-040, amended 2026-10-29, Wave 7).** The token is a multiplier of the font size; the resolved height is rounded up to a multiple of 4. It is chosen from the script of the text node (the `lang` of the element, else the detected script), not from the UI locale, so a Telugu customer name inside an English screen uses the Telugu token. When an element mixes scripts, it uses the largest multiplier present.

| Token | Scripts | Multiplier | Example at 14 px → 16 px |
|---|---|---|---|
| `lh-latin` | Latin | 1.5 | 21 → 24; 24 → 28 (the `text-*` table above keeps its fixed Latin values) |
| `lh-devanagari` | Devanagari (hi, mr) | 1.6 | 22.4 → 24; 25.6 → 28 |
| `lh-bengali` | Bengali | 1.6 | 24; 28 |
| `lh-tamil` | Tamil | 1.6 | 24; 28 |
| `lh-telugu` | Telugu | 1.7 | 24; 28 |
| `lh-kannada` | Kannada | 1.7 | 24; 28 |

Tall marks above and below the line (Telugu, Kannada) clip in fixed-height inputs, table rows, OTP cells and badges, so those use a minimum height plus padding, never a fixed height. Tab labels follow the copy rule of at most 10 English characters with a two-line wrap allowed; a state badge wraps and never truncates its state.

Rules:
- Line heights are multiples of 4. Every script uses its own token above (DS-040).
- Indic text has **no letter-spacing and no case transform** (DS-059): tracking breaks conjunct shaping, and uppercase styling has no meaning in these scripts. Tight tracking (−1%) applies only to Latin text at 24 px and above. Eyebrow labels and headings therefore do not use `uppercase` or `tracking-*` on copy-key text; serials and codes in `data-latin-only` elements may.
- Bundled weights are 400, 500 and 600 (DS-OQ-15 asks whether 400 and 600 are enough per Noto script).
- PDFs (labels, quotes, contracts, invoices) use a shaping-capable engine with these fonts embedded (DS-060).
- Weights 400, 500, 600 only.
- Latin digits for serials and amounts in every locale. Number and date formatting is explicit (`en-IN`, numbering system `latn`), never the device default ([Appendix G](#appendix-g-content-and-i18n-rules)).
- Text uses `rem` on web and respects the system font scale on mobile; layouts must survive 200% (DS-038). Do not set `allowFontScaling={false}` except on the scan-frame overlay.

### C.2 Spacing (8px grid)

| Token | px / dp | Tailwind class suffix | Use |
|---|---|---|---|
| `space-half` | 4 | `1` | **Inline gaps only**: icon to label, badge internals, stacked caption |
| `space-1` | 8 | `2` | Tight gap, field label to field |
| `space-2` | 16 | `4` | Default gap, card padding on mobile |
| `space-3` | 24 | `6` | Section gap, card padding on web |
| `space-4` | 32 | `8` | Large section gap |
| `space-5` | 40 | `10` | Page padding on xl |
| `space-6` | 48 | `12` | Touch-target height on mobile |
| `space-8` | 64 | `16` | Page-level spacing |

The Tailwind classes keep Tailwind's own 4px unit so copied shadcn and RNR code works; the **lint** (DS-008) allows only even suffixes (`2, 4, 6, 8, 10, 12, 16, …`) and allows suffix `1` (4px) only on inline `gap-*` between an icon and its label. `p-3`, `p-5`, `mt-[13px]` are errors. Copied shadcn/RNR components are edited on import to meet this.

### C.3 Size, radius, elevation, z-index

| Group | Tokens |
|---|---|
| Control height | `sm` 32 (web dense tables only), `md` 40, `lg` 48 (mobile default), `xl` 56 (mobile primary). Web primary action: ≥ 44. Mobile: all ≥ 48 hit area (DS-035) |
| Radius | `radius-sm` 4, `radius-md` 8 (`--radius`), `radius-lg` 12, `radius-xl` 16, `radius-full` |
| Elevation | `elev-0` none · `elev-1` raised card (1px border + soft shadow) · `elev-2` popover/menu · `elev-3` modal and sheet. In dark mode, elevation is a lighter surface plus a border, not a shadow. RN: shadow props on iOS, `elevation` on Android |
| z-index | `z-base` 0 · `z-sticky` 10 · `z-overlay` 20 · `z-modal` 30 · `z-toast` 40 |

### C.4 Motion and reduced motion

| Token | Value | Use |
|---|---|---|
| `duration-fast` | 100 ms | Hover, press, checkbox |
| `duration-base` | 200 ms | Popover, accordion, badge change |
| `duration-slow` | 300 ms | Sheet and dialog enter |
| `ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Default |
| `ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | Leaving elements |

Reduced motion (DS-011): web sets all `--duration-*` to `0.01ms` under `prefers-reduced-motion: reduce`. Mobile reads the OS setting (`AccessibilityInfo.isReduceMotionEnabled`; the animation library's reduced-motion hook is also an option; verify in spike) and passes it to composites. Effects: no slide or scale transitions (opacity changes become instant), spinners become a static icon with the text label, skeletons are static, `ScanSheet` success feedback does not flash. Motion never carries meaning that text does not.

### C.5 Breakpoints and size classes

| Platform | Tokens | Notes |
|---|---|---|
| Web | `sm` 640 · `md` 768 · `lg` 1024 · `xl` 1280 | Mobile-first `min-width`. Admin is designed at lg/xl, usable at md |
| Link pages | 360–480 px content width | Designed first at 360. Single column, max content width 480 px, centered above that |
| Mobile | `compact` < 380dp · `regular` ≥ 380dp | `useSizeClass()` hook from `packages/ui-native`; layouts change at this point, not per device |

### C.6 Icons

- **Library:** `lucide-react` (web) and `lucide-react-native` (mobile). No second icon set.
- **Sizes:** 16 (inline with `text-sm`), 20 (buttons, badges), 24 (navigation, empty states). Stroke width 2 (default). Icons inherit `currentColor` from a token class on web; on mobile pass the colour from `native/theme.ts`.
- **Accessibility:** an icon next to a text label is decorative (`aria-hidden="true"` / hidden from assistive technology on mobile). An icon-only control has an accessible name. Every status icon has a text label next to it (DS-041).
- **Direction:** icons that imply direction (`arrow-*`, `corner-down-left`) are used as in LTR; RTL is not in scope.
- **No bell:** notification-bell and inbox icons are not used ([§2.1](#21-non-overlap-check)).


## Appendix D. Primitive inventory

Rule (DS-046): every primitive used by a composite is listed with its shadcn component, its RNR component, the gap, and a named substitute. RNR facts below come from the public RNR docs as remembered; **every RNR availability claim is "verify in spike"** until `RESULT.md` confirms it. Components are copied into `packages/ui-web` / `packages/ui-native` (shadcn and RNR are copy-in, not dependencies), then edited to the grid, tokens and copy-key rules.

| Primitive | shadcn/ui (web) | RNR (mobile) | Gap | Named substitute / plan | Verify in spike |
|---|---|---|---|---|---|
| Button, IconButton | `Button` | `Button` | None | Edit sizes to the 48dp / 44px targets (DS-035) | No |
| Text / typography | native elements | `Text` | None | Tokens from C.1 | No |
| Input, Textarea | `Input`, `Textarea` | `Input`, `Textarea` | None | `Textarea` only for typed reasons and notes, never message composers | No |
| Label, Form field | `Label`, `Form` (react-hook-form `Controller`) | `Label`; no form wrapper | Form wrapper | Own thin `Form` for RN around react-hook-form + zod, same slot names | Yes |
| Checkbox, Radio group, Switch | `Checkbox`, `RadioGroup`, `Switch` | `Checkbox`, `RadioGroup`, `Switch` | None | | Yes (availability) |
| Select | `Select` | `Select` | RN select renders through the portal | Needs `PortalHost` at app root | Yes (portal on New Architecture) |
| Combobox / searchable select | `Popover` + `Command` | none | No searchable select | Select with a search field in a bottom sheet (`@gorhom/bottom-sheet`) | Yes |
| Badge | `Badge` | `Badge` | Needs icon + label slots | Wrapped by `StateBadge` | No |
| Card | `Card` | `Card` | None | | No |
| Alert | `Alert` | `Alert` | None | Base of `OfflineBanner`, `ApprovalBanner`, `ErrorState` | No |
| Separator, Skeleton, Progress | `Separator`, `Skeleton`, `Progress` | `Separator`, `Skeleton`, `Progress` | Skeleton animation | Static under reduced motion (DS-011) | Yes (availability) |
| Tabs, Accordion, Collapsible | `Tabs`, `Accordion`, `Collapsible` | `Tabs`, `Accordion`, `Collapsible` | None | | Yes (availability) |
| Dialog, Alert dialog | `Dialog`, `AlertDialog` | `Dialog`, `AlertDialog` | Portal and native-modal stacking | `ConfirmDangerous` uses `AlertDialog` | Yes (portal above native modal) |
| Popover, Tooltip, Hover card | `Popover`, `Tooltip`, `HoverCard` | `Popover`, `Tooltip`, `HoverCard` | Tooltips do not exist on touch | Never put essential text in a tooltip (DS-028) | Yes |
| Dropdown menu, Context menu | `DropdownMenu`, `ContextMenu` | `DropdownMenu`, `ContextMenu` | Long-press menus are hard to discover on touch | Use only for secondary actions; overflow in `PrimaryActionBar` | Yes |
| Sheet / drawer | `Sheet` | none | **No bottom sheet** | `@gorhom/bottom-sheet` (needs Reanimated + gesture handler). Own `Sheet` wrapper with the same slots as shadcn `Sheet` | Yes (v5 on New Architecture) |
| Toast | `Sonner` | none | **No toast** | Evaluate `sonner-native`. Policy: no toast carries essential state (DS-014) | Yes |
| Data table | `Table` + TanStack Table (manual mode) | none | **No table** | `RecordList` on FlashList (rows are `AssetCard`-style cards). Sorting and filtering are SQL, so FlashList receives ordered rows (DS-021) | Yes (FlashList v2 on New Architecture) |
| Command palette | `Command` (cmdk) | none | **No command palette** | Web: `Command` for quick search. Mobile: a search screen (owned by `search-and-history`), not a palette | No |
| Sidebar | `Sidebar` | none | **No sidebar** | Web: `Sidebar`. Mobile: bottom tabs from the navigation library (owned by `app-shell`) | No |
| Date picker | `Calendar` (react-day-picker) + `Popover` | none | **No date picker** | Mobile: native picker (`@react-native-community/datetimepicker`) for single dates, plus typed entry; a range is two fields (DS-031) | Yes |
| OTP input | `InputOTP` (input-otp) | `Input` | RN has no segmented OTP | Single `Input` with `textContentType="oneTimeCode"` / `autoComplete="sms-otp"`; link pages are web only, so low risk | No |
| Avatar | `Avatar` | `Avatar` | None | Initials only; no profile photos in P0 | No |
| Breadcrumb, Pagination | `Breadcrumb`, `Pagination` | none | Not needed on mobile | Mobile uses back navigation and infinite scroll over FlashList | No |
| Scroll area | `ScrollArea` | RN `ScrollView` / FlashList | None | | No |
| Camera preview | none | none | Not an RNR concern | `react-native-vision-camera` (code scanner) inside `ScanSheet` | Yes (spike question) |
| Signature canvas | none | none | Not in either library | Web: `<canvas>` with pointer events. Mobile: `react-native-skia` or an SVG path capture. Typed-name alternative is the accessible path (DS-024) | Yes |
| Virtualized list | n/a (TanStack Virtual if needed) | none (RN `FlatList`) | Performance | **FlashList** | Yes |


## Appendix E. Composite specs

All 35 composites in [_vocabulary.md §12](../_vocabulary.md#12-design-system-composites), plus the 11 Wave 7 composites in [E.8](#e8-wave-7-composites-and-extensions-2026-10-29) (DS-051; the vocabulary update is requested in §5.z). Names and slots are identical on web (`packages/ui-web`) and mobile (`packages/ui-native`); implementations are separate (DS-019). Composites are presentational: they take view-model props produced by SDK selectors and never import the SDK (DS-045). Every visible string is a copy key ([Appendix G](#appendix-g-content-and-i18n-rules)).

**Compound API pattern.** A root component plus named slot parts, no prop explosion. Example (identical on both platforms):

```tsx
<RecordHeader>
  <RecordHeader.Title>Dell Latitude 5440</RecordHeader.Title>
  <RecordHeader.Identifier>GL-LT-00231</RecordHeader.Identifier>   {/* mono */}
  <RecordHeader.State><StateBadge group="asset" value="out" /></RecordHeader.State>
  <RecordHeader.Meta>With Acme Pvt Ltd · due 3 Nov 2026</RecordHeader.Meta>
  <RecordHeader.Queued status="queued" />                          {/* CMD-016 marker */}
</RecordHeader>
```

**Common contract for all interactive composites:** keyboard operable on web with a visible focus ring (DS-036); targets per DS-035; copy via keys; colours via tokens; story per variant and state (DS-019); axe clean (DS-037); behaviour at size classes documented (DS-012).

**Abbreviations.** *A11y* = accessibility contract. *Used by* names specs (existing or planned).

### E.1 Status and feedback

#### StateBadge (W, M, L)
- **Purpose:** show one domain state as role colour + icon + label from the state map (Appendix B).
- **Slots:** `StateBadge` (props `group`, `value`, optional `appearance`, `size`) · `.Icon` · `.Label` (overrides allowed only for ICU params such as `{reason}`).
- **Variants:** `appearance`: `subtle` (default) · `solid`; `size`: `sm` (table) · `md`.
- **States:** mapped; unmapped → "Unknown status" (DS-018); `loading` → `LoadingSkeleton` pill.
- **A11y:** text label always present; icon `aria-hidden`; no `role="status"` on static badges (avoids chatter). Contrast per A.6.
- **Do:** pick group/value from the vocabulary only. **Don't:** colour a badge by hand; use a badge as a button.
- **Used by:** every spec.

#### StatusChip (W, M, L)
- **Purpose:** the command status of one write: `pending`, `queued`, `synced`, `rejected` (CMD-014).
- **Slots:** `StatusChip` (props `status`, `pendingVerb`, `reason`, `code`) · `.Icon` · `.Label` · `.Detail` (age, for the outbox) · `.Action` ("Edit and resubmit" / "Discard" for `rejected`, CMD-015).
- **Variants:** `inline` (next to a record) · `row` (outbox list).
- **States:** the four statuses. Labels: "Reserving…"/"Saving…", "Queued: saved on this device", "Synced", "Rejected: {reason}" (DS-016).
- **A11y:** a polite live region (`role="status"` / `accessibilityLiveRegion="polite"` and an iOS announcement) speaks the new label on change, without moving focus (DS-015). `rejected` is polite too; the rejection stays on screen with its action. Spinner is a static icon under reduced motion.
- **Do:** show it only for the user's own pending or rejected commands, plus a brief `synced`. **Don't:** show `synced` forever; announce on first render.
- **Used by:** commands-and-sync (outbox), rental-golden-path, smart-actions, evidence-video-ai, every command-issuing screen.

#### OfflineBanner (W, M)
- **Purpose:** tell the user the device is offline and what still works.
- **Slots:** `OfflineBanner` · `.Message` · `.Action` (optional "Retry").
- **Variants:** `app` (top of shell) · `inline` · `compact` (mobile: short message plus a "What works?" disclosure, DS-056). (amended 2026-10-29, Wave 7)
- **States:** hidden online; visible offline; `syncing` when reconnecting.
- **A11y:** appears via a polite live region once per transition; not a modal; does not steal focus. Text: `common.offline.banner`.
- **Do:** pair online-only actions with `DisabledReason` "Needs connection". **Don't:** use danger red; offline is expected.
- **Used by:** app-shell, commands-and-sync, all screens.

#### StaleLabel (W, M)
- **Purpose:** show how fresh the data is when sync is behind.
- **Slots:** `StaleLabel` · `.Time` · `.Hint`.
- **Variants:** `subtle` text; `warning` when beyond a threshold set by the SDK.
- **States:** fresh (hidden) · stale · unknown.
- **A11y:** text only; not announced on tick.
- **Do:** show "Updated {time}". **Don't:** show it on rows that are fine.
- **Used by:** home-and-reports, rental lists, record headers.

#### EmptyState (W, M, L)
- **Purpose:** explain why a list is empty and offer one next step.
- **Slots:** `EmptyState` · `.Icon` · `.Title` · `.Body` · `.Action`.
- **Variants:** `first-run` (explain what goes here and the one create action) · `filtered` (clear filters).
- **A11y:** heading level supplied by the page; the action is a normal button.
- **Do:** one action. **Don't:** illustrations that hold meaning; invite-your-team nudges that look like chat.
- **Used by:** all list screens.

#### ErrorState (W, M, L)
- **Purpose:** a load failed.
- **Slots:** `ErrorState` · `.Icon` · `.Title` · `.Body` · `.Action` (Retry) · `.Code` (error code, mono, small).
- **Variants:** `page` · `inline`.
- **A11y:** `role="alert"` only for page-level failures; the retry button gets focus on page-level errors.
- **Do:** reuse `cmd.error.*` copy for coded errors. **Don't:** show stack traces.
- **Used by:** all screens.

#### LoadingSkeleton (W, M, L)
- **Purpose:** hold layout while data loads.
- **Slots:** `LoadingSkeleton` (props `shape`: `line` · `card` · `row` · `badge`).
- **A11y:** one `aria-busy` / "Loading" label per region, not per bar. Static under reduced motion (DS-011).
- **Do:** match the final layout. **Don't:** shimmer for more than the load.
- **Used by:** all lists and detail pages.

#### DisabledReason (W, M, L)
- **Purpose:** explain why an action is unavailable (DS-028).
- **Slots:** `DisabledReason` · `.Text` · wraps the action as `DisabledReason.Target`.
- **Variants:** `inline` (below the control) · `summary` (in `PrimaryActionBar`).
- **A11y:** the control is `aria-disabled` and stays focusable so the reason can be reached; `aria-describedby` / `accessibilityHint` points at the visible text. Never tooltip-only.
- **Do:** say what fixes it ("Needs connection", "Add a deposit first"). **Don't:** hide the action and the reason both.
- **Used by:** every spec with permission, state or connectivity limits.

#### ConfirmDangerous (W, M)
- **Purpose:** confirm a dangerous transition (deposit forfeiture, retirement, discard queued changes) per PRD §3.4.
- **Slots:** `ConfirmDangerous` · `.Title` · `.Consequence` · `.Confirm` · `.Cancel`.
- **Variants:** `standard` · `typed` (user types the asset ID for irreversible actions, only if a spec requires).
- **A11y:** web `role="alertdialog"`, focus starts on Cancel, Esc cancels, focus trap and return. Mobile: focus on Cancel, back gesture cancels. Confirm label is the verb ("Retire asset"), never "OK" (DS-029).
- **Do:** state what changes and what cannot be undone. **Don't:** use for routine saves.
- **Used by:** asset-catalog, rental-finance, workspace-and-team, commands-and-sync (sign out with unsynced changes).

### E.2 Records and layout

#### RecordHeader (W, M)
- **Purpose:** top of every detail page: what it is, its state, who has it.
- **Slots:** `RecordHeader` · `.Title` · `.Identifier` (mono) · `.State` · `.Custodian` · `.Meta` · `.Queued` · `.Actions` (hosts `PrimaryActionBar` on web).
- **Variants:** `asset` · `rental` · `action` · `customer` (the slots are the same).
- **States:** normal; queued (shows server-confirmed state + queued marker, never the intended state: DS-017); loading skeleton.
- **A11y:** the title is the page `h1`; the state badge is read after the title; queued marker is a polite live region.
- **Do:** answer "current state, custodian/location" first (PRD §3.4). **Don't:** put more than one `solid` badge here.
- **Used by:** asset-catalog, rental-golden-path, smart-actions, customers, vendors.

#### DetailLayout (W, M)
- **Purpose:** the standard detail page structure: header, main sections, side panel, history.
- **Slots:** `DetailLayout` · `.Header` · `.Main` · `.Side` · `.History` (hosts `ActionTimeline`) · `.Footer` (hosts `PrimaryActionBar` on mobile).
- **Variants:** `two-pane` (≥ lg) · `stacked` (< lg and mobile).
- **A11y:** landmarks: `main` for `.Main`, `aside` for `.Side`; skip link to `.History`.
- **Do:** the order is current state, custodian, next action, financial impact, history (PRD §3.4). **Don't:** add tabs that hide state.
- **Used by:** asset-catalog, rental-golden-path, smart-actions, customers, vendors, rental-finance.

#### PrimaryActionBar (W, M)
- **Purpose:** show the one primary action for the screen plus secondary actions (DS-027).
- **Slots:** `PrimaryActionBar` · `.Primary` (one) · `.Secondary` (0–2) · `.Overflow` · `.Reason` (a `DisabledReason`).
- **Variants:** `sticky-bottom` (mobile, web < md) · `inline-top` (web ≥ md).
- **States:** primary available · primary disabled with reason · pending (label becomes the pending verb) · hidden.
- **A11y:** the primary is first in tab order inside the bar; sticky bar never covers focused content (scroll padding); safe-area insets on mobile.
- **Do:** one primary per screen. **Don't:** two primary-coloured buttons.
- **Used by:** every screen with an action.

#### AssetCard (W, M)
- **Purpose:** one asset in a list or picker: identity, state, custodian, due date.
- **Slots:** `AssetCard` · `.Image` (optional) · `.Title` · `.Serial` (mono) · `.State` (`StateBadge`, plus derived label) · `.Custodian` · `.Due` (`OrgDate`) · `.Action`.
- **Variants:** `row` (lists) · `compact` (pickers) · `selected`.
- **A11y:** the card is one link or one button, not nested interactive elements; accessible name = title + serial + state.
- **Do:** show derived labels (`overdue`, `awaiting acknowledgement`) via `StateBadge group="assetDerived"`. **Don't:** show a stored `available` state together with `reserved` as if both were stored.
- **Used by:** asset-catalog, rental-golden-path, smart-actions, search-and-history, home-and-reports.

#### CountTile (W, M)
- **Purpose:** one number with a label that links to a filtered list (home, reports).
- **Slots:** `CountTile` · `.Value` (tabular) · `.Label` · `.Delta` (optional) · `.Link`.
- **Variants:** `neutral` · `attention` (warning/danger border, never colour alone: includes an icon).
- **A11y:** spoken as "{label}: {count}" (`common.count.label`); the whole tile is one link.
- **Do:** link to the filtered `DataTable`/`RecordList` that explains the number. **Don't:** show a count that cannot be drilled into.
- **Used by:** home-and-reports, app-shell.

#### DataTable (W only)
- **Purpose:** dense, sortable, filterable list for admin screens.
- **Slots:** `DataTable` · `.Toolbar` (filters, search) · `.Header` · `.Row` · `.Cell` · `.Pagination` · `.Empty` · `.RowActions`.
- **Props that matter:** `query` (`sort`, `filters`, `page`) in, `onQueryChange` out. Rows arrive already sorted, filtered and paged by the SDK query (local SQLite SQL) or server (DS-021).
- **Variants:** `comfortable` · `dense` (sm control height). No board, kanban or card-grouping variant.
- **States:** loading · empty (first run, filtered) · populated · stale · error · row `selected`.
- **A11y:** semantic `table`; sort headers are buttons with `aria-sort`; sort changes announced (DS-022); row actions reachable by keyboard; result count announced (`common.table.rows`).
- **Do:** use TanStack Table in manual mode only for column/state plumbing. **Don't:** call `.sort()` or `.filter()` on row data in JS.
- **Used by:** asset-catalog, customers, rental-golden-path, smart-actions, rental-finance, search-and-history, vendors, notifications (delivery log), workspace-and-team.

#### RecordList (M only)
- **Purpose:** mobile list of records, virtualised.
- **Slots:** `RecordList` · `.Item` · `.Header` · `.Footer` · `.Empty` · `.SectionHeader`.
- **Props:** same `query` / `onQueryChange` as `DataTable`; built on FlashList.
- **Variants:** `plain` · `grouped by state` (section headers are labels, not draggable columns).
- **A11y:** each item is one accessible element; list announces the item count; supports font scale 200% (DS-038).
- **Do:** order by the query. **Don't:** group items into draggable lanes.
- **Used by:** asset-catalog, rental-golden-path, smart-actions, search-and-history, commands-and-sync (outbox).

### E.3 Capture and evidence

#### ScanSheet (M) and ScanField (W)
- **Purpose:** identify a unit by QR/barcode scan with a manual alternative. `ScanSheet` is a camera sheet on mobile; `ScanField` is an input that accepts keyboard-wedge scanners and typing on web.
- **Slots:** `ScanSheet`/`ScanField` · `.Viewfinder` (mobile) / `.Input` (web) · `.Result` · `.Feedback` · `.Manual` · `.ManualReason` · `.Torch` (mobile) · `.Close`.
- **Variants:** `single` (one unit) · `continuous` (scan several; list of results).
- **States:** ready · scanning · matched · no match · wrong unit (the SDK returns `SERIAL_MISMATCH`) · camera permission denied → manual shown · offline (still works) · manual entry.
- **Feedback** (DS-025): text ("Scanned GL-LT-00231"), plus haptic (mobile) and sound where enabled; text always, polite announcement. Failure uses a different haptic pattern and different text, not colour alone.
- **Manual** (DS-026): always reachable; picking or typing a serial requires a reason (movement method `manual`).
- **A11y:** the viewfinder is `accessibilityElementsHidden` with an equivalent announced instruction; the manual button is first in focus order for screen-reader users; the torch has a toggle state label; no timing-dependent UI.
- **Do:** treat scanning as a speed path (PRD §3.4). **Don't:** make the camera a dependency.
- **Used by:** rental-golden-path, asset-catalog, smart-actions, vendors, onboarding-and-import (opening handover).

#### AccessoryChecklist (W, M, L)
- **Purpose:** confirm accessories handed out or returned (charger, bag).
- **Slots:** `AccessoryChecklist` · `.Item` (`.Name`, `.Status`, `.Note`) · `.Summary`.
- **Variants:** `handover` · `return`.
- **States:** each item is `present` or `missing` (never pre-checked); incomplete; complete. A `missing` item on return can raise a typed discrepancy `accessory_missing` through the owning spec.
- **A11y:** a group with a name; each item is a checkbox or a two-option radio; progress is `common.accessory.progress` (polite).
- **Do:** require an explicit choice per item. **Don't:** default to all present.
- **Used by:** rental-golden-path, service-and-replacement.

#### EvidenceCapture (M, W)
- **Purpose:** take photos, video or a document at the physical moment, offline-first.
- **Slots:** `EvidenceCapture` · `.Prompt` (what to capture, by `evidence.step`) · `.Preview` · `.Retake` · `.Save` · `.Status` (`StateBadge group="evidence"`).
- **States:** ready · capturing · `captured` (saved on this device) · permission denied (file picker on web) · storage low.
- **A11y:** the prompt names the required angle in text; capture button labelled; video has stop control and elapsed time text; a live region announces "Saved on this device".
- **Do:** show `captured` honestly (not "uploaded"). **Don't:** auto-upload without status.
- **Used by:** rental-golden-path, evidence-video-ai, service-and-replacement, vendors.

#### EvidenceUploader (W, M, L)
- **Purpose:** attach and upload files with progress and recovery (including vendor and link uploads).
- **Slots:** `EvidenceUploader` · `.Dropzone` / `.Picker` · `.Item` (`.Name`, `.Progress`, `.Status`, `.Action`) · `.Limits`.
- **States:** the seven `evidence.status` values; recovery action for `integrity_failed`, `invalid_media`, `upload_expired` (DS-032); limits shown (`MEDIA_LIMIT_EXCEEDED`).
- **A11y:** progress is `role="progressbar"` with value; status changes announced politely; dropzone has a keyboard-operable button.
- **Do:** show the limit before upload. **Don't:** discard failed items silently.
- **Used by:** evidence-video-ai, vendors, service-and-replacement, secure-links.

#### EvidenceGrid (W, M, L)
- **Purpose:** view the evidence of a step.
- **Slots:** `EvidenceGrid` · `.Item` (`.Thumb`, `.Kind`, `.Step`, `.Status`, `.Meta`) · `.Empty` · `.Viewer`.
- **Variants:** `grid` · `compare` (before/after, side by side, used with `AISuggestionPanel`).
- **A11y:** each thumb has alt text from kind + step + time; viewer traps focus; keyboard arrows move between items.
- **Do:** show status on every item (DS-032). **Don't:** show a thumbnail for `integrity_failed` evidence as if valid.
- **Used by:** evidence-video-ai, rental-golden-path, service-and-replacement, vendors.

#### SignaturePad (M, W, L)
- **Purpose:** record a recipient's acknowledgement.
- **Slots:** `SignaturePad` · `.Canvas` · `.Clear` · `.TypedName` · `.TypedConfirm` · `.Switch` ("Type your name instead" / "Draw signature instead") · `.Submit`.
- **Output:** `{method: 'drawn' | 'typed', name}` (DS-024); the signer name is required in both.
- **States:** empty · drawn · typed · invalid (no name) · disabled with reason.
- **A11y:** the typed path is a normal text input and checkbox, equal in prominence, reachable without pointer; the canvas has a text label and is skipped by screen-reader users via the switch; drawn strokes are not required for success.
- **Do:** make the typed path one tap away. **Don't:** require a stylus.
- **Used by:** rental-golden-path (GP-016), secure-links (acknowledgement page).

### E.4 AI, history, exceptions

#### AISuggestionPanel (W, M)
- **Purpose:** show AI-generated findings for human review, apart from human findings.
- **Slots:** `AISuggestionPanel` · `.Title` ("AI suggestion: needs your review") · `.Finding` (type `StateBadge`, evidence reference, explanation) · `.Confirm` · `.Edit` · `.Dismiss` · `.Notice` ("Nothing changes until you confirm").
- **Variants:** `findings` (condition comparison) · `inline`.
- **States:** `undecided` · `confirmed` · `dismissed` (finding status); loading ("analysing"); failed (offers manual comparison).
- **Separation** (DS-023): own container with the `ai` colour family, a dashed border and a sparkle icon; placed after, never mixed into, the human findings list; the label "Possible …, needs your review" for each finding.
- **A11y:** a labelled region (`aria-labelledby` → title); decisions announced politely; no auto-focus; never auto-applies.
- **Do:** link every finding to its evidence frame. **Don't:** show a confidence number as a verdict; allow free-text prompting.
- **Used by:** evidence-video-ai, ai-intake.

#### AIProposalCard (W, M)
- **Purpose:** show an AI intake proposal (a typed Smart Action draft) for acceptance or edit.
- **Slots:** `AIProposalCard` · `.Source` (the free text typed into the form) · `.Proposal` (typed fields) · `.Status` (`StateBadge group="proposal"`) · `.Accept` · `.EditAndAccept` · `.Reject`.
- **States:** the five `ai.proposal.status` values; `draft` shows "Draft: needs your review".
- **A11y:** same region contract as `AISuggestionPanel`; the proposed typed fields are a read-only definition list until Edit.
- **Do:** show what will be created before accept. **Don't:** commit anything without the human action ("AI never commits").
- **Used by:** ai-intake.

#### ActionTimeline (W, M, L)
- **Purpose:** read-only history of typed events of one record (action, rental, asset).
- **Slots:** `ActionTimeline` · `.Event` (`.Time` as `OrgDate`, `.Actor`, `.Kind`, `.Summary`, `.Link`) · `.Empty` · `.LoadMore`.
- **Constraints** (DS-020): **no input box**, no composer, no reply, no reactions. Events are typed; any note is a typed field of an event, entered in that event's own form, not here.
- **Variants:** `full` · `compact` (last 3, with link).
- **A11y:** an ordered list; each event reads "time, actor, summary"; `LoadMore` is a button; "History" is the region label.
- **Do:** newest first, org-timezone times. **Don't:** add a text field "for convenience".
- **Used by:** smart-actions, rental-golden-path, asset-catalog, search-and-history, vendors (via link).

#### DiscrepancyList (W, M)
- **Purpose:** list typed discrepancies on an asset or rental line and their resolution.
- **Slots:** `DiscrepancyList` · `.Item` (`.Type`, `.Status`, `.LinkedRecord`, `.Resolution`, `.Resolve`) · `.Empty`.
- **States:** `open` · `resolved` (with `discrepancy.resolution`).
- **A11y:** list; each item has type, status, linked record in its name; resolve button labelled with the type.
- **Do:** link to the asset or line. **Don't:** add a comment thread (guardrails §2).
- **Used by:** rental-golden-path, commands-and-sync (CMD-022), asset-catalog, rental-finance.

#### ApprovalBanner (W, M)
- **Purpose:** tell the user an action awaits approval by another authorised user.
- **Slots:** `ApprovalBanner` · `.Message` · `.Detail` · `.Approve` · `.Reject` (shown only when `can()` allows; the server decides).
- **A11y:** polite live region on appearance; actions labelled with the action name.
- **Do:** show what awaits approval and which permission can approve it. **Don't:** collect free-text discussion.
- **Used by:** smart-actions, rental-finance, extensions.

#### ConflictAlternatives (W, M, L)
- **Purpose:** after `RESERVATION_CONFLICT`, offer available alternative units or dates.
- **Slots:** `ConflictAlternatives` · `.Title` · `.Reason` · `.Option` (an `AssetCard` + date window) · `.Action`.
- **A11y:** announced via the rejection's `StatusChip`; options are a list of buttons.
- **Do:** offer the nearest valid options first. **Don't:** hide the conflict reason.
- **Used by:** rental-golden-path, extensions, service-and-replacement.

### E.5 Money and dates

#### MoneyAmount (W, M, L)
- **Purpose:** display money from integer paise (INR only in P0).
- **Slots:** `MoneyAmount` (props `paise`, `qualifier?`, `sign?`) · `.Value` · `.Qualifier` (`StateBadge group="qualifier"` or plain text).
- **Rules** (DS-030): `Intl`-based en-IN grouping applied to integer rupees and paise computed by integer division (no float); Latin digits; tabular numerals; `₹` prefix; negative as "−₹500.00" with `common.money.negative` spoken label; `compact` hides ".00" in lists, `exact` always shows two decimals (ledgers, `PriceBreakdown`).
- **Variants:** `compact` · `exact` · `emphasis`.
- **A11y:** `aria-label` from `common.money.spoken` plus qualifier ("estimated"). The qualifier is text, not colour.
- **Do:** pass the qualifier for any amount that is not final (H-18: late fees accrue as `estimated`). **Don't:** format with `toFixed` or `Number`.
- **Used by:** rental-finance, rental-golden-path, home-and-reports, smart-actions.

#### PriceBreakdown (W, M, L)
- **Purpose:** explain a total line by line (rate basis, periods, deposit, charges).
- **Slots:** `PriceBreakdown` · `.Line` (`.Label`, `.Basis`, `.Amount`) · `.Subtotal` · `.Total` · `.Note`.
- **States:** `preview` (from `pricing.preview`, `estimated`) · `final` (`billed`) · loading.
- **Variants:** default · `gst` (taxable value, CGST + SGST or IGST, total; DS-055). (amended 2026-10-29, Wave 7)
- **A11y:** a table or definition list; total announced last.
- **Do:** align amounts to a tabular column. **Don't:** round per line differently from the server.
- **Used by:** rental-finance, rental-golden-path, extensions, `UpgradeSheet`, the pricing page and the GST tax invoice (`gst` variant).

#### OrgDate (W, M, L)
- **Purpose:** display a contractual date or time in the organization timezone.
- **Slots:** `OrgDate` (props `value`, `kind: 'date' | 'datetime'`, `relative?`) · `.Tz` (shown when device timezone differs).
- **Rules** (DS-031): plain dates (rental start/end) are calendar dates and never shift; instants render in `organization.timezone`; format `28 Oct 2026` and `3:30 pm`; `relative` gives "2 days overdue" computed by the domain in org time.
- **A11y:** the full date as text; `<time datetime>` on web.
- **Do:** let the org timezone come from session context. **Don't:** call `new Date()` formatting with the device zone.
- **Used by:** every spec with dates.

#### DateRangeField (W, M)
- **Purpose:** pick a start and end date.
- **Slots:** `DateRangeField` · `.Start` · `.End` · `.Calendar` · `.Hint` · `.Error`.
- **States:** empty · valid · invalid (end before start: `common.date.endBeforeStart`) · conflict (via `ConflictAlternatives`) · disabled with reason.
- **A11y:** two labelled text fields that accept typed entry; calendar is optional help (DS-031); calendar grid follows the ARIA grid pattern on web.
- **Do:** accept typed dates in the org's format. **Don't:** make the calendar the only way.
- **Used by:** rental-golden-path, extensions, rental-finance, search-and-history (filters).

### E.6 Link pages

#### LinkPageShell (L)
- **Purpose:** frame for every capability-link page (customer or vendor).
- **Slots:** `LinkPageShell` · `.Brand` (org name, not product chrome) · `.Title` · `.Body` · `.Footer` · `.Neutral` (invalid link page).
- **Rules** (DS-033): single column, designed at 360–480 px; no navigation to the authenticated app; no account prompts; `noindex`; the neutral page reveals nothing.
- **A11y:** one `main`, a `h1`, large targets (44px), works at 200% zoom.
- **Do:** one task per link. **Don't:** add a portal feel (menus, history).
- **Used by:** secure-links, rental-golden-path (handover acknowledgement), service-and-replacement, extensions, vendors.

#### OtpStep (L)
- **Purpose:** verify the code sent by email before showing details.
- **Slots:** `OtpStep` · `.Instruction` · `.Input` · `.Error` · `.Resend` · `.Submit`.
- **States:** idle · submitting · invalid (`common.otp.invalid`) · resend wait (disabled with reason and countdown) · locked (neutral message).
- **A11y:** `autocomplete="one-time-code"`, numeric keyboard, error associated with the input, countdown announced politely only at start and end (not every second).
- **Do:** mask the email. **Don't:** reveal whether a link exists.
- **Used by:** secure-links, rental-golden-path, vendors.

### E.7 Wave 5 composites and variants

#### TranscriptView (W, M)
- **Purpose:** read-only display of a call or conversation transcript (original text, optional translation).
- **Slots:** `TranscriptView` · `.Turn` · `.Speaker` (AI or caller) · `.Original` · `.Language` (chip with detection kind) · `.Translation` (labelled "Translated by AI") · `.Marker` (low confidence, "read back and confirmed"; icon and text).
- **Variants:** `full` · `compact` (excerpt).
- **A11y:** a list of turns, speaker named in each accessible name, markers have icon and text; no input, composer or reply slot (DS-020).
- **Do:** keep it read-only. **Don't:** add a reply box; it must never become a chat.
- **Used by:** ai-voice-receptionist.

#### AudioPlayer (W, M)
- **Purpose:** play a stored recording with the transcript in step.
- **Slots:** `AudioPlayer` · `.Play` · `.Seek` · `.Speed` · `.Time` · `.Unavailable` (reason when the recording is expired or purged).
- **A11y:** play and pause are one toggle button with a state label; seek is a slider with a text value; keyboard: Space, arrow keys, speed by menu; a transcript sync is visible, not only audible.
- **Do:** show the retention reason when unavailable. **Don't:** autoplay.
- **Used by:** ai-voice-receptionist.

#### UsageMeter (W, M)
- **Purpose:** show used against a cap (minutes, messages) with a warning at 80%.
- **Slots:** `UsageMeter` · `.Label` · `.Used` · `.Cap` · `.Warning` (icon and text).
- **Variants:** `normal` · `warning` (from 80%) · `exceeded`.
- **A11y:** exposed as a `meter`/progress with spoken "{used} of {cap}"; warning is text plus icon, never colour alone.
- **Wave 7 (DS-053):** adds `.Unit`, `.Reset`, variant `unlimited` and a `compact` size for billing rows (assets, users, AI runs, storage). (amended 2026-10-29, Wave 7)
- **Used by:** ai-voice-receptionist, `BillingSummary`, `UpgradeSheet`.

#### WizardSteps (W)
- **Purpose:** ordered steps with current, done and blocked states.
- **Slots:** `WizardSteps` · `.Step` · `.Label` · `.Status`.
- **A11y:** an ordered list; the current step has `aria-current="step"`; announces "Step 3 of 6: Check"; only done steps are links; blocked steps show a reason as text.
- **Wave 7 (DS-054):** N comes from data (five steps when the import check and review merge) and a `compact` variant exists for narrow widths and public pages. (amended 2026-10-29, Wave 7)
- **Used by:** onboarding-and-import, public tool flows.

#### FileDropzone (W)
- **Purpose:** pick one file by button or drop.
- **Slots:** `FileDropzone` · `.Button` · `.Target` · `.FileInfo` (name, size) · `.Error`.
- **A11y:** the button is the primary and keyboard path; drop is an extra; errors in a polite live region and associated with the control.
- **Wave 7 (DS-054):** `accept`, `maxBytes` and `maxRows` hints shown as text before a file is chosen; drop target hidden on touch; works at 320 px and on public pages. (amended 2026-10-29, Wave 7)
- **Do:** state accepted types and size. **Don't:** make drag-and-drop the only way.
- **Used by:** onboarding-and-import (`.csv` and `.xlsx`), free tools.

#### FieldDiff (W, M)
- **Purpose:** proposed against approved values, row by row.
- **Slots:** `FieldDiff` · `.Row` · `.Label` · `.Proposed` · `.Approved` (`MoneyAmount`, `OrgDate` or text) · `.Changed` (marker with icon and text).
- **A11y:** each row reads "{label}: proposed {x}, approved {y}, changed"; the marker is never colour alone.
- **Used by:** smart-actions (SA-S02, SA-S04).

#### OtpInput (W, M)
- **Purpose:** enter a one-time code (staff verification flows; `OtpStep` wraps it on link pages).
- **Slots:** `OtpInput` · `.Cell` · `.Error` (live region).
- **A11y:** `autocomplete="one-time-code"`, numeric keyboard, paste fills all cells, error associated with the input (DS-044).
- **Used by:** workspace-and-team, customers, secure-links (inside `OtpStep`).

#### WeekHoursEditor (W)
- **Purpose:** open and close time per weekday.
- **Slots:** `WeekHoursEditor` · `.Day` · `.Toggle` · `.Open` · `.Close` · `.Error`.
- **A11y:** keyboard-operable grid of switches and time selects; each day labelled; invalid ranges announced.
- **Used by:** workspace-and-team.

#### MessageList and MessageDraft (W, M) (scoped exception, DS-048)
- **Purpose:** one subject's messages, and a bounded draft with translation review.
- **Slots:** `MessageList` · `.Entry` · `.Original` · `.Translation` · `.Meta` · `.Attachments`; `MessageDraft` · `.Text` (2,000 characters) · `.Channel` · `.Attach` · `.TranslationReview` · `.Send`.
- **A11y:** original always visible, translation labelled; channel limits explained by `DisabledReason`; one primary action.
- **Do:** import only inside rental-messaging while its IP gate is passed. **Don't:** list across subjects, or add typing indicators, reactions or an inbox.
- **Used by:** rental-messaging only.

#### Variants added to existing composites (DS-050)
- **`RecordList` web variant `inline`:** a non-tabular list of at most 8 rows in a `Card`, slots `.Leading` (severity `StateBadge group="homeSeverity"`), `.Title`, `.Context`, `.Action`. Same query contract as the mobile list. Used by home-and-reports.
- **`CountTile` `.Caption` and `derived`:** `.Caption` shows a short second line ("Part of Available"); the `derived` variant shows a visible "derived" marker so a figure that is a sum or derived label is not mistaken for a stored state. The tile stays one link. Used by home-and-reports.

### E.8 Wave 7 composites and extensions (2026-10-29)

Source: [UX review §5](../../strategy/ux-review.md). **Platform letters:** M mobile, W web admin, L external link page, **P public page** (indexable marketing and free-tool pages). `LinkPageShell` (L) must stay `noindex` and cannot host the public site. The lint of DS-052 keeps `PlanBanner` and `UpgradeSheet` off custody and money screens. These composites issue no commands and fetch nothing (DS-045); the screens pass view-models.

#### PlanBanner (W, M; owner only) `v1`
- **Purpose:** show the trial or plan state in one quiet line on an entry-point screen (Home).
- **Slots:** `PlanBanner` · `.Message` · `.Days` (days left, as text) · `.Action` (opens Settings → Plan and billing) · `.Dismiss` (only for `trial`).
- **Variants:** `trial` · `ending` · `custody_safe` ("Your trial ended. Returns and payments still work. Choose a plan to start new rentals.") · `past_due`.
- **A11y:** icon and text, never colour alone (DS-014); a polite status region, announced once per change; `custody_safe` and `past_due` cannot be dismissed.
- **Do:** one line, owner audience only. **Don't:** place on field, custody or money screens (DS-052); animate; stack with another banner.
- **Used by:** home-and-reports (Home slot), the plans-and-subscription spec.

#### UpgradeSheet (W dialog, M sheet; owner only) `v1`
- **Purpose:** explain why a limit was hit and offer the next plan, at an entry point, before work starts.
- **Slots:** `UpgradeSheet` · `.Reason` · `.Current` · `.Options` (`PlanCard` list) · `.Price` (`PriceBreakdown gst`) · `.Primary` · `.Later` ("Not now", always present).
- **States:** `limit_warning` (from 80%) · `limit_reached` · `trial_ending`.
- **A11y:** a dialog with a focus trap; Esc and "Not now" close it; heading first in focus order; never opens by itself in the middle of a task.
- **Do:** show price with the GST note. **Don't:** block a commit already allowed (a trial import is never blocked); render inside `ConfirmDangerous` or on a denylisted screen (DS-052).
- **Used by:** onboarding-and-import (ONB-S06 entry), rental-golden-path (GP-S02 entry only), workspace-and-team (invite entry), the plans-and-subscription spec.

#### PlanCard (W, P) `v1`
- **Purpose:** one plan: name, price, allowances and a call to action.
- **Slots:** `PlanCard` · `.Name` · `.Price` (`MoneyAmount`) · `.GstNote` ("+ 18% GST", DS-OQ-14) · `.Allowances` (list) · `.Cta` · `.Badge` ("Recommended" as text).
- **A11y:** one landmark per card; the badge is text, not colour; price read in full.
- **Used by:** `UpgradeSheet`, the pricing page, the plans-and-subscription spec.

#### PlanCompare (W, P) `v1`
- **Purpose:** a static plan comparison table.
- **Slots:** `PlanCompare` · `.Column` (a plan) · `.Row` (an allowance or feature) · `.Cell`.
- **A11y:** a real `table` with row and column headers; stacked rows below 640 px (WCAG 1.4.10); yes/no cells are icon plus text.
- **Do/Don't:** not a `DataTable` (no query state, no sorting).
- **Used by:** the pricing page, Settings → Plan and billing.

#### BillingSummary (W) `v1`
- **Purpose:** current plan, renewal and usage on one panel.
- **Slots:** `BillingSummary` · `.Plan` · `.Renewal` (`OrgDate`) · `.Usage` (`UsageMeter` rows) · `.PaymentMethod` · `.Invoices` (link to a `DataTable` list).
- **States:** trial · active · past_due · custody_safe · none.
- **A11y:** a labelled region; usage rows are meters (DS-053).
- **Used by:** the plans-and-subscription spec.

#### GstinField (W, P) `v1`
- **Purpose:** enter a GSTIN with a format check.
- **Slots:** `GstinField` · `.Input` · `.Hint` · `.Error`.
- **Behaviour:** uppercases; checks 15 characters, the state-code prefix and the character pattern; no external lookup (same rule as CUR-002); optional at checkout, required for a GST tax invoice.
- **A11y:** error associated with the field (DS-044); format example in the hint.
- **Used by:** the plans-and-subscription spec, customers (GSTIN entry may reuse it).

#### ConsentNotice (W, P) `v1`
- **Purpose:** a DPDP notice with an unticked consent checkbox.
- **Slots:** `ConsentNotice` · `.Purpose` · `.Data` (what is collected) · `.Withdraw` (how to withdraw) · `.NoticeLink` · `.Checkbox`.
- **Rules:** never pre-ticked; never blocks a free result; the label names the purpose; the notice link opens the full privacy page.
- **A11y:** checkbox with a programmatic label; the notice text is in the reading order before the checkbox.
- **Used by:** the marketing site and free tools, the legal spec.

#### MarketingShell (P) `v1`
- **Purpose:** the public header (logo, navigation, `LocaleSwitcher`, sign-in, trial call to action) and footer.
- **Slots:** `MarketingShell` · `.Header` · `.Nav` · `.Main` · `.Footer`.
- **Rules:** indexable; separate from `LinkPageShell`; no staff SDK; self-hosted fonts only (DS-009).
- **A11y:** landmarks banner, navigation, main and contentinfo; skip link first.
- **Used by:** the marketing-and-free-tools spec.

#### PublicToolShell (P) `v1.x`
- **Purpose:** the frame of a free tool.
- **Slots:** `PublicToolShell` · `.Input` · `.Result` · `.Privacy` ("stays in your browser") · `.Handoff` · `.Capture`.
- **Rules:** the result renders before any capture; `.Result` is a polite live region announced once per change (WCAG 4.1.3); tables become stacked rows below 640 px.
- **Used by:** the marketing-and-free-tools spec.

#### HandoffCard (P) `v1.x`
- **Purpose:** "Continue in Gearlivo" with a summary of the data staged from a tool.
- **Slots:** `HandoffCard` · `.Summary` · `.Primary`.
- **Rules:** one per tool page; never before the result; carries no personal data in its URL.
- **Used by:** the marketing-and-free-tools spec, onboarding-and-import (data arrives staged at the map step or the first-rental quick start).

#### LocaleSwitcher (P, W) `v1.x`
- **Purpose:** choose the language.
- **Slots:** `LocaleSwitcher` · `.Item`.
- **Rules:** each of the seven languages in its own script with a `lang` attribute on the item (WCAG 3.1.2); lists only published locales.
- **Used by:** `MarketingShell`, Profile & sessions (workspace-and-team).

#### Extensions to existing composites (amended 2026-10-29, Wave 7)
- **`UsageMeter` (DS-053):** adds `.Unit`, `.Reset`, the `unlimited` variant and a `compact` size, for billing rows (assets, users, AI runs, storage). Used by: ai-voice-receptionist, BillingSummary, UpgradeSheet.
- **`WizardSteps` (DS-054):** the step count N comes from data, and a `compact` variant exists for narrow widths and public pages. Used by: onboarding-and-import (five steps when S05 and S06 merge), tool flows on P pages.
- **`FileDropzone` (DS-054):** `accept`, `maxBytes` and `maxRows` hints shown as text; works at 320 px and on P pages. Used by: onboarding-and-import (`.csv` and `.xlsx`), free tools.
- **`PriceBreakdown` variant `gst` (DS-055):** `.Taxable`, `.Cgst` + `.Sgst` or `.Igst`, `.Total`, `.Note`. Used by: UpgradeSheet, the pricing page, the GST tax invoice (FIN-11), the quote calculator.
- **`OfflineBanner` variant `compact` (DS-056):** mobile message plus a "What works?" disclosure. Used by: app-shell (SHL-025).

## Appendix F. Quality gates

A composite is "done" only when every gate below is green. Gates run in CI on every pull request that touches `packages/tokens`, `packages/ui-*` or `apps/workbench`.

| Gate | What runs | Fails when | Proves |
|---|---|---|---|
| Workbench | Storybook (React + Vite) in `apps/workbench`, one story per composite variant and state, docs pages DS-S01…DS-S11. Mobile: the same stories on device via on-device Storybook in a development build (verify in spike) | A composite has no story for a listed variant or state, or web/mobile slot names differ (parity script) | DS-019 |
| Token build | Style Dictionary build + graph check | Missing key per theme, alias cycle, component → primitive reference | DS-001, DS-002, DS-003 |
| Contrast script | `scripts/contrast` reads `dist/contrast/pairs.resolved.json`, computes WCAG 2.1 relative-luminance ratios for every pair, light and dark. Alpha colours are composited over the declared background first | Any text pair < 4.5:1, UI or focus pair < 3:1, or a `-foreground` token without a pair | DS-005, DS-006 |
| axe in CI | `@axe-core/playwright` against every web story, light and dark, with `forced-colors` smoke test | Any serious or critical violation | DS-037 |
| Keyboard-path tests | One Storybook interaction test per interactive composite, driven by its documented key map (Tab order, Enter, Space, Esc, arrows) | A path cannot be completed, focus is lost, or the focus ring is below 3:1 | DS-036 |
| Mobile accessibility | Maestro flows with accessibility-label assertions; React Native Testing Library role/label assertions; manual device screen-reader pass R-1 before each design-system release (axe does not run on native) | A control lacks a label or role, or R-1 finds a defect | DS-015, DS-035 |
| Visual tests | Playwright screenshots of Storybook (web), Maestro screenshots (mobile), light and dark, compact and regular, plus the `en-XA` pseudo-locale, a Devanagari sample, and the real `ta-IN` and `te-IN` snapshots of the ten busiest screens (F.1) | A diff above threshold without an approved baseline update | DS-042, DS-039, DS-040 |
| Lint | Spacing grid, raw colour, icon source, literal strings (`i18next/no-literal-string`), forbidden export names, import boundaries, no JS sort/filter in `DataTable`, plan-surface imports (DS-052), tracking and case transforms on copy text (DS-059), third-party font hosts (DS-009), non-shaping PDF libraries (DS-060) | Any violation | DS-008, DS-010, DS-041, DS-039, DS-043, DS-045, DS-021 |
| Zoom and font scale | Playwright at 200% zoom; Maestro with font scale 2.0 | Clipped text or unreachable action | DS-038 |

**F.1 Ten busiest screens (DS-039).** The real-locale snapshot set starts with HOM-S01, HOM-S02, SA-S01, SA-S02, GP-S05, GP-S07, GP-S12, EVD-S01, ONB-S01 and ONB-S10, and is kept in `apps/workbench/busiest-screens.json`; the owners may swap a screen for a busier one. It runs for every locale that has shipped (Tamil and Telugu first).

Release rule: a design-system version is tagged only when all gates pass and the R-1 checklist is signed in the release note.

## Appendix G. Content and i18n rules

Details and tooling are in [ADR-0016](../../architecture/adr/0016-i18n-and-content.md). Rules every spec follows:

| Area | Rule |
|---|---|
| Keys | `<pfx>.<screen>.<element>`, lowercase prefix, camelCase element. Shared strings: `common.*`. Never reuse a key for a different meaning |
| Tone | Sentence case. Plain words an operator uses ("Hand over", "Return", "Overdue"). No jargon ("sync" is acceptable; "idempotent" is not) |
| Facts | State only verified facts. Queued is "Queued: saved on this device", not "Done" (CMD-016). Synced only after the replica has the rows (CMD-014) |
| AI wording | "Possible {finding}, needs your review." The AI region title is "AI suggestion: needs your review". Never "AI found", "AI detected" or a confidence percentage as a verdict |
| Errors | Say what happened and what to do. Reuse the `cmd.error.<code>` keys. No codes as the only text; the code may appear as small mono text |
| Buttons | Verb phrases that name the action ("Retire asset"), never "OK" or "Yes" |
| No concatenation | Never build a sentence from parts. Use ICU messages with placeholders: `{count, plural, one {# day} other {# days}}`; `select` for variants |
| Expansion | Design for +40% (Hindi). Badges and buttons wrap or grow; no fixed-width labels. The `en-XA` pseudo-locale in CI is +40% with accented characters and bracket markers |
| Max length | Each copy row declares a max English length; translators may exceed by 40% |
| Money | Integer paise in storage; `en-IN` grouping (₹1,50,000.00); Latin digits; `MoneyAmount` only; the qualifier word (Estimated, Billed, Collected) accompanies non-final amounts |
| Dates | Contractual dates in the **organization timezone**; `OrgDate` only; `28 Oct 2026`, `3:30 pm`; relative text computed in org time; device timezone shown only as a hint when it differs |
| Numbers and IDs | Latin digits in every locale; serials and IDs in JetBrains Mono, never translated or wrapped in the middle of a token |
| Plurals | ICU plural per language; `one`/`other` for English, extend for Hindi |
| Alerts | Do not rely on toast for essential state; do not time-limit essential messages |
| Banned words | `ticket`, `inbox`, `thread`, `chat`, `reply` in UI copy (non-overlap lint warning) |

