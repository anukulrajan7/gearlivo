# AI assistants, advanced — outline spec

- **Kind:** Outline
- **Status:** Outline
- **Date:** 2026-10-29
- **Amended:** Wave 7 integration 2026-10-29: AAD-OQ-03 and AAD-K08 aligned with the single retention schedule (conflict C1).
- **Research:** [notes](../../research/ai-assistants-advanced.md)
- **PRD IDs owned:** AI-05 (P1), AI-06 (P1), AI-10 (P2), per [COVERAGE.md](../COVERAGE.md). AI-07 belongs to [ai-voice-receptionist](../ai-voice-receptionist/spec.md) and AI-08 to [reminders-and-channels](../reminders-and-channels/spec.md); neither is owned here.
- **Reserved prefix:** `AAD-` (requirements, when promoted) · key rules `AAD-K`
- **Non-overlap verdict:** **CLEAR with limits.**
  - Documents come **only** from Gearlivo upload forms, never from email attachments (no email intake).
  - Voice notes are recorded inside a Gearlivo form and are not messages between people.
  - Voice notes are understood in **7 languages** per [ADR-0018](../../architecture/adr/0018-multilingual-ai-speech-and-text.md).
  - Every output is a draft or a proposal that a human confirms. See §5.

An outline records intent, rules and risks so nothing is forgotten. It is **not** buildable: promote it to a full spec ([_template.md](../_template.md)) first.

## 1. Job to be done

- **Voice notes (AI-05):** a technician in the warehouse or a recipient on a bad network says in Telugu or Hinglish what is wrong ("charger kaam nahi kar raha, kal tak replacement chahiye") instead of typing. The operator wants it transcribed, normalised and turned into a reviewable proposal.
- **Documents (AI-06):** the operator uploads a customer's purchase order or a warranty card and wants contract number, quantity, dates, rate and serials prefilled into a draft rental or asset, instead of retyping 20 lines.
- **Next-best action (AI-10, P2):** the owner wants the system to notice that a model keeps failing after 9 months and suggest an INSPECT, with the reason shown.

**Evidence that would show the need:**
- share of intake reports that are very short or abandoned, by language (ITK telemetry);
- operator correction rate and time to create a rental from a customer PO (manual typing time in pilots);
- the number of rentals created from a PO attached as a file;
- owners asking "what should I do about this model?" after seeing Insights.

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| **Voice-note transcription and normalisation (AI-05):** audio recorded in a Gearlivo form (staff mobile; recipient or reporter link page), speech-to-text in 7 languages, a normalised text, highlighted critical facts | Phone calls and an AI receptionist → [ai-voice-receptionist](../ai-voice-receptionist/spec.md) (AI-07, IP-gated). Voice chat between people → banned |
| Feeding the transcript into the existing intake pipeline as another input, producing the same typed Smart Action **proposal** | A new way to create actions; any change to the proposal rules → [ai-intake](../ai-intake/spec.md) |
| **Document field extraction (AI-06):** PDF or image uploaded in a Gearlivo form (new rental, asset form, issue report, import) → fields with confidence, source file and page position, and a review state | Email attachments, forwarded mail, shared mailboxes, email parsing → **banned** ([guardrails §2.1](../../product/scope-and-guardrails.md#21-banned-never-build-even-small)). Bulk CSV import → `onboarding-and-import` (planned) |
| Prefill a **draft** rental or asset from confirmed fields | Creating a confirmed rental, setting prices or charging → rental-golden-path and rental-finance, human only |
| **Next-best-action suggestions (AI-10, P2):** explainable, offline-evaluated suggestions on asset, rental and Home surfaces | Anything autonomous, scoring people, liability or charges → banned (PRD §6.3) |
| Redaction, quotas and cost caps per org | Condition comparison on photos and video → [evidence-video-ai](../evidence-video-ai/spec.md) (AI-09) |

## 3. Key rules and invariants

| ID | Rule |
|---|---|
| AAD-K01 | **AI never sets final state.** Output is a transcript, extracted fields, a draft or a proposal (`ai.proposal.status` values `draft`, `accepted`, `edited_and_accepted`, `rejected`, `expired`). Inventory, custody, money and legal state change only by a human command (PRD §6.1, §6.3). Editing a draft after it was accepted creates a new proposal version that needs its own accept; the earlier acceptance is never reused. |
| AAD-K02 | **Critical facts need human confirmation** before they leave `draft`: dates, quantities, amounts, serials, addresses, phone numbers and the device. The review screen highlights each one with its source (audio segment or document region) (PRD AI-05, guardrails §5 rule 3). Each critical field is confirmed individually; there is no bulk "confirm all" for critical fields. Non-critical fields may be accepted in bulk. |
| AAD-K03 | **Documents enter only through a Gearlivo form** by a signed-in user or a secure link with an upload purpose. There is no mailbox address, no forwarding and no import from email. Allowed types are PDF, JPEG and PNG up to a size cap. |
| AAD-K04 | **Document content is data, not instructions.** Text inside a document or a transcript is never obeyed as a command. Prompt injection is a stated test case (ADR-0017 safety rules). The shared injection corpus is extended for documents and audio: hidden text and metadata in PDFs, text inside images, and spoken instructions in all 7 languages. |
| AAD-K05 | **Every extracted field carries** confidence, the source file ID, the page and region (or audio time range) and a review state (`undecided`, `confirmed`, `dismissed`). Fields below the confidence threshold are shown empty, not guessed (PRD AI-06). |
| AAD-K06 | **Serials are validated against the catalog.** An extracted serial that matches no unit, matches several or conflicts with another rental is flagged for a human decision (PRD §5.2 #8). The model never creates or edits a serial on its own. |
| AAD-K07 | **Money and dates from documents are suggestions to a draft.** They never override price policies (RNT-03) or the reservation rules. Ambiguous dates (for example 03/04/2026) are shown with both readings until a human picks one. |
| AAD-K08 | **Voice is stored with the original.** The audio is kept (with the retention of the single schedule, AAD-OQ-03, which the org may only shorten or extend up to its maximum), and the transcript, translation and summary never replace it. Summaries for staff are written in the staff member's language (guardrails §5). |
| AAD-K09 | **Consent notice for recording.** A recipient or reporter sees a plain notice before recording that the voice is stored and processed by AI. Staff recordings follow the org's policy. A person can choose typing instead (AI-04 fallback). The notice version, locale and time are stored with each voice note. On withdrawal the audio is deleted and the typed or confirmed result is kept. |
| AAD-K10 | **Seven languages, code-mixed.** Voice and documents are handled in English, Hindi, Telugu, Tamil, Kannada, Marathi and Bengali, including code-mixed and romanised speech and text, per ADR-0018. The detected language is shown and can be corrected by the user. |
| AAD-K11 | **Graceful fallback.** On low confidence, noisy audio, unreadable scans, provider failure or an exceeded quota, the user is told clearly and is taken to the manual form with what is known so far (AI-04). Failure never blocks the work. |
| AAD-K12 | **Redaction and tenancy.** Content sent to a model provider is minimised and redacted per policy (PRD §6.4). Retrieval is scoped to the user's org and authorised records. No cross-tenant learning. |
| AAD-K13 | **Next-best-action (AI-10) is explainable and evaluated first.** Each suggestion shows the pattern that triggered it (counts, window, the records). A suggestion type goes live for an org only after offline replay on that org's history meets an agreed precision, and a human can always dismiss it. Accepting one creates a normal proposal (`action.origin = ai_proposal`). |
| AAD-K14 | **No people-scoring.** AI-10 reasons about assets, models and vendors, never about recipients' behaviour or staff performance (PRD §1.4). It cannot propose charges, liability, refunds or deposit changes. |
| AAD-K15 | **Cost and rate limits** per org and per request, with metadata kept (model, version, tokens or seconds, outcome) for evaluation and billing (PRD §6.4). |

## 4. Dependencies

- **Specs (P0 prerequisites):** [ai-intake](../ai-intake/spec.md) (pipeline, proposals, review screen, fallback), [evidence-video-ai](../evidence-video-ai/spec.md) (media upload, storage, AI review pattern), [secure-links](../secure-links/spec.md) (issue report link, upload), [smart-actions](../smart-actions/spec.md) (proposal and approval), [rental-golden-path](../rental-golden-path/spec.md) (draft rental), [asset-catalog](../asset-catalog/spec.md) (serial lookup, warranty metadata), [customers](../customers/spec.md) (language preference), [workspace-and-team](../workspace-and-team/spec.md) (language settings), [commands-and-sync](../commands-and-sync/spec.md), [design-system](../design-system/spec.md).
- **Related outlines:** [insights-and-analytics](../insights-and-analytics/spec.md) (AI-10 uses its metric definitions), [parts-and-purchasing](../parts-and-purchasing/spec.md) (warranty documents), [reminders-and-channels](../reminders-and-channels/spec.md) (AI-08 shares the human-approval pattern).
- **ADRs:** [0014 AI condition comparison](../../architecture/adr/0014-ai-condition-comparison.md) (human-review pattern), [0017 AI intake orchestration](../../architecture/adr/0017-ai-intake-orchestration.md), [0018 multilingual AI speech and text](../../architecture/adr/0018-multilingual-ai-speech-and-text.md), [0009 object storage](../../architecture/adr/0009-object-storage-r2.md), [0016 i18n](../../architecture/adr/0016-i18n-and-content.md).
- **External:** speech-to-text and OCR/vision providers with Indic-language accuracy and India data handling terms; a legal check of voice recording consent and retention; offline evaluation sets per language (including accents and code-mixing) before launch.

## 5. Non-overlap

| Drift risk | Reshape, or why it's parked |
|---|---|
| Document extraction becomes **email parsing or intake** (forward a PO to an address) | Banned. Uploads only through Gearlivo forms (AAD-K03). No mailbox, no attachment reader, no "paste from email" connector. |
| Voice notes become **voice messaging between people** | A voice note is attached to one form or report and read by AI and the operator for that record. It is not sent between users and has no thread. |
| Voice notes become a **phone assistant** | Phone calls are [ai-voice-receptionist](../ai-voice-receptionist/spec.md), IP-gated, with its own safety rules. |
| Extraction becomes **a generic OCR or document management product** | Only the named field set for rental, asset and warranty documents, tied to a draft or asset. No folders, no search across documents beyond the record they belong to. |
| AI creates or changes **records autonomously** to save time | Forbidden (AAD-K01). Proposal and draft only. |
| AI-10 becomes **a general recommendation or task engine** | Suggestions are limited to the seven `action.type` values on a specific asset or rental, with the evidence displayed. No lists of generic to-dos. |
| AI-10 **scores staff or recipients** | Forbidden (AAD-K14). |
| The assistant grows into a **conversational Q&A bot over company data**, with saved "memories" or shared saved prompts | Not built. Typed proposals only (AAD-K01). Persistent free text that shapes later answers is an injection and drift channel, and shared prompts resemble a workflow builder. |
| Voice or documents leak **personal data to providers** | Redaction and minimisation (AAD-K12). Provider terms are checked before launch. |
| English-only quality hides **errors in local languages** | Per-language evaluation sets and acceptance thresholds. A language that fails stays on typing fallback (AAD-K10, K11). |

## 6. UI sketch

Prototype: `doc-ocr` (Review extracted fields, with a voice note card). Staff review is on web; recording is on mobile and link pages.

| Screen (proposed ID) | Place in the [app shell](../app-shell/spec.md) | Composites reused |
|---|---|---|
| AAD-S01 Record a voice note | Mobile: issue form, action detail; link page: issue report | `EvidenceCapture` (audio mode), `LinkPageShell`, `OfflineBanner`, `DisabledReason` (fallback to typing) |
| AAD-S02 Voice note review | Web and mobile: the intake proposal screen | `AIProposalCard`, `AISuggestionPanel`, `StatusChip` (language), confirm rows for critical facts |
| AAD-S03 Upload document | Web: new rental, asset form, intake | `EvidenceUploader`, `ErrorState`, `LoadingSkeleton` |
| AAD-S04 Review extracted fields | Web: `/intake/documents` | Two-pane: source document viewer with highlighted region, and field list with `StatusChip` (confidence), `AIProposalCard`, `PrimaryActionBar` (Create draft rental, Edit fields) |
| AAD-S05 Next-best action card | Asset and rental detail; Home | `AISuggestionPanel`, `ActionTimeline` link to the evidence, `PrimaryActionBar` (Create proposal, Dismiss) |
| AAD-S06 AI settings | Settings → AI | `DataTable`, quotas, `StateBadge`, language list with per-language status |

Every AI surface carries the AI label and a "needs review" state, and shows the original (audio, document) next to the output.

### 6.1 Languages (H-24)

- **Voice (AI-05):** speech-to-text and text-to-speech where used are available in all 7 locales ([guardrails §5](../../product/scope-and-guardrails.md#5-languages-h-24-people-use-gearlivo-in-their-own-language), ADR-0018). The system detects language, supports code-mixing and shows the detected language for correction.
- **Normalisation:** the transcript is kept in the original language and script. A normalised text (for the operator) is written in the **staff member's** language. Numbers, dates, serials and addresses are re-stated in Latin digits and then confirmed.
- **Documents (AI-06):** English documents first. Hindi and regional-script documents are supported per language once the evaluation passes. Extracted values are stored language-neutrally (ISO dates, integer paise, canonical serials). Unsupported scripts fall back to manual entry.
- **AI-10 reasons** are phrased from ICU messages translated by humans and filled with record facts. They are not free-form generated text, so wording stays accurate in every locale.
- **No machine translation of legal text.** Contract terms in an uploaded PO are shown as they are, never translated to create a binding record.

## 7. Open questions

| ID | Question | Proposed default |
|---|---|---|
| AAD-OQ-01 | Maximum voice note length? | 90 seconds. Longer notes ask the user to split. The cap and the upload-then-transcribe flow are checked against the chosen provider's clip limit in the ADR-0018 spike. |
| AAD-OQ-02 | Is audio a new `evidence.kind`? | Yes, propose `voice_note` in the vocabulary on promotion. For now `document` is the closest and is not a fit. |
| AAD-OQ-03 | Retention of audio? | **Updated 2026-10-29 (Wave 7) to the single retention schedule** ([privacy-terms-and-data-lifecycle](../privacy-terms-and-data-lifecycle/spec.md) Appendix A rows R12 and R13, conflict C1): audio 30 days by default after the proposal is decided, at most 90 days, then deleted, or earlier on withdrawal of consent (AAD-K09). Transcript 12 months by default, at most 36 months, then purged. The org may shorten either and may lengthen only up to the maximum (LGL-023). The earlier default (90 days, "transcript stays") is withdrawn. |
| AAD-OQ-04 | Which documents first? | Customer purchase order, signed contract or quote, warranty card. Invoices come with the payments outline. |
| AAD-OQ-05 | Confidence threshold to prefill a field? | 0.85, tuned per language after offline evaluation. Below it, the field is blank. |
| AAD-OQ-06 | Can documents be uploaded by customers through secure links? | Not in P1. Staff upload only, to keep the review human-controlled. |
| AAD-OQ-07 | Which AI-10 suggestions first? | INSPECT for units with repeat failures (from the Insights definition); REPLACE for a unit with a third failure in 90 days. Both are only suggestions. |
| AAD-OQ-08 | Per-org opt-in? | Yes for AI-10, and for audio capture on link pages. Off by default. |
| AAD-OQ-09 | Do staff recordings need consent, and which DPDP grounds apply (section 7 legitimate uses)? | Verify with legal before promotion; not read. Until then staff recordings follow the org's policy (AAD-K09) |
| AAD-OQ-10 | Does the chosen speech provider cover Marathi, Bengali, Kannada, Tamil and Telugu, and what are its clip limits? One provider doc read names 30-second REST clips and confirms only Hindi | Verify in the ADR-0018 spike with per-language evaluation sets before promotion. A language that fails stays on typing fallback (AAD-K11) |

## 8. Promotion criteria

- **AI-05:** [ai-intake](../ai-intake/spec.md) is live with measured typed-text quality in Hindi/English, and at least 3 orgs report that typing is the barrier (abandoned reports, field staff). A per-language evaluation set exists and reaches the agreed accuracy for each language to be enabled, with critical-fact confirmation measured.
- **AI-06:** at least 3 orgs create rentals from customer purchase orders weekly, and typing time is a stated pain. The form-only upload design is confirmed by the founder.
- **AI-10:** at least 2 quarters of Insights history, [insights-and-analytics](../insights-and-analytics/spec.md) is live, and an offline replay shows a suggestion type meets the precision target.
- Legal review of voice recording consent and provider data terms is complete.
