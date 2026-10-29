# Data export and integrations — outline spec

- **Kind:** Outline
- **Status:** Outline
- **Date:** 2026-10-29
- **Research:** [notes](../../research/data-export-and-integrations.md)
- **PRD IDs owned:** FND-07 (P1), FIN-08 (P1), CFG-03 (P2)
- **Reserved prefix:** `DXI-` (requirements, when promoted) · key rules `DXI-K01…DXI-K10`
- **Non-overlap verdict:** RESHAPE, CLEAR after the reshape per the research note (CFG-03 only: webhooks and connectors are a fixed event catalogue, never an automation builder). FND-07 and FIN-08 are CLEAR.

An outline records intent, rules and risks so nothing is forgotten. It is **not** buildable: promote it to a full spec ([_template.md](../_template.md)) first.

## 1. Job to be done

- **Owner:** "Give me all my data, and let my accountant get invoices and payments into Tally or Zoho without retyping."
- **Accountant (external, no login):** receives a file or a feed they can import; Gearlivo is never the statutory book (FIN-08).
- **Evidence that would show the need:**
  - Trial or paid orgs ask for "export to Tally" or "backup" in support requests or exit surveys.
  - Churn reasons that mention data lock-in.
  - At least one customer with their own system asking for an API or webhook.
- The prototype `integrations` screen shows the intended entry point.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Workspace export: structured core records (assets, customers, rentals, ledger, custody history) as a downloadable bundle, owner-requested (FND-07) | Operational CSV by customer, asset and date range (P0) → `home-and-reports` (`export.request`, RPT-03). DXI extends it, never replaces it |
| Accounting export for Tally and Zoho: invoices, payments, reversals, customers in each tool's import format (FIN-08) | GST computation, e-invoice, filing, chart of accounts → never (external accounting stays statutory truth); formal tax invoice → [payments-and-tax-invoices](../payments-and-tax-invoices/spec.md) |
| Scoped API keys (read-first) and outbound webhooks with a fixed, versioned event catalogue (CFG-03) | A generic rule/automation builder, "if this then that", custom event types → never |
| Third-party connectors chosen one at a time from evidence (Tally first, Zoho second) | A connector marketplace → parked until paying demand |
| Export and key audit trail; export history list | Bulk import → `onboarding-and-import` (FND-04) |

## 3. Key rules and invariants

| ID | Rule |
|---|---|
| DXI-K01 | Exports are read-only snapshots. Money is exported as integer paise with the ledger entry type from [vocabulary §10](../_vocabulary.md#10-money); reversals appear as their own rows, never netted away. Accounting files (Tally, Zoho) need decimal rupees, so paise are converted only at the file boundary, by one documented rule per connector. Each connector also owns its date format. |
| DXI-K02 | An export is requested by an authorized user, runs as a background job, and is delivered as a time-limited download link on R2. Requesting the same export twice with the same `command_id` creates one job (idempotency). |
| DXI-K03 | Every export, key creation, key revocation and webhook change writes an audit event with actor, scope and time. Exports of personal data record what was included. |
| DXI-K04 | Tenant isolation: an export or API key can only ever read one org. Row-level security applies to the job's database role, not just the UI. |
| DXI-K05 | Accounting exports never claim to be a tax document. Each file is stamped with the generating time, the ledger cut-off and the statement "Gearlivo draft figures; your accounting system is the statutory record". |
| DXI-K06 | Re-exporting a period is deterministic and carries a stable external reference per ledger entry and one stable display name per customer, so an accountant can re-import without duplicates and without splitting a customer into two (both tools match customers by name). |
| DXI-K07 | API keys are scoped by resource and verb (`<resource>.<verb>`), shown once, stored hashed, expire, and can be revoked. P1 keys are read-only; write access needs a separate decision. |
| DXI-K08 | Webhooks cover a fixed catalogue of rental events (for example rental completed, payment recorded). Events are versioned (`v1`), signed, retried with backoff, and delivered at least once with an event id so receivers can dedupe. A receiver that keeps failing past the retry window is paused and the owner is told in the app; it is not retried forever. |
| DXI-K09 | A webhook or API call can never approve money, release a deposit or change custody. It can only read or request a typed command that still needs human approval (PRD §5.1 invariant 5). |
| DXI-K10 | Customer contact details leave the system only in exports the owner role requests; consent and DLT preferences travel with the contact row. |

## 4. Dependencies

- **Specs (P0 prerequisites):** `home-and-reports` (`export.request`, RPT-03), [rental-finance](../rental-finance/spec.md) (ledger, invoices, receivables), [workspace-and-team](../workspace-and-team/spec.md) (owner role, permission keys), [search-and-history](../search-and-history/spec.md) (audit trail), [commands-and-sync](../commands-and-sync/spec.md) (idempotent online-only commands).
- **ADRs:** [ADR-0005](../../architecture/adr/0005-api-hono-rpc-openapi.md) (API and OpenAPI), [ADR-0006](../../architecture/adr/0006-identity-authorization-tenancy.md) (scoped keys, tenancy), [ADR-0009](../../architecture/adr/0009-object-storage-r2.md) (export files), [ADR-0010](../../architecture/adr/0010-jobs-outbox-email.md) (jobs and outbox for webhook delivery).
- **External:**
  - Tally import format (XML/TDL voucher import) and Zoho Books API; confirm current docs before promotion.
  - Accountant review of which fields they actually need.
  - Data-protection review of workspace-wide export of personal data.

## 5. Non-overlap

| Drift risk | Reshape, or why it's parked |
|---|---|
| Webhooks grow into a "when X happen, do Y" automation builder | Fixed event catalogue and fixed payloads, versioned. No user-defined triggers, filters beyond event type, or actions. Cross-action chains are a separate gated item in `policies-templates-and-custom-roles` (ACT-10) |
| Connectors become accounting software (journals, chart of accounts, GST) | Export files only; external system stays source of statutory truth (FIN-08 guardrail) |
| An integration API lets third parties post free-form messages or tasks | API has no message or generic-record endpoints. Only rental-domain resources |
| Export becomes a reporting builder | Fixed export shapes. Analytics stays in `insights-and-analytics` |

## 6. UI sketch

- **Settings > Integrations** (web only, owner): `DXI-S01` Integrations overview with Data export, Accounting export, API keys and Webhooks sections. Lives under the Settings item of the [app shell](../app-shell/spec.md) sidebar.
- `DXI-S02` Export request sheet (scope, date range, format) and export history list.
- `DXI-S03` Accounting export wizard (choose Tally or Zoho, period, preview counts, download).
- `DXI-S04` API keys and webhook endpoints (create, rotate, revoke, delivery log).
- Composites: `DataTable`, `PrimaryActionBar`, `DisabledReason`, `ConfirmDangerous` (revoke key), `EmptyState`, `ErrorState`, `StateBadge` for job status, `OrgDate`, `MoneyAmount`.
- No mobile screens.

## 7. Languages (H-24)

- Admin UI strings and error messages in all 7 locales.
- Export column names and event names stay in English identifiers so downstream tools are not broken. A human-readable header row in the owner's locale is optional.
- Dates in ISO 8601 with offset, amounts in paise or decimal rupees with Latin digits (guardrails §5 rule 2). Customer names and addresses are exported exactly as stored in their original script (rule 5).
- Accounting files follow the target tool's own language requirements, not the UI locale.

## 8. Open questions

| ID | Question | Proposed default |
|---|---|---|
| DXI-OQ-01 | Tally first or Zoho first? | Tally first: more common among Indian SMB rental businesses; confirm with demand evidence. A competitor (EZRentOut) lists Tally, Zoho and QuickBooks together, which supports Tally first and does not argue for a marketplace |
| DXI-OQ-02 | Direct API push to Zoho/Tally, or file export only? | File export first; push connector only after a paying request |
| DXI-OQ-03 | Does the full workspace backup include evidence files (photos, video)? | Records plus an evidence manifest with signed links by default; full media archive on request |
| DXI-OQ-04 | Can staff other than owner export? | Owner only for workspace export; `finance.read` full scope for accounting export |
| DXI-OQ-05 | Are API keys writable in the first release? | No: read-only |
| DXI-OQ-06 | Plan gating: which plan gets API and webhooks? | Growth and above; exports on all plans (PRD §7.1 is a hypothesis) |
| DXI-OQ-07 | Which voucher fields does Tally need, and must the party ledger exist before import? Which columns does Zoho's payments import take? | Verify with an accountant sample file and Zoho's in-product sample file before promotion |

## 9. Promotion criteria

- At least 5 paying orgs ask for accounting export, or 3 ask for API/webhooks, in tracked requests.
- P0 `rental-finance` ledger and `export.request` are shipped and stable for one billing month.
- Accountant review of the field mapping is done for at least one target tool.
