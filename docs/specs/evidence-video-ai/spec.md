# Evidence, video upload & AI condition comparison — spec

- **Status:** Draft
- **Date:** 2026-10-27
- **PRD drivers:**
  - Handover and inspection: HND-02, HND-04, HND-05, HND-06
  - Assets: AST-07
  - Vendors: VND-03, VND-05
  - AI: AI-04, AI-09 (pulled forward, extended to video)
  - Rules: §6.3 safety matrix, §6.4 evaluation and cost controls, §9.2 connectivity + cost discipline + AI isolation, §9.4 privacy
- **Research:** `docs/research/evidence-video-ai.md` (to write at gate 1). Non-overlap verdict: **CLEAR**. Evidence is attached to typed rental operations; there are no messages or threads.
- **ADRs:** [0009 R2](../../architecture/adr/0009-object-storage-r2.md), [0013 multipart upload](../../architecture/adr/0013-video-evidence-multipart-upload.md) (Proposed, spike), [0014 AI comparison](../../architecture/adr/0014-ai-condition-comparison.md) (Proposed, spike; model OPEN), [0006 links](../../architecture/adr/0006-identity-authorization-tenancy.md)
- **Depends on specs:** [Commands & sync](../commands-and-sync/spec.md); used by the [Rental golden path](../rental-golden-path/spec.md) (GP-013, GP-014, GP-026, GP-027)
- **Platforms:**
  - Mobile: capture and upload.
  - Web admin: review evidence and AI suggestions.
  - Vendor link page: upload via browser.
- **Spikes before approval:**
  - `spikes/rn-multipart-upload/`: R2 part limits, presigned UploadPart from React Native, background upload on iOS/Android, resume after app kill.
  - `spikes/ai-condition-compare/`: accuracy and cost on ~50 labeled before/after laptop pairs, including no-change pairs.

## 1. Job to be done

When a laptop leaves, the warehouse records how it looked. When it comes back, or returns from a repair vendor, someone records it again. Today these are videos in personal galleries and WhatsApp, too big to send and impossible to compare in a dispute.

The operator wants:
- the proof uploaded reliably, even on bad networks
- the system to say "this is the right laptop, the video is usable, and here is what looks different"
- the operator to make the call

## 2. Scope

| In | Out (and where it goes) |
|---|---|
| Guided capture checklist (photos + video) for handover, return, inspection, vendor pickup/completion | Live video calls or streaming → never (not a messaging product) |
| Offline capture queue, resumable multipart upload to R2, background upload | Editing or trimming video in the app → not planned |
| Integrity hash, immutable evidence records, retention | Automatic charges from AI findings → never (§6.3) |
| Vendor upload via secure link | Vendor app or account → never (PRD §1.4) |
| AI checks: completeness, identity (serial), quality, before/after comparison | AI choosing liability or deposit amounts → never |
| Human review of AI findings; findings feed inspection blockers | Model/provider selection → decision #12 (OPEN) |
| AI cost metering, quotas, evaluation gate | Face-recognition features → never |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) | Cannot |
|---|---|---|
| `owner` | All below + `ai.settings.manage` (enable AI, quotas) | — |
| `operations` | `evidence.view`, `evidence.capture`, `ai.finding.review`, `link.issue` (vendor upload links) | Change AI settings |
| `warehouse` | `evidence.capture` and `evidence.view` for the handover/return actions they work on | Review AI findings, see vendor commercials |
| `technician` | `evidence.capture` and `evidence.view` for INSPECT/REPAIR actions assigned to them, and `ai.finding.review` on those | Other actions' evidence |
| Vendor (via link) | Upload up to the link's file limits for one action; view that action's "before" set only if the org allows it (OQ-05) | Any other record or evidence |

## 4. Requirements (EARS)

### 4.1 Capture

| ID | Requirement | Type | PRD |
|---|---|---|---|
| EVD-001 | When a user starts capture for a handover, return, inspection or vendor step, the SDK shall show the category's checklist (laptop: lid, screen on, keyboard/trackpad, left ports, right ports, bottom panel, serial label, charger and accessories), and link each captured item to a checklist entry. | event | HND-02 |
| EVD-002 | When an item is captured, the SDK shall durably store a local evidence record `{evidence_id, kind, linked record, checklist item, file path, sha256, size, duration, captured_at}` before showing `Queued`. | event | §9.4 |
| EVD-003 | Before upload, the SDK shall strip location and device metadata, scale photos to a 1600 px long edge, and re-encode video to the org's maximum resolution (OQ-01). | ubiquitous | §9.4, §9.2 cost |
| EVD-004 | If a file's declared size, duration or the step's file count exceeds the org limits (OQ-02), then the system shall reject `evidence.createUpload` with `MEDIA_LIMIT_EXCEEDED`, stating the limits. | unwanted | §9.2 cost |

### 4.2 Upload

| ID | Requirement | Type | PRD |
|---|---|---|---|
| EVD-005 | When `evidence.createUpload` is accepted, the server shall start an R2 multipart upload under `org/<org_id>/evidence/<evidence_id>/`, and return the upload id and presigned part URLs with a short lifetime (OQ-03). | event | ADR-0013 |
| EVD-006 | When a part upload succeeds, the SDK shall persist its part number and ETag locally before starting the next part. | event | §9.2 |
| EVD-007 | When an upload is interrupted (network loss, app kill, expired part URL), the SDK shall resume from the first unconfirmed part, requesting fresh part URLs with `evidence.presignParts`, without re-sending confirmed parts. | event | §9.2 |
| EVD-008 | Where the client is the mobile app, the SDK shall continue uploads while the app is in the background, using the platform background-transfer service. | optional | §9.2 |
| EVD-009 | When `evidence.completeUpload` is called, the server shall complete the multipart upload only if all declared parts are present. Otherwise it shall respond `UPLOAD_INCOMPLETE` with the missing part numbers. | event | ADR-0013 |
| EVD-010 | When an upload completes, the worker shall compute the stored object's SHA-256. If it differs from the declared hash, then the system shall mark the evidence `integrity_failed` and ask the capturer to re-upload. | event | §5.1 #3 (proof) |
| EVD-011 | If a multipart upload is not completed within OQ-04 days, then the system shall abort it, and the SDK shall show "Upload expired, capture again" for that item. | unwanted | §9.2 cost |

### 4.3 Records, access, processing

| ID | Requirement | Type | PRD |
|---|---|---|---|
| EVD-012 | The system shall make an evidence record immutable once it is stored. A correction is a new evidence record that references the one it supersedes, with a reason. | ubiquitous | §5.1 #9, FND-06 |
| EVD-013 | The system shall serve evidence downloads only via short-lived presigned GET URLs, issued only to actors permitted to view the linked record. Requests for another org's keys shall be denied. | ubiquitous | §9.2, §9.4 |
| EVD-014 | When a vendor uses an upload link, the system shall accept only uploads within that link's action, file-count and size limits, and expose no other record or evidence. | event | VND-03, §5.1 #10 |
| EVD-015 | When an upload completes, the worker shall validate the media (container, codec, duration within tolerance of the declared value), extract keyframes and a preview, and mark invalid media `invalid_media`. | event | ADR-0013 |
| EVD-016 | The server shall count only evidence in status `stored` towards a step's mandated evidence (GP-013). | ubiquitous | HND-02 |
| EVD-017 | The system shall retain evidence until the org's retention period ends (OQ-06), delete it only through the logged retention job, and track stored bytes per org. | ubiquitous | §9.4, §9.2 cost |

### 4.4 AI checks

| ID | Requirement | Type | PRD |
|---|---|---|---|
| AIC-001 | Where AI checks are enabled for the org, when all evidence of a step is `stored`, the system shall enqueue the AI pipeline once per evidence set (idempotent job key). | optional | AI-09 |
| AIC-002 | The system shall report each required checklist item that has no matching evidence as a `missing_angle` finding. | ubiquitous | HND-02 |
| AIC-003 | When a serial-label frame exists, the system shall extract the serial and compare it, normalized, with the asset's serial. A mismatch creates a `wrong_device` finding; an unreadable label creates `serial_unreadable`. | event | §5.2 wrong serial |
| AIC-004 | The system shall flag blurred, too-dark or too-short items as `poor_quality` findings, using deterministic thresholds (OQ-07). | ubiquitous | §6.4 |
| AIC-005 | When a before set (latest dispatch or vendor pickup of that asset) and an after set both exist, and AIC-002..004 found no blocking issue, the system shall compare matched keyframe pairs per checklist item. It shall output structured findings (`new_damage`, `missing_item`) with region, confidence, `before_ref` and `after_ref`. | event | AI-09, HND-05 |
| AIC-006 | If an earlier stage reports a blocking finding (`wrong_device`, `serial_unreadable`, `poor_quality` on a required item), then the system shall skip comparison and record the reason. | unwanted | §6.4 cost |
| AIC-007 | The system shall store every AI result as an `undecided` proposal in `ai.condition_finding`, and AI shall never change asset state, action state, custody or ledger entries. | ubiquitous | §6.3, HND-05 |
| AIC-008 | When a permitted user reviews a finding (`ai.finding.review`: confirm or dismiss, with an optional note), the system shall record the decision and reviewer. A confirmed finding may be linked to a `deposit.adjust.propose`, which still needs approval (GP-031). | event | HND-05, ACT-04 |
| AIC-009 | While an asset has an `undecided` finding of type `wrong_device`, `new_damage` or `missing_item`, the system shall block `inspection.markReady` and list the finding as a blocker. | state | HND-06 |
| AIC-010 | If the AI pipeline fails, times out or is disabled, then capture, upload, inspection and handover shall work unchanged, and the review panel shall show "AI check unavailable". | unwanted | AI-04 |
| AIC-011 | The system shall send each model request evidence from exactly one org and one asset, with read-only tools only. | ubiquitous | AI-02, §9.2 AI isolation |
| AIC-012 | Before any provider call, the system shall blur detected faces in frames and send no names, phone numbers or addresses in prompts. | ubiquitous | §6.4 redaction, §9.4 |
| AIC-013 | The system shall log model, version, tokens and cost per pipeline run. If an org's monthly AI quota is reached, then the system shall skip AI checks with the reason "quota reached". | ubiquitous | §6.4 cost |
| AIC-014 | The system shall enable comparison (AIC-005) for a model version only after that version passes the evaluation thresholds (OQ-08) on the labeled set, and shall store the evaluation result. | ubiquitous | §6.4, AI-10 |
| AIC-015 | When a finding is displayed, the system shall show its before and after frames side by side, with the region highlighted and the confidence as text. | event | §6.3 explainability |

## 5. Commands

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `evidence.capture` | offline | `evidence.capture` | Local evidence record queued | `VALIDATION_FAILED` | EVD-001..003 |
| `evidence.createUpload` | online | `evidence.capture` | Multipart started, part URLs | `MEDIA_LIMIT_EXCEEDED`, `FORBIDDEN` | EVD-004, EVD-005 |
| `evidence.presignParts` | online | `evidence.capture` (same uploader) | Fresh part URLs | `FORBIDDEN`, `UPLOAD_INCOMPLETE` (aborted) | EVD-007 |
| `evidence.completeUpload` | online | `evidence.capture` (same uploader) | Evidence `stored` → worker | `UPLOAD_INCOMPLETE` | EVD-009, EVD-010 |
| `vendor.evidence.createUpload` / `.completeUpload` | link API | link scope | As above, for one action | `LINK_INVALID`, `MEDIA_LIMIT_EXCEEDED` | EVD-014 |
| `ai.finding.review` | online | `ai.finding.review` | Finding confirmed/dismissed | `FORBIDDEN`, `INVALID_TRANSITION` | AIC-008 |
| `ai.settings.update` | online | `ai.settings.manage` | Enable AI, set quota | `FORBIDDEN` | AIC-001, AIC-013 |

`evidence.presignParts` and `ai.settings.update` must be added to the Commands & sync path registry (CMD-004) when this spec is approved.

## 6. Screens and states

- **Mobile: capture:**
  - the checklist with a progress count ("5 of 8")
  - camera overlay guide per angle
  - after each item: a preview, "Retake", and a per-item status (`Queued` → upload % → `Synced` / `Upload expired` / `Integrity failed: re-upload`)
- **Mobile: uploads screen** (inside "Unsynced changes"): per-file progress, paused/resuming state, network-type hint ("Waiting for connection").
- **Web: evidence tab on handover/return/inspection:** a grid by checklist item, before/after toggle, download (presigned).
- **Web/mobile: AI suggestions panel:**
  - kept separate from human findings and labelled "AI suggestion: needs your review"
  - each finding: type, before/after frames, region, confidence, and "Confirm" / "Dismiss"
  - "AI check unavailable" / "quota reached" states
  - never phrased as a conclusion ("Possible new scratch on lid", not "Customer damaged lid")
- **Vendor link page:** what to capture, a file picker or camera, a resumable progress bar, "Done". Invalid link → neutral page.

## 7. Acceptance tests

### 7.1 Evidence and upload

| ID | Given / When / Then | Proves |
|---|---|---|
| EVT-001 | **Given** a laptop handover **when** capture opens **then** the 8 checklist items show, and each captured file is linked to its item. | EVD-001 |
| EVT-002 | **Given** offline **when** a video is captured and the app is killed **then** after a restart the local evidence record exists with its hash, size and duration, and status `Queued`. | EVD-002 |
| EVT-003 | **Given** a photo with GPS EXIF and a 4K video **when** prepared for upload **then** the uploaded photo has no location metadata and a 1600 px long edge, and the video is at the org's max resolution. | EVD-003 |
| EVT-004 | **Given** an org video limit **when** a larger file is declared **then** `MEDIA_LIMIT_EXCEEDED` returns with the limits. | EVD-004 |
| EVT-005 | **Given** a valid createUpload **when** it is accepted **then** the object key starts with `org/<org_id>/evidence/<evidence_id>/`, and the part URLs expire after OQ-03. | EVD-005 |
| EVT-006 | **Given** a 10-part upload **when** part 4 succeeds **then** part 4's number and ETag are in local storage before part 5 starts. | EVD-006 |
| EVT-007 | **Given** parts 1–6 confirmed **when** the network drops and the app is killed, then restarted after the part URLs expire **then** new URLs are fetched, parts 7–10 upload, and parts 1–6 are not re-sent. | EVD-007 |
| EVT-008 | **Given** an upload in progress on iOS and on Android **when** the app is backgrounded for 5 minutes **then** the upload continues and completes. | EVD-008 |
| EVT-009 | **Given** part 9 missing **when** completeUpload is called **then** `UPLOAD_INCOMPLETE` lists part 9. **When** it is resent after part 9 uploads **then** it succeeds. A duplicate complete call returns the stored result (CMD-010). | EVD-009 |
| EVT-010 | **Given** a declared hash that differs from the stored object **when** the worker verifies **then** the evidence is `integrity_failed` and the capturer sees "Re-upload". | EVD-010 |
| EVT-011 | **Given** a multipart upload left incomplete for OQ-04 days **when** cleanup runs **then** it is aborted, and the item shows "Upload expired, capture again". | EVD-011 |
| EVT-012 | **Given** a stored evidence record **when** `app_user` attempts an update or delete **then** it fails. A correction creates a new record referencing the old one. | EVD-012 |
| EVT-013 | **Given** a warehouse user not on an action **when** they request that action's evidence URL **then** it is denied. **Given** an org-B key **when** an org-A user requests it **then** it is denied. | EVD-013 |
| EVT-014 | **Given** a vendor link allowing 3 files **when** a 4th is uploaded, or another action's evidence is requested **then** both are rejected. | EVD-014 |
| EVT-015 | **Given** a file with a video extension that is not a valid video, or with a duration 3× the declared value **when** processed **then** it is marked `invalid_media`. A valid video produces keyframes and a preview. | EVD-015 |
| EVT-016 | **Given** 4 mandated photos, 3 `stored` and 1 still uploading **when** `handover.complete` is checked **then** `EVIDENCE_MISSING` is returned. | EVD-016 |
| EVT-017 | **Given** evidence past retention **when** the retention job runs **then** it is deleted with a log entry, and stored bytes per org decrease accordingly. Evidence inside retention is untouched. | EVD-017 |

### 7.2 AI checks

| ID | Given / When / Then | Proves |
|---|---|---|
| AIT-001 | **Given** AI enabled **when** the last evidence of a step becomes `stored` **then** exactly one pipeline job is enqueued, even if the event is delivered twice. **Given** AI disabled **then** none. | AIC-001 |
| AIT-002 | **Given** no "bottom panel" item **when** the pipeline runs **then** a `missing_angle` finding names it. | AIC-002 |
| AIT-003 | **Given** a label frame showing serial X for an asset with serial Y **when** the pipeline runs **then** a `wrong_device` finding is created. An unreadable label → `serial_unreadable`. | AIC-003 |
| AIT-004 | **Given** a blurred keyboard photo **when** the pipeline runs **then** a `poor_quality` finding names the keyboard item. | AIC-004 |
| AIT-005 | **Given** before/after sets with a new scratch on the lid **when** compared **then** a `new_damage` finding has region "lid", a confidence, and both frame refs. | AIC-005 |
| AIT-006 | **Given** a `wrong_device` finding **when** the pipeline continues **then** comparison is skipped with the reason recorded, and no model comparison cost is logged. | AIC-006 |
| AIT-007 | **Given** any AI finding **when** it is created **then** asset state, action state, custody and ledger are unchanged, and the finding is `undecided`. | AIC-007 |
| AIT-008 | **Given** an undecided `missing_item` (charger) finding **when** an operator confirms it **then** the reviewer and decision are stored, and a linked `deposit.adjust.propose` still needs another user's approval. | AIC-008 |
| AIT-009 | **Given** an undecided `new_damage` finding **when** "Mark ready" is attempted **then** it is blocked, listing the finding. After it is dismissed, it is allowed (if GP-027's other conditions hold). | AIC-009 |
| AIT-010 | **Given** the AI provider times out **when** an inspection is completed **then** the inspection and mark-ready flow works, and the panel shows "AI check unavailable". | AIC-010 |
| AIT-011 | **Given** pipeline runs for org A and org B at the same time **when** provider requests are captured **then** each request holds frames from one org and one asset only, and the tools are read-only. | AIC-011 |
| AIT-012 | **Given** a frame containing a person's face and a prompt context with a recipient phone number **when** the provider request is captured **then** the face is blurred and the phone number is absent. | AIC-012 |
| AIT-013 | **Given** an org at its monthly quota **when** a new set is stored **then** the pipeline is skipped with "quota reached". Every run logs model, version, tokens and cost. | AIC-013 |
| AIT-014 | **Given** a new model version below the eval thresholds **when** it is deployed **then** comparison stays disabled for it, and the eval result is stored. | AIC-014 |
| AIT-015 | **Given** a `new_damage` finding **when** it is opened **then** the before and after frames show side by side, with the region highlighted and the confidence as text (not colour only). | AIC-015 |
| AIT-016 | **Given** the labeled eval set's no-change pairs **when** comparison runs **then** the false-positive rate ≤ the OQ-08 threshold. This is the release gate. | AIC-014, AIC-005 |

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| OQ-01 | Max video resolution after re-encode | 720p | |
| OQ-02 | Per-file and per-step limits | Video ≤ 3 min and ≤ 300 MB after re-encode; ≤ 12 files per step | |
| OQ-03 | Presigned part URL lifetime | 15 minutes | |
| OQ-04 | Abort incomplete multipart uploads after | 7 days | |
| OQ-05 | Can a vendor see the "before" set for their action? | Yes, only that action's before set | |
| OQ-06 | Evidence retention period | Rental completion + 3 years (confirm with legal review) | |
| OQ-07 | Blur, darkness and duration thresholds | Set from spike data | |
| OQ-08 | Evaluation thresholds (gating) | False-positive rate ≤ 5% on no-change pairs; `new_damage` recall ≥ 80% | |
| OQ-09 | AI model/provider | OPEN, decision #12 | |
| OQ-10 | R2 part size, part count and equal-size rules | From `spikes/rn-multipart-upload/RESULT.md` | |

## 9. Traceability

All 17 evidence requirements (EVD-001…017) are proven by EVT-001…017. All 15 AI requirements (AIC-001…015) are proven by AIT-001…016 (AIT-016 adds the release-gate test). No orphan tests.
