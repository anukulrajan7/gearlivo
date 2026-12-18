# Evidence, video upload & AI condition comparison — spec

- **Kind:** Full
- **Status:** Approved (founder, 2026-12-18) for the v1 subset only. The v1.x rows (EVD-006, 007, 008, 014, 022, 025, 026, 027) and every AIC row wait for ADR-0013 and ADR-0014 to be Accepted.
- **Date:** 2026-10-27
- **Amended:** 2026-10-29 (Wave 7, [ux-review](../../strategy/ux-review.md) recommendations 1 and 9): web photo capture for the counter handover (EVD-031), capture preflight with time cost and a whole-flow storage check (EVD-030), amended EVD-020 and EVD-023 (torch in the hint). Video stays mobile-only; the CTO cut also moves video to v1.x. Changed requirements are marked "(amended 2026-10-29, Wave 7)"; new ones carry a tag `v1` or `v1.x`. Wave 7 integration 2026-10-29: evidence retention clock from privacy-terms-and-data-lifecycle Appendix A row R04 (conflict C2): EVD-017 amended, EVD-OQ-06 answered.
- **Amended:** 2026-10-30 (design, [spec-change-list](../../design/spec-change-list.md) SC-EVD-01, SC-EVD-02 and §9 EVD-C1…C6): one guided camera session per laptop with auto-keep, per-angle illustration and "Tap the label to focus" (new EVD-032), torch kept on for the session (EVD-023), the mobile preflight as one line (EVD-030), the plain queued wording "Saved on this phone" (EVD-002, DSC-22), the AI panel look (AIC-017) and inline finding review at `lg`+ (AIC-019). Changed requirements are marked "(amended 2026-10-30, design)"; new tests are EVT-041, AIT-026 and AIT-027. **Not applied:** the DSC-36 clause that moves decided AI findings into the human findings list, because AIC-017, GP-054 and DS-023 keep AI-originated findings in their own panel; it is listed in EVD-OQ-21 for the founder. No PRD §5.1 invariant is weakened: AI still never commits, evidence stays immutable once `stored`, and only `stored` evidence counts.
- **Amended:** 2026-12-01 (integration, queue #109): v1 photo uploads use **one presigned PUT** ([cto-review §8.6](../../strategy/cto-review.md) slice S3); EVD-003 and EVD-015 mark their video parts v1.x; EVD-005, EVD-009 and EVD-011 now describe the v1 single-PUT path and keep R2 multipart (ADR-0013) for video and large files from v1.x; `evidence.presignParts` is multipart-only (v1.x); EVT-003, EVT-005, EVT-009, EVT-011, EVT-015 and EVD-OQ-03/04 adjusted. Changed requirements are marked "(amended 2026-12-01, integration)". No new command, error code or permission key (`UPLOAD_INCOMPLETE` gains the detail values `object_missing` and `size_mismatch`). Status stays Draft.
- **PRD IDs owned:** AI-09 (P2, pulled forward and extended to video)
- **PRD IDs contributed:** HND-02, HND-04, HND-05, HND-06, AST-07, VND-03, VND-05, AI-04. Rules applied: §6.3 safety matrix, §6.4 evaluation and cost controls, §9.2 connectivity + cost discipline + AI isolation, §9.4 privacy.
- **§5.2 scenarios tested:** #3 wrong serial on pickup (AIT-003); #8 AI extracts a wrong serial from a photo (AIT-025, supporting [ai-intake](../ai-intake/spec.md), which owns the proposal flow).
- **Research:** [`docs/research/evidence-video-ai.md`](../../research/evidence-video-ai.md), non-overlap verdict **CLEAR**. Evidence is attached to typed rental operations; there are no messages or threads.
- **ADRs:** [0009 R2](../../architecture/adr/0009-object-storage-r2.md) · [0013 multipart upload](../../architecture/adr/0013-video-evidence-multipart-upload.md) (Proposed, spike) · [0014 AI comparison](../../architecture/adr/0014-ai-condition-comparison.md) (Proposed, spike; model OPEN) · [0006 links](../../architecture/adr/0006-identity-authorization-tenancy.md) · [0015 UI stack](../../architecture/adr/0015-ui-stack-and-tokens.md) (Proposed) · [0016 i18n](../../architecture/adr/0016-i18n-and-content.md) (Proposed)
- **Depends on specs:** [commands-and-sync](../commands-and-sync/spec.md) · [design-system](../design-system/spec.md) · [app-shell](../app-shell/spec.md) · [secure-links](../secure-links/spec.md) · [workspace-and-team](../workspace-and-team/spec.md). Used by [rental-golden-path](../rental-golden-path/spec.md) (GP-013, GP-014, GP-026, GP-027), [smart-actions](../smart-actions/spec.md) (INSPECT/REPAIR, `verified`, SA-012, SA-045) and [asset-catalog](../asset-catalog/spec.md) (`evidence.step = catalog`, serial identity check).
- **Platforms:**
  - Mobile (RN CLI): capture, upload, review.
  - Web admin: review evidence and AI suggestions; AI settings; and (new, Wave 7) photo capture inside the counter handover GP-S12, by webcam or file (EVD-031, **photos only in v1**).
  - External link page: vendor upload via browser.
- **Prefixes:** requirements `EVD-` / `AIC-` · tests `EVT-` / `AIT-` · screens `EVD-S` · open questions `EVD-OQ-` · copy namespaces `evd.` and `aic.`
- **Design system version:** design-system Draft 2026-10-27 (version 0.1)
- **Spikes before approval:**
  - `spikes/rn-multipart-upload/`: R2 part limits, presigned UploadPart from React Native, background upload on iOS/Android, resume after app kill.
  - `spikes/ai-condition-compare/`: accuracy and cost on ~50 labeled before/after laptop pairs, including no-change pairs.

Vocabulary: [_vocabulary.md](../_vocabulary.md) (evidence status/kind/step, finding type/status, the `ai` colour role). No new enum values are introduced; display-only reasons (for example "Waiting for Wi-Fi") are reason lines under an existing `evidence.status`, see §5.z.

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
| Capture UX for device conditions: permission, storage, Wi-Fi-only, orientation, low light | Photo editing, filters, annotations drawn by users → not planned |
| Uploads list, evidence grid with before/after, AI panel, finding review, AI settings, vendor upload page | Comments or replies on evidence or findings → never (no threads; a review note is one optional field on a decision) |

### 2.1 Non-overlap check

| Question | Answer |
|---|---|
| Could any object here exist without a specific asset or rental? | No. Every evidence record links to a typed rental operation (`evidence.step`) and its action or rental line. The one exception, `catalog` photos, belongs to one asset ([asset-catalog](../asset-catalog/spec.md)). A finding belongs to one asset and one evidence set. |
| Can people send free-form messages to each other here? | No. A vendor link page does exactly one thing: upload evidence for one action. The AI panel shows typed findings with Confirm/Dismiss; it is **suggestions, not a conversation** (no prompt box, no reply). The optional review note is one field on a decision, not a thread. |
| Would this look at home in a generic project or helpdesk tool? | File attachments would. The shape would not: fixed checklist angles per asset category, a serial-label identity check, integrity hash, immutable records, and before/after comparison tied to a rental's dispatch and return. |

| Drift risk | Reshape that keeps it safe |
|---|---|
| Evidence grid becomes a media gallery or shared drive | The grid is addressable only through a record (action, handover, return, inspection); no free upload area, no folders |
| Review notes become comment threads | One optional note per decision, shown read-only; no replies, no mentions, no notifications from notes |
| `AISuggestionPanel` becomes a chat assistant | Typed findings only; fixed actions; no free-text input to the model (AIC-011, DS-023) |
| Vendor page grows into a vendor portal | One link = one action = upload plus "Done" (EVD-014); anything else is the `vendors` spec's structured updates |

## 3. Roles and permissions

| Role | Permissions (`can()` keys) | Cannot |
|---|---|---|
| `owner` | All below + `ai.settings.manage` (enable AI, quotas) | — |
| `operations` | `evidence.view`, `evidence.capture`, `ai.finding.review`, `link.issue` (vendor upload links) | Change AI settings (`ai.settings.manage`) |
| `warehouse` | `evidence.capture` and `evidence.view` for the handover/return actions they work on | Review AI findings, see the AI panel, see vendor commercials |
| `technician` | `evidence.capture` and `evidence.view` for INSPECT/REPAIR actions assigned to them, and `ai.finding.review` on those | Other actions' evidence |
| Vendor (via link) | Upload up to the link's file limits for one action; view that action's "before" set only if the org allows it (EVD-OQ-05) | Any other record or evidence |

Server-side checks are listed in §4. A hidden button is not a permission check. The matrix is owned by [workspace-and-team Appendix A](../workspace-and-team/spec.md#appendix-a-default-role--permission-matrix); this spec only cites `evidence.view`, `evidence.capture`, `ai.finding.review` and `ai.settings.manage`.

## 4. Requirements (EARS)

### 4.1 Capture

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| EVD-001 | When a user starts capture for a handover, return, inspection or vendor step, the SDK shall show the category's checklist (laptop: lid, screen on, keyboard/trackpad, left ports, right ports, bottom panel, serial label, charger and accessories), and link each captured item to a checklist entry. | event | HND-02 | v1 |
| EVD-002 | When an item is captured, the SDK shall durably store a local evidence record `{evidence_id, kind, linked record, checklist item, file path, sha256, size, duration, captured_at}` before showing it as queued. The queued item reads "Saved on this phone" and a `stored` item reads "Uploaded" on mobile (the single queued wording of DSC-22). (amended 2026-10-30, design) | event | §9.4 | v1 |
| EVD-003 | Before upload, the SDK shall strip location and device metadata, scale photos to a 1600 px long edge, and (from v1.x, when video ships) re-encode video to the org's maximum resolution (EVD-OQ-01). (amended 2026-12-01, integration: video is v1.x, queue #109) | ubiquitous | §9.4, §9.2 cost | v1 |
| EVD-004 | If a file's declared size, duration or the step's file count exceeds the org limits (EVD-OQ-02), then the system shall reject `evidence.createUpload` with `MEDIA_LIMIT_EXCEEDED`, stating the limits. | unwanted | §9.2 cost | v1 |

### 4.2 Upload

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| EVD-005 | When `evidence.createUpload` is accepted, the server shall issue the upload under `org/<org_id>/evidence/<evidence_id>/` with a short lifetime (EVD-OQ-03). **In v1 (photos only)** it shall return **one presigned PUT URL** bound to the object key and content type, so a single request uploads the photo; size and SHA-256 are checked after upload (EVD-009, EVD-010). **From v1.x (video, and any file above the single-PUT size limit)** it shall instead start an R2 multipart upload and return the upload id and presigned part URLs (ADR-0013). (amended 2026-12-01, integration: v1 photos use a single presigned PUT, [cto-review §8.6](../../strategy/cto-review.md) slice S3; queue #109) | event | ADR-0013 | v1 |
| EVD-006 | When a part upload succeeds, the SDK shall persist its part number and ETag locally before starting the next part. | event | §9.2 | v1.x |
| EVD-007 | When an upload is interrupted (network loss, app kill, expired part URL), the SDK shall resume from the first unconfirmed part, requesting fresh part URLs with `evidence.presignParts`, without re-sending confirmed parts. | event | §9.2 | v1.x |
| EVD-008 | Where the client is the mobile app, the SDK shall continue uploads while the app is in the background, using the platform background-transfer service. | optional | §9.2 | v1.x |
| EVD-009 | When `evidence.completeUpload` is called, the server shall mark the upload complete only if the object is fully present: **in v1** (single PUT) the object exists with the declared size (its SHA-256 is then checked by EVD-010); **from v1.x** (multipart) every declared part is present and the multipart upload is completed. Otherwise it shall respond `UPLOAD_INCOMPLETE`, with the missing part numbers for a multipart upload and `object_missing` or `size_mismatch` for a single PUT. A repeated call returns the stored result (CMD-010). (amended 2026-12-01, integration, queue #109) | event | ADR-0013 | v1 |
| EVD-010 | When an upload completes, the worker shall compute the stored object's SHA-256. If it differs from the declared hash, then the system shall mark the evidence `integrity_failed` and ask the capturer to re-upload. | event | §5.1 #3 (proof) | v1 |
| EVD-011 | If an upload is not completed within EVD-OQ-04 days, then the system shall expire it (in v1 the single-PUT URL lapses and any partial object is deleted; from v1.x a multipart upload is aborted), and the SDK shall show "Upload expired, capture again" for that item. (amended 2026-12-01, integration, queue #109) | unwanted | §9.2 cost | v1 |

### 4.3 Records, access, processing

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| EVD-012 | The system shall make an evidence record immutable once it is stored. A correction is a new evidence record that references the one it supersedes, with a reason. | ubiquitous | §5.1 #9, FND-06 | v1 |
| EVD-013 | The system shall serve evidence downloads only via short-lived presigned GET URLs, issued only to actors permitted to view the linked record. Requests for another org's keys shall be denied. | ubiquitous | §9.2, §9.4 | v1 |
| EVD-014 | When a vendor uses an upload link, the system shall accept only uploads within that link's action, file-count and size limits, and expose no other record or evidence. | event | VND-03, §5.1 #10 | v1.x |
| EVD-015 | When an upload completes, the worker shall validate the media and mark invalid media `invalid_media`: in v1 a photo's image format and dimensions, with a preview; from v1.x a video's container, codec and duration within tolerance of the declared value, with keyframes and a preview. (amended 2026-12-01, integration: video is v1.x, queue #109) | event | ADR-0013 | v1 |
| EVD-016 | The server shall count only evidence in status `stored` towards a step's mandated evidence (GP-013). | ubiquitous | HND-02 | v1 |
| EVD-017 | The system shall retain evidence media (photos, video, signatures, and catalog photos of an asset) for 3 years after its clock, and the AI condition findings on it for the same period: the clock is the rental closing (`completed` or `cancelled`) for evidence tied to a rental or action of a rental, and the asset being retired for evidence tied only to an asset (LGL Appendix A rows R04 and R05, conflict C2). There is no per-organization setting. It shall delete media only through the logged retention job (LGL-021), pseudonymise a signer name with its contact (CUR-034), and track stored bytes per org. Evidence of a unit never rented and never retired is kept while the unit exists. (amended 2026-10-29, Wave 7) | ubiquitous | §9.4, §9.2 cost | v1 |

### 4.4 AI checks

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| AIC-001 | Where AI checks are enabled for the org, when all evidence of a step is `stored`, the system shall enqueue the AI pipeline once per evidence set (idempotent job key). | optional | AI-09 | v1.x |
| AIC-002 | The system shall report each required checklist item that has no matching evidence as a `missing_angle` finding. | ubiquitous | HND-02 | v1.x |
| AIC-003 | When a serial-label frame exists, the system shall extract the serial and compare it, normalized, with the asset's serial. A mismatch creates a `wrong_device` finding; an unreadable label creates `serial_unreadable`. | event | §5.2 wrong serial | v1.x |
| AIC-004 | The system shall flag blurred, too-dark or too-short items as `poor_quality` findings, using deterministic thresholds (EVD-OQ-07). | ubiquitous | §6.4 | v1.x |
| AIC-005 | When a before set (latest dispatch or vendor pickup of that asset) and an after set both exist, and AIC-002..004 found no blocking issue, the system shall compare matched keyframe pairs per checklist item. It shall output structured findings (`new_damage`, `missing_item`) with region, confidence, `before_ref` and `after_ref`. | event | AI-09, HND-05 | v1.x |
| AIC-006 | If an earlier stage reports a blocking finding (`wrong_device`, `serial_unreadable`, `poor_quality` on a required item), then the system shall skip comparison and record the reason. | unwanted | §6.4 cost | v1.x |
| AIC-007 | The system shall store every AI result as an `undecided` proposal in `ai.condition_finding`, and AI shall never change asset state, action state, custody or ledger entries. | ubiquitous | §6.3, HND-05 | v1.x |
| AIC-008 | When a permitted user reviews a finding (`ai.finding.review`: confirm or dismiss, with an optional note), the system shall record the decision and reviewer. A confirmed finding may be linked to a `deposit.adjust.propose`, which still needs approval (GP-031). | event | HND-05, ACT-04 | v1.x |
| AIC-009 | While an asset has an `undecided` finding of type `wrong_device`, `new_damage` or `missing_item`, the system shall block `inspection.markReady` and list the finding as a blocker. | state | HND-06 | v1.x |
| AIC-010 | If the AI pipeline fails, times out or is disabled, then capture, upload, inspection and handover shall work unchanged, and the review panel shall show "AI check unavailable". | unwanted | AI-04 | v1.x |
| AIC-011 | The system shall send each model request evidence from exactly one org and one asset, with read-only tools only. | ubiquitous | AI-02, §9.2 AI isolation | v1.x |
| AIC-012 | Before any provider call, the system shall blur detected faces in frames and send no names, phone numbers or addresses in prompts. | ubiquitous | §6.4 redaction, §9.4 | v1.x |
| AIC-013 | The system shall log model, version, tokens and cost per pipeline run. If an org's monthly AI quota is reached, then the system shall skip AI checks with the reason "quota reached". | ubiquitous | §6.4 cost | v1.x |
| AIC-014 | The system shall enable comparison (AIC-005) for a model version only after that version passes the evaluation thresholds (EVD-OQ-08) on the labeled set, and shall store the evaluation result. | ubiquitous | §6.4, AI-10 | v1.x |
| AIC-015 | When a finding is displayed, the system shall show its before and after frames side by side, with the region highlighted and the confidence as text. | event | §6.3 explainability | v1.x |

### 4.5 Capture UX and device conditions

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| EVD-018 | If camera permission is denied or restricted, then the app shall explain in one sentence why the camera is needed, offer "Open settings", offer "Choose from gallery" where EVD-019 allows it, and keep the checklist progress. | unwanted | HND-02 | v1 |
| EVD-019 | Where gallery import is allowed (EVD-OQ-11), the SDK shall let the capturer pick an existing photo or video for a checklist item, label the item "From gallery", record `source = gallery` and `captured_at_verified = false` (device file dates are not trusted), and apply EVD-003 stripping and limits. | optional | HND-02, §9.4 | v1 |
| EVD-020 | Before step 1 of a handover, return or inspection flow (EVD-030), and again when a unit's capture starts, if free device storage is below the estimated need (EVD-OQ-12; for the flow check, the need of every unit in the action), then the app shall show the free space and the need, block video capture, and still allow photos that fit. (amended 2026-10-29, Wave 7) | unwanted | §9.2 | v1 |
| EVD-021 | Where "Upload on Wi-Fi only" is on (a per-device preference, default per EVD-OQ-13), the SDK shall hold uploads on mobile data, show "Waiting for Wi-Fi", and offer "Upload now on mobile data" per file. The override applies to that file only. | optional | §9.2 cost | v1 |
| EVD-022 | The capture overlay shall work in portrait and landscape, suggest landscape for the video walkaround, and the SDK shall normalise rotation when preparing files so the preview, grid and AI keyframes are upright. | ubiquitous | HND-02 | v1.x |
| EVD-023 | While the camera preview is darker than the low-light threshold (EVD-OQ-07), the overlay shall show a hint to move to light or turn on the torch, without blocking capture. Where the device has a torch, the hint shall contain a one-tap "Turn on torch" button (the torch control at the top of the overlay stays); after one tap the hint shall read "Torch is on" and shall not repeat while the torch stays on. (amended 2026-10-29, Wave 7) Once turned on, the torch shall stay on for the rest of that camera session (EVD-032) and turn off when the camera closes. (amended 2026-10-30, design) | state | HND-02 | v1 |
| EVD-024 | The SDK shall announce upload progress to assistive technology in a polite live region only when a file changes state, and at most once every 10 seconds per file (EVD-OQ-16), never once per percentage step. | ubiquitous | §9.3 a11y | v1 |
| EVD-025 | The before/after compare shall be operable by keyboard and screen reader through a labelled toggle (not drag-only), shall announce which set is shown, and on web shall also offer a side-by-side view. | ubiquitous | HND-05 | v1.x |
| EVD-026 | When a capturer retakes an item still `captured`, the SDK shall abort any started multipart upload, replace the local item and delete the replaced file. When the item is already `stored`, "Re-capture" shall create a new record that supersedes it with a reason (EVD-012). | event | §5.1 #9 | v1.x |
| EVD-027 | While a vendor has an upload link open in a browser, the page shall persist upload state locally, resume from the first unconfirmed part when reopened in the same browser, show "Done" only after `vendor.evidence.completeUpload` succeeds, and show the neutral page when the link is invalid (`LINK_INVALID`). | state | VND-03 | v1.x |
| EVD-028 | While a queued command references evidence that is not yet `stored` (GP-014), the Uploads screen shall show on that evidence which command is waiting for it. | state | HND-02 | v1 |
| EVD-029 | If `evidence.createUpload` is rejected `FORBIDDEN` because the capturer's permission was revoked (CMD-021), then the SDK shall keep the local file, show "Not permitted", and delete it only when the capturer confirms discarding. | unwanted | §9.2 | v1 |

### 4.6 AI review and settings

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| AIC-016 | Every AI finding shown to a user shall be phrased as a possibility ("Possible …, needs your review", `common.ai.possible`), and no AI-originated string shall name a cause, a person or liability. | ubiquitous | §6.3 | v1.x |
| AIC-017 | The AI panel shall render in its own region with the `ai` colour role, the heading `common.ai.panelTitle` and an icon. The system shall never place an AI finding in a human findings list; decided findings stay in the panel under "Reviewed" with their decision. (amended 2026-10-30, design, DSC-36) The panel is a `card` with a 1 px dashed `ai-border` and a sparkle icon in the title, not a tinted panel; each finding uses an `ai` subtle stamp; its buttons are `secondary` or `quiet` and never the screen's ink primary, which stays the human decision ("Mark ready", "Save inspection"); the panel sits after the human findings. A decided finding collapses to one line with the reviewer's name and time ("Confirmed by Ravi, 3 Nov 10:12") and stays in the panel under "Reviewed". | ubiquitous | DS-023, HND-05 | v1.x |
| AIC-018 | While AI checks are off, over quota, failed or skipped, the panel shall show the specific state with its reason ("AI checks are off", "quota reached", "AI check unavailable", "comparison skipped: …") and shall never block capture, upload, inspection or handover (AIC-010). | state | AI-04 | v1.x |
| AIC-019 | When a user opens a finding for review, the dialog shall show the before and after frames, region and confidence as text, and an optional note (max 500 characters). The user shall choose Confirm or Dismiss explicitly (no default). The decision is recorded once; a decided finding is not editable. (amended 2026-10-30, design, SC-EVD-01) On the web at `lg` and above the review opens **inline** in the finding's row of the AI panel (frames side by side) instead of a dialog, with the same content and rules; below `lg` it is the dialog, and on mobile a bottom sheet. | event | HND-05 | v1.x |
| AIC-020 | Where the user has `ai.settings.manage`, the AI settings screen shall let them enable or disable AI checks and set the monthly quota, show this month's usage, and send `ai.settings.update`. When AI is first enabled the screen shall state what is sent (frames only, faces blurred, no names or contact details) and store an explicit acknowledgement with the setting. | optional | AI-09, §9.4 | v1.x |
| AIC-021 | The system shall show AI findings and the AI panel only to actors with `ai.finding.review` on the action (technician: assigned INSPECT/REPAIR only), and shall deny reads of findings to others, including other orgs. | ubiquitous | §9.2 | v1.x |

### 4.7 Wave 7 additions (2026-10-29)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---| --- |
| EVD-030 | Before step 1 of the mobile handover stepper (GP-S07), the return and inspection flows, and the web counter handover (GP-S12), the screen shall show a capture preflight with: (a) what the organization requires per unit (the photo count, and a video where mandated, GP-013); (b) the estimated time per unit and in total for the units in the action ("4 photos and a short video per laptop. About 2 minutes each."), worded as an estimate and computed from the mandated evidence and the constants of EVD-OQ-18; (c) on mobile, the free-storage result against the need for the whole flow (EVD-020); (d) the Wi-Fi-only state when it is on (EVD-021). The preflight shall block nothing the rules allow (only the video block of EVD-020 applies), shall show before the first scan only, and shall not appear again for the same action once any unit has been scanned. On the web there is no device-storage check, because the web client stores no evidence locally (EVD-031). `v1`. (amended 2026-10-30, design) On mobile and on the web the preflight is **one line** at the top of the flow's first step ("4 photos per laptop · about 1 min each · storage OK"), not a separate screen, and reaching the first scan needs no tap on it (GP-068). | event | HND-02, §9.2 | v1 |
| EVD-031 | Where the client is the web admin inside the counter handover (GP-S12), the system shall let the capturer add photos by webcam (`getUserMedia`) or by choosing files, and no video in v1. The web client shall call `evidence.capture` online, strip location and device metadata and scale photos to the 1600 px long edge in the browser before upload (EVD-003), label a webcam photo `source = camera`, label a chosen file "From file" with `source = gallery` and `captured_at_verified = false` where gallery import is allowed (EVD-019, EVD-OQ-11), and otherwise hide the file option. It shall upload a photo as one part with the same commands as the app (`evidence.createUpload`, `evidence.presignParts`, `evidence.completeUpload`), retry the whole file on failure, queue nothing and keep no local evidence record (online-only, GP-064), and count a photo toward the mandated evidence only when it is `stored` (EVD-016). Limits, hash check, validation, immutability, supersede-with-reason and access rules (EVD-004, EVD-010, EVD-012, EVD-013, EVD-015, EVD-026) apply unchanged. If the browser cannot use the camera, the page shall explain it in one sentence and offer the file picker. A mandated video item shall show "Video is added on your phone" with "Use my phone" (GP-065). `v1`. | optional | HND-02, §9.4 | v1 |

### 4.8 Design additions (2026-10-30)

| ID | Requirement | Type | PRD | Slice |
|---|---|---|---|---|
| EVD-032 | When capture starts for a unit on mobile (handover, return or inspection), the app shall open **one guided camera session** that takes every required photo angle of the checklist (EVD-001) in order and closes itself after the last. For each angle the overlay shall show the angle's name and a simple line illustration ("Charger, plug visible"), the progress as dots and "{n} of {total}", and on the serial-label angle the hint "Tap the label to focus". After the shutter the photo shall be **kept automatically**: the local record is stored before any feedback (EVD-002), the overlay moves to the next angle, and the new thumbnail shows "Saved on this phone · Retake" for 3 seconds; "Retake last" stays on screen and any thumbnail opens full size with "Retake". A retake follows EVD-026 unchanged (a `captured` item is replaced and its file deleted; a `stored` item is superseded with a reason, EVD-012). After the last angle the unit shows "{n} of {n} photos · Saved on this phone", and the checklist view is for review only. Gallery import where allowed (EVD-019), the permission-denied path (EVD-018), the storage check (EVD-020) and the low-light hint with the torch (EVD-023) work inside the session. The web capture of EVD-031 keeps its inline Keep / Retake. `v1`. | event | HND-02, §9.2 | v1 |

## 5. Commands

| Command | Path | Permission | Success effect | Error codes | Requirements |
|---|---|---|---|---|---|
| `evidence.capture` | offline | `evidence.capture` | Local evidence record queued (optional `supersedes` + reason; `source`) | `VALIDATION_FAILED` | EVD-001..003, EVD-019, EVD-026, EVD-032 |
| `evidence.createUpload` | online | `evidence.capture` | v1: one presigned PUT URL (photos). v1.x: multipart started, part URLs (amended 2026-12-01, integration) | `MEDIA_LIMIT_EXCEEDED`, `FORBIDDEN` | EVD-004, EVD-005, EVD-029 |
| `evidence.presignParts` | online | `evidence.capture` (same uploader) | Fresh part URLs (multipart only, v1.x; amended 2026-12-01, integration) | `FORBIDDEN`, `UPLOAD_EXPIRED` | EVD-007 |
| `evidence.abortUpload` | online | `evidence.capture` (same uploader) | Upload abandoned (v1: the PUT URL is revoked and any partial object deleted; v1.x: multipart aborted), local retake can proceed | `FORBIDDEN` | EVD-026 |
| `evidence.completeUpload` | online | `evidence.capture` (same uploader) | Evidence `stored` → worker | `UPLOAD_INCOMPLETE`, `UPLOAD_EXPIRED` | EVD-009, EVD-010 |
| `vendor.evidence.createUpload` / `.presignParts` / `.completeUpload` | link-api | link scope (`vendor_upload`) | As above, for one action | `LINK_INVALID`, `MEDIA_LIMIT_EXCEEDED`, `UPLOAD_INCOMPLETE`, `UPLOAD_EXPIRED` | EVD-014, EVD-027 |
| `ai.finding.review` | online | `ai.finding.review` | Finding confirmed/dismissed, with optional note | `FORBIDDEN`, `INVALID_TRANSITION`, `VALIDATION_FAILED` | AIC-008, AIC-019 |
| `ai.settings.update` | online | `ai.settings.manage` | Enable AI, set quota, store acknowledgement | `FORBIDDEN`, `VALIDATION_FAILED` | AIC-001, AIC-013, AIC-020 |

All commands follow [commands-and-sync](../commands-and-sync/spec.md) (`CMD-`). The vendor commands run on the link-api path under the `vendor_upload` purpose ([secure-links](../secure-links/spec.md) Appendix A): `createUpload` and `presignParts` check state on every call and do not use up the link; `completeUpload` commits it (LNK-028). Sensitive steps follow the link's `requires_otp` setting and the OTP step-up rules in secure-links; this spec adds no OTP rules of its own.

### 5.x Registry additions (for the integrator)

| Item | Request |
|---|---|
| Command `evidence.presignParts` | Confirm as **online-only**, permission `evidence.capture` (same uploader). Was pending since the first draft. |
| Command `ai.settings.update` | Confirm as **online-only**, permission `ai.settings.manage`. Was pending since the first draft. |
| Command `evidence.abortUpload` (new) | **online-only**, permission `evidence.capture` (same uploader). Needed so a retake of an uploading item frees the multipart (EVD-026). |
| Command `vendor.evidence.presignParts` (new) | **link-api**; completes the vendor trio so a browser can resume (EVD-027). |
| Command `ai.finding.review` | Confirm as **online-only**; add to the §5.1 online-only list if absent. |
| Error code | `410 UPLOAD_EXPIRED` · "The multipart upload was aborted (expired or by the uploader); the item must be captured again" · SDK: mark `upload_expired`, show recovery · copy key `cmd.error.uploadExpired` ("This upload expired. Capture the item again."). Replaces overloading `UPLOAD_INCOMPLETE` for aborted uploads. |
| Existing codes used | `MEDIA_LIMIT_EXCEEDED` (413), `UPLOAD_INCOMPLETE` (422), `LINK_INVALID` (404), `EVIDENCE_MISSING` (422), `FORBIDDEN`, `INVALID_TRANSITION`, `VALIDATION_FAILED`. |
| Permission keys | `evidence.view`, `evidence.capture`, `ai.finding.review`, `ai.settings.manage`: already in the workspace-and-team matrix. No additions. |
| 2026-10-30 (design) | **None.** EVD-032 and the amended EVD-002, EVD-023, EVD-030, AIC-017 and AIC-019 use the registered commands; no command, error code, permission key or enum value is added. |
| Wave 7 (2026-10-29) | **None.** The web client uses `evidence.capture` (online, no queue), `evidence.createUpload`, `evidence.presignParts`, `evidence.completeUpload` and `evidence.abortUpload` as registered. No new command, error code or permission key. |

### 5.y Design-system requests

- `EvidenceCapture`: slots for a permission-denied panel, a storage warning, a low-light hint and a rotate hint; a "From gallery" source label on items.
- `EvidenceUploader`: a reason line under the status chip ("Waiting for Wi-Fi", "Waiting for connection"), a per-file "Upload now on mobile data" action, a throttled live-region announcer (EVD-024), and a "waits for this upload" link slot (EVD-028).
- `EvidenceGrid`: a before/after toggle (`SegmentedControl`-style radio group, not drag-only) plus a side-by-side mode on web (EVD-025).
- `AISuggestionPanel`: state variants `off`, `quota`, `unavailable`, `skipped`, `running`, `nothing-flagged`; a "Reviewed" section; the review dialog uses `Dialog` (web) and a bottom sheet (mobile) with no default button.

- `EvidenceCapture` web mode: webcam preview, file picker, photos only (EVD-031); a `.Preflight` slot (EVD-030); a one-tap torch button inside the low-light hint (EVD-023).
- 2026-10-30 (design, DS-C5): `EvidenceCapture` guided-session slots and states for auto-keep, "Retake last", a thumbnail strip, a per-angle line illustration, the "Tap the label to focus" hint and the always-dark camera surface (EVD-032); `AISuggestionPanel` look per DSC-36 (AIC-017) and an inline review row for `lg`+ (AIC-019).

### 5.z Cross-spec asks

- **design-system / `_vocabulary.md`:** no new enum values. "Waiting for connection" and "Waiting for Wi-Fi" are reason lines under `captured`/`uploading`; "Not permitted" is a reason line under `captured`. Confirm the pattern is allowed.
- **app-shell:** the Uploads screen is listed as its own More item (SHL-010). This spec places it as the "Uploads" section of Unsynced changes ([commands-and-sync CMD-S02](../commands-and-sync/spec.md)). Keep the More entry as a deep link to that section, or fold it.
- **secure-links:** add `vendor.evidence.presignParts` to the `vendor_upload` row of Appendix A.
- **asset-catalog:** `evidence.step = catalog` capture uses EVD-002..012 without a mandated checklist (free angles); its `asset.update` / `asset.read` scoping stays in asset-catalog.
- **smart-actions:** `verified` accepts only `stored` evidence (EVD-016, SA-012); no change requested.
- **commands-and-sync:** register the items in §5.x.
- **rental-golden-path:** GP-064 (web counter handover is online-only, photos only), GP-065 ("Use my phone") and GP-068 (preflight) rely on EVD-030 and EVD-031.
- **commands-and-sync:** confirm that `evidence.capture`, registered as offline-capable, may be sent online without queueing by the web client (EVD-031).
- **smart-actions / app-shell:** none.
- **design-system:** see §5.y; the `OfflineBanner` `compact` variant (DS-056) is used by the capture screens on mobile.

## 6. UI/UX

Uses [design-system](../design-system/spec.md) tokens and composites, and the [app-shell](../app-shell/spec.md) navigation. App-shell decides **where** screens live; this spec defines **what they show and how they behave**. Composites are referenced by [_vocabulary.md](../_vocabulary.md) names only. **No unmapped custom UI.**

### 6.1 Screen inventory

| Screen ID | Name | Platform (M/W/L) | Nav location / route | Roles | Primary action | Entry points | Reqs |
|---|---|---|---|---|---|---|---|
| EVD-S01 | Capture checklist + camera overlay | M, W (web: photos only, inside GP-S12) | Actions → action → "Capture" · `/actions/:actionId/capture`; handover/return/inspection flows embed it; the web counter handover (GP-S12) embeds the web variant | owner, operations, warehouse, technician (scoped) | Mobile: the shutter of the guided session; web: Capture next item | Handover, return, inspection, vendor pickup/completion steps; GP-S12 | EVD-001, 002, 003, 018..023, 026, 030, 031, 032 |
| EVD-S02 | Item preview / retake | M, W (inline in GP-S12) | M: full-size view from a thumbnail (auto-keep, no Keep step). W: over EVD-S01 after each capture · `/actions/:actionId/capture/:itemId` | same as S01 | M: Retake; W: Keep | EVD-S01 thumbnails, EVD-S03 (open an item) | EVD-002, 019, 026, 031, 032 |
| EVD-S03 | Uploads list | M | More → Waiting to send → "Uploads" section (CMD-S02; sync pill) | everyone (own items) | Retry / Upload now on mobile data | More tab, banner link, Handover "waiting" notice | EVD-006..011, 021, 024, 028, 029 |
| EVD-S04 | Evidence grid with before/after | W (full), M (read) | Action detail → "Evidence" tab · `/actions/:actionId?tab=evidence` | owner, operations (all); warehouse, technician (scoped) | Download / Open item | Handover, return, inspection, repair action detail | EVD-012, 013, 016, 025, 026 |
| EVD-S05 | AI suggestions panel | W, M | Inside the INSPECT/REPAIR detail, after the human findings; also Return review | owner, operations; technician (assigned) | none of its own (the screen's primary stays the human decision); per finding "Review" | Inspection detail, evidence tab | AIC-001..010, 015..018, 021 |
| EVD-S06 | Finding review (inline at `lg`+, dialog below) | W (inline in the S05 row at `lg`+, dialog below `lg`), M (bottom sheet) | In or over EVD-S05 | owner, operations; technician (assigned) | Confirm finding or Dismiss (equal, no default) | Finding row in S05 | AIC-008, 015, 016, 019 |
| EVD-S07 | Vendor upload link page | L | `/l/:token` (purpose `vendor_upload`), via [`LinkPageShell`](../design-system/spec.md) | vendor (link) | Send for checking ("Done") | Vendor email/WhatsApp link | EVD-005..011, 014, 027 |
| EVD-S08 | AI settings | W | Settings → AI checks · `/settings/ai` | owner (change), operations (read) | Save | Settings tabs | AIC-001, 013, 014, 020 |

### 6.2 Per-screen spec

#### EVD-S01 Capture checklist + camera overlay

- **Purpose:** answers "what to collect" and, later, "what changed" (fixed angles make before/after comparable).
- **Content priority:**
  1. Progress ("5 of 8") and the step name
  2. Next required angle with an overlay guide
  3. Checklist items with per-item status chips
  4. Device-condition notices (storage, low light, Wi-Fi-only)
  5. Flow preflight (time cost and whole-flow storage check), shown once before step 1 by the handover, return and inspection flows (EVD-030)
- **Layout (mobile, amended 2026-10-30, design, EVD-032):** one guided camera session per laptop, always dark: the angle's name and line illustration, progress dots and "{n} of {total}", the torch toggle, the shutter (72 dp), the last thumbnails and "Retake last". After each shutter the photo is kept automatically and the next angle shows; the session closes itself after the last angle and the unit shows "{n} of {n} photos · Saved on this phone". The checklist list is for review only. Serial-label angle: "Tap the label to focus". Portrait first; landscape allowed (EVD-022). The preflight is one line at the top of the flow's first step (EVD-030).
- **Web variant (Wave 7, EVD-031):** inside GP-S12 the same checklist appears with photo items only. Each item offers "Use the webcam" and "Choose photo files" (where gallery import is allowed); a webcam preview replaces the full-screen overlay; a captured photo shows an inline Keep / Retake (the S02 behaviour); a video item shows "Video is added on your phone" and "Use my phone". Nothing is queued, so there is no `Queued` state; an item is `uploading` and then `stored`. Offline disables capture with "Needs connection".
- **Low light (EVD-023):** the hint contains a "Turn on torch" button; after one tap it reads "Torch is on", and the torch stays on until the camera closes.
- **Actions:** mobile primary the shutter in the guided session; web primary "Capture {item}". Secondary: "Retake last" (mobile), "Choose from gallery" (where allowed), "Skip with reason" only where the step's policy allows it (GP-013 still decides), torch toggle. Destructive: none (discard of a local item is in S02/S03 with `ConfirmDangerous`).
- **Data:** SDK `useEvidenceChecklist(actionId)`, `useEvidenceItems(actionId)`; commands `evidence.capture`; uploads start in the background (EVD-008).

```
Mobile guided session (EVD-032)
┌────────────────────────────────────┐   always dark
│ ✕            Left ports     ☀ Torch│   angle name; torch toggle (48 dp)
│ ● ● ◐ ○                     3 of 4 │   progress dots + text
│      ┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┐       │   line illustration of the angle
│      │   laptop left side  │       │
│      └ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘       │
│ ☾ Too dark. [ Turn on torch ]      │   EVD-023
│ [▣][▣]           ( ◯ )        [↺]  │   thumbs · shutter · Retake last
│ Saved on this phone · Retake       │   on the newest thumbnail for 3 s
│  Gallery                           │   only where allowed (EVD-019)
└────────────────────────────────────┘

Checklist (review)                        Camera overlay (landscape suggested for video, v1.x)
┌────────────────────────────┐            ┌─────────────────────────────────────────┐
│ ← Condition · GL-000126    │            │ [x]  Left ports            ☀ torch   3/8 │
│ Photos & video · 5 of 8    │            │                                         │
│ ▓▓▓▓▓▓▓░░░░░               │            │      ┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┐              │
│ ⚠ Low storage: 310 MB free │            │        (overlay: laptop left side)      │
│ ☁ Wi-Fi only is on         │            │      └ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘              │
│ ┌────┬────┬────┬────┐      │            │ Too dark: move to light or use torch    │
│ │Lid │Scr │Key │LPrt│ ✓…   │            │                                         │
│ └────┴────┴────┴────┘      │            │   [Gallery]     (  ●  Capture  )   [↻]  │
│ ○ Right ports  Not captured│            └─────────────────────────────────────────┘
│ ○ Bottom panel Not captured│
│ ○ Serial label Not captured│            Camera denied
│ ○ Video walkaround         │            ┌────────────────────────────┐
│                            │            │ Camera is off for Gearlivo │
│ [  Capture right ports  ]  │            │ We need it to photograph   │
└────────────────────────────┘            │ the device. [Open settings]│
                                          │ [Choose from gallery]      │
                                          └────────────────────────────┘
```

#### EVD-S02 Item preview / retake

- **Purpose:** confirm the item is usable before it queues (what to collect).
- **Content priority:** 1 preview (photo or video with controls); 2 checklist item name and "From gallery" label if any; 3 hash/size/duration summary (small); 4 Keep / Retake.
- **Actions:** web: primary "Keep" (item uploads at once, EVD-031); secondary "Retake" (replaces the item, EVD-026). Mobile (amended 2026-10-30, design, EVD-032): there is no Keep step; the photo is kept automatically and this view opens from a thumbnail with "Retake" (EVD-026); the item reads "Saved on this phone". For a `stored` item the action is "Re-capture" with a required reason (supersede).
- **Data:** `useEvidenceItem(evidenceId)`; command `evidence.capture` (with `supersedes`).

#### EVD-S03 Uploads list

- **Purpose:** what is waiting, and why.
- **Placement (amended 2026-10-30, design, EVD-C5):** the "Uploads" section of "Waiting to send" (CMD-S02), reached from the sync pill and from More. Item states read "Saved on this phone" (`captured`) and "Uploaded" (`stored`).
- **Content priority:** 1 items needing action (failed, expired, not permitted); 2 in progress; 3 waiting (connection, Wi-Fi); 4 recent stored (last 24 h).
- **Row:** thumbnail, file name, record ("Handover · GL-000126"), `StateBadge` (evidence.status), progress bar with "Part 7 of 17", reason line, and the waiting-command line (EVD-028).
- **Actions:** primary per row depends on state: "Retry upload" / "Re-capture" / "Upload now on mobile data". Discard needs `ConfirmDangerous`.
- **Data:** `useUploads()`; commands `evidence.presignParts`, `evidence.completeUpload`, `evidence.abortUpload`.

```
┌───────────────────────────────┐
│ ← Waiting to send             │
│ Uploads · 4                   │
│ ┌───────────────────────────┐ │
│ │▣ walkaround.mp4  84 MB    │ │
│ │ Handover · GL-000126      │ │
│ │ ☁ Uploading   Part 7 of 17│ │
│ │ ▓▓▓▓▓░░░░░░░ 41%          │ │
│ │ Handover waits for this   │ │
│ └───────────────────────────┘ │
│ ┌───────────────────────────┐ │
│ │▣ bottom.jpg               │ │
│ │ ▤ Saved on this phone     │ │
│ │ Waiting for Wi-Fi         │ │
│ │ [Upload now on mobile data]│ │
│ └───────────────────────────┘ │
│ ┌───────────────────────────┐ │
│ │▣ serial.jpg  ⛨ Integrity  │ │
│ │   check failed [Re-upload]│ │
│ └───────────────────────────┘ │
└───────────────────────────────┘
```

#### EVD-S04 Evidence grid with before/after

- **Purpose:** what changed, and proof for a dispute.
- **Content priority:** 1 per-checklist-item cells with status; 2 before/after toggle; 3 item metadata (captured at, source, hash prefix); 4 download.
- **Layout (web):** grid by checklist item, 4 columns at xl. A "Before | After" toggle switches the set; "Side by side" shows both. Mobile: a read-only list with the same toggle.
- **Actions:** primary "Open item"; secondary "Download" (presigned GET, EVD-013), "Re-capture" (if `evidence.capture` and step open). Only `stored` items count as proof (EVD-016); other statuses show their badge.
- **Data:** `useEvidenceForAction(actionId)`, `useBeforeSet(assetId)`.

#### EVD-S05 AI suggestions panel

- **Purpose:** what changed, flagged for a human.
- **Content priority:** 1 panel heading and state; 2 undecided findings (type, region, confidence, thumbnails); 3 "Reviewed" findings; 4 helper text "Nothing changes until you confirm."
- **Layout (amended 2026-10-30, design, AIC-017):** a `card` with a 1 px dashed `ai-border` and a sparkle icon in the title, placed after the human checklist and findings, never inside them; at `lg` it sits in the right column under the photos. On mobile it is a section below the checklist with the same heading. A decided finding collapses to one line with the reviewer's name and time under "Reviewed", still inside the panel.
- **Actions:** per finding "Review" (`secondary` or `quiet`, never the screen's ink primary), which opens S06 inline at `lg`+ or as a dialog. No free-text input. The panel never applies a change.
- **Data:** `useAiFindings(actionId)`; command `ai.finding.review` via S06.

```
┌ ✦ AI suggestion: needs your review ─ ─ ─ (dashed) ┐
│ Possible new mark or damage, needs your review    │
│ Region: lid, top-left · Confidence: medium (0.71) │
│ ┌──────────────┐  ┌──────────────┐                │
│ │ Before       │  │ After        │                │
│ │ 1 Aug dispatch│ │ today        │                │
│ │   [ Lid ]    │  │ [ Lid ▢region]│               │
│ └──────────────┘  └──────────────┘                │
│ [ Review ]                                        │
│ Nothing changes until you confirm.                │
│ ── Reviewed (1) ────────────────────────────────  │
│ Possible missing item: charger · Dismissed by     │
│ Ravi, 3 Nov 10:12                                 │
└ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─┘
 Unavailable variant:  ✦ AI check unavailable. You can continue without it.   [ Try again ]
```

#### EVD-S06 Finding review dialog

- **Purpose:** the human decision.
- **Placement (amended 2026-10-30, design, AIC-019):** on the web at `lg` and above the review expands inline in the finding's row of S05 with the frames side by side; below `lg` it is a `Dialog`; on mobile a bottom sheet. Same content and rules in every form.
- **Content priority:** 1 finding statement (possible, not a conclusion); 2 before/after frames, region box and confidence text; 3 optional note; 4 Confirm / Dismiss with consequence text.
- **Actions:** two equal-weight `secondary` buttons "Confirm finding" and "Dismiss"; initial focus on the first frame, **neither button is the default** (AIC-019). Confirm text: "Recording this does not set any charge." After confirm, a link "Propose deposit deduction" appears only for users with the deposit permission (approval still required, AIC-008).
- **Data:** `useAiFinding(findingId)`; command `ai.finding.review`.

#### EVD-S07 Vendor upload link page

- **Purpose:** what to collect, from a vendor with no account.
- **Content priority:** 1 job (asset and action in one line); 2 what to capture (checklist for vendor_pickup/vendor_completion); 3 file picker or camera; 4 resumable progress; 5 "Done".
- **Layout:** `LinkPageShell`, one column, 360–480 px, no navigation. Invalid link: neutral page, no data.
- **Actions:** primary "Work done — send for checking" enabled only when required files are `stored`. Secondary: "Choose file", "Use camera".
- **Data:** link-api only (`vendor.evidence.*`). The page stores part state in browser storage (EVD-027).

```
┌────────────────────────────────┐
│ Repair job from Acme Rentals   │
│ MacBook Air M2 · job A-5530    │
│ Please add:                    │
│ ☑ Before video  ☐ After video  │
│ ☐ Serial label photo           │
│ [ Choose file ]  [ Use camera ]│
│ after-repair.mp4 · 120 MB      │
│ ▓▓▓▓▓▓░░░░░░ 50% Part 12 of 24 │
│ You can close this page. It    │
│ resumes from part 13.          │
│ [ Work done — send for checking]│
│ Acme Rentals will inspect first│
└────────────────────────────────┘
```

#### EVD-S08 AI settings

- **Purpose:** the owner controls cost and exposure.
- **Content priority:** 1 on/off; 2 monthly limit and this month's usage; 3 what gets sent; 4 evaluated model/version status (read-only).
- **Actions:** primary "Save". Enabling the first time shows the disclosure with a required acknowledgement checkbox.
- **Data:** `useAiSettings()`; command `ai.settings.update` (online-only).

### 6.3 Component mapping

| Region / element | Web (shadcn/ui) | Mobile (RN Reusables) | DS composite | Notes |
|---|---|---|---|---|
| EVD-S01 checklist rows, progress | `Progress`, list | `Progress`, `RecordList` rows | `EvidenceCapture`, `StateBadge` | Per-item status uses `evidence.status` badges |
| EVD-S01 camera overlay | — | native camera view (react-native-vision-camera class lib, ADR-0007) inside the shell | `EvidenceCapture` | Overlay guide is a composite slot, not custom UI |
| EVD-S01 guided session (mobile) | — | native camera view, thumbnail strip, `Button` | `EvidenceCapture` (guided session: auto-keep, "Retake last", per-angle illustration, label-focus hint; DS-C5) | EVD-032; always-dark surface |
| EVD-S01 notices (storage, Wi-Fi only, low light) | `Alert` | `Alert` | `EvidenceCapture` slots, `DisabledReason` | Text visible, not tooltip-only |
| EVD-S01 permission-denied panel | — | `Alert` + `Button` | `EmptyState` | "Open settings" deep link |
| EVD-S01 web capture (GP-S12) | `Button`, file `Input`, webcam preview (`<video>`), `Progress` | n/a | `EvidenceCapture` (web mode, photos only), `EvidenceUploader`, `EvidenceGrid` | EVD-031; no video in v1 |
| EVD-S01 web permission-denied | `Alert` + `Button` | n/a | `EmptyState` | Falls back to the file picker |
| EVD-S01 flow preflight | `Alert` | `Alert` | `EvidenceCapture` `.Preflight` slot, `DisabledReason` | EVD-030; time cost and storage as text |
| EVD-S01 low-light torch button | n/a | `Button` inside the hint | `EvidenceCapture` low-light hint | EVD-023; label "Turn on torch" |
| EVD-S02 preview + Keep/Retake | inline in the photo card (GP-S12) | full-size view from a thumbnail, Retake only | `EvidenceCapture`, `PrimaryActionBar` | One primary; no Keep on mobile (EVD-032) |
| EVD-S02 supersede reason | `Select` + `Textarea` | native picker + `Textarea` | — | Reason required for stored items |
| EVD-S03 upload rows | — | `Card` rows in `RecordList` | `EvidenceUploader`, `StateBadge`, `StatusChip` | Progress bar + throttled live region |
| EVD-S03 discard | `AlertDialog` | `AlertDialog` | `ConfirmDangerous` | Consequence text |
| EVD-S04 grid, toggle | `ToggleGroup`/`Tabs`, grid | `ToggleGroup`, `RecordList` | `EvidenceGrid`, `StateBadge` | Toggle is a radio group, keyboard operable |
| EVD-S04 download | `Button` | `Button` | — | Presigned GET only |
| EVD-S05 panel | `Card` (dashed `ai-border`), `Alert` | `Card`, `Alert` | `AISuggestionPanel`, `AIProposalCard`, `StateBadge` (`ai` subtle) | Own region after the human findings, never in the human list; buttons secondary or quiet (AIC-017) |
| EVD-S06 review | inline row in S05 at `lg`+, `Dialog` below `lg` | bottom sheet | `AIProposalCard`, `AISuggestionPanel` row; `ConfirmDangerous` not used (decisions are not destructive) | Two buttons, no default (AIC-019) |
| EVD-S06 note | `Textarea` | `Textarea` | — | 500-char counter |
| EVD-S07 page | — | — (browser) | `LinkPageShell`, `EvidenceUploader`, `OtpStep` (when `requires_otp`) | 360–480 px |
| EVD-S08 form | `Switch`, `Input`, `Checkbox` | — | `DisabledReason`, `CountTile` (usage) | Web only |
| States everywhere | — | — | `EmptyState`, `ErrorState`, `LoadingSkeleton`, `OfflineBanner` | — |

Screen coverage: EVD-S01 ✓ EVD-S02 ✓ EVD-S03 ✓ EVD-S04 ✓ EVD-S05 ✓ EVD-S06 ✓ EVD-S07 ✓ EVD-S08 ✓.

### 6.4 States matrix

`n/a` = not applicable. Copy keys are in §6.5.

| Screen | Loading | Empty (first run) | Empty (filtered) | Populated | Stale | Offline | Pending | Queued | Synced | Rejected (code → copy key) | Conflict | Permission hidden | Disabled with reason | Error |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| EVD-S01 | `LoadingSkeleton` rows | checklist with 0 of N | n/a | checklist with progress | n/a | mobile: works fully, notice `evd.capture.offlineNote`; web: online-only, capture disabled `common.offline.needsConnection`, note `evd.web.offline` | n/a | per item `common.state.evidence.captured` | n/a (see S03) | `MEDIA_LIMIT_EXCEEDED` → `cmd.error.mediaLimitExceeded` | n/a | step hidden if no `evidence.capture` on the action | Capture video disabled `evd.capture.storageLow`; camera off `evd.permission.title`; web: video item `evd.web.videoOnPhone`, webcam blocked `evd.web.cameraDenied` | `evd.error.generic` |
| EVD-S02 | preview spinner | n/a | n/a | mobile: full-size view + Retake; web: preview + Keep/Retake | n/a | mobile: works; web: online-only | n/a | mobile: `evd.upload.queued` at once (auto-keep, EVD-032); web: n/a (uploads at once) | n/a | `VALIDATION_FAILED` → `cmd.error.validationFailed` | n/a | n/a | Keep disabled while preview decodes | `evd.error.previewFailed` |
| EVD-S03 | `LoadingSkeleton` | `evd.uploads.empty` | n/a | rows by priority | n/a | all rows `evd.upload.waitingConnection`; banner | `evd.upload.uploading` | `captured` rows | `stored` rows (24 h) | `UPLOAD_EXPIRED` → `cmd.error.uploadExpired`; `UPLOAD_INCOMPLETE` → `cmd.error.uploadIncomplete`; `FORBIDDEN` → `evd.upload.notPermitted` | n/a | rows of other users hidden | Upload on mobile data hidden when not Wi-Fi-only | `evd.error.generic` |
| EVD-S04 | grid skeleton | `evd.grid.empty` | n/a | grid + toggle | `StaleLabel` | read synced thumbnails; downloads `common.offline.needsConnection` | n/a | items `captured` badge | `stored` | n/a | `superseded` badge with link to the replacement | hidden if no `evidence.view` on the action | Download disabled while offline | `ErrorState` |
| EVD-S05 | `LoadingSkeleton` in panel | `aic.state.none` | n/a | findings + Reviewed | `StaleLabel` | cached findings; Review disabled `common.offline.needsConnection` | `aic.state.running` | n/a | n/a | `FORBIDDEN` → `cmd.error.forbidden` | n/a | panel hidden without `ai.finding.review` | Review disabled offline | `aic.state.unavailable` (never blocks) |
| EVD-S06 | frames skeleton | n/a | n/a | frames + note (inline at `lg`+, dialog below) | n/a | Confirm/Dismiss disabled `common.offline.needsConnection` | "Saving…" | n/a (online-only) | closes; toast `aic.review.saved` | `INVALID_TRANSITION` → `cmd.error.invalidTransition`; `VALIDATION_FAILED` (note) → `aic.review.noteTooLong` | already decided elsewhere → `aic.review.alreadyDecided` | hidden without `ai.finding.review` | Buttons disabled while frames load | `aic.error.generic` |
| EVD-S07 | `LoadingSkeleton` | what-to-capture list | n/a | list + file rows | n/a | `evd.vendor.waitingConnection`; resumes | per file `evd.upload.uploading` | n/a (link-api) | file `stored`; "Done" enabled | `MEDIA_LIMIT_EXCEEDED` → `cmd.error.mediaLimitExceeded`; `LINK_INVALID` → neutral page `common.link.invalidTitle` | n/a | n/a | Done disabled until required files stored `evd.vendor.doneReason` | `evd.vendor.error` |
| EVD-S08 | form skeleton | AI off (default) | n/a | form + usage | `StaleLabel` | read-only; Save disabled `common.offline.needsConnection` | "Saving…" | n/a (online-only) | toast `aic.settings.saved` | `FORBIDDEN` → `cmd.error.forbidden`; `VALIDATION_FAILED` → `cmd.error.validationFailed` | n/a | hidden for warehouse, technician | Save disabled until ack when enabling `aic.settings.ackRequired` | `ErrorState` |

#### 6.4.1 Upload row states (EVD-S03, EVD-S01, EVD-S07)

Each row maps to an existing `evidence.status` plus an optional reason line. No new enum values.

| Row state | `evidence.status` | Reason line (copy key) | Primary action | Screen-reader text |
|---|---|---|---|---|
| Saved on this phone | `captured` | `evd.upload.queued` | none (auto) | "Saved on this phone, waiting to upload" |
| Uploading {percent} | `uploading` | `evd.upload.uploading` + `evd.upload.part` | none | announced per EVD-024 |
| Paused, no connection | `uploading` | `evd.upload.waitingConnection` | none (auto resume) | "Waiting for connection. Will resume from part {next}" |
| Wi-Fi-only waiting | `captured` or `uploading` | `evd.upload.waitingWifi` | `evd.upload.useMobileData` | "Waiting for Wi-Fi" |
| Uploaded | `stored` | `evd.upload.stored` | none | "Uploaded" |
| Integrity failed | `integrity_failed` | `evd.upload.integrityFailed` | `evd.upload.reupload` | "Integrity check failed. Re-upload" |
| Upload expired | `upload_expired` | `evd.upload.expired` | `common.evidence.recapture` | "Upload expired. Capture again" |
| Invalid media | `invalid_media` | `evd.upload.invalidMedia` | `common.evidence.recapture` | "This file isn't a usable video" |
| Superseded | `superseded` | `evd.upload.superseded` | none | "Replaced by a newer item" |
| Not permitted | `captured` | `evd.upload.notPermitted` | `evd.upload.discard` | "Not permitted. Ask your owner" |

### 6.5 Copy

Rules: sentence case; state only verified facts; AI wording is "Possible …, needs your review"; no string concatenation; plan for 40% text expansion (Indian languages, H-24). Error copy reuses the CMD error-code copy keys. Shared AI strings (`common.ai.*`) and status labels (`common.state.evidence.*`) are owned by design-system and are not repeated.

| Key | English | Context / translator note | Max length | ICU |
|---|---|---|---|---|
| `evd.capture.title` | Photos and video | S01 heading | 30 | none |
| `evd.capture.progress` | {done} of {total} | Checklist progress | 12 | `done`, `total` |
| `evd.capture.next` | Capture {item} | Primary button | 32 | `item` |
| `evd.capture.offlineNote` | You're offline. Photos are saved on this phone. | Info under heading | 80 | none |
| `evd.capture.storageLow` | Low storage: {free} free, about {need} needed. Photos still work. | Block video, EVD-020 | 80 | `free`, `need` |
| `evd.capture.lowLight` | Too dark. Move to light or turn on the torch. | Hint, EVD-023 | 60 | none |
| `evd.capture.rotate` | Turn your phone sideways for the video. | Hint, EVD-022 | 50 | none |
| `evd.capture.wifiOnlyOn` | Wi-Fi only is on. Uploads wait for Wi-Fi. | Notice | 60 | none |
| `evd.capture.fromGallery` | From gallery | Label on item, EVD-019 | 16 | none |
| `evd.capture.galleryUnverified` | Capture time not verified | Shown on gallery items | 40 | none |
| `evd.capture.chooseGallery` | Choose from gallery | Secondary button | 26 | none |
| `evd.capture.torch` | Torch | Toggle label | 12 | none |
| `evd.permission.title` | Camera is off for Gearlivo | EVD-018 heading | 40 | none |
| `evd.permission.body` | We need the camera to photograph the device. | One sentence | 70 | none |
| `evd.permission.openSettings` | Open settings | Button | 20 | none |
| `evd.preview.keep` | Keep | S02 primary | 12 | none |
| `evd.preview.retake` | Retake | S02 secondary | 12 | none |
| `evd.preview.recapture` | Re-capture | Used for stored items | 16 | none |
| `evd.preview.reasonLabel` | Why are you replacing this? | Supersede reason, EVD-026 | 40 | none |
| `evd.preview.retakeNote` | The old version stays on record as replaced. | Under reason | 60 | none |
| `evd.uploads.title` | Uploads | S03 section heading | 16 | none |
| `evd.uploads.empty` | Nothing waiting to upload. | Empty | 40 | none |
| `evd.upload.queued` | Saved on this phone | Reason line; the single queued wording (DSC-22, EVD-002) | 30 | none |
| `evd.upload.uploading` | Uploading {percent}% | Reason line | 24 | `percent` (number) |
| `evd.upload.part` | Part {done} of {total} | Under progress bar | 20 | `done`, `total` |
| `evd.upload.waitingConnection` | Waiting for connection. Will resume from part {next}. | Paused | 60 | `next` |
| `evd.upload.waitingWifi` | Waiting for Wi-Fi | Wi-Fi-only | 24 | none |
| `evd.upload.useMobileData` | Upload now on mobile data | This file only | 30 | none |
| `evd.upload.stored` | Uploaded | Mobile label for `stored` (EVD-002); the web counter keeps "stored" in `gp.counter.photoCount` | 12 | none |
| `evd.upload.integrityFailed` | Integrity check failed. Re-upload this file. | Reason | 60 | none |
| `evd.upload.reupload` | Re-upload | Button | 14 | none |
| `evd.upload.expired` | Upload expired. Capture again. | Reason | 40 | none |
| `evd.upload.invalidMedia` | This file isn't a usable video. Capture again. | Reason | 60 | none |
| `evd.upload.superseded` | Replaced by a newer item | Reason | 40 | none |
| `evd.upload.notPermitted` | Not permitted. Ask your owner. | EVD-029 | 40 | none |
| `evd.upload.discard` | Discard | Button | 12 | none |
| `evd.upload.discardConfirm` | Discard this file? It will not be uploaded. | `ConfirmDangerous` body | 60 | none |
| `evd.upload.waitingCommand` | {command, select, handover {Handover} return {Return} inspection {Inspection} other {This change}} waits for this upload. | EVD-028 | 60 | `command` |
| `evd.upload.progressAnnounce` | {name}: {percent}% uploaded | Live region (throttled) | 40 | `name`, `percent` |
| `evd.upload.stateAnnounce` | {name}: {state} | Live region on state change | 50 | `name`, `state` |
| `evd.grid.empty` | No photos or video yet. | S04 empty | 40 | none |
| `evd.grid.before` | Before | Toggle option | 10 | none |
| `evd.grid.after` | After | Toggle option | 10 | none |
| `evd.grid.sideBySide` | Side by side | Web option | 16 | none |
| `evd.grid.showing` | Showing the {set, select, before {before} other {after}} set | Live region on toggle, EVD-025 | 40 | `set` |
| `evd.grid.download` | Download | Button | 12 | none |
| `evd.grid.capturedAt` | Captured {date} | Item meta | 30 | `date` |
| `evd.vendor.title` | {org} needs proof for this job | S07 heading | 50 | `org` |
| `evd.vendor.pleaseAdd` | Please add: | List heading | 16 | none |
| `evd.vendor.chooseFile` | Choose file | Button | 14 | none |
| `evd.vendor.useCamera` | Use camera | Button | 14 | none |
| `evd.vendor.resumeNote` | You can close this page. It resumes from part {next}. | Under progress | 60 | `next` |
| `evd.vendor.waitingConnection` | Waiting for connection. We'll continue when you're back online. | Offline | 70 | none |
| `evd.vendor.done` | Work done — send for checking | Primary | 32 | none |
| `evd.vendor.doneReason` | Add the required files first. | `DisabledReason` | 40 | none |
| `evd.vendor.afterDone` | {org} will inspect before closing the job. | Under button | 60 | `org` |
| `evd.vendor.error` | Something went wrong. Your uploaded parts are kept. Try again. | Generic | 70 | none |
| `evd.error.generic` | Something went wrong. Try again. | Generic | 40 | none |
| `evd.error.previewFailed` | Couldn't show this preview. Retake it. | S02 | 50 | none |
| `aic.type.missingAngle` | missing angle | Lowercase noun phrase for `common.ai.possible` | 24 | none |
| `aic.type.wrongDevice` | different device than the asset record | Lowercase | 40 | none |
| `aic.type.serialUnreadable` | unreadable serial label | Lowercase | 30 | none |
| `aic.type.poorQuality` | poor-quality photo | Lowercase | 24 | none |
| `aic.type.newDamage` | new mark or damage | Lowercase | 24 | none |
| `aic.type.missingItem` | missing item | Lowercase | 20 | none |
| `aic.finding.region` | Region: {region} | Under statement | 40 | `region` |
| `aic.finding.confidence` | Confidence: {level, select, low {low} medium {medium} other {high}} ({score}) | Text, not colour only | 40 | `level`, `score` |
| `aic.finding.before` | Before · {date} | Frame caption | 30 | `date` |
| `aic.finding.after` | After · {date} | Frame caption | 30 | `date` |
| `aic.finding.review` | Review | Row button | 12 | none |
| `aic.panel.reviewed` | Reviewed | Section heading | 16 | none |
| `aic.review.title` | Review AI suggestion | Dialog title | 30 | none |
| `aic.review.confirm` | Confirm finding | Button | 20 | none |
| `aic.review.dismiss` | Dismiss | Button | 12 | none |
| `aic.review.noteLabel` | Note (optional) | Field | 20 | none |
| `aic.review.noteCount` | {count}/500 | Counter | 10 | `count` |
| `aic.review.noteTooLong` | Keep the note to 500 characters. | `VALIDATION_FAILED` | 40 | none |
| `aic.review.confirmNote` | Confirming records this finding. It does not set any charge. | Under buttons | 70 | none |
| `aic.review.dismissNote` | Dismissing records that you reviewed it. The photos stay as they are. | Under buttons | 80 | none |
| `aic.review.decided` | {decision, select, confirmed {Confirmed} other {Dismissed}} by {name}, {date} | Reviewed row | 50 | `decision`, `name`, `date` |
| `aic.review.saved` | Decision saved | Toast | 20 | none |
| `aic.review.alreadyDecided` | Someone already reviewed this finding. | Conflict | 50 | none |
| `aic.state.off` | AI checks are off for this workspace. | Panel state | 50 | none |
| `aic.state.turnOn` | Turn on in AI settings | Link, owner only | 26 | none |
| `aic.state.quota` | AI check skipped: monthly limit reached. | Panel state | 50 | none |
| `aic.state.unavailable` | AI check unavailable. You can continue without it. | Panel state | 60 | none |
| `aic.state.tryAgain` | Try again | Button | 12 | none |
| `aic.state.skipped` | Comparison skipped: {reason, select, wrong_device {a different device may have been photographed} serial_unreadable {the serial label wasn't readable} poor_quality {a required photo wasn't usable} other {earlier checks need attention}}. | Panel state | 100 | `reason` |
| `aic.state.running` | Checking photos… | Panel state | 24 | none |
| `aic.state.none` | Nothing flagged. AI can miss things, so review the photos. | Not a clean bill of health | 70 | none |
| `aic.settings.title` | AI checks | S08 heading | 16 | none |
| `aic.settings.toggle` | Check photos with AI | Switch label | 30 | none |
| `aic.settings.help` | AI flags possible differences. You decide. It never changes charges, stock or custody. | Helper | 90 | none |
| `aic.settings.quotaLabel` | Monthly limit (checks) | Field | 30 | none |
| `aic.settings.usage` | {used} of {quota} checks used this month | `CountTile` | 50 | `used`, `quota` |
| `aic.settings.ackTitle` | What gets sent | Disclosure heading | 20 | none |
| `aic.settings.ackBody` | Photo frames only, with faces blurred. No names, phone numbers or addresses. | Disclosure | 90 | none |
| `aic.settings.ackCheckbox` | I understand | Checkbox | 16 | none |
| `aic.settings.ackRequired` | Confirm that you understand what gets sent. | `DisabledReason` | 50 | none |
| `aic.settings.saved` | AI settings saved | Toast | 24 | none |
| `aic.error.generic` | Something went wrong. Try again. | Generic | 40 | none |
| `evd.capture.turnOnTorch` | Turn on torch | Button inside the low-light hint (EVD-023) | 20 | none |
| `evd.capture.torchOn` | Torch is on | Hint after one tap | 20 | none |
| `evd.preflight.title` | Before you start | Preflight heading (EVD-030) | 24 | none |
| `evd.preflight.need` | Each laptop needs {photos, plural, one {# photo} other {# photos}}{hasVideo, select, true { and a short video} other {}}. | Preflight requirement | 80 | `photos`, `hasVideo` |
| `evd.preflight.time` | About {minutes, plural, one {# minute} other {# minutes}} each, about {total, plural, one {# minute} other {# minutes}} for {units, plural, one {# laptop} other {# laptops}}. | Time cost, an estimate | 90 | `minutes`, `total`, `units` |
| `evd.preflight.storageOk` | Storage is fine: {free} free. | Storage result | 40 | `free` |
| `evd.web.offline` | Photos need a connection on the web. | Web offline note | 50 | none |
| `evd.web.videoOnPhone` | Video is added on your phone. | Web video item (EVD-031) | 40 | none |
| `evd.web.cameraDenied` | The browser can't use the camera. Choose photo files instead. | Webcam blocked | 70 | none |
| `evd.session.progress` | {n} of {total} | Guided session progress (EVD-032) | 12 | `n`, `total` |
| `evd.session.savedRetake` | Saved on this phone · Retake | On the newest thumbnail for 3 s | 35 | none |
| `evd.session.retakeLast` | Retake last | Session control | 16 | none |
| `evd.session.focusLabel` | Tap the label to focus | Serial-label angle hint | 30 | none |
| `evd.session.unitDone` | {done} of {total} photos · Saved on this phone | After the last angle | 45 | `done`, `total` |
| `evd.session.angle.charger` | Charger, plug visible | Example angle name with illustration; one key per checklist item | 30 | none |

### 6.6 Accessibility checklist

| Check | EVD-S01 | EVD-S02 | EVD-S03 | EVD-S04 | EVD-S05 | EVD-S06 | EVD-S07 | EVD-S08 |
|---|---|---|---|---|---|---|---|---|
| Focus order defined | ✓ (progress → next item → list) | ✓ (preview → Keep) | ✓ (attention rows first) | ✓ (toggle → grid) | ✓ (heading → findings) | ✓ (dialog: trapped; inline: frames → note → buttons; first frame) | ✓ (job → list → picker → Done) | ✓ (switch → limit → Save) |
| Keyboard path (web) | ✓ web variant: Tab, Enter to capture, Esc closes the preview (mobile: n/a) | ✓ web inline Keep / Retake | n/a | ✓ (toggle arrows, Enter opens) | ✓ | ✓ (Esc closes the dialog; inline row collapses with Esc) | ✓ | ✓ |
| Accessible names | ✓ (`accessibilityLabel` "Capture right ports") | ✓ | ✓ ("walkaround.mp4, uploading 41 percent") | ✓ (`aria-label` per cell) | ✓ | ✓ | ✓ | ✓ |
| Status changes in a polite live region | ✓ | ✓ | ✓ (throttled, EVD-024) | ✓ (toggle announces set) | ✓ (state changes) | ✓ (saved) | ✓ (throttled) | ✓ |
| Touch targets ≥ 48dp / ≥ 24px, 44px primary | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Tokens only; contrast passes | ✓ | ✓ | ✓ | ✓ | ✓ (`ai` role) | ✓ | ✓ | ✓ |
| State never by colour alone | ✓ (icon + text) | ✓ | ✓ (icon + label + reason) | ✓ | ✓ (confidence as text, region outlined and labelled) | ✓ | ✓ | ✓ |
| Reduced motion | ✓ (no shutter animation) | ✓ | ✓ (progress bar steps, no pulsing) | ✓ | ✓ | ✓ | ✓ | ✓ |
| 200% text without clipping | ✓ | ✓ | ✓ (rows wrap) | ✓ (grid reflows) | ✓ | ✓ | ✓ | ✓ |
| Errors associated with fields | n/a | ✓ (reason) | n/a | n/a | n/a | ✓ (note) | ✓ | ✓ (quota) |
| Camera has a manual alternative | ✓ (gallery import where allowed; permission-denied path; on web the file picker) | n/a | n/a | n/a | n/a | n/a | ✓ (file picker) | n/a |
| Signature alternative | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

Specific rules:
- **Live regions:** progress is announced only on state change and at most once per 10 s per file (EVD-024). The progress bar itself has `role="progressbar"` with `aria-valuenow`, which screen readers read on demand, not continuously.
- **Before/after:** a labelled radio-group toggle announces "Showing the before set" (EVD-025). Drag sliders are not used.
- **Region highlight:** the outlined region has a text label ("Region: lid, top-left") so it is never conveyed by the box alone.
- **Review dialog:** focus is trapped; neither button is the default; the note counter is announced only on exceeding the limit.

### 6.7 Responsive behaviour

| Screen | Web xl ≥1280 | Web lg 1024 | Web md 768 | Web < md | Link 360–480 | Mobile compact < 380dp | Mobile regular |
|---|---|---|---|---|---|---|---|
| EVD-S01 | Two columns (checklist · webcam and photos) | same | one column, preview after the list | one column, sticky Capture | n/a | guided session full-screen (always dark); checklist for review; one-line notices | same, notices as cards; landscape allowed with side controls |
| EVD-S02 | Inline in the photo card | same | same | same | n/a | full-screen preview, sticky Keep | same |
| EVD-S03 | n/a | n/a | n/a | n/a | n/a | rows stack: thumbnail above text | thumbnail left |
| EVD-S04 | 4-column grid; side-by-side available | 3 columns | 2 columns; side-by-side stacks | 1 column, toggle only | n/a | list, toggle | list, toggle |
| EVD-S05 | panel in right column beside findings | same | panel below findings | panel below findings | n/a | section below checklist | same |
| EVD-S06 | Inline in the S05 row, frames side by side | same (inline from `lg`) | Dialog full width, frames side by side | full-screen sheet, frames stacked | n/a | bottom sheet, frames stacked | bottom sheet, frames side by side |
| EVD-S07 | n/a | n/a | n/a | n/a | one column; sticky Done | n/a | n/a |
| EVD-S08 | form 720px max | same | same | stacked | n/a | n/a | n/a |

### 6.8 Offline and permission variants

| Screen | Works offline? | "Needs connection" actions | owner | operations | warehouse | technician |
|---|---|---|---|---|---|---|
| EVD-S01 | Mobile: yes (capture, queue). Web: **no** (online-only in v1, EVD-031) | Web: Capture, Choose photo files, Use the webcam | full | full | full (their handover/return actions) | full (assigned INSPECT/REPAIR) |
| EVD-S02 | Mobile: yes. Web: no | Web: Keep, Retake | full | full | full (own scope) | full (assigned) |
| EVD-S03 | Yes (view and queue); uploads resume online | Retry upload, Upload now on mobile data | full | full | full (own items) | full (own items) |
| EVD-S04 | Read (synced thumbnails) | Download, Open original | full | full | read-only (scoped actions) | read-only (assigned) |
| EVD-S05 | Read (cached findings) | Review | full | full | hidden | full (assigned INSPECT/REPAIR) |
| EVD-S06 | No | Confirm, Dismiss | full | full | hidden | full (assigned) |
| EVD-S07 | No (browser needs network; state kept locally) | Upload, Done | hidden (external vendor only) | hidden (staff issue the link, they do not use the page) | hidden | hidden |
| EVD-S08 | Read | Save | full | read-only | hidden | hidden |

## 7. Acceptance tests

Tools: Vitest, Testcontainers, Playwright (web), Maestro (mobile), axe (a11y).

### 7.1 Evidence and upload

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| EVT-001 | e2e-mobile | **Given** a laptop handover **when** capture opens **then** the 8 checklist items show, and each captured file is linked to its item. | EVD-001 |
| EVT-002 | e2e-mobile | **Given** offline **when** a video is captured and the app is killed **then** after a restart the local evidence record exists with its hash, size and duration, and status `Queued`. **Amended 2026-10-30, design:** the item reads "Saved on this phone" and, once `stored`, "Uploaded"; a copy test finds no other queued wording in `evd.*`. | EVD-002 |
| EVT-003 | integration | **Given** a photo with GPS EXIF and a 4K video **when** prepared for upload **then** the uploaded photo has no location metadata and a 1600 px long edge; **from v1.x** the video is at the org's max resolution. (amended 2026-12-01, integration) | EVD-003 |
| EVT-004 | integration | **Given** an org video limit **when** a larger file is declared **then** `MEDIA_LIMIT_EXCEEDED` returns with the limits. | EVD-004 |
| EVT-005 | integration | **Given** a valid createUpload for a photo in v1 **when** it is accepted **then** exactly one presigned PUT URL is returned, the object key starts with `org/<org_id>/evidence/<evidence_id>/`, a PUT with another content type is refused by storage, a wrong size is caught by completeUpload (EVT-009) and a wrong hash by the worker (EVT-010), and the URL expires after EVD-OQ-03. **From v1.x:** a video returns an upload id and part URLs with the same key prefix and lifetime. (amended 2026-12-01, integration) | EVD-005 |
| EVT-006 | unit | **Given** a 10-part upload **when** part 4 succeeds **then** part 4's number and ETag are in local storage before part 5 starts. | EVD-006 |
| EVT-007 | integration | **Given** parts 1–6 confirmed **when** the network drops and the app is killed, then restarted after the part URLs expire **then** new URLs are fetched, parts 7–10 upload, and parts 1–6 are not re-sent. | EVD-007 |
| EVT-008 | e2e-mobile | **Given** an upload in progress on iOS and on Android **when** the app is backgrounded for 5 minutes **then** the upload continues and completes. | EVD-008 |
| EVT-009 | integration | **Given** a v1 photo whose PUT never arrived, and another whose stored size differs **when** completeUpload is called **then** `UPLOAD_INCOMPLETE` with `object_missing` and `size_mismatch`; **when** the PUT is redone and complete is resent **then** it succeeds, and a duplicate complete call returns the stored result (CMD-010). **From v1.x:** given part 9 missing, `UPLOAD_INCOMPLETE` lists part 9 and succeeds after part 9 uploads. (amended 2026-12-01, integration) | EVD-009 |
| EVT-010 | integration | **Given** a declared hash that differs from the stored object **when** the worker verifies **then** the evidence is `integrity_failed` and the capturer sees "Re-upload". | EVD-010 |
| EVT-011 | integration | **Given** a v1 single-PUT upload (and, from v1.x, a multipart upload) left incomplete for EVD-OQ-04 days **when** cleanup runs **then** it is expired, no partial object remains, and the item shows "Upload expired, capture again". (amended 2026-12-01, integration) | EVD-011 |
| EVT-012 | integration | **Given** a stored evidence record **when** `app_user` attempts an update or delete **then** it fails. A correction creates a new record referencing the old one. | EVD-012 |
| EVT-013 | integration | **Given** a warehouse user not on an action **when** they request that action's evidence URL **then** it is denied. **Given** an org-B key **when** an org-A user requests it **then** it is denied. | EVD-013 |
| EVT-014 | integration | **Given** a vendor link allowing 3 files **when** a 4th is uploaded, or another action's evidence is requested **then** both are rejected. | EVD-014 |
| EVT-015 | integration | **Given** a v1 file with a `.jpg` extension that is not a valid image **when** processed **then** it is marked `invalid_media`; a valid photo produces a preview. **From v1.x:** a file with a video extension that is not a valid video, or with a duration 3× the declared value, is marked `invalid_media`, and a valid video produces keyframes and a preview. (amended 2026-12-01, integration) | EVD-015 |
| EVT-016 | integration | **Given** 4 mandated photos, 3 `stored` and 1 still uploading **when** `handover.complete` is checked **then** `EVIDENCE_MISSING` is returned. | EVD-016 |
| EVT-017 | integration | **Given** evidence past retention **when** the retention job runs **then** it is deleted with a log entry, and stored bytes per org decrease accordingly. Evidence inside retention is untouched. **Amended 2026-10-29, Wave 7:** **given** evidence of a rental completed 3 years and 1 day ago, of a rental cancelled 3 years and 1 day ago, catalog photos of a unit retired 3 years and 1 day ago, and catalog photos of an active unit **then** the first three and their AI findings are deleted and the last is kept. | EVD-017 |
| EVT-018 | e2e-mobile | **Given** camera permission denied **when** capture opens **then** the permission panel explains why, offers "Open settings" and (where allowed) "Choose from gallery", and the checklist progress is unchanged. | EVD-018 |
| EVT-019 | integration | **Given** gallery import allowed **when** a photo is picked **then** the item shows "From gallery", `source = gallery`, `captured_at_verified = false`, location metadata is stripped and EVD-004 limits apply. **Given** it is not allowed **then** no gallery option shows. | EVD-019 |
| EVT-020 | e2e-mobile | **Given** free storage below the threshold **when** capture starts **then** the free/need notice shows, video capture is disabled with a reason, and a photo can still be captured. | EVD-020 |
| EVT-021 | e2e-mobile | **Given** "Upload on Wi-Fi only" on and mobile data **when** a video is queued **then** it shows "Waiting for Wi-Fi" and does not upload; **when** "Upload now on mobile data" is pressed **then** only that file uploads and the next file still waits. | EVD-021 |
| EVT-022 | e2e-mobile | **Given** a video recorded in landscape and a photo in portrait **when** prepared **then** preview, grid and keyframes are upright. | EVD-022 |
| EVT-023 | unit | **Given** preview brightness above and below the threshold **when** the overlay evaluates **then** the low-light hint shows only below it and capture is never blocked. | EVD-023 |
| EVT-024 | a11y | **Given** a screen reader and a 17-part upload **when** progress changes **then** announcements occur on state changes and at most once per 10 s per file, not per percent. | EVD-024 |
| EVT-025 | a11y | **Given** the evidence grid **when** the compare toggle is operated by keyboard and by screen reader **then** it changes set, announces "Showing the before set", and no step needs a drag gesture. | EVD-025 |
| EVT-026 | integration | **Given** a `captured` item with a started multipart **when** it is retaken **then** the multipart is aborted, the old file is deleted and only the new item uploads. **Given** a `stored` item **when** re-captured with a reason **then** a new record supersedes it and the old shows `superseded`. | EVD-026, EVD-012 |
| EVT-027 | e2e-web | **Given** a vendor upload at part 12 of 24 **when** the page is closed and reopened in the same browser **then** it resumes at part 13 without re-sending parts 1–12 and "Done" appears only after `completeUpload` succeeds. | EVD-027 |
| EVT-028 | e2e-mobile | **Given** a queued `handover.complete` that references an unuploaded video **when** the Uploads list opens **then** the video row shows "Handover waits for this upload" (GP-014), and the command syncs after the upload is `stored`. | EVD-028 |
| EVT-029 | integration | **Given** queued evidence and a revoked `evidence.capture` permission **when** `createUpload` runs **then** `FORBIDDEN`, the file stays, the row shows "Not permitted", and it is deleted only after the capturer confirms discard. | EVD-029 |
| EVT-030 | integration | **Given** an upload started by user A in org A **when** user B (same org, no access to that action) or org B calls `presignParts` or `abortUpload` **then** both return `FORBIDDEN`. | EVD-007, EVD-013 |
| EVT-031 | e2e-web | **Given** a vendor upload in progress **when** the link is revoked **then** the next call returns `LINK_INVALID` and the page shows the neutral page with no data. | EVD-027, EVD-014 |
| EVT-032 | e2e-mobile | **Given** items in `integrity_failed`, `invalid_media` and `upload_expired` **when** the Uploads list renders **then** each shows its badge with icon and text and a recovery action (Re-upload or Re-capture). | EVD-010, EVD-011, EVD-015 |
| EVT-033 | e2e-mobile | **Given** a phone with low free storage and a DELIVER of 20 laptops **when** the handover starts **then** the preflight shows the free space against the need for all 20 units before the first scan, video capture is disabled with `evd.capture.storageLow`, a photo can still be captured, and the check runs again when a unit's capture starts. **Given** enough storage **then** `evd.preflight.storageOk` shows. | EVD-020 |
| EVT-034 | e2e-mobile | **Given** a preview darker than the threshold **when** the overlay evaluates **then** the hint shows a "Turn on torch" button, one tap turns the torch on and the hint reads "Torch is on" and does not repeat, the top torch control still works, capture is never blocked, the button has an accessible name, and on a device without a torch the button is absent. **Amended 2026-10-30, design:** after the tap the torch stays on through the following angles of the same session and is off once the camera closes. | EVD-023 |
| EVT-035 | e2e-mobile | **Given** an org policy of 4 photos plus a video and a DELIVER of 3 laptops **when** the stepper (GP-S07) and the web counter handover (GP-S12) open **then** the preflight shows "Each laptop needs 4 photos and a short video", "About 2 minutes each, about 6 minutes for 3 laptops", the storage result on mobile only, and the Wi-Fi-only note when on; it blocks nothing the rules allow, and it does not appear again after the first unit is scanned. **Amended 2026-10-30, design:** on both clients it is one line at the top of the first step and needs no tap to reach the first scan. | EVD-030, EVD-020, EVD-021 |
| EVT-036 | unit | **Given** the estimate function and the constants of EVD-OQ-18 **when** it runs for policies of 0, 4 and 8 photos, with and without a video, and 1 and 20 units **then** the per-unit and total minutes equal the table in the test, are never negative, are worded "About", and a policy with no mandated evidence shows no time cost. | EVD-030 |
| EVT-037 | e2e-web | **Given** the counter handover on the web **when** a photo is taken by webcam, another is chosen as a file, and the browser camera is denied **then** the webcam photo is `source = camera`, the file shows "From file" with `captured_at_verified = false` (or the option is hidden where gallery import is not allowed), location metadata is absent and the long edge is 1600 px in the stored object, a denied camera shows `evd.web.cameraDenied` with the file picker, the video item shows `evd.web.videoOnPhone`, and with the network cut capture is disabled and nothing is queued. | EVD-031, EVD-003, EVD-019 |
| EVT-038 | integration | **Given** photos uploaded by the web client **when** the server processes them **then** an oversize file returns `MEDIA_LIMIT_EXCEEDED`, a wrong hash gives `integrity_failed`, an invalid file gives `invalid_media`, a stored photo cannot be updated or deleted, only `stored` photos count toward `handover.complete` (EVT-016), a retake of a stored photo creates a superseding record with a reason, a revoked permission returns `FORBIDDEN`, and an org-B user cannot read or presign the keys. | EVD-031, EVD-004, EVD-010, EVD-012, EVD-013, EVD-016, EVD-026 |
| EVT-039 | a11y | **Given** the web photo capture and the preflight **when** they are walked by keyboard only, with a screen reader, and at 200% text **then** capture, keep and retake work without a pointer, progress is announced politely and throttled (EVD-024), the preflight and the torch/webcam notices are text, and axe reports no violations. | EVD-031, EVD-030, EVD-024 |
| EVT-040 | visual | **Given** the EVD-S01 web variant (webcam ready, permission denied, uploading, stored, video item, offline) and the preflight in `en-IN` and `ta-IN` **when** snapshots are taken at web xl/md/sm **then** they match the baselines and nothing is clipped. | EVD-030, EVD-031 |
| EVT-041 | e2e-mobile | **Given** a 4-photo policy for a laptop handover **when** capture starts **then** one camera session opens on angle 1 with its name and line illustration and "1 of 4"; each shutter keeps the photo with no Keep tap, the local record exists before the overlay moves (killing the app right after a shutter restores that photo), and the newest thumbnail shows "Saved on this phone · Retake" for 3 s; "Retake last" on a `captured` photo replaces it and deletes the old file (EVD-026); the serial-label angle shows "Tap the label to focus"; after angle 4 the camera closes itself and the unit shows "4 of 4 photos · Saved on this phone"; the checklist offers review only. With TalkBack the session is operable and each saved photo is announced. | EVD-032, EVD-002, EVD-026 |

### 7.2 AI checks

| ID | Type | Given / When / Then | Proves |
|---|---|---|---|
| AIT-001 | integration | **Given** AI enabled **when** the last evidence of a step becomes `stored` **then** exactly one pipeline job is enqueued, even if the event is delivered twice. **Given** AI disabled **then** none. | AIC-001 |
| AIT-002 | integration | **Given** no "bottom panel" item **when** the pipeline runs **then** a `missing_angle` finding names it. | AIC-002 |
| AIT-003 | integration | **Given** a label frame showing serial X for an asset with serial Y **when** the pipeline runs **then** a `wrong_device` finding is created. An unreadable label → `serial_unreadable`. | AIC-003 |
| AIT-004 | unit | **Given** a blurred keyboard photo **when** the pipeline runs **then** a `poor_quality` finding names the keyboard item. | AIC-004 |
| AIT-005 | integration | **Given** before/after sets with a new scratch on the lid **when** compared **then** a `new_damage` finding has region "lid", a confidence, and both frame refs. | AIC-005 |
| AIT-006 | integration | **Given** a `wrong_device` finding **when** the pipeline continues **then** comparison is skipped with the reason recorded, and no model comparison cost is logged. | AIC-006 |
| AIT-007 | integration | **Given** any AI finding **when** it is created **then** asset state, action state, custody and ledger are unchanged, and the finding is `undecided`. | AIC-007 |
| AIT-008 | integration | **Given** an undecided `missing_item` (charger) finding **when** an operator confirms it **then** the reviewer and decision are stored, and a linked `deposit.adjust.propose` still needs another user's approval. | AIC-008 |
| AIT-009 | integration | **Given** an undecided `new_damage` finding **when** "Mark ready" is attempted **then** it is blocked, listing the finding. After it is dismissed, it is allowed (if GP-027's other conditions hold). | AIC-009 |
| AIT-010 | integration | **Given** the AI provider times out **when** an inspection is completed **then** the inspection and mark-ready flow works, and the panel shows "AI check unavailable". | AIC-010 |
| AIT-011 | integration | **Given** pipeline runs for org A and org B at the same time **when** provider requests are captured **then** each request holds frames from one org and one asset only, and the tools are read-only. | AIC-011 |
| AIT-012 | integration | **Given** a frame containing a person's face and a prompt context with a recipient phone number **when** the provider request is captured **then** the face is blurred and the phone number is absent. | AIC-012 |
| AIT-013 | integration | **Given** an org at its monthly quota **when** a new set is stored **then** the pipeline is skipped with "quota reached". Every run logs model, version, tokens and cost. | AIC-013 |
| AIT-014 | integration | **Given** a new model version below the eval thresholds **when** it is deployed **then** comparison stays disabled for it, and the eval result is stored. | AIC-014 |
| AIT-015 | e2e-web | **Given** a `new_damage` finding **when** it is opened **then** the before and after frames show side by side, with the region highlighted and the confidence as text (not colour only). | AIC-015 |
| AIT-016 | integration | **Given** the labeled eval set's no-change pairs **when** comparison runs **then** the false-positive rate ≤ the EVD-OQ-08 threshold. This is the release gate. | AIC-014, AIC-005 |
| AIT-017 | unit | **Given** all `aic.*` strings and the finding templates **when** a copy lint runs **then** every finding string uses "Possible … needs your review" and none contains a cause, a person or liability wording. | AIC-016 |
| AIT-018 | visual | **Given** the AI panel beside a human findings list **when** rendered **then** the panel uses the `ai` role with heading and icon, and no AI finding appears in the human list; decided findings appear under "Reviewed". | AIC-017 |
| AIT-019 | e2e-web | **Given** AI off, quota reached, provider failure and comparison skipped **when** the panel renders **then** each state shows its own text and reason, the owner sees "Turn on in AI settings", and "Mark ready" and handover still work. | AIC-018, AIC-010 |
| AIT-020 | e2e-web | **Given** an undecided finding **when** the review dialog opens **then** neither button is focused by default, a 501-character note is rejected, one decision is stored, and a second decision returns `INVALID_TRANSITION`. | AIC-019, AIC-008 |
| AIT-021 | integration | **Given** operations and owner **when** each calls `ai.settings.update` **then** operations gets `FORBIDDEN`; the owner's first enable requires the acknowledgement, which is stored with an audit event. | AIC-020 |
| AIT-022 | integration | **Given** a warehouse user, an unassigned technician and an org-B user **when** each requests findings **then** all are denied; an assigned technician and operations succeed. | AIC-021 |
| AIT-023 | a11y | **Given** the AI panel and review dialog **when** axe runs and focus is traced **then** there are no violations, focus is trapped in the dialog, region and confidence are available as text. | AIC-017, AIC-019 |
| AIT-024 | e2e-mobile | **Given** offline **when** a technician opens a finding **then** cached frames show, Confirm/Dismiss are disabled with "Needs connection", and inspection capture continues. | AIC-019, AIC-010 |
| AIT-025 | integration | **Given** a serial label photo where the model reads "5CD1Z3" at low confidence for asset serial "5CD123" **when** the pipeline runs **then** the result is a `serial_unreadable` or `wrong_device` proposal marked `undecided`, the asset's stored serial is unchanged, and comparison is skipped. (§5.2 #8; supports ai-intake.) | AIC-003, AIC-007, AIC-006 |
| AIT-026 | e2e-web | **Given** an undecided `new_damage` finding on the web inspection page **when** "Review" is pressed at 1280 px **then** the review expands inline in the finding's row with the before and after frames side by side, the region and confidence as text, the optional note and the two equal buttons with neither focused by default; one decision is stored and the row collapses to "Confirmed by {name}, {time}" under "Reviewed". **At** 900 px **then** the same review opens as a dialog; **on** mobile as a bottom sheet. A second decision returns `INVALID_TRANSITION` in every form. | AIC-019, AIC-008 |
| AIT-027 | visual | **Given** the web inspection page with the AI panel, one undecided and one dismissed finding **when** rendered **then** the panel is a card with a dashed `ai-border` and a sparkle icon in its title and no tinted background, it sits after the human findings, its buttons are secondary or quiet, the only ink primary on the screen is the human decision ("Mark ready" or "Save inspection"), and the dismissed finding is one line with the reviewer's name and time under "Reviewed" inside the panel and absent from the human findings list. | AIC-017 |

## 8. Open questions

| ID | Question | Proposed default | Decision |
|---|---|---|---|
| EVD-OQ-01 | Max video resolution after re-encode | 720p | |
| EVD-OQ-02 | Per-file and per-step limits | Video ≤ 3 min and ≤ 300 MB after re-encode; ≤ 12 files per step | |
| EVD-OQ-03 | Presigned URL lifetime (the v1 single PUT URL and, from v1.x, part URLs) | 15 minutes | |
| EVD-OQ-04 | Expire incomplete uploads (v1 single PUT; from v1.x abort multipart) after | 7 days | |
| EVD-OQ-05 | Can a vendor see the "before" set for their action? | Yes, only that action's before set | |
| EVD-OQ-06 | Evidence retention period | Rental completion + 3 years (confirm with legal review) | Answered 2026-10-29 by privacy-terms-and-data-lifecycle Appendix A row R04 (conflict C2): the clock is the rental closed (completed or cancelled) or the asset retired, plus 3 years, and covers catalog photos (EVD-017). Lawyer still to confirm. |
| EVD-OQ-07 | Blur, darkness and duration thresholds | Set from spike data | |
| EVD-OQ-08 | Evaluation thresholds (gating) | False-positive rate ≤ 5% on no-change pairs; `new_damage` recall ≥ 80% | |
| EVD-OQ-09 | AI model/provider | OPEN, decision #12 | |
| EVD-OQ-10 | R2 part size, part count and equal-size rules | From `spikes/rn-multipart-upload/RESULT.md` | |
| EVD-OQ-11 | Is gallery import allowed? | Yes, labelled "From gallery", capture time flagged unverified; no org toggle in P0 | |
| EVD-OQ-12 | Low-storage thresholds | Video needs free space ≥ 2 × max file size; photo ≥ 50 MB; set from spike data | |
| EVD-OQ-13 | Default for "Upload on Wi-Fi only" | Off; a one-time prompt on the first video capture offers to turn it on | |
| EVD-OQ-14 | AI quota unit and default | Pipeline runs per month; default 200; owner editable | |
| EVD-OQ-15 | Can a decided finding be reopened? | No in P0; a mistaken decision is corrected by a new discrepancy | |
| EVD-OQ-16 | Live-region throttle interval | 10 s per file; tune in assistive-tech testing | |
| EVD-OQ-17 | Vendor page file types and browser limits (iOS Safari, large files) | MP4/MOV/JPEG/HEIC; confirm in `spikes/rn-multipart-upload/` browser notes | |
| EVD-OQ-18 | Constants of the time estimate (EVD-030) | 10 s per photo, 45 s per video, 20 s overhead per unit, rounded to the nearest minute (minimum 1), shown as "About". Tune with field data | |
| EVD-OQ-19 | Should the web photo upload resume after a page reload? | No in v1: a photo is one part and is retried whole; an item not yet `stored` is captured again. Revisit with video on the web | |
| EVD-OQ-20 | Extras from the UX review §4.3 that are not in recommendation 9: "Tap the label to focus" text on the serial-label overlay, a walkaround cap of about 30–45 seconds with a visible timer, and 720p default | **Not applied.** 720p is already EVD-OQ-01; the cap would change EVD-OQ-02 (3 minutes). Confirm with the `rn-multipart-upload` spike data | 2026-10-30 (design, EVD-C4): "Tap the label to focus" is applied in EVD-032. The walkaround cap and 720p stay open with video in v1.x |
| EVD-OQ-21 | DSC-36 / components §11 ask that a confirmed or dismissed AI finding "moves to the human list". AIC-017, GP-054 and DS-023 keep AI-originated findings only in the AI panel | **Not applied** (2026-10-30): decided findings collapse to one line with the reviewer's name inside the panel under "Reviewed". Moving them would blur the AI origin of a finding; the founder decides | Open |

### 8.1 Decided defaults 2026-12-18 (wave 2 approval packet)

Added 2026-12-18 from the [wave 2 approval packet](../../plans/2026-12-18-wave-2-approval-packet.md) §2.5. Founder decision 2026-12-18: every proposed default below is accepted (Decided). Decision cells above are unchanged.

| OQ | Proposed default | Reason |
|---|---|---|
| EVD-OQ-01 | Decided 2026-12-18 (founder: all defaults accepted): Keep: 720p, decided with video in v1.x | No video in v1 |
| EVD-OQ-02 | Decided 2026-12-18 (founder: all defaults accepted): v1: at most 12 photos per step, each at most 10 MB as declared (photos are scaled to 1600 px first, EVD-003, so real files are far smaller); the video limits wait for v1.x | Gives EVD-004 a concrete v1 limit without guessing video numbers |
| EVD-OQ-03 | Decided 2026-12-18 (founder: all defaults accepted): Keep: 15 minutes | Long enough for one photo on a slow link; short enough to be useless if leaked |
| EVD-OQ-04 | Decided 2026-12-18 (founder: all defaults accepted): Keep: 7 days | Clears abandoned uploads without racing a slow user |
| EVD-OQ-05 | Decided 2026-12-18 (founder: all defaults accepted): Keep: a vendor sees only that action's before set (v1.x, vendor link) | Scoped to one action (PRD §5.1 #10) |
| EVD-OQ-07 | Decided 2026-12-18 (founder: all defaults accepted): Set from data when Android resumes; nothing needed on the web in v1 | Only the mobile preview checks light; blur checks are AI (v1.x) |
| EVD-OQ-08 | Decided 2026-12-18 (founder: all defaults accepted): Keep: false positives at most 5% on no-change pairs, `new_damage` recall at least 80% (v1.x gate) | ADR-0014 makes the false-positive rate the release gate |
| EVD-OQ-09 | Decided 2026-12-18 (founder: all defaults accepted): Stays OPEN; decide after `spikes/ai-condition-compare/` | AI is v1.x; nothing in slice 2 needs a provider |
| EVD-OQ-10 | Decided 2026-12-18 (founder: all defaults accepted): Keep: from `spikes/rn-multipart-upload/RESULT.md` (v1.x) | Multipart starts with video |
| EVD-OQ-11 | Decided 2026-12-18 (founder: all defaults accepted): Keep: gallery import allowed, labelled "From gallery", capture time unverified. On the web the file picker is the same case: label "From file" | A web file has no trusted capture time either |
| EVD-OQ-12 | Decided 2026-12-18 (founder: all defaults accepted): Keep (mobile only) | No storage preflight on the web |
| EVD-OQ-13 | Decided 2026-12-18 (founder: all defaults accepted): Keep: off, with a prompt on the first video (v1.x) | Only video is big enough to matter |
| EVD-OQ-14 | Decided 2026-12-18 (founder: all defaults accepted): Keep: 200 pipeline runs per month, owner editable (v1.x) | Caps AI cost per org |
| EVD-OQ-15 | Decided 2026-12-18 (founder: all defaults accepted): Keep: a decided finding is not reopened; a new discrepancy corrects it | Append-only decisions |
| EVD-OQ-16 | Decided 2026-12-18 (founder: all defaults accepted): Keep: 10 seconds per file | Tune in assistive-tech testing |
| EVD-OQ-17 | Decided 2026-12-18 (founder: all defaults accepted): Keep: MP4, MOV, JPEG, HEIC; confirm in the browser notes of the multipart spike (v1.x) | Vendor link is v1.x |
| EVD-OQ-18 | Decided 2026-12-18 (founder: all defaults accepted): Keep: 10 s per photo, 45 s per video, 20 s per unit, shown as "About" | Honest estimate; tune with field data |
| EVD-OQ-19 | Decided 2026-12-18 (founder: all defaults accepted): Keep: no resume after a reload; a photo is retried whole | A photo is one small PUT |
| EVD-OQ-20 | Decided 2026-12-18 (founder: all defaults accepted): Keep: the walkaround cap and 720p stay open with video (v1.x) | The "Tap the label" part is already applied (EVD-032) |
| EVD-OQ-21 | Decided 2026-12-18 (founder: all defaults accepted): Keep "not applied": decided AI findings stay in the AI panel under "Reviewed" | The AI origin of a finding must stay visible (AI never commits) |

## 9. Traceability

All 32 evidence requirements (EVD-001…032) and 21 AI requirements (AIC-001…021) are proven by tests EVT-001…041 and AIT-001…027 (AIT-016 adds the release-gate test). Every test cites existing requirement IDs. No orphan tests. Screens EVD-S01…S08 appear in §6.3, §6.4, §6.6, §6.7 and §6.8.

| Requirement group | Proven by |
|---|---|
| EVD-001..004 capture | EVT-001..004 |
| EVD-005..011 upload | EVT-005..011, EVT-030, EVT-032 |
| EVD-012..017 records | EVT-012..017, EVT-026 |
| EVD-018..029 UX and conditions | EVT-018..029, EVT-031 |
| AIC-001..015 pipeline | AIT-001..016 |
| AIC-016..021 review and settings | AIT-017..025 |
| EVD-020, EVD-023, EVD-030, EVD-031 (Wave 7) | EVT-033…040 (amended EVD-020: EVT-033; EVD-023: EVT-034; EVD-030: EVT-035, EVT-036, EVT-039, EVT-040; EVD-031: EVT-037…040) |
| Design 2026-10-30: amended EVD-002, EVD-023, EVD-030, AIC-017, AIC-019; new EVD-032 | EVD-002: EVT-002, EVT-041; EVD-023: EVT-034; EVD-030: EVT-035; AIC-017: AIT-018, AIT-027; AIC-019: AIT-020, AIT-026; EVD-032: EVT-041 |
