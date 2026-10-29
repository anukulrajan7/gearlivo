# UX review for sellability

- **Author:** Senior UI/UX designer (Wave 7 strategy review)
- **Date:** 2026-10-29
- **Status:** Proposal for the founder. Nothing here edits a spec. Each recommendation names the spec ID to amend.
- **Read with:** [launch-scope.md](launch-scope.md) (PM), [market-and-gtm.md](market-and-gtm.md) (marketing), [landing-and-free-tools-design.md](landing-and-free-tools-design.md) (my public-site designs).
- **Inputs read:** design-system, app-shell and onboarding-and-import specs (full); §6 of rental-golden-path, evidence-video-ai, smart-actions, home-and-reports and secure-links; workspace-and-team §6 sign-in; react-web and react-native standards; ADR-0015, ADR-0016; PLAN §3 and §5; PRD §2.3, §3, §7; the prototype (`docs/prototype/index.html`, 57 screen entries).
- **Gate:** B1 (employment/IP check) blocks anything public. These are designs, not launches.

## 1. Summary

The rental product is designed in depth and is honest about state. But **a stranger cannot reach a first real rental in one session today.** Three things stop them:
1. **The handover screen exists only on the phone** (GP-S07 is mobile only). An owner trying Gearlivo on a laptop must install the app, sign in again, and find the action.
2. **Two hidden prerequisites.** A price policy per model (RF-011 fails the preview with `NO_PRICE_POLICY`) and a recipient are needed, but the setup checklist (ONB-001) does not show rates at all.
3. **Too many screens.** About 29 screens, 2 devices and 3 emails stand between signup and activation.

My proposals cut this to **about 11 screens on one device with one email code**, without weakening any PRD §5.1 invariant. Billing and trial surfaces do not exist yet in any spec or in the prototype, and they need 11 new design-system composites. I recommend **Ink + Indigo** as the brand direction.

## 2. Activation path: signup → demo → import → first rental

### 2.1 Current path (specs as written)

| # | Stage | Screens (spec IDs) | Count | Friction found |
|---|---|---|---|---|
| 1 | Sign up | WSP-S01 email, WSP-S02 code, WSP-S03 "No workspace yet", WSP-S04 create | 4 | S03 is a fork shown even when no invite is waiting. The prototype already skips it |
| 2 | Checklist | ONB-S01 | 1 | `/welcome` is the route of both WSP-S03 and ONB-S01 (route clash). WSP-S04 says "go to Home", ONB says "go to checklist" |
| 3 | Demo (optional) | ONB-S02, then `org.switch` in and out | 2–3 | Each switch wipes and resyncs the local database (SHL-024). Seeding is a background job, so the user waits |
| 4 | Import assets | ONB-S03 upload, S04 map, S05 check, S06 review, S07 report | 5 | CSV only; `.xlsx` is rejected (ONB-013, ONB-OQ-08). "Save as CSV UTF-8" is a known drop-off for Excel users. S05 and S06 are separate even with zero issues |
| 5 | Customer and recipient | customers spec forms | 2 | The billing contact gets a verification email (CUR-001). The rental needs a recipient (GP-S02 step 2) |
| 6 | Rates | rental-finance price policy | 1–2 | **Not on the checklist.** Without it the rental preview fails (RF-011) |
| 7 | New rental | GP-S02 wizard (customer, recipients, dates, units, preview) | 5 | Five steps for a first rental of one or two laptops |
| 8 | Create the delivery | GP-S05 "Create DELIVER", SA-S03 propose with assignee | 2 | The user must understand Smart Actions before the first handover |
| 9 | Change device | Install app, WSP-S01 and S02 on the phone | 2 | Store install plus a second email code |
| 10 | Find the work | SA-S01 My actions, SA-S02 Start | 2 | |
| 11 | Hand over | GP-S07: scan, accessories, condition photos, acknowledge, done | 5 | Mobile only. The evidence count is org policy (GP-013) and its time cost is never shown upfront |
| | **Total (no demo, no labels)** | | **≈ 29** | **2 devices, 3 emails, 2 hidden prerequisites** |

Activation (ONB-004) needs `add_assets` plus a handover with a method other than `opening_balance`. So the 38 laptops an operator imports as "already with customers" do not activate the workspace. That is correct for the metric, but the user must still do one real handover.

### 2.2 Prototype check

The prototype covers 57 entries: 39 P0 screens, 15 future screens, a roadmap, the guardrails page and the language page. It has **no** landing, pricing, trial, upgrade, billing or free-tool screens. It also drifts from the specs in three places:
- The setup checklist shows 6 items; ONB-001 has 7 (`print_labels` is missing).
- The label sheet prints a serial suffix ("…3192X"); CAT-026 says a label never prints the serial.
- It loads Inter from the Google Fonts CDN; DS Appendix C.1 says fonts are self-hosted. This is fine for a mock, but the public site must not copy it.

### 2.3 Proposed path: first real rental within one session

| # | Screen | What changes | Spec to amend |
|---|---|---|---|
| 1 | Sign up (email) | Email and business name prefilled when coming from a free tool | WSP-S01 |
| 2 | Code | No change | WSP-S02 |
| 3 | Create workspace + "How do you want to start?" | Merge WSP-S03 into S04 when no invite is pending. Ask fleet size band. Three start choices: **My file** / **Sample data** / **One laptop by hand** | WSP-S03, WSP-S04, ONB-S01 |
| 4 | Import: upload and map | One screen. If the headers match the free sheet or a saved template, mapping is pre-applied and collapsed | ONB-S03, ONB-S04, ONB-020 |
| 5 | Import: check and review | One screen. With zero issues it shows only the dry-run counts and the commit button | ONB-S05, ONB-S06 |
| 6 | Import report | Primary next step "Rent one of these now" | ONB-S07 |
| 7 | **First rental quick start** (new) | One page with 4 sections: customer (name, contact, email), recipient ("Same person receives the laptops", on by default), monthly rate per model (creates the price policy), dates and units. One "Reserve" | new ONB-S10; GP-S02 "quick" mode; RF price policy create |
| 8 | Reserved → "Hand over now" | Creates the DELIVER, auto-approved (SA-023) and assigned to me | GP-S05, SA-023, SA-035 |
| 9 | **Counter handover (web)**, part 1 | Scan with a USB scanner, the webcam, or a typed serial with reason (`ScanField`); accessories (`AccessoryChecklist`) | new GP-S12 |
| 10 | Counter handover, part 2 | Photos by webcam, file, or "Use my phone" QR; signature drawn or typed (`SignaturePad`). Complete | new GP-S12, EVD-S01 web |
| 11 | Activated | The "proof pack": contract PDF, photos, acknowledgement, and "what next" | ONB-S01, ONB-004 |

**Result:** about 11 screens, 1 device, 1 email code. The phone becomes the better tool for daily work, not a requirement for day 1. H-10 is not touched: rental creation stays web only, and the new screen is a handover.

The tool handoff adds no screens: data from a free tool arrives already staged at step 4 or step 7 (see the landing doc §5).

### 2.4 Demo: make it instant and optional

- Seed the demo workspace in the background **at signup**, so "Sample data" opens at once (ONB-007).
- Put the public walkthrough (BIZ-02) on the marketing site, so most visitors never need the demo workspace.
- Inside the demo, keep the "Demo" banner (ONB-008) and add one action: "Start with my real data", which switches back and opens step 4.

## 3. Trial-to-paid moments

### 3.1 Where the product shows value ("aha" moments)

| Moment | Screen | What the user sees | Prompt allowed? |
|---|---|---|---|
| A1 "We know what we own" | ONB-S07 import report | "410 laptops in. 38 already with 6 customers." | Soft, plan note only |
| A2 "We have proof" | Activated screen (step 11) | Contract PDF, 4 photos, signature, timestamp, in one place | Soft upgrade card, dismissible |
| A3 "It caught something" | HOM-S01 Needs you | First overdue row, or a blocked double booking (GP-S04) | No |
| A4 "The return closed cleanly" | GP-S08 / GP-S11 | Accessories matched, deposit released | No |
| A5 "A week of work" | Home, day 7 | A plain recap card: handovers, returns, overdue caught | Soft, with trial days left |

### 3.2 Where upgrade prompts belong

Prompts go at **entry points**, before work starts, never inside it:
- **Import review (ONB-S06):** "This import takes you to 410 of 150 assets on Starter." The commit button stays. In a trial there is no block; on a paid plan the block is shown here, before the commit, never mid-job.
- **New rental (GP-S02 entry) and invite (WSP-S07):** a `DisabledReason` at 100%, a warning from 80% (PM packaging rule 2).
- **Home banner (`PlanBanner`)** for owners: days left in the trial, quiet, one line.
- **Settings → Plan and billing:** the only full upgrade page.

### 3.3 Where they must never appear

Never in GP-S07 handover, GP-S08 return, GP-S09 inspection, GP-S11 deposit, EVD-S01…S03 capture and uploads, SA-S02 while executing, any `ConfirmDangerous`, the outbox, or any `/l/` link page. Never to `warehouse` or `technician` users: they see "Your workspace plan needs attention. Ask your owner." at most. A design-system lint should fail if `UpgradeSheet` or `PlanBanner` is imported by those screens (same pattern as DS-048).

### 3.4 Trial end: custody-safe, not read-only

PM rule 3 says an unpaid trial becomes read-only. But a trial user has real laptops out with real customers. If returns are blocked, the records stop matching the shelf. I propose **custody-safe mode**, which matches PM rule 1:
- **Still works for 30 days:** return, collect, inspect, mark ready, record payments, release deposits, link pages, export.
- **Blocked with a reason:** new reservations, imports, new assets, invites.
- **Banner:** "Your trial ended. Returns and payments still work. Choose a plan to start new rentals."

Trial length is still open: 14 days (PM) or 30 days (marketing). For UX, 30 days is better because one monthly rental cycle fits inside it, and moment A4 needs a return. The banner design works for either.

## 4. Field-staff mobile UX

### 4.1 One hand, scan first

- **Scan is in the header (SHL-004), at the top right.** That is the hardest spot to reach with one thumb on a 6.5" phone. Add a full-width "Scan" button at the bottom of HOM-S02 and SA-S01, inside the thumb zone. Keep the header control too.
- `PrimaryActionBar` is already sticky at the bottom. Keep secondary actions ("Enter serial instead") **above** it, not in an overflow menu.
- Default the handover scan to `continuous` (ScanSheet variant), so a batch of 20 laptops needs no tap between scans.
- Manual entry: offer "last 4 characters of the serial" search first (CAT-028 already resolves it), then the full list.

### 4.2 Offline states

- The offline banner text is 110 characters in English (`common.offline.banner`). In Tamil or Telugu it can wrap to 4–5 lines on a 360dp phone and push the work below the fold. Add an `OfflineBanner` **compact** variant on mobile: "Offline. Scans and handovers save on this phone." plus a "What works?" toggle that expands the full text.
- "Queued: saved on this device" must stay visible on each unit row, never only in a toast (DS-014 already says this; keep it in review).

### 4.3 Video and photos in bad light

- EVD-023 shows a low-light hint. Add a one-tap "Turn on torch" inside the hint, not only the torch icon at the top.
- Serial-label photos need focus: add "Tap the label to focus" to the overlay text.
- Default video to 720p and cap the walkaround at about 30–45 seconds, with a visible timer. An 84 MB walkaround (the EVD-S03 example) is costly on Indian mobile data. Confirm the limits in EVD-OQ-12 and EVD-OQ-13.
- Show the **time cost** before the handover starts: "4 photos and a short video per laptop. About 2 minutes each." This answers marketing's objection "my staff won't record video".
- Check storage before step 1, not at the capture step (EVD-020), so a technician does not find out halfway through 20 laptops.

### 4.4 Low-end Android

Design for a 2–3 GB RAM phone running Android 10+, at 360×640dp:
- No blur, no large shadows, no animated skeletons on long lists (DS-011 static mode helps here).
- `compact` size class (< 380dp) is the default design target, not the exception.
- Bundle only 2 weights (400 and 600) per Noto script. Five Noto families × 3 weights can add several MB to the app binary.

### 4.5 Long Indic text and layout

| Risk | Where | Fix |
|---|---|---|
| Labels grow 40–80% (Tamil is often the longest of our 7) | Tab bar, `StateBadge`, buttons | Tab labels: max 10 English characters as a copy rule, two-line wrap allowed. Badges wrap; never truncate a state |
| Tall marks above and below the line (Telugu, Kannada) | Inputs, table rows, OTP cells | Per-script line-height tokens (§7); row heights grow with text, not fixed |
| `en-XA` pseudo-locale (+40%) is not enough | CI visual tests | Add real `ta-IN` and `te-IN` snapshots of the 10 busiest screens |
| Letter-spacing breaks conjunct shaping | Headings, "eyebrow" labels | No letter-spacing and no uppercase styling on any Indic text |
| PDFs with Indic names | Labels, quotes, contracts | Many JavaScript PDF libraries do not shape Indic scripts. Render PDFs with a shaping-capable engine (for example HTML printed by a browser engine) and test each script |

## 5. Design-system gaps for the new sellability surfaces

Today `UsageMeter` exists, but only for ai-voice-receptionist (DS-049). `LinkPageShell` is for capability links only and must stay `noindex`, so it cannot host the marketing site. Nothing covers billing, trial, consent or public pages. Proposed **additions** (no renames):

| New composite | Platform | Purpose and key slots | Rule |
|---|---|---|---|
| `PlanBanner` | W, M (owner only) | Trial or plan state: `.Message`, `.Days`, `.Action`. Variants `trial`, `ending`, `custody_safe`, `past_due` | Never on field screens (§3.3). Icon + text, never colour alone |
| `UpgradeSheet` | W, M (owner only) | Why the limit hit, current vs next plan, price + GST, one primary: `.Reason`, `.Current`, `.Options`, `.Price`, `.Primary`, `.Later` | Lint-blocked from custody and money screens. Always has "Not now" |
| `PlanCard` | W, P | One plan: name, price, GST line, allowances, CTA, "Recommended" as text | Price always shows "+ 18% GST" or the founder's chosen display |
| `PlanCompare` | W, P | Static plan comparison table | Not a `DataTable` (no query state) |
| `BillingSummary` | W | Current plan, renewal date, `UsageMeter` rows, payment method, invoices link | Invoices list reuses `DataTable` |
| `GstinField` | W, P | GSTIN input with format and state-code check | Optional on checkout; required for a GST tax invoice |
| `ConsentNotice` | W, P | DPDP notice + unticked checkbox: `.Purpose`, `.Data`, `.Withdraw`, `.NoticeLink`, `.Checkbox` | Never pre-ticked; never blocks a free result |
| `MarketingShell` | P | Public header (logo, nav, language, sign-in, trial CTA), footer | Separate from `LinkPageShell`; indexable |
| `PublicToolShell` | P | Tool frame: `.Input`, `.Result`, `.Privacy` ("stays in your browser"), `.Handoff`, `.Capture` | Result renders before any capture |
| `HandoffCard` | P | "Continue in Gearlivo" with a summary of the staged data: `.Summary`, `.Primary` | One per tool page; never before the result |
| `LocaleSwitcher` | P, W | Each of the 7 languages in its own script, with `lang` set | Lists only published locales |

**Extended (same names, wider use):** `UsageMeter` used by billing (assets, users, AI runs, storage); `WizardSteps` and `FileDropzone` on P (public) pages and at mobile widths; `PriceBreakdown` variant `gst` (taxable value, CGST + SGST or IGST, total); `OfflineBanner` variant `compact` (§4.2). "P" is a new platform letter for public pages, alongside M, W and L.

## 6. Brand direction

The name stays provisional. All three directions use Radix Colors v3 and the existing semantic tokens (DS Appendix A.4). Only the `brand` ramp and the neutral ramp change (DS-007). DS Appendix A.5 still names Tailwind `slate` and a `teal` placeholder; the prototype already moved to Radix. The spec should follow.

**Type for all three (H-4, extended by H-24):** Inter for Latin UI and headings; Noto Sans Devanagari, Telugu, Tamil, Kannada and Bengali per script, loaded on demand; JetBrains Mono for serials and IDs. Weights 400, 500, 600. Headings in Inter 600. Tight tracking (−1%) only on Latin text at 24px and above; none on Indic.

**Shared status scales (all directions):** success `grass`, warning `amber`, danger `tomato`, info `blue`, AI `violet`. Note: Radix step 9 is too light for white text on `grass` and `tomato` (below 4.5:1). Use step 11 for solid fills with white text, and step 9 only as a UI fill with step 12 text (amber).

### Direction A: Ink + Indigo ("the ledger")

**Mood:** a well-kept ledger. Quiet, exact, trustworthy. Colour is saved for state, so "Overdue" is the loudest thing on the screen.

| Token | Light | Dark |
|---|---|---|
| `background` / `card` | sand 1 `#fdfdfc` / white | sand 1 `#111110` / sand 2 `#191918` |
| `foreground` / `muted-foreground` | sand 12 `#21201c` / sand 11 `#63635e` | sand 12 `#eeeeec` / sand 11 `#b5b3ad` |
| `muted` / `border` / `input` | sand 3 `#f1f0ef` / sand 6 `#dad9d6` / sand 9 `#8d8d86` | sand 3 `#222221` / sand 6 `#3b3a37` / sand 9 `#6f6d66` |
| `primary` / `primary-foreground` | sand 12 `#21201c` / `#fdfdfc` | sand 12 `#eeeeec` / `#111110` |
| `ring` / `link` | indigo 9 `#3e63dd` / indigo 11 `#3a5bc7` | indigo 10 `#5472e4` / indigo 11 `#9eb1ff` |
| `primary-subtle` / `-foreground` | indigo 3 `#edf2fe` / indigo 11 `#3a5bc7` | indigo 3 `#182449` / indigo 11 `#9eb1ff` |
| `success` text / subtle | grass 11 `#2a7e3b` / grass 3 `#e9f6e9` | grass 11 `#71d083` / grass 3 `#1b2a1e` |
| `warning` fill / text | amber 9 `#ffc53d` + amber 12 `#4f3422` / amber 11 `#ab6400` | amber 9 `#ffc53d` + `#4f3422` / amber 11 `#ffca16` |
| `danger` text / subtle | tomato 11 `#d13415` / tomato 3 `#feebe7` | tomato 11 `#ff977d` / tomato 3 `#391714` |
| `info` / `ai` text | blue 11 `#0d74ce` / violet 11 `#6550b9` | blue 11 `#70b8ff` / violet 11 `#baa7ff` |

### Direction B: Sand + Jade ("the field kit")

**Mood:** calm, warm and practical, like a well-organised workshop. Friendlier, radius 12.

| Token | Light | Dark |
|---|---|---|
| Neutrals | Same sand values as A | Same sand values as A |
| `primary` / `-foreground` | jade 11 `#208368` / white | jade 9 `#29a383` / jade 1 `#0d1512` |
| `primary-hover` / `ring` | jade 12 `#1d3b31` / jade 10 `#26997b` | jade 10 `#27b08b` / jade 10 `#27b08b` |
| `link` / `primary-subtle` | jade 11 `#208368` / jade 3 `#e6f7ed` | jade 11 `#1fd8a4` / jade 3 `#0f2e22` |

**Risk:** a green primary button sits next to green "Available" and "Synced" badges. Users can mistake "the main button" for "this is done".

### Direction C: Graphite + Iris ("the control room")

**Mood:** cool, technical and dense, with a dark sidebar in both themes. It feels like an operations console.

| Token | Light | Dark |
|---|---|---|
| Neutrals | slate 1 `#fcfcfd`, slate 12 `#1c2024`, slate 11 `#60646c`, slate 6 `#d9d9e0` | slate 1 `#111113`, slate 12 `#edeef0`, slate 11 `#b0b4ba`, slate 6 `#363a3f` |
| `primary` / `-foreground` | iris 9 `#5b5bd6` / white | iris 9 `#5b5bd6` / white |
| `link` / `ring` | iris 11 `#5753c6` / iris 9 `#5b5bd6` | iris 11 `#b1a9ff` / iris 10 `#6e6ade` |
| Sidebar | slate 12 `#1c2024` with slate 1 text | slate 2 `#18191b` |

**Risk:** iris is close to the violet `ai` role. DS-023 needs AI content to be separable at a glance, so C would have to move `ai` to another scale (for example `plum`) and re-test every AI screen.

### Recommendation: Direction A, Ink + Indigo

1. **State stays loudest.** With ink buttons, colour on the screen almost always means state. That serves the design system's first job (DS §1: "what state a thing is in").
2. **No role clash.** B clashes with success, C with AI. A only sits near info blue, and indigo is never used for state.
3. **Strong contrast outdoors.** Ink on sand is above 15:1 and reads in sunlight on cheap screens.
4. **It fits the message.** Marketing leads with "prove it". A ledger mood supports proof better than a playful one.
5. **Cheapest to adopt.** The prototype already runs on it.

**Watch out:** an ink primary can look heavy, and disabled buttons must look clearly different (muted fill plus the `DisabledReason` text). Use indigo only for focus, links, the selected nav marker, charts and one hero band on the marketing site. Confirming this is the founder's decision (DS-OQ-01).

## 7. Accessibility and localisation risks

| # | Risk | Standard | Mitigation |
|---|---|---|---|
| 1 | The md icon rail relies on tooltips (SHL-015). Touch and screen readers miss them | WCAG 1.3.1, 2.5.3 | Accessible names on rail items. Tooltip is extra, never the only label |
| 2 | Amber warning badges use amber 9 as a fill. That is fine only with amber 12 text | 1.4.3 | Add amber 9 / amber 12 to `contrast.pairs.json` (DS-005) |
| 3 | Solid danger and success with white text fail at Radix step 9 | 1.4.3 | Step 11 for solid fills (§6) |
| 4 | Marketing pages mix scripts (language picker items in their own script) | 3.1.2 Language of parts | `lang` attribute on every item in another script |
| 5 | Demo videos without captions, or autoplay | 1.2.2, 2.2.2 | Captions in each published locale; no autoplay with sound; a pause control |
| 6 | Free-tool results update live | 4.1.3 Status messages | Results in a polite live region, announced once per change |
| 7 | Indic line height | DS-040 | Line-height tokens: Latin 1.5, Devanagari and Bengali 1.6, Tamil 1.6, Telugu and Kannada 1.7. Test 200% text on each (DS-038) |
| 8 | TalkBack voice quality varies by language | R-1 checklist | Run R-1 in hi, ta and te at least, on one low-end Android |
| 9 | Copy that uses banned words | DS Appendix G | Marketing's pillar line "not an open thread" breaks the copy lint. Suggest "not a loose end" |
| 10 | Legal text in 7 languages | guardrails §5 rule 4 | Contracts and the agreement template stay English until a human-reviewed translation exists (aligns with PM BIZ-08) |
| 11 | Reflow of wide tables on 320px phones (marketing and tools) | 1.4.10 | Tables become stacked rows below 640px |
| 12 | Colour-blind users and state | 1.4.1 | Already handled by DS-014 (icon + text); keep it on public pages too |

## 8. Top 10 UX recommendations

| # | Recommendation | Why | Spec ID to amend |
|---|---|---|---|
| 1 | Add a **web counter handover** screen, plus a "Use my phone" QR that deep-links to the same handover | Removes the second device from activation | rental-golden-path: new **GP-S12**; GP-009…016; EVD-S01 (web capture) |
| 2 | Add a **first rental quick start**: one page for customer, recipient, rate, dates and units | Cuts 8–9 screens to 1 for a first rental | onboarding-and-import: new **ONB-S10**, ONB-005; GP-S02 "quick" mode |
| 3 | Make prerequisites visible: add a `set_rates` item to the checklist, or create the rate inside the quick start | `NO_PRICE_POLICY` is a hidden wall today | **ONB-001**, ONB-002; RF-011 |
| 4 | Merge "No workspace yet" into "Create workspace", fix the `/welcome` route clash, ask fleet size and start choice | Fewer screens, better ICP data (marketing R2) | **WSP-S03, WSP-S04**, ONB-S01 |
| 5 | Import fast lane: one map screen when a template matches, one check-and-review screen when there are no issues; accept `.xlsx` | Import is the biggest drop-off risk (marketing kill criterion 3) | **ONB-S04…S06**, ONB-044, **ONB-OQ-08** |
| 6 | Specify trial, plan and billing UX with the custody-safe rule: no prompt in custody or money flows, no prompt to field roles, trial end keeps returns working | Billing is a gap today; it must never break custody truth | new BIZ-09…15 spec (PM); workspace-and-team §2 "billing out of scope" row |
| 7 | Add the 11 composites in §5 and extend `UsageMeter`, `WizardSteps`, `FileDropzone`, `PriceBreakdown`, `OfflineBanner` | Sellability screens must be built from composites (DS §1 "done") | design-system: new **DS-051**, Appendix E.8; DS-049 "Used by" |
| 8 | Add per-script line-height tokens, real `ta-IN` and `te-IN` snapshots, a no-letter-spacing rule for Indic, and shaped PDF rendering | +40% pseudo-locale is not enough for 7 scripts | design-system **DS-039, DS-040**, Appendix C.1; ADR-0016 amendment |
| 9 | Field ergonomics: bottom "Scan" button on HOM-S02 and SA-S01, continuous scan by default, torch inside the low-light hint, time cost shown before capture, storage check before step 1 | One-handed, low-light and low-end use | **SHL-004**, HOM-S02, SA-S01, GP-S07, **EVD-020, EVD-023** |
| 10 | Adopt Ink + Indigo on Radix v3 primitives; use step 11 for solid status fills; add the missing contrast pairs | Clear state, no role clash, AA in both themes | design-system **DS-OQ-01**, DS-007, Appendix A.5 and A.6 |

Also fix the three prototype drifts in §2.2 when the specs change, as the prototype README requires.
