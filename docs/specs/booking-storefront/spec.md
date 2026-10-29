# Booking storefront — outline spec

- **Kind:** Outline
- **Status:** Outline
- **Date:** 2026-10-29
- **Research:** [notes](../../research/booking-storefront.md)
- **PRD IDs owned:** RNT-12 (P2)
- **Reserved prefix:** `BKS-` (requirements, when promoted) · key rules `BKS-K01…BKS-K09`
- **Non-overlap verdict:** CLEAR

An outline records intent, rules and risks so nothing is forgotten. It is **not** buildable: promote it to a full spec ([_template.md](../_template.md)) first.

## 1. Job to be done

- **Rental business owner:** "Let companies see what I can rent, pick dates, and request or pay for a booking without calling me."
- **Corporate buyer:** "See availability and price for 25 laptops next month and book."
- **Evidence that would show the need:**
  - A sizeable share of enquiries arrive as repeated phone or WhatsApp availability checks.
  - Orgs asking for a public page or embedded form; competitors offering storefronts.
  - Landing-page experiments (PRD §7.2) showing booking intent.
- Prototype screen `storefront` shows the public page.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Public catalog page per org: categories, models, indicative price, availability for chosen dates (RNT-12) | Internal catalog and availability rules → [asset-catalog](../asset-catalog/spec.md), [rental-golden-path](../rental-golden-path/spec.md) |
| Booking request or instant booking by org setting; creates a `draft` or `reserved` rental via the same reserve command | Marketplace across multiple rental businesses → parked (PRD §8.2 P2 marketplace-style, needs retention evidence) |
| Online checkout of the deposit or first dues through a payment link | Gateway, callbacks, tax invoices → [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) |
| New-customer verification (OTP) and customer record creation | Corporate access to existing rentals → [corporate-client-access](../corporate-client-access/spec.md) |
| Terms acceptance with versioned contract text | Contract generation → rental-golden-path (RNT-09) |

## 3. Key rules and invariants

| ID | Rule |
|---|---|
| BKS-K01 | The storefront uses the same availability and reserve command as staff. There is no separate stock pool or channel allocation, so capacity and price are consistent across channels (RNT-12 acceptance). The reservation exclusion constraint is the only arbiter ([ADR-0001](../../architecture/adr/0001-reservation-concurrency.md)). |
| BKS-K02 | A public booking never changes custody. It creates a rental in `draft` or `reserved` only; dispatch and handover remain staff operations. |
| BKS-K03 | Price shown is a `pricing.preview` snapshot (estimated). The final price is locked from the price policy at reservation time, and any difference is shown before payment. Amounts are integer paise. |
| BKS-K04 | Checkout is idempotent: a double click, refresh or retried payment callback creates one booking and one payment entry. The booking carries a client-generated key. |
| BKS-K05 | Inventory exposure is controlled by the org: only models and quantity caps the org publishes are visible; individual serials, customers and other rentals are never exposed. Hold-back quantity is configurable. |
| BKS-K06 | A temporary hold during checkout expires after a short period and releases cleanly; an expired hold cannot be paid for. |
| BKS-K07 | Public endpoints are tenant-scoped by the storefront slug, rate-limited, bot-protected, and read only the published catalog view. Row-level security applies as for all tenants (PRD §5.1). |
| BKS-K08 | New customers from the storefront are marked unverified until OTP; high-value or first-time bookings can require staff approval (human approval for money and inventory commitment). A notice is shown before the OTP step, and the booking stores the notice version and the consent record. An unverified draft expires and its personal data is erased. |
| BKS-K09 | Cancellation, refund and deposit handling follow the same approved commands as staff flows; refund needs human approval. |

## 4. Dependencies

- **Specs (P0 prerequisites):** [asset-catalog](../asset-catalog/spec.md) (models, categories, photos), [rental-golden-path](../rental-golden-path/spec.md) (reserve, terms, contract), [rental-finance](../rental-finance/spec.md) (price policy, preview, deposit), [customers](../customers/spec.md), [secure-links](../secure-links/spec.md) (OTP patterns), [notifications](../notifications/spec.md) (booking confirmation), [app-shell](../app-shell/spec.md) (external link shell patterns).
- **Related outlines:** [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) (checkout), [corporate-client-access](../corporate-client-access/spec.md), [branches-and-stock-locations](../branches-and-stock-locations/spec.md) for per-branch availability.
- **ADRs:** [ADR-0001](../../architecture/adr/0001-reservation-concurrency.md), [ADR-0008](../../architecture/adr/0008-realtime-and-valkey.md) (availability freshness), [ADR-0016](../../architecture/adr/0016-i18n-and-content.md). A new ADR is likely for public site hosting, caching and bot protection.
- **External:** payment gateway (see PTI), SEO and domain handling per org, privacy policy and terms for public users, consent wording.

## 5. Non-overlap

| Drift risk | Reshape, or why it's parked |
|---|---|
| Becomes a marketplace of many rental businesses | One storefront per org; cross-org marketplace parked until P2 retention evidence |
| Becomes a general website or CMS builder | One fixed storefront template with limited branding fields; no page builder |
| Booking enquiries become a lead inbox with replies | A request becomes a `draft` rental for staff review, with typed accept/decline. No reply thread; confirmation uses transactional notices |
| Separate channel inventory ("storefront stock") | Not allowed: single availability source (BKS-K01) |

## 6. UI sketch

- **Public (external, not the staff app):** `BKS-S01` Storefront home and catalog (categories, `AssetCard` variant for models), `BKS-S02` Model detail with date picker (`DateRangeField`, `ConflictAlternatives` when unavailable), `BKS-S03` Booking cart and details form, `BKS-S04` OTP and terms acceptance (`OtpStep`), `BKS-S05` Checkout (pay link reuse) and confirmation. Built on `LinkPageShell`-style external shell with a mobile-first layout.
- **Staff side (web):** `BKS-S06` Storefront settings (Settings > Storefront: publish models, caps, instant vs request, branding fields, slug) and `BKS-S07` Booking requests list in Rentals filtered by origin `storefront`, with accept/decline. Lives in the [app shell](../app-shell/spec.md) Settings and Rentals items.
- Composites: `DataTable`, `PriceBreakdown`, `MoneyAmount`, `StatusChip`, `EmptyState`, `ErrorState`, `LoadingSkeleton`.

## 7. Languages (H-24)

- The storefront renders in all 7 locales, defaulting from the browser and the org default, with an on-page switcher. Prices in `en-IN` grouping with Latin digits.
- Catalog descriptions are org-authored; the org may supply a translation per locale, otherwise English shows with the original preserved. No silent machine translation of terms.
- Contract terms and consent text are human-translated per locale and versioned; the accepted locale and version are recorded with the booking.
- Customer-entered text (name, company, address) is stored as typed, in any script, and critical facts (dates, quantities, addresses) are confirmed by the user and, for AI-assisted entry, by staff.
- Fonts cover all scripts; layouts tolerate about 40% text expansion.

## 8. Open questions

| ID | Question | Proposed default |
|---|---|---|
| BKS-OQ-01 | Instant booking or request-to-book? | Request-to-book by default; instant booking per org setting for known customers |
| BKS-OQ-02 | Custom domain per org? | Subdomain slug first; custom domain later |
| BKS-OQ-03 | Is payment mandatory at booking? | No; deposit payment optional per org once PTI exists |
| BKS-OQ-04 | Can unknown companies book at all? | Yes with OTP and manual approval for first booking. The storefront is for businesses only: the form asks for a company name and states that bookings are for businesses |
| BKS-OQ-05 | Where are public pages hosted and cached? | Separate public bundle, cached catalog view, availability read live |
| BKS-OQ-06 | Do we show exact stock counts? | No: show "available" or a capped number set by the org |
| BKS-OQ-07 | How long is an unverified draft kept before erasure, and what notice and consent wording does the DPDP Rules text require? | Verify with legal review before promotion (the Rules text was not opened). Until then the period is a short org-level setting |

## 9. Promotion criteria

- At least 10 paying orgs, and at least 3 ask for a public booking page, or landing-page data shows booking intent from strangers.
- P0 golden path and rental-finance stable; payment links (PTI FIN-07) live.
- Retention and expansion justify P2 scope (PRD §8.2).
