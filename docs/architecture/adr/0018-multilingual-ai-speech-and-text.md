# ADR-0018: Multilingual AI (understanding, speech and translation)

- **Status:** Proposed. Needs spike `spikes/indic-language-eval/`.
- **Founder note (2026-12-18):** Founder approved all specs on 2026-12-18; this ADR still needs its spike before acceptance.
- **Date:** 2026-10-28
- **PRD drivers:** AI-01..05, AI-07, COM-01, COM-08, §2.2 market entry, §3.4 ("multilingual output must not change stored contract meaning"), §6.4 evaluation
- **Founder decision:** H-24. English + Hindi, Telugu, Tamil, Kannada, Marathi and Bengali, from AI to UI ([guardrails §5](../../product/scope-and-guardrails.md#5-languages-h-24-people-use-gearlivo-in-their-own-language))
- **Related:** ADR-0016 (UI strings and content), ADR-0014 (AI condition comparison), ADR-0017 (AI intake orchestration, reserved)

## Context

People who report faults, call in, message or acknowledge handovers often write or speak in their own language. Text is often **code-mixed** (Hinglish, Tanglish) or **romanised**. Staff may prefer a different language from the customer.

The AI must:
- understand all 7 languages in both text and speech;
- answer the receptionist's callers in their language;
- summarise for staff in the staff member's language.

Throughout, stored facts (dates, amounts, serials, states) must never depend on translation quality.

## Options considered

### Option A: Indian-language specialist providers and open models

- **Candidates:**
  - Commercial APIs from Indian speech and translation providers, such as Sarvam AI.
  - The government language platform (Bhashini).
  - Open models from AI4Bharat: the IndicTrans2 family for translation and Indic ASR models.
- **Pros:**
  - Strongest on Indian accents, code-mixing and the low-resource languages.
  - Open models can be self-hosted, which helps data residency.
- **Cons:**
  - More vendors to integrate.
  - Self-hosting GPUs is an ops burden for a solo founder.
- **Unknowns, to verify in the spike:** current model names, supported languages, latency, pricing and data-handling terms.

### Option B: global cloud speech and translation APIs

- **Pros:** one vendor, mature SDKs.
- **Cons:** quality on code-mixed and romanised Indian text, and on some regional accents, varies by language. Data may leave India unless an India region is guaranteed.

### Option C: one multimodal LLM end to end (audio or text in, structured output)

- **Pros:** the simplest pipeline, and handles code-mixing natively.
- **Cons:** harder to evaluate per stage, it's costlier per minute of audio, and transcripts and confidence are less controllable.

## Decision (proposed)

**A layered `LanguageService` behind one interface**, so providers can be swapped per language based on evaluation results. The default composition is A + C:

| Port | Job | Default |
|---|---|---|
| `detect(text\|audio)` | Language and script identification, including code-mixed text | Fast local detector, with the provider as fallback |
| `transcribe(audio, hint)` | Speech → text with word timestamps and confidence | Indian-language specialist ASR (Option A) |
| `normalise(text)` | Romanised or code-mixed text → canonical text in the source language, plus an English pivot | Specialist translation model |
| `extract(text, schema)` | Structured intent and fields (AI-01) | LLM working on **original + English pivot** together |
| `translate(text, target)` | Summaries and notices for display | Specialist translation; human-reviewed templates for legal and notice text |
| `synthesize(text, locale)` | Text → speech for the receptionist | Specialist TTS per locale |

**Rules (from guardrails §5):**

1. **Store the original and keep it.** Store the original text or audio, the detected language, the English pivot, and the model and version metadata. The original is never replaced.
2. **Confirm critical facts.** Dates, amounts, serials and addresses extracted from non-English input carry a confidence score and **must be human-confirmed** before any commit. For the receptionist, the caller is read the values back in their language.
3. **No machine translation of legal text.** Notice templates and contract terms are human-translated per locale, versioned, and approved by the owner.
4. **Redact before sending.** PII is redacted before any third-party call (ADR-0014 rule). An India data region is preferred, and provider data-retention terms are reviewed.
5. **Evaluate per language.** Each language has its own labelled set covering clean speech, accented speech, noisy speech, code-mixed text and romanised text. Metrics: WER/CER for ASR, intent accuracy, field accuracy and wrong-commit rate. **A language ships for AI only after it passes its thresholds.** Until then, the UI still works in that language, and AI shows "Not available in this language yet".
6. **Cost metering:** per language, per minute and per request. Quotas follow ADR-0014 §5.

## Consequences

- **Easier:** better quality per language, provider swaps without rewrites, and honest per-language gating.
- **Harder:**
  - more integration and evaluation work
  - 7 sets of labelled data
  - 7 sets of human-translated templates
- **Must test:**
  - code-mixed intake ("GL-000207 ka charger kharab hai") extracts the right serial and intent;
  - a misheard number is never committed without confirmation;
  - a summary in the staff language keeps the original visible;
  - a language below threshold falls back gracefully.
- **Open:** provider choice per language (spike), self-host vs API, and the call/telephony provider for the receptionist (owned by the `ai-voice-receptionist` spec).
