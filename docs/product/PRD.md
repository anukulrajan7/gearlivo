# Gearlivo — Product Strategy & Detailed PRD

**AI Rental Operations Platform**
Product strategy, competitive landscape and detailed feature requirements.
A product-management specification for an independent technical architecture and stack-selection process.

> **Product thesis:** One system of record for laptop and IT-equipment rentals; one action-driven workflow for delivery, servicing, replacement, renewal and return; AI assists intake and coordination, while business rules control commitments.

| Field | Value |
|---|---|
| Status | Product direction selected; demand and pricing not yet validated |
| Version | 1.0 — 22 October 2026 |
| Starting market | India-first B2B laptop and IT equipment rental operators |
| Primary users | Owners, operations staff, warehouse staff, technicians |
| Access model | One role-based internal app; responsive browser access for external parties |
| Architecture decision | Intentionally deferred — see [`docs/architecture`](../architecture/README.md) |
| Brand status | Gearlivo is a provisional working name; trademark and domain checks pending |

**Evidence labels used throughout:** `VERIFIED` = current public competitor/source statement; `HYPOTHESIS` = product or market assumption; `DECISION` = agreed direction; `OPEN` = requires validation.

Original source document: [`source/Gearlivo_Product_Strategy_and_Detailed_PRD_v1.0.docx`](source/Gearlivo_Product_Strategy_and_Detailed_PRD_v1.0.docx)

**Read together with [scope-and-guardrails.md](scope-and-guardrails.md)**, which covers the employer non-overlap rules (no ticket, task or email features), what "tracking" means, data-platform direction, and video evidence + AI comparison.

## Document map

1. [Executive product decision and boundaries](#01-executive-product-decision-and-boundaries)
2. [Market, customer and competitor research](#02-market-customer-and-competitor-research)
3. [Product experience and core journeys](#03-product-experience-and-core-journeys)
4. [Detailed feature inventory and priorities](#04-detailed-feature-inventory)
5. [Business rules and exception scenarios](#05-business-rules-edge-cases-and-validation)
6. [AI product specification and safety boundaries](#06-ai-product-specification-and-safety-boundaries)
7. [Commercial model and self-serve distribution](#07-commercial-model-and-self-serve-distribution)
8. [Metrics, releases and operating risks](#08-metrics-phased-releases-and-operating-risks)
9. [Requirements for the technical architecture](#09-requirements-for-the-technical-architecture)
10. [Research references and glossary](#10-research-references-and-glossary)

---

## 01 Executive product decision and boundaries

### 1.1 Product positioning

Gearlivo is an AI-assisted operating system for independent businesses that rent laptops, desktops, monitors and serialized IT equipment. It connects asset availability, rental agreements, customer assignments, service execution, vendor coordination, handover evidence, returns and the money attached to those movements.

**Primary value proposition:** an operator can answer (1) what equipment do we own, (2) who has it, (3) what must happen next, (4) what changed, and (5) what must be collected or reconciled — without switching between disconnected spreadsheets, calls and chat threads.

### 1.2 The product wedge

> **Primary differentiator to test:** Action-to-outcome rental operations — a reported need should lead to a verified delivery, replacement, extension, repair or return with a correct asset history, not merely an open ticket.

This is positioning, not proven competitive uniqueness. Existing products already provide significant parts of the workflow; the MVP must demonstrate materially lower operator effort.

### 1.3 What is fixed versus intentionally open

| Decision state | Product statement |
|---|---|
| `DECISION` | Start with B2B laptop and IT-equipment rental providers in India, rather than general consumer rental or real estate. |
| `DECISION` | One internal mobile app with role-based views; web administration and customer/vendor secure links share the same business records. |
| `DECISION` | No standalone general-purpose ticketing, CRM pipeline, employee chat, or external developer platform in the MVP. |
| `DECISION` | Smart Actions are narrowly typed rental business transactions with evidence and approval, not a configurable helpdesk clone. |
| `DECISION` | AI supports natural-language intake and summarization; it cannot unilaterally charge money, book unavailable inventory or assert damage. |
| `HYPOTHESIS` | Independent providers with ~100–1,000 rentable devices have sufficient operations pain and budget. |
| `HYPOTHESIS` | Smart Actions + faster mobile execution are worth paying for above low-cost rental ERPs. |
| `OPEN` | Technology stack, infrastructure, data architecture, SDKs, hosting, providers and AI model selection. |
| `OPEN` | Brand/trademark clearance, willingness to pay, legally applicable compliance workflows and exact onboarding friction. |

### 1.4 Explicit non-goals

- Do not build a public equipment rental marketplace, peer-to-peer rental network or property management system.
- Do not build an independent ticket queue, kanban helpdesk, team chat product or generalized issue-management platform.
- Do not build full accounting, GST filing, payroll, a tax engine, GPS surveillance or remote device locking for MVP.
- Do not require a second application for customers or outside repair vendors; use constrained authenticated links and existing approved channels.
- Do not reuse employer-owned code, designs, internal specifications or confidential workflow details. Similar functionality still warrants employment/IP review.

---

## 02 Market, customer and competitor research

### 2.1 Problem evidence versus assumptions

- `VERIFIED`: independent rental platforms publicly advertise serialized inventory, warranty and repair records, swap/return lifecycle, invoices, mobile scanning and even AI rental assistance. This establishes category maturity and substantial direct competition. Sources [1]–[5].
- `VERIFIED`: an Indian IT rental operator documents QR-linked device requests, logistics, swaps and month-end reconciliation. This demonstrates a real operational workflow, but also confirms that QR-led requests are not unique. Source [5].
- `HYPOTHESIS`: smaller operators have enough fragmented communication and exceptions that a simplified, integrated execution layer saves material staff time. No quantitative buyer survey or paid pilot has yet validated this.

### 2.2 Initial ideal customer and buying context

| Dimension | Working definition | How to verify without interviews |
|---|---|---|
| Economic buyer | Owner or operations head of independent IT rental business | Observe trial admin roles and payment decision |
| Fleet | 100–1,000 serialized laptops / monitors / desktops | Signup question and imported device records |
| Operations | Recurring business rentals plus support, delivery, swaps or returns | Self-serve onboarding use-case choice |
| Current tools | Mix of spreadsheets, calls, messages, bookkeeping software or rental ERP | Optional migration-source questionnaire |
| Budget | Proposed ₹1.5k–₹4k monthly plan; not validated | Paid trial conversion and renewal cohorts |
| Market entry | India-first, English product; Hindi assistance only when tested | Organic search demand and usage analytics |

### 2.3 Personas and jobs-to-be-done

| Persona | Job to be done | Success observation |
|---|---|---|
| Owner / operator | Know fleet availability, delayed returns, charges and unresolved work in minutes | Can resolve urgent exceptions from one screen |
| Warehouse / inventory staff | Dispatch the right physical device and get accurate handover proof | Scanned serial and accessories match dispatch record |
| Operations coordinator | Keep deliveries, replacement and collection work moving | Next action, owner and ETA are visible |
| Technician | Complete scoped diagnostic/repair and record evidence | Repair outcome is verified before the device is rentable |
| External vendor | Receive a job, confirm/update and provide closure evidence | No forced signup or separate app |
| Rental customer / recipient | Report a device problem, request extension/return, acknowledge handover | Action is understandable via secure link or approved contact channel |

### 2.4 Competitive comparison — official public positioning

| Competitor | Public capability signals | Implication for Gearlivo |
|---|---|---|
| Kivotex (India) | Serialized units, iOS/Android, repairs, swaps, deposits, GST invoices, permissions; ₹499 inventory or ₹1,999 rental ERP per month on monthly billing [1]. | Cannot win with basic inventory, rental ledger or cheap QR codes alone. |
| Booqable | Availability, rental orders, contracts, payments, mobile POS, booking pages and AI assistant; starting tier displayed $29/month annually or $35 monthly [2]. | Self-service booking and AI are established; improve operational post-booking flow. |
| EZRentOut | Reservation to return, partial returns, drivers, inspections, maintenance, service workshops and work orders [3]. | Full ERP competition is broad; avoid feature parity race. |
| Rentman | QR equipment tracking, repairs, inspections, handovers, equipment movements, mobile app and modular price model [4]. | Asset execution is established; focus on lean IT rental usage and ease. |
| SPURGE Rentals | Operator-run QR device requests, replacements, rentals and monthly reconciliation [5]. | A workflow validation signal, not proof it is absent from market. |

Prices are public list prices at research time, with different billing cadences, tax and add-ons; not equivalent all-in bids. Competitor features and pricing may change. Research checked 22 October 2026.

### 2.5 Defensibility and differentiation hypothesis

- **Workflow compression:** one action orchestrates inventory, assignment, communications, approval and verification.
- **IT rental opinionation:** laptops, serial numbers, chargers, corporate employee allocation, replacement/loaner handling and device readiness.
- **Operational evidence:** every custody transition records actor, time, serial, accessories and required proof.
- **AI only where it reduces data entry or follow-up effort;** manual fallback must remain first-class.
- **Simpler onboarding:** CSV import, sample workspace and ability to finish first rental without an implementation partner.

---

## 03 Product experience and core journeys

### 3.1 Access and information architecture

Internal users share one app installation and one company workspace. Role permissions change what each person sees. A responsive admin web experience can coexist with the same backend; it is not a separate required application for an individual to complete a workflow.

**Primary mobile navigation:** Home / Assets / Rentals / Actions / More. The owner sees business exceptions; warehouse staff see dispatches/returns; technicians see approved repair work; all views point to the same asset and action history.

**External customers and repair vendors:** authenticated, expiring, purpose-limited links or approved voice/message channels. No account or app installation should be required for a one-off action.

### 3.2 Golden path: rent → swap → return

1. Import or create stock with serial number, specifications, accessories, condition, location and availability.
2. Create business customer and rental terms; choose specific available serialized units.
3. Reserve assets without double booking; create dispatch checklist and condition evidence.
4. Staff scans unit and accessories at handover; recipient acknowledges custody.
5. Customer reports a charging fault through QR/secure link or inbound intake.
6. AI identifies likely intent and suggests replacement; human checks eligibility, stock and logistics before approval.
7. Replacement device is reserved and shipped; old device is collected and inspected; both custody chains are updated.
8. Customer returns device; accessories and damage are assessed; deposit and rental amount are reconciled.
9. Device becomes available only after readiness checks; complete immutable movement and action history remains accessible.

### 3.3 Smart Action design (not a generic ticket)

A **Smart Action** is a typed rental-domain operation: `DELIVER`, `COLLECT`, `REPAIR`, `REPLACE`, `EXTEND`, `INSPECT` or `RETURN`. It is linked to a real asset and/or rental agreement, has restricted transitions, assigns responsibility, and completes only when its required business outcome and evidence are present.

**Minimum action elements:** action type; customer; asset(s); rental; reason and requested outcome; proposed vs approved changes; actor and due time; evidence; cost implication; execution status; audit timeline. No customizable kanban pipeline, generic chat thread or arbitrary custom ticket categories in MVP.

### 3.4 UX rules

- Every detail page answers: current state, custodian/location, next valid action, financial impact, history.
- One primary action per screen; confirm dangerous transitions such as deposit forfeiture or retirement.
- QR scan is a speed path, not a dependency: manual serial selection must be possible.
- Capture proof at the physical moment (handover, receipt, inspection) rather than expecting back-office reconstruction.
- Hindi/multilingual assistant output must not change stored contract meaning; operator confirmation is required for consequential actions.
- On a failed network call, the user sees whether an update is queued, synced, rejected or needs conflict resolution.

---

## 04 Detailed feature inventory

**Priority definitions:** `P0` = initial commercially usable rental MVP; `P1` = post-MVP expansion based on demand; `P2` = optional/advanced future. Acceptance statements are product-level minimums, not technical implementation decisions. IDs are stable for architecture and delivery mapping.

### 4.1 Workspace, authentication and onboarding

*Make the product usable without assisted implementation.*

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| FND-01 | P0 | Create company workspace with name, default currency, timezone and contact settings. | New owner can create an isolated workspace. |
| FND-02 | P0 | Invite staff and set owner, operations, warehouse and technician roles. | Each role sees only permitted data and actions. |
| FND-03 | P0 | Self-serve guided setup with sample data and progress checklist. | First asset and first rental are achievable without a call. |
| FND-04 | P0 | CSV import of assets and customers with preflight validation and dry run. | Errors are shown before commit; duplicate serial handling is explicit. |
| FND-05 | P0 | Search across assets, rentals, customers and actions. | Search scopes results to current organization. |
| FND-06 | P0 | Activity and change history for critical operational records. | Who/what/when are viewable and cannot silently disappear. |
| FND-07 | P1 | Bulk export and workspace-level backup/export requests. | Authorized owner can retrieve structured core records. |
| FND-08 | P2 | Multiple branches with differentiated staff permissions. | Cross-branch movements preserve full history. |

### 4.2 Asset catalog and serialized inventory

*Physical equipment is individually identifiable and never merely a product count.*

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| AST-01 | P0 | Item categories (laptop, desktop, monitor, accessory) and model specifications. | Catalog supports hardware type and configurable attributes. |
| AST-02 | P0 | Unique serialized asset units with business-readable IDs. | Same serial cannot be actively assigned twice in one organization. |
| AST-03 | P0 | Asset lifecycle: available, reserved, out, returning, inspection, repair, retired/lost. | Transitions are validated against state rules. |
| AST-04 | P0 | QR/barcode labels and scan-to-asset lookup. | Staff can retrieve the exact unit quickly; manual fallback exists. |
| AST-05 | P0 | Accessory checklist (charger, adapter, bag, monitor cable). | Required vs issued vs received items can be compared. |
| AST-06 | P0 | Current custodian and physical/business location. | Current custody is derived from verified movements. |
| AST-07 | P0 | Asset photos, purchase/warranty metadata and condition grade. | Authorized staff can attach evidence and see last verified state. |
| AST-08 | P0 | Reserve availability based on dates, conflicts and readiness. | Ineligible/unready unit cannot be reserved. |
| AST-09 | P1 | Import/export label sheets and batch asset creation. | Bulk flows report partial errors without duplicate creation. |
| AST-10 | P1 | Warranty expiration and preventive maintenance reminders. | Upcoming expiry produces actionable alerts. |
| AST-11 | P2 | Warehouse/bin inventory and stock transfers. | Transfer requires sending and receiving evidence. |
| AST-12 | P2 | Depreciation and disposal workflows. | Value/write-off records are auditable and finance-approved. |

### 4.3 Customers and assignments

*Support B2B accounts where a company rents devices for employees.*

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| CUS-01 | P0 | Organization customers with billing/contact information. | Customer has rental history and active asset count. |
| CUS-02 | P0 | Recipient/employee contacts and custody assignment. | A device can be mapped to individual recipient and paying business. |
| CUS-03 | P0 | Contact channel preferences and verified contact changes. | Customer link/call routes to the correct verified recipient. |
| CUS-04 | P0 | Customer-facing minimal rental / device page via secure link. | Recipient sees only permitted own assets and actions. |
| CUS-05 | P1 | Corporate client viewer for asset allocation and current rental list. | Client admin sees only their company records. |
| CUS-06 | P2 | Approval hierarchy for large customer accounts. | Specified customer approver can approve designated actions. |

### 4.4 Rental, reservation and contract operations

*Track the revenue-generating rental lifecycle, not a generic ecommerce marketplace.*

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| RNT-01 | P0 | Create quote or draft rental with dates, rate basis and selected devices. | Draft total and line-item rationale are transparent. |
| RNT-02 | P0 | Convert draft to confirmed rental only when stock can be reserved. | Concurrent attempts cannot reserve the same unit. |
| RNT-03 | P0 | Daily/weekly/monthly pricing policies with effective dates. | Operator sees accurate price preview before confirmation. |
| RNT-04 | P0 | Record deposits and basic rental terms against the agreement. | Expected deposit and applied financial events remain traceable. |
| RNT-05 | P0 | Partial dispatch and partial return for multi-device rentals. | Only changed device lines transition; other lines remain active. |
| RNT-06 | P0 | Extend, shorten or amend dates with pricing recalculation. | Changes show delta and require relevant approval. |
| RNT-07 | P0 | Rental statuses: draft, reserved, active, partially returned, completed, cancelled. | State follows device and contract milestones. |
| RNT-08 | P0 | Upcoming due-date and overdue return list. | Operator can initiate collection/extension from list. |
| RNT-09 | P0 | Rental records, basic contract PDF, terms and acknowledgments. | Document version and who accepted it are preserved. |
| RNT-10 | P1 | Recurring billing schedule and prorated mid-term changes. | Generated periods do not overlap or duplicate. |
| RNT-11 | P1 | Swap or upgrade/downshift with financial impact and audit. | Old/new asset overlap is reconciled. |
| RNT-12 | P2 | Public booking storefront and online checkout. | Inventory capacity and price are consistent across channels. |

### 4.5 Smart Actions: typed operations

*The workflow innovation: execute rental outcomes with controlled transitions.*

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| ACT-01 | P0 | Start DELIVER, COLLECT, RETURN, INSPECT, REPAIR, REPLACE, EXTEND actions. | Each action has valid inputs and linked business records. |
| ACT-02 | P0 | Action lifecycle: requested → proposed → approved → assigned → executing → verified/completed, plus cancelled/blocked. | Illegal skips and edits are rejected. |
| ACT-03 | P0 | Assign to staff with clear responsibility and due time. | Home view surfaces upcoming and overdue actions. |
| ACT-04 | P0 | Approval checks for swap, fees, exceptional refunds and cancellations. | Only authorized approver can commit material changes. |
| ACT-05 | P0 | Action activity timeline and evidence attachments. | Outcome has actor, timestamp, proof and linked effects. |
| ACT-06 | P0 | Suggested next actions on an asset/rental detail page. | Suggestions are consistent with business eligibility rules. |
| ACT-07 | P0 | Link vendor assignment to an action without building a separate ticket queue. | Vendor completion feeds original action and asset history. |
| ACT-08 | P1 | Configurable business policy rules for timing, SLA and escalation. | Owner can simulate effect of policy before activation. |
| ACT-09 | P1 | Action templates per equipment type. | Templates reduce manual entry without changing core state model. |
| ACT-10 | P2 | Cross-action automation chains with rollback/compensation. | Failed actions are visible and do not silently corrupt inventory. |

### 4.6 Handover, collection and condition verification

*Make custody changes unambiguous and evidence-backed.*

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| HND-01 | P0 | Outbound scan of device and required accessories. | Scanned unit matches reserved rental device. |
| HND-02 | P0 | Condition checklist and optional photo/video attachments at dispatch. | Handover cannot complete without mandated evidence. |
| HND-03 | P0 | Recipient acknowledgment, signer identity and timestamp. | Custody transfers only after configured confirmation. |
| HND-04 | P0 | Inbound scan, actual return date and accessory reconciliation. | Missing items become explicit discrepancies. |
| HND-05 | P0 | Damage/condition findings require manual review. | AI may flag; humans decide cause and charges. |
| HND-06 | P0 | Quarantine until ready-for-rent inspection passes. | Returned/repairing equipment never appears available prematurely. |
| HND-07 | P1 | Courier or delivery-partner evidence and pickup appointment coordination. | Third-party proof can be attached and attributed. |
| HND-08 | P2 | Bulk handover for large corporate batches. | Bulk action still preserves per-serial custody proof. |

### 4.7 Service, repair and replacement

*Service execution tied to the asset lifecycle, not generalized support tickets.*

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| SRV-01 | P0 | Report issue through QR/secure link with guided category, text and photo. | Request resolves to correct asset and authorized contact. |
| SRV-02 | P0 | Operator can record fault and choose repair or replacement action. | Outcome becomes a typed action, not a free-form ticket. |
| SRV-03 | P0 | Move affected asset out of rentable pool when appropriate. | Unavailable asset is blocked from reservation. |
| SRV-04 | P0 | Record diagnostic notes, parts/labor costs and completion result. | History remains associated with specific unit. |
| SRV-05 | P0 | Reserve replacement/loaner only with approval and availability. | Customer not promised a specific delivery before confirmation. |
| SRV-06 | P0 | Swap custody: old unit returned, new unit acknowledged. | Both unit histories and rental device list reconcile. |
| SRV-07 | P1 | Recurring problem and device-failure insights. | Management can identify repeat failures by model/serial. |
| SRV-08 | P2 | Warranty repair integrations / parts inventory. | Service record and stock movements are consistent. |

### 4.8 Vendor and external execution management

*Coordinate third-party repairs, couriers or outsourced handling simply.*

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| VND-01 | P0 | Vendor directory with trade, contact, notes and active status. | Staff can assign action to an active vendor. |
| VND-02 | P0 | Create vendor assignment referencing an approved Smart Action. | No orphan vendor jobs without related operational context. |
| VND-03 | P0 | One-time vendor link to accept, decline, update or provide proof. | Link is scoped, revocable and expires. |
| VND-04 | P0 | Capture promised date, actual completion and cost. | Owner can compare vendor performance to expectation. |
| VND-05 | P0 | Internal verification of vendor work before action completion. | Vendor cannot self-authorize repair outcome or charges. |
| VND-06 | P1 | Automated overdue vendor reminders and follow-up history. | Reminders respect message preferences and throttle limits. |
| VND-07 | P1 | Vendor scorecard: on-time completion, repeat repair, average cost. | Metrics use clear denominators and timestamps. |
| VND-08 | P2 | Purchase orders, negotiated rates and vendor payable integration. | Amounts reconcile with external finance records. |

### 4.9 Rental financial control (not full accounting)

*Keep rental charges accurate while deferring tax compliance integration details.*

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| FIN-01 | P0 | Store rental rates, deposits and manual payment status. | Owner can see customer balance and source entries. |
| FIN-02 | P0 | Charge preview for extensions, late returns and services. | Change is transparent before approval. |
| FIN-03 | P0 | Deposit held/released/adjusted with reason and approver. | Every change is auditable, no silent overwrites. |
| FIN-04 | P0 | Draft basic bill/invoice record and PDF export with configurable fields. | Output identified as draft until legally reviewed for use. |
| FIN-05 | P0 | Track customer receivables and payment references. | Partial payment accurately reduces amount due. |
| FIN-06 | P1 | Recurring charges and proration for swaps/partial periods. | Billing periods and reversals stay consistent. |
| FIN-07 | P1 | Payment gateway/payment link integration. | No ambiguous double-posting on repeated callbacks. |
| FIN-08 | P1 | Exports/integration for Tally/Zoho/accounting tools. | External accounting remains source of statutory truth. |
| FIN-09 | P2 | Cost and profitability by asset cohort. | Costs and utilization assumptions are disclosed. |
| FIN-10 | P2 | Formal tax compliant invoice issuing and credit notes. | Release only after requirements reviewed by domain expert. |

### 4.10 Communications and automation

*Consolidated visibility without building another general chat product.*

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| COM-01 | P0 | Transactional status alerts for renewals, returns and action changes. | No alert claims a step is done before verified. |
| COM-02 | P0 | Notification preferences and business contact configuration. | Opt-outs and channel choices are honored. |
| COM-03 | P0 | Communications log linked to the rental/action. | Staff see what was attempted and delivery outcome. |
| COM-04 | P0 | Manual retry/escalation after failed delivery. | Failure is visible; no endless duplicate messages. |
| COM-05 | P1 | Scheduled reminders for pickup, invoice due and vendor delays. | Duplicate job execution is idempotent. |
| COM-06 | P1 | Template editor for owner-approved notices. | Variables validated and content previewed. |
| COM-07 | P1 | Approved messaging channel integration. | Compliant sender/consent setup precedes activation. |
| COM-08 | P2 | Two-way conversational status sync from external channels. | Messages are attached to verified context only. |

### 4.11 AI-native capabilities

*AI accelerates understanding and coordination; deterministic systems execute.*

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| AI-01 | P0 | Extract structured intent from customer text for repair, replacement, extension or return. | Ambiguity triggers clarification; no auto-execution. |
| AI-02 | P0 | Suggest relevant asset/action using authorized context. | Assistant cannot access another tenant or recipient. |
| AI-03 | P0 | Produce concise operator summary and suggested next step. | Operator can edit/reject; original input preserved. |
| AI-04 | P0 | Clear fallback to manual action creation. | Rental flow works if AI unavailable. |
| AI-05 | P1 | Voice-note transcription and Hindi/English normalization. | Important numbers, dates and addresses confirmed. |
| AI-06 | P1 | Extract contract/serial/date fields from submitted documents. | Confidence, source file and review state captured. |
| AI-07 | P1 | Inbound AI phone receptionist limited to intake and FAQs. | Identity checks, disclosure and human handoff supported. |
| AI-08 | P1 | Draft approved outbound reminders or appointment confirmations. | Human/policy approval; consent and rate limits respected. |
| AI-09 | P2 | Photo-assisted damage anomaly flagging for inspection. | No automatic liability assignment or fee deduction. |
| AI-10 | P2 | Recommendation of next-best actions from patterns. | Explainable suggestions, evaluated offline before rollout. |

### 4.12 Insights, settings and extensibility

*Provide useful owner visibility rather than analytics for their own sake.*

| ID | Phase | Requirement | Acceptance or guardrail |
|---|---|---|---|
| RPT-01 | P0 | Home dashboard: available, rented, reserved, overdue, in-repair counts. | All metrics reconcile to asset/rental states. |
| RPT-02 | P0 | Due returns, pending approvals and failed action alerts. | Each row leads directly to an action. |
| RPT-03 | P0 | Operational export by customer, asset and rental date range. | Export respects permissions and organization boundary. |
| RPT-04 | P1 | Fleet utilization by unit and model. | Definition of available/rentable days is explicit. |
| RPT-05 | P1 | Repair turnaround and service vendor performance. | Exclude incomplete events or label them correctly. |
| RPT-06 | P1 | Rental overdue value and aged receivables. | Totals distinguish billed, estimated and collected. |
| CFG-01 | P0 | Organization timezone, calendar, working-hour and approval settings. | Dates and reminders use defined org timezone. |
| CFG-02 | P1 | Custom checklists, business policies and per-role visibility. | Policies validated and versioned. |
| CFG-03 | P2 | Integration API/webhook and third-party connectors. | Audited scoped access, retries and event versioning. |
| CFG-04 | P2 | Additional equipment categories: camera, AV and tools. | Category extensions preserve core asset state rules. |

### 4.13 Out of scope explicitly, including ticketing

There is no general-purpose ticket object, ticket inbox, configurable ticket categories, generic SLA engine, kanban ticket board, arbitrary escalation tree or customer-facing helpdesk UI in the MVP. A repair/replacement may internally need state, owner, notes and proof, but it is defined and named as a rental operation tied to a device and objective. This difference is a product-scoping decision, not a legal guarantee against employer IP overlap.

---

## 05 Business rules, edge cases and validation

### 5.1 Minimum domain invariants

1. A serialized unit cannot be actively assigned to multiple overlapping rentals unless the business explicitly models a valid transfer/swap and releases prior custody.
2. Availability = correct state **AND** not reserved for conflicting date window **AND** readiness checks passed; a product count alone is insufficient.
3. All custody changes must be traceable as movement events, including actor, asset, previous/new custodian, timestamp and proof metadata.
4. An unverified external vendor update cannot finalize a repair, authorize charges or make an asset available.
5. Approval and execution are different concepts: a proposal must not allocate funds/assets until the relevant authorization succeeds.
6. A partial return cannot implicitly complete the entire rental or release deposit for unreturned items.
7. Any client retry of payment, asset move, scan or action completion must not create duplicate committed outcomes.
8. Time-based charges distinguish contractual calendar dates, local timezone, billing periods, return event time and manual adjustments.
9. Financial adjustments are recorded as new events or reversals with explanations, not silently rewritten values.
10. External links are scoped to a specific customer/action, expire, can be revoked, and expose no unrelated business data.

### 5.2 High-risk scenario test list

| Scenario | Expected product behavior |
|---|---|
| Two staff reserve same device | One valid reservation; losing attempt sees conflict and alternatives. |
| Offline handover submitted twice | One canonical custody transition; duplicates reconciled. |
| Wrong serial scanned on pickup | Require re-scan or authorized discrepancy resolution. |
| Customer returns laptop without charger | Asset in inspection; shortage recorded; deposit not silently adjusted. |
| Fault discovered during active rental | Asset becomes unavailable; proposed repair/replacement follows policy. |
| Replacement dispatched, faulty unit not collected | Two custody chains remain visible; follow-up remains open. |
| Repair vendor marks complete but inspection fails | Asset remains blocked; repair action reopens/remains unverified. |
| AI extracts wrong serial/date from photo | Human review blocks critical commits; source retained. |
| Rent extended while unit reserved for next renter | Show conflict; cannot silently confirm both. |
| Deposit refund attempt repeated | Only one executed adjustment; all attempts logged. |
| Vendor link forwarded to third party | Scoped permissions, expiration/revocation, risk handling and revalidation. |
| Customer contact data amended mid-rental | Record history; future notices use verified active contact. |

---

## 06 AI product specification and safety boundaries

### 6.1 P0 AI sequence

**Trigger:** a customer reports a problem by typed text or staff enters free-form notes. The system resolves the company/recipient/asset context, identifies a supported intent, extracts non-sensitive structured fields where possible, asks for clarification, then produces an operator-reviewable action proposal.

A useful P0 AI output contains: intent type; candidate rental and device; stated symptoms or requested change; missing facts; urgency indicator; suggested action; confidence/uncertainty; original message and relevant source references. **AI does not set final inventory, financial or legal state.**

### 6.2 Future AI calling (P1)

Inbound AI calling is a future module, not required for first usable product. It may identify the caller, explain rental details the caller is authorized to hear, record a complaint/request, ask clarifying questions and create a proposed Smart Action. It must state when it is an AI, allow transfer/callback, handle poor audio and safely refuse unavailable or irreversible commitments.

Outbound AI calls should be opt-in and use a provider compliant with applicable Indian telecom rules. Commercial communications, customer preferences, registrations, templates and consent rules must be reviewed before activation. Regulatory treatment of particular service versus promotional communications depends on context. See [6] and [7].

### 6.3 Operational safety matrix

| AI can do | AI cannot do autonomously |
|---|---|
| Classify, summarize, transcribe, extract drafts | Create charges, refunds or damage liability |
| Find likely device with scoped retrieval | Access other tenants or unrelated recipient records |
| Suggest diagnostic checklist and action | Promise replacement date before inventory/logistics confirmation |
| Draft status/notice text for approved channel | Contact people without approved scope and consent |
| Flag suspicious photo conditions for review | Declare intentional damage or authorize deductions |
| Offer approved FAQ and human escalation | Impersonate a human or conceal uncertain answers |

### 6.4 AI evaluation and cost controls

- Create representative test cases for Hindi/English requests, ambiguous model numbers, accent and transcription errors, serial number collisions and fake customer identities.
- Track intent classification accuracy, operator correction rate, hallucinated promises, successful human handoff and per-action AI cost.
- Maintain redaction policy for contact data, addresses, serials and any documents sent to third-party model providers.
- Limit retries, enforce usage quotas, retain model/action metadata and degrade to manual flow on failure.
- Do not ship outbound calling until compliance, opt-in capture, pricing model, and safe handoff have all passed acceptance.

---

## 07 Commercial model and self-serve distribution

### 7.1 Pricing experiments (not market facts)

| Plan | Test price / month | Hypothesized allowance | Important notes |
|---|---|---|---|
| Starter | ₹1,499 | ~150 assets, up to 3 users, core rental lifecycle and actions | Free trial; verify low-end retention against cheap rental ERPs. |
| Growth | ₹3,999 | ~1,000 assets, up to 10 users, vendors and automation | Charge only if productivity value is demonstrable. |
| AI voice | Metered add-on | Per call/minute or monthly cap | Telephony, speech, LLM, support and compliance costs separate. |
| Advanced / custom | To determine | Branches, higher limits, integration needs | Not an MVP requirement. |

All pricing and usage allowances are `HYPOTHESES`. Tax, channel transport fees, payment gateway fees and implementation services must be modeled before real launch.

### 7.2 Go-to-market without customer calls

- **Discoverability:** targeted landing pages for laptop rental software, QR laptop handover, rental extension, laptop inventory tracking and rental return reconciliation. Verify keyword interest; do not assume volume.
- **Self-serve acquisition:** trial workspace with sample devices, a CSV asset import, and a guided "complete a rental" checklist.
- **Proof:** short videos showing scan-to-handover, replacement and return reconciliation; a public interactive walkthrough using fictional data.
- **Lead magnet:** free downloadable rental inventory sheet and asset label generator linking to an import migration path.
- **Measurement:** instrument anonymous funnel events, first rental completion, weekly active operators, plan interest, paid conversion and churn reasons. No paid-ads scale until activation is proven.
- **Validation without interviews:** run a landing page and a small functional vertical slice; accept paid self-serve trials from strangers as stronger evidence than social votes.

### 7.3 Assumptions that could invalidate the project

- Small rental operators primarily need ultra-cheap inventory + billing and will not pay for workflow execution.
- Market demand is mostly enterprise-led sales, creating a poor fit for no-call acquisition.
- Onboarding existing serial numbers and rental balances is too costly for a solo founder to support.
- Operators mostly use informal communication and refuse to capture proof at handover.
- Current competitors already deliver equally simple mobile Smart Actions.

---

## 08 Metrics, phased releases and operating risks

### 8.1 North star and supporting measures

> **North-star metric:** Number of rental lifecycle events completed with verified asset/custody state and without manual reconciliation corrections, measured per active organization per month.

| Metric | Definition / use |
|---|---|
| Activation | Share of new workspaces importing/creating assets AND completing a legitimate first rental. |
| Weekly business activity | Organizations completing real rental or action events in a rolling seven days. |
| Verified handover rate | Verified dispatch/return events divided by eligible events. |
| Action completion rate | Approved Smart Actions completed with required proof, excluding cancellations. |
| Return timeliness | Overdue unit-days divided by eligible rentable unit-days; define exceptions. |
| Asset utilization | Billable rentable days divided by eligible available days; transparent denominator. |
| Automation assistance | Operator minutes or corrections saved per AI-assisted action, with baseline. |
| Paid conversion / retention | Trials that pay, monthly retention and expansion, net of refunds. |

### 8.2 Roadmap and exit criteria

| Phase | Focus | Evidence required before advancing |
|---|---|---|
| Discovery / prototype | Market wording, direct competitor demos, sample UI, core rules, landing and self-serve demo. | Users can understand intended value and begin an actual flow. |
| MVP core (P0) | Org/onboarding, assets, rentals, custody, Smart Actions, vendors, basic finance and minimal AI text intake. | End-to-end real-device flow passes edge cases without manual DB changes. |
| Product-market signal | Public distribution, paid self-serve pilots, instrumentation, onboarding fixes. | Independent paying businesses repeatedly use verified workflows. |
| P1 expansion | Vendor automation, recurring charges, analytics, document OCR, voice notes and approved AI calling. | Demand and economics support each added feature. |
| P2 expansion | Marketplace-style storefront, branches, integrations, advanced profitability and new equipment verticals. | Retention and expansion justify deeper scope. |

### 8.3 Risk register

| Risk | Impact | Mitigation |
|---|---|---|
| Employer IP / ticketing overlap | High | Independent implementation; narrowly typed rental actions; legal/IP agreement review. |
| Weak willingness to pay | High | Self-serve paid pilot before broad roadmap investment. |
| Price competition | High | Demonstrate time saved in execution and reconciliation, not feature count. |
| Inventory or money corruption | High | Transactional business rules, audit history, idempotency and reconciliation tests. |
| Consumer data/privacy exposure | High | Strict tenant/role boundaries, scoped links, retention controls and policy review. |
| AI overpromising or hallucinations | High | Human approvals, controlled tools, manual fallback and answer restrictions. |
| WhatsApp/telecom restrictions | Medium/High | Use compliant providers; gate outbound AI calls behind legal and operational review. |
| Onboarding complexity | High | CSV migration, demo data, workflow checklists and reversible import. |
| Single founder support overload | Medium | Keep modular MVP, no bespoke connectors, visible diagnostics and usage limits. |

---

## 09 Requirements for the technical architecture

### 9.1 Mission

> Evaluate and design the technical system for Gearlivo using this document as the **product** source of truth. Do not silently change the target buyer, remove critical asset invariants, or assume a tech stack has already been selected.

### 9.2 Technology-neutral engineering constraints

- **Tenant isolation:** every customer business has strong logical isolation; no cross-tenant reads, shared URLs or data leakage.
- **Identity and permissions:** separate internal role grants from external purpose-limited invitations and customer-link access.
- **Asset correctness:** prevent overlapping reservations; maintain auditability and correct state transitions despite concurrent staff updates.
- **Connectivity:** mobile handover/photo capture should behave predictably offline; eventual sync must not overwrite conflicting authoritative server state.
- **Financial correctness:** idempotent amount updates, reversible adjustments, no duplicate collection/refund, transparent effective-dated pricing.
- **Communication delivery:** queues/retries, failed-notice visibility, opt-out and consent, deduplication of reminders.
- **AI isolation:** no agent directly mutates core records without validated tools and approvals; strong redaction and provider boundaries.
- **Operational readiness:** backups/recovery, monitoring, observability, access logs, data export and maintainable deployment for a solo founder.
- **Cost discipline:** model storage per asset-photo, messages, AI tokens, voice minutes and typical monthly hosting; choose build-vs-buy consciously.
- **Growth path:** handle multiple organizations, 1,000+ assets per early customer, and later data volumes without premature microservices.

### 9.3 Required architecture outputs

1. Architecture decision record with at least two backend/database approaches and realistic tradeoffs.
2. Bounded contexts/module boundaries and canonical domain model with data ownership and key invariants.
3. Asset lifecycle, reservation concurrency, custody events, Smart Action state machine and financial adjustment design.
4. Offline-first or online-first mobile strategy with conflict resolution, retries and security tradeoffs.
5. Identity/multi-tenancy model including expiring customer/vendor links and permission test matrix.
6. API/event contracts, background job architecture, provider integrations and outbox/idempotency design.
7. AI orchestration design: tool schema, review gates, evaluation, call handoff and usage metering.
8. Deployment, monitoring, backups, estimated monthly costs at three usage levels and operational failure recovery.
9. Incremental MVP delivery plan with P0 dependency graph, test strategy and migration options.
10. List of questions blocking implementation vs decisions that can be safely deferred.

### 9.4 Nonfunctional targets to evaluate (provisional)

Targets below are **suggested** acceptance starting points, not contractual promises. Justify or revise them based on cost and usage assumptions.

| Dimension | Initial target / expectation |
|---|---|
| Perceived responsiveness | Key mobile lookup/scan interactions should feel immediate with a local UI; normal online screens aim for p95 under ~2.5 seconds at trial scale. |
| Service uptime | Provide an explicit operational availability objective and plan for degraded external services. |
| Data recovery | Define RPO/RTO, backup verification and restore drills; choose acceptable cost-aware thresholds. |
| Offline behavior | Users can see queued/pending/rejected sync actions; never show a queued custody change as confirmed. |
| Auditability | No unlogged changes to custody, money or action approval outcomes. |
| Privacy / security | Encrypt in transit and at rest, implement least privilege, user/session revocation, retention and data export paths. |
| Accessibility | Keyboard-friendly admin flows, readable mobile touch targets, clear status text independent of color. |
| Testing | Conflict, partial return, payment retry, vendor-link misuse and AI failure must have repeatable automated test cases. |

### 9.5 Decisions that must not be assumed

- No prescribed use of Node.js, Rust, Go, React Native, Next.js, PostgreSQL, MongoDB, Prisma, Redis, queues or serverless platforms. Recommend on merits.
- No obligation to build native mobile and web apps in parallel if a staged approach better meets product goals, provided the one-product experience is preserved.
- No assumption that WhatsApp or AI calling can be used instantly without registration/provider and consent work.
- No assumption that all P0 features ship simultaneously; identify the minimum coherent slice and dependencies.
- No assumption that competitor claims or pricing prove a market gap or customer willingness to pay.

### 9.6 Copy-ready technical brief

> Design Gearlivo, a mobile-first multi-tenant rental and service operations SaaS for independent Indian B2B laptop/IT equipment rental providers. Use this PRD as the product scope. Architecture is not selected. Prioritize serial-level asset correctness, contract/rental state, concurrent reservations, append-only custody evidence, typed Smart Actions (deliver, repair, replace, extend, collect, inspect, return), basic finance and vendor execution via secure external links. AI proposes actions but cannot commit money or inventory without validated policies/approvals. Customers must not install an app. Do not build general ticketing. Produce an architecture tradeoff analysis, domain model, data model, action state machines, offline/sync strategy, auth and tenancy, APIs and events, integration plan, cost estimates, architecture decision records, test matrix and phased delivery plan. Explicitly distinguish requirements, design choices and assumptions. Challenge any product contradictions before implementation.

---

## 10 Research references and glossary

### 10.1 Public research sources (checked 22 October 2026)

1. Kivotex official product and pricing — <https://kivotex.com/pricing>
2. Booqable official pricing and feature matrix — <https://booqable.com/pricing/>
3. EZRentOut official feature overview — <https://ezo.io/ezrentout/features/>
4. Rentman official pricing and feature matrix — <https://rentman.io/pricing>
5. SPURGE Rentals operator workflow — <https://spurge.rentals/inside-spurge-rentals/>
6. TRAI official sender and consent guidance — <https://www.trai.gov.in/advice-to-senders>
7. PIB: September 2026 TRAI commercial communications update — <https://www.pib.gov.in/PressReleasePage.aspx?PRID=2311989&lang=2&reg=48>
8. MeitY official DPDP Rules 2025 repository — <https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa?pageTitle=Digit>
9. India Code: DPDP Act 2023 — <https://www.indiacode.nic.in/indiacode/handle/123456789/22037?view_type=browse>

**Research limitations:** competitor websites are marketing materials; this document does not report a verified market share, TAM/SAM/SOM or independently validated conversion rate. Regulatory notes flag review work and are not legal advice.

### 10.2 Glossary

| Term | Product meaning |
|---|---|
| Asset unit | One physical serialized rentable device, e.g., laptop with unique serial/asset label. |
| Catalog item | A model or SKU used to group multiple asset units. |
| Rental | Commercial agreement for use of one or more assets across dates and pricing terms. |
| Custody | The party currently responsible for physical possession of an asset. |
| Asset movement | Recorded custody/location transition with evidence and actor identity. |
| Smart Action | Typed device/rental transaction with lifecycle, owner and verifiable outcome. |
| Availability | Business eligibility to reserve an asset for a date window. |
| Readiness | Condition/inspection eligibility for a returned or serviced asset to be re-rented. |
| P0 / P1 / P2 | Initial usable MVP / next release candidates / future optional scope. |
| Verified / Hypothesis / Open | Evidence/decision classification used to avoid mistaking assumptions for facts. |

---

> **Final product statement:** Gearlivo helps independent laptop rental operators run each device from booking to return — including approvals, service, vendors, evidence and money — through one simple action-oriented system, with AI handling routine interpretation and follow-up instead of replacing operational controls.
