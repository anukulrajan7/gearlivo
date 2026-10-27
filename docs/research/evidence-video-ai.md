# Research: evidence, video upload & AI condition comparison

- **Spec:** [evidence-video-ai](../specs/evidence-video-ai/spec.md)
- **Date:** 2026-10-27
- **Non-overlap verdict:** **CLEAR.** Evidence is attached to typed rental operations (handover, return, inspection, vendor pickup/completion) and to one asset or action. There are no messages, threads or comments. The vendor page does one thing (upload for one action). The AI panel shows typed findings with Confirm/Dismiss; it is suggestions, not a conversation. Built from public sources and rental-domain needs; no employer material used.

## Job to be done

A rental operator needs proof of how a laptop looked when it left and when it came back, uploaded reliably from warehouses and customer sites with weak networks, and a quick signal of what looks different. The operator, not the system, decides cause, liability and charges.

## Public sources consulted

| Source | Used for |
|---|---|
| Amazon S3 User Guide: multipart upload overview, limits | Part-based upload model: initiate, upload parts, complete with part ETags; incomplete uploads keep costing storage until aborted; a lifecycle rule can abort them |
| Cloudflare R2 documentation: S3 API compatibility, multipart uploads, presigned URLs, object lifecycle | R2 supports the S3 multipart API and presigned UploadPart; part-size rules (minimum size, equal-size parts except the last, maximum part count) and lifecycle abort options. **Numbers are not copied into the spec**; they are verified in `spikes/rn-multipart-upload/` (EVD-OQ-10) |
| Apple: URLSession background transfers (`URLSessionConfiguration.background`, upload tasks from a file) | The system continues file-based uploads while the app is suspended and relaunches it on completion; uploads must come from a file, not memory. Informs EVD-008 and the native module requirement |
| Android Developers: WorkManager (constraints, long-running and expedited work), foreground services for long transfers | Deferrable, restart-surviving uploads; a network-type constraint maps to "Upload on Wi-Fi only" (EVD-021); long transfers may need a foreground service notification |
| W3C WCAG 2.1 SC 4.1.3 Status Messages; WAI-ARIA 1.2 `aria-live`, `role="status"`, `role="progressbar"`; ARIA Authoring Practices | Progress and status announced politely without moving focus; throttle to avoid flooding screen readers (EVD-024); compare toggle as a labelled radio group, not a drag slider (EVD-025) |
| WCAG 2.1 SC 1.4.1 Use of Color, 2.5.5 Target Size | Region and confidence as text; AI state never by colour alone; touch targets |
| India Digital Personal Data Protection Act, 2023 (public text and government FAQs) | Notice and purpose limitation for video of people on customer premises; data minimisation (strip location, blur faces before any provider call, AIC-012); retention limit and erasure (EVD-017, EVD-OQ-06); processors under contract. Not legal advice; EVD-OQ-06 asks for legal review |
| Mobile platform camera permission guidance (iOS and Android) | Explain-then-ask; handle "denied" with a path to Settings (EVD-018) |
| PRD §6, scope-and-guardrails §4, ADR-0013, ADR-0014 | Owned and contributed IDs; AI never commits; spike gates |

## Findings that shaped the spec

1. **Per-part persistence, not per-file:** S3-style multipart makes resume cheap, but only if the client stores part numbers and ETags before moving on (EVD-006, EVD-007).
2. **Incomplete uploads must be cleaned up:** both S3 and R2 keep parts until aborted, so an abort lifecycle and a visible "Upload expired, capture again" state are needed (EVD-011, new `UPLOAD_EXPIRED`).
3. **Background transfer is platform-specific:** iOS needs file-based background sessions; Android needs WorkManager. This is why the React Native CLI native module is a spike item.
4. **Metered-network control belongs to the user:** a Wi-Fi-only preference with a per-file override fits WorkManager's unmetered constraint and field reality (EVD-021).
5. **Live regions must be throttled:** per-percent announcements make a screen reader unusable; announce state changes and at most one progress update per interval (EVD-024).
6. **Gallery files lie about time:** file dates are editable, so gallery imports are labelled and their capture time is marked unverified (EVD-019, EVD-OQ-11).
7. **Privacy by construction:** strip metadata on device, blur faces before any provider call, send no names or contact details, and store the owner's acknowledgement when AI is first enabled (EVD-003, AIC-012, AIC-020).
8. **AI as suggestions:** findings are worded as possibilities and never merged with human findings, so a reviewer always knows what a person decided (AIC-016, AIC-017).
9. **Non-overlap:** no comment thread on evidence or findings. A review note is one optional field on a decision.

## Drift risks

| Risk | Reshape |
|---|---|
| Evidence grid becomes a shared media gallery | Reachable only through a record; no free upload area |
| Review notes become comments | One optional note per decision; no replies |
| AI panel becomes a chat assistant | No free-text input; fixed actions |
| Vendor page becomes a portal | One link, one action, upload and Done |

## Open items carried to the spec

Part-size rules and browser limits (EVD-OQ-10, EVD-OQ-17), retention period (EVD-OQ-06), AI provider (EVD-OQ-09), gallery policy (EVD-OQ-11), live-region interval (EVD-OQ-16).
