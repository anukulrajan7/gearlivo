# Plans & subscription — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18)
- **Date:** 2026-10-29
- **Amended (design):** 2026-10-30, from [spec-change-list](../../design/spec-change-list.md) row SC-SUB-01 (and SC-ONB-05): `PlanBanner` placement on Home and the soft upgrade card after the first handover (H-31, DS-052). Changed requirements are marked "(amended 2026-10-30, design)"; the new requirement SUB-056 carries the tag **[v1]**; new tests are SBT-061 and SBT-062. No new command, error code or permission key. Status stays Draft.
- **Amended (integration):** 2026-12-01, ADR-0020 cited at SUB-OQ-06; queue #84, #86, #88, #91, #110: one blocked-code precedence and the lifecycle gate beside the plan gate (SUB-011, §5.2); SUB owns the operator plan, trial and complimentary commands, hosted in the ADM console, with an optional note and actor kind `operator` (SUB-008, SUB-047, SUB-050, §4.3.1); `signup_source` uses MKT's one source list (SUB-005); the takeout export is the one workspace export bundle (SUB-037); billing notices are platform notices (SUB-043); PRD IDs adopted. Changed text is marked "(amended 2026-12-01, integration)"; new tests SBT-063, SBT-064; new open questions SUB-OQ-23, SUB-OQ-24. Status stays Draft.
- **Amended after 2026-12-03 (founder, launch re-plan):** SUB-OQ-09 refund date now follows the mid-January 2027 launch target instead of 2026-12-29 (was 2027-03-15, to re-date). No requirement changes. Status stays Draft.
- **PRD IDs owned:** BIZ-09, BIZ-10, BIZ-11, BIZ-12, BIZ-13, BIZ-14, BIZ-15, BIZ-23, BIZ-24, BIZ-25, BIZ-26, BIZ-34, BIZ-36, from [prd-addendum-proposal §1.2](../../strategy/prd-addendum-proposal.md) and [business-model §4.1](../../strategy/business-model.md), adopted 2026-10-30 (D-13, H-31) and listed in [COVERAGE.md](../COVERAGE.md) §3 (amended 2026-12-01, integration).
- **PRD IDs contributed:** BIZ-01 (pricing page reads this catalogue), BIZ-16 (terms version stored on an order), BIZ-17 and BIZ-18 (plan events and MRR read), BIZ-19 (founder console hosts the plan panel), BIZ-27 and BIZ-28 (one-off products), BIZ-31 and BIZ-35 (feature flags only), CMD-004 (plan-gate registry column)
- **§5.2 scenarios tested:** none owned. SBT-012 and SBT-010 show that billing state does not disturb scenarios #2 (offline handover submitted twice) and #10 (deposit refund repeated).
- **Research:** [`docs/research/plans-and-subscription.md`](../../research/plans-and-subscription.md), non-overlap verdict CLEAR
- **ADRs:** [0006 identity, authorization, tenancy](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0010 jobs, outbox, email](../../architecture/adr/0010-jobs-outbox-email.md). An ADR for the payment gateway is filed as [ADR-0020](../../architecture/adr/0020-payment-gateway.md) (Proposed; SUB-OQ-06, needed for v1.x checkout only). v1 needs no new ADR.
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md), [workspace-and-team](../workspace-and-team/spec.md), [notifications](../notifications/spec.md), [design-system](../design-system/spec.md), [app-shell](../app-shell/spec.md). Touches (cross-spec asks in §5.z): onboarding-and-import, evidence-video-ai, secure-links, home-and-reports, and the Wave 7 specs `platform-admin-and-support` (ADM), `privacy-terms-and-data-lifecycle` (LGL), `product-telemetry` (TEL), `marketing-site-and-free-tools` (MKT), which do not exist yet.
- **Platforms:** Web admin (full). Mobile (RN CLI): plan status, usage and the upgrade sheet, read-only; ordering and cancelling are web only. External link page: none.
- **Prefixes:** requirements `SUB-` · tests `SBT-` · screens `SUB-S` · open questions `SUB-OQ-` · copy namespace `sub.`
- **Design system version:** design-system Draft 2026-10-27, plus the sellability composites proposed in [ux-review §5](../../strategy/ux-review.md) (DS-051, WAVE-7 decisions row 8)

Vocabulary (states, roles, composites, command names): [_vocabulary.md](../_vocabulary.md). Do not invent new enum values; propose them in §5.z. Every price, limit, count and rate in this spec is a **hypothesis** shown **excluding 18% GST**, and lives in data, not code (SUB-001).

> **B1 gates every collection of money.** Nothing here is switched on for real customers until the employment/IP check clears in writing. Writing and testing the spec is fine.

## 1. Job to be done

**The owner** of a 300-laptop rental business signs up, tries Gearlivo for 30 days with no card, and wants to see three things without asking anyone: how many days are left, what it will cost, and what happens to laptops already out with customers if they do not pay. When they decide, they pick a plan, get a GST invoice, pay by UPI or bank transfer, and see "Active". Later they add a user, see how close they are to the asset limit, or cancel and take their data.

**The founder** is one person. In the first weeks they take money by UPI or NEFT, issue the GST invoice from an accounting tool, and set the plan, without ever editing the database. In v1.x the owner pays online and the plan updates itself.

**Done** means: the plan state, the limits and the money Gearlivo has received are always clear and correct, and **no billing state ever stops a laptop coming back, a payment being recorded, or the owner exporting their data.**

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Plan catalogue as data: Trial, Starter, Growth, hidden Advanced; prices, limits, feature flags (BIZ-11) | Marketing pricing page and free tools → `marketing-site-and-free-tools` (BIZ-01). It reads this catalogue |
| Signup source and trial start, trial end in custody-safe mode, trial extension (BIZ-09, BIZ-10) | Sign-in and workspace creation → [workspace-and-team](../workspace-and-team/spec.md) (this spec adds one hook to `org.create`) |
| Plan state, entitlements, limits, 80% warning, block at 100% with a reason, server-side checks (BIZ-11) | The AI quota screen and AI usage counter → evidence-video-ai (AIC-020). This spec gives the ceiling |
| Orders: plan, add-ons, one-off products, founding offer, annual prepay (BIZ-25, BIZ-26) | Doing the concierge import → `platform-admin-and-support` (BIZ-27). Printing and shipping label kits, the public order form, code batches → MKT (BIZ-28), asset-catalog (BIZ-29). This spec records the purchase and the fulfilment status |
| Manual collection in v1: founder records the invoice and the UPI/NEFT payment, plan applies (BIZ-12, BIZ-13) | Online checkout, webhook and gateway failure handling are **v1.x** (SUB-027, SUB-028) behind a gateway ADR (SUB-OQ-06). Auto-debit/e-mandate → later (SUB-OQ-07) |
| Gearlivo's own invoice, receipt and credit note to the operator, billing details and GSTIN (BIZ-13) | The operator's invoices to **their** customers → [rental-finance](../rental-finance/spec.md) and `payments-and-tax-invoices` (FIN-11). Different documents, different tables |
| Renewal, overdue with grace, upgrade, downgrade, cancel with a typed reason (BIZ-14) | Org closure, deletion, DPDP retention → `privacy-terms-and-data-lifecycle` (LGL). This spec guarantees takeout is always available (BIZ-15) |
| Owner notices (8 fixed types) and the usage view (BIZ-23, BIZ-24) | Delivery, retries and templates → [notifications](../notifications/spec.md) |
| Referral codes and partner commission ledger (BIZ-36, **v1.x**) | Partner portal, payout rails, TDS handling → later; manual payout in v1.x |
| Usage packs (BIZ-34, **v1.x**) | WhatsApp/SMS credits, AI voice minutes (IP-gated, H-23) → later |
| The plan panel and billing queue inside the founder console (SUB-S11, SUB-S12) | The console shell, platform operator role and access model → `platform-admin-and-support` (ADM) and its ADR |
| Coupons, promo engines, per-asset pricing, enterprise contracts, lifetime deals, reseller billing | **No** (business-model §1). Not built |
| Any customer-money collection for operators | **Never** (D-12). Operators' customers pay the operator. Gearlivo never receives, holds or routes it |

### 2.1 Non-overlap check

Answers the three questions from [scope-and-guardrails §2.3](../../product/scope-and-guardrails.md#23-how-to-check-a-new-idea).

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | Yes: plans, subscriptions, orders and invoices to operators. They are **account administration**, like orgs and members in workspace-and-team §2.1. None of them can be assigned to a person, discussed or tracked as a to-do. A plan order is a typed billing record with a fixed state machine. |
| Can people send free-form messages to each other here? | No. The eight notices have typed fields and fixed wording. The cancel reason is a fixed list plus one 140-character note that notifies nobody and gets no answer in the product (SUB-036). Support happens outside the product (BIZ-21). |
| Would this look at home in a generic project or helpdesk tool? | Billing and plan pages exist in every SaaS. The one risk is the founder's billing queue (SUB-S12) looking like a ticket list. It has fixed states, no assignee, no notes thread and no custom statuses. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| The billing queue grows assignees, labels, comments or custom statuses | Orders have the seven states in SUB-021 and nothing else. No assignee field, no free text other than the 140-character cancel note. |
| The cancel step becomes a conversation or a retention chat | A fixed reason list and one short note. No notice, no answer in the product, no "talk to us" form. |
| Referral becomes an email or message campaign tool | A code to copy. The product sends no invitation email or message for a referral (SUB-045). |
| Billing becomes an accounting product | It records Gearlivo's own invoices and receipts only. No chart of accounts, no tax filing, no operator ledger. The accounting tool stays outside in v1. |
| The plan screens become a wallet or payment gateway for operators' customers | Forbidden by D-12 and SUB-026. The data model has no link to rentals or customers. |
| Upgrade prompts become pushy marketing inside daily work | Entry points only, owner only, never in custody or money flows, always with "Not now" (SUB-052, SUB-053). Notices carry no promotion (SUB-043). |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) in this spec | Cannot |
|---|---|---|
| `owner` | `plan.read`, `plan.manage`, `billingProfile.manage`, `referral.read` (v1.x). Order, change, cancel, view usage and invoices, edit billing details | See another org. Mark an invoice paid. Set their own plan state or limits. Override a limit |
| `operations` | None of the billing keys. Receives the replicated `org_plan_status` row, so the UI can show one reason line when new work is blocked (SUB-020, SUB-053) | Open plan screens. See prices, invoices or usage. See any upgrade prompt |
| `warehouse` | None. Same `org_plan_status` row, used only to disable a button with the fixed line | Everything above. No banner, no usage, no plan screen |
| `technician` | None. Same as `warehouse` | Everything above |
| Platform operator (the founder; **not an org role**) | `platform.billing.read`, `platform.billing.manage`, `platform.referral.manage` (v1.x). Acts on a named org's billing tables only, with a reason code | Read rentals, assets, customers, evidence or any business table. Edit a payment, invoice or event. Act without a reason. Bypass tenant isolation for anything other than the billing tables |
| System (jobs) | Sweeps, renewal orders, notice scans, usage snapshots, as the `system` audit actor | Delete or hide data (SUB-010) |
| External `recipient` / `vendor` | None | Any plan or billing data |

Server-side checks are in §4 and §5. A hidden banner or button is not a permission check (CMD-008). The default owner-role rows to add to the workspace-and-team Appendix A are in §5.x.

## 4. Requirements (EARS)

Tags: **[v1]** is in the first sellable release, with manual collection. **[v1.x]** comes after, behind the gateway ADR or its own trigger. Notes: "platform operator" means the founder acting through the console.

### 4.1 Catalogue and prices (BIZ-11, BIZ-25)

| ID | Requirement | Type | PRD |
|---|---|---|---|
| SUB-001 | **[v1]** The system shall hold plans, add-ons, one-off products and offers as versioned catalogue data: code, name, price in paise excluding GST, billing intervals, limits, feature flags, visibility (`visible` or `hidden`) and `effective_from`. Publishing a change shall create a new version; no version is edited or deleted. A subscription shall keep the version it bought until its next renewal. No price, limit, GST rate or SAC code shall exist as a constant in code. If an order names a plan, add-on or product that is hidden, ended or unknown, then the system shall reject it with `422 PLAN_NOT_AVAILABLE`. | ubiquitous | BIZ-11, BIZ-25 |
| SUB-002 | **[v1]** Wherever the product shows a price (plan cards, order review, usage prompts, invoice preview), the system shall show the amount excluding GST together with the GST line computed from the catalogue rate (for example "₹1,499 a month + 18% GST"). It shall never show a GST-inclusive amount alone. | ubiquitous | BIZ-11, BIZ-13 |
| SUB-003 | **[v1]** The system shall treat the one-off products `setup_pack`, `concierge_import` and `label_kit` as orders that never change a limit, a feature or the plan state. A `setup_pack` order shall create two child lines, `concierge_import` and `label_kit`, each with a fulfilment status (`ordered` · `in_progress` · `fulfilled` · `cancelled`) that only the platform operator can set. | ubiquitous | BIZ-25 |

### 4.2 Signup and trial (BIZ-09, BIZ-10)

| ID | Requirement | Type | PRD |
|---|---|---|---|
| SUB-004 | **[v1]** When a real org is created, the system shall, in the same transaction, start one trial: `plan_state = trial` and `trial_ends_on` = start date + the trial length from the catalogue (default 30 days), with no card and no payment step. An org of kind `demo` shall get no subscription and no trial, and shall count against no limit. If an org has already had a trial, then the system shall not start another. | event | BIZ-09, BIZ-10 |
| SUB-005 | **[v1]** When an org is created, the system shall store a `signup_source` taken from the one registered source list owned by marketing-site-and-free-tools and shared with product-telemetry's `src` (`direct`, `search`, `community`, `outreach`, `referral`, `partner`, `tool:<tool.id>`, `campaign:<registered slug>`) (amended 2026-12-01, integration) and an optional referral code. A value not on the list shall be stored as `unknown` and shall never fail the signup. The source shall hold no name, email or free text. | event | BIZ-09 |
| SUB-006 | **[v1]** While `plan_state = trial`, the system shall apply the catalogue row `trial` (1,000 active assets, 10 staff users, 100 AI runs a month, 5 GB evidence storage, vendor links on). | state | BIZ-10, BIZ-11 |
| SUB-007 | **[v1]** When the first sweep after the end of `trial_ends_on` (in the org timezone) finds no paid plan started or scheduled, the system shall set `custody_safe` with reason `trial_ended`, append one `subscription_event` and queue the `trial_ended` notice. The sweep shall be idempotent and shall delete and hide nothing. A later timezone change shall not move `trial_ends_on` (WSP-021). | event | BIZ-10 |
| SUB-008 | **[v1]** When the platform operator extends a trial (`platformTrial.extend`, sent from the console's ADM-S04, which hosts SUB-S11) with a reason code (`setup_delay` · `team_evaluating` · `our_fault` · `other`) and an optional note of at most 140 characters (amended 2026-12-01, integration), the system shall move `trial_ends_on` by the given days, and if the org is in `custody_safe` with reason `trial_ended`, return it to `trial`. If the extension would pass the total cap (catalogue data, default 30 extra days), then the system shall reject it with `409 TRIAL_EXTENSION_LIMIT`. | event | BIZ-10 |

### 4.3 Plan state and the custody-safe rule (BIZ-10, BIZ-11, BIZ-14)

| ID | Requirement | Type | PRD |
|---|---|---|---|
| SUB-009 | **[v1]** The system shall keep each org's `plan_state` as one of `trial` · `active` · `past_due` · `custody_safe`, with `custody_safe_reason` (`trial_ended` · `payment_overdue` · `cancelled` · `complimentary_ended`), a `cancel_scheduled` flag and `billing_mode` (`manual_invoice` · `gateway` · `complimentary`). Only the transitions in §4.3.1 are allowed; any other shall be rejected with `409 INVALID_TRANSITION`. Every change shall append a `subscription_event` with before, after, actor kind and reason code. | ubiquitous | BIZ-10, BIZ-14 |
| SUB-010 | **[v1]** In every plan state the system shall never block, delay, hide or fail for a plan reason: returns, collections, inspections and marking ready; recording payments, deposits and charges on existing rentals; extending or cancelling an existing rental; evidence capture and upload; link pages for open rentals; search and history; and export. It shall also never delete, anonymise, hide or edit tenant business data because of a plan state. A plan gate shall exist only on the closed allow-list in §5.2, and every other command shall have none. | state | BIZ-10, BIZ-11, BIZ-15 |
| SUB-011 | **[v1]** While `plan_state` is `custody_safe`, the system shall reject `asset.create`, `import.commit`, `member.invite`, `rental.createDraft` and `rental.reserve` with `402 PLAN_RESTRICTED`, carrying the `custody_safe_reason`. While it is `trial`, `active` or `past_due`, no state gate shall apply. A reservation that already exists shall continue to handover (SUB-OQ-13). If the org's abuse state is `suspended`, then `ORG_SUSPENDED` shall be returned instead (ADM-044). Other growth-class commands that workspace-and-team blocks in `custody_safe` (WSP-040, for example `demo.create`, `member.acceptInvite`, new links) are a lifecycle gate, not a plan gate, and return `ORG_LIFECYCLE_BLOCKED`; a suspension is never a `custody_safe_reason` (amended 2026-12-01, integration). | state | BIZ-10, BIZ-11, BIZ-14 |
| SUB-012 | **[v1]** The system shall carry no plan check on any `offline-capable` command, and the build shall fail if a command with a plan gate is registered `offline-capable`. A command queued before a state change shall sync and be accepted as if the state had not changed. | ubiquitous | BIZ-11, CMD-004 |

#### 4.3.1 State transitions

Anything not listed is rejected with `INVALID_TRANSITION`. `custody_safe` is shown to users as **"Limited mode"** (§6.5). Actor `operator` is the platform operator, the audit actor type shared with ADM (was `platform`; amended 2026-12-01, integration).

| # | From | To | Trigger | Actor | Req |
|---|---|---|---|---|---|
| T1 | `trial` | `custody_safe` (`trial_ended`) | `trial_ends_on` has passed, no paid plan started or scheduled | system | SUB-007 |
| T2 | `trial` | `trial` | Trial extended | operator | SUB-008 |
| T3 | `custody_safe` (`trial_ended`) | `trial` | Trial extended | operator | SUB-008 |
| T4 | `trial` | `active` | A paid order scheduled during the trial reaches its start date | system | SUB-024 |
| T5 | `active` | `active` | Upgrade applied, add-on applied, renewal paid | system | SUB-024, SUB-035 |
| T6 | `custody_safe` (any reason) | `active` | Payment covering an order is applied | system | SUB-024 |
| T7 | `active` | `past_due` | `period_end_on` passed, renewal unpaid, no cancel scheduled | system | SUB-034 |
| T8 | `past_due` | `active` | Payment applied | system | SUB-024 |
| T9 | `past_due` | `custody_safe` (`payment_overdue`) | Grace period ended unpaid | system | SUB-034 |
| T10 | `active` | `custody_safe` (`cancelled`) | `period_end_on` reached with `cancel_scheduled` | system | SUB-036 |
| T11 | `active` | `past_due` | A payment reversal leaves the paid period uncovered | operator | SUB-025 |
| T12 | `trial`, `active`, `past_due`, `custody_safe` | `active` (`complimentary`) | Platform operator sets a complimentary plan with an end date | operator | SUB-050 |
| T13 | `active` (`complimentary`) | `custody_safe` (`complimentary_ended`) | End date reached, no paid plan started | system | SUB-050 |

### 4.4 Entitlements and limits (BIZ-11, BIZ-24)

| ID | Requirement | Type | PRD |
|---|---|---|---|
| SUB-013 | **[v1]** The system shall compute every limit with one function in `packages/domain`: the active override if there is one, otherwise the plan row plus add-on increments. Enforcement, the usage view, banners and notices shall all call it and no other code. | ubiquitous | BIZ-11, BIZ-24 |
| SUB-014 | **[v1]** When a gated command adds to a counted resource, the system shall run the limit check inside the command transaction, after `can()` and validation and before the writes, serialised per org with a row lock, so that two concurrent adds at limit minus one admit only one. A refusal shall be `402 PLAN_LIMIT_REACHED` with `limit_key`, `used` and `limit`. | event | BIZ-11 |
| SUB-015 | **[v1]** The system shall count active assets as units that are not `retired`, not `lost` and not `voided`; and staff users as active members plus pending invites. It shall exclude demo orgs from every count (ONB-012). Customers, recipients, vendors, link users, the demo workspace, exports and help shall be unlimited. | ubiquitous | BIZ-11 |
| SUB-016 | **[v1]** When usage reaches 80% of a limit, the system shall mark that key `near` and queue one `plan_limit_near` notice per crossing. At 100% it shall mark it `reached`, queue one `plan_limit_reached` notice, and reject only new adds of that resource. If a plan change leaves usage above a limit (a downgrade), then the system shall keep all data, mark the key `reached`, block only new adds of that resource, and never require removal. | state | BIZ-11, BIZ-14 |
| SUB-017 | **[v1]** When `import.validate` runs, the system shall return the projected total for each counted resource against its limit. When `import.commit` runs, it shall check the whole file in one transaction and, if the total would pass a limit, reject the whole commit with `PLAN_LIMIT_REACHED` and create no rows. `import.revert` shall never be gated. | event | BIZ-11 |
| SUB-018 | **[v1]** If `link.issue` is called for a vendor purpose and the plan lacks the `vendor_links` feature, then the system shall reject it with `402 PLAN_FEATURE_UNAVAILABLE` naming the feature. Links already issued and vendor assignments already open shall keep working until they end. | unwanted | BIZ-11 |
| SUB-019 | **[v1]** The system shall use the plan's AI run allowance as the ceiling for the org's AI quota (AIC-020), rejecting an `ai.settings.update` above it with `VALIDATION_FAILED`. At the ceiling, AI features shall stop through `AI_QUOTA_REACHED` and the manual path shall continue. The system shall meter evidence storage and warn at 80% and 100%, and shall never block evidence capture or upload (SUB-OQ-15). | ubiquitous | BIZ-11, BIZ-24 |
| SUB-020 | **[v1]** The system shall replicate to every member of an org one row, `org_plan_status`, holding the plan state, reason, `trial_ends_on`, `period_end_on`, `cancel_scheduled`, `new_work_blocked`, and a level (`ok` · `near` · `reached`) per limit key, and nothing financial. Clients shall use it to show a `DisabledReason` before a call; the server check stays the truth. Amounts, invoices and payments shall never be synced to a device. | ubiquitous | BIZ-11, BIZ-24 |

### 4.5 Orders and collection (BIZ-12, BIZ-25)

| ID | Requirement | Type | PRD |
|---|---|---|---|
| SUB-021 | **[v1]** When an owner places an order (`plan.order.request`), the system shall create a `plan_order` with lines (plan and interval, add-ons, one-offs), an optional offer code and the accepted terms version, and move it through `requested` → `invoiced` → `paid` → `applied`. A downgrade goes `requested` → `scheduled` → `applied`. An owner or the platform operator may cancel before `paid` (`cancelled`); an unpaid order expires after the catalogue's order-expiry days (`expired`). An org shall have at most one open order that changes the plan or add-ons (`409 ORDER_ALREADY_OPEN`). The platform operator may also create an order for an org (`platformOrder.create`) for pre-sales and sales made outside the product. | event | BIZ-12, BIZ-14, BIZ-25 |
| SUB-022 | **[v1]** When the platform operator records an invoice for an order (`platformOrder.recordInvoice`), the system shall store the document type, number, issue date, due date, period, taxable value, tax lines and total as given by the accounting tool; check that taxable value plus tax equals the total (`422 INVOICE_TOTALS_MISMATCH`); refuse a number already used for that type (`409 INVOICE_NUMBER_DUPLICATE`); snapshot the org's billing details; move the order to `invoiced`; and queue `plan_invoice_issued`. | event | BIZ-13 |
| SUB-023 | **[v1]** When the platform operator records a payment (`platformOrder.recordPayment`) with method (`upi` or `neft`), bank reference, amount and received date, the system shall store one `plan_payment` keyed on (org, method, reference). A second command with the same key and a new `command_id` shall be rejected with `409 PAYMENT_REFERENCE_DUPLICATE` and add nothing. A payment below the amount due shall leave the order `invoiced`; one above it shall be rejected with `VALIDATION_FAILED`. | event | BIZ-12 |
| SUB-024 | **[v1]** When payments cover an order's total, the system shall, in one transaction: mark the order `paid` then `applied`; write the `subscription_event`; set `plan_state = active` at once if the org was `custody_safe` or `past_due`; start the paid period on the payment date, or at the trial end if the order was placed during a trial (SUB-OQ-05); continue a renewal from the old period end; and queue `payment_received`. | event | BIZ-12, BIZ-14 |
| SUB-025 | **[v1]** When the platform operator reverses a payment (`platformPayment.reverse`, reason `refund` · `bounced` · `duplicate` · `wrong_org`), the system shall append a reversal entry and leave the original untouched. If the paid period is then no longer covered, it shall set `past_due` and start the grace period on the reversal date. A payment can be reversed only once (`409 PAYMENT_ALREADY_REVERSED`). | event | BIZ-12, BIZ-14 |
| SUB-026 | **[v1]** The system shall hold only Gearlivo's own receipts for Gearlivo's own invoices. No `plan_payment`, order or invoice shall reference a rental, customer, recipient or any money owed to an operator, and no feature shall collect, hold, pool or route an operator's customer money (decision D-12). | ubiquitous | BIZ-12 |
| SUB-027 | **[v1.x]** Where online checkout is enabled, `checkout.start` shall create a `checkout_session` for one unpaid invoice and return a gateway-hosted payment URL. Card, UPI and bank details shall be entered only on the gateway's page and never reach or be stored by Gearlivo. | optional | BIZ-12 |
| SUB-028 | **[v1.x]** Where online checkout is enabled, the gateway callback shall be an `inbound-webhook` that verifies the provider signature, is idempotent on the provider event id, and checks the amount against the invoice. A bad signature shall create nothing. An amount mismatch shall hold the payment as `needs_review` and apply nothing. A browser return to the app shall grant nothing; only a verified webhook applies a payment (SUB-024). A declined payment shall queue `payment_failed` (reason `declined`) and leave the invoice payable. | optional | BIZ-12, BIZ-14 |

### 4.6 Gearlivo's invoice to the operator (BIZ-13)

| ID | Requirement | Type | PRD |
|---|---|---|---|
| SUB-029 | **[v1]** When an owner saves billing details (`billingProfile.update`), the system shall store legal name, GSTIN (optional), state, address and billing email as a new version, and check a GSTIN for format (15 characters) and a known state code (`422 GSTIN_INVALID`). An empty GSTIN shall be stored as "not provided". An issued invoice keeps the snapshot it was issued with. | event | BIZ-13 |
| SUB-030 | **[v1]** The system shall store invoice documents (`tax_invoice` · `receipt` · `credit_note`) append-only: never updated or deleted once recorded. A mistake shall be corrected by a `credit_note` that references the original and, if needed, a new invoice. A (type, number) pair shall be unique. | ubiquitous | BIZ-13 |
| SUB-031 | **[v1.x]** Where the system issues invoices itself, it shall number each document type in a gapless series per Indian financial year (1 April to 31 March), split tax into CGST and SGST or into IGST from the supplier and recipient state codes using the rate in the catalogue, and render a PDF. It shall not be released before a CA has reviewed the format. | optional | BIZ-13 |
| SUB-032 | **[v1]** The system shall let the owner list and download only their own org's invoices, receipts and credit notes (`plan.read`). | ubiquitous | BIZ-13 |

### 4.7 Renewal, failed payment, change and cancel (BIZ-14, BIZ-15)

| ID | Requirement | Type | PRD |
|---|---|---|---|
| SUB-033 | **[v1]** When the date is `renewal_notice_days` (catalogue data, default 10) before `period_end_on` and no renewal order is open, the system shall create a renewal order in state `requested`, once. If `cancel_scheduled` is set, then it shall create none. | event | BIZ-14 |
| SUB-034 | **[v1]** When `period_end_on` passes with the renewal unpaid and no cancel scheduled, the system shall set `past_due` and start the grace period (catalogue data, default 7 days), with full function. It shall queue `payment_failed` (reason `overdue`) at that moment, on grace day 3 and one day before grace ends. When grace ends unpaid, it shall set `custody_safe` with reason `payment_overdue`. | state | BIZ-14 |
| SUB-035 | **[v1]** When an owner orders a higher plan, the system shall apply it when paid and show the platform operator a suggested credit for the old plan of floor(paid net amount × unused whole days ÷ days in the period). When an owner orders a lower plan, the system shall schedule it for `period_end_on`, show before confirming which limits it would put over (`ConfirmDangerous`), allow withdrawal until then, and give no refund. | event | BIZ-14 |
| SUB-036 | **[v1]** When an owner cancels (`plan.cancel.schedule`) with a reason from the fixed list (`too_expensive` · `not_using` · `missing_feature` · `switching_tool` · `closing_business` · `other`) and an optional note of at most 140 characters, the system shall set `cancel_scheduled` and keep the plan until `period_end_on`, when it shall set `custody_safe` with reason `cancelled`. The note shall notify nobody and have no answer in the product. `plan.cancel.withdraw` shall clear the flag before the period ends. Cancel shall not be offered during a trial (`INVALID_TRANSITION`). | event | BIZ-14 |
| SUB-037 | **[v1]** In every plan state the system shall let the owner request exports of their core records (assets, customers, rentals, ledger entries, payments) and the one workspace export bundle defined by privacy-terms-and-data-lifecycle and data-export-and-integrations (DXI-K01..K04; dataset name owned by home-and-reports; there is no separate `owner_bundle`) (amended 2026-12-01, integration) through `export.request`, and shall show "Download your data" on the plan screens and in the cancel flow. Closure and deletion shall start only through the privacy flow, never from a plan state. | ubiquitous | BIZ-15 |

### 4.8 Founding offer and prepay (BIZ-26)

| ID | Requirement | Type | PRD |
|---|---|---|---|
| SUB-038 | **[v1]** Where a founding offer is open, the system shall reserve one seat when the order is placed (atomic, never above the cap, otherwise `409 FOUNDING_SEATS_FULL`) and release it when the order is cancelled or expires. The order shall carry the accepted terms version (the refund rule text) and be refused without it (`422 OFFER_TERMS_NOT_ACCEPTED`). The discount (default 25% for 12 months) shall apply to subscription lines only, never to one-offs or a Setup Pack. The list price at purchase shall stay locked for the price-lock term (default 24 months) even if the catalogue changes. | optional | BIZ-26 |
| SUB-039 | **[v1]** When an annual prepay is applied, the system shall hold it as unearned and recognise one twelfth a month, spreading any remainder one paise at a time from the first month so the twelve parts sum to the payment. MRR for an org and month shall be the monthly lines plus annual lines divided by twelve, after discount, excluding GST, one-offs, trial and complimentary plans. | event | BIZ-26 |
| SUB-040 | **[v1]** Where the founding terms promise a refund, the system shall, once the offer's `launch_guarantee_date` has passed with no launch recorded, suggest a pro-rata refund of the unearned months to the platform operator, who confirms it as a `refund` reversal (SUB-025). Before that date no refund shall be suggested. | optional | BIZ-26 |

### 4.9 Add-ons and usage packs (BIZ-25, BIZ-34)

| ID | Requirement | Type | PRD |
|---|---|---|---|
| SUB-041 | **[v1]** When an extra-user add-on with quantity n is applied, the system shall raise the staff-user limit by n for the paid period and bill it with the plan. Removal shall take effect at the next renewal. | event | BIZ-25 |
| SUB-042 | **[v1.x]** Where usage packs are enabled, the system shall let a Starter or Growth org add an AI-run pack or a storage pack, and a Growth org an assets pack, each raising its limit by the pack size and sharing the quota of SUB-019. A pack not offered for the org's plan shall be rejected with `PLAN_NOT_AVAILABLE`. | optional | BIZ-34 |

### 4.10 Owner notices and usage view (BIZ-23, BIZ-24)

| ID | Requirement | Type | PRD |
|---|---|---|---|
| SUB-043 | **[v1]** The system shall send only these notices, to the org's owners, by email, from Gearlivo's own sender: `trial_ending` (7 and 2 days before the end), `trial_ended`, `plan_invoice_issued`, `payment_received`, `payment_failed`, `plan_limit_near`, `plan_limit_reached`, `plan_changed`. Each shall carry typed fields only, be sent once per event, re-check its fact before sending (`fact_changed`), and contain no promotional content. They are platform notices (notifications Appendix A.2): sent from "Gearlivo", no opt-out, no quiet hours, outbound only (amended 2026-12-01, integration). | ubiquitous | BIZ-23 |
| SUB-044 | **[v1]** The system shall give the owner a usage view of active assets, staff users, AI runs this month and evidence storage against the limits from SUB-013, with an "as of" time. The numbers shall equal what enforcement uses. | ubiquitous | BIZ-24 |

### 4.11 Referral and partners (BIZ-36)

| ID | Requirement | Type | PRD |
|---|---|---|---|
| SUB-045 | **[v1.x]** Where referral is enabled, the system shall give each org a referral code; record the code used at signup once (first use, never changed); refuse a code that belongs to the same org, owner user or GSTIN; and credit one free month to each side when the referred org's first paid invoice is paid. Sharing shall be copy-only: the product sends no email or message for a referral. | optional | BIZ-36 |
| SUB-046 | **[v1.x]** Where a partner programme is enabled, the system shall accrue commission as append-only ledger entries (`accrual` · `reversal` · `payout`) on each paid Gearlivo invoice, from the taxable value after discounts and credits, for the first 12 months only, at the partner's rate. It shall reverse the accrual on a refund and record a manual payout. A partner shall have no access to any tenant data. | optional | BIZ-36 |

### 4.12 Audit, isolation and platform actions

| ID | Requirement | Type | PRD |
|---|---|---|---|
| SUB-047 | **[v1]** The system shall write an append-only audit event, with actor, time and before/after, for every command in this spec, including denied attempts. Platform operator commands shall need `platform.billing.manage` and a reason code, shall record actor kind `operator` (the audit actor type shared with ADM; there is no `platform` actor kind), and shall also appear in the org owner's plan history as "Changed by Gearlivo" with the reason (amended 2026-12-01, integration). | ubiquitous | BIZ-19, BIZ-14 |
| SUB-048 | **[v1]** The system shall never update or delete a payment, reversal, invoice document, credit entry, subscription event or commission entry. A correction is a new entry, and the database shall refuse the write. | ubiquitous | BIZ-12, BIZ-13 |
| SUB-049 | **[v1]** If a request names an order, invoice, payment or plan of another org, then the system shall respond `404 NOT_FOUND`. Platform operator commands shall name the target org, touch billing tables only, and give no access to rentals, assets, customers or evidence. | unwanted | BIZ-11 |
| SUB-050 | **[v1]** When the platform operator sets a plan (`platformSubscription.setPlan`) or overrides a limit (`platformEntitlement.override`), the system shall require a reason code (`admin.reason`) and an end date, allow an optional note of at most 140 characters, apply `billing_mode = complimentary` for a free plan, count it as zero MRR, and at the end date return the org to `custody_safe` with reason `complimentary_ended` unless a paid plan has started. Ending a complimentary plan early shall be `setPlan` with today's date as the end date, so T13 applies at once; there is no separate clear command (amended 2026-12-01, integration). | event | BIZ-19, BIZ-11 |

### 4.13 UI behaviour

| ID | Requirement | Type | PRD |
|---|---|---|---|
| SUB-051 | **[v1]** The UI shall show `PlanBanner` to users with `plan.manage` only, on Home directly below the greeting line as one line with a `secondary` action (so Home keeps its own single primary), and in the shell elsewhere, in the variants `trial`, `ending` (7 days or fewer), `custody_safe`, `past_due` and `cancel_scheduled`. It shall use an icon with text. It shall never be rendered on custody, money, evidence or link screens; a lint shall fail the build if it is imported there.  (amended 2026-10-30, design) | ubiquitous | BIZ-10, BIZ-14 |
| SUB-052 | **[v1]** The UI shall show `UpgradeSheet` only to users with `plan.manage`, only at entry points (new rental, invite dialog, import review, add asset, the plan screens, and the Home soft card of SUB-056), always with a "Not now" action. It shall never appear inside a handover, return, inspection, deposit, evidence or link screen, a `ConfirmDangerous`, or the outbox; a lint shall fail the build if it is imported there.  (amended 2026-10-30, design) | ubiquitous | BIZ-11 |
| SUB-053 | **[v1]** The UI shall show a user without `plan.manage` at most one fixed line when plan state blocks them ("Your workspace plan needs attention. Ask your owner."), as a `DisabledReason`, with no price, no plan name and no link to billing. Users in `warehouse` and `technician` shall see no banner, no usage and no plan screen. | ubiquitous | BIZ-11 |
| SUB-054 | **[v1]** The Plan and billing screen shall show the owner: plan name, `StateBadge`, renewal or trial end date, usage rows, how payment works, links to invoices and billing details, "Download your data", the next scheduled change if any, and the plan history from `subscription_event`. | ubiquitous | BIZ-10, BIZ-14 |
| SUB-055 | **[v1]** The UI shall meet the §6.6 checklist: every status change on the plan screens announced in a polite live region; plan state never shown by colour alone; all text from §6.5 keys and fitting 40% text expansion. *Verified by design review* against the §6.6 checklist, plus the a11y and visual tests in §7. | ubiquitous | BIZ-10 |
| SUB-056 | **[v1]** When an organization on `trial` has its first handover (activation, ONB-004), the UI shall show the owner (`plan.manage`) one soft upgrade card on Home at the next visit, below the greeting and `PlanBanner`, with a `secondary` "See plans" action that opens `UpgradeSheet` and a "Not now" action. It shall not appear on the handover receipt (GP-S12) or on any custody, money, evidence or link screen (SUB-051, DS-052; the lint covers it). "Not now", or opening the sheet, removes the card; the device keeps only a local flag, and the server stores no dismissal. The card is not shown outside a trial, to a user without `plan.manage`, or twice. | ubiquitous | BIZ-10, BIZ-11 |

## 5. Commands

All commands follow the [Commands & sync spec](../commands-and-sync/spec.md) (`CMD-`). All are **online-only** (money and authorization). Reads use the `read` path. Nothing here is offline-capable, and no offline-capable command may carry a plan gate (SUB-012).

### 5.1 New commands

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `plan.order.request` | online-only | `plan.manage` | New `plan_order` (`requested`, or `scheduled` for a downgrade); founding seat reserved | `PLAN_NOT_AVAILABLE`, `ORDER_ALREADY_OPEN`, `FOUNDING_SEATS_FULL`, `OFFER_TERMS_NOT_ACCEPTED`, `VALIDATION_FAILED`, `RATE_LIMITED` | SUB-001, SUB-003, SUB-021, SUB-035, SUB-038, SUB-041 |
| `plan.order.cancel` | online-only | `plan.manage` | Order `cancelled`; seat released | `INVALID_TRANSITION`, `NOT_FOUND` | SUB-021, SUB-038 |
| `plan.cancel.schedule` | online-only | `plan.manage` | `cancel_scheduled` set with reason | `INVALID_TRANSITION`, `VALIDATION_FAILED` | SUB-036 |
| `plan.cancel.withdraw` | online-only | `plan.manage` | `cancel_scheduled` cleared | `INVALID_TRANSITION` | SUB-036 |
| `billingProfile.update` | online-only | `billingProfile.manage` | New billing-details version | `GSTIN_INVALID`, `VALIDATION_FAILED` | SUB-029 |
| `checkout.start` (**v1.x**) | online-only | `plan.manage` | `checkout_session`; hosted URL returned | `INVALID_TRANSITION`, `NOT_FOUND`, `RATE_LIMITED` | SUB-027 |
| `plan.get` | read | `plan.read` | Plan, state, period, scheduled change, open order, history | `NOT_FOUND` | SUB-054 |
| `plan.usage.get` | read | `plan.read` | Usage against limits, as-of time | none | SUB-044 |
| `plan.invoice.list` / `plan.invoice.get` | read | `plan.read` | Own invoices, receipts, credit notes; download | `NOT_FOUND` | SUB-032 |
| `referral.get` (**v1.x**) | read | `referral.read` | Own code, credits | none | SUB-045 |
| `platformCatalog.publish` | online-only | `platform.billing.manage` | New catalogue version | `VALIDATION_FAILED` | SUB-001 |
| `platformOffer.update` | online-only | `platform.billing.manage` | New offer version (open/close, cap, dates, terms) | `VALIDATION_FAILED` | SUB-038, SUB-040 |
| `platformTrial.extend` | online-only | `platform.billing.manage` | `trial_ends_on` moved; reason `trial.extend_reason`, optional note (140) | `TRIAL_EXTENSION_LIMIT`, `VALIDATION_FAILED` | SUB-008 |
| `platformSubscription.setPlan` | online-only | `platform.billing.manage` | Complimentary or manual plan with end date (today's date ends a complimentary plan early); reason `admin.reason`, optional note (140) | `INVALID_TRANSITION`, `VALIDATION_FAILED` | SUB-050 |
| `platformEntitlement.override` | online-only | `platform.billing.manage` | Time-boxed limit override; reason `admin.reason`, optional note (140) | `VALIDATION_FAILED` | SUB-050 |
| `platformOrder.create` | online-only | `platform.billing.manage` | Order created for an org | `PLAN_NOT_AVAILABLE`, `ORDER_ALREADY_OPEN`, `FOUNDING_SEATS_FULL`, `VALIDATION_FAILED` | SUB-021 |
| `platformOrder.recordInvoice` | online-only | `platform.billing.manage` | Invoice document stored; order `invoiced` | `INVOICE_TOTALS_MISMATCH`, `INVOICE_NUMBER_DUPLICATE`, `INVALID_TRANSITION` | SUB-022, SUB-030 |
| `platformOrder.recordPayment` | online-only | `platform.billing.manage` | Payment stored; order may become `paid` then `applied` | `PAYMENT_REFERENCE_DUPLICATE`, `VALIDATION_FAILED`, `INVALID_TRANSITION` | SUB-023, SUB-024, SUB-026 |
| `platformPayment.reverse` | online-only | `platform.billing.manage` | Reversal entry; state may move to `past_due` | `PAYMENT_ALREADY_REVERSED`, `NOT_FOUND` | SUB-025, SUB-040 |
| `platformOrder.setFulfilment` | online-only | `platform.billing.manage` | Fulfilment status of a one-off line | `INVALID_TRANSITION` | SUB-003 |
| `platformPartner.create`, `platformCommission.recordPayout` (**v1.x**) | online-only | `platform.referral.manage` | Partner with code and rate; manual payout entry | `VALIDATION_FAILED` | SUB-046 |
| `platform.billing.list` | read | `platform.billing.read` | Org plan list, open orders, renewals due, trials ending, seat count, MRR by org and month | none | SUB-039, SUB-050 |
| `gateway.webhook` (**v1.x**) | inbound-webhook | provider signature | Verified payment applied or held | none (outside the pipeline) | SUB-028 |

The operator commands above are the only plan, trial and complimentary commands. They are sent from SUB-S11, which the ADM console hosts as ADM-S04; ADM's `admin.org.setPlanState`, `extendTrial`, `grantComplimentary` and `clearComplimentary` are retired, and `platform.org.manage` guards only flag and suspend (amended 2026-12-01, integration).

**System jobs** (no registry entry; audit actor `system`): `subscription.sweepTrials` (SUB-007), `subscription.sweepPeriods` (SUB-034, SUB-036, SUB-050), `subscription.createRenewals` (SUB-033), `subscription.expireOrders` (SUB-021), `subscription.scanNotices` (SUB-016, SUB-043), `usage.snapshot` (SUB-044). Each is idempotent.

### 5.2 Plan-gated commands (closed allow-list)

A command has a plan gate only if it is on this list. Adding a command here needs a spec change and a review that it is neither custody nor money. The registry gets one new column, `plan_gate`; the build fails if a command listed in SUB-010 as never-gated, or any `offline-capable` command, has a value in it (SUB-012).

| Command | Gate | Behaviour |
|---|---|---|
| `asset.create` | `state` + `limit:active_assets` | `PLAN_RESTRICTED` in `custody_safe`; `PLAN_LIMIT_REACHED` at 100% |
| `import.commit` | `state` + `limit:active_assets` (asset-creating kinds) | Whole-file check (SUB-017) |
| `member.invite` | `state` + `limit:staff_users` | Counts pending invites. `member.acceptInvite` and `member.resendInvite` are never gated |
| `rental.createDraft`, `rental.reserve` | `state` | New work only. Existing reservations continue (SUB-OQ-13) |
| `link.issue` (vendor purposes) | `feature:vendor_links` | `PLAN_FEATURE_UNAVAILABLE` (SUB-018) |
| `ai.settings.update` | `ceiling:ai_runs_month` | `VALIDATION_FAILED` above the plan ceiling (SUB-019) |
| `ai.intake.create` and the AI checks | existing quota | Existing `AI_QUOTA_REACHED`; this spec supplies the ceiling only |

Never gated (SUB-010, SBT-010): every other registered command, including all handover, return, inspection, deposit, charge, payment, extension, cancellation, evidence, link-acknowledgement, search and export commands, `import.revert`, `demo.create` and `demo.remove`.

"Never gated" means no **plan** gate. The workspace-and-team lifecycle gate (WSP-040, WSP-041) is separate and still applies: in `custody_safe` it blocks the other growth-class commands (for example `demo.create`, `member.acceptInvite`, new models and customers, new links, AI intake) with `ORG_LIFECYCLE_BLOCKED`. When several blocks apply, one code is returned: `ORG_SUSPENDED`, then `PLAN_RESTRICTED` (this list), then `ORG_LIFECYCLE_BLOCKED` (ADM-044, commands-and-sync §5.1 resolutions) (amended 2026-12-01, integration).

### 5.x Registry additions (for the integrator)

| Registry | Addition |
|---|---|
| CMD §5.1 path registry | online-only: `plan.order.request`, `plan.order.cancel`, `plan.cancel.schedule`, `plan.cancel.withdraw`, `billingProfile.update`, `platformCatalog.publish`, `platformOffer.update`, `platformTrial.extend`, `platformSubscription.setPlan`, `platformEntitlement.override`, `platformOrder.create`, `platformOrder.recordInvoice`, `platformOrder.recordPayment`, `platformPayment.reverse`, `platformOrder.setFulfilment`. **v1.x:** `checkout.start`, `platformPartner.create`, `platformCommission.recordPayout`. read: `plan.get`, `plan.usage.get`, `plan.invoice.list`, `plan.invoice.get`, `platform.billing.list`; **v1.x** `referral.get`. inbound-webhook (**v1.x**): `gateway.webhook` |
| CMD §5.1 new column | `plan_gate` (values in §5.2). Build rule: no value on an `offline-capable` command or on any never-gated command (SUB-012) |
| CMD §5.2 errors | `402 PLAN_RESTRICTED` (`sub.error.planRestricted`) · `402 PLAN_LIMIT_REACHED` (`sub.error.limitReached`) · `402 PLAN_FEATURE_UNAVAILABLE` (`sub.error.featureUnavailable`) · `422 PLAN_NOT_AVAILABLE` (`sub.error.planNotAvailable`) · `409 ORDER_ALREADY_OPEN` (`sub.error.orderOpen`) · `409 FOUNDING_SEATS_FULL` (`sub.error.seatsFull`) · `422 OFFER_TERMS_NOT_ACCEPTED` (`sub.error.termsNotAccepted`) · `422 GSTIN_INVALID` (`sub.error.gstinInvalid`) · `422 INVOICE_TOTALS_MISMATCH` (`sub.error.invoiceTotals`) · `409 INVOICE_NUMBER_DUPLICATE` (`sub.error.invoiceDuplicate`) · `409 PAYMENT_REFERENCE_DUPLICATE` (`sub.error.paymentDuplicate`) · `409 PAYMENT_ALREADY_REVERSED` (`sub.error.alreadyReversed`) · `409 TRIAL_EXTENSION_LIMIT` (`sub.error.trialExtensionLimit`). The three `402` codes are used as signals only; no payment flow is implied (SUB-OQ-20). SDK behaviour for all: `rejected`; for `PLAN_RESTRICTED`, `PLAN_LIMIT_REACHED` and `PLAN_FEATURE_UNAVAILABLE` show the `DisabledReason` copy by role (SUB-053); never queue or retry |
| Permission keys (new Appendix A.19) | `plan.read` owner yes, others no · `plan.manage` owner yes, others no · `billingProfile.manage` owner yes, others no · `referral.read` (v1.x) owner yes, others no. **Platform keys, outside the org matrix:** `platform.billing.read`, `platform.billing.manage`, `platform.referral.manage` (v1.x), granted only to the platform operator role defined by ADM |
| Vocabulary (new §26) | `plan_state` (`trial` · `active` · `past_due` · `custody_safe`; user label "Limited mode") · `custody_safe_reason` (`trial_ended` · `payment_overdue` · `cancelled` · `complimentary_ended`) · `billing_mode` (`manual_invoice` · `gateway` · `complimentary`) · `billing_interval` (`monthly` · `annual`) · `plan.code` (`trial` · `starter` · `growth` · `advanced`) · `limit_key` (`active_assets` · `staff_users` · `ai_runs_month` · `storage_gb`) · `limit_level` (`ok` · `near` · `reached`) · `feature_key` (`vendor_links` · `ai_comparison` · `automation` · `badge_removal` · `priority_support`) · `addon.code` (`extra_user` · `ai_pack` · `storage_pack` · `assets_pack` · `badge_removal` · `priority_support`) · `one_off.code` (`setup_pack` · `concierge_import` · `label_kit`) · `one_off.fulfilment` (`ordered` · `in_progress` · `fulfilled` · `cancelled`) · `plan_order.state` (`requested` · `invoiced` · `paid` · `applied` · `scheduled` · `cancelled` · `expired`) · `plan_payment.method` (`upi` · `neft` · `gateway`) · `plan_payment.reversal_reason` (`refund` · `bounced` · `duplicate` · `wrong_org`) · `invoice_doc.type` (`tax_invoice` · `receipt` · `credit_note`) · `plan.cancel_reason` (`too_expensive` · `not_using` · `missing_feature` · `switching_tool` · `closing_business` · `other`) · `trial.extend_reason` (`setup_delay` · `team_evaluating` · `our_fault` · `other`) · `plan_change.kind` (`upgraded` · `downgraded` · `cancel_scheduled` · `cancel_withdrawn` · `limited_mode_entered` · `reactivated` · `trial_extended` · `complimentary_set`) · `payment_failed.reason` (`overdue` · `declined`) · `checkout_session.state` (`open` · `paid` · `failed` · `expired` · `needs_review`) · `signup_source` (stores MKT's one source list `signup.src`: `direct` · `search` · `community` · `outreach` · `referral` · `partner` · `tool:<tool.id>` · `campaign:<slug>` · `unknown`) (amended 2026-12-01, integration) · `commission_entry.kind` (`accrual` · `reversal` · `payout`) · `subscription_event.kind` (`trial_started` · `trial_extended` · `state_changed` · `plan_applied` · `order_placed` · `payment_recorded` · `payment_reversed` · `cancel_scheduled` · `cancel_withdrawn` · `override_set` · `limit_crossed`) · audit actor type `operator` (ADM's value; SUB adds no `platform` actor kind) (amended 2026-12-01, integration) |
| Notice types (vocabulary §11, Appendix B below) | `trial_ending` · `trial_ended` · `plan_invoice_issued` · `payment_received` · `payment_failed` · `plan_limit_near` · `plan_limit_reached` · `plan_changed` |
| History class | New `history.class` value not needed; plan events show in the owner's plan history only, and the platform-changed lines use class `admin` |
| Export datasets (vocabulary §23) | `assets` · `customers` · `ledger_entries` and the one workspace export bundle (SUB-037), requested from home-and-reports; `owner_bundle` is withdrawn (amended 2026-12-01, integration) |
| Composites (vocabulary §12) | `PlanBanner` · `UpgradeSheet` · `PlanCard` · `PlanCompare` · `BillingSummary` · `GstinField`; `UsageMeter` extended (see 5.y) |

### 5.y Design-system requests

Names and slots follow [ux-review §5](../../strategy/ux-review.md). The design-system spec is the only place they are defined.

- `PlanBanner` (W, M; `plan.manage` only): slots `.Message`, `.Days`, `.Action`; variants `trial`, `ending`, `custody_safe`, `past_due`, `cancel_scheduled`. Icon plus text. A lint fails if it is imported by custody, money, evidence or link screens (same pattern as DS-048).
- `UpgradeSheet` (W, M; `plan.manage` only): slots `.Reason`, `.Current`, `.Options`, `.Price`, `.Primary`, `.Later` (always "Not now"). Same lint.
- `PlanCard` and `PlanCompare` (W and public pages): price with the GST line, allowances, CTA, "Recommended" as text. `PlanCompare` is a static table, not a `DataTable`.
- `BillingSummary` (W): plan, state, renewal, `UsageMeter` rows, how payment works, invoices link.
- `GstinField` (W): format check and state-code check; optional on billing details.
- `UsageMeter` (extended): used of limit, `near` and `reached` levels with icon and text, "as of" time.
- `StateBadge` mapping for `plan_state` (icon, label, role) and for `plan_order.state`.
- `PriceBreakdown` variant `gst` (taxable value, CGST + SGST or IGST, total), used on order review and invoice rows.
- `DisabledReason` variant for plan reasons: one fixed line, no link (staff) or a link to the plan screen (owner at entry points only).

### 5.z Cross-spec asks

- **commands-and-sync:** the `plan_gate` registry column and build rule; the 13 error codes and the three `402` signals (SUB-OQ-20); an `inbound-webhook` entry for `gateway.webhook` (v1.x).
- **workspace-and-team:** (1) `org.create` shall call "start trial" in the same transaction and accept `signup_source` and an optional referral code (SUB-004, SUB-005); (2) replace the §2 row "Billing for the Gearlivo subscription → not in product scope yet" with a pointer here (addendum D-2); (3) answer WSP-OQ-07: the staff-user limit is enforced by SUB-014/SUB-015; (4) add Appendix A.19 rows (§5.x); (5) org lifecycle states `closed` and deletion belong to LGL, and are separate from `plan_state`.
- **notifications:** add the eight notice types; a **platform notice** class sent from Gearlivo's own sender, not "Org via Gearlivo"; recipient kind "org owners"; typed fields in Appendix B; no opt-out for these (SUB-OQ-14). Done in notifications Appendix A.2 and NTF-051..056 (amended 2026-12-01, integration).
- **onboarding-and-import:** `import.validate` returns projected usage (SUB-017); ONB-S06 shows the plan note via `UpgradeSheet` (entry point, soft in a trial); ONB-012 demo exclusion is reused (SUB-004, SUB-015).
- **evidence-video-ai:** AIC-020 takes its ceiling from the plan (SUB-019); EVD-OQ-14 default becomes 100 (Starter, Trial) and 500 (Growth); storage use is metered per org.
- **secure-links:** `link.issue` for vendor purposes reads the `vendor_links` flag (SUB-018). The "Powered by" badge and L1 branding flags (BIZ-30, BIZ-31) read `feature_key` values from this catalogue; they are not built here.
- **home-and-reports:** a `PlanBanner` slot on HOM-S01 for owners, below the greeting line and above Needs you (HOM-049), and the soft upgrade card of SUB-056 below it (amended 2026-10-30, design); export datasets `assets`, `customers`, `ledger_entries` and the one workspace export bundle (LGL, DXI-K01..K04; home-and-reports names the dataset) for takeout (SUB-037; `owner_bundle` withdrawn, amended 2026-12-01, integration).
- **app-shell:** Settings → Plan and billing (owner, web); More → Plan (owner, mobile, read-only); route guard returns `NOT_FOUND` for other roles; `PlanBanner` host in the shell.
- **platform-admin-and-support (ADM):** host SUB-S11 and SUB-S12 in the console; define the platform operator role and keys; the ADR for the operator access model must confine platform reads to the billing tables for these commands (SUB-049); show the BIZ-19 plan list from `platform.billing.list`.
- **privacy-terms-and-data-lifecycle (LGL):** `org.close` and deletion entry; retention while in `custody_safe` (SUB-OQ-17); the terms version is checked before a first order.
- **product-telemetry (TEL):** consume the §6.9 events and the MRR read (annual counts as one twelfth); `signup_source` is the attribution field.
- **marketing-site-and-free-tools (MKT):** the pricing page and founding page read the catalogue and the open offer; prices are never typed into pages. The label-kit form hands the order to the founder, who creates it with `platformOrder.create` once the buyer has an org.
- **payments-and-tax-invoices:** add the rule "Gearlivo never receives or settles operator customer funds; any Gearlivo fee is billed on Gearlivo's own invoice" (D-12; business-model §4.2).
- **design-system:** the composites and variants in §5.y (DS-051).
- **_vocabulary.md:** the terms and notice types in §5.x.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. Plan screens live under **Settings → Plan and billing** in the web sidebar (owner only) and **More → Plan** on mobile (owner only, read-only). The founder's screens live in the console hosted by ADM. **No unmapped custom UI.**

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| SUB-S01 | Plan and billing | W (full), M (read-only) | `/settings/plan`; More → Plan | owner | "Choose a plan" (trial, limited mode) or "Change plan" (active) | Settings; `PlanBanner`; `UpgradeSheet` | SUB-020, SUB-037, SUB-051, SUB-054 |
| SUB-S02 | Choose a plan | W | `/settings/plan/choose` | owner | "Review order" | S01; S09; ONB-S06 | SUB-001, SUB-002, SUB-021, SUB-035, SUB-038 |
| SUB-S03 | Order and payment | W | `/settings/plan/orders/:orderId` | owner | "Download invoice" (v1) / "Pay now" (v1.x) | After S02/S04; renewal notice | SUB-021..SUB-024, SUB-027, SUB-028 |
| SUB-S04 | Add-ons and one-off products | W | `/settings/plan/add-ons` | owner | "Review order" | S01; S05 | SUB-003, SUB-041, SUB-042 |
| SUB-S05 | Usage | W, M | `/settings/plan/usage`; More → Plan → Usage | owner | "Add capacity" | S01; limit notice | SUB-013, SUB-044 |
| SUB-S06 | Invoices and receipts | W | `/settings/plan/invoices` | owner | "Download" | S01; notice | SUB-030, SUB-032 |
| SUB-S07 | Billing details | W | `/settings/plan/billing-details` | owner | "Save details" | S01; S03 | SUB-029 |
| SUB-S08 | Cancel plan | W (dialog flow) | `/settings/plan/cancel` | owner | "Cancel at period end" (`ConfirmDangerous`) | S01 | SUB-036, SUB-037 |
| SUB-S09 | Upgrade sheet (overlay) | W, M | Over new-rental, invite dialog, import review, add asset, S01 | owner (`plan.manage`) | "See plans" | A gate hit at an entry point | SUB-052, SUB-053 |
| SUB-S10 | Referral (**v1.x**) | W | `/settings/plan/referral` | owner | "Copy code" | S01 | SUB-045 |
| SUB-S11 | Founder console: org plan panel | W | `/platform/orgs/:orgId/plan` (hosted by ADM) | platform operator | "Record payment" | Console org list; S12 | SUB-008, SUB-022..SUB-025, SUB-047, SUB-050 |
| SUB-S12 | Founder console: billing queue | W | `/platform/billing` (hosted by ADM) | platform operator | "Open order" | Console home | SUB-021, SUB-033, SUB-039, SUB-040 |

`PlanBanner` is a composite shown on Home (below the greeting) and the shell for owners (SUB-051). It is not a screen. The soft upgrade card of SUB-056 is a Home card that opens `UpgradeSheet` (SUB-S09). (amended 2026-10-30, design)

### 6.2 Per-screen spec

Plan screens are account administration. The closest of the five operator questions is "what's next" (what do I pay, and when). They answer none of the rental questions, and they never appear inside a rental flow.

#### SUB-S01 Plan and billing

- **Purpose:** show the owner where they stand and what happens next.
- **Content priority:**
  1. Plan name, `StateBadge`, and one line: trial days left, renewal date, or "Limited mode: returns and payments still work"
  2. The one next step (choose a plan, view the invoice, withdraw the cancel)
  3. Usage rows (`UsageMeter`): assets, staff users, AI runs, storage
  4. How payment works (v1: "We send a GST invoice. Pay by UPI or bank transfer.")
  5. Scheduled change (downgrade or cancel date), if any
  6. Links: Invoices, Billing details, Add-ons, Referral (v1.x)
  7. "Download your data"
  8. Plan history (from `subscription_event`, newest first)
- **Layout:** web, one column, `BillingSummary` on top, history at the bottom. Mobile: read-only; the plan line, the usage rows and "Manage on the web".
- **Actions:** one primary (depends on state). Secondary: Add-ons, Billing details, Cancel plan (a text action, `ConfirmDangerous` flow in S08).
- **Data:** `plan.get`, `plan.usage.get`; replicated `org_plan_status` for the status line. Commands: `plan.order.cancel`, `plan.cancel.withdraw`.

```
Web S01
┌───────────────────────────────────────────────────────────────┐
│ Plan and billing                                              │
│ ┌───────────────────────────────────────────────────────────┐ │
│ │ Starter   [● Active]            Renews 14 Dec 2026         │ │
│ │ ₹1,499 a month + 18% GST        [ Change plan ]            │ │
│ └───────────────────────────────────────────────────────────┘ │
│ Usage                                         as of 10:42     │
│ Active assets   ▓▓▓▓▓▓▓▓▓▓░░ 212 of 250  ⚠ Close to limit     │
│ Staff users     ▓▓▓▓▓▓░░░░░░   2 of 3                         │
│ AI runs         ▓▓░░░░░░░░░░  18 of 100                       │
│ Storage         ▓░░░░░░░░░░░ 1.2 of 25 GB                     │
│ How you pay: we send a GST invoice; pay by UPI or transfer.   │
│ Invoices · Billing details · Add-ons          [Download data] │
│ History                                                        │
│  14 Nov  Plan started: Starter, paid by transfer              │
│  10 Nov  Changed by Gearlivo: trial extended 7 days (delay)   │
│                                        Cancel plan (text)     │
└───────────────────────────────────────────────────────────────┘
Mobile S01 (read-only)
┌──────────────────────────┐
│ ← Plan                   │
│ Starter  [● Active]      │
│ Renews 14 Dec 2026       │
│ Assets  212 of 250  ⚠    │
│ Users     2 of 3         │
│ Manage on the web ↗      │
└──────────────────────────┘
```

#### SUB-S02 Choose a plan

- **Purpose:** compare plans and start an order.
- **Content priority:**
  1. Monthly / annual switch (annual shows the saving as text)
  2. `PlanCard`s: Starter, Growth ("Recommended" as text); Advanced only if visible
  3. `PlanCompare`: limits and features
  4. If a founding offer is open: its terms, seats left, refund rule and an unticked "I have read the refund terms (version n)"
  5. What changes now (upgrade: now; downgrade: at period end, with the limits it would put over)
  6. Primary "Review order"
- **Actions:** one primary. Downgrade uses `ConfirmDangerous` with the over-limit list.
- **Data:** catalogue read via `plan.get`; command `plan.order.request`.

```
Web S02
┌───────────────────────────────────────────────────────────────┐
│ Choose a plan              (• Monthly)  ( Annual: 2 months free)│
│ ┌──────────────┐ ┌──────────────┐                              │
│ │ Starter      │ │ Growth       │ Recommended                  │
│ │ ₹1,499/mo    │ │ ₹3,999/mo    │                              │
│ │ + 18% GST    │ │ + 18% GST    │                              │
│ │ 250 assets   │ │ 1,000 assets │                              │
│ │ 3 users      │ │ 10 users     │                              │
│ │ [Your plan]  │ │ [Choose]     │                              │
│ └──────────────┘ └──────────────┘                              │
│ Compare plans (static table)                                   │
│ Founding offer: 25% off for 12 months · 4 seats left          │
│ [ ] I have read the refund terms (version 1)                   │
│ [ Review order ]                                               │
└───────────────────────────────────────────────────────────────┘
```

#### SUB-S03 Order and payment

- **Purpose:** show one order from request to applied, and how to pay.
- **Content priority:**
  1. Order state (`StateBadge`) and a plain step line: Requested → Invoice ready → Paid → Plan updated
  2. Lines with `PriceBreakdown` (variant `gst`) once invoiced
  3. v1: how to pay (payee name, UPI id, bank details held as platform config), the reference to quote (the invoice number), due date
  4. v1.x: "Pay now" to the gateway page
  5. "Download invoice" when invoiced; "Cancel order" while `requested` or `invoiced`
- **Rules:** the owner cannot mark an order paid. Payment shows only after the platform operator records it (v1) or a verified webhook arrives (v1.x).
- **Data:** `plan.get`, `plan.invoice.get`; commands `plan.order.cancel`, `checkout.start` (v1.x).

```
Web S03
┌───────────────────────────────────────────────────────────────┐
│ Order #A-0007            [● Invoice ready]  pay by 21 Nov     │
│ Requested ─ Invoice ready ─ Paid ─ Plan updated               │
│                ▲                                              │
│ Growth, monthly                             ₹3,999.00         │
│ GST 18%                                       ₹719.82         │
│ Total                                       ₹4,718.82         │
│ How to pay: UPI or bank transfer (NEFT)                       │
│  UPI id  pay@…   Reference to quote: INV-2026-0042            │
│ [ Download invoice ]   Cancel order                           │
│ Payment shows here after we record it.                        │
└───────────────────────────────────────────────────────────────┘
```

#### SUB-S04 Add-ons and one-off products

- **Purpose:** add a user, a pack or a one-off product.
- **Content priority:**
  1. Recurring add-ons: extra staff user (quantity), packs (v1.x), each with price + GST
  2. One-off products: Setup Pack, concierge import only, label kit (size), each with scope in plain words
  3. Fulfilment status of earlier one-offs (`ordered` → `in_progress` → `fulfilled`)
  4. "Review order"
- **Rules:** one-offs never change limits; the screen says so for each. Setup Pack shows its two parts.
- **Data:** catalogue; command `plan.order.request`.

```
Web S04
┌───────────────────────────────────────────────────────────────┐
│ Add-ons and one-off products                                  │
│ Extra staff user   ₹199/mo + GST   Qty [ 1 ▾ ]    [Add]       │
│ AI pack +500 runs  ₹499/mo + GST                  (v1.x)      │
│ One-off (does not change your limits)                         │
│ Setup Pack  ₹6,999 + GST  import (≤300 assets) + 300 labels   │
│ Label kit   ₹2,999 + GST  300 labels                          │
│ Your orders: Setup Pack  [In progress]                        │
└───────────────────────────────────────────────────────────────┘
```

#### SUB-S05 Usage

- **Purpose:** reconcile numbers with what is enforced.
- **Content priority:** the four `UsageMeter` rows with `used of limit`, level text, "as of"; what counts (one line each); "Add capacity".
- **Data:** `plan.usage.get`. Web and mobile.

```
Mobile S05
┌──────────────────────────┐
│ ← Usage        as of 10:42│
│ Active assets            │
│ ▓▓▓▓▓▓▓▓▓▓░░ 212 of 250  │
│ ⚠ Close to your limit    │
│ Not counted: retired,    │
│ lost                     │
│ Staff users   2 of 3     │
│ AI runs      18 of 100   │
│ Storage   1.2 of 25 GB   │
└──────────────────────────┘
```

#### SUB-S06 Invoices and receipts

- **Purpose:** find and download Gearlivo's documents.
- **Content priority:** `DataTable` with number, type, date, amount, status (paid / unpaid), download. Credit notes show the invoice they correct.
- **Data:** `plan.invoice.list`.

```
Web S06
┌───────────────────────────────────────────────────────────────┐
│ Invoices and receipts                                         │
│ Number         Type        Date     Total       Status        │
│ INV-2026-0042  Tax invoice 14 Nov   ₹4,718.82   ○ Unpaid  ⤓   │
│ INV-2026-0031  Tax invoice 14 Oct   ₹1,768.82   ✓ Paid    ⤓   │
│ CN-2026-0003   Credit note 20 Oct   ₹  100.00   for 0031  ⤓   │
└───────────────────────────────────────────────────────────────┘
```

#### SUB-S07 Billing details

- **Purpose:** the name, GSTIN and address that print on invoices.
- **Fields:** business name (required), GSTIN (optional, `GstinField`), state, address, billing email. Help line: "Needed if you want to claim input tax credit." Saving makes a new version; past invoices are unchanged.
- **Data:** command `billingProfile.update`.

```
Web S07
┌───────────────────────────────────────────────────────────────┐
│ Billing details                                               │
│ Business name  [ Acme Rentals Pvt Ltd            ]            │
│ GSTIN (optional) [ 36AAAAA0000A1Z5 ]  ✓ format and state OK   │
│ State          [ Telangana ▾ ]                                │
│ Address        [                                  ]           │
│ Billing email  [ accounts@acme.in                 ]           │
│ Past invoices keep the details they were issued with.         │
│ [ Save details ]                                              │
└───────────────────────────────────────────────────────────────┘
```

#### SUB-S08 Cancel plan

- **Purpose:** leave cleanly, and take the data.
- **Content priority:**
  1. What happens: plan ends on the date; Limited mode; nothing deleted; returns, payments, export keep working
  2. "Download your data" (always available)
  3. Reason (required, radio list) and an optional note (140 characters; "Nobody answers notes in the app")
  4. Primary "Cancel at period end" through `ConfirmDangerous`
- **Rules:** not offered during a trial. After scheduling, S01 shows "Your plan ends on {date}" and "Keep my plan" (`plan.cancel.withdraw`).
- **Data:** `plan.cancel.schedule`, `plan.cancel.withdraw`, `export.request`.

```
Web S08
┌───────────────────────────────────────────────────────────────┐
│ Cancel your plan                                              │
│ Your plan ends on 14 Dec 2026. After that you are in Limited  │
│ mode: returns, payments and export keep working. Nothing is   │
│ deleted.                          [ Download your data ]      │
│ Why are you leaving? (required)                               │
│  ( ) Too expensive      ( ) We are not using it enough        │
│  ( ) Missing a feature  ( ) Moving to another tool            │
│  ( ) Closing or pausing ( ) Other                             │
│ Note (optional, 140)  [                      ]  0/140         │
│ Nobody answers notes in the app.                              │
│ [ Keep my plan ]            [ Cancel at period end ]          │
└───────────────────────────────────────────────────────────────┘
```

#### SUB-S09 Upgrade sheet (overlay)

- **Purpose:** explain a block at an entry point and offer one way forward.
- **Content priority:** why it hit (`.Reason`), current vs next plan (`.Current`, `.Options`), price + GST (`.Price`), primary "See plans" (`.Primary`), "Not now" (`.Later`).
- **Rules:** shown only to `plan.manage`, only at entry points (SUB-052). On mobile it explains and offers "Continue on the web". Non-owners see only the one-line `DisabledReason` (SUB-053).
- **Data:** the gate error detail (`limit_key`, `used`, `limit`); catalogue.

```
Mobile S09 (over New rental, owner)
┌──────────────────────────┐
│ Limited mode             │
│ New rentals are paused.  │
│ Returns and payments     │
│ still work.              │
│ Your trial ended 3 Nov.  │
│ Growth ₹3,999/mo + GST   │
│ [ See plans on the web ] │
│ [ Not now ]              │
└──────────────────────────┘
```

#### SUB-S10 Referral (v1.x)

- **Purpose:** share a code, see credits.
- **Content priority:** your code with "Copy"; the rule in one line ("You and the new business each get one free month when they pay their first invoice"); credits earned and used.
- **Rules:** copy-only; the product sends no message (SUB-045).
- **Data:** `referral.get`.

```
Web S10
┌───────────────────────────────────────────────────────────────┐
│ Referral                                                      │
│ Your code  ACME-4F7Q   [ Copy ]                               │
│ You and the new business each get one free month when they    │
│ pay their first invoice.                                      │
│ Credits: 1 earned, 0 used                                     │
└───────────────────────────────────────────────────────────────┘
```

#### SUB-S11 Founder console: org plan panel

- **Purpose:** run one org's plan without touching the database.
- **Content priority:**
  1. Org name, plan, state, reason, billing mode, trial end, period, open order
  2. Actions: Record invoice, Record payment, Extend trial, Set plan or override limit (reason and end date required), Reverse payment, Set fulfilment
  3. Suggested amounts (credit on upgrade, refund under SUB-040)
  4. Payments and invoices list with reversals
  5. Event history
- **Rules:** shows billing data only, never rentals, assets or customers (SUB-049). Every action needs a reason code and writes an audit event the owner can see (SUB-047).
- **Data:** `platform.billing.list`, commands in §5.1.

```
Web S11
┌───────────────────────────────────────────────────────────────┐
│ Acme Rentals · Starter · [● Active] manual_invoice            │
│ Period 14 Nov – 13 Dec · Open order: none · Grace: –          │
│ [Record invoice] [Record payment] [Extend trial] [Set plan…]  │
│ Payments                                                       │
│  14 Nov  NEFT  UTR …9821  ₹1,768.82  applied                  │
│ Events                                                        │
│  14 Nov  plan_applied  Starter monthly  (system)              │
└───────────────────────────────────────────────────────────────┘
```

#### SUB-S12 Founder console: billing queue

- **Purpose:** see what needs doing today.
- **Content priority:** open orders by state; renewals due in 10 days with no invoice; trials ending in 7 days; past-due orgs; founding seats taken of cap; Setup Packs this month of cap; MRR this month and cash received this month, shown separately.
- **Rules:** a list with fixed states and links to S11. No assignee, no notes.
- **Data:** `platform.billing.list`.

```
Web S12
┌───────────────────────────────────────────────────────────────┐
│ Billing queue                                                 │
│ Orders to invoice (2)   Invoiced, unpaid (3)   Past due (1)   │
│ Renewals in 10 days, no invoice (2)  Trials ending in 7 days (4)│
│ Founding seats 12 of 20 · Setup Packs this month 3 of 4       │
│ MRR ₹14,260 (annual counted as 1/12) · Cash this month ₹31,500 │
└───────────────────────────────────────────────────────────────┘
```

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| Trial / plan state strip | `Alert` | `Alert` | `PlanBanner` | Owner only; one line below the Home greeting, `secondary` action; never on custody screens (SUB-051) |
| Soft upgrade card (Home, after the first handover) | `Card` | n/a | `UpgradeSheet` trigger | Owner in a trial, once; "See plans" secondary, "Not now"; never on the receipt (SUB-056) |
| Upgrade explanation | `Dialog` / `Sheet` | `Sheet` | `UpgradeSheet` | Entry points only; "Not now" (SUB-052) |
| Plan summary | `Card` | `Card` | `BillingSummary`, `RecordHeader` | — |
| Plan cards, comparison | `Card`, `Table` | — | `PlanCard`, `PlanCompare` | Price + GST line |
| Usage rows | `Progress` + text | `Progress` + text | `UsageMeter` | Level shown as icon + text |
| State labels | `Badge` | `Badge` | `StateBadge` | `plan_state`, `plan_order.state`, invoice status |
| Money | — | — | `MoneyAmount`, `PriceBreakdown` (variant `gst`) | Integer paise underneath |
| Interval switch | `ToggleGroup` | `ToggleGroup` | — | Monthly / annual |
| Quantity | `Input` (numeric) / `Select` | `Select` | — | Extra users |
| Terms acceptance | `Checkbox` | `Checkbox` | — | Unticked by default |
| Billing form | `Input`, `Label`, `Form` (react-hook-form + zod) | — | `GstinField` | Errors tied to fields |
| Invoices list | TanStack Table | — | `DataTable` | Server paging |
| Cancel reasons | `RadioGroup`, `Textarea` | — | — | Counter 0/140 |
| Cancel and downgrade confirm | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | Consequence text |
| Gate reasons | — | — | `DisabledReason` | One fixed line for staff |
| Dates | — | — | `OrgDate` | Org timezone |
| Empty, error, loading, stale, offline | — | — | `EmptyState`, `ErrorState`, `LoadingSkeleton`, `StaleLabel`, `OfflineBanner` | — |
| Console queue and panel | `Card`, `Table` | — | `CountTile`, `DataTable`, `StateBadge` | Hosted by ADM |
| History list | `Card` list | `RecordList` | `ActionTimeline` (read-only use) | Plan events only |

Screen coverage: S01 ✓ S02 ✓ S03 ✓ S04 ✓ S05 ✓ S06 ✓ S07 ✓ S08 ✓ S09 ✓ S10 ✓ S11 ✓ S12 ✓.

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5. All commands are online-only, so the `Queued` column is `n/a` throughout.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| SUB-S01 | `LoadingSkeleton` | trial summary `sub.s01.trialIntro` | n/a | `BillingSummary` | `StaleLabel` on usage | status from replica; money rows `common.needsConnection` | "Working…" | n/a | n/a | `ORDER_ALREADY_OPEN` → `sub.error.orderOpen` | n/a | route `NOT_FOUND` → `common.notAvailable` for non-owners | "Change plan" disabled while an order is open: `sub.s01.orderOpenReason` | `ErrorState` |
| SUB-S02 | `LoadingSkeleton` | n/a | n/a | cards + compare | `StaleLabel` | Review disabled: `common.needsConnection` | "Placing order…" | n/a | → S03 | `PLAN_NOT_AVAILABLE` → `sub.error.planNotAvailable`; `FOUNDING_SEATS_FULL` → `sub.error.seatsFull`; `OFFER_TERMS_NOT_ACCEPTED` → `sub.error.termsNotAccepted`; `ORDER_ALREADY_OPEN` → `sub.error.orderOpen` | n/a | owner only | Review disabled until terms ticked (if offer) `sub.order.termsRequired` | `ErrorState` |
| SUB-S03 | `LoadingSkeleton` | n/a | n/a | order + steps | `StaleLabel` | read last seen state; Pay disabled | "Cancelling…" | n/a | toast `sub.order.cancelled` | `INVALID_TRANSITION` → `cmd.error.invalidTransition` | n/a | owner only | "Download invoice" absent until `invoiced` | `ErrorState` |
| SUB-S04 | `LoadingSkeleton` | n/a | n/a | catalogue + orders | `StaleLabel` | Add disabled | "Placing order…" | n/a | → S03 | `PLAN_NOT_AVAILABLE` → `sub.error.planNotAvailable`; `ORDER_ALREADY_OPEN` → `sub.error.orderOpen` | n/a | owner only | Pack hidden for plans that do not offer it | `ErrorState` |
| SUB-S05 | `LoadingSkeleton` | zero usage rows | n/a | four meters | `StaleLabel` ("as of") | last snapshot with `StaleLabel` | n/a | n/a | n/a | n/a | n/a | owner only | n/a | `ErrorState` |
| SUB-S06 | table skeleton | `sub.invoices.empty` | `sub.invoices.noMatch` | table | `StaleLabel` | Download disabled | n/a | n/a | n/a | `NOT_FOUND` → `common.notAvailable` | n/a | owner only | n/a | `ErrorState` |
| SUB-S07 | `LoadingSkeleton` | empty form | n/a | form | `StaleLabel` | Save disabled | "Saving…" | n/a | toast `sub.billing.saved` | `GSTIN_INVALID` → `sub.error.gstinInvalid`; `VALIDATION_FAILED` per field | n/a | owner only (`billingProfile.manage`) | Save until changed | `ErrorState` |
| SUB-S08 | `LoadingSkeleton` | form | n/a | form | n/a | Cancel disabled | "Scheduling…" | n/a | S01 shows `sub.banner.cancelScheduled` | `INVALID_TRANSITION` → `cmd.error.invalidTransition` | n/a | owner only | Hidden during a trial; reason `sub.cancel.trialReason` | `ErrorState` |
| SUB-S09 | n/a | n/a | n/a | sheet | n/a | "See plans" disabled on mobile offline | n/a | n/a | n/a | n/a | n/a | not rendered for non-owners; they see `sub.gate.newWork.staff` | n/a | `ErrorState` inside the sheet |
| SUB-S10 | `LoadingSkeleton` | code only, no credits | n/a | code + credits | `StaleLabel` | Copy works; credits stale | n/a | n/a | toast `sub.referral.copied` | n/a | n/a | owner only | n/a | `ErrorState` |
| SUB-S11 | `LoadingSkeleton` | n/a | n/a | panel | `StaleLabel` | actions disabled | "Recording…" | n/a | toast `sub.console.recorded` | `INVOICE_TOTALS_MISMATCH` → `sub.error.invoiceTotals`; `INVOICE_NUMBER_DUPLICATE` → `sub.error.invoiceDuplicate`; `PAYMENT_REFERENCE_DUPLICATE` → `sub.error.paymentDuplicate`; `PAYMENT_ALREADY_REVERSED` → `sub.error.alreadyReversed`; `TRIAL_EXTENSION_LIMIT` → `sub.error.trialExtensionLimit` | n/a | platform operator only | Actions disabled without a reason code | `ErrorState` |
| SUB-S12 | `LoadingSkeleton` | "Nothing waiting" `sub.console.empty` | `sub.console.noMatch` | queue tiles | `StaleLabel` | read-only last view | n/a | n/a | n/a | n/a | n/a | platform operator only | n/a | `ErrorState` |

### 6.5 Copy

ICU placeholders: `{price}` is formatted by `MoneyAmount`; `{date}` by `OrgDate`. Prices and the GST rate are inserted from catalogue data, never typed here. Error copy reuses the registry copy keys.

| Key | English | Context / translator note | Max length | ICU placeholders / plurals |
|---|---|---|---|---|
| `sub.state.trial` | Trial | `StateBadge` label | 14 | — |
| `sub.state.active` | Active | `StateBadge` label | 14 | — |
| `sub.state.pastDue` | Payment overdue | `StateBadge` label | 24 | — |
| `sub.state.custodySafe` | Limited mode | `StateBadge` label for `custody_safe` | 20 | — |
| `sub.banner.trial` | Trial: {days, plural, one {# day} other {# days}} left. | Quiet, one line | 50 | `days` |
| `sub.banner.ending` | Your trial ends {date}. Choose a plan to keep starting new rentals. | When 7 days or fewer | 90 | `date` |
| `sub.banner.limitedTrial` | Your trial ended. Returns and payments still work. Choose a plan to start new rentals. | `custody_safe` + `trial_ended` | 100 | — |
| `sub.banner.limitedOverdue` | Payment is overdue. Returns and payments still work. Pay the invoice to start new rentals. | `custody_safe` + `payment_overdue` | 100 | — |
| `sub.banner.limitedCancelled` | Your plan ended. Returns and payments still work. Choose a plan to start new rentals. | `custody_safe` + `cancelled` | 100 | — |
| `sub.banner.limitedComplimentary` | Your free plan ended. Returns and payments still work. Choose a plan to start new rentals. | `complimentary_ended` | 100 | — |
| `sub.banner.pastDue` | Invoice {number} is overdue. Pay by {date} to keep starting new rentals. | `past_due` | 90 | `number`, `date` |
| `sub.banner.cancelScheduled` | Your plan ends on {date}. Nothing is deleted. | After cancel | 60 | `date` |
| `sub.banner.choosePlan` | Choose a plan | Banner action; `secondary` on Home (SUB-051) | 20 | — |
| `sub.soft.title` | Your first rental is out. Keep going after your trial. | Home soft card after the first handover (SUB-056) | 70 | — |
| `sub.soft.seePlans` | See plans | `secondary` action; opens `UpgradeSheet` | 14 | — |
| `sub.soft.notNow` | Not now | Dismiss | 10 | — |
| `sub.banner.viewInvoice` | View invoice | Banner action | 20 | — |
| `sub.gate.newWork.owner` | Limited mode: new rentals are paused. Returns and payments still work. | `DisabledReason` for owners at an entry point | 90 | — |
| `sub.gate.newWork.staff` | Your workspace plan needs attention. Ask your owner. | Fixed line for non-owners; no link | 60 | — |
| `sub.gate.limit.assets.owner` | You have {used, number} of {limit, number} assets on your plan. Add capacity or change plan. | `PLAN_LIMIT_REACHED`, assets | 100 | `used`, `limit` |
| `sub.gate.limit.users.owner` | Your plan allows {limit, plural, one {# staff user} other {# staff users}}. Add a user or change plan. | `PLAN_LIMIT_REACHED`, users | 100 | `limit` |
| `sub.gate.limit.staff` | Your workspace plan needs attention. Ask your owner. | Same fixed line for any limit reason | 60 | — |
| `sub.gate.feature.owner` | {feature} is not in your plan. | `PLAN_FEATURE_UNAVAILABLE` | 60 | `feature` |
| `sub.gate.feature.staff` | This is not available on your workspace plan. Ask your owner. | Non-owner variant | 70 | — |
| `sub.s01.trialIntro` | You are on a free trial. No card is needed. | S01 first run | 60 | — |
| `sub.s01.orderOpenReason` | You have an order in progress. Finish or cancel it first. | Disabled reason | 70 | — |
| `sub.plan.perMonth` | {price} a month + {gst}% GST | Plan card | 40 | `price`, `gst` |
| `sub.plan.perYear` | {price} a year + {gst}% GST | Plan card | 40 | `price`, `gst` |
| `sub.plan.recommended` | Recommended | Text, not colour | 16 | — |
| `sub.plan.current` | Your plan | Card state | 16 | — |
| `sub.plan.assets` | {n, number} active assets | Allowance line | 30 | `n` |
| `sub.plan.users` | {n, plural, one {# staff user} other {# staff users}} | Allowance line | 30 | `n` |
| `sub.usage.assets` | Active assets | Meter label | 24 | — |
| `sub.usage.users` | Staff users | Meter label | 24 | — |
| `sub.usage.aiRuns` | AI runs this month | Meter label | 24 | — |
| `sub.usage.storage` | Evidence storage | Meter label | 24 | — |
| `sub.usage.of` | {used, number} of {limit, number} | Meter value | 30 | `used`, `limit` |
| `sub.usage.near` | Close to your limit | Level text with icon | 30 | — |
| `sub.usage.reached` | Limit reached | Level text with icon | 24 | — |
| `sub.usage.asOf` | As of {time} | Snapshot time | 24 | `time` |
| `sub.order.review` | Review your order | S02/S03 heading | 30 | — |
| `sub.order.terms` | I have read the refund terms (version {version}). | Unticked checkbox | 70 | `version` |
| `sub.order.termsRequired` | Tick the box to continue. | Disabled reason | 40 | — |
| `sub.order.place` | Place order | Primary | 20 | — |
| `sub.order.state.requested` | Waiting for the invoice | Order state | 30 | — |
| `sub.order.state.invoiced` | Invoice ready: pay by {date} | Order state | 40 | `date` |
| `sub.order.state.paid` | Payment received | Order state | 24 | — |
| `sub.order.state.applied` | Plan updated | Order state | 24 | — |
| `sub.order.state.scheduled` | Starts {date} | Order state | 24 | `date` |
| `sub.order.state.cancelled` | Cancelled | Order state | 16 | — |
| `sub.order.state.expired` | Expired | Order state | 16 | — |
| `sub.order.howToPay` | Pay {amount} by UPI or bank transfer (NEFT). Quote {reference} as the payment reference. | v1 instructions; payee details come from platform config | 100 | `amount`, `reference` |
| `sub.order.afterPay` | Payment shows here after we record it. | Sets expectation; no time promise | 50 | — |
| `sub.order.cancelled` | Order cancelled. | Toast | 24 | — |
| `sub.billing.legalName` | Business name on invoices | Field label | 30 | — |
| `sub.billing.gstin` | GSTIN (optional) | Field label | 20 | — |
| `sub.billing.gstinHelp` | Needed if you want to claim input tax credit. | Help text | 60 | — |
| `sub.billing.saved` | Billing details saved. | Toast | 30 | — |
| `sub.cancel.title` | Cancel your plan | Heading | 24 | — |
| `sub.cancel.consequence` | Your plan ends on {date}. After that you are in Limited mode: returns, payments and export keep working. Nothing is deleted. | `ConfirmDangerous` body | 160 | `date` |
| `sub.cancel.reason.tooExpensive` | Too expensive | Radio | 30 | — |
| `sub.cancel.reason.notUsing` | We are not using it enough | Radio | 40 | — |
| `sub.cancel.reason.missingFeature` | Missing a feature we need | Radio | 40 | — |
| `sub.cancel.reason.switching` | Moving to another tool | Radio | 30 | — |
| `sub.cancel.reason.closing` | Closing or pausing the business | Radio | 40 | — |
| `sub.cancel.reason.other` | Other | Radio | 16 | — |
| `sub.cancel.note` | Note (optional, 140 characters). Nobody answers notes in the app. | Helper under the field | 80 | — |
| `sub.cancel.trialReason` | Your trial ends by itself. Nothing to cancel. | Disabled reason | 60 | — |
| `sub.takeout.title` | Download your data | Action label, every state | 24 | — |
| `sub.takeout.body` | You can download your assets, customers, rentals and payments at any time, on any plan. | Helper | 100 | — |
| `sub.offer.label` | Founding offer | Badge text | 20 | — |
| `sub.offer.terms` | {percent}% off for {months} months, price locked for {lockMonths} months. {seats, plural, one {# seat left} other {# seats left}}. | Offer line | 120 | `percent`, `months`, `lockMonths`, `seats` |
| `sub.invoices.empty` | No invoices yet. Your first invoice appears here after you place an order. | Empty | 80 | — |
| `sub.invoices.noMatch` | No invoices match. | Filtered empty | 30 | — |
| `sub.referral.copied` | Code copied. | Toast | 20 | — |
| `sub.console.recorded` | Recorded. | Toast | 16 | — |
| `sub.console.empty` | Nothing waiting. | Empty | 20 | — |
| `sub.console.noMatch` | No matches. | Filtered empty | 20 | — |
| `sub.error.planRestricted` | New work is paused in Limited mode. Returns and payments still work. | `PLAN_RESTRICTED` | 80 | — |
| `sub.error.limitReached` | You have reached a limit on your plan. | `PLAN_LIMIT_REACHED` | 50 | — |
| `sub.error.featureUnavailable` | This is not in your plan. | `PLAN_FEATURE_UNAVAILABLE` | 40 | — |
| `sub.error.planNotAvailable` | This plan or add-on is not available. | `PLAN_NOT_AVAILABLE` | 50 | — |
| `sub.error.orderOpen` | You already have an order in progress. | `ORDER_ALREADY_OPEN` | 50 | — |
| `sub.error.seatsFull` | The founding offer is full. | `FOUNDING_SEATS_FULL` | 40 | — |
| `sub.error.termsNotAccepted` | Accept the refund terms to continue. | `OFFER_TERMS_NOT_ACCEPTED` | 50 | — |
| `sub.error.gstinInvalid` | This GSTIN is not valid. Check the 15 characters. | `GSTIN_INVALID` | 60 | — |
| `sub.error.invoiceTotals` | Taxable value plus tax must equal the total. | `INVOICE_TOTALS_MISMATCH` | 60 | — |
| `sub.error.invoiceDuplicate` | This invoice number is already recorded. | `INVOICE_NUMBER_DUPLICATE` | 50 | — |
| `sub.error.paymentDuplicate` | This payment reference is already recorded. | `PAYMENT_REFERENCE_DUPLICATE` | 50 | — |
| `sub.error.alreadyReversed` | This payment is already reversed. | `PAYMENT_ALREADY_REVERSED` | 50 | — |
| `sub.error.trialExtensionLimit` | The trial cannot be extended further. | `TRIAL_EXTENSION_LIMIT` | 50 | — |
| `sub.notice.trialEnding.subject` | Your Gearlivo trial ends in {days, plural, one {# day} other {# days}} | Email subject | 70 | `days` |
| `sub.notice.trialEnded.subject` | Your Gearlivo trial has ended | Email subject | 50 | — |
| `sub.notice.invoiceIssued.subject` | Invoice {number} for your Gearlivo plan | Email subject | 60 | `number` |
| `sub.notice.paymentReceived.subject` | We received your payment of {amount} | Email subject | 60 | `amount` |
| `sub.notice.paymentFailed.subject` | Your Gearlivo payment needs attention | Email subject | 50 | — |
| `sub.notice.limitNear.subject` | You are close to a plan limit | Email subject | 40 | — |
| `sub.notice.limitReached.subject` | You have reached a plan limit | Email subject | 40 | — |
| `sub.notice.planChanged.subject` | Your Gearlivo plan changed | Email subject | 40 | — |

Rules: sentence case; verified facts only; no string concatenation; plan for 40% text expansion (Hindi); notice bodies are built from typed fields (Appendix B) and each notice has an `en-IN` template before release (NTF-003).

### 6.6 Accessibility checklist

Applies to every screen S01 to S12 unless noted.

- [ ] Focus order is defined: banner, page heading, state, primary action, usage, secondary links, history.
- [ ] Every action is reachable by keyboard (web), including the interval switch, quantity, radio list and the cancel confirm.
- [ ] Accessible names: `aria-*` (web) / `accessibilityLabel` (mobile) on meters ("Active assets, 212 of 250, close to your limit"), badges and downloads.
- [ ] Status changes are announced in a polite live region (order state, plan state, saved, recorded).
- [ ] Touch targets ≥ 48dp (mobile: S01, S05, S09); ≥ 24px on web, 44px for primary actions.
- [ ] Colours come from tokens only; contrast passes.
- [ ] State is never shown by colour alone: every `StateBadge`, `UsageMeter` level and `PlanBanner` variant has an icon and text.
- [ ] Reduced motion is respected (meters do not animate).
- [ ] Text scales to 200% without clipping; `PlanCard` and `UpgradeSheet` hold at +40% length.
- [ ] Errors are associated with their fields (billing details, terms checkbox, cancel reason).
- [ ] Scanning has a manual alternative: not applicable, no scanning on these screens.
- [ ] A signature has a typed-name alternative: not applicable, no signature on these screens.

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| SUB-S01 | Centered column, history right | One column | One column | One column, usage stacked | n/a | Read-only list | Read-only list |
| SUB-S02 | Two cards side by side + table | Two cards + table | Cards stacked, table scrolls | Cards stacked, compare as list | n/a | n/a (web only) | n/a (web only) |
| SUB-S03 | Steps horizontal | Steps horizontal | Steps vertical | Steps vertical | n/a | n/a | n/a |
| SUB-S04 | Two columns | Two columns | One column | One column | n/a | n/a | n/a |
| SUB-S05 | Four meters in a row | Two by two | One column | One column | n/a | One column | One column |
| SUB-S06 | Full table | Full table | Table scrolls | Rows as cards | n/a | n/a | n/a |
| SUB-S07 | Form 480px | Form 480px | Full width | Full width | n/a | n/a | n/a |
| SUB-S08 | Centered 560px | Centered 560px | Full width | Full width | n/a | n/a | n/a |
| SUB-S09 | Dialog 480px | Dialog 480px | Dialog | Bottom sheet | n/a | Bottom sheet | Bottom sheet |
| SUB-S10 | Centered 560px | Centered | Full width | Full width | n/a | n/a | n/a |
| SUB-S11 | Two columns | Two columns | One column | One column | n/a | n/a | n/a |
| SUB-S12 | Tile grid | Tile grid | Two tiles per row | One per row | n/a | n/a | n/a |

### 6.8 Offline and permission variants

All commands are online-only. A read screen shows its last replicated status and a `StaleLabel`; money rows need a connection.

| Screen | Works offline? | Actions showing "Needs connection" | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| SUB-S01 | Partly: status line from the replica; money rows need a connection | Change plan, Cancel, Download data | full (web), read-only (mobile) | hidden | hidden | hidden |
| SUB-S02 | No | Review order | full | hidden | hidden | hidden |
| SUB-S03 | Read last state | Pay now, Cancel order, Download invoice | full | hidden | hidden | hidden |
| SUB-S04 | No | Review order | full | hidden | hidden | hidden |
| SUB-S05 | Read last snapshot | none | read-only | hidden | hidden | hidden |
| SUB-S06 | No | Download | full | hidden | hidden | hidden |
| SUB-S07 | Read last version | Save details | full | hidden | hidden | hidden |
| SUB-S08 | No | Cancel at period end, Download data | full | hidden | hidden | hidden |
| SUB-S09 | Reason text works; actions need a connection | See plans | full | hidden (sees the fixed line instead) | hidden (sees the fixed line) | hidden (sees the fixed line) |
| SUB-S10 | Copy works | none | full | hidden | hidden | hidden |
| SUB-S11 | No | All actions | n/a (platform operator only) | n/a | n/a | n/a |
| SUB-S12 | Read last view | none | n/a (platform operator only) | n/a | n/a | n/a |

### 6.9 Instrumentation (optional)

Events for `product-telemetry` (BIZ-17). No personal data: plan codes, limit keys and reason codes only. Demo orgs are excluded.

| Event | Fields | Why |
|---|---|---|
| `plan_viewed` | screen | Is the plan page found |
| `upgrade_sheet_shown` / `_dismissed` | `limit_key` or `state`, entry point | Where the gate bites; "Not now" rate |
| `plan_order_requested` | plan code, interval, offer yes/no | Trial-to-paid funnel |
| `plan_order_state_changed` | from, to | Time from request to paid |
| `trial_ended_unpaid` | days since start | Trial to paid (G2) |
| `cancel_reason_selected` | reason code | Churn reasons (only feedback loop under "no calls") |
| `limit_crossed` | `limit_key`, level | Which limits drive upgrades |

## 7. Acceptance tests

Fake clock and a fixed timezone (`Asia/Kolkata`) in all date tests. Money in integer paise.

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| SBT-001 | integration | **Given** catalogue v1 and a Starter subscriber **when** the operator publishes v2 with a new Starter price, and an order names a hidden plan `advanced` **then** v1 rows are unchanged, the subscriber keeps v1 until renewal, the hidden order gets `PLAN_NOT_AVAILABLE`, and a static check finds no price, limit or GST constant in source. | SUB-001 |
| SBT-002 | unit | **Given** a price of 149900 paise and rate 1800 **when** a plan card, order review and invoice preview render **then** each shows "₹1,499" with "+ 18% GST", and none shows an inclusive amount alone. | SUB-002 |
| SBT-003 | integration | **Given** a Setup Pack order **when** it is applied **then** two child lines exist; limits, features and `plan_state` are unchanged; only the platform operator can set fulfilment; an owner attempting it gets `FORBIDDEN`. | SUB-003 |
| SBT-004 | integration | **Given** `org.create` for a real org and for a demo org **when** both run **then** the real org has a `trial` ending 30 days later and a `trial_started` event, the demo org has no subscription, and a second trial start on the real org is refused. | SUB-004 |
| SBT-005 | integration | **Given** signup with source `tool:t1_labels` (amended 2026-12-01, integration: MKT's list), then with `a@b.in` as a source **when** each org is created **then** the first stores the code, the second stores `unknown` and succeeds, and no email appears in the stored source. | SUB-005 |
| SBT-006 | integration | **Given** a trial org with 999 assets **when** two assets are added **then** the 1,000th succeeds, the 1,001st gets `PLAN_LIMIT_REACHED`, and a vendor link can still be issued. | SUB-006 |
| SBT-007 | integration | **Given** a trial ending 2026-11-30 and org timezone Asia/Kolkata **when** the clock passes 2026-12-01 00:00 and the sweep runs twice **then** the org is `custody_safe` with `trial_ended`, one event and one `trial_ended` notice exist, and every record is intact; changing the timezone does not move the date. | SUB-007 |
| SBT-008 | integration | **Given** a `custody_safe` org after a trial **when** the operator extends 7 days with reason `setup_delay` **then** it returns to `trial`; an extension past the 30-day total gets `TRIAL_EXTENSION_LIMIT`; an owner calling it gets `FORBIDDEN`. | SUB-008 |
| SBT-009 | unit | **Given** the §4.3.1 table **when** every (state, trigger) pair is tried **then** only T1 to T13 succeed, all others return `INVALID_TRANSITION`, and each success appends an event with before, after, actor kind and reason. | SUB-009 |
| SBT-010 | e2e-web | **Given** an org in `custody_safe` with units out and one open deposit **when** the test runs every registered command not on the §5.2 allow-list (generated from the registry): return, collect, inspect, mark ready, `payment.record`, `deposit.release`, charge approval, extension, `rental.cancel`, evidence upload, link acknowledgement, `export.request` **then** each succeeds, and no tenant row is deleted, hidden or changed by any sweep. | SUB-010 |
| SBT-011 | integration | **Given** a `custody_safe` org **when** the five gated commands run **then** each returns `402 PLAN_RESTRICTED` with the reason; **given** `past_due`, `trial` and `active` **then** the same five succeed. | SUB-011 |
| SBT-012 | integration | **Given** a handover queued offline while the org is `active` **when** the org turns `custody_safe` and the device syncs **then** the command is accepted once; and a registry lint fails when `plan_gate` is set on an `offline-capable` command. | SUB-012 |
| SBT-013 | unit | **Given** a plan, add-ons and an override **when** the limit function is called by enforcement, the usage view and the banner (spied) **then** all three call the same function and agree; the override wins while active and expires on its end date. | SUB-013 |
| SBT-014 | integration | **Given** a Starter org at 249 of 250 assets **when** two `asset.create` commands run in parallel **then** exactly one succeeds and the other gets `PLAN_LIMIT_REACHED` with `used: 250`, `limit: 250`. | SUB-014 |
| SBT-015 | integration | **Given** retired, lost and voided units, 2 members and 1 pending invite, and a demo org **when** usage is counted **then** retired, lost and voided are excluded, users = 3, and the demo org is excluded from all counts. | SUB-015 |
| SBT-016 | integration | **Given** a Starter org **when** assets reach 200 of 250 **then** the key is `near` and one `plan_limit_near` is queued; at 250 it is `reached`, new adds fail and returns still work; **given** a downgrade from Growth with 400 assets **then** all 400 remain, adds fail, and nothing is removed. | SUB-016 |
| SBT-017 | integration | **Given** 100 free asset slots **when** a 400-row import is validated and committed **then** validation shows the projected total, the commit returns `PLAN_LIMIT_REACHED`, and zero rows exist; after an upgrade the commit succeeds; `import.revert` works in every state. | SUB-017 |
| SBT-018 | integration | **Given** a Starter org with one open vendor assignment **when** a new vendor link is issued **then** `PLAN_FEATURE_UNAVAILABLE` names `vendor_links`; the existing link still works; a Growth org can issue. | SUB-018 |
| SBT-019 | integration | **Given** Starter (ceiling 100) **when** `ai.settings.update` sets 300 **then** `VALIDATION_FAILED`; at 100 runs AI stops with `AI_QUOTA_REACHED` and the manual action path works; at 100% storage an evidence upload still succeeds and an owner notice is queued. | SUB-019 |
| SBT-020 | integration | **Given** orgs A and B **when** a device of a `warehouse` user in A syncs **then** it holds A's `org_plan_status` only, with no amounts, invoices or payments, and a sync-rule leak test against B returns nothing. | SUB-020 |
| SBT-021 | integration | **Given** an owner **when** `plan.order.request` runs twice with the same `command_id`, then with a new one **then** one order exists, the second distinct request gets `ORDER_ALREADY_OPEN`; cancelling a `requested` order works, cancelling an `applied` one gets `INVALID_TRANSITION`; an unpaid order expires on the expiry day; a downgrade goes `requested` → `scheduled`; the operator can create an order for the org. | SUB-021 |
| SBT-022 | integration | **Given** an order **when** the operator records an invoice with taxable 1000000, tax 180000, total 1180001 **then** `INVOICE_TOTALS_MISMATCH`; a duplicate number gets `INVOICE_NUMBER_DUPLICATE`; a correct one moves the order to `invoiced`, snapshots billing details and queues `plan_invoice_issued`. | SUB-022 |
| SBT-023 | integration | **Given** an invoiced order of ₹1,768.82 **when** a NEFT payment of ₹1,000 with UTR X is recorded, then the same UTR X again with a new `command_id`, then ₹2,000 **then** the first leaves it `invoiced`, the second gets `PAYMENT_REFERENCE_DUPLICATE` and adds nothing, the third gets `VALIDATION_FAILED`. | SUB-023 |
| SBT-024 | integration | **Given** (a) an order placed on trial day 10, (b) a `custody_safe` org, (c) an `active` renewal **when** each is paid **then** (a) starts at the trial end date, (b) is `active` at once from the payment date, (c) continues from the old period end; each queues one `payment_received`. | SUB-024 |
| SBT-025 | integration | **Given** an applied payment **when** it is reversed as `bounced` **then** a reversal entry exists, the original is untouched, the org is `past_due` with grace starting that day; a second reversal gets `PAYMENT_ALREADY_REVERSED`. | SUB-025 |
| SBT-026 | integration | **Given** the schema and the endpoints **when** inspected **then** `plan_payment`, `plan_order` and invoice tables have no key to rentals, customers or recipients, and no endpoint accepts a payment for an operator's customer. Also *verified by review* against D-12. | SUB-026 |
| SBT-027 | integration (**v1.x**) | **Given** online checkout enabled **when** an owner calls `checkout.start` for an unpaid invoice **then** a `checkout_session` is `open` and a hosted URL is returned; no card or bank field exists in any request or table; a non-owner gets `FORBIDDEN`. | SUB-027 |
| SBT-028 | integration (**v1.x**) | **Given** a session **when** a webhook arrives with a bad signature, a valid one twice, one with the wrong amount, a browser return with no webhook, and a declined event **then** respectively: nothing; one payment; `needs_review` with no entitlement; no entitlement; a `payment_failed` notice (reason `declined`) with the invoice still payable. | SUB-028 |
| SBT-029 | unit | **Given** GSTIN `36AAAAA0000A1Z5` (shape only), a 14-character one, and one with state code 99 **when** billing details are saved **then** the first passes, the others give `GSTIN_INVALID`; an empty GSTIN saves as "not provided"; a new version is created and an old invoice snapshot is unchanged. | SUB-029 |
| SBT-030 | integration | **Given** a recorded invoice **when** an UPDATE or DELETE runs on it **then** the database refuses; a credit note referencing it is accepted; (type, number) stays unique. | SUB-030 |
| SBT-031 | integration (**v1.x**) | **Given** system issuing **when** 50 invoices are issued concurrently across 31 March to 1 April **then** each series per type is gapless within its financial year; an intra-state invoice splits CGST and SGST and an inter-state one uses IGST at the catalogue rate. | SUB-031 |
| SBT-032 | integration | **Given** orgs A and B **when** the owner of A lists and downloads invoices, `operations` tries, and A's owner requests B's invoice id **then** the owner sees only A's; `operations` gets `FORBIDDEN`; B's id gets `404 NOT_FOUND`. | SUB-032 |
| SBT-033 | integration | **Given** period end 2026-12-13 **when** the clock reaches 2026-12-03 and the job runs twice **then** one `requested` renewal order exists; with `cancel_scheduled` none is created. | SUB-033 |
| SBT-034 | integration | **Given** an unpaid renewal **when** the period ends **then** `past_due` with full function and a `payment_failed` (overdue) notice; day 3 and day 6 notices follow; day 7 gives `custody_safe` (`payment_overdue`); a payment on day 3 returns `active`. | SUB-034 |
| SBT-035 | integration | **Given** Starter ₹1,499, 30-day period, 10 days unused **when** the owner orders Growth **then** the suggested credit is 49,966 paise (floor); **when** the owner orders Starter from Growth **then** the order is `scheduled` for period end, the over-limit keys are listed before confirming, it can be withdrawn, and no refund is suggested. | SUB-035 |
| SBT-036 | integration | **Given** an active org **when** cancel is scheduled with reason `not_using` and a 140-character note **then** it keeps the plan until period end, then becomes `custody_safe` (`cancelled`); a 141-character note or an unlisted reason gives `VALIDATION_FAILED`; no notice is sent for the note; withdraw works before the end; cancel during a trial gives `INVALID_TRANSITION`. | SUB-036 |
| SBT-037 | e2e-web | **Given** orgs in `trial`, `custody_safe` and cancelled states **when** the owner opens "Download your data" **then** the workspace export bundle (amended 2026-12-01, integration) is requested and ready in each state; the closure entry points to the privacy flow, and no plan state starts a deletion. | SUB-037 |
| SBT-038 | integration | **Given** an offer with 2 seats, 3 parallel orders **when** all run **then** two succeed and one gets `FOUNDING_SEATS_FULL`; cancelling one frees a seat; an order without the terms version gets `OFFER_TERMS_NOT_ACCEPTED`; a Setup Pack line gets no discount; after the catalogue price changes, a founding org still pays its locked price within 24 months. | SUB-038 |
| SBT-039 | unit | **Given** an annual Starter founding prepay of 1,124,250 paise **when** recognised **then** 6 months are 93,688 and 6 are 93,687 (sum equals the payment); MRR for the org is 93,688 for months 1 to 6 and 93,687 for months 7 to 12; a monthly line counts in full; one-offs, trial and complimentary count zero. | SUB-039 |
| SBT-040 | integration | **Given** a founding annual org in month 3 **when** the clock is before and after `launch_guarantee_date` with no launch recorded **then** no refund is suggested before; after it, 9 of 12 months of the discounted price is suggested, the operator confirms a `refund` reversal, and the org moves to `custody_safe` (`cancelled`). | SUB-040 |
| SBT-041 | integration | **Given** Starter (3 users) **when** an extra-user add-on with quantity 2 is applied **then** the limit is 5; the 6th member invite gets `PLAN_LIMIT_REACHED`; removal at renewal returns the limit to 3. | SUB-041 |
| SBT-042 | integration (**v1.x**) | **Given** Starter and Growth orgs **when** an AI pack and an assets pack are ordered **then** the AI ceiling rises by 500 for both, the assets pack is accepted on Growth and gets `PLAN_NOT_AVAILABLE` on Starter, and the AI counter is shared with AIC-020. | SUB-042 |
| SBT-043 | integration | **Given** each of the eight events **when** the scanner runs twice **then** one email per event goes to org owners only (not `operations`, `warehouse`, `technician`), from Gearlivo's sender, with typed fields only and no promotional text; a payment reversed before send gives `suppressed: fact_changed`. | SUB-043 |
| SBT-044 | integration | **Given** 249 of 250 assets, 2 of 3 users, 18 AI runs **when** the usage view loads and an add is attempted **then** the view shows 249 of 250 and the add that follows succeeds then fails exactly where the view says; the AI run count equals the AIC-020 counter; "as of" is shown. | SUB-044 |
| SBT-045 | integration (**v1.x**) | **Given** org A with a referral code **when** org B signs up with it, B tries to change it, and A's owner uses their own code on a new org **then** the attribution is stored once and never changes, the self-referral is refused, and one free month is credited to each side when B's first invoice is paid; no email or message is sent. | SUB-045 |
| SBT-046 | integration (**v1.x**) | **Given** a partner at 20% **when** the referred org pays 12 monthly invoices with a 25% discount, then a 13th, then a refund **then** accruals use the net taxable value for months 1 to 12 only, none in month 13, the refund creates a reversal, a payout entry is recorded manually, and the partner has no read path to tenant data. | SUB-046 |
| SBT-047 | integration | **Given** any command in §5.1 **when** it runs, including a denied one **then** an audit event with actor, time and before/after exists; a platform command without a reason code gets `VALIDATION_FAILED`; the org owner's history shows "Changed by Gearlivo" with the reason. | SUB-047 |
| SBT-048 | integration | **Given** payment, reversal, invoice, event and commission rows **when** an UPDATE or DELETE runs as the app role **then** each is refused by the database. | SUB-048 |
| SBT-049 | integration | **Given** orgs A and B **when** A's owner passes B's order, invoice or payment id, and the platform role tries to read B's rentals **then** the first returns `404 NOT_FOUND` and the second is denied; platform commands change billing tables only. | SUB-049 |
| SBT-050 | integration | **Given** the platform operator **when** `setPlan` runs without a reason or end date, then with both (complimentary 60 days) **then** the first gets `VALIDATION_FAILED`; the second sets `complimentary` with zero MRR; at day 61 with no paid plan the org is `custody_safe` (`complimentary_ended`); an override of 2 extra users ends on its date. | SUB-050 |
| SBT-051 | e2e-web | **Given** an owner and an operations user **when** the org is in each of `trial` (day 25), `custody_safe`, `past_due` and cancel-scheduled **then** the owner sees the right `PlanBanner` variant with icon and text on Home, one line below the greeting with a `secondary` action and no second primary on Home; operations sees no banner; the lint fails when `PlanBanner` is imported from a handover, return, deposit, evidence or link screen. | SUB-051 |
| SBT-052 | e2e-web | **Given** an owner **when** a gate is hit at new rental, invite dialog, import review and add asset **then** `UpgradeSheet` appears with "Not now"; it is absent from handover, return, inspection, deposit, evidence and link screens and from `ConfirmDangerous` (lint); a non-owner never sees it. | SUB-052 |
| SBT-053 | e2e-mobile | **Given** a `warehouse` user in `custody_safe` **when** they try to start work that is blocked **then** they see "Your workspace plan needs attention. Ask your owner." with no price, plan name or link; the same for `operations`; neither has a plan screen or route (`NOT_FOUND`). | SUB-053 |
| SBT-054 | e2e-web | **Given** an owner **when** S01 loads in each state **then** it shows plan, `StateBadge`, date, usage rows, how payment works, links, "Download your data", the scheduled change and the history including a "Changed by Gearlivo" line. | SUB-054 |
| SBT-055 | a11y | **Given** S01 to S10 **when** axe and keyboard walks run, with reduced motion and 200% text **then** there are no violations, focus order matches §6.6, status changes reach a polite live region, and every state has icon plus text. | SUB-055 |
| SBT-056 | visual | **Given** `PlanCard`, `UpgradeSheet` and `PlanBanner` in `hi-IN` and `en-XA` (+40%) **when** rendered **then** no text clips and no copy is concatenated. | SUB-055 |
| SBT-057 | e2e-web | **Given** an owner demoted to `operations` mid-session **when** they call `plan.order.request` and open `/settings/plan` **then** the command returns `FORBIDDEN` (audited) and the route returns `NOT_FOUND`. | SUB-047, SUB-053 |
| SBT-058 | e2e-web | **Given** the owner is offline **when** S01, S03 and S05 open **then** the status line comes from the replica, money rows show "Needs connection", Place order, Cancel and Download are disabled with the reason, and no queued command exists. | SUB-054, SUB-020 |
| SBT-059 | e2e-web | **Given** each screen S01 to S12 **when** driven through loading, empty, populated, stale, offline, pending, rejected, permission-hidden and disabled states **then** each shows the copy or behaviour in §6.4. | SUB-054 |
| SBT-060 | integration | **Given** a founder console session **when** the full v1 path runs (trial org → order → invoice recorded → UPI payment recorded → plan active → renewal order → overdue → grace → limited mode → payment → active) **then** it completes using only §5.1 commands with zero manual database changes. | SUB-021, SUB-022, SUB-023, SUB-024, SUB-033, SUB-034 |
| SBT-061 | e2e-web | **Given** an owner in each `PlanBanner` variant **when** Home loads **then** the banner is one line directly below the greeting, its action is `secondary`, Home still has exactly one primary (the top Needs you row or the first-run action), and a 200% text snapshot in `hi-IN` does not clip. (2026-10-30, design) | SUB-051 |
| SBT-062 | e2e-web | **Given** a trial organization whose first handover just completed **when** the receipt (GP-S12) shows **then** it carries no plan UI (the DS-052 denylist test passes); **when** the owner next opens Home **then** one soft card appears below the greeting with "See plans" (secondary, opening `UpgradeSheet`) and "Not now", and after either the card is gone on later visits with no server-side dismissal stored; **given** a non-owner, a paid plan or a second visit **then** it is not shown. (2026-10-30, design) | SUB-056, SUB-052, SUB-051 |
| SBT-063 | integration | (amended 2026-12-01, integration) **Given** a `custody_safe` org (`trial_ended`) **when** `rental.reserve` runs **then** `402 PLAN_RESTRICTED`; **when** `demo.create` and `member.acceptInvite` run **then** `403 ORG_LIFECYCLE_BLOCKED`; **given** the same org also suspended **then** `rental.reserve` returns `ORG_SUSPENDED`; **when** a payment is applied (T6) **then** the plan state is `active`, the abuse state is still `suspended`, and no `custody_safe_reason` value `suspended` exists in the schema. | SUB-011 |
| SBT-064 | integration | (amended 2026-12-01, integration) **Given** the operator **when** `platformTrial.extend` runs with a 141-character note **then** `VALIDATION_FAILED`; with a 140-character note it succeeds and the event has actor kind `operator`. **When** `setPlan` sets a running complimentary plan's end date to today **then** the org moves by T13 to `custody_safe` (`complimentary_ended`) at once. **Then** the registry has no `admin.org.extendTrial`, `setPlanState`, `grantComplimentary` or `clearComplimentary`, and an operator holding only `platform.org.manage` gets `FORBIDDEN` on `platformTrial.extend`. | SUB-008, SUB-047, SUB-050 |

Tests cover: the happy path and every failure path (SBT-001 to SBT-064); offline behaviour (SBT-012, SBT-058); a revoked permission (SBT-057); tenant isolation (SBT-020, SBT-032, SBT-049); the §5.2 scenarios #2 and #10 not being disturbed by billing state (SBT-010, SBT-012); the UI states from §6.4 (SBT-059).

Tools: Vitest, Testcontainers, Playwright (web), Maestro (mobile), axe (a11y).

## 8. Open questions

Founder decision 2026-12-18: the spec's stated default applies to every open row until changed.

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| SUB-OQ-01 | Trial length (Wave 7 D-2): 14 or 30 days? | **30 days, no card.** Held in the catalogue as data. Matches Kivotex (research S1) and fits one monthly rental cycle | Decided (D-2, H-31) (amended 2026-12-01, integration) |
| SUB-OQ-02 | Legal entity, GST registration and whether the first invoices carry GST (addendum D-3). Who issues the invoice, and with which SAC code and place-of-supply rule? A CA must confirm. Also short payments when a customer deducts TDS | **Register before the first sale if the CA says it is needed.** v1 invoices are issued from an accounting tool and recorded here. If not registered yet, record a `receipt` only. A short payment is recorded as partial and the founder settles it outside | |
| SUB-OQ-03 | Trial end (Wave 7 D-3): read-only or custody-safe? | **Custody-safe** (SUB-011). Returns, collections, payments, link pages and export keep working with no time limit | Decided (D-3, H-31) (amended 2026-12-01, integration) |
| SUB-OQ-04 | Starter asset cap (Wave 7 D-9): 150 or 250? | **250** in the seed catalogue, as test data. Changing it is a catalogue publish, not a release | Decided (D-9, H-31) (amended 2026-12-01, integration) |
| SUB-OQ-05 | An owner pays during the trial. Does the paid period start now or at the trial end? | **At the trial end**, so no trial days are lost. The plan shows "Starts {date}" | |
| SUB-OQ-06 | Payment gateway for v1.x checkout. The ADR is filed as [ADR-0020](../../architecture/adr/0020-payment-gateway.md) (Proposed) (amended 2026-12-01, integration). Criteria: hosted checkout, UPI + netbanking + card, signed webhooks with an event id, settles to Gearlivo's own account only, supports e-mandate later, fee known. Candidates, none evaluated: Razorpay, Cashfree, PayU, Stripe India | **Hosted checkout, one payment per period, no stored card.** Decide the provider after 5 paying orgs and after reading the providers' current docs. Until then v1 manual collection stands | Direction recorded (founder, 2026-12-01), still open until the CA or lawyer check: online payments planned for v1.x; ADR-0020 stays Proposed |
| SUB-OQ-07 | Auto-debit (UPI AutoPay, card e-mandate). The 2019 RBI rule (research S5) needed authentication at registration, a notice 24 hours before each debit and a ₹2,000 cap; later changes are unverified | **Not before 10 paying orgs, and not before the current RBI rules are read.** Renewal stays "pay the invoice" | |
| SUB-OQ-08 | Founding offer terms: seats, discount and what "price lock 24" means | **Cap 20 seats; 25% off for the first 12 months; the list price at purchase is locked for 24 months.** Offer closes when seats are gone or on a date set by the founder | |
| SUB-OQ-09 | Founding refund rule and date | **Pro-rata refund of unearned months if the product has not launched by about 10 weeks after the launch target, which is mid-January 2027, or is withdrawn.** Exact date to re-date (was 2027-03-15; amended 2026-12-03, founder, launch re-plan). The text is shown and the version accepted before the order (SUB-038). Founder to set the date | |
| SUB-OQ-10 | Grace length after a missed renewal | **7 days** with full function, then Limited mode. Data (`grace_days`) | |
| SUB-OQ-11 | Upgrade and downgrade money rule | **Upgrade now with a whole-day credit for the unused part; downgrade at period end with no refund.** Credit is a suggestion to the founder, who issues the real invoice | |
| SUB-OQ-12 | A lapsed org pays after a gap. Does the new period start at the payment date, and is the gap billed? | **Starts at the payment date; the gap is not billed** | |
| SUB-OQ-13 | In Limited mode, may an already-reserved rental still go to handover? | **Yes.** It is existing business with a customer waiting; only new reservations, drafts, assets, imports and invites are blocked | |
| SUB-OQ-14 | May owners opt out of billing notices? | **No for `trial_ended`, `payment_failed`, `plan_changed`, `payment_received`, `plan_invoice_issued`.** They are rare account notices. `trial_ending` and the two limit notices are sent once per event and need no preference screen in v1 | |
| SUB-OQ-15 | Evidence storage over 100%: block, or warn only? | **Warn only.** Never block evidence capture. The founder follows up outside the product. Revisit when storage cost shows up (cto-review §2.2) | |
| SUB-OQ-16 | Repeat trials by the same person | **No automatic block.** The console shows the count of orgs per owner email; the founder decides | |
| SUB-OQ-17 | How long can an org stay in Limited mode before closure? | **No automatic closure by billing.** After 90 days the founder may offer closure through the privacy flow; retention is decided by LGL (Kivotex reactivates within 90 days, research S1) | |
| SUB-OQ-18 | Is the Setup Pack cap (4 a month) enforced in the product? | **No.** The console shows "3 of 4"; the founder decides whether to accept more | |
| SUB-OQ-19 | Referral reward and partner commission rates (BIZ-36) | **One free month each side on the referred org's first paid invoice; partner 20% of the first 12 months' subscription, 10% on kits, ₹500 minimum payout, paid monthly after Gearlivo is paid.** TDS treatment to be confirmed by the CA | |
| SUB-OQ-20 | HTTP status for plan blocks: 402 or 403? | **402** for `PLAN_RESTRICTED`, `PLAN_LIMIT_REACHED` and `PLAN_FEATURE_UNAVAILABLE`, so clients and logs can tell a plan block from a permission denial (`403 FORBIDDEN`). No payment flow is implied | |
| SUB-OQ-21 | When does Advanced become visible? | **When 2 orgs pass 1,000 assets or 3 ask for L2** (business-model Q7). Until then the +500 assets pack on Growth | |
| SUB-OQ-22 | May `operations` see the Plan page read-only? | **No.** They see the fixed one-line reason only (SUB-053) | |
| SUB-OQ-23 | (amended 2026-12-01, integration) In Limited mode, workspace-and-team's Approved WSP-040 also blocks `member.acceptInvite` and `demo.create`, which this spec calls never plan-gated. Should a pending invite still be acceptable in Limited mode, so a new staff member can help with returns? | **Keep WSP-040 as Approved**: both blocked with `ORG_LIFECYCLE_BLOCKED` (SUB-011, §5.2). The owner and existing staff can still do every return. Founder to confirm | Decided (founder, 2026-12-01): proposed default |
| SUB-OQ-24 | (amended 2026-12-01, integration) One operator key for plan, trial and complimentary changes, or two? | **One key, `platform.billing.manage`** (SUB-047), on SUB's commands hosted in the ADM console; `platform.org.manage` keeps flag and suspend only. v1 has one operator, so the split costs nothing now and maps to `platform_support` (v1.x) having no plan rights. Founder to confirm (queue #86) | Decided (founder, 2026-12-01): proposed default (queue #86) |

## 9. Traceability

Every requirement has a test, or is marked *verified by review* / *verified by design review*. Every test proves at least one requirement. Every screen ID appears in §6.3, §6.4, §6.6, §6.7 and §6.8.

| Requirement | Tests |
|---|---|
| SUB-001 | SBT-001 |
| SUB-002 | SBT-002 |
| SUB-003 | SBT-003 |
| SUB-004 | SBT-004 |
| SUB-005 | SBT-005 |
| SUB-006 | SBT-006 |
| SUB-007 | SBT-007 |
| SUB-008 | SBT-008, SBT-064 |
| SUB-009 | SBT-009 |
| SUB-010 | SBT-010 |
| SUB-011 | SBT-011, SBT-063 |
| SUB-012 | SBT-012 |
| SUB-013 | SBT-013 |
| SUB-014 | SBT-014 |
| SUB-015 | SBT-015 |
| SUB-016 | SBT-016 |
| SUB-017 | SBT-017 |
| SUB-018 | SBT-018 |
| SUB-019 | SBT-019 |
| SUB-020 | SBT-020, SBT-058 |
| SUB-021 | SBT-021, SBT-060 |
| SUB-022 | SBT-022, SBT-060 |
| SUB-023 | SBT-023, SBT-060 |
| SUB-024 | SBT-024, SBT-060 |
| SUB-025 | SBT-025 |
| SUB-026 | SBT-026 (also *verified by review*) |
| SUB-027 | SBT-027 (v1.x) |
| SUB-028 | SBT-028 (v1.x) |
| SUB-029 | SBT-029 |
| SUB-030 | SBT-030 |
| SUB-031 | SBT-031 (v1.x) |
| SUB-032 | SBT-032 |
| SUB-033 | SBT-033, SBT-060 |
| SUB-034 | SBT-034, SBT-060 |
| SUB-035 | SBT-035 |
| SUB-036 | SBT-036 |
| SUB-037 | SBT-037 |
| SUB-038 | SBT-038 |
| SUB-039 | SBT-039 |
| SUB-040 | SBT-040 |
| SUB-041 | SBT-041 |
| SUB-042 | SBT-042 (v1.x) |
| SUB-043 | SBT-043 |
| SUB-044 | SBT-044 |
| SUB-045 | SBT-045 (v1.x) |
| SUB-046 | SBT-046 (v1.x) |
| SUB-047 | SBT-047, SBT-057, SBT-064 |
| SUB-048 | SBT-048 |
| SUB-049 | SBT-049 |
| SUB-050 | SBT-050, SBT-064 |
| SUB-051 | SBT-051, SBT-061 |
| SUB-052 | SBT-052, SBT-062 |
| SUB-053 | SBT-053, SBT-057 |
| SUB-054 | SBT-054, SBT-058, SBT-059 |
| SUB-055 | SBT-055, SBT-056 (*verified by design review* against §6.6) |
| SUB-056 | SBT-062 |

## Appendix A. Launch catalogue seed (hypotheses, excluding 18% GST)

This is the first data row set, not a constant. Prices are integer paise in the database; shown here in rupees. Source: [business-model §3](../../strategy/business-model.md), [launch-scope §5](../../strategy/launch-scope.md), Wave 7 decisions D-2, D-9. Advanced is `hidden` until its trigger (SUB-OQ-21).

| | Trial | Starter | Growth | Advanced (hidden) |
|---|---|---|---|---|
| Monthly / annual price | free, 30 days, no card | ₹1,499 / ₹14,990 | ₹3,999 (test ₹5,999) / ₹39,990 | ₹7,999 / ₹79,990 |
| `active_assets` | 1,000 | 250 (D-9 test; was 150) | 1,000 | 2,500 |
| `staff_users` | 10 | 3 | 10 | 25 |
| `ai_runs_month` | 100 | 100 | 500 | 1,500 |
| `storage_gb` | 5 | 25 | 150 | 500 |
| `vendor_links` | on | off | on | on |
| `ai_comparison` | off | off | on (when shipped) | on |
| `badge_removal` | off | off | add-on (v1.x) | on |

| Add-on or product | Price | Kind | Phase |
|---|---|---|---|
| `extra_user` | ₹199 a month each | recurring, raises `staff_users` | v1 |
| `ai_pack` (+500 runs) | ₹499 a month | recurring, raises `ai_runs_month` | v1.x |
| `storage_pack` (+100 GB) | ₹299 a month | recurring, raises `storage_gb` | v1.x |
| `assets_pack` (+500, Growth only) | ₹999 a month | recurring, raises `active_assets` | v1.x |
| `badge_removal` | ₹999 a month | recurring, flag | v1.x |
| `priority_support` | ₹1,999 a month | recurring, flag | v1.x |
| `setup_pack` ≤300 / ≤1,000 assets | ₹6,999 / ₹14,999 | one-off, two child lines | v1 |
| `concierge_import` ≤300 / ≤1,000 | ₹4,999 / ₹9,999 | one-off | v1 |
| `label_kit` 300 / 1,000 | ₹2,999 / ₹8,999 | one-off | v1 |

Founding offer (default): cap 20 seats, 25% off subscription lines for 12 months, price lock 24 months, annual prepay optional, order expiry 14 days, `launch_guarantee_date` to be set (SUB-OQ-09). Other data: `trial_length_days` 30, `trial_extension_total_days` 30, `grace_days` 7, `renewal_notice_days` 10, `gst_rate_bp` 1800.

## Appendix B. Notice catalogue (for notifications)

Recipients: members with role `owner` of the org. Channel: email. Sender: Gearlivo platform sender. Registered as platform notices in notifications Appendix A.2 (amended 2026-12-01, integration). Fields are typed; there is no free text. "Still true if" is re-checked before each send (NTF-006).

| `notice.type` | Trigger | Typed fields | Still true if |
|---|---|---|---|
| `trial_ending` | 7 and 2 days before `trial_ends_on` | org name, days left, end date | State is `trial` and no paid plan is scheduled |
| `trial_ended` | Entering `custody_safe` with `trial_ended` | org name, what still works (fixed code), end date | State is `custody_safe` |
| `plan_invoice_issued` | Invoice recorded | document number, total, due date, how-to-pay reference | The order is still `invoiced` |
| `payment_received` | Payment applied | amount, period dates, plan name | The payment is not reversed |
| `payment_failed` | Overdue at period end, grace day 3, one day before grace ends; v1.x declined payment | `reason` (`overdue` · `declined`), invoice number, grace end date | State is `past_due`, or the invoice is unpaid |
| `plan_limit_near` | Usage crosses 80% | `limit_key`, used, limit | Usage is still at 80% or more |
| `plan_limit_reached` | Usage reaches 100% | `limit_key`, used, limit | Usage is still at the limit |
| `plan_changed` | Any `plan_change.kind` event | `change_kind`, plan name, effective date | The event exists |
