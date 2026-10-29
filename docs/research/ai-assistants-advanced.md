# Research: AI assistants, advanced (voice notes, documents, next-best action)

- **Spec:** [ai-assistants-advanced](../specs/ai-assistants-advanced/spec.md) (outline)
- **Date:** 2026-10-29
- **Non-overlap verdict:** **CLEAR with limits.** Voice notes and document upload are new inputs into the existing typed Smart Action proposal pipeline, entered only through a Gearlivo form or a secure link. Documents never come from email (banned), and nothing here is a chat, an inbox or a phone call. AI never commits. The risk is name drift: "assistant" invites a conversational Q&A bot over company data, which looks like a messaging product. The outline has none. No employer material was read or used.

## Job to be done

A technician or recipient says in Telugu or Hinglish what is wrong instead of typing. An operator uploads a customer purchase order or warranty card and gets a draft rental or asset instead of retyping 20 lines. The owner is told, with a reason, that a model keeps failing and should be inspected (PRD AI-05, AI-06, AI-10).

## Public sources consulted

| Source | Used for |
|---|---|
| OWASP Top 10 for LLM Applications, 2025 (genai.owasp.org) | The ten risks, LLM01 Prompt Injection to LLM10 Unbounded Consumption. ADR-0017 already maps its injection defences to these |
| OWASP LLM01 Prompt Injection page | Direct versus indirect injection (instructions hidden in files or websites), multimodal injection (instructions hidden in an image, flagged as needing more research), and the mitigations: constrain behaviour, validate output in code, filter, least privilege, **human approval for high-risk actions**, label untrusted content, adversarial testing |
| OWASP LLM06 Excessive Agency page | Root causes (excess functionality, permissions, autonomy) and fixes: fewest tools, read-only credentials, run in the user's context, human-in-the-loop, check authorization outside the model, log and rate-limit |
| OWASP LLM Prompt Injection Prevention Cheat Sheet | Pattern filters miss paraphrases, other languages and encodings. Hidden text, metadata and hidden layers in documents are injection channels, and extracted content must be treated as untrusted. Approval requests can cause fatigue, so approval must bind to the exact action |
| Digital Personal Data Protection Act 2023, text on dpdpa.in (chapter 2) | Section 5 notice and section 6 consent for recording a voice: free, specific, informed, unconditional, unambiguous, withdrawal as easy as giving, burden of proof on the collector |
| Sarvam AI docs, "Building for Indian Languages" | One example of an Indian-language speech API: speech-to-text claimed for 23 languages (22 Indian plus English), a `codemix` mode that keeps English words in English, the REST endpoint limited to 30-second clips (longer needs a batch API). The page names only Hindi, so Marathi, Bengali, Kannada, Tamil and Telugu are not confirmed. It gives no accuracy figures. Provider choice is open (ADR-0017, ADR-0018) |
| AWS Textract developer guide, "Analyzing documents" | Document analysis can return forms as key-value pairs and tables, with the page and location of each item. Shows that "source page and region" per field (AAD-K05) is a normal capability. Nothing here proves accuracy on Indian purchase orders |
| Booqable help, "Bo" AI assistant | A competitor's public AI: looks up orders and products, runs reports, searches its knowledge base, stores "memories", and lets users create saved-prompt "skills" shared with a team. The article does not say Bo can change records |
| ADR-0017, ADR-0018; PRD §6.1, §6.3, §6.4; scope-and-guardrails §2 and §5 | AI never commits, seven languages, code-mixed text, redaction and quotas |

## Findings that shaped the spec

1. **Documents and audio widen the injection surface, and the current defence is text-only.** ADR-0017 handles typed text with a delimited untrusted block, a deterministic scanner, no write tool and schema-checked output. OWASP says hidden text, metadata and hidden layers in files are real channels, and that a pattern scanner misses other languages. AAD-K04 says "document content is data", which is right, but the injection corpus needs new cases: white-on-white text, PDF metadata, text inside images, and transcripts that say "ignore previous instructions" in each of the 7 languages (AAD-K04, ADR-0017 corpus).
2. **The structural defence still works.** ADR-0017 has no intent for money and no write tool. OWASP LLM06 recommends exactly that: few tools, run as the user, check authorization outside the model. For AAD, the worst case is a wrong draft that a human reviews. Keep the extraction step tool-less.
3. **Review fatigue is the real risk with a 20-line PO.** OWASP warns that frequent approval requests lead people to approve without looking. AAD-K02 requires human confirmation of critical facts. A single "accept all" button would defeat it. See proposed change 1.
4. **Approval must bind to what was shown.** The cheat sheet says execution should verify approval for that exact action. If staff edit a field after accepting, the accepted version must not be reused. AAD-K01 states the proposal statuses, so add a rule that an edit after accept creates a new `edited_and_accepted` proposal.
5. **Voice recording needs a consent record, not only a notice.** DPDP section 6 makes the collector prove notice and valid consent, and allows withdrawal. AAD-K09 shows a notice before recording. It should also store the notice version, locale and time with the audio, and allow deleting a voice note on withdrawal while keeping the typed result. Whether staff recordings need consent and which legitimate-use grounds apply (DPDP section 7) was not read and is unverified, so the existing legal review stays a promotion gate.
6. **Voice-note length interacts with provider limits.** The one speech API we read limits a REST clip to 30 seconds and needs a batch API beyond that. AAD-OQ-01 proposes 90 seconds. Whichever provider is chosen, the 90-second cap and the upload-then-transcribe flow must be tested against its limits, and per-language accuracy is for the ADR-0018 spike. We cannot confirm any provider handles Marathi or Bengali speech.
7. **Field-level source position is feasible.** Document analysis services return page and location per item, so AAD-K05 is realistic. Accuracy on a scanned Indian PO with stamps and handwriting is unverified and belongs in the evaluation set (AAD-OQ-05).
8. **Competitors keep their AI informational.** Booqable's assistant answers questions and keeps memories. We do not copy its saved "memories" or shareable "skills": persistent free text that shapes later answers is an injection and drift channel (shared saved prompts also resemble a workflow builder). Our AI produces typed proposals only.
9. **AI-10 is a rules-first feature.** The suggestions in AAD-OQ-07 (INSPECT for repeat failures, REPLACE after a third failure in 90 days) are threshold rules on the Insights definitions. A model adds little over a rule here, and a rule is explainable (AAD-K13). Offline replay is the gate.

## Reshapes (mandatory, from the first draft shape to the final)

| First shape (overlaps) | Reshape | Where |
|---|---|---|
| Email attachments and a forwarding address for POs | Banned. Upload through a Gearlivo form or secure link only | AAD-K03 |
| Phone calls and voice chat | Phone calls to `ai-voice-receptionist`. Voice chat between people banned | outline §2 |
| A conversational assistant over company data | Not built. Typed proposals only. No memories, no saved shared prompts | AAD-K01 |
| AI creates a confirmed rental or sets prices | Drafts only. Human confirms critical facts | AAD-K01, K02, K07 |
| AI-10 scoring people or proposing charges | Forbidden. Assets, models, vendors only | AAD-K14 |
| Autonomous next-best actions | Suggestions only, explainable, dismissible | AAD-K13 |

## Open points carried into the spec

AAD-OQ-01 (voice length), AAD-OQ-05 (confidence threshold, tuned per language), AAD-OQ-08 (per-org opt-in). Unverified: any provider's accuracy on the 7 languages, the DPDP basis for staff recordings, and OCR accuracy on Indian business documents.

## Proposed changes for the integrator

1. **AAD-K02.** Critical fields (dates, quantities, amounts, serials, addresses, phones) must each be confirmed individually. There is no bulk "confirm all" for critical fields. Non-critical fields may be bulk-accepted.
2. **AAD-K04.** Extend the stated test cases to documents and audio: hidden text and metadata in PDFs, text inside images, and spoken injection in all 7 languages, added to the shared corpus from ADR-0017.
3. **AAD-K01.** Editing a draft after accepting creates a new proposal version that needs its own accept.
4. **AAD-K09.** Store the consent notice version, locale and time with each voice note, and support deletion of the audio on withdrawal (touches AAD-OQ-03 retention).
5. **AAD-OQ-01.** Add "check against the chosen provider's clip limit" to the ADR-0018 spike.
