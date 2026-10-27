# PRD coverage

Every PRD requirement ID has **exactly one owning spec** (decision H-1). Other specs may *contribute* to an ID and list it as `PRD IDs contributed`.

- Generated from the PRD §4 tables on 2026-10-27. Keep in sync; the Wave 5 check fails on drift.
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
| RNT-10 | P1 | Recurring billing schedule and prorated mid-term changes. | [recurring-billing-and-swaps](recurring-billing-and-swaps/spec.md) | RBS | Outline |
| RNT-11 | P1 | Swap or upgrade/downshift with financial impact and audit. | [recurring-billing-and-swaps](recurring-billing-and-swaps/spec.md) | RBS | Outline |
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
| FIN-06 | P1 | Recurring charges and proration for swaps/partial periods. | [recurring-billing-and-swaps](recurring-billing-and-swaps/spec.md) | RBS | Outline |
| FIN-07 | P1 | Payment gateway/payment link integration. | [payments-and-tax-invoices](payments-and-tax-invoices/spec.md) | PTI | Outline |
| FIN-08 | P1 | Exports/integration for Tally/Zoho/accounting tools. | [data-export-and-integrations](data-export-and-integrations/spec.md) | DXI | Outline |
| FIN-09 | P2 | Cost and profitability by asset cohort. | [insights-and-analytics](insights-and-analytics/spec.md) | INS | Outline |
| FIN-10 | P2 | Formal tax compliant invoice issuing and credit notes. | [payments-and-tax-invoices](payments-and-tax-invoices/spec.md) | PTI | Outline |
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
| CFG-04 | P2 | Additional equipment categories: camera, AV and tools. | [asset-lifecycle-advanced](asset-lifecycle-advanced/spec.md) | ALA | Outline |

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
