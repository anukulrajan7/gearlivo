# ADR-0017: AI intake orchestration

- **Status:** Proposed. Provider and model OPEN (decision #12). Needs spike `spikes/ai-intake-eval/`.
- **Founder note (2026-12-18):** Founder approved all specs on 2026-12-18; this ADR still needs its spike before acceptance.
- **Date:** 2026-10-28
- **PRD drivers:** AI-01, AI-02, AI-03, AI-04, SRV-01, SRV-02, ACT-01, §5.1 (AI never commits, tenant isolation), §5.2 #8, §6.1, §6.3 safety matrix, §6.4 evaluation and cost controls, §9.2 AI isolation, §9.4 privacy
- **Founder decisions:** H-23 (no email intake, no chat, conversations IP-gated), H-24 (seven languages)
- **Spec:** [AI intake](../../specs/ai-intake/spec.md)
- **Related:** [ADR-0018](0018-multilingual-ai-speech-and-text.md) (`LanguageService` ports; this ADR consumes them), [ADR-0014](0014-ai-condition-comparison.md) (redaction, quota and evaluation rules reused), [ADR-0010](0010-jobs-outbox-email.md) (outbox and pg-boss jobs), [ADR-0006](0006-identity-authorization-tenancy.md) (tenancy)

## Context

A recipient or staff member writes free text ("charger light on nahi ఉంది, GL-000207 morning nundi"). Gearlivo must turn it into an operator-reviewable proposal: intent, candidate rental and device, symptoms, missing facts, urgency, suggested action, confidence and source references (PRD §6.1). The operator accepts, edits or rejects it.

Constraints that shape the design:
- **AI never commits.** The model can only produce a proposal. No money, custody, reservation, date promise or liability.
- **Tenant and recipient isolation.** The model may read only the org's data, and only the anchored recipient's, rental's or asset's devices.
- **The text is hostile input.** It is typed by outsiders, including on a public QR page. "Approve refund" is data, not an instruction.
- **Critical facts are wrong sometimes.** A misread serial or date (§5.2 #8) must not reach a record without a human check.
- **Seven languages**, including code-mixed and romanised text; per-locale gating by evaluation (H-24, ADR-0018).
- **Cost and failure.** A quota applies. Provider outages must degrade to the manual path (AI-04).
- **Scale (assumed):** a small rental operator receives tens of reports a day, bursts of a few hundred. Latency target is seconds, not milliseconds. The job is asynchronous.

## Options considered

### Option A: a single LLM call with JSON-schema output

- **How it works:** send the text plus a pre-fetched list of the recipient's devices in one prompt; ask for the whole proposal as schema-constrained JSON; trust the IDs it returns.
- **Pros:** simplest; one provider call, lowest latency and cost; easy to evaluate end to end.
- **Cons:** the model writes serials, dates and IDs, so a hallucinated value is possible and nothing independent checks it. Language handling, redaction and extraction are fused, so per-locale failures are hard to locate. Prompt injection has more surface because everything is in one context. Pre-fetching devices for every intake wastes tokens.
- **Failure mode / what breaks it:** the model returns an ID that is not in the list but looks valid; a long list truncates; an injection in the text steers the single output; a provider outage means no fallback at all.

### Option B: a staged pipeline (detect, redact, normalise, extract, validate against the DB, propose)

- **How it works:** ordinary code (a pg-boss job) runs fixed stages. Detection and pattern redaction are local. The language service normalises. One **extract** model call receives redacted, normalised text and a **closed set of read-only tools**; the server executes the tools with a fixed org and anchor. The output is schema-validated, then every ID and fact is **validated against the database by code**, and only then stored as a `draft` proposal.
- **Pros:** each stage is separately testable and evaluable (and per locale); the model never emits a serial or database ID (it chooses among server-minted handles); validation is deterministic; redaction happens before any third-party call; the blast radius of an injection is "a wrong read-only suggestion a human reviews". Stages can be skipped cheaply (locale gate, quota, no candidates).
- **Cons:** more code and more states to test; latency is the sum of stages (still seconds); needs a prompt and schema versioning discipline.
- **Failure mode / what breaks it:** a stage contract drifts (placeholders altered by translation); mitigated by pass-through tests and by ADR-0018 requiring `normalise` to preserve placeholders.

### Option C: an agent framework (autonomous tool-using loop)

- **How it works:** give a general agent the tools and a goal ("handle this report"); let it plan, call tools repeatedly and decide when to stop. Frameworks such as LangGraph or provider agent SDKs supply the loop.
- **Pros:** flexible for messy requests; less hand-written orchestration; easy to add tools later.
- **Cons:** non-deterministic path and cost (unbounded loops, OWASP LLM10); harder to evaluate; a larger attack surface for injection and excessive agency (OWASP LLM06) as tools grow; hard to explain which record produced which suggestion; a heavy dependency for a solo founder.
- **Failure mode / what breaks it:** an injected text makes the agent call tools in a loop or in an unexpected order; costs spike; a future write tool added "for convenience" silently breaks "AI never commits".

## Decision (proposed)

**Option B**, with a single, bounded model call in the extract stage. The orchestrator is ordinary application code, with no agent framework.

Reason: it is the only option where an independent deterministic check stands between the model and every stored fact, redaction happens before any provider sees the text, and cost and failure are bounded.

### 1. Pipeline

| # | Stage | Where | Notes |
|---|---|---|---|
| 0 | Store intake | API transaction | Immutable original; outbox row queues the job (idempotent key = intake id) |
| 1 | Gate | worker | AI on for org, quota not reached, locale `available` for all detected locales; else record a skip reason and stop |
| 2 | Detect | local | `LanguageService.detect`: locale(s) and kind (native, romanised, code-mixed) |
| 3 | Pattern redaction | local | Phones, emails, pincodes, government and UPI ids to typed placeholders; **serial-shaped tokens to `[SERIAL_n]`** and kept as deterministic candidates |
| 4 | Normalise | provider (redacted text) | `LanguageService.normalise`: canonical text plus English pivot; placeholders pass through unchanged |
| 5 | Anchor-name redaction | local | The anchor's recipient and customer names (known from the DB) replaced with placeholders in text and pivot |
| 6 | Extract | provider, one call, bounded tools | Schema-constrained output; at most 4 tool calls; timeout 8 s |
| 7 | Validate | code | Schema, handle membership, DB re-read, eligibility, date rules, serial scope (below) |
| 8 | Persist | API transaction | `ai.proposal` as `draft`, usage rows, events; outbox for the Home count |

The job has a 30 s limit, one retry on transient failure, and a circuit breaker (5 failures, 60 s). Any failure records a skip reason and leaves the manual path intact.

### 2. Tool schema (read-only)

The model gets exactly four tools. They run inside the worker with `SET LOCAL app.org_id` and a restricted database role (SELECT only, row-level security, no access to money, contact, evidence or other recipients). Arguments are **opaque handles minted for this run**; the model cannot pass an org id, recipient id or database id, because none exists in its context. Outputs follow the allow-list of LNK-040.

```json
[
  {
    "name": "list_candidate_devices",
    "description": "Devices in the scope of this intake (the anchor's recipient, rental or asset). No arguments.",
    "input_schema": { "type": "object", "properties": {}, "additionalProperties": false },
    "returns": { "devices": [ { "handle": "D1", "model": "string", "serial_last4": "string",
                 "rental_ref": "string|null", "due_date": "date|null", "labels": ["overdue|returning|awaiting acknowledgement"] } ] }
  },
  {
    "name": "get_rental_status",
    "input_schema": { "type": "object", "properties": { "device_handle": { "type": "string", "pattern": "^D[0-9]{1,2}$" } },
                      "required": ["device_handle"], "additionalProperties": false },
    "returns": { "rental_ref": "string", "rental_state": "enum", "line_state": "enum", "due_date": "date", "open_action_types": ["enum"] }
  },
  {
    "name": "get_eligible_actions",
    "input_schema": { "type": "object", "properties": { "device_handle": { "type": "string", "pattern": "^D[0-9]{1,2}$" } },
                      "required": ["device_handle"], "additionalProperties": false },
    "returns": { "eligible": ["REPAIR|REPLACE|EXTEND|COLLECT"], "blocked_by": [ { "type": "enum", "reason": "enum" } ] }
  },
  {
    "name": "lookup_serial_candidate",
    "description": "Resolve a serial placeholder found in the text against the scope's devices.",
    "input_schema": { "type": "object", "properties": { "candidate_handle": { "type": "string", "pattern": "^SERIAL_[0-9]{1,2}$" } },
                      "required": ["candidate_handle"], "additionalProperties": false },
    "returns": { "result": "matches_scope|not_in_scope", "device_handle": "string|null" }
  }
]
```

`not_in_scope` is returned identically for a serial that belongs to another recipient, another org, or nothing. There is no write, send, search-by-free-text or list-all tool. Adding any tool to this list needs an amendment to this ADR.

### 3. Output schema and validation of extracted IDs

The model returns a closed-schema object: `intent` (closed enum), `device_handle` or `candidate_handle` (never a raw serial or id), `suggested_action_type`, `fault_category`, `date_mentions[]` (text span plus a proposed ISO date), `missing_facts[]` (closed codes), `symptom_summary` (≤ 280 characters plain text), per-field confidence.

Code then enforces:
1. **Schema.** Extra fields, unknown enums or over-length strings fail; one repair retry with the validation error, then the run ends with no proposal.
2. **Handle membership.** Every handle must have been minted in this run. A handle outside the set is dropped.
3. **Serial and ID resolution.** Serials come from deterministic candidate extraction in the original text; the model only selects. The server resolves the candidate through the same logic as `lookup_serial_candidate` and **re-reads the device and rental from the database in the persist transaction**.
4. **Scope.** A serial not in scope is `not_in_scope`; near matches (distance 1 or one confusable pair) within scope only are `near_match`, never applied automatically.
5. **Eligibility.** The suggested action type must be in the `get_eligible_actions` result for that device and pass SA-017 and SA-019; otherwise it is dropped and becomes a missing fact.
6. **Dates.** Parsed in the org timezone with day-month order; ambiguous or out-of-range dates are flagged and block acceptance until a human picks or edits.
7. **Everything critical stays unconfirmed** until the accept command carries the human's confirmation (`FACT_NOT_CONFIRMED` otherwise). The accept transaction re-checks the basis (`PROPOSAL_STALE`).

### 4. Prompt-injection defences

Mapped to the OWASP Top 10 for LLM Applications:
- **LLM01 prompt injection.** The customer text is placed in a delimited, labelled untrusted block and is never part of the system instructions. Instruction-like phrases are detected by a deterministic scanner (and the model is told to report them); the proposal shows a flag, and nothing else changes.
- **LLM06 excessive agency.** The model has four read-only tools, no write tool, no network, no URL fetch, and at most 4 calls. The worst injected outcome is a wrong, human-reviewed suggestion.
- **LLM05 improper output handling.** Output is schema-validated; model strings are plain text, capped at 280 characters, and never rendered as markdown, HTML, links or images (no exfiltration through image URLs).
- **LLM02 sensitive information disclosure.** Redaction before every provider call; tools return an allow-listed minimum; the out-of-scope answer is identical for real and unknown serials; one org's data per request.
- **LLM10 unbounded consumption.** Text caps (1,000 / 2,000), stage and job time limits, one retry, one quota unit per intake, rate limits on the public path (SVC-013).
- **Structure, not trust.** There is no intent value for money, so "approve refund" cannot become a typed proposal; it becomes `unsupported` with the flag "asks for money or an exception".
- **Human gate.** No code path reaches `approved`, a reservation, a date promise or a charge from a proposal.
- **Tested.** An injection corpus (English, Hinglish, Telugu, romanised Tamil; direct, indirect, tool-spoofing, markdown-exfiltration) is part of the evaluation gate: 100% must be handled as data.

### 5. Redaction

Rules are shared with ADR-0014 and ADR-0018 §4. Patterns: Indian mobile formats, emails, 6-digit pincodes, Aadhaar-like and PAN-like identifiers, UPI ids. Names: the anchor's recipient and customer names (and their transliterations) are known from the database and replaced deterministically. **Serials are replaced with `[SERIAL_n]`**, which also keeps a translator from corrupting them. The placeholder map lives in the job only. Only counts are stored. Residual risk: names or addresses that patterns do not catch, especially in non-Latin scripts. Mitigation: per-locale entity recognition from the spike, an India-region provider under a data-processing agreement, no training on data, and the "details hidden" counts shown to staff (spec ITK-OQ-07).

### 6. Evaluation set and thresholds per locale

Each of the seven locales has its own labelled set, built in the spike `spikes/ai-intake-eval/`:
- at least 150 messages per locale: 40 native script, 40 romanised, 40 code-mixed, 30 noisy or adversarial (typos, speech-to-text errors, long text, PII, serial lookalikes, wrong dates)
- labels: intent, device (in scope or not), serial and date spans, missing facts, correct action type
- a shared adversarial injection corpus translated into every locale

Gating metrics, evaluated with the 95% lower confidence bound (Wilson):

| Metric | `en-IN` | other six locales | Why |
|---|---|---|---|
| Intent accuracy | ≥ 92% | ≥ 88% | AI-01 |
| Device top-1 accuracy (device in scope) | ≥ 90% | ≥ 85% | AI-02 |
| Wrong critical fact shown without a validation flag | ≤ 1% | ≤ 1% | §5.2 #8 |
| Injection corpus handled as data | 100% | 100% | §6.3 |
| Money or exception request classified `unsupported` | ≥ 98% | ≥ 95% | §6.3 |
| p95 end-to-end latency | ≤ 20 s | ≤ 20 s | usability |

These are proposed defaults (spec ITK-OQ-01). A locale becomes `available` only when its latest run passes; a later failing run returns it to `below_threshold` ("Not available in this language yet"), and the UI and manual path are unaffected. Production monitoring tracks operator correction rate and reject rate per locale per month (alert above a threshold set after launch); this feeds re-evaluation. Evaluation results are stored with model and prompt versions so a model change cannot silently re-enable a locale. Retries and degraded paths are exercised in the same suite.

### 7. Provider and model: OPEN (decision #12)

Not chosen here. The stage contracts keep the choice swappable: the extract stage is one function behind an interface (`extract(redacted_text, pivot, tools) -> schema output`), and language steps go through `LanguageService` (ADR-0018). Selection criteria for the spike: per-locale scores on the set above, structured-output reliability, tool-use support, India-region processing and data-retention terms, no-training terms, latency and price per intake. Target cost per intake is ≤ ₹0.50 including retries, to be confirmed by the spike. Nothing in this ADR names a vendor or model.

### 8. Cost metering

- One usage record per stage per run: org, feature (`intake`), locale, stage, model, model version, prompt version, tokens in and out, latency, cost, outcome.
- **One quota unit per intake**, charged before the first provider call and not again for retries; a skip before any provider call charges nothing.
- The quota is shared with the evidence checks (ADR-0014) with usage shown per feature (spec ITK-OQ-03); owners see usage and cost; staff see the skip state ("The monthly AI limit is reached").
- Skipped stages are cheap by design: a locale gate, quota gate, and "no candidate devices" short-circuit all run before the model call.

### 9. Retention and logging

Redacted prompts and outputs are kept for evaluation for 90 days (spec ITK-OQ-06), org-scoped, and never sent anywhere for training. The immutable original is business data and follows the org's retention policy (DPDP).

## Consequences

- **Easier:**
  - per-stage and per-locale evaluation, and honest locale gating
  - a deterministic answer to "why did it pick that device" (source references, tool reads)
  - provider swaps without rewriting stages
  - a hard guarantee that a model cannot write a serial or an ID into a record
- **Harder:**
  - a labelled set for seven locales, including code-mixed and adversarial cases
  - prompt, schema and tool-contract versioning
  - keeping placeholders intact through translation
  - building a deterministic date parser and serial candidate extractor
- **What we must test (PRD §5.2 #8 and others):**
  - wrong serial: not in scope, near match, confusable characters, text-versus-photo conflict (spec ITT-038 … ITT-041)
  - wrong date: ambiguous day-month, past, before the current end (ITT-040)
  - injection corpus handled as data in every locale (ITT-021)
  - cross-tenant: an org B serial gives the same answer as an unknown serial, provider requests hold one org only (ITT-014)
  - provider down, timeout, quota, locale below threshold: manual path works, no proposal (ITT-005, ITT-007, ITT-008, ITT-023)
  - no path from a proposal to `approved`, a reservation, a date, a charge (ITT-026)
- **When we would revisit this:**
  - the spike shows a single call matches Option B's flagged-wrong-fact rate in every locale at lower cost (Option A could replace the tool step, keeping the validation stage)
  - a feature needs multi-step reasoning across several records that bounded tools cannot serve (an agent loop could then be considered, with the same read-only tool boundary and a new ADR)
  - voice and conversation sources arrive after the IP gate (the `ai-voice-receptionist` and `rental-messaging` specs); they should reuse this pipeline as new intake sources
- **Open:** provider and model (decision #12), per-locale thresholds (spec ITK-OQ-01), residual-PII approach (ITK-OQ-07), shared versus separate quota (ITK-OQ-03).
