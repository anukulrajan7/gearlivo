# PRD coverage

Every PRD requirement ID has **exactly one owning spec** (decision H-1). Other specs may *contribute* to an ID and list it as `PRD IDs contributed`.

- Generated from the PRD §4 tables on 2026-10-27. Keep in sync; the Wave 5 check fails on drift.
- **Wave 7 (2026-10-29):** section 3 lists the proposed addendum IDs (BIZ-01…37, RNT-13, FIN-11) with one owner each, pending founder decision D-13. The 110 PRD IDs in section 1 are untouched except that the Kind of RNT-10, RNT-11, FIN-06, FIN-07 and FIN-10 now reads "Outline content in a promoted spec", because recurring-billing-and-swaps and payments-and-tax-invoices are Draft full specs for their v1 slices.
- **Amended (integration):** 2026-12-01: BIZ-22 owner cell (OPS owns, ADM contributes), BIZ-33 header claim, state-map check accepts the `StateBadge` groups `metricStatus` and `approvalFlag`, and an open row on REL owning no PRD ID (§3.4). Founder decisions 2026-12-01: CFG-04 moves from asset-lifecycle-advanced to asset-catalog (queue #40); the REL row is decided as option (a).
- **Kind:** Full = P0 full spec. Outline = P1/P2 outline spec. Future full = full spec for a P1/P2 ID, written ahead (H-23). AI-09 (P2) is the one P2 ID owned by a full spec, because it was pulled forward ([guardrails §4](../product/scope-and-guardrails.md#4-video-evidence-and-ai-condition-comparison)).

## 1. Owner per PRD ID

| PRD ID | Phase | Requirement (short) | Owner spec | Prefix | Kind |
|---|---|---|---|---|---|
| FND-01 | P0 | Create company workspace with name, default currency, timezone and con… | [workspace-and-team](workspace-and-team/spec.md) | WSP | Full |
| FND-02 | P0 | Invite staff and set owner, operations, warehouse and technician roles. | [workspace-and-team](workspace-and-team/spec.md) | WSP | Full |
| FND-03 | P0 | Self-serve guided setup with sample data and progress checklist. | [onboarding-and-import](onboarding-and-import/spec.md) | ONB | Full |
| FND-04 | P0 | CSV import of assets and customers with preflight validation and dry r… | [onboarding-and-import](onboarding-and-import/spec.md) | ONB | Full |
| FND-05 | P0 | Search across assets, rentals, customers and actions. | [search-and-history](search-and-history/spec.md) | SRH | Full |
| FND-06 | P0 | Activity and change history for critical operational records. | [search-and-history](search-and-history/spec.md) | SRH | Full |
| FND-07 | P1 | Bulk export and workspace-level backup/export requests. | [data-export-and-integrations](data-export-and-integrations/spec.md) | DXI | Outline |
| FND-08 | P2 | Multiple branches with differentiated staff permissions. | [branches-and-stock-locations](branches-and-stock-locations/spec.md) | BRS | Outline |
| AST-01 | P0 | Item categories (laptop, desktop, monitor, accessory) and model specif… | [asset-catalog](asset-catalog/spec.md) | CAT | Full |
| AST-02 | P0 | Unique serialized asset units with business-readable IDs. | [asset-catalog](asset-catalog/spec.md) | CAT | Full |
| AST-03 | P0 | Asset lifecycle: available, reserved, out, returning, inspection, repa… | [asset-catalog](asset-catalog/spec.md) | CAT | Full |
| AST-04 | P0 | QR/barcode labels and scan-to-asset lookup. | [asset-catalog](asset-catalog/spec.md) | CAT | Full |
| AST-05 | P0 | Accessory checklist (charger, adapter, bag, monitor cable). | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| AST-06 | P0 | Current custodian and physical/business location. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| AST-07 | P0 | Asset photos, purchase/warranty metadata and condition grade. | [asset-catalog](asset-catalog/spec.md) | CAT | Full |
| AST-08 | P0 | Reserve availability based on dates, conflicts and readiness. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| AST-09 | P1 | Import/export label sheets and batch asset creation. | [asset-lifecycle-advanced](asset-lifecycle-advanced/spec.md) | ALA | Outline |
| AST-10 | P1 | Warranty expiration and preventive maintenance reminders. | [asset-lifecycle-advanced](asset-lifecycle-advanced/spec.md) | ALA | Outline |
| AST-11 | P2 | Warehouse/bin inventory and stock transfers. | [branches-and-stock-locations](branches-and-stock-locations/spec.md) | BRS | Outline |
| AST-12 | P2 | Depreciation and disposal workflows. | [asset-lifecycle-advanced](asset-lifecycle-advanced/spec.md) | ALA | Outline |
| CUS-01 | P0 | Organization customers with billing/contact information. | [customers](customers/spec.md) | CUR | Full |
| CUS-02 | P0 | Recipient/employee contacts and custody assignment. | [customers](customers/spec.md) | CUR | Full |
| CUS-03 | P0 | Contact channel preferences and verified contact changes. | [customers](customers/spec.md) | CUR | Full |
| CUS-04 | P0 | Customer-facing minimal rental / device page via secure link. | [secure-links](secure-links/spec.md) | LNK | Full |
| CUS-05 | P1 | Corporate client viewer for asset allocation and current rental list. | [corporate-client-access](corporate-client-access/spec.md) | CCA | Outline |
| CUS-06 | P2 | Approval hierarchy for large customer accounts. | [corporate-client-access](corporate-client-access/spec.md) | CCA | Outline |
| RNT-01 | P0 | Create quote or draft rental with dates, rate basis and selected devic… | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| RNT-02 | P0 | Convert draft to confirmed rental only when stock can be reserved. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| RNT-03 | P0 | Daily/weekly/monthly pricing policies with effective dates. | [rental-finance](rental-finance/spec.md) | RF | Full |
| RNT-04 | P0 | Record deposits and basic rental terms against the agreement. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| RNT-05 | P0 | Partial dispatch and partial return for multi-device rentals. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| RNT-06 | P0 | Extend, shorten or amend dates with pricing recalculation. | [extensions](extensions/spec.md) | EXN | Full |
| RNT-07 | P0 | Rental statuses: draft, reserved, active, partially returned, complete… | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| RNT-08 | P0 | Upcoming due-date and overdue return list. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| RNT-09 | P0 | Rental records, basic contract PDF, terms and acknowledgments. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| RNT-10 | P1 | Recurring billing schedule and prorated mid-term changes. | [recurring-billing-and-swaps](recurring-billing-and-swaps/spec.md) | RBS | Outline content in a promoted spec (Wave 7) |
| RNT-11 | P1 | Swap or upgrade/downshift with financial impact and audit. | [recurring-billing-and-swaps](recurring-billing-and-swaps/spec.md) | RBS | Outline content in a promoted spec (Wave 7) |
| RNT-12 | P2 | Public booking storefront and online checkout. | [booking-storefront](booking-storefront/spec.md) | BKS | Outline |
| ACT-01 | P0 | Start DELIVER, COLLECT, RETURN, INSPECT, REPAIR, REPLACE, EXTEND actio… | [smart-actions](smart-actions/spec.md) | SA | Full |
| ACT-02 | P0 | Action lifecycle: requested → proposed → approved → assigned → executi… | [smart-actions](smart-actions/spec.md) | SA | Full |
| ACT-03 | P0 | Assign to staff with clear responsibility and due time. | [smart-actions](smart-actions/spec.md) | SA | Full |
| ACT-04 | P0 | Approval checks for swap, fees, exceptional refunds and cancellations. | [smart-actions](smart-actions/spec.md) | SA | Full |
| ACT-05 | P0 | Action activity timeline and evidence attachments. | [smart-actions](smart-actions/spec.md) | SA | Full |
| ACT-06 | P0 | Suggested next actions on an asset/rental detail page. | [smart-actions](smart-actions/spec.md) | SA | Full |
| ACT-07 | P0 | Link vendor assignment to an action without building a separate ticket… | [vendors](vendors/spec.md) | VEN | Full |
| ACT-08 | P1 | Configurable business policy rules for timing, SLA and escalation. | [policies-templates-and-custom-roles](policies-templates-and-custom-roles/spec.md) | PTR | Outline |
| ACT-09 | P1 | Action templates per equipment type. | [policies-templates-and-custom-roles](policies-templates-and-custom-roles/spec.md) | PTR | Outline |
| ACT-10 | P2 | Cross-action automation chains with rollback/compensation. | [policies-templates-and-custom-roles](policies-templates-and-custom-roles/spec.md) | PTR | Outline |
| HND-01 | P0 | Outbound scan of device and required accessories. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| HND-02 | P0 | Condition checklist and optional photo/video attachments at dispatch. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| HND-03 | P0 | Recipient acknowledgment, signer identity and timestamp. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| HND-04 | P0 | Inbound scan, actual return date and accessory reconciliation. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| HND-05 | P0 | Damage/condition findings require manual review. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| HND-06 | P0 | Quarantine until ready-for-rent inspection passes. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| HND-07 | P1 | Courier or delivery-partner evidence and pickup appointment coordinati… | [courier-and-bulk-handover](courier-and-bulk-handover/spec.md) | CBH | Outline |
| HND-08 | P2 | Bulk handover for large corporate batches. | [courier-and-bulk-handover](courier-and-bulk-handover/spec.md) | CBH | Outline |
| SRV-01 | P0 | Report issue through QR/secure link with guided category, text and pho… | [service-and-replacement](service-and-replacement/spec.md) | SVC | Full |
| SRV-02 | P0 | Operator can record fault and choose repair or replacement action. | [service-and-replacement](service-and-replacement/spec.md) | SVC | Full |
| SRV-03 | P0 | Move affected asset out of rentable pool when appropriate. | [service-and-replacement](service-and-replacement/spec.md) | SVC | Full |
| SRV-04 | P0 | Record diagnostic notes, parts/labor costs and completion result. | [service-and-replacement](service-and-replacement/spec.md) | SVC | Full |
| SRV-05 | P0 | Reserve replacement/loaner only with approval and availability. | [service-and-replacement](service-and-replacement/spec.md) | SVC | Full |
| SRV-06 | P0 | Swap custody: old unit returned, new unit acknowledged. | [service-and-replacement](service-and-replacement/spec.md) | SVC | Full |
| SRV-07 | P1 | Recurring problem and device-failure insights. | [insights-and-analytics](insights-and-analytics/spec.md) | INS | Outline |
| SRV-08 | P2 | Warranty repair integrations / parts inventory. | [parts-and-purchasing](parts-and-purchasing/spec.md) | PPU | Outline |
| VND-01 | P0 | Vendor directory with trade, contact, notes and active status. | [vendors](vendors/spec.md) | VEN | Full |
| VND-02 | P0 | Create vendor assignment referencing an approved Smart Action. | [vendors](vendors/spec.md) | VEN | Full |
| VND-03 | P0 | One-time vendor link to accept, decline, update or provide proof. | [vendors](vendors/spec.md) | VEN | Full |
| VND-04 | P0 | Capture promised date, actual completion and cost. | [vendors](vendors/spec.md) | VEN | Full |
| VND-05 | P0 | Internal verification of vendor work before action completion. | [vendors](vendors/spec.md) | VEN | Full |
| VND-06 | P1 | Automated overdue vendor reminders and follow-up history. | [reminders-and-channels](reminders-and-channels/spec.md) | RCH | Outline |
| VND-07 | P1 | Vendor scorecard: on-time completion, repeat repair, average cost. | [insights-and-analytics](insights-and-analytics/spec.md) | INS | Outline |
| VND-08 | P2 | Purchase orders, negotiated rates and vendor payable integration. | [parts-and-purchasing](parts-and-purchasing/spec.md) | PPU | Outline |
| FIN-01 | P0 | Store rental rates, deposits and manual payment status. | [rental-finance](rental-finance/spec.md) | RF | Full |
| FIN-02 | P0 | Charge preview for extensions, late returns and services. | [rental-finance](rental-finance/spec.md) | RF | Full |
| FIN-03 | P0 | Deposit held/released/adjusted with reason and approver. | [rental-golden-path](rental-golden-path/spec.md) | GP | Full |
| FIN-04 | P0 | Draft basic bill/invoice record and PDF export with configurable field… | [rental-finance](rental-finance/spec.md) | RF | Full |
| FIN-05 | P0 | Track customer receivables and payment references. | [rental-finance](rental-finance/spec.md) | RF | Full |
| FIN-06 | P1 | Recurring charges and proration for swaps/partial periods. | [recurring-billing-and-swaps](recurring-billing-and-swaps/spec.md) | RBS | Outline content in a promoted spec (Wave 7) |
| FIN-07 | P1 | Payment gateway/payment link integration. | [payments-and-tax-invoices](payments-and-tax-invoices/spec.md) | PTI | Outline content in a promoted spec (Wave 7) |
| FIN-08 | P1 | Exports/integration for Tally/Zoho/accounting tools. | [data-export-and-integrations](data-export-and-integrations/spec.md) | DXI | Outline |
| FIN-09 | P2 | Cost and profitability by asset cohort. | [insights-and-analytics](insights-and-analytics/spec.md) | INS | Outline |
| FIN-10 | P2 | Formal tax compliant invoice issuing and credit notes. | [payments-and-tax-invoices](payments-and-tax-invoices/spec.md) | PTI | Outline content in a promoted spec (Wave 7) |
| COM-01 | P0 | Transactional status alerts for renewals, returns and action changes. | [notifications](notifications/spec.md) | NTF | Full |
| COM-02 | P0 | Notification preferences and business contact configuration. | [notifications](notifications/spec.md) | NTF | Full |
| COM-03 | P0 | Communications log linked to the rental/action. | [notifications](notifications/spec.md) | NTF | Full |
| COM-04 | P0 | Manual retry/escalation after failed delivery. | [notifications](notifications/spec.md) | NTF | Full |
| COM-05 | P1 | Scheduled reminders for pickup, invoice due and vendor delays. | [reminders-and-channels](reminders-and-channels/spec.md) | RCH | Outline |
| COM-06 | P1 | Template editor for owner-approved notices. | [reminders-and-channels](reminders-and-channels/spec.md) | RCH | Outline |
| COM-07 | P1 | Approved messaging channel integration. | [reminders-and-channels](reminders-and-channels/spec.md) | RCH | Outline |
| COM-08 | P2 | Two-way conversational status sync from external channels. | [rental-messaging](rental-messaging/spec.md) | MSG | Future full (IP-gated, H-23) |
| AI-01 | P0 | Extract structured intent from customer text for repair, replacement, … | [ai-intake](ai-intake/spec.md) | ITK | Full |
| AI-02 | P0 | Suggest relevant asset/action using authorized context. | [ai-intake](ai-intake/spec.md) | ITK | Full |
| AI-03 | P0 | Produce concise operator summary and suggested next step. | [ai-intake](ai-intake/spec.md) | ITK | Full |
| AI-04 | P0 | Clear fallback to manual action creation. | [ai-intake](ai-intake/spec.md) | ITK | Full |
| AI-05 | P1 | Voice-note transcription and Hindi/English normalization. | [ai-assistants-advanced](ai-assistants-advanced/spec.md) | AAD | Outline |
| AI-06 | P1 | Extract contract/serial/date fields from submitted documents. | [ai-assistants-advanced](ai-assistants-advanced/spec.md) | AAD | Outline |
| AI-07 | P1 | Inbound AI phone receptionist limited to intake and FAQs. | [ai-voice-receptionist](ai-voice-receptionist/spec.md) | AVR | Future full (IP-gated, H-23) |
| AI-08 | P1 | Draft approved outbound reminders or appointment confirmations. | [reminders-and-channels](reminders-and-channels/spec.md) | RCH | Outline |
| AI-09 | P2 | Photo-assisted damage anomaly flagging for inspection. | [evidence-video-ai](evidence-video-ai/spec.md) | EVD | Full |
| AI-10 | P2 | Recommendation of next-best actions from patterns. | [ai-assistants-advanced](ai-assistants-advanced/spec.md) | AAD | Outline |
| RPT-01 | P0 | Home dashboard: available, rented, reserved, overdue, in-repair counts. | [home-and-reports](home-and-reports/spec.md) | HOM | Full |
| RPT-02 | P0 | Due returns, pending approvals and failed action alerts. | [home-and-reports](home-and-reports/spec.md) | HOM | Full |
| RPT-03 | P0 | Operational export by customer, asset and rental date range. | [home-and-reports](home-and-reports/spec.md) | HOM | Full |
| RPT-04 | P1 | Fleet utilization by unit and model. | [insights-and-analytics](insights-and-analytics/spec.md) | INS | Outline |
| RPT-05 | P1 | Repair turnaround and service vendor performance. | [insights-and-analytics](insights-and-analytics/spec.md) | INS | Outline |
| RPT-06 | P1 | Rental overdue value and aged receivables. | [insights-and-analytics](insights-and-analytics/spec.md) | INS | Outline |
| CFG-01 | P0 | Organization timezone, calendar, working-hour and approval settings. | [workspace-and-team](workspace-and-team/spec.md) | WSP | Full |
| CFG-02 | P1 | Custom checklists, business policies and per-role visibility. | [policies-templates-and-custom-roles](policies-templates-and-custom-roles/spec.md) | PTR | Outline |
| CFG-03 | P2 | Integration API/webhook and third-party connectors. | [data-export-and-integrations](data-export-and-integrations/spec.md) | DXI | Outline |
| CFG-04 | P2 | Additional equipment categories: camera, AV and tools. | [asset-catalog](asset-catalog/spec.md) | CAT | Full (P2: no requirements yet; written when a non-IT category is requested) |

**Totals:** 110 IDs · P0 = 68 (all owned by full specs) · P1/P2 = 42: 39 in outlines, 1 in EVD (AI-09), and 2 in future full specs (COM-08 → rental-messaging, AI-07 → ai-voice-receptionist; IP-gated per H-23).

## 2. PRD §5.2 scenario owners

| # | Scenario | Owner spec (test) | Also tested in |
|---|---|---|---|
| 1 | Two staff reserve same device | rental-golden-path (GPT-004) | — |
| 2 | Offline handover submitted twice | commands-and-sync (CMT-012) | rental-golden-path (handover-level test, Wave 2) |
| 3 | Wrong serial scanned on pickup | rental-golden-path (GPT-009, GPT-021) | evidence-video-ai (AIT-003), asset-catalog (manual fallback) |
| 4 | Customer returns laptop without charger | rental-golden-path (GPT-022) | — |
| 5 | Fault discovered during active rental | service-and-replacement | smart-actions, asset-catalog |
| 6 | Replacement dispatched, faulty unit not collected | service-and-replacement | home-and-reports, notifications |
| 7 | Repair vendor marks complete but inspection fails | vendors | smart-actions |
| 8 | AI extracts wrong serial/date from photo | ai-intake | evidence-video-ai |
| 9 | Rent extended while unit reserved for next renter | extensions | — |
| 10 | Deposit refund attempt repeated | rental-golden-path (GPT-031) | rental-finance (payment retry) |
| 11 | Vendor link forwarded to third party | secure-links | vendors, rental-golden-path (GPT-017) |
| 12 | Customer contact data amended mid-rental | customers | notifications |

## 3. PRD addendum IDs (adopted 2026-10-30, D-13 / H-31)

**In force since 2026-10-30.** The founder adopted the addendum (H-31), so these IDs now count: **149 IDs in total**, each with exactly one owner. The PRD file itself stays read-only; this section and [prd-addendum-proposal](../strategy/prd-addendum-proposal.md) are the record. The text below is kept as written before adoption.

**Before adoption (historical):** not in force. [`docs/product/`](../product/) is read-only, and the IDs below come from [prd-addendum-proposal](../strategy/prd-addendum-proposal.md) (BIZ-01…24, RNT-13, FIN-11) and [business-model §4.1](../strategy/business-model.md) (BIZ-25…37). They count toward the section 1 totals only if the founder adopts the addendum (decision D-13, [WAVE-7-DECISIONS](../strategy/WAVE-7-DECISIONS.md)). If adopted, the total becomes 110 + 37 BIZ + RNT-13 + FIN-11 = **149 IDs**. AI-09 moves to P1 by the same decision; its owner (evidence-video-ai) does not change. B1 applies to every BIZ ID.

Each ID has exactly one proposed owner. "Header claims it?" compares that owner with the `PRD IDs owned` line of the spec.

| ID | Phase | Requirement (short) | Proposed owner spec | Prefix | Kind | Header claims it? | Contributed by |
|---|---|---|---|---|---|---|---|
| BIZ-01 | P0 | Public marketing site: value pages for the PRD §7.2 search topics, pricing page, trust… | [marketing-site-and-free-tools](marketing-site-and-free-tools/spec.md) | MKT | Full (new, Wave 7) | yes | plans-and-subscription, privacy-terms-and-data-lifecycle |
| BIZ-02 | P0 | Public interactive walkthrough of rent → swap → return on fictional data, no login | [marketing-site-and-free-tools](marketing-site-and-free-tools/spec.md) | MKT | Full (new, Wave 7) | yes | product-telemetry |
| BIZ-03 | P0 | Free QR asset label generator | [marketing-site-and-free-tools](marketing-site-and-free-tools/spec.md) | MKT | Full (new, Wave 7) | yes | — |
| BIZ-04 | P0 | Free importable inventory sheet (PRD §7.2 lead magnet) | [marketing-site-and-free-tools](marketing-site-and-free-tools/spec.md) | MKT | Full (new, Wave 7) | yes | — |
| BIZ-05 | P0 | Free rental quote calculator with PDF quote | [marketing-site-and-free-tools](marketing-site-and-free-tools/spec.md) | MKT | Full (new, Wave 7) | yes | product-telemetry |
| BIZ-06 | P1 | Free fleet ROI / payback calculator | [marketing-site-and-free-tools](marketing-site-and-free-tools/spec.md) | MKT | Full (new, Wave 7) | yes | — |
| BIZ-07 | P1 | Free printable handover and return condition checklist per category | [marketing-site-and-free-tools](marketing-site-and-free-tools/spec.md) | MKT | Full (new, Wave 7) | yes | — |
| BIZ-08 | P1 | Free B2B laptop rental agreement template | [marketing-site-and-free-tools](marketing-site-and-free-tools/spec.md) | MKT | Full (new, Wave 7) | yes | — |
| BIZ-09 | P0 | Self-serve signup starts a trial and records the signup source (campaign, free tool use… | [plans-and-subscription](plans-and-subscription/spec.md) | SUB | Full (new, Wave 7) | yes | marketing-site-and-free-tools, product-telemetry, workspace-and-team |
| BIZ-10 | P0 | Trial lifecycle: length, banner with days left, expiry to read-only with export, founde… | [plans-and-subscription](plans-and-subscription/spec.md) | SUB | Full (new, Wave 7) | yes | platform-admin-and-support, privacy-terms-and-data-lifecycle, workspace-and-team |
| BIZ-11 | P0 | Plan catalogue and entitlements: asset and user limits, feature gates, quotas; 80% warn… | [plans-and-subscription](plans-and-subscription/spec.md) | SUB | Full (new, Wave 7) | yes | platform-admin-and-support |
| BIZ-12 | P0 | Subscription checkout and payment by UPI, card or netbanking; monthly and annual | [plans-and-subscription](plans-and-subscription/spec.md) | SUB | Full (new, Wave 7) | yes | — |
| BIZ-13 | P0 | Gearlivo's own invoice or receipt to the operator, with GST when Gearlivo is registered | [plans-and-subscription](plans-and-subscription/spec.md) | SUB | Full (new, Wave 7) | yes | — |
| BIZ-14 | P0 | Renewal, failed payment with grace period, upgrade, downgrade, cancel; a typed cancella… | [plans-and-subscription](plans-and-subscription/spec.md) | SUB | Full (new, Wave 7) | yes | product-telemetry |
| BIZ-15 | P0 | Account closure and data takeout: on cancel or trial end, the owner can download their… | [plans-and-subscription](plans-and-subscription/spec.md) | SUB | Full (new, Wave 7) | yes | privacy-terms-and-data-lifecycle |
| BIZ-16 | P0 | Legal acceptance: ToS, privacy policy and data-processing terms accepted at signup and… | [privacy-terms-and-data-lifecycle](privacy-terms-and-data-lifecycle/spec.md) | LGL | Full (new, Wave 7) | yes | marketing-site-and-free-tools, plans-and-subscription, product-telemetry, workspace-and-team |
| BIZ-17 | P0 | Privacy-safe product telemetry: anonymous site funnel, and in-product events (signup, d… | [product-telemetry](product-telemetry/spec.md) | TEL | Full (new, Wave 7) | yes | marketing-site-and-free-tools, plans-and-subscription |
| BIZ-18 | P0 | Metrics: compute the north star and the 5 supporting metrics per org per month, plus MR… | [product-telemetry](product-telemetry/spec.md) | TEL | Full (new, Wave 7) | yes | plans-and-subscription, platform-admin-and-support |
| BIZ-19 | P0 | Founder platform console: org list, plan, trial and usage; extend a trial; grant a comp… | [platform-admin-and-support](platform-admin-and-support/spec.md) | ADM | Full (new, Wave 7) | yes | plans-and-subscription |
| BIZ-20 | P0 | Help centre: help articles, linked in context from the setup checklist and empty states | [platform-admin-and-support](platform-admin-and-support/spec.md) | ADM | Full (new, Wave 7) | yes | — |
| BIZ-21 | P0 | Support contact: a published support channel outside the product, plus an owner-granted… | [platform-admin-and-support](platform-admin-and-support/spec.md) | ADM | Full (new, Wave 7) | yes | — |
| BIZ-22 | P1 | Service status page and planned-maintenance notices to org owners | [platform-operations-and-trust](platform-operations-and-trust/spec.md) | OPS | Full (new, Wave 7) | **yes** (platform-operations-and-trust owns; platform-admin-and-support contributes, ADM-042, ADM-043) (amended 2026-12-01, integration) | platform-admin-and-support |
| BIZ-23 | P0 | Lifecycle notices to the org owner: trial ending, payment failed, payment received, lim… | [plans-and-subscription](plans-and-subscription/spec.md) | SUB | Full (new, Wave 7) | yes | — |
| BIZ-24 | P0 | Usage view for the owner: assets, users, AI runs and storage against the plan | [plans-and-subscription](plans-and-subscription/spec.md) | SUB | Full (new, Wave 7) | yes | platform-admin-and-support |
| BIZ-25 | P0 | Catalogue of add-ons and one-off products (extra users, Setup Pack, import, kit), sold… | [plans-and-subscription](plans-and-subscription/spec.md) | SUB | Full (new, Wave 7) | yes | platform-admin-and-support |
| BIZ-26 | P0 | Founding offer: seat cap, discount term, price lock, annual prepay, pro-rata refund if… | [plans-and-subscription](plans-and-subscription/spec.md) | SUB | Full (new, Wave 7) | yes | — |
| BIZ-27 | P0 | Concierge onboarding: written scope, owner's time-boxed audited grant, import only via… | [platform-admin-and-support](platform-admin-and-support/spec.md) | ADM | Full (new, Wave 7) | yes | plans-and-subscription |
| BIZ-28 | P0 | Label-kit order form: size, address, GSTIN, payment link, dispatch status by a fixed no… | [marketing-site-and-free-tools](marketing-site-and-free-tools/spec.md) | MKT | Full (new, Wave 7) | yes | plans-and-subscription |
| BIZ-29 | P0 | Pre-printed codes can be unbound. A staff scan of an unbound code from the org's batch… | [asset-catalog](asset-catalog/spec.md) | CAT | Full (existing spec) | no: header update needed | marketing-site-and-free-tools |
| BIZ-30 | P1 | Org branding L1: logo and one accent, on external surfaces only (link pages, notice hea… | [design-system](design-system/spec.md) | DS | Full (existing spec) | **yes** (notifications header; a v1.x note only, requirements come later) (amended 2026-12-01, integration) | — |
| BIZ-31 | P1 | "Powered by" badge with org referral code; removable on customer links only with L2; al… | [secure-links](secure-links/spec.md) | LNK | Full (existing spec) | no: header update needed | marketing-site-and-free-tools, plans-and-subscription |
| BIZ-32 | P2 | Custom domain for link pages (CNAME, managed TLS) | [secure-links](secure-links/spec.md) | LNK | Full (existing spec) | no: header update needed | — |
| BIZ-33 | P2 | Custom sender domain for notices, operator-verified SPF/DKIM, fallback to the shared su… | [notifications](notifications/spec.md) | NTF | Full (existing spec) | no: header update needed | — |
| BIZ-34 | P1 | Prepaid usage packs (AI runs, storage, +500 assets) | [plans-and-subscription](plans-and-subscription/spec.md) | SUB | Full (new, Wave 7) | yes | — |
| BIZ-35 | P1 | Priority support entitlement: published response target on the off-product channel; mon… | [platform-admin-and-support](platform-admin-and-support/spec.md) | ADM | Full (new, Wave 7) | yes | plans-and-subscription |
| BIZ-36 | P1 | Referral and partner programme: codes, attribution via the BIZ-09 signup source, commis… | [plans-and-subscription](plans-and-subscription/spec.md) | SUB | Full (new, Wave 7) | yes | — |
| BIZ-37 | P2 | Aggregated benchmark report | [insights-and-analytics](insights-and-analytics/spec.md) | INS | Outline | no: header update needed | — |
| RNT-13 | P0 | Per-period billing schedule for long rentals in whole periods: each month's rent is pos… | [recurring-billing-and-swaps](recurring-billing-and-swaps/spec.md) | RBS | Full (promoted, Wave 7) | yes | payments-and-tax-invoices |
| FIN-11 | P0 | GST tax invoice and credit note for B2B rentals: GST fields, SAC per category, gapless… | [payments-and-tax-invoices](payments-and-tax-invoices/spec.md) | PTI | Full (promoted, Wave 7) | yes | — |

### 3.1 Ownership clashes resolved (integrator)

| ID | Clash | Resolution |
|---|---|---|
| BIZ-16 | The addendum names workspace-and-team; [WAVE-7-DECISIONS §3 #2](../strategy/WAVE-7-DECISIONS.md) and the LGL header name privacy-terms-and-data-lifecycle | **Owner: privacy-terms-and-data-lifecycle.** workspace-and-team holds only the hooks (WSP-047..049, `LEGAL_ACCEPTANCE_REQUIRED` on `org.create` and `member.acceptInvite`) and lists BIZ-16 as contributed |
| BIZ-22 | platform-admin-and-support (ADM) and platform-operations-and-trust (OPS) both list it as owned; the addendum put it in ADM at P1 | **Owner: platform-operations-and-trust, in v1.** OPS builds the status page and incident notices (OPS-027, OPS-028). ADM drops BIZ-22 from its owned list and keeps `admin.maintenance.announce` (v1.x) as a contributor. The ADM header now lists BIZ-22 as contributed (amended 2026-12-01, integration) |

### 3.2 Other BIZ IDs with zero or more than one owner

| ID | Finding | Action |
|---|---|---|
| BIZ-35 | ADM owns it; SUB lists it as contributed (the priority-support entitlement) | One owner (ADM). No clash; SUB and ADM must agree the entitlement name `priority_support` (they do) |
| BIZ-27 | ADM owns it; SUB and MKT list it as contributed | One owner (ADM). No clash |
| BIZ-29 | No spec header claims it. The proposed owner is asset-catalog; MKT's cross-spec asks (§5.z, CAT-010, CAT-026) describe the claimable code pool | Owner assigned here. asset-catalog gains the header claim in the I2 content pass (queued) |
| BIZ-30 | Proposed owner design-system; no header or requirement mentions it. The design-system spec holds the palette work (DS-057, DS-058) but not the runtime accent slot | Owner assigned here. Needs a design-system requirement or a decision to defer (queued) |
| BIZ-31 | Proposed owner secure-links; MKT contributes the badge link target. No secure-links header claim yet | Owner assigned. secure-links gains the claim in the I2 pass (queued); D-6 sets who may remove the badge |
| BIZ-32 | Proposed owner secure-links; P2, needs a hosting ADR | Owner assigned; deferred |
| BIZ-33 | Proposed owner notifications; P2; header claim made (amended 2026-12-01, integration) | Owner assigned; v1.x note only, deferred |
| BIZ-37 | Proposed owner insights-and-analytics, an outline (P2) | Allowed: the P0 check only fails for P0 IDs owned by an outline |
| BIZ-30 and COM-06 | COM-06 (RESHAPE, branding fields only, reminders-and-channels) overlaps BIZ-30 org branding L1 | Different surfaces (notice header and templates vs. external accent). Ownership stays as listed; reminders-and-channels to note the link at promotion |

No BIZ ID has zero owners in this table. Six (BIZ-29, 30, 31, 32, 33, 37) have a proposed owner that does not yet claim the ID in its header, which is a content change, not an ownership gap.

### 3.3 Existing IDs whose scope narrows (owners unchanged)

| ID | Owner | Change if D-13 is adopted |
|---|---|---|
| RNT-10 | recurring-billing-and-swaps | Scope narrows to proration and mid-term changes; the whole-period schedule moves to RNT-13 |
| FIN-10 | payments-and-tax-invoices | Scope narrows to e-invoice (IRN), QR and full compliance; the basic tax invoice and credit note move to FIN-11 |
| AI-09 | evidence-video-ai | Phase P2 to P1; owner unchanged |
| COM-07, FND-07 | reminders-and-channels, data-export-and-integrations | Phase unchanged; COM-07 first in the P1 queue |

The promotion of recurring-billing-and-swaps and payments-and-tax-invoices to full specs changes their **kind** in section 1 (RNT-10, RNT-11, FIN-06, FIN-07, FIN-10 stay as outline content inside a promoted file), not their owner.

### 3.4 Open rows and checks (2026-12-01, integration pass)

| Topic | Finding | Action |
|---|---|---|
| State-map check | The UI-completeness check (PLAN §6) and the domain state map (design-system Appendix B, DST-016) accept `StateBadge` groups that are not vocabulary §3 to §11 enums: `homeSeverity` (home-and-reports), `metricStatus` (vocabulary §30 `metric.status`, DS-083) and `approvalFlag` (vocabulary §28 `approval.self_approved`, DS-085) | Accepted (amended 2026-12-01, integration). A new group needs a design-system row and a vocabulary entry |
| REL owns no PRD ID | mobile-release-and-versioning (REL) lists no owned PRD ID (header: "none assigned yet"); it only contributes to PRD §9.2, §9.4, SHL-029 and CMD-024 / CMD-049. Every other spec owns at least one ID | **Decided (founder, 2026-12-01): option (a).** Options: (a) leave it as a pure contributor, which the one-owner rule allows, (b) the founder adds a BIZ ID for store release and version policy. Proposed default: (a). Founder to confirm; raise in README open items |
