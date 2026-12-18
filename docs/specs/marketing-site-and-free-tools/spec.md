# Marketing site and free tools — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-29
- **PRD IDs owned:** BIZ-01 (public site, pricing page), BIZ-02 (public walkthrough), BIZ-03 (T1 QR label generator), BIZ-04 (T4 inventory sheet and CSV checker), BIZ-05 (T3 rental quote calculator), BIZ-06 (T2 ROI calculator), BIZ-07 (handover checklist sheet), BIZ-08 (agreement template), BIZ-28 (label-kit order form). From [prd-addendum-proposal](../../strategy/prd-addendum-proposal.md) and [business-model §4.1](../../strategy/business-model.md), adopted 2026-10-30 (D-13, H-31) and listed in [COVERAGE.md](../COVERAGE.md) §3 (amended 2026-12-01, integration).
- **Amended (integration):** 2026-12-01, one neutral label text "Nothing to show for this label" (MKT-019, `mkt.label.unclaimed`), MKT-025 retagged v1.x with MKT-OQ-21, ADR-0021 cited (MKT-OQ-03, MKT-036); queue #88, #90, #93, #110: lead forms use LGL's `consent.purpose` directly (`lead.purpose` withdrawn) (MKT-028, MKT-049); fleet-size answers use workspace-and-team's `org.fleet_size_band` (MKT-026, MKT-028, MKT-049); one registered source list `signup.src` owned here and stored by SUB as `signup_source` (MKT-050); the buyer notice is the platform notice `kit_order_status` (MKT-032); the orders screen is ADM-S13; stale D-n wording. Changed text is marked "(amended 2026-12-01, integration)"; new requirement MKT-050, new test MKS-070. Status stays Draft.
- **PRD IDs contributed:** BIZ-09 (signup source), BIZ-16 (legal pages link), BIZ-17 (funnel events), BIZ-29 (claimable QR pool, owned by asset-catalog), BIZ-31 ("Powered by" badge, owned by secure-links), FND-04 (import handoff), AST-04 (labels)
- **§5.2 scenarios tested:** none
- **Research:** [`docs/research/marketing-site-and-free-tools.md`](../../research/marketing-site-and-free-tools.md), non-overlap verdict CLEAR
- **ADRs:** hosting and origin: [ADR-0021](../../architecture/adr/0021-marketing-site-hosting.md) (Accepted, founder, 2026-12-01; same origin on the one VPS at launch, MKT-OQ-03). Related: [0011 hosting](../../architecture/adr/0011-hosting-and-operations.md) (Accepted, with Amendment 1), [0016 i18n and content](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [onboarding-and-import](../onboarding-and-import/spec.md) · [asset-catalog](../asset-catalog/spec.md) · [secure-links](../secure-links/spec.md) · [app-shell](../app-shell/spec.md) · [design-system](../design-system/spec.md) · [workspace-and-team](../workspace-and-team/spec.md) · [rental-finance](../rental-finance/spec.md) (RF-009) · [commands-and-sync](../commands-and-sync/spec.md). By name, not yet written: `privacy-terms-and-data-lifecycle` (LGL), `product-telemetry` (TEL), `plans-and-subscription` (SUB), `platform-admin-and-support` (ADM)
- **Platforms:** Public web pages (new platform letter **P**). No mobile screens. The staff app and link pages are untouched.
- **Prefixes:** requirements `MKT-` · tests `MKS-` · screens `MKT-S` · open questions `MKT-OQ-` · copy namespace `mkt.`
- **Design system version:** design-system Draft 2026-10-27 plus the public-page composites requested in §5.y

Vocabulary (states, roles, composites, command names): [_vocabulary.md](../_vocabulary.md). Do not invent new enum values; new ones are proposed in §5.z.

**Release gate (B1).** Nothing in this spec is published, no lead is collected and nothing is sold until the employment/IP check (B1) clears in writing. Designing, building and testing on a closed preview are allowed. MKT-001 and MKT-002 turn this into a gate that the build and the server enforce.

**Phase tags.** `v1` = at launch · `v1.1` / `v1.x` = shortly after, on a trigger · `later` = after 10+ paying orgs or a named gate. Prices, limits and trial length shown on the site are **hypotheses** held in the plan catalogue (business-model §3), never typed into pages.

## 1. Job to be done

An owner of an Indian laptop-rental business (100 to 1,000 units) lands on a phone from a search for "laptop inventory sheet" or "QR code laptop tracking". They want a useful free thing first (labels, a clean sheet, a GST quote), a straight answer on price plus GST, and proof that the product works, all without a call or an email address. When they are ready, they want to carry what they just made (their unit list, their quote) into a trial so nothing is typed twice. Done means: they printed labels or fixed their sheet, saw a handover on video, and started a trial with their units already waiting to import.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Landing page, pricing page, FAQ, footer, 404 (BIZ-01) | Trial, plan and checkout screens inside the app → `plans-and-subscription`. Legal page text → `privacy-terms-and-data-lifecycle` |
| Recorded 90-second video (v1) and interactive walkthrough on fictional data (v1.x) (BIZ-02) | The demo workspace inside the app → [onboarding-and-import](../onboarding-and-import/spec.md) (ONB-007..012) |
| Free tools: T1 QR labels, T4 inventory sheet and checker, T3 quote calculator (v1); T2 ROI calculator and handover checklist sheet (v1.1); T5 agreement template (later) (BIZ-03..08) | T6 month-end reconciliation sheet (a later second card on the T4 page, not specified here). Comparison pages, guides and blog posts (static content, no spec) |
| Optional lead capture with consent per purpose; waitlist form for the pre-launch mode | The consent ledger, retention and erasure rules → `privacy-terms-and-data-lifecycle`. Outreach and campaigns (founder activity, outside the product) |
| Label-kit order form, manual fulfilment request (BIZ-28) | Kit pricing records, invoice and payment → `plans-and-subscription` (BIZ-25, BIZ-13). Order management screen → `platform-admin-and-support`. Binding labels to units → [asset-catalog](../asset-catalog/spec.md) (BIZ-29) |
| Tool-to-trial handoff: staging, summary card, payload schema, where staged data lands | The sign-in and workspace screens that receive it → [workspace-and-team](../workspace-and-team/spec.md), [onboarding-and-import](../onboarding-and-import/spec.md) |
| Site languages: en-IN and hi-IN at launch (D-4, H-31), hreflang for published locales only | Product UI translation → ADR-0016 and each feature spec |
| SEO, Core Web Vitals, security headers, no third-party trackers | Product telemetry pipeline and metrics → `product-telemetry` |
| Funnel events the site emits (names and allowed properties) | Event transport, retention, dashboards → `product-telemetry` |
| Landing handling of a referral code from the "Powered by" badge | The badge on link pages → [secure-links](../secure-links/spec.md) (SHL-036, SHL-037, BIZ-31). Referral rewards → `plans-and-subscription` (BIZ-36) |
| Claims register and copy lint (no feature that is not shipped) | The copy catalogue rules → [design-system Appendix G](../design-system/spec.md#appendix-g-content-and-i18n-rules) |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | Yes, and that is intended. A lead, a consent record and a kit order are Gearlivo's own sales records, not work items inside a customer's workspace. Each has fixed fields and (for orders) a fixed status list. None can be assigned, given a due date, or grown into a task list |
| Can people send free-form messages to each other here? | No. There is no message box, no "contact us" form, no notes field on the order and no free-text field on the waitlist or lead forms. Support is a link to the published off-product channel (BIZ-21) |
| Would this look at home in a generic project or helpdesk tool? | No. A marketing site with calculators and an order form is not a helpdesk. Anything that would make it one is on the drift table below |

| Drift risk | Reshape that keeps it safe |
|---|---|
| A "talk to us" form or a live-help widget on the site | None built. The footer links to the published support channel outside the product. The copy lint and the network test block widgets (MKT-004, MKT-044) |
| A newsletter or campaign tool in the product | None built. Updates, if the visitor consents, come from the founder through a marketing sender outside the product's system-email pipeline, outbound only (MKT-030) |
| A blog or CMS | Static pages kept in the repo (MKT-041) |
| A notes box on the kit order, or an order "conversation" | Fixed fields and a fixed status list with fixed notices (MKT-031, MKT-032) |
| A clause editor for the agreement template | A fixed template with a few choices; lawyer review is a hard gate (MKT-027) |
| Waitlist survey with free-text answers | Fixed options only (MKT-049) |
| The site marketing helpdesk-style or message features | Forbidden by the claims register (MKT-003) |

## 3. Roles and permissions

Public pages have no sign-in. The roles below are not organisation roles.

| Role | Permissions (`can()` keys) | Cannot |
|---|---|---|
| Anonymous visitor | None. May call the public commands in §5 (rate-limited) | Read any organisation, rental, asset or customer data. Place an order or leave a lead while the gate is closed |
| Platform admin (the founder, through the ADM console) | `platform.kitOrder.manage` (proposed, §5.x): view orders, set status, allocate codes, export the print file | Edit the consent ledger. Read tool data (it never leaves the visitor's browser) |
| Organisation roles (`owner`, `operations`, `warehouse`, `technician`) | None used by this spec | The site shows them nothing special; the receiving screens belong to other specs |

Server-side checks: every public command is validated, rate-limited and gate-checked (MKT-001); `labelKitOrder.setStatus` and `labelKitOrder.allocate` check `platform.kitOrder.manage` on the server (CMD-008). A hidden button is not a permission check.

## 4. Requirements (EARS)

Phase column: `v1`, `v1.1`, `v1.x` or `later`.

### 4.1 Release gate and claims

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-001 | While the release record does not show B1 as cleared, the system shall serve every public page with `noindex` and a robots disallow on a preview host that no public page links to, and shall answer every data-collecting public command (`qrPool.reserve`, `lead.submit`, `labelKitOrder.submit`, `telemetry.site`) with `503 PUBLIC_SURFACE_CLOSED` and store nothing. | state | v1 | BIZ-01..08, BIZ-28 |
| MKT-002 | If a page, tool or locale is set to `published` while the release record lacks any of: the B1 clearance (date and who recorded it), the current privacy-notice version from LGL, terms and DPA links that resolve, the plan-catalogue version used for prices, the GST display decision, a named human reviewer and date for each non-English locale, or (for T5) the lawyer-review record, then the build shall fail and name the missing item. | unwanted | v1 | BIZ-01 |
| MKT-003 | The system shall keep a claims register in the repository: claim id, copy key, backing requirement IDs, and whether those requirements are shipped for this release. The build shall fail when a published page uses a claim that is not in the register or whose backing requirements are not shipped. The register shall hold the "do not claim" list from market-and-gtm §4 and the guardrails (for example GPS tracking, tax filing, replacing accounting, "only product with QR", AI deciding money or damage, any helpdesk or messaging feature). | ubiquitous | v1 | BIZ-01 |
| MKT-004 | The system shall fail the build when any locale's site catalogue contains a word on the banned list in design-system Appendix G or the phrase "open thread", and shall load no live-help, messaging or helpdesk widget on any public page. | ubiquitous | v1 | BIZ-01 |

### 4.2 Landing page

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-005 | The system shall serve the landing page at `/` (en-IN) and `/{locale}/` per published locale, as static HTML in `MarketingShell`, with these sections in this order: hero; problem; how it works in 3 steps; proof (video and walkthrough entry); features by pillar; languages and offline; free tools; pricing teaser; FAQ; final call to action and footer. The footer shall link to security, privacy, terms, DPA and the language switcher. | ubiquitous | v1 | BIZ-01 |
| MKT-006 | The hero shall show the headline "Know which laptop is where, and prove it." (copy slot, marketing may change it), a subhead, a primary call to action "Start {days}-day free trial", a secondary "See it work", a "Free tools" link, one static product image with a text alternative, and a trust line. `{days}` shall come from the plan catalogue. Where `site.mode` is `waitlist`, every trial call to action shall read "Join the waitlist" and go to S11; where it is `trial`, it shall go to `/start`. | optional | v1 | BIZ-01 |
| MKT-007 | The features section shall use the three pillars "Prove it", "Close it" and "Run it your way", each feature line backed by a register claim (MKT-003). The "Close it" promise shall read "Every problem ends as a finished job, with proof." The languages-and-offline section shall list only languages that the product itself ships, each in its own script with a `lang` attribute, and shall be replaced by an offline-only block while fewer than two product locales are shipped. | ubiquitous | v1 | BIZ-01 |
| MKT-008 | The FAQ shall hold 6 to 8 questions in an accordion: Excel import, whether customers need an app, offline use, accounting or GST filing (answer: no), GPS tracking (answer: no), taking data out, and what happens when the trial ends. An answer about where data is stored shall appear only after its claim is cleared (MKT-003). `FAQPage` structured data is optional. | ubiquitous | v1 | BIZ-01 |

### 4.3 Pricing page

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-009 | The system shall serve `/pricing` with one `PlanCard` per public plan (Starter and Growth), a `PlanCompare` table, a monthly and annual toggle (monthly by default, annual shown as "2 months free"), the trial line and the line "People who use your customer and vendor links are free and unlimited". Every value (price, limit, trial days, the Starter cap) shall come from the plan catalogue owned by `plans-and-subscription`. The page shall not show AI voice, the Advanced plan, or any feature that is not shipped. Where `site.mode` is `waitlist`, plan buttons shall say "Not open yet: join the list". | ubiquitous | v1 | BIZ-01 |
| MKT-010 | The system shall show every price as "₹1,499 / month + 18% GST", with "+ 18% GST" in the same size as "/ month" and the GST-inclusive amount directly below ("₹1,768.82 incl. GST"). It shall compute amounts in integer paise with `en-IN` grouping and Latin digits. Where the plan catalogue says the seller is not GST-registered, it shall show "No GST charged" and hide `GstinField`. | event | v1 | BIZ-01 |

### 4.4 Walkthrough

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-011 | The system shall show on the landing page and on `/walkthrough` a recorded video of about 90 seconds (scan, record, hand over; swap; return) on fictional data. It shall show a poster first and load the video only on click, from Gearlivo's own host, with captions in every published locale, a transcript, a pause control, and no autoplay with sound. | ubiquitous | v1 | BIZ-02 |
| MKT-012 | Where the interactive walkthrough is enabled, the system shall offer three chapters (rent 3 laptops, swap a faulty one, return and reconcile) on a static snapshot of the demo dataset (H-14). It shall need no sign-in, make no request to any organisation data, be read-only, carry the label "Fictional data", and end with a trial call to action. | optional | v1.x | BIZ-02 |

### 4.5 Free tools: shared rules

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-013 | The system shall run every tool in the visitor's browser with no sign-in. The result and the download shall work without an email address and shall render before any capture form or handoff card. While a tool is in use, the only requests that carry the visitor's input shall be the explicit ones: the pool count request (MKT-017), "Continue in Gearlivo" (MKT-034, MKT-036) and the optional form (MKT-028). | ubiquitous | v1 | BIZ-03..08 |
| MKT-014 | Each tool page shall use `PublicToolShell` with an input region, a live result region announced politely once per change, the line "Stays in your browser", a handoff region and an optional capture region. On first load it shall show a sample filled with fictional data and a "Clear and use mine" action. An error shall appear next to its field, say what to do, and never clear other inputs. Outputs shall carry a small "Made with Gearlivo" line on the PDF cover or footer, on the sheet's instructions tab, and never on a label face. | ubiquitous | v1 | BIZ-03..08 |
| MKT-015 | While a tool holds data to hand off, the system shall keep it only in browser storage (IndexedDB) on the site origin, never in a cookie, a URL or a server, with a seven-day expiry and a "Clear my data" action. | state | v1 | BIZ-03..05 |

### 4.6 T1: QR label generator

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-016 | The T1 tool shall accept a pasted list or a CSV or XLSX file of up to 500 units, let the visitor map columns (asset tag and model required; serial optional and kept only for the later import), a business name, and a layout (A4 sheet of 24 with a start position, or a single 50 × 25 mm label). If there is no tag column, it shall offer to number the units "AC-0001…" with an editable prefix. It shall list duplicate tags and let the visitor keep the first or fix them, and shall refuse more than 500 rows with "Up to 500 labels at a time". | event | v1 | BIZ-03 |
| MKT-017 | When the visitor asks for the PDF, the system shall call `qrPool.reserve` with the count only and receive that many unclaimed `public_code` values (format of CAT-010) and a batch key stored server-side only as a hash. The request shall carry no tag, model, serial or name. Re-downloading the same batch shall reuse the stored codes and make no second request. If the call fails, then the tool shall offer "Try again" or plain labels (tag and business name, no QR). | event | v1 | BIZ-03, BIZ-29 |
| MKT-018 | The label face shall encode only `https://<domain>/q/<public_code>` (error correction Q, quiet zone of at least 4 modules, module at least 0.5 mm) and show the QR, the visitor's asset tag, the business name and the model, and never a serial, an organisation ID or customer data. The PDF shall carry a cover page, outside the label sheets, with the batch key, the import instruction, "Serials are not printed. Anyone can read a label." and the attribution line. Indic text in business and model names shall be shaped correctly. | ubiquitous | v1 | BIZ-03 |
| MKT-019 | When the visitor chooses "Continue in Gearlivo", the system shall stage the rows (tag, model, serial if given, business name), the code assigned to each row and the batch key as an `assets_csv` payload, so that the first-run import is pre-mapped and the codes are claimed when the import commits. Until then the labels print and scan to the neutral page (service-and-replacement SVC-003): "Nothing to show for this label" with "Check the label or ask the person who gave you the device." (amended 2026-12-01, integration). | event | v1 | BIZ-03, BIZ-29 |

### 4.7 T4: inventory sheet and CSV checker

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-020 | The system shall offer the inventory sheet as XLSX, CSV and "Copy to Google Sheets". Its asset columns shall be exactly those of the onboarding-and-import asset template manifest, followed by the opening-handover columns (customer, recipient, start date, due date); it shall have an instructions tab, one example row with an Indian date (15/08/2025) and amount (1,50,000), and drop-downs for grade and status. A CI test shall fail when the sheet's headers differ from the manifest. | ubiquitous | v1 | BIZ-04 |
| MKT-021 | When the visitor drops a CSV or XLSX file, the system shall check it in the browser with the same parsing and row-rule module as the importer: encoding (ONB-014), `DD/MM` dates only (ONB-016), Indian or Western number grouping (ONB-017), missing serial, duplicate serial after normalising (CAT-009), unknown grade and column count, returning the issue codes of ONB Appendix A. It shall refuse files over 10,000 rows or 10 MB (ONB-013), say which checks need an account (existing serials, models, customers), and keep the page responsive while checking. | event | v1 | BIZ-04 |
| MKT-022 | When the visitor chooses "Continue", the system shall stage the checked file as a UTF-8 CSV with the manifest headers (an `assets_csv` payload). The first-run import shall apply a system mapping template for those headers, so mapping is collapsed. A sheet filled in as instructed shall pass `import.validate` with no error. | event | v1 | BIZ-04, FND-04 |

### 4.8 T3: rental quote calculator

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-023 | The T3 tool shall take business name, optional customer, one or more lines (model, quantity, rate, basis monthly, weekly or daily), start and end dates, deposit (per unit, or months of rent), delivery fee, a GST rate (default 18%, editable, labelled estimate) and "Same state (CGST + SGST)" or "Other state (IGST)". It shall count billable periods with the shared domain function that implements RF-009, and shall not reimplement it. It shall compute GST on the taxable subtotal, rounding each GST component to the paisa separately. It shall have no discount line. | event | v1 | BIZ-05 |
| MKT-024 | The quote shall show lines, delivery, the GST split, the total and the deposit (refundable, shown apart from the total) in a `PriceBreakdown` (`gst` variant), and the PDF shall say "Quote, not a tax invoice" and "GST is an estimate". The PDF shall be English in v1 and shall shape Indic customer and business names correctly. | ubiquitous | v1 | BIZ-05 |
| MKT-025 | When the visitor chooses "Continue", the system shall stage a `quote` payload (models and rates, basis, customer, dates, quantities) so that the models and rates pre-fill price policies and the customer, dates and quantities pre-fill the first-rental quick start. The T3 tool itself (MKT-023, MKT-024) stays v1; only this handoff moves to v1.x, because launch-scope §7.1 defers BIZ-05 and the quote handoff needs the quick start to read a `quote` payload (MKT-OQ-21). (amended 2026-12-01, integration) | event | v1.x | BIZ-05 |

### 4.9 T2, T5 and the checklist

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-026 | The T2 tool shall take units, average monthly rate, utilisation %, purchase cost per unit, repair cost per unit per month and laptops lost per year, and show monthly revenue, the value of 5 and 10 more utilisation points, payback months per unit = cost ÷ (rate × utilisation − repair), yearly cost of lost laptops and the Starter price as a share of revenue, with every formula under "How we calculate". It shall make no claim that Gearlivo raises utilisation, shall present sample values as examples and not market figures, and shall stage a `fleet_profile` payload (fleet-size band as `org.fleet_size_band`, WSP-057, amended 2026-12-01, integration; rate). If the payback denominator is zero or negative, then it shall say "Does not pay back at these numbers". | optional | v1.1 | BIZ-06 |
| MKT-027 | Where the checklist sheet is enabled (v1.1), the system shall offer a printable handover and return checklist per asset category that matches the evidence capture checklist. Where the agreement template is enabled (later), it shall offer a fixed template with a few choices (parties, term and rate basis, deposit, late return, damage and loss, accessories, data wiping, governing state), English only, marked "Template, not legal advice", and only after the lawyer-review record exists (MKT-002). | optional | v1.1 / later | BIZ-07, BIZ-08 |

### 4.10 Lead capture and consent

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-028 | Where the visitor has a result, the system shall offer optional capture after it: email, phone, fleet-size band (`org.fleet_size_band`, WSP-057), and one unticked checkbox per purpose (`send_requested_file`: "Email me a link to this tool once"; `product_updates`: "Tell me about Gearlivo updates"; LGL's `consent.purpose` values, amended 2026-12-01, integration). `ConsentNotice` shall state the data, the purpose and how to withdraw, and link the notice. The form shall have no free-text field, shall never block or hide the result, and shall be protected by rate limits and a honeypot field with no third-party service. | optional | v1 | BIZ-03..06 |
| MKT-029 | When `lead.submit` is called, the system shall store, per ticked purpose, the contact, the purpose, the notice version, the locale, the source tool and the time through the `privacy-terms-and-data-lifecycle` consent ledger. If the notice version sent is not the current one, then it shall reject with `409 CONSENT_NOTICE_STALE` and store nothing. An unticked purpose shall store nothing. | event | v1 | BIZ-03..06 |
| MKT-030 | The system shall send any lead email from a marketing sender outside the product's system-email pipeline, outbound only, with a withdrawal link in every message. When `lead.withdraw` is called with a valid token, it shall mark every purpose for that contact as withdrawn and stop sending. Retention and erasure follow `privacy-terms-and-data-lifecycle`. Leads shall never enter a product drip or an organisation's data. | event | v1 | BIZ-03..06 |

### 4.11 Label-kit order

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-031 | The system shall serve `/label-kits` with kit sizes and prices from the catalogue (hypotheses: 300 labels ₹2,999 and 1,000 labels ₹8,999, each "+ GST" with the inclusive amount below), and an order form needing no account: kit size, quantity (up to the configured maximum), business name, tag prefix and start number, contact name, email, phone, delivery address in India, optional GSTIN (`GstinField` format and state-code check), and the consent notice. It shall have no notes field. Before the gate opens and until the CA's decision on GST for goods is recorded (MKT-002), it shall not accept orders. | optional | v1 | BIZ-28 |
| MKT-032 | When `labelKitOrder.submit` is called with a `request_id`, the system shall create one order in status `requested` and return its reference; a repeat with the same `request_id` shall return the same order. Payment shall be manual in v1: no payment is taken on the form. Orders shall move only through `requested` → `awaiting_payment` → `paid` → `printing` → `dispatched` → `delivered`, or to `cancelled`, set by `labelKitOrder.setStatus` with `platform.kitOrder.manage`. Each change shall send a fixed-template notice to the buyer (dispatch adds a courier name and tracking number, both short structured fields). That notice is the platform notice `kit_order_status` with a `status` field, recipient kind `kit_buyer`, stored in the platform table (notifications NTF-051..053, Appendix A.2); the order screen is ADM-S13 (amended 2026-12-01, integration). | event | v1 | BIZ-28 |
| MKT-033 | When an order moves to `printing`, `labelKitOrder.allocate` shall draw the ordered number of codes from the claimable pool into a batch bound to the order (not to any organisation), and export the print file (code, tag, business name) for the print vendor. The labels shall show the QR, the tag and the business name and no serial. The buyer shall receive a claim key at `dispatched`; the organisation that presents it at first-run claims the batch (asset-catalog BIZ-29). The delivery address shall go only to the order record and the print vendor, and never to logs or events. | event | v1 | BIZ-28, BIZ-29 |

### 4.12 Tool-to-trial handoff

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-034 | After the result, the system shall show one `HandoffCard` per tool page with a summary of the staged data (counts and names of fields, not contents) and one primary "Continue in Gearlivo". It shall never appear before the result. The staged payload shall be versioned (`handoff_v1`) with kinds `assets_csv`, `quote` and `fleet_profile`, and validated against a schema from `packages/contracts`; an unknown version or kind shall be refused. | event | v1 | BIZ-03..06, BIZ-09 |
| MKT-035 | The system shall treat staged data as untrusted input. The app shall upload it as the first import (`import.upload`) only after the account exists, run the normal preflight (ONB-013..027), show the dry-run report, and commit only when the user confirms the `plan_hash`. It shall never commit automatically. | unwanted | v1 | FND-04 |
| MKT-036 | Where the tools and `/start` share one origin (hosting decision: [ADR-0021](../../architecture/adr/0021-marketing-site-hosting.md), Accepted 2026-12-01), the staged data shall stay in the browser until the account exists. Where the app must live on another origin, then "Continue" shall create a one-time handoff token that expires in 24 hours, tell the visitor before it uploads anything, and be consumed on first use. | optional | v1 / v1.x | BIZ-09 |
| MKT-037 | The system shall land staged data as follows: T1 and T4 at first-run import (pre-mapped); T3 at the first-rental quick start; T2 at workspace creation (fleet-size band) and the quick-start rate; T5 as terms template version 1. `/start` shall show one line naming what is waiting ("From QR labels: 240 units are ready to import"). If the visitor picks sample data, the staged data shall wait and the demo shall offer "Start with my real data". The signup source (tool id and campaign, no personal data) shall go to BIZ-09. | event | v1 | BIZ-09, FND-04 |

### 4.13 Site languages

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-038 | The system shall keep one `publishedLocales` list (default `en-IN` and `hi-IN`, D-4, H-31). A locale shall be added only after every site string, tool string and caption in it has a recorded human review (MKT-002). Product-only locales are never listed. | ubiquitous | v1 | BIZ-01 |
| MKT-039 | The system shall serve `/` as en-IN and `/hi/`, `/te/`… per published locale, with `<html lang>` per page. Every page shall list in its head, in the sitemap per locale, all published locales including itself, as fully qualified URLs, with return links on every version and `x-default` pointing to `/`. A request for an unpublished locale shall return 404. `LocaleSwitcher` shall list only published locales, each in its own script with a `lang` attribute, and the site shall not redirect by browser language. | ubiquitous | v1 | BIZ-01 |
| MKT-040 | The system shall load a Noto script font only on its locale's pages, apply the per-script line-height tokens, use no letter-spacing on Indic text, and handle a 40% text expansion without clipping. Legal text, the agreement template and PDFs shall stay in English until a human-reviewed translation exists; the T3 PDF may add Hindi after review. | ubiquitous | v1 | BIZ-01, BIZ-05 |

### 4.14 SEO, performance and security

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-041 | The system shall build landing, pricing, feature, FAQ and tool pages as static pages with their content in the initial HTML, in a bundle separate from the app. Landing JavaScript shall be at most 90 KB gzipped; each tool at most 150 KB at first load, with PDF, XLSX and QR libraries loaded only when the visitor acts and heavy work run in a Web Worker. The hero image shall be at most 120 KB (AVIF or WebP) with width and height set. Fonts shall be self-hosted and subset, with `font-display: swap`. | ubiquitous | v1 | BIZ-01 |
| MKT-042 | The system shall meet, at the 75th percentile on mobile over 4G and a low-end Android profile, LCP ≤ 2.0 s, INP ≤ 200 ms and CLS ≤ 0.05 on the landing page, the pricing page and every tool. A lab check in CI shall fail the build on a miss; a first-party, aggregate field measurement shall report the same three numbers. | ubiquitous | v1 | BIZ-01 |
| MKT-043 | The system shall give every page a self-referential canonical in its own language, point tool URLs that carry a query string to the clean tool URL, and keep all tool state out of URLs. It shall add `SoftwareApplication` data with an INR `Offer` that matches the visible price, and `BreadcrumbList`; `/start`, `/q/*` and `/l/*` shall be excluded from sitemaps and robots-blocked or `noindex`. | ubiquitous | v1 | BIZ-01 |
| MKT-044 | The system shall send a strict Content-Security-Policy with no inline scripts, serve over HTTPS only, and load no third-party script, font, video host, pixel or session replay on any public page. If a non-essential tracker is ever added, then it shall load only after a consent banner with equal "Accept" and "Reject" buttons, and nothing shall run before the choice. | unwanted | v1 | BIZ-01, BIZ-17 |
| MKT-045 | The system shall meet WCAG 2.1 AA on every public screen: native HTML first, visible focus, keyboard access to every action, reflow at 320 px, captions on video, `lang` on mixed-script text, state shown by icon and text, and tool results announced politely. | ubiquitous | v1 | BIZ-01 |

### 4.15 Events, badge and remaining pages

| ID | Requirement | Type | Phase | PRD |
|---|---|---|---|---|
| MKT-046 | The system shall emit first-party, cookieless funnel events defined by `product-telemetry`: `site.page_viewed`, `site.cta_clicked`, `site.pricing_viewed`, `site.pricing_cycle_changed`, `site.video_played`, `site.locale_switched`, `tool.opened`, `tool.result_produced`, `tool.downloaded`, `tool.handoff_clicked`, `lead.submitted`, `kit.order_submitted`, `signup.started`. Properties shall be limited to page template, locale, tool id, purpose, kit size, row-count band and error code; never a name, email, phone, serial, file content, free text or persistent identifier. | ubiquitous | v1 | BIZ-17 |
| MKT-047 | When a landing request carries `?ref=<code>` from a "Powered by" badge, the system shall validate its format, keep it for the visit without a cookie, pass it to signup as the referral code, ignore an invalid code silently, never show or hint which organisation owns it, and leave it out of events. The page shall look the same with or without a code. | event | v1 | BIZ-31 |
| MKT-048 | Where pillar pages are enabled, the system shall serve one static page per pillar, linked from "Learn more", using the same template, claims register and locale rules as the landing page. | optional | v1.x | BIZ-01 |
| MKT-049 | Where `site.mode` is `waitlist`, the system shall serve S11 with one required contact (email or WhatsApp number), optional fixed-option answers (fleet-size band as `org.fleet_size_band`, current tool, city from a list with "Other", biggest problem, preferred language) and one unticked consent for the `consent.purpose` `waitlist` (amended 2026-12-01, integration), and shall show a confirmation that links to the survey. It shall use `lead.submit`. | optional | v1 | BIZ-01 |
| MKT-050 | (amended 2026-12-01, integration) The system shall keep one registered source list, `signup.src`: `direct`, `search`, `community`, `outreach`, `referral`, `partner`, `tool:<tool.id>` (one per free tool) and `campaign:<registered slug>`. When a landing or tool request carries a `src` value, the site shall keep it for the visit without a cookie and pass it to signup, where plans-and-subscription stores it as `signup_source` (SUB-005) and product-telemetry records it as `src` (TEL-019). A value not on the list shall become `unknown` in both places and never fail a page or signup; the value shall hold no name, email or free text. Adding a campaign slug is a config change with a review, not free input. | event | v1 | BIZ-09, BIZ-17 |

## 5. Commands

All commands follow the [Commands & sync spec](../commands-and-sync/spec.md) (`CMD-`). The public commands run with no session and no organisation, so they use a new path, **`public-api`** (proposed in §5.x): anonymous, rate-limited, gate-checked, never offline-queued. They write no organisation data.

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `qrPool.reserve` | public-api | none (rate-limited) | N unclaimed `public_code`s and a batch key (hash stored) | `VALIDATION_FAILED`, `RATE_LIMITED`, `PUBLIC_SURFACE_CLOSED` | MKT-001, MKT-017 |
| `lead.submit` | public-api | none | Lead and one consent record per ticked purpose | `VALIDATION_FAILED`, `RATE_LIMITED`, `CONSENT_NOTICE_STALE`, `PUBLIC_SURFACE_CLOSED` | MKT-028, MKT-029, MKT-049 |
| `lead.withdraw` | public-api | withdrawal token | All purposes for the contact marked withdrawn | `VALIDATION_FAILED`, `RATE_LIMITED` | MKT-030 |
| `labelKitOrder.submit` | public-api | none | Order in `requested`, reference returned, confirmation notice | `VALIDATION_FAILED`, `RATE_LIMITED`, `PUBLIC_SURFACE_CLOSED` | MKT-031, MKT-032 |
| `labelKitOrder.setStatus` | online-only | `platform.kitOrder.manage` | Status changed, fixed notice sent | `INVALID_TRANSITION`, `NOT_FOUND`, `VALIDATION_FAILED` | MKT-032 |
| `labelKitOrder.allocate` | online-only | `platform.kitOrder.manage` | Codes drawn into an order batch, print file exported | `INVALID_TRANSITION`, `NOT_FOUND`, `POOL_EXHAUSTED` | MKT-033 |
| `handoff.create` | public-api | none | One-time token for staged data, 24-hour expiry (only if the origins differ) | `VALIDATION_FAILED`, `RATE_LIMITED` | MKT-036 |
| `telemetry.site` | public-api | none | Aggregate event stored (owned by `product-telemetry`) | `VALIDATION_FAILED`, `PUBLIC_SURFACE_CLOSED` | MKT-046 |

Claiming a pool batch happens inside `import.commit` or `asset.create` (asset-catalog, BIZ-29); this spec does not add a claim command.

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1 | New path `public-api` (anonymous, rate-limited, gate-checked, no `command_log` row with an org). Online-only: `labelKitOrder.setStatus`, `labelKitOrder.allocate`. Public-api: `qrPool.reserve`, `lead.submit`, `lead.withdraw`, `labelKitOrder.submit`, `handoff.create`, `telemetry.site` (owner TEL) |
| CMD §5.2 errors | `503 PUBLIC_SURFACE_CLOSED` (`mkt.error.surfaceClosed`) · `409 CONSENT_NOTICE_STALE` (`mkt.error.noticeStale`) · `409 POOL_EXHAUSTED` (`mkt.error.poolExhausted`, platform use). Reused: `VALIDATION_FAILED`, `RATE_LIMITED`, `INVALID_TRANSITION`, `NOT_FOUND` |
| Permission key | `platform.kitOrder.manage` for the founder console (not an organisation role); owner ADM |
| Audit events | `kit_order_status_changed`, `kit_order_codes_allocated` (platform-level) |

### 5.y Design-system requests

Use existing composites first. Proposed in [ux-review §5](../../strategy/ux-review.md), needed here, to be added by the integrator as DS-051: `MarketingShell`, `PublicToolShell`, `HandoffCard`, `LocaleSwitcher`, `ConsentNotice`, plus `PlanCard`, `PlanCompare`, `GstinField` (shared with `plans-and-subscription`). Extensions: `FileDropzone` and `WizardSteps` on platform P; `PriceBreakdown` variant `gst`; `EmptyState` and `ErrorState` on platform P.

New in this spec: `PosterVideo` (native video with poster, captions, transcript link, pause; loads on click). No other new composite: the label preview is the first page of the generated PDF shown as an image in a `Card`.

### 5.z Cross-spec asks

- **asset-catalog (BIZ-29, CAT-010, CAT-026, CAT-029):**
  1. A claimable pool: a `public_code` may be pre-allocated to a pool batch (`unclaimed`) and bound once to a unit when the batch is claimed (by an organisation presenting the batch key or claim key). Bound codes are immutable (CAT-010 stays).
  2. A browser scan of an unclaimed code and of an unknown code shall return the same neutral page ("Nothing to show for this label" and "Check the label or ask the person who gave you the device.", SVC-003) (amended 2026-12-01, integration) so the page is not a test for valid codes.
  3. An optional `asset_tag` on a unit; CAT-026 label shows the asset tag where present, else the business ID. `GL-` business IDs stay server-assigned (CAT-008).
  4. `asset.create` and import accept a pool `label_code` only with a valid batch or claim key; another organisation's batch is refused.
- **onboarding-and-import:**
  1. Publish the asset template columns as one manifest (default list in Appendix A) used by ONB-045 sample CSVs and by the site sheet; add `Asset tag` and an optional `Label code` column.
  2. Add system mapping templates for those headers (ONB-020 addition) and a fast lane when one matches (ux-review item 5).
  3. Accept a staged payload as the first import (`import.upload`) with the batch key for pool claim; show "Start with: my N units from QR labels" in the workspace step (ONB-S01 or WSP-S04); add the first-rental quick start ONB-S10 reading a `quote` payload.
  4. Keep ONB-013 (CSV only) as is: the site converts XLSX to CSV in the browser.
- **workspace-and-team and `plans-and-subscription`:** `/start` shows the staged line (MKT-037); the signup records `signup_source` and `referral_code` (BIZ-09); the plan catalogue is exported at build time as static JSON (prices, limits, trial days, Starter cap, GST registration flag, public plan list); `site.mode` and the release record are founder-controlled config.
- **secure-links (BIZ-31, SHL-036, SHL-037):** the badge link target is `https://<site>/?ref=<code>`, a plain link, no script, `rel="noopener"`; always on vendor links; removable on customer links only with L2 (D-6, H-31).
- **product-telemetry:** register the events in MKT-046 with the allowed properties; no persistent identifier from this spec; the endpoint obeys MKT-001.
- **privacy-terms-and-data-lifecycle:** own the notice text and version, the consent ledger (purpose, notice version, time, locale, source, withdrawal), lead and order retention, erasure, and the privacy and terms pages that the footer links to.
- **platform-admin-and-support:** an orders screen for `labelKitOrder.setStatus`, `labelKitOrder.allocate` and the print-file export; the notices in MKT-032. Done: ADM-045, ADM-S13 and the key `platform.kitOrder.manage` in ADM's operator key table; the notice is `kit_order_status` in notifications Appendix A.2 (amended 2026-12-01, integration).
- **rental-finance:** export the period calculation (RF-009) as a pure function in `packages/domain` that the site may import.
- **`_vocabulary.md` (integrator):** platform letter `P`; enums `kit_order.status` (`requested` · `awaiting_payment` · `paid` · `printing` · `dispatched` · `delivered` · `cancelled`), ~~`lead.purpose`~~ withdrawn: lead forms use LGL's `consent.purpose` (`send_requested_file` · `product_updates` · `waitlist`); `signup.src` (MKT-050: `direct` · `search` · `community` · `outreach` · `referral` · `partner` · `tool:<tool.id>` · `campaign:<slug>` · `unknown`), shared with SUB `signup_source` and TEL `src`; fleet-size answers use `org.fleet_size_band` (WSP-057); notice type `kit_order_status` (amended 2026-12-01, integration); `site.mode` (`waitlist` · `trial`), `handoff.kind` (`assets_csv` · `quote` · `fleet_profile`); command path `public-api`; composites in §5.y.
- **Policies and templates (outline):** name an owner for the workspace terms template that a T5 handoff would create (GP-036 pins the version).

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites. No message, helpdesk or live-help UI anywhere; no widget. Same tokens as the app (Direction A, ux-review §6).

### 6.1 Screen inventory

| Screen ID | Name | Platform | Route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| MKT-S01 | Landing | P | `/`, `/{locale}/` | visitor | Start free trial (or Join the waitlist) | Search, links, badge | MKT-005..008, 047 |
| MKT-S02 | Pricing | P | `/pricing` | visitor | Start free trial | S01, footer | MKT-009, 010 |
| MKT-S03 | Walkthrough and video | P | `/walkthrough` | visitor | Open the walkthrough / play | S01 | MKT-011, 012 |
| MKT-S04 | Free tools hub | P | `/tools` | visitor | Open a tool | S01, footer | MKT-005, 013 |
| MKT-S05 | T1 QR label generator | P | `/tools/qr-labels` | visitor | Download PDF | S04, search | MKT-016..019 |
| MKT-S06 | T4 Inventory sheet and checker | P | `/tools/inventory-sheet` | visitor | Download sheet / Check file | S04, search | MKT-020..022 |
| MKT-S07 | T3 Rental quote calculator | P | `/tools/rental-quote` | visitor | Download PDF | S04, search | MKT-023..025 |
| MKT-S08 | T2 ROI calculator (v1.1) | P | `/tools/roi-calculator` | visitor | Continue in Gearlivo | S04 | MKT-026 |
| MKT-S09 | Checklist and agreement template (v1.1 / later) | P | `/tools/handover-checklist`, `/tools/rental-agreement` | visitor | Download | S04 | MKT-027 |
| MKT-S10 | Label-kit order | P | `/label-kits` | visitor | Request kit | S01, S05, S06 | MKT-031..033 |
| MKT-S11 | Waitlist (pre-launch) | P | `/waitlist` | visitor | Join the waitlist | S01, S02 | MKT-049 |
| MKT-S12 | Pillar page (v1.x) | P | `/product/<pillar>` | visitor | Start free trial | S01 | MKT-048 |
| MKT-S13 | Not found and locale unavailable | P | any unknown URL | visitor | Go to home | any | MKT-039 |

### 6.2 Per-screen spec

Operator questions: S01 to S04 answer "can this fix my problem and what does it cost"; S05 to S09 answer "what do we own" and "what to collect" (labels, sheet, quote); S10 answers "what do we own" (durable labels); S11 to S13 support them.

#### MKT-S01 Landing

- **Content priority:** 1 hero · 2 problem · 3 three steps · 4 proof (video, walkthrough) · 5 pillars · 6 languages and offline · 7 free tools · 8 pricing teaser · 9 FAQ · 10 final call to action and footer.
- **Primary:** Start free trial. **Secondary:** See it work, Free tools.
- **Data:** static; plan catalogue JSON; claims register. No commands.

```
Desktop (>=1024)                                           Mobile (360)
+ [G] Gearlivo  Product Pricing Free-tools EN v Sign in [Start free trial] + + [G] Gearlivo    = +
| Know which laptop is where, and prove it.             +-------------+  | | headline           |
| {subhead}                                             | phone: scan |  | | subhead            |
| [ Start 30-day free trial ] [ See it work (2 min) ]   | > handover  |  | | [Start free trial] |
| Free tools >                                          +-------------+  | | [See it work     ] |
| No card. Export your data any time.                                    | | Free tools >       |
+------------------------------------------------------------------------+ +--------------------+
 2 Problem: 3 cards (Lost track . Disputes . Month end) + closing line
 3 How it works: 1 Import your sheet . 2 Reserve the units . 3 Scan, photo, sign
 4 Proof: video poster + "Try it yourself" chapters
 5 Pillars: Prove it . Close it . Run it your way   (accordion on mobile)
 6 Languages and offline   7 Free tools strip   8 Pricing teaser (2 PlanCards)
 9 FAQ accordion   10 Final CTA + footer
```

#### MKT-S02 Pricing

- **Content priority:** plan cards · GST rule line · trial line · compare table · GST note and GSTIN hint · FAQ on limits, upgrade, downgrade, cancel, export.
- **Primary:** Start free trial. **Data:** plan catalogue only.

```
+ Pricing --------------------------------- ( Monthly * | Annual: 2 months free ) +
| +- Starter -------------------+  +- Growth -- Recommended for 150+ laptops -+   |
| | ₹1,499 / month + 18% GST    |  | ₹3,999 / month + 18% GST                 |   |
| | ₹1,768.82 incl. GST         |  | ₹4,718.82 incl. GST                      |   |
| | Up to {150} active laptops  |  | Up to 1,000 active laptops               |   |
| | 3 staff users               |  | 10 staff users . vendor links            |   |
| | [ Start free trial ]        |  | [ Start free trial ]                     |   |
| +-----------------------------+  +------------------------------------------+   |
| {days}-day free trial, no card. Link users are free and unlimited.               |
| Compare plans (PlanCompare)   GST note   FAQ                                     |
+----------------------------------------------------------------------------------+
Mobile: cards stack; the compare table becomes one accordion per plan.
```

#### MKT-S03 Walkthrough and video

- **Content priority:** video poster, captions, transcript · "Try it yourself" with 3 chapters (v1.x; in v1 the chapters link to video timestamps) · fictional-data note.
- **Primary:** Play / Open the walkthrough.

```
+ See a real handover -----------------------------------+
| +- poster  > 1:30  CC -----+  +- Try it yourself ----+ |
| |                          |  | No signup. Fictional | |
| |                          |  | ( ) Rent 3 laptops   | |
| +--------------------------+  | ( ) Swap a faulty one| |
| Transcript . Hindi captions   | ( ) Return, reconcile| |
|                               | [ Open walkthrough ] | |
+-------------------------------+----------------------+-+
```

#### MKT-S04 Free tools hub

- **Content priority:** one card per live tool (name, one-line job, "Stays in your browser"), then the label-kit card. Cards for tools not yet enabled are not shown. Mobile: two-column grid.

#### MKT-S05 T1 QR label generator

- **Content priority:** units input and column map · layout · preview · download · "Serials are not printed" note · handoff · optional capture.
- **Primary:** Download PDF. **Data:** `qrPool.reserve`.
- **States of note:** empty (3 sample rows); reading; no tag column ("Number them for me"); duplicate tags; over 500 rows; code service down ("Try again, or download plain labels"); PDF ready.

```
Desktop                                                     Mobile
+ Free QR asset labels ---------------------------------+   + Free QR labels     +
| +- 1 Your units ---------------+ +- Preview . A4, 24 ---+|  | [ Choose file ]    |
| | [ Choose file ] or paste     | | [Q][Q][Q][Q] ...     ||  | or paste a list    |
| | 240 rows . 3 columns found   | | [Q] AC-0012          ||  | 240 rows found     |
| | Asset tag [ Tag        v ]   | |     Dell Latitude    ||  | Tag   [Tag v]      |
| | Model     [ Model      v ]   | |     Acme Rentals     ||  | Layout [A4, 24 v]  |
| | Business  [ Acme Rentals ]   | | 10 sheets            ||  | [ preview ]        |
| | Layout (*) A4 24 ( ) 50x25   | | [ Download PDF ]     ||  | [ Download PDF ]   |
| | Start at label [ 1 ]         | +----------------------+|  | Next step >        |
| +------------------------------+                         |  +--------------------+
| Next: "Make these labels live: import the 240 units."    |
| [ Continue in Gearlivo > ]   Durable labels? See label kits |
+----------------------------------------------------------+
```

#### MKT-S06 T4 Inventory sheet and checker

- **Content priority:** get the sheet (XLSX, CSV, Google Sheets) · check your file (summary, issues list with row, column, value, issue; filter by issue) · note on checks that need an account · handoff.
- **Primary:** Download XLSX (left) / Choose file (right). T6 becomes a second download card later.

```
+ Free laptop inventory sheet ------------------------------------+
| +- Get the sheet -----------+ +- Check your file -------------+ |
| | [ Download XLSX ]         | | [ Choose file ]               | |
| | CSV . Google Sheets       | | 415 rows checked              | |
| | Columns match Gearlivo    | | ok  412 ready                 | |
| | import. Help in tab 1.    | | (!) 2 duplicate serials       | |
| +---------------------------+ | (x) 1 bad date, row 88        | |
|                               | [ See all issues ]            | |
|                               +-------------------------------+ |
| Next: "Looks good. Import it into Gearlivo."  [ Continue > ]    |
+-----------------------------------------------------------------+
Mobile: the two cards stack; issues open as cards.
```

#### MKT-S07 T3 Rental quote calculator

- **Content priority:** quote details form · live quote (`PriceBreakdown` gst) · deposit apart · download · handoff. **Primary:** Download PDF.

```
+ Free rental quote calculator ---------------------------+
| +- Quote details --------------+ +- Quote -------------+ |
| | Model [ Dell Latitude 5440 ] | | 3 x Latitude 5440   | |
| | Qty [ 3 ]  Rate [ 1,500 ]    | | 1,500 x 3 months    | |
| | Basis [ Monthly v ]          | |         13,500.00   | |
| | + Add line                   | | Delivery    500.00  | |
| | Dates [01/11/2026]-[31/01/27]| | CGST 9%   1,260.00  | |
| | Deposit [ 1 month v ]        | | SGST 9%   1,260.00  | |
| | Delivery fee [ 500 ]         | | Total    16,520.00  | |
| | GST [18]% (*)Same ( )Other   | | Deposit   4,500.00  | |
| +------------------------------+ | (refundable)        | |
|                                  | [ Download PDF ]    | |
| Next: "Turn this quote into a booking with proof." [ Continue > ] |
+------------------------------------------------------------+
```

#### MKT-S08 T2 ROI calculator (v1.1)

- Inputs: units, rate, utilisation, cost per unit, repair per month, lost per year. Results: revenue, value of +5 and +10 points, payback, lost laptops per year, "How we calculate". No claim about raising utilisation.

```
+ Laptop rental ROI calculator ----------------------------------+
| +- Your fleet --------------+ +- Results -------------------+   |
| | Units         [ 300 ]     | | Revenue / month   2,92,500  |   |
| | Rate / month  [ 1,500 ]   | | +5 points       22,500 / mo |   |
| | Utilisation   [ 65 ] %    | | Payback / laptop  50 months |   |
| | Cost / laptop [ 45,000 ]  | | Lost laptops  1,80,000 / yr |   |
| | Repair / month[ 75 ]      | | How we calculate >          |   |
| | Lost / year   [ 4 ]       | +-----------------------------+   |
| +---------------------------+                                   |
| Next: "See your real utilisation every day."  [ Continue > ]    |
+-----------------------------------------------------------------+
```

#### MKT-S09 Checklist and agreement template (v1.1 / later)

- Checklist: pick a category, print. Agreement: a short wizard of fixed choices (`WizardSteps`), preview, DOCX and PDF. A banner reads "Template, not legal advice. Have a lawyer review it." The agreement page is not reachable until the lawyer-review record exists.

#### MKT-S10 Label-kit order

- **Content priority:** what you get (durable labels, live on first scan) · kit size and price · form · what happens next · consent notice. **Primary:** Request kit. **Data:** `labelKitOrder.submit`.

```
+ Label kits: durable QR labels, live on first scan -------------+
| Kit size  ( ) 300 labels   ₹2,999 + GST   ₹3,538.82 incl.       |
|           (*) 1,000 labels ₹8,999 + GST   ₹10,618.82 incl.      |
| Business name on label [ Acme Rentals ]  Tag prefix [AC-] Start [1] |
| Contact name [        ] Email [        ] Phone [        ]        |
| Delivery address (India) line 1 / line 2 / city / state / PIN    |
| GSTIN (optional) [               ]                               |
| ConsentNotice: we share your address with our print vendor to    |
|   ship this order. [ ] I have read the notice                    |
| [ Request kit ]                                                  |
| Next: 1 We email a GST invoice and payment details  2 You pay    |
|       3 We print and dispatch  4 You claim the labels at sign-up |
+------------------------------------------------------------------+
Confirmation: order reference and the four steps; no account needed.
```

#### MKT-S11 Waitlist (pre-launch)

```
+ Join the Gearlivo waitlist ---------------------------------+
| Email or WhatsApp number [                     ]  (required) |
| How many laptops do you rent out? [ 100-299 v ]              |
| What do you use today? [ Excel v ]  City [ Hyderabad v ]     |
| Biggest problem this year? [ Lost or unreturned v ]          |
| Preferred language [ English v ]                             |
| [ ] Contact me about Gearlivo  (ConsentNotice)               |
| [ Join the waitlist ]                                        |
+--------------------------------------------------------------+
```

#### MKT-S12 Pillar page (v1.x)

One static page per pillar: promise, 3 to 4 backed features with a small screenshot each, one trial call to action.

#### MKT-S13 Not found and locale unavailable

A neutral page: "This page isn't here." with a link home and the tools hub. For an unpublished locale it does not hint which locales are planned.

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | DS composite | Screens | Notes |
|---|---|---|---|---|
| Header, footer, language | `NavigationMenu`, `Select` | `MarketingShell`, `LocaleSwitcher` | MKT-S01..MKT-S13 | Separate from `LinkPageShell`; indexable |
| Hero, steps, problem cards | `Card`, `Button` | none | MKT-S01, MKT-S12 | Static image with text alternative |
| Pillars | `Card`, `Accordion` (mobile) | none | MKT-S01, MKT-S12 | Each line backed by a claim |
| FAQ | `Accordion` | none | MKT-S01, MKT-S02 | Optional `FAQPage` data |
| Plans | `Card`, `Switch`, `Table` | `PlanCard`, `PlanCompare`, `MoneyAmount` | MKT-S01, MKT-S02 | Prices from catalogue |
| Video | native `video` | `PosterVideo` | MKT-S01, MKT-S03 | Loads on click |
| Walkthrough | `Tabs`, `Card` | none | MKT-S03 | Static snapshot |
| Tool frame | `Card` | `PublicToolShell`, `EmptyState`, `ErrorState` | MKT-S05..MKT-S09 | Result before capture |
| File input | `Input` | `FileDropzone` | MKT-S05, MKT-S06 | CSV and XLSX |
| Column map | `Select` | none | MKT-S05 | |
| Steps | none | `WizardSteps` | MKT-S09 | Mobile one question per step |
| Quote | none | `PriceBreakdown` (`gst`), `MoneyAmount`, `DateRangeField` | MKT-S07 | |
| Issues list | `Table`, `Badge` | `StatusChip` | MKT-S06 | Stacked rows below 640 px |
| Handoff | `Card`, `Button` | `HandoffCard` | MKT-S05..MKT-S08 | One per page |
| Consent | `Checkbox` | `ConsentNotice` | MKT-S05..MKT-S08, MKT-S10, MKT-S11 | Never pre-ticked |
| Order form | `Form`, `Input`, `RadioGroup` | `GstinField` | MKT-S10 | react-hook-form + zod |
| Waitlist form | `Form`, `Select` | `ConsentNotice` | MKT-S11 | |
| Tool cards | `Card` | none | MKT-S04 | Only enabled tools |
| Not found | none | `EmptyState` | MKT-S13 | |

### 6.4 States matrix

Public pages have no sync, so Queued, Synced, Conflict and Permission hidden are `n/a`.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Rejected (code → copy key) | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|
| MKT-S01 | static, none | n/a | n/a | sections shown | n/a | page stays; video "Needs connection" `common.offline.needsConnection` | n/a | n/a | trial button becomes waitlist (MKT-006) | `ErrorState` for image failure: alt text shown |
| MKT-S02 | static | n/a | n/a | plans from catalogue | n/a | stays | n/a | n/a | "Not open yet" in waitlist mode `mkt.pricing.notOpen` | n/a |
| MKT-S03 | poster only | n/a | n/a | video and chapters | n/a | `mkt.video.offline` | video buffering | n/a | walkthrough hidden until v1.x | `mkt.video.error` |
| MKT-S04 | static | n/a | n/a | cards | n/a | stays | n/a | n/a | tool card hidden until enabled | n/a |
| MKT-S05 | `mkt.tool.reading` | 3 sample rows `mkt.t1.sample` | n/a | preview and counts | n/a | works until PDF library loads: `common.offline.needsConnection` | `mkt.t1.reserving` | `RATE_LIMITED` → `mkt.error.rateLimited`; `PUBLIC_SURFACE_CLOSED` → `mkt.error.surfaceClosed` | PDF disabled with no rows `mkt.t1.needRows` | `mkt.t1.poolDown` with plain labels |
| MKT-S06 | `mkt.tool.reading` | no file `mkt.t4.noFile` | issue filter returns none `mkt.t4.noMatch` | issues or all clear | n/a | works after load | `mkt.tool.checking` | not a sheet `mkt.t4.notSheet`; too big `mkt.t4.tooBig` | n/a | `mkt.t4.readError` |
| MKT-S07 | static | sample quote `mkt.t3.sample` | n/a | quote | n/a | works after load | n/a | end before start `common.date.endBeforeStart`; missing rate `mkt.t3.needRate`; bad amount `mkt.t3.badAmount` | PDF disabled until valid `mkt.t3.fixFirst` | `mkt.t3.pdfError` |
| MKT-S08 | static | sample `mkt.t2.sample` | n/a | results | n/a | works after load | n/a | utilisation over 100 `mkt.t2.badUtil`; zero cost `mkt.t2.badCost` | n/a | n/a |
| MKT-S09 | static | n/a | n/a | wizard and preview | n/a | works after load | n/a | n/a | agreement hidden until lawyer review | `mkt.t5.error` |
| MKT-S10 | static | n/a | n/a | form | n/a | submit disabled `common.offline.needsConnection` | `mkt.kit.sending` | `VALIDATION_FAILED` per field; `RATE_LIMITED` → `mkt.error.rateLimited`; `PUBLIC_SURFACE_CLOSED` → `mkt.kit.notOpen` | submit disabled until consent ticked `mkt.kit.needConsent` | `mkt.kit.error` |
| MKT-S11 | static | n/a | n/a | form | n/a | submit disabled `common.offline.needsConnection` | `mkt.waitlist.sending` | `VALIDATION_FAILED`; `CONSENT_NOTICE_STALE` → `mkt.error.noticeStale` | n/a | `mkt.waitlist.error` |
| MKT-S12 | static | n/a | n/a | page | n/a | stays | n/a | n/a | page hidden until v1.x | n/a |
| MKT-S13 | static | n/a | n/a | not found text | n/a | stays | n/a | n/a | n/a | n/a |

### 6.5 Copy

Banned words and unshipped claims are excluded (MKT-003, MKT-004). Prices in copy come from the catalogue through ICU placeholders.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `mkt.hero.headline` | Know which laptop is where, and prove it. | Marketing slot | 60 | none |
| `mkt.hero.subhead` | Gearlivo is rental operations software for Indian IT rental businesses. Scan, record a short video, hand over. Swaps, returns and month-end checks stay correct. | Do not mention languages until shipped (MKT-007) | 200 | none |
| `mkt.hero.cta` | Start {days}-day free trial | Button | 30 | `{days, plural, one {# day} other {# days}}` form kept in the key |
| `mkt.hero.ctaWaitlist` | Join the waitlist | Button, waitlist mode | 24 | none |
| `mkt.hero.secondary` | See it work | Button | 20 | none |
| `mkt.hero.trust` | No card. Export your data any time. | Claim gated | 50 | none |
| `mkt.pillar.close.promise` | Every problem ends as a finished job, with proof. | Replaces a banned phrase | 70 | none |
| `mkt.pricing.price` | {amount} / month + {rate}% GST | `+ GST` same size as `/ month` | 40 | `{amount}` is `MoneyAmount`, `{rate}` number |
| `mkt.pricing.inclusive` | {amount} incl. GST | Directly below the price | 30 | `{amount}` |
| `mkt.pricing.noGst` | No GST charged | Only if not registered | 20 | none |
| `mkt.pricing.notOpen` | Not open yet: join the list | Waitlist mode button | 30 | none |
| `mkt.pricing.linkUsers` | People who use your customer and vendor links are free and unlimited. | Claim gated | 90 | none |
| `mkt.tool.privacy` | Stays in your browser | Under the title | 30 | none |
| `mkt.tool.clearSample` | Clear and use mine | Button | 24 | none |
| `mkt.tool.madeWith` | Made with Gearlivo | Outputs, not label faces | 24 | none |
| `mkt.t1.noSerial` | Serials are not printed. Anyone can read a label. | Shown near preview and on the PDF cover | 60 | none |
| `mkt.t1.sheets` | {count, plural, one {# sheet} other {# sheets}} | Preview | 20 | `{count}` |
| `mkt.t1.poolDown` | We could not get label codes. Try again, or download plain labels. | Error | 80 | none |
| `mkt.t1.limit` | Up to 500 labels at a time | Error | 40 | none |
| `mkt.t3.estimate` | GST is an estimate | On the quote and PDF | 30 | none |
| `mkt.t3.notInvoice` | Quote, not a tax invoice | PDF | 40 | none |
| `mkt.t4.checked` | {count, plural, one {# row checked} other {# rows checked}} | Checker summary | 30 | `{count}` |
| `mkt.t4.needsAccount` | Some checks need an account, such as existing serials and models. | Checker note | 80 | none |
| `mkt.handoff.title` | Continue in Gearlivo | Primary button | 24 | none |
| `mkt.handoff.t1` | Make these labels live: import the {count, plural, one {# unit} other {# units}}. | Card | 70 | `{count}` |
| `mkt.start.staged` | From {source}: {count, plural, one {# item is} other {# items are}} ready to import. | `/start` line; `{source}` select | 80 | `{source}`, `{count}` |
| `mkt.consent.updates` | Tell me about Gearlivo updates | Checkbox, unticked | 40 | none |
| `mkt.consent.toolLink` | Email me a link to this tool once | Checkbox, unticked | 40 | none |
| `mkt.consent.withdraw` | You can withdraw any time using the link in every message. | Notice line | 80 | none |
| `mkt.kit.title` | Label kits: durable QR labels, live on first scan | Heading | 60 | none |
| `mkt.kit.notOpen` | Label kit orders are not open yet. | Gate closed | 60 | none |
| `mkt.kit.next` | We email a GST invoice and payment details, you pay, we print and dispatch, and you claim the labels at sign-up. | What happens next | 140 | none |
| `mkt.label.unclaimed` | Nothing to show for this label. Check the label or ask the person who gave you the device. | Neutral page owned by service-and-replacement (SVC-003, `svc.report.invalid.title` and `.body`); this key mirrors it and is removed if the site reuses the SVC keys (amended 2026-12-01, integration) | 90 | none |
| `mkt.error.rateLimited` | Too many tries. Please wait a minute and try again. | Reuses `RATE_LIMITED` | 70 | none |
| `mkt.error.surfaceClosed` | This is not open yet. | `PUBLIC_SURFACE_CLOSED` | 40 | none |
| `mkt.error.noticeStale` | The privacy notice changed. Please read it and submit again. | `CONSENT_NOTICE_STALE` | 70 | none |
| `mkt.error.poolExhausted` | No label codes are available right now. | Platform use | 60 | none |

Rules: sentence case; state only verified facts; no concatenation; plan for 40% expansion (Hindi). Error copy reuses the CMD error-code copy keys where one exists.

### 6.6 Accessibility checklist

Shared items (all screens unless noted):
- [ ] Focus order follows reading order; the skip link is the first stop.
- [ ] Every action is reachable by keyboard.
- [ ] Accessible names on icon buttons, the language switcher and the video controls.
- [ ] Tool results and status changes are announced once in a polite live region.
- [ ] Targets are at least 24 px on web, 44 px for primary actions.
- [ ] Colours come from tokens only; contrast passes in light and dark.
- [ ] State is never shown by colour alone (icon and text), including checker issues.
- [ ] Reduced motion is respected; the video never autoplays with sound.
- [ ] Text scales to 200% and the page reflows at 320 px.
- [ ] Errors are tied to their fields and the failed submit moves focus to a summary.
- [ ] Items in another script carry a `lang` attribute.

Per screen:

| Screen | Specific checks |
|---|---|
| MKT-S01 | Heading order h1 then h2 per section; accordion buttons expose expanded state; the static hero image has a text alternative |
| MKT-S02 | Monthly and annual toggle is a labelled switch; the table has header cells; "+ 18% GST" is real text, not an image |
| MKT-S03 | Captions in every published locale; a transcript link; a visible pause control; walkthrough chapters are a labelled tab list |
| MKT-S04 | Cards are links with the tool name as accessible name |
| MKT-S05 | Preview image has a text alternative ("24 labels, first AC-0001"); column selects have labels; a keyboard path for "paste a list" |
| MKT-S06 | Drop zone has a button alternative; the issues list is a table with headers, stacked rows below 640 px; filter state is announced |
| MKT-S07 | Each field has a visible label; the total is announced when it changes; date fields accept typing |
| MKT-S08 | Same as MKT-S07; formulas are text, not images |
| MKT-S09 | Wizard steps are announced "Step n of m"; the agreement preview is selectable text |
| MKT-S10 | Consent checkbox has its notice linked; address fields use `autocomplete` tokens; the confirmation moves focus to the reference |
| MKT-S11 | Same as MKT-S10; fixed-option answers use native selects |
| MKT-S12 | As MKT-S01 |
| MKT-S13 | The heading says what happened and the link says where to go |

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md |
|---|---|---|---|---|
| MKT-S01 | Two-column hero, three-column cards | Same | Two columns, pillars stack | One column, pillars as accordion, CTA last |
| MKT-S02 | Two plan cards side by side, compare table | Same | Cards side by side | Cards stack; compare table becomes one accordion per plan |
| MKT-S03 | Video left, chapters right | Same | Stacked | Stacked, transcript below |
| MKT-S04 | Four-card row | Three | Two | Two-column grid |
| MKT-S05 | Input left, preview right | Same | Stacked | Input, preview, handoff, then capture |
| MKT-S06 | Two cards side by side | Same | Stacked | Stacked; issues as cards |
| MKT-S07 | Form left, quote right | Same | Stacked | Form, quote, handoff |
| MKT-S08 | Inputs left, results right | Same | Stacked | Inputs, results, "How we calculate" |
| MKT-S09 | Choices left, preview right | Same | Stacked | One question per screen, preview last |
| MKT-S10 | Form with side summary | Same | Single column | Single column |
| MKT-S11 | Single narrow column | Same | Same | Same |
| MKT-S12 | As MKT-S01 | As MKT-S01 | As MKT-S01 | As MKT-S01 |
| MKT-S13 | Centred | Centred | Centred | Centred |

### 6.8 Offline and permission variants

"Roles" for public pages is the anonymous visitor; organisation roles do not apply.

| Screen | Works offline? | Actions showing "Needs connection" | Visitor | owner / operations / warehouse / technician |
|---|---|---|---|---|
| MKT-S01, MKT-S02, MKT-S03, MKT-S04, MKT-S12, MKT-S13 | Yes after load (static) | Video play, tool links not yet loaded | full | n/a (public) |
| MKT-S05 | Yes after load | Download PDF if the PDF library has not loaded; reserve codes | full | n/a (public) |
| MKT-S06 | Yes after load | Sheet download if not cached | full | n/a (public) |
| MKT-S07, MKT-S08, MKT-S09 | Yes after load | PDF or DOCX if the library has not loaded | full | n/a (public) |
| MKT-S10, MKT-S11 | No | Submit | full | n/a (public) |

The founder's order screens belong to the ADM console and use `platform.kitOrder.manage`.

### 6.9 Instrumentation

Funnel events are listed in MKT-046 and defined by `product-telemetry`. No personal data, no persistent identifier, nothing about file contents.

## 7. Acceptance tests

Tools: Vitest, Playwright (web), axe (a11y), Lighthouse CI for lab metrics. Tests marked *contract* run against the asset-catalog and onboarding-and-import specs once those add the §5.z items.

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| MKS-001 | integration | **Given** the release record without B1 **when** each of `qrPool.reserve`, `lead.submit`, `labelKitOrder.submit` and `telemetry.site` is called **then** each returns `503 PUBLIC_SURFACE_CLOSED` and nothing is stored | MKT-001 |
| MKS-002 | e2e-web | **Given** the gate is closed **when** any public page is requested **then** it has `noindex`, `robots.txt` disallows all, and the sitemap is empty | MKT-001 |
| MKS-003 | unit | **Given** a release record missing, one at a time, B1, notice version, terms link, catalogue version, GST decision, a reviewer for `hi-IN`, or the T5 lawyer record **when** the build runs with `published=true` **then** it fails naming that item | MKT-002, MKT-027 |
| MKS-004 | unit | **Given** a page using an unregistered claim, then one whose backing requirement is unshipped, then one on the "do not claim" list **when** the build runs **then** each fails | MKT-003 |
| MKS-005 | unit | **Given** catalogues containing a banned word, then "open thread" **when** the lint runs **then** it fails for each locale | MKT-004 |
| MKS-006 | e2e-web | **Given** every public page **when** loaded **then** no live-help, messaging or helpdesk script or frame is requested | MKT-004, MKT-044 |
| MKS-007 | e2e-web | **Given** the landing page **when** loaded with JavaScript disabled **then** all 10 sections appear in order in the HTML | MKT-005, MKT-041 |
| MKS-008 | e2e-web | **Given** the footer **when** each link is followed **then** security, privacy, terms, DPA and the language switcher resolve | MKT-005 |
| MKS-009 | e2e-web | **Given** trial days 30 then 14 in the catalogue **when** the hero renders **then** the button text changes; **given** `site.mode=waitlist` **then** every trial button reads "Join the waitlist" and goes to S11 | MKT-006 |
| MKS-010 | e2e-web | **Given** `site.mode=waitlist` **when** `/pricing` renders **then** plan buttons read "Not open yet: join the list" | MKT-006, MKT-009 |
| MKS-011 | e2e-web | **Given** one, then two shipped product locales **when** the landing renders **then** the languages block shows an offline-only block, then the two languages each in its script with `lang`; every feature line maps to a register claim | MKT-007 |
| MKS-012 | e2e-web | **Given** the FAQ **when** rendered **then** it has 6 to 8 questions, the GPS and accounting answers say no, and the data-location answer is absent until its claim is cleared | MKT-008 |
| MKS-013 | e2e-web | **Given** a catalogue with Starter cap 250 **when** `/pricing` renders **then** cards and compare table show 250, monthly is default, the annual toggle shows "2 months free", and AI voice and Advanced do not appear | MKT-009 |
| MKS-014 | unit | **Given** 149900 paise at 18% **when** formatted **then** "₹1,499 / month + 18% GST" and "₹1,768.82 incl. GST"; 399900 gives "₹4,718.82"; annual 1499000 gives "₹17,688.20"; with the not-registered flag it shows "No GST charged" and `GstinField` is hidden | MKT-010 |
| MKS-015 | visual | **Given** the pricing card **when** rendered at 360 and 1280 px **then** "+ 18% GST" has the font size of "/ month" and the inclusive amount sits directly below | MKT-010 |
| MKS-016 | e2e-web | **Given** the video block **when** loaded **then** only the poster is fetched; the video request starts on click from our own host; captions exist per published locale; a transcript link and a pause control exist; no autoplay with sound | MKT-011 |
| MKS-017 | e2e-web | **Given** the interactive walkthrough (v1.x) **when** the network is blocked after load **then** the three chapters run, no request reaches an organisation API, "Fictional data" is visible, and the end shows a trial call to action | MKT-012 |
| MKS-018 | e2e-web | **Given** any tool session with a file and typed names **when** the network log is read **then** the only request with user input is the explicit one (pool count, Continue, or the optional form) and it holds no tag, name or serial | MKT-013, MKT-017 |
| MKS-019 | e2e-web | **Given** a visitor with no sign-in and no email **when** they use T1, T3, T4 **then** the result and the download work first time and the capture and handoff regions render after the result | MKT-013, MKT-034 |
| MKS-020 | e2e-web | **Given** a tool page **when** opened **then** it shows a sample and "Clear and use mine"; **when** a file error occurs **then** it appears beside its field and other inputs stay | MKT-014 |
| MKS-021 | unit | **Given** the T1 PDF, the T3 PDF and the T4 sheet **when** generated **then** "Made with Gearlivo" is on the cover or footer or instructions tab and not on any label face | MKT-014 |
| MKS-022 | integration | **Given** a staged payload **when** stored **then** it is in IndexedDB only, no cookie is set, no URL carries data, it expires after 7 days, and "Clear my data" removes it | MKT-015, MKT-043 |
| MKS-023 | unit | **Given** a pasted list, a CSV and an XLSX **when** parsed in T1 **then** columns map; with no tag column it offers "AC-0001…"; duplicate tags are listed; 501 rows give "Up to 500 labels at a time" | MKT-016 |
| MKS-024 | integration | **Given** `qrPool.reserve` with count 240 **when** called **then** 240 unique codes of CAT-010 format return, the request body has only the count, 501 is refused, and repeated calls hit `RATE_LIMITED` | MKT-017 |
| MKS-025 | e2e-web | **Given** the reserve call fails **when** the visitor asks for the PDF **then** "Try again" and plain labels appear, and plain labels have no QR | MKT-017 |
| MKS-026 | e2e-web | **Given** a downloaded batch **when** the visitor downloads again **then** the same codes are used and no second reserve request is made | MKT-017 |
| MKS-027 | unit | **Given** a generated label **when** inspected **then** the QR encodes only `https://<domain>/q/<public_code>` at level Q with a quiet zone of at least 4 modules and modules of at least 0.5 mm, the face has the tag, business name and model and no serial or organisation ID, and the cover page has the batch key and the "Serials are not printed" line | MKT-018 |
| MKS-028 | visual | **Given** a business name in Devanagari **when** the A4 24-up sheet (with start position 5) and the 50 × 25 mm label render **then** conjuncts are shaped correctly and the layout matches the reference | MKT-018, MKT-024 |
| MKS-029 | e2e-web | **Given** T1 with 240 units **when** the visitor continues, signs up and reaches import **then** `/start` shows the staged line, the import is pre-mapped, and the batch codes bind to the units on commit (*contract*) | MKT-019, MKT-037 |
| MKS-030 | integration | **Given** an unclaimed pool code and an unknown code **when** each is opened in a browser **then** the responses are identical (*contract*) | MKT-017, MKT-019 |
| MKS-031 | unit | **Given** the sheet builder and the ONB manifest **when** CI runs **then** headers match exactly; the sheet has an instructions tab, the example row 15/08/2025 and 1,50,000, and drop-downs for grade and status | MKT-020 |
| MKS-032 | integration | **Given** the downloaded sheet filled as instructed **when** `import.validate` runs **then** there are no errors (*contract*) | MKT-020, MKT-022 |
| MKS-033 | unit | **Given** a fixture corpus of bad files (BOM, UTF-16, semicolons, month-first dates, `Rs. 45,000/-`, duplicate serials with dashes) **when** the checker and the server validator run **then** the issue codes are identical | MKT-021 |
| MKS-034 | e2e-web | **Given** a 10,000-row file **when** checked **then** the page stays responsive (INP ≤ 200 ms); a PDF gives "Save it as CSV or XLSX"; 10,001 rows give the too-big message; the note about checks that need an account is shown | MKT-021, MKT-041 |
| MKS-035 | e2e-web | **Given** a checked file **when** the visitor continues **then** a UTF-8 BOM CSV with manifest headers is staged and the first import applies the system template (*contract*) | MKT-022 |
| MKS-036 | unit | **Given** 3 × ₹1,500 monthly, 01/11/2026 to 31/01/2027, delivery ₹500, deposit one month, 18% same state **when** computed **then** 3 periods, lines 13,500.00, CGST 1,260.00, SGST 1,260.00, total 16,520.00, deposit 4,500.00; other state gives IGST 2,520.00; each GST component is rounded separately | MKT-023 |
| MKS-037 | unit | **Given** the RF-009 table (RFT-011 rows) **when** run through the site's period function **then** all match, and a lint rule fails any second implementation of the period count in the site | MKT-023 |
| MKS-038 | e2e-web | **Given** T3 **when** end is before start, a rate is missing, or an amount has 3 decimals **then** the named message shows and the PDF is blocked; the PDF says "Quote, not a tax invoice", marks GST as an estimate, shows the deposit apart, and renders a Hindi customer name correctly | MKT-024 |
| MKS-039 | e2e-web | **Given** a T3 quote **when** the visitor continues **then** rates, customer, dates and quantities pre-fill the quick start (*contract*) | MKT-025 |
| MKS-040 | unit | **Given** 300 units, ₹1,500, 65%, ₹45,000, repair ₹75, 4 lost **when** T2 runs **then** revenue 2,92,500, +5 points 22,500, payback 50 months, lost 1,80,000; a zero denominator gives "Does not pay back at these numbers"; utilisation 101 is refused; no text claims Gearlivo raises utilisation | MKT-026 |
| MKS-041 | e2e-web | **Given** the lawyer-review record is absent **when** the agreement route is requested **then** it returns 404; **given** the record **then** the page is English only with the "not legal advice" banner; the checklist page lists one sheet per category | MKT-027 |
| MKS-042 | e2e-web | **Given** a result **when** the capture region renders **then** it follows the result, both boxes are unticked, the notice shows data, purpose, withdrawal and the link, and the download works without filling it | MKT-028 |
| MKS-043 | integration | **Given** `lead.submit` with one ticked purpose **when** called **then** one consent record stores purpose, notice version, locale, source and time; an old notice version gives `CONSENT_NOTICE_STALE` and stores nothing; a filled honeypot or a burst gives no record or `RATE_LIMITED`; an unticked purpose stores nothing | MKT-028, MKT-029 |
| MKS-044 | integration | **Given** a stored lead **when** the withdrawal link is used **then** every purpose is withdrawn and later sends are suppressed; the sender config is not the system-email pipeline; every message carries the link | MKT-030 |
| MKS-045 | e2e-web | **Given** `/label-kits` **when** the gate is open and the GST decision recorded **then** the form needs no account, has no notes field, validates GSTIN format and state code, and shows prices with the inclusive amount; **given** the gate closed **then** submit returns `mkt.kit.notOpen` | MKT-031 |
| MKS-046 | integration | **Given** `labelKitOrder.submit` twice with the same `request_id` **when** called **then** one order exists and the same reference returns; status moves only along the allowed path and `INVALID_TRANSITION` otherwise | MKT-032 |
| MKS-047 | integration | **Given** a status change **when** `labelKitOrder.setStatus` runs with and without `platform.kitOrder.manage` **then** it succeeds with a fixed-template notice, or is refused; the dispatch notice carries a courier name and tracking number only. (amended 2026-12-01, integration) The notice has type `kit_order_status` with the new `status`, goes to the order's email only, and is stored outside every org's tables | MKT-032 |
| MKS-048 | integration | **Given** an order moved to `printing` **when** `labelKitOrder.allocate` runs **then** the ordered number of codes bind to the order batch, the print file has code, tag and business name and no serial, and another organisation presenting the claim key's batch is refused (*contract*) | MKT-033 |
| MKS-049 | integration | **Given** an order with an address **when** logs, events and exports are scanned **then** the address appears only in the order record and the vendor print file | MKT-033 |
| MKS-050 | e2e-web | **Given** each tool page **when** the result is shown **then** exactly one `HandoffCard` appears after it with counts only; before the result it does not render | MKT-034 |
| MKS-051 | unit | **Given** payloads with an unknown version, an unknown kind, or a wrong shape **when** validated **then** they are refused; valid `assets_csv`, `quote` and `fleet_profile` payloads pass | MKT-034 |
| MKS-052 | integration | **Given** a staged CSV with oversize rows, a formula cell (`=SUM(A1)`) and bad encoding **when** it is imported **then** ONB rules apply, nothing is committed until the `plan_hash` is confirmed (*contract*) | MKT-035 |
| MKS-053 | e2e-web | **Given** same-origin hosting **when** a visitor stages data, signs up and returns **then** the data is still there; **given** the cross-origin fallback **then** the token is made only on Continue, expires in 24 hours and works once | MKT-036 |
| MKS-054 | e2e-web | **Given** each tool **when** the visitor continues **then** the data lands where §4.12 says; choosing sample data keeps the staged data and offers "Start with my real data"; the signup source holds the tool id and no personal data | MKT-037 |
| MKS-055 | unit | **Given** published locales `en-IN` and `hi-IN` **when** pages build **then** each lists both and itself plus `x-default` as full URLs with return links; the sitemap per locale matches; `/te/` returns 404 and appears nowhere | MKT-038, MKT-039 |
| MKS-056 | e2e-web | **Given** a browser with Hindi preferred **when** `/` loads **then** no redirect happens; the switcher lists only published locales, each in its own script with `lang` | MKT-039 |
| MKS-057 | visual | **Given** `hi-IN` and the +40% pseudo-locale **when** pages render **then** nothing clips, Devanagari font loads only on `/hi/`, line height and no letter-spacing follow the tokens, legal text and PDFs stay English | MKT-040 |
| MKS-058 | integration | **Given** a production build **when** budgets run **then** landing JS ≤ 90 KB gzipped, each tool ≤ 150 KB at first load, the hero ≤ 120 KB with width and height, fonts self-hosted, and the PDF, XLSX and QR libraries are not in the first load | MKT-041 |
| MKS-059 | integration | **Given** Lighthouse CI on a mobile 4G low-end profile **when** it runs on landing, pricing and each tool **then** LCP ≤ 2.0 s, INP ≤ 200 ms and CLS ≤ 0.05, or the build fails | MKT-042 |
| MKS-060 | integration | **Given** the field beacon **when** sample page loads report **then** it is first-party, carries no identifier, and aggregates p75 for the three metrics | MKT-042, MKT-046 |
| MKS-061 | unit | **Given** built pages **when** inspected **then** each has a self canonical in its language, `/tools/qr-labels?x=1` points to the clean URL, `SoftwareApplication` carries an INR `Offer` equal to the visible price, `BreadcrumbList` is present, and `/start`, `/q/*`, `/l/*` are excluded and `noindex` | MKT-043 |
| MKS-062 | e2e-web | **Given** every page **when** loaded **then** the CSP has no inline script allowance, HTTPS is forced, and no request goes to a third-party origin | MKT-044 |
| MKS-063 | e2e-web | **Given** a stub marked non-essential **when** it is added **then** it does not load until "Accept" is chosen on a banner whose "Accept" and "Reject" are equal in size and rank; "Reject" keeps it off | MKT-044 |
| MKS-064 | a11y | **Given** each screen at 320 and 1280 px **when** axe and keyboard walkthroughs run **then** there are no serious violations, captions exist, results are announced once, and mixed-script items carry `lang` | MKT-045 |
| MKS-065 | integration | **Given** events from each page and tool **when** validated against the TEL schema **then** only the allowed properties pass; a payload with a name, email, serial, file content or identifier is rejected | MKT-046 |
| MKS-066 | e2e-web | **Given** `/?ref=ABC123` **when** the visitor proceeds to `/start` **then** the code reaches signup, no cookie is set, the page looks identical, an invalid code is ignored, no organisation is named, and events omit the code | MKT-047 |
| MKS-067 | e2e-web | **Given** pillar pages enabled (v1.x) **when** "Learn more" is followed **then** the page renders from the same template, claims and locale rules | MKT-048 |
| MKS-068 | e2e-web | **Given** the waitlist **when** submitted **then** one contact is required, answers are fixed options, consent is unticked, `lead.submit` stores purpose `waitlist` with the notice version, and the confirmation links to the survey | MKT-049 |
| MKS-069 | e2e-web | **Given** each screen S01 to S13 **when** loading, empty, error and offline states are forced **then** each shows the copy or behaviour in §6.4 | MKT-014, MKT-045 |
| MKS-070 | integration | (amended 2026-12-01, integration) **Given** visits with `src=community`, `src=tool:t4_sheet`, `src=campaign:<registered slug>` and `src=a@b.in` **when** each visitor signs up **then** the org's `signup_source` and the `workspace_created` event's `src` are `community`, `tool:t4_sheet`, the slug, and `unknown` for the last, with no cookie set and no email stored; **given** the lead form and waitlist **then** the stored purposes are only `send_requested_file`, `product_updates` or `waitlist`, and the fleet-size answer is one of the WSP-057 bands | MKT-050, MKT-028, MKT-049 |

Tests also cover: the happy path and every failure path of each tool; offline behaviour after load (MKS-069); tenant isolation (no organisation data is reachable from any public command: MKS-017, MKS-018, MKS-049); a revoked permission (MKS-047); the UI states of §6.4 (MKS-069).

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| MKT-OQ-01 | T1 labels: claimable pool or plain unlinked labels (D-11, design Q2)? | Claimable pool, count-only request, up to 500 per batch, rate-limited. Plain labels only if the CTO rejects the pool | |
| MKT-OQ-02 | Lead purposes: designer proposed "Send me this file once". That means storing visitor files on our servers | Replace it with "Email me a link to this tool once" (no user data); keep `updates` and `waitlist` | |
| MKT-OQ-03 | Hosting and origin: same origin with the app (path routing, one VPS, H-27) or a separate site origin? Needs an ADR ([ADR-0021](../../architecture/adr/0021-marketing-site-hosting.md), Accepted 2026-12-01) (amended 2026-12-01, integration) | Same origin, static site served ahead of the app bundle on the one VPS at launch ([ADR-0021](../../architecture/adr/0021-marketing-site-hosting.md), Accepted 2026-12-01); move to an edge host later on its triggers (a VPS outage during a public campaign, or the ADR-0011 split). Token fallback only if forced apart | Decided (founder, 2026-12-01) |
| MKT-OQ-04 | Trial length (D-2) and the days shown | 30 days, no card; the site reads it from the catalogue | |
| MKT-OQ-05 | Starter asset cap (D-9) | Test 250 against 150; the site reads the catalogue | |
| MKT-OQ-06 | Is the founder GST-registered at launch, and what is the GST position on label kits (goods, possibly inter-state) and on quote deposits? | Show "+ 18% GST" with the inclusive amount; "No GST charged" and hidden GSTIN only if not registered; no kit orders until a CA decides | |
| MKT-OQ-07 | Launch languages (D-4): who reviews the Hindi site and tools, and may the app ship English-only at launch? | en-IN and hi-IN site; the languages claim stays hidden until two product locales ship | Decided (D-4, H-31): English app, English and Hindi site at launch. Open only: who reviews the Hindi (amended 2026-12-01, integration) |
| MKT-OQ-08 | "Powered by" badge policy (D-6) | Always on vendor links; removable on customer links only with L2 (secure-links owns the rule) | |
| MKT-OQ-21 | MKT-025 (the T3 "Continue" handoff, `quote` payload) is retagged v1.x because launch-scope §7.1 lists BIZ-05 as deferred (v1.1), while launch-scope §3 and this spec keep the T3 tool itself in v1 (MKT-OQ-09). Does the founder confirm: tool in v1, handoff in v1.x? (amended 2026-12-01, integration) | Yes: tool v1 (a PDF the visitor keeps), handoff v1.x. If the founder moves the whole tool to v1.1, MKT-023, MKT-024 and MKS-036 follow | Decided (founder, 2026-12-01): proposed default |
| MKT-OQ-09 | The 8-week cut may move BIZ-05 (T3) to v1.1 ([prd-addendum-proposal](../../strategy/prd-addendum-proposal.md)). Keep T3 in v1? | Keep T3 in v1 as asked for Wave 7; cut order is T3 first if time runs short, then Hindi | |
| MKT-OQ-10 | PDF text rendering that shapes Indic scripts in the browser (ux-review §7) | Draw label and quote text to canvas (browser shaping) at 600 dpi and place it in the PDF, QR as vector; test every published script | |
| MKT-OQ-11 | Batch key printed on the PDF cover so a visitor who loses browser storage can still claim the labels | Yes, 128-bit, shown in groups of four | |
| MKT-OQ-12 | Bot protection without a third-party captcha | Rate limit per IP, honeypot, and a small proof-of-work on `qrPool.reserve`; no captcha | |
| MKT-OQ-13 | Kit orders: maximum quantity per order, lead time, monthly cap, print vendor (business-model Q5) | 3 kits per order; cap by founder hours; dispatch time stays a config slot until two quotes are in | |
| MKT-OQ-14 | May the site say data stays in India? H-27 puts the VPS in Mumbai, but backups go to R2 | Do not claim until the CTO confirms the R2 location (claims register gate) | |
| MKT-OQ-15 | Interactive walkthrough technology: static snapshot or a sandbox | Static snapshot generated from the demo seed at build time | |
| MKT-OQ-16 | Add `FAQPage` data given Google limits the rich result to government and health sites? | Add it (cheap), promise no search benefit | |
| MKT-OQ-17 | Retention of waitlist and lead data | Set by `privacy-terms-and-data-lifecycle`; suggested 12 months from the last interaction | |
| MKT-OQ-18 | Daily cap on pool codes per IP and handling of abandoned unclaimed codes | 2,000 per IP per day; unclaimed codes are never reused (labels may exist on paper) | |
| MKT-OQ-19 | Who owns the workspace terms template that a T5 handoff would create? | Name an owner in `policies-templates-and-custom-roles`; T5 stays "later" until then | |
| MKT-OQ-20 | Staged data expiry in the browser | 7 days with a visible "Clear my data" | |

## 9. Traceability

Every requirement has a test (§7). Every test proves at least one requirement. MKT-050 is proven by MKS-070 (amended 2026-12-01, integration). Every screen ID appears in §6.1, §6.3, §6.4, §6.6, §6.7 and §6.8.

### Appendix A: Default asset template columns (proposal for the ONB manifest)

The site sheet (MKT-020) and the T1 and T4 handoff files use exactly the manifest published by onboarding-and-import. Until that spec publishes it, this is the default, built from CAT-007, ONB-026, ONB-034 and ONB-S04.

| Column | Required | Notes |
|---|---|---|
| Serial number | yes | Normalised as in CAT-009 |
| Model | yes | Must exist, or the file's model policy applies (ONB-026) |
| Category | no | Used when models are created |
| Condition grade | yes | `A`, `B`, `C`, `D` (drop-down) |
| Status | no | Mapped to `available`, `inspection`, `repair`, or *with customer* (drop-down) |
| Stock location | no | Default "Main store" |
| Asset tag | no | Needs the `asset_tag` field (§5.z); also used by T1 |
| Label code | no | Filled only by the T1 handoff; needs a valid batch key |
| Purchase date | no | `DD/MM/YYYY` |
| Purchase cost | no | Indian or Western grouping |
| Warranty end | no | `DD/MM/YYYY` |
| Customer | opening handover | Must exist |
| Recipient | opening handover | Must belong to the customer |
| Start date | opening handover | Not in the future |
| Due date | opening handover | Not before the start date |
