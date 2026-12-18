# Contract PDF: how it works

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `apps/worker/src/contract/`, `apps/api/src/modules/rental/`, `packages/domain/src/terms.ts`, `packages/db/migrations/0650_rental_contract_document.sql`

## 1. What it does, in simple English

When the first line of a rental is handed over and acknowledged, the system prints a contract. Think of a print shop in the back room: the front desk (the API) drops an order slip in a tray (the outbox) and carries on. The print shop (the worker) picks the slip, fills a standard form with the rental's facts, prints it and files one copy in a locked cabinet (object storage). Unlike a real print shop, it never prints a second copy for the same order, and a copy in the cabinet is never changed.

Staff then ask the API for the contract. The API checks they may read contracts (owner and operations) and hands over a link that works for 120 seconds. Until the print shop has finished, the answer is "not found". A failed print never blocks reserve, handover or return (GP-037).

The text is one platform template in English (`TERMS_V1`, version `terms-2026-12`). It is not per organization (GP-OQ-11, GP-OQ-14).

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| GP-035 | A PDF states org, customer, lines, dates, rate basis, deposit, terms version and acceptance, and is stored as a document of the rental | `apps/worker/test/contract.test.ts`, `apps/worker/test/contract-template.test.ts`, `apps/api/test/contract-download.test.ts` |
| GP-036 | The terms version is part of the key; an existing document is never re-rendered | `apps/worker/test/contract.test.ts`, `packages/domain/test/terms.test.ts` |
| GP-037 | A repeated or concurrent job creates one document; failures and missing templates do not touch other commands | `apps/worker/test/contract.test.ts`, `apps/worker/test/env.test.ts` |
| DS-060 | Shaped PDF from headless Chromium, self-hosted fonts, no network; a Devanagari name renders | `apps/worker/test/contract.test.ts` |
| STD-TEST-26 | Download route: 401, 403 (warehouse, technician), 404 (also other org), 429; operations 200 | `apps/api/test/contract-download.test.ts` |
| STD-DB-02 | New table has `org_id`, FORCE RLS and a policy; insert-only | `packages/db/test/slice2-tables.test.ts` |

## 3. The step-by-step flow

1. **Screen / SDK:** n/a in this task. S2-T12 and the rental screen will call `GET /v1/rentals/{rental_id}/contract`.
2. **Trigger:** the first acknowledged handover line (`apps/api/src/modules/handover/acknowledge.ts`, when no document of that terms version exists) writes an outbox row with topic `rental.contract.render` and payload `{ rentalId, termsVersion }` in its own transaction. Tests use `addContractOutbox` in `apps/worker/test/support.ts`.
3. **Relay:** `apps/worker/src/notifications.ts` lists the topic in `RELAY_TOPICS`; `startWorker` in `src/worker.ts` polls it only when it was given storage and a renderer. The relay hands the row to pg-boss queue `contract-render`, `singletonKey = org:rental:terms_version`.
4. **Job:** `src/contract/render.ts` `renderContract`. In one transaction under `app.org_id` it takes an advisory lock on the object key, returns `exists` if a row is there, loads the rental, lines, customer, recipient name and organization, and skips drafts, unknown terms versions and rentals of another organization.
5. **Render:** `src/contract/template.ts` builds one escaped HTML page; `src/contract/chromium.ts` prints it. One long-lived browser, a fresh offline context per job, every request that is not `file:`, `data:` or `about:` aborted, a page CSP with no script, and page JavaScript disabled on the context (`page.evaluate` still runs, so `document.fonts.ready` works). Chromium runs with `--disable-dev-shm-usage`; compose gives the worker `shm_size: 256m` and a 128 MB `/tmp`. Timeout `CONTRACT_RENDER_TIMEOUT_MS`.
6. **Store:** `src/contract/storage.ts` writes `org/<org_id>/contracts/<rental_id>/<terms_version>.pdf`, then the job inserts `rental.contract_document` (SHA-256, size, snapshot hash) and commits.
7. **Read:** `apps/api/src/modules/rental/contract-route.ts`: `can('contract.read')` (owner and operations; warehouse and technician get 403 because the PDF carries rates, deposit and totals, GP-S05), row lookup under RLS, `presignGet` for 120 s, `cache-control: no-store`. 404 until a row exists.

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `rental.contract_document` | One row per (rental, terms version): storage key, `sha256` of the PDF, `snapshot_hash` of the data rendered, `byte_size`, `rendered_at` | `tenant_isolation` on `app.org_id`; key shape is a CHECK | Yes: `SELECT, INSERT` only |
| Object store | The PDF at `org/<org_id>/contracts/<rental_id>/<terms_version>.pdf` | n/a (keys are org-prefixed; only the API signs URLs) | Written once |
| `platform.outbox` | The trigger row | `tenant_isolation` | No (relay marks published) |
| `pgboss.*` | Job state; payload is ids only | none | No |

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| Download is 404 right after reserve | The job has not run yet, or the worker has no `S3_*` so the topic is not polled | `SELECT * FROM platform.outbox WHERE topic = 'rental.contract.render'`; worker start log | `orgId`, `rentalId` |
| Job fails with "Executable doesn't exist" | Chromium is not installed (local) or the image was built without the browser step | `pnpm --filter @gearlivo/worker exec playwright-core install chromium-headless-shell`; Dockerfile | `error` |
| Chromium exits with a sandbox error in Docker | Default seccomp blocks the sandbox | set `CHROMIUM_SANDBOX=false` only with `cap_drop: ALL`, `read_only`, `no-new-privileges` (as in compose) | `error` |
| "contract render timed out after N ms" | Slow host or a hung page; the context is closed and pg-boss retries (3 times, backoff) | `CONTRACT_RENDER_TIMEOUT_MS` | `error` |
| Log "contract job skipped: no terms template for this version" | Row carries a version this release does not know | `packages/domain/src/terms.ts` | `termsVersion` |
| Log "skipped: rental is still a draft" / "not found in this organization" | Trigger fired before reserve, or wrong org in the payload | the outbox payload | `orgId`, `rentalId` |
| A glyph shows as a box | The script has no bundled font (only Latin, Latin Extended, Devanagari ship) | `apps/worker/assets/fonts/` | n/a |
| Worker killed by the OOM killer | Chromium needs about 230 MiB; limit is 768m | compose `mem_limit` / `deploy.resources` | n/a |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/worker exec playwright-core install chromium-headless-shell   # once, about 100 MB
brew install poppler                                                                  # pdftotext, used by the tests
pnpm --filter @gearlivo/worker test contract        # Postgres and RustFS through Testcontainers
pnpm --filter @gearlivo/api test contract-download
docker build -f apps/worker/Dockerfile --target worker -t gearlivo/worker:local .
```

Example log lines: `{"msg":"contract rendered","orgId":"…","rentalId":"…","termsVersion":"terms-2026-12","bytes":22000}`. Render tests skip, with the reason in the suite name, when Chromium or `pdftotext` is missing.

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| playwright-core | 1.66.0 (the repo's `@playwright/test` is 1.66.0, so the cached browser build matches; the spike used 1.66.1) | https://playwright.dev/docs/api/class-page#page-pdf, https://playwright.dev/docs/browsers | `chromium.launch({ executablePath, chromiumSandbox, args })`; `page.pdf({ preferCSSPageSize, printBackground })` works only in headless Chromium; `install --only-shell chromium` fetches `chromium-headless-shell`; `context.route` can abort requests. |
| Chromium headless shell | build 1259 locally (Playwright 1.66.0) | `spikes/pdf-shaping/RESULT.md` | Shapes Indic scripts correctly; extracted text round-trips; warm render about 40 ms; about 230 MiB resident. |
| Noto Sans (OFL 1.1) | fontsource 5.3.1 WOFF, 400 and 600 | `apps/worker/assets/fonts/ORIGIN.md` | Latin, Latin Extended (carries the rupee sign) and Devanagari: 344 KB for 6 files. |
| Intl.NumberFormat `en-IN` | Node 24.15 (full ICU) | https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Intl/NumberFormat | Indian digit grouping (`1,25,000`); accepts `bigint`, so paise stay exact. |
| pg-boss | 12.42.1 | `docs/explainers/worker.md` | Same queue options as the relay. |

Image size (measured 2026-12-18, `docker build --target worker`, arm64): **1.28 GB on disk** (348 MB compressed content). Parts: Chromium headless shell `/opt/pw` 293 MB, `playwright-core` 14 MB, bundle 4 MB, the rest is Debian slim, Node and the `--with-deps` libraries. The previous Alpine runtime base alone is 226 MB, so the worker image grows by about 1.05 GB. The spike measured 1.31 GB on aarch64 Debian; not measured on x86_64 or on the VPS. A trimmed library set could save a few hundred MB (not tried).

## 8. Decisions

- **Chromium in the worker image, not a separate service (H-39).** Simplest for one VPS. The browser runs with `CHROMIUM_SANDBOX=false` inside a container with `cap_drop: ALL`, `read_only`, a `/tmp` tmpfs and `no-new-privileges`; the page has a no-script CSP, escaped values and offline routing. Moving it to a `--network none` service later changes only `createChromiumRenderer`.
- **Runtime image is Debian, build stages stay Alpine.** Playwright's Chromium is glibc only.
- **Idempotency key is (org, rental, terms version).** The `snapshot_hash` is stored for audit but does not gate the render: GP-036 says an issued contract is never re-rendered. A new revision on a changed acceptance state (GP-037) needs a `revision` column and the acceptance data; both come later.
- **Acceptance prints "Not accepted yet" for now.** There is no acknowledgement data until handover (S2-T7+). The template and `ContractData.accepted` are the place to extend.

## 9. Follow-ups

- S2-T6 must write the outbox row `rental.contract.render` at reserve and pin `terms_version` on the rental.
- Revisions on acceptance change (GP-037) and the "accepted by" line (GP-035).
- Legal review of the `TERMS_V1` wording before the first real contract: release gate PLAN H-40, GP-OQ-27. The constant carries a `DRAFT` comment until then.
- Founder call: warehouse gets 403 on the contract today (`contract.read`). A money-free handover printout for warehouse (no rates, deposit or totals) would be a separate document and key.
- Base images (`node:24.15-alpine`, `node:24.15-bookworm-slim`) are pinned by tag, not digest. Pin by digest once the release pipeline can refresh them.
- Render holds one database transaction open, with the advisory lock, while Chromium prints (up to the timeout, default 30 s). Acceptable at batchSize 1 (one job per worker at a time); raising it needs the render moved outside the transaction.
