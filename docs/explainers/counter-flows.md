# Counter flows (web): how it works

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `apps/web/src/app/counter/`, `apps/web/src/routes/_app/actions/$actionId/`, `apps/web/src/routes/_app/assets/$assetId/inspection.tsx`, `packages/sdk/src/core/evidence/`, `packages/sdk/src/react/counter-hooks.ts`

## 1. What it does, in simple English

The counter is the desk where a customer picks up or brings back laptops. Think of a parcel counter with a clerk: the clerk checks the parcel against the slip (scan), ticks the contents (accessories), takes a photo, and the customer signs. The web does this online only. Nothing is queued: every line on screen is something the server already said yes to.

Three screens, on the spec paths (SA-072, SA-083): the counter handover (`/actions/:actionId/handover`), the counter return (`/actions/:actionId/return`) and the inspection of one unit (`/assets/:assetId/inspection`). The old `/counter/...` and `/inspection/...` paths are gone.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| GP-010, GP-011 | Scan, typed or webcam serial is checked against the action's units; `SERIAL_MISMATCH` shows inline | `apps/web/test/counter-handover.test.tsx` |
| GP-012, GP-072 | Accessories answered "Packed / Missing", nothing pre-selected; a missing one needs an operations waiver with a reason | `apps/web/test/counter-handover.test.tsx` |
| GP-013, EVD-031 | One stored photo per laptop; "x of y photos stored"; `EVIDENCE_MISSING` shows on the line | `apps/web/test/counter-handover.test.tsx`, `packages/sdk/test/core/counter.test.ts` |
| GP-016, GP-073 | One confirmation per recipient sends one `handover.acknowledgeOnDevice` per line; the terms version and a "Read the terms" link sit on every recipient card; `accept_terms` goes only on the first acknowledgement of a rental, and only with the confirmation ticked | `apps/web/test/counter-handover.test.tsx` |
| GP-OQ-07, RNT-09 | The pinned terms version is shown beside the acknowledgement | `apps/web/test/counter-handover.test.tsx`, `packages/db/test/sync-config.test.ts` |
| GP-080, EVD-031 | A photo counts only if it was captured after the scan the server will compare against | `apps/web/test/counter-handover.test.tsx`, `apps/web/test/counter-state.test.ts` |
| CMD-010, GP-065 | A command that got no answer is retried with the same `command_id` and the same client time | `apps/web/test/counter-handover.test.tsx`, `apps/web/test/counter-return-inspection.test.tsx` |
| SA-019, SA-070 | An INSPECT that is already `assigned` or `approved` is only started, with its row version | `apps/web/test/counter-return-inspection.test.tsx` |
| GP-064 | Online only: commands are sent now, never queued; offline disables the actions | `packages/sdk/test/core/counter.test.ts`, `apps/web/test/counter-handover.test.tsx` |
| GP-078, GP-080 | "Remove" undoes a scan and clears the line's answers | `apps/web/test/counter-handover.test.tsx` |
| GP-022, GP-023, GP-071, GP-076 | Return scan, "Came back / Missing", receipt with "No charge is made."; the receipt appears only when every accessory record was saved | `apps/web/test/counter-return-inspection.test.tsx` |
| GP-026, GP-027, GP-054 | Inspection record; `markReady` blockers from `extensions.blockers` | `apps/web/test/counter-return-inspection.test.tsx` |
| EVD-031 (A3) | Web inspection takes photos on the unit | `apps/web/test/counter-return-inspection.test.tsx` |
| GP-S12, GP-S14, GP-S09 | The whole path against the real stack | `tests/e2e-web/specs/gp-s12-s14-s09-counter.e2e.ts` |

## 3. The step-by-step flow

1. **Screen** reads the action, its lines and the models' accessories from the replica (`useAction`, `useActionAccessories`).
2. **SDK** `useSlice2Commands()` wrappers are called with `{ online: true }`. That sends an offline-capable command at once and returns the server's result (for example `scan_id`) instead of queueing it (`SubmitOptions.online`, `core/commands/client.ts`).
3. **API** runs the same handlers as the phone: `handover.scanOut`, `handover.recordAccessories`, `handover.waive`, `handover.acknowledgeOnDevice`, `return.scanIn`, `return.recordAccessories`, `inspection.record`, `inspection.markReady`.
4. **Photos:** `useEvidenceUpload()` hashes the file, sends `evidence.createUpload`, PUTs the bytes to the signed URL, then sends `evidence.completeUpload`. The worker verifies the bytes and marks the item `stored`; the screen counts only `stored` items that arrive through the replica.
5. **Receipt** shows only server answers: a line is "Handed over" after its acknowledgement committed.

Per-line progress (`counter-state.ts`) is a small reducer: scan (waiting, saving, scanned with its client time, rejected), accessory answers, waived items, acknowledgement, and the `command_id` of any attempt that got no answer. Removing a scan resets the line.

**Retry (CMD-010, GP-065).** The first attempt of a scan, answer, waiver, removal or acknowledgement lets the SDK mint the `command_id`. If the answer never arrives (`network-error`, `transient`), the reducer keeps that id and the attempt's `occurred_at` under a key made from the command and its input. "Try again" (or Complete again, or scanning the same serial again) sends the same id and the same payload, so the server replays instead of doing it twice. A server answer, ok or a refusal of the command, clears the id. One refusal is not an answer: after no answer, a repeat refused as a whole request (400, 403, 413 or 422) keeps the id, and the screen says the earlier try may have been saved (`readSend` in `app/command-attempt.ts`). The inspection screen does the same for its proposal, start, record and Mark ready commands. Acknowledgements are one command per line, so the id is per line (one id shared by two lines would be `IDEMPOTENCY_KEY_REUSED`). On the return screen the same keys live in the screen state.

**Photos and the scan (GP-080, EVD-031).** The server ignores records made before the latest scan of a line. The screen keeps the client time of each scan and counts only stored photos whose `captured_at` is later. After Remove and scan again, earlier photos show as "do not count" and the line reads "0 of 1" until a new photo is stored. When the server answers `already_scanned`, no new scan exists, so every stored photo counts.

**Terms (GP-016, GP-OQ-07, RNT-09).** `rental.terms_version` is published to the replica (migration 0672, both rental streams) and read by `useRental`. Each recipient card shows "Terms version ...", a "Read the terms" dialog (the platform template from `@gearlivo/domain`, filled from the rental) and, for the first handover only, "The first handover accepts the rental terms." `accept_terms: true` is sent only on the first acknowledgement of a rental that has no line out and no acknowledgement made on this screen, and only when the recipient ticked the confirmation. A first handover cannot be completed while the version is unknown.

## 4. Where the data lives

The screens write no table. Records live where the handover and return explainers say (`rental.handover_*`, `rental.return_scan`, `rental.inspection*`, `evidence.evidence_item`). The web keeps per-session progress in React state only.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| After a page reload the lines show "Waiting" although they were scanned | The scan tables are not synced to the device (migration 0670); the screen cannot read them, so it also cannot read the server's scan time. Scan again: the server answers with the scan it already has, and then every stored photo counts (local filter only; an earlier scan time from the server would need a replica read) | `selectHandoverLine` comment, `scan-out.ts` | `command_id` |
| "Mark ready" on the second unit of a return answers `not_passed` although the screen said "Inspection saved." | The pager's "Next" kept the component state of the first unit (saved flag, answers, grade). Fixed with `key={assetId}` on `InspectionFlow` in `apps/web/src/routes/_app/assets/$assetId/inspection.tsx`; found by the S2-T20 proof | `tests/e2e-web/specs/slice-2-web-proof.e2e.ts`, the `inspection.markReady` 409 body (`blockers: not_passed`) | `request_id`, `command_id` |
| On a return or handover of several units the second unit's "Came back" or "Packed" cannot be chosen and the main button stays disabled | The checklist element ids repeated across units (`acc-Charger-present`), so labels and radios of unit two pointed at unit one. Fixed with a `useId` prefix in `AccessoryChecklist`; found by the S2-T20 proof | `packages/ui-web/src/composites/accessory-checklist/accessory-checklist.tsx`; two `acc-` ids in the DOM | none |
| Photo stays at "0 of 1 photos stored" | The worker is not running or `S3_*` is unset, so the item stays `uploading` | `platform.outbox` topic `evidence.upload_completed`, worker log | `evidence_id` |
| Browser PUT fails with a network error | Bucket CORS does not list the web origin | `prepareBucket()` in the API (`S3_PREPARE_BUCKET`) | `request_id` |
| "A drawn signature can't be stored yet" | `evidence.createUpload` accepts kind `photo` only; a drawn signature needs kind `signature`. Open question GP-OQ-34 (signature evidence kind): until it is decided the web accepts typed names only | `packages/contracts/src/evidence.ts` | n/a |
| Terms version is not shown, or Complete says "The terms version has not loaded yet" | The rental row has not synced, or its `terms_version` is null (draft) | `packages/sdk/src/web/schema.ts`, `packages/db/sync/sync-config.yaml` | n/a |
| "Read the terms" says the text is not on this screen | The pinned version has no template in `packages/domain/src/terms.ts` (the reserve command pins `PLATFORM_TERMS_VERSION`, the template is `TERMS_V1.version`; they differ today) | `packages/domain/src/rental-rules.ts`, `packages/domain/src/terms.ts` | `terms_version` |
| A line says "Not sent ... Try again" | The connection dropped before the answer; the id is kept and the retry replays | `counter-state.ts` (`commandIds`) | `command_id` |
| "This try was refused, but your earlier try may have been saved" | something in front of the API (a proxy) refused the whole request after an attempt got no answer; the id is kept, so trying again is safe | `readSend` in `command-attempt.ts` | `command_id` |
| A photo is on the grid but "does not count" | It was taken before the latest scan of that line (GP-080) | `photosAfterScan` in `counter-state.ts` | `evidence_id` |
| `markReady` refused | Blockers in `extensions.blockers`, rendered under "Can't mark ready yet" | `mark-ready.ts` | `asset_id` |
| Return scan of a lost unit refused | CAT-024: mark it found first | `scan-in.ts` | `command_id` |
| Sign-in step of the e2e times out once | The OTP input was typed before it was ready; rerun | `tests/e2e-web/src/fixtures.ts` | n/a |

Left as written in code: the photo count is fixed at 1 per laptop (GP-068 policy later), the file type check is MIME-only on the client (the server decides), and `needsVideo` is not built (GP-064).

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/web exec vitest run test/counter-handover.test.tsx test/counter-return-inspection.test.tsx
pnpm --filter @gearlivo/e2e-web-tests exec playwright test gp-s12   # needs Docker; starts Postgres, Valkey, Mailpit, RustFS, API, worker, PowerSync
```

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| MDN SubtleCrypto.digest | n/a | https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/digest | SHA-256 of an ArrayBuffer for `sha256` of the upload |
| MDN Forbidden request header | n/a | https://developer.mozilla.org/en-US/docs/Glossary/Forbidden_request_header | A script cannot set `Content-Length`; the browser sets it from the body, so the signed header is not copied |
