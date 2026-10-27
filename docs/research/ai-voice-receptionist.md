# Research: AI voice receptionist

- **Spec:** [ai-voice-receptionist](../specs/ai-voice-receptionist/spec.md)
- **Date:** 2026-10-28
- **Non-overlap verdict:** **RESHAPE → CLEAR by founder decision H-23, IP-gated.** A phone intake product sits close to call-centre and helpdesk tools. It was parked, then un-parked by the founder on 2026-10-28. It is allowed only in the narrow shape in the spec: inbound only, five fixed intents, output is a typed Smart Action *proposal* bound to a rental or asset, a callback is a flag with a fixed reason (no task, no notes), and no queue, assignee, SLA or dashboard. **No code until the employment/IP check passes.** Built from public sources and the PRD; no employer material used.

## Job to be done

Rental staff are interrupted by calls that are mostly the same five questions. After hours the phone goes unanswered. Callers are more comfortable in Hindi, Telugu or a code-mixed mix than in English. The need is "answer in my language, write the request down correctly, and never promise anything", not "run a call centre".

## Public sources consulted

| Source | Used for |
|---|---|
| PRD §6.2 future AI calling; §6.3 safety matrix; §6.4 evaluation and cost; §7.1 AI voice as a metered add-on | Required behaviour: identify, authorised disclosure only, record, clarify, propose, state it is an AI, transfer or callback, handle poor audio, refuse irreversible commitments |
| PRD references [6] TRAI advice to senders and [7] PIB note on TRAI commercial communications | Why outbound is out of scope: commercial vs service communications, registration, templates and consent need their own review |
| DPDP Act 2023 and DPDP Rules 2025 (MeitY, India Code; PRD refs [8][9]) | Notice at collection, purpose limitation, retention limits, erasure on request. Drives the recording notice, the retention defaults and the erasure rule (AVR-008, AVR-036) |
| TRAI public pages on telecom commercial communications (TCCCPR 2018, DLT registration) and published directions on number series for service and transactional calls | Provider and number choice are open: AVR-OQ-01, AVR-OQ-08. **Not legal advice; specifics must be verified in the spike and with counsel.** |
| General voice-AI disclosure practice: the 2018 public demo of an assistant booking appointments by phone, which prompted the "say it is a machine" norm; the US FCC 2024 ruling that AI-generated voices in robocalls count as artificial voices; the EU AI Act transparency duty for systems that talk to people; common platform policies on chatbots and bots | AVR-007: disclose at the start, answer truthfully if asked, never use a human name. Applied as good practice, not as a claim that any of these laws bind an Indian operator |
| OWASP Top 10 for LLM Applications (prompt injection, excessive agency) and OWASP Authentication Cheat Sheet | AVR-016, AVR-027, AVR-028: caller speech is data; a fixed tool allowlist; neutral failures; rate limits |
| Telephony provider public webhook documentation (signature headers, retries, event ordering) | AVR-005: verify the signature, idempotency on call and sequence number, replay window. Provider docs are checked in the spike |
| ADR-0018 (multilingual speech and text), ADR-0014 (quota, redaction), ADR-0016 | Read-back of critical facts, per-language gating, redaction before provider calls, metering per language and minute |
| Specs: customers (phone is not verified), secure-links (OTP rules), smart-actions (`ai_proposal` origin) | Identity levels, step-up design, proposal path |

## Findings that shaped the spec

1. **Caller ID is a hint, not proof.** Caller ID can be spoofed, and customers stores phone numbers as "not verified" (SMS needs DLT). So a match is only a candidate; an email OTP to the *verified email* is the step-up (AVR-012..014). Phone verification is a cross-spec ask.
2. **Say nothing before verification.** Even a name or a rental fact is an information leak to an impostor. Unknown callers get FAQs and a callback only (AVR-013). Failures use one neutral reply so the caller learns nothing about which fact failed or whether an account exists (AVR-016, AVR-017).
3. **Voice makes number errors easy.** Serials and dates are misheard. Read-back in the caller's language, with keypad confirmation, and saving a proposal only after confirmation is the main defence (AVR-024, AVR-025; ADR-0018 rule 2; PRD §5.2 #8).
4. **A prompt cannot be the safety layer.** A caller can say "ignore your rules". Safety lives in the server: a fixed tool allowlist, server-injected org and contact scope, and a deterministic check on every spoken sentence (AVR-027, AVR-028). The model has no tool that can approve, charge or change state.
5. **Callback must not become a task system.** A callback flag with a closed reason list, a window and a done/cancelled outcome is enough. Notes, assignees and SLAs are exactly what turn this into a ticket queue, so they are excluded (§2.1, AVR-032).
6. **The provider will be down sometimes.** Fallback must live at the telephony provider, not on our servers, or it fails with them. Voicemail plus a callback flag keeps the promise "someone will call you" (AVR-042).
7. **Cost is per minute and unbounded without a cap.** A hard monthly cap, a maximum call length and silence timeouts keep spend predictable (AVR-039..041; PRD §7.1 metered add-on).
8. **Recording needs a notice and a decline path.** Whether a declined recording may still leave a text transcript is a legal question left open (AVR-OQ-04).
9. **Outbound is a different product.** It needs opt-in, templates, registration and a compliance review. It is listed only as AVR-OQ-02, and AVR-046 forbids any dial path.
10. **Provider choice cannot be made from documents.** Latency, accent quality in 7 languages, price, India region, no-training terms and transfer support need a spike (AVR-OQ-01).

## Gate and sequencing

- The spec may be reviewed and approved as a document. The platform flag stays off in every environment until the founder records the IP check result (AVR-001, AVT-001).
- Dependencies that must be Approved first: ai-intake (proposals), rental-messaging (`voice_transcript`), customers phone lookup, secure-links OTP reuse, ADR-0018 (Accepted), and a telephony ADR from the spike.
