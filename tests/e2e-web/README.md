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

1. `src/run-stack.ts`: `docker compose` project `gearlivo-e2e` from `infra/docker-compose.yml` (own volume, never your dev data) with Postgres, Valkey and Mailpit; migrations as the superuser, the way `packages/db` does; role passwords; the PowerSync storage database; then the API from source (`apps/api`, `tsx`) with `MAIL_SINK=mailpit`, `WEB_ORIGINS=http://localhost:5173` and an invite link base on the web app; then PowerSync. It answers on port 3999 when all of that is ready. On stop it removes what it started (`E2E_KEEP_STACK=1` keeps it). A stack or API that is already up is reused.
2. `pnpm --filter @gearlivo/web dev` on `http://localhost:5173` (`localhost`, because the session cookie is SameSite=Strict). A dev server that is already up is reused.

`src/warm-up.ts` loads the sign-in page once, so Vite's first dependency pre-bundle cannot reload a page in the middle of a test.

Ports used: 3000 (API), 5173 (web), 3999 (ready), 15432, 16379, 18025, 11025, 18080. Stop a dev stack on those ports first. The e2e passwords in `src/config.ts` belong to the throwaway stack only.

## Files

| File | What it does |
|---|---|
| `src/stack.ts`, `src/run-stack.ts` | Bring the stack up and down (above). |
| `src/mailpit.ts` | Waits for the next sign-in email to an address and returns its code and magic link (Mailpit HTTP API). |
| `src/database.ts` | Reads the invite link from `platform.outbox` as the superuser, and expires an invite. No sender relays invite emails yet (NTF-016), so the "emailed link" is the row the command wrote. |
| `src/fixtures.ts` | `actor` (own browser context and unique email), `workspace` (an owner with a workspace, created through the pages), `joinWorkspace` (invite and accept through the pages), and the page helpers. |
| `specs/*.e2e.ts` | One file per ID group: WST-074; WST-062, 036, 063; WST-011, 012; WST-037; WST-034; WST-039, 067. |
| `test/*.test.ts` | Vitest unit tests for the helpers. `pnpm test` (and `turbo run test`) run only these and never start a browser. |

## What the specs do not prove

- WST-039 and WST-067 check axe in a real browser and that text at 200% (root font size) causes no sideways scroll. Clipped text and real zoom stay on the manual design review (`apps/web/DESIGN-REVIEW.md`).
- WST-067 has no LGL part: the Terms page does not exist yet, so only the checkbox is covered.
- WST-074 does not send five wrong codes (the lockout and 429 rules are API tests, WST-002, 003, 005).
- WST-063 checks the join cards the build has (information only, no link to a token; the invite email carries the link).
