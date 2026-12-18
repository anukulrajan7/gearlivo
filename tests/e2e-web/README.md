# e2e-web tests: How it works

Playwright tests for the admin web app (`apps/web`) against the real stack: Postgres 17, Valkey, PowerSync, Mailpit, the API and the Vite dev server. A person signs in through the page and reads the code from Mailpit, the way they read their inbox. Controls are found with `getByRole` (STD-TEST-41); `getByText` is not used.

```
pnpm e2e:web                                  (from the repo root; builds the packages first)
pnpm --filter @gearlivo/e2e-web-tests e2e     (when the packages are built already)
pnpm --filter @gearlivo/e2e-web-tests e2e -- wst-034      (one spec file or test title)
```

Needs Docker running and Chromium (`pnpm --filter @gearlivo/e2e-web-tests exec playwright install chromium`, once). Without Docker every test skips and the run prints why.

## What starts

Playwright's `webServer` starts two things and stops them at the end.

1. `src/run-stack.ts`: `docker compose` project `gearlivo-e2e` from `infra/docker-compose.yml` (own volume, never your dev data) with Postgres, Valkey and Mailpit; migrations as the superuser, the way `packages/db` does; role passwords; the PowerSync storage database; then RustFS, the API from source (`apps/api`, `tsx`) with `MAIL_SINK=mailpit`, `WEB_ORIGINS=http://localhost:5173` and an invite link base on the web app; then PowerSync. It answers on port 3999 when all of that is ready. On stop it removes what it started (`E2E_KEEP_STACK=1` keeps it). A stack or API that is already up is reused.
2. `pnpm --filter @gearlivo/web dev` on `http://localhost:5173` (`localhost`, because the session cookie is SameSite=Strict). A dev server that is already up is reused.

`src/warm-up.ts` loads the sign-in page once, so Vite's first dependency pre-bundle cannot reload a page in the middle of a test.

Ports used: 3000 (API), 3100 (worker), 5173 (web), 3999 (ready), 15432, 16379, 18025, 11025, 18080, 19000 (RustFS). Stop a dev stack on those ports first. The e2e passwords in `src/config.ts` belong to the throwaway stack only.

- Counter flows (S2-T18): `specs/gp-s12-s14-s09-counter.e2e.ts` seeds a reserved rental and an executing DELIVER with `seedCounterRental` (superuser SQL in `src/database.ts`), then walks handover, return, inspection and mark ready. The photo needs RustFS and the worker, which the stack starts (`startWorker` in `src/stack.ts`).

## Files

| File | What it does |
|---|---|
| `src/stack.ts`, `src/run-stack.ts` | Bring the stack up and down (above). |
| `src/mailpit.ts` | Waits for the next sign-in email to an address and returns its code and magic link (Mailpit HTTP API). |
| `src/database.ts` | Reads the contact verification code (`contact.verification.email`) and the invite link from `platform.outbox` as the superuser, and expires an invite. No sender relays invite emails yet (NTF-016), so the "emailed link" is the row the command wrote. |
| `src/fixtures.ts` | `actor` (own browser context and unique email), `workspace` (an owner with a workspace, created through the pages), `joinWorkspace` (invite and accept through the pages), and the page helpers. |
| `src/overflow.ts` | The in-page check for sideways scroll and clipped text (same technique as `apps/workbench/gates/overflow.spec.ts`). |
| `src/handover-world.ts` | The API harness of the link spec: a staff session (cookie to access token) sends commands, and the few rows no web page creates yet (customer, verified recipient email, reserved rental, a stored photo) are written as the superuser. |
| `src/stack.ts` `startWorker` | Runs the worker from source (shared stack since S2-T18); the link spec calls it too and reuses a worker that is already up, because the code and "Email it" emails ride platform.outbox. |
| `specs/*.e2e.ts` | One file per ID group: WST-074; WST-062, 036, 063; WST-011, 012; WST-037; WSP-020..025 (settings); WST-034; WST-039, 067; CTT-046, 047; GP-S10 (the recipient acknowledges by link: emailed link, emailed code, no session, staff rows); the slice proof; DST-077. |
||||||| parent of 7e60c8d (test(e2e-web): customer, recipient and contact verification on the real stack; explainer and READMEs)
| `specs/*.e2e.ts` | One file per ID group: WST-074; WST-062, 036, 063; WST-011, 012; WST-037; WSP-020..025 (settings); WST-034; WST-039, 067; CTT-046, 047; the slice proof; DST-077. |
| `specs/*.e2e.ts` | One file per ID group: WST-074; WST-062, 036, 063; WST-011, 012; WST-037; WSP-020..025 (settings); WST-034; WST-039, 067; CTT-046, 047; CUR-S03, S05, S07 (customer, recipient and contact verification; the code is read from `platform.outbox` because no worker runs in this stack); the slice proof; DST-077. |
| `traceability/` | `traceability.ts` (prints ID -> test file, design-review row or deferred), `in-ids.json` (the In IDs of the plan, section 1), `deferred.json` (IDs with no proof yet, each with a reason). |
| `test/*.test.ts` | Vitest unit tests for the helpers and `traceability.test.ts`, which fails when an In ID has no test, no design-review row and no deferral. `pnpm test` (and `turbo run test`) run only these and never start a browser. |

## The slice proof and the en-XA screens

- `specs/slice-1-web-proof.e2e.ts` walks one path on the real stack: sign in, create workspace, add model and asset, list and detail, invite a warehouse member, the member accepts in a second browser context, the owner changes the role and then removes the member, the removed member's next page load lands on sign-in (WSP-015), the owner signs out and the OPFS database is gone (CMD-029, web half; the positive control is that OPFS holds files before sign-out). It uses `getByRole` only, apart from the helpers already in `src/fixtures.ts`.
- `specs/dst-077-en-xa-screens.e2e.ts` opens each slice-1 screen with `?lng=en-XA` (a switch read in `apps/web/src/main.tsx` that only works on the dev server) at 1280 and 1024 px, fails on sideways page scroll or clipped text, and writes `snapshots/en-XA/<screen>-<width>.png`. These are artefacts to look at, not baselines: the data in them (business name, email, serial) differs per run, so the PNGs are git-ignored. The Hindi (`hi-IN`) snapshots wait for a locale switch on web (office web is English only, SHL-059).
- `pnpm --filter @gearlivo/e2e-web-tests traceability` prints the requirement table. Add an ID to a test title, or to a row of `apps/web/DESIGN-REVIEW.md`, to prove it; add it to `traceability/deferred.json` with a reason to defer it.

## What the specs do not prove

- WST-039 and WST-067 check axe in a real browser and that text at 200% (root font size) causes no sideways scroll. Clipped text and real zoom stay on the manual design review (`apps/web/DESIGN-REVIEW.md`).
- WST-067 has no LGL part: the Terms page does not exist yet, so only the checkbox is covered.
- WST-074 does not send five wrong codes (the lockout and 429 rules are API tests, WST-002, 003, 005).
- WST-063 checks the join cards the build has (information only, no link to a token; the invite email carries the link).

## When every spec fails at sign-in

If the sign-in code is refused in every spec, check the API: `/auth/code/verify` answering 429 means the RB-04
limiter (30 verifies per client IP per hour) is full. All local runs share 127.0.0.1 and the persistent Valkey
container, so repeated runs from several worktrees use the budget up. Wait for the key `gearlivo:auth:verify:*`
to expire (TTL up to one hour) or run fewer suites. The web page renders the 429 as an invalid code, so read the
HTTP status before trusting the UI. Never run `docker compose down -v` to clear it while another run is active.
