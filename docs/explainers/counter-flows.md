# Counter flows (web): how it works

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `apps/web/src/app/counter/`, `apps/web/src/routes/_app/counter/`, `apps/web/src/routes/_app/inspection/`, `packages/sdk/src/core/evidence/`, `packages/sdk/src/react/counter-hooks.ts`

## 1. What it does, in simple English

The counter is the desk where a customer picks up or brings back laptops. Think of a parcel counter with a clerk: the clerk checks the parcel against the slip (scan), ticks the contents (accessories), takes a photo, and the customer signs. The web does this online only. Nothing is queued: every line on screen is something the server already said yes to.

Three screens: the counter handover (`/counter/:actionId/handover`), the counter return (`/counter/:actionId/return`) and the inspection of one unit (`/inspection/:assetId`). The spec paths `/actions/:actionId/handover` and `/return` belong to the actions task; these routes carry the screens until it links to them.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| GP-010, GP-011 | Scan, typed or webcam serial is checked against the action's units; `SERIAL_MISMATCH` shows inline | `apps/web/test/counter-handover.test.tsx` |
| GP-012, GP-072 | Accessories answered "Packed / Missing", nothing pre-selected; a missing one needs an operations waiver with a reason | `apps/web/test/counter-handover.test.tsx` |
| GP-013, EVD-031 | One stored photo per laptop; "x of y photos stored"; `EVIDENCE_MISSING` shows on the line | `apps/web/test/counter-handover.test.tsx`, `packages/sdk/test/core/counter.test.ts` |
| GP-016, GP-073 | One confirmation per recipient sends one `handover.acknowledgeOnDevice` per line | `apps/web/test/counter-handover.test.tsx` |
| GP-064 | Online only: commands are sent now, never queued; offline disables the actions | `packages/sdk/test/core/counter.test.ts`, `apps/web/test/counter-handover.test.tsx` |
| GP-078, GP-080 | "Remove" undoes a scan and clears the line's answers | `apps/web/test/counter-handover.test.tsx` |
| GP-022, GP-023, GP-071 | Return scan, "Came back / Missing", receipt with "No charge is made." | `apps/web/test/counter-return-inspection.test.tsx` |
| GP-026, GP-027, GP-054 | Inspection record; `markReady` blockers from `extensions.blockers` | `apps/web/test/counter-return-inspection.test.tsx` |
| EVD-031 (A3) | Web inspection takes photos on the unit | `apps/web/test/counter-return-inspection.test.tsx` |
| GP-S12, GP-S14, GP-S09 | The whole path against the real stack | `tests/e2e-web/specs/gp-s12-s14-s09-counter.e2e.ts` |

## 3. The step-by-step flow

1. **Screen** reads the action, its lines and the models' accessories from the replica (`useAction`, `useActionAccessories`).
2. **SDK** `useSlice2Commands()` wrappers are called with `{ online: true }`. That sends an offline-capable command at once and returns the server's result (for example `scan_id`) instead of queueing it (`SubmitOptions.online`, `core/commands/client.ts`).
3. **API** runs the same handlers as the phone: `handover.scanOut`, `handover.recordAccessories`, `handover.waive`, `handover.acknowledgeOnDevice`, `return.scanIn`, `return.recordAccessories`, `inspection.record`, `inspection.markReady`.
4. **Photos:** `useEvidenceUpload()` hashes the file, sends `evidence.createUpload`, PUTs the bytes to the signed URL, then sends `evidence.completeUpload`. The worker verifies the bytes and marks the item `stored`; the screen counts only `stored` items that arrive through the replica.
5. **Receipt** shows only server answers: a line is "Handed over" after its acknowledgement committed.

Per-line progress (`counter-state.ts`) is a small reducer: scan (waiting, saving, scanned, rejected), accessory answers, waived items, acknowledgement. Removing a scan resets the line.

## 4. Where the data lives

The screens write no table. Records live where the handover and return explainers say (`rental.handover_*`, `rental.return_scan`, `rental.inspection*`, `evidence.evidence_item`). The web keeps per-session progress in React state only.

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| After a page reload the lines show "Waiting" although they were scanned | The scan tables are not synced to the device (migration 0670); the screen cannot read them. Scan again: the server answers with the scan it already has | `selectHandoverLine` comment, `scan-out.ts` | `command_id` |
| Photo stays at "0 of 1 photos stored" | The worker is not running or `S3_*` is unset, so the item stays `uploading` | `platform.outbox` topic `evidence.upload_completed`, worker log | `evidence_id` |
| Browser PUT fails with a network error | Bucket CORS does not list the web origin | `prepareBucket()` in the API (`S3_PREPARE_BUCKET`) | `request_id` |
| "A drawn signature can't be stored yet" | `evidence.createUpload` accepts kind `photo` only; a drawn signature needs kind `signature` | `packages/contracts/src/evidence.ts` | n/a |
| Terms version is not shown | `rental.terms_version` is not published to the replica | `packages/sdk/src/web/schema.ts` | n/a |
| `markReady` refused | Blockers in `extensions.blockers`, rendered under "Can't mark ready yet" | `mark-ready.ts` | `asset_id` |
| Return scan of a lost unit refused | CAT-024: mark it found first | `scan-in.ts` | `command_id` |
| Sign-in step of the e2e times out once | The OTP input was typed before it was ready; rerun | `tests/e2e-web/src/fixtures.ts` | n/a |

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
