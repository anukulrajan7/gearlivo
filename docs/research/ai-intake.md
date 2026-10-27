# Research: AI intake

- **Spec:** [ai-intake](../specs/ai-intake/spec.md)
- **ADR:** [0017 AI intake orchestration](../architecture/adr/0017-ai-intake-orchestration.md)
- **Date:** 2026-10-28
- **Non-overlap verdict:** **RESHAPE → CLEAR.** "Paste a customer message and let AI make a task" is the core of helpdesk and inbox software, so the first shape overlapped. After the reshapes below, every intake is anchored to a recipient, rental or asset, the output is a typed Smart Action proposal, nothing is sent back, and there is no email, chat or thread.

## Job to be done

A small laptop-rental operator gets fault reports and requests in typed text, often in Hindi, Telugu, Tamil or a mix with English. They need to know which laptop is meant, whether it is out on a rental, what is missing and what to do next, without re-reading and retyping (PRD §6.1, AI-01…AI-04).

## Public sources consulted

Sources are named from public knowledge; links and section numbers are to be re-checked against the live pages before this spec is Approved (no live fetch was done for this draft).

| Source | Used for |
|---|---|
| OWASP Top 10 for LLM Applications (genai.owasp.org), items LLM01 Prompt Injection, LLM02 Sensitive Information Disclosure, LLM05 Improper Output Handling, LLM06 Excessive Agency, LLM10 Unbounded Consumption | The threat model for text typed by outsiders. Drives: text as data, read-only tools, plain-text output, redaction, caps and quotas (ITK-012, ITK-014, ITK-022, ITK-023, ITK-024) |
| OWASP Cheat Sheet Series, "LLM Prompt Injection Prevention" | Delimited untrusted input, least-privilege tools, output validation, human approval for impactful actions (ITK-022, ITK-028) |
| Greshake et al., "Not what you've signed up for: Compromising Real-World LLM-Integrated Applications with Indirect Prompt Injection" (2023) | Why injected text in data channels can steer a tool-using model, so the worst reachable outcome must be harmless. We removed every write tool |
| Provider documentation on structured outputs and tool use (JSON-schema constrained output; examples from several vendors, none chosen) | A closed output schema and validated tool arguments are standard practice. The provider remains OPEN (decision #20) |
| Wilson score interval (public statistics reference) | Gating locales on the lower confidence bound of accuracy, not the point estimate, with smaller per-locale sets (ADR-0017 §6) |
| India Digital Personal Data Protection Act, 2023 (public text) | Purpose limitation, data minimisation and processor terms; drives redaction before provider calls and retention limits (ITK-012, ITK-OQ-06, ITK-OQ-07) |
| PRD §4.11, §5.1, §5.2 #8, §6.1…§6.4, §9.2, §9.4; scope-and-guardrails §2 and §5 | Owned IDs, safety matrix, evaluation and cost controls, language rules, banned list |
| ADR-0014, ADR-0018 (internal) | Redaction, quota, evaluation-gating rules, and the `LanguageService` ports reused here |
| Competitor positioning in PRD §2.4 (official public pages) | Contrast only. Rental tools list repair and service records; none of the public pages describe a multilingual intake that proposes typed jobs |

## Findings that shaped the spec

1. **The riskiest fields are the ones that look most certain.** Serials and dates are exact strings, so a wrong one reads as right. We removed the model's ability to write them. Code extracts serial candidates and parses dates; the model only picks. Every critical fact is shown unconfirmed and a person ticks it (ITK-013, ITK-018, ITK-038…ITK-041).
2. **Prompt injection cannot be fully prevented, so the reachable harm is limited.** The defence is architecture: four read-only tools bound to the intake's org and anchor, a closed intent set with no intent for money, plain-text output, and a human gate. A scanner flags instruction-like text for the operator (ITK-014, ITK-021, ITK-022).
3. **A staged pipeline is easier to prove than a single call or an agent.** Each stage has a contract that can be tested and evaluated per locale. An agent loop adds unbounded cost and excessive agency (ADR-0017 options A, B, C).
4. **Redaction should come before translation.** Translation is a third-party call too. Serials are replaced with placeholders, which also stops a translator from changing them (ITK-011, ITK-012).
5. **Language gating is per locale and evidence-based.** A locale becomes available only when its labelled set passes. Until then the UI works and AI says "Not available in this language yet" (ITK-008, ITK-009).
6. **Clarifying questions are the chat trap.** A model asking follow-ups becomes a conversation. We allow at most 2 fixed, optional in-form questions chosen by rules before submit, and everything else becomes "Missing facts" for the operator, sent to nobody (ITK-006, ITK-044). This needs a small amendment to service-and-replacement SVC-050.
7. **The queue must not become an inbox.** It lists unreviewed drafts, oldest first, with no assignee, priority or SLA. A skipped intake is shown with its reason so nothing disappears (ITK-046).
8. **AI must never block the rental flow.** The intake and the `requested` action are stored first; the AI job is asynchronous and failure only changes what the card says (ITK-005, ITK-035).

## Non-overlap verdict detail

| Test (scope-and-guardrails §2.3) | Result |
|---|---|
| Could the object exist without a specific asset or rental? | No. Anchor is mandatory; a proposal resolves to a typed action on a real asset or rental |
| Free-form messages between people? | No. Input is a form field or a staff note; nothing is sent back; no reply, thread or comment |
| Looks at home in a generic project or helpdesk tool? | No. Closed intent set, fixed schema, no priority, assignee, SLA or custom categories |

| Banned item (guardrails §2.1) | How it is avoided |
|---|---|
| Email features | No inbound email endpoint, no parsing of forwarded mail. Sources are the link form and a staff note only |
| Internal chat / conversation | None. Conversations exist only in `rental-messaging` (IP-gated, H-23) and would call this pipeline as a future source (ITK-OQ-08) |
| Generic inbox | The proposals queue holds drafts with no folders, assignment or status beyond `ai.proposal.status` |
| Comment threads | Intakes and proposals are immutable; decisions are events, not comments |

## Open items carried to the spec

- Per-locale labelled sets, thresholds and the provider shortlist: spike `spikes/ai-intake-eval/` (ITK-OQ-01, ITK-OQ-02).
- Residual PII outside patterns, especially names in non-Latin scripts (ITK-OQ-07).
- Shared versus separate AI quota with evidence checks (ITK-OQ-03).
