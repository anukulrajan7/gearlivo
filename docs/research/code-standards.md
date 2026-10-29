# Research: coding standards for Gearlivo's stack

- **Date:** 2026-10-29
- **Scope:** TypeScript, React 19 web, React Native CLI (New Architecture), Hono + PostgreSQL backend, testing, cross-cutting conventions, and how to package standards as Claude Code skills and rules. Fits ADRs 0003, 0004, 0005, 0006, 0007, 0010, 0015, 0016 and `docs/specs/commands-and-sync/spec.md`.
- **Status:** Research for the standards docs; not itself a standard. Nothing here overrides an ADR.
- **How to read it:** each finding is tagged **MUST**, **SHOULD** or **AVOID**, then says how it can be enforced. Findings tagged *(decided)* restate an existing Gearlivo decision; only the enforcement is new research. Claims I could not confirm in a source I opened are marked **[unverified]**.

## 1. Public sources consulted

Only pages I actually opened. "Thin" means the page was an overview and the detail I wanted was not on it.

| Source | Used for |
|---|---|
| typescriptlang.org/tsconfig | `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature`, `useUnknownInCatchVariables` (first half of page only; `verbatimModuleSyntax` and `isolatedModules` not read) |
| typescript-eslint.io/users/configs | `strict-type-checked`, `stylistic-type-checked`, `projectService` setup; note that strict is not semver-stable |
| turborepo.dev/docs/reference/boundaries | `turbo boundaries` (experimental), tags, allow/deny rules |
| eslint.org `no-restricted-imports` | restricting imports by path/pattern with custom messages |
| github.com/javierbrea/eslint-plugin-boundaries | layer rules via `boundaries/dependencies` (flat-config support not confirmed) |
| github.com/sverweij/dependency-cruiser | `forbidden` rules, severity (monorepo/CI detail not on page) |
| github.com/pahen/madge | circular dependency detection |
| react.dev/reference/rules | Rules of React: purity, hooks, React calls components |
| react.dev/learn/you-might-not-need-an-effect | when not to use Effects |
| react.dev/learn/react-compiler (overview) | compiler removes need for manual `useMemo`/`useCallback`/`React.memo` |
| react.dev/reference/eslint-plugin-react-hooks | hooks rules plus compiler diagnostics (`purity`, `immutability`, `refs`, `set-state-in-effect`, ...) |
| react.dev/reference/react/useOptimistic | optimistic state rules and rollback |
| reactnative.dev/docs/performance | release-build profiling, `console.log` cost, list tuning, native driver |
| reactnative.dev/docs/optimizing-flatlist-configuration | `keyExtractor`, `getItemLayout`, `memo`, `renderItem` stability |
| reactnative.dev/architecture/landing-page | New Architecture default since 0.76; libraries needing it |
| reactnative.dev/docs/accessibility | role/label/state props, TalkBack and VoiceOver testing |
| shopify.github.io/flash-list (thin) | FlashList is built for the New Architecture; v1 docs for old arch |
| docs.powersync.com RN SDK + "writing client changes" | `uploadData`, `complete()`, 5xx vs 4xx behaviour, op-sqlite, one DB instance per file |
| nativewind.dev (thin), visioncamera.margelo.com (thin) | existence only; v5 is pre-release; vision-camera install and permissions |
| react-hook-form.com/docs/useform | zod resolver, `defaultValues`, `mode`, subscription behaviour |
| tanstack.com Router search-params guide | `validateSearch` with zod; typed URL state |
| ui.shadcn.com/docs | open code and composition principles |
| hono.dev best-practices, RPC, exception, middleware | inline handlers, `app.route`, typed validators, status-typed `c.json`, `onError`, middleware order |
| postgresql.org: ddl-rowsecurity, sql-set, explicit-locking, sql-createindex | RLS/FORCE/BYPASSRLS, `SET LOCAL`, lock levels, `CREATE INDEX CONCURRENTLY` |
| martinfowler.com ParallelChange | expand / migrate / contract |
| microservices.io transactional outbox | outbox pattern and idempotent consumers |
| docs.stripe.com idempotent requests | key semantics (replay, param mismatch error, retention) |
| IETF draft-ietf-httpapi-idempotency-key-header-07 | `Idempotency-Key`; 422 on payload mismatch; 409 on concurrent. It is a draft, and the page shows an expiry of 18 Apr 2026 |
| rfc-editor.org RFC 9457 | problem+json members, no internals in errors |
| opentelemetry.io signals (thin) | traces, metrics, logs |
| github.com/pinojs/pino redaction doc | `redact` paths, `remove`, wildcard cost |
| github.com/goldbergyoni/nodebestpractices (first 100k chars) | central error handling, graceful exit, validate input, fail-fast config |
| api-security.owasp.org 2023 Top 10 | the ten API risks |
| asvs.owasp.org | ASVS 5.0.0, requirement ID format `v5.0.0-1.2.5` (levels not on page) |
| playwright.dev best-practices | user-visible tests, role locators, web-first assertions, traces |
| kentcdodds.com testing trophy | static / unit / integration / e2e layers |
| docs.maestro.dev, fast-check.dev, vitest.dev, node.testcontainers.org (all thin) | existence and basics only |
| w3.org WCAG 2.1 quickref, WAI-ARIA APG read-me-first | SC numbers; "a role is a promise" |
| conventionalcommits.org 1.0.0 | commit format, `!` and `BREAKING CHANGE` |
| google.github.io/eng-practices | reviewer standard: improve code health, "Nit:" |
| code.claude.com/docs/en/skills and /memory | SKILL.md fields, `paths`, size limits; `.claude/rules/` `paths`; AGENTS.md handling |
| agents.md | AGENTS.md purpose, nesting, closest file wins |
| Web search: "expand and contract" | only blogs found; I rely on Fowler instead |

**Not opened or failed (do not cite):** `@hono/zod-openapi` README (socket error), TanStack Table pagination page (404), RN Reusables docs, Style Dictionary, Hermes `Intl` docs, TypeScript Handbook (branded types), any feature-flag guide, any money/dates guide.

## 2. Findings

### Area 1. TypeScript

**TS-1 MUST: strict base config in `packages/config`.** `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`, `noPropertyAccessFromIndexSignature` (all on the TS tsconfig page). `useUnknownInCatchVariables` comes with `strict`. Hono's RPC page also says to set `"strict": true` on both server and client tsconfigs, with the same Hono version, or inferred types break.
*Enforce:* one `tsconfig.base.json` that every package extends; CI step `tsc --noEmit` per package; a tiny script that fails if a package tsconfig turns a flag off.
*Mentor note:* `noUncheckedIndexedAccess` makes `arr[0]` be `T | undefined`. It is annoying at first, but it kills the "empty list" crash class.

**TS-2 MUST: typescript-eslint `strict-type-checked` + `stylistic-type-checked`, with `projectService: true`.** The docs call strict "not stable under semver", so pin the version and upgrade on purpose.
*Enforce:* shared flat config in `packages/config`; `eslint --max-warnings 0` in CI. Add `no-floating-promises` (inside the strict preset) because Playwright also recommends it.

**TS-3 MUST: branded IDs for every entity id and for `command_id`, `org_id`, money.** A `type OrgId = string & { __brand: 'OrgId' }` stops mixing `org_id` with `asset_id`; this protects tenant isolation at compile time. **[unverified]** against the TS Handbook (not opened); it is a common pattern, not an official feature.
*Enforce:* ids only created through `packages/contracts` zod `.brand()` or parse helpers (SHOULD); review checklist item "no raw `string` id in a function signature"; lint `no-restricted-syntax` for `as OrgId` outside the parse helpers.

**TS-4 MUST: model states as discriminated unions, and make switches exhaustive.** Use for asset/rental state machines, command status (`pending | queued | synced | rejected`, CMD-014) and error codes.
*Enforce:* `@typescript-eslint/switch-exhaustiveness-check` (in strict-type-checked **[unverified: confirm rule membership]**); `assertNever()` helper in `domain`.

**TS-5 SHOULD: errors: throw for bugs and infrastructure faults; return a typed `Result` for expected domain outcomes in `packages/domain`.** Domain rules such as `RESERVATION_CONFLICT` or `INVALID_TRANSITION` are normal outcomes, not exceptions. At the Hono boundary, one mapper turns a `Result` error code into problem+json (CMD-017). Throwing inside a transaction is how rollback happens (CMD-009), so handlers must not swallow exceptions. This is design guidance, **[unverified]** by a primary source; Node best practices does support splitting expected (operational) errors from programmer errors and having one central handler.
*Enforce:* domain functions return `Result<T, DomainError>`; lint `no-restricted-syntax` forbidding `throw` in `packages/domain/**` (except `assertNever`); a unit test that every `DomainError.code` exists in the error registry (see X-3).

**TS-6 MUST: module boundaries in two layers** *(decided in ADR-0003, AGENTS.md; this is the enforcement)*.
1. Package level: `package.json` dependencies list only allowed edges (`domain` has none; `sdk` never lists `db`; apps never list each other). `turbo boundaries` can flag undeclared or out-of-dir imports and supports tags with allow/deny rules, but the docs mark it **experimental**, so treat it as a second net.
2. Import level: `no-restricted-imports` (paths + patterns with custom messages) or `eslint-plugin-boundaries` for finer rules (for example `ui-*` may import `tokens` and `contracts` types only, ADR-0015). Add `dependency-cruiser` or `madge` in CI for cycles and for rules ESLint cannot see.
*Enforce:* CI job "boundaries" runs all three; each rule's message names the ADR number.
*Scaling question:* when module count in `apps/api` grows past ~10, do we want per-module `index.ts` public APIs enforced (deep imports banned)? Proposed yes from the start.

**TS-7 MUST: "domain imports no framework" check.** Allow-list in `packages/domain/package.json` is empty; lint forbids `node:*`, `react`, `hono`, `drizzle-orm`, `zod` (unless the founder allows zod in domain; see Open Questions).
*Enforce:* `no-restricted-imports` + dependency-cruiser rule `domain-is-pure`.

**TS-8 AVOID: `any`, non-null `!`, `as` casts, `@ts-ignore`.** Allow `@ts-expect-error` with a reason.
*Enforce:* typescript-eslint strict set + `ban-ts-comment` with `allow-with-description`.

**TS-9 SHOULD: `import type` and `verbatimModuleSyntax`.** **[unverified]**, because that part of the tsconfig page was not read; it also helps Metro/Vite transpilers that work file by file.

### Area 2. React 19 web

**RW-1 MUST: follow the Rules of React.** Components and hooks are pure; props and state are immutable; hooks only at top level; never call a component as a function (react.dev/reference/rules).
*Enforce:* `eslint-plugin-react-hooks` `recommended`, which includes `rules-of-hooks`, `exhaustive-deps` and the compiler diagnostics (`purity`, `immutability`, `refs`, `set-state-in-effect`, `set-state-in-render`). Turn on `<StrictMode>` in dev. Flat-config snippet is **[unverified]**; copy it from the plugin README.

**RW-2 SHOULD: adopt the React Compiler and stop writing manual memoization in UI code.** The overview says the compiler handles `useMemo`, `useCallback`, `React.memo` for you. The plugin says compiler diagnostics work without adopting the compiler and that flagged code is skipped. So: fix lint diagnostics now; enable the compiler in `apps/web` and `packages/ui-web` once the spike shows it works with Vite. Keep manual `useMemo` only with a comment explaining why. **Do not remove SDK selector memoization**: ADR-0007 selectors are plain functions outside React, and I could not confirm that the compiler covers them **[unverified]**.
*Enforce:* lint (above); review checklist "no new `useMemo`/`useCallback` without a reason comment" once the compiler is on.

**RW-3 MUST: no Effect where an event handler or derived value works.** Rules from "You Might Not Need an Effect": compute during render; put user-caused logic in handlers; reset with `key`; subscribe with `useSyncExternalStore` (this matches ADR-0007); fetching in Effects needs cleanup (but Gearlivo UI must not fetch at all).
*Enforce:* `set-state-in-effect` lint rule; review checklist "every `useEffect` names the external system it syncs with"; AVOID `useEffect` in `packages/ui-web` composites entirely (SHOULD, lint warning).

**RW-4 MUST: UI never calls `fetch`/SQL; data only through `packages/sdk` hooks** *(decided)*.
*Enforce:* `no-restricted-globals` for `fetch`, `XMLHttpRequest`, `WebSocket` in `apps/*/src/**` and `packages/ui-*`; `no-restricted-imports` for `hono/client`, `wa-sqlite`, `@op-engineering/op-sqlite`, `@powersync/*`, `drizzle-orm` outside `packages/sdk` (ADR-0012 `SyncAdapter` rule: screens never import PowerSync). Exception: `/l/:token` link pages call the link REST API through a thin `packages/sdk/link` client, still not raw `fetch` in components.

**RW-5 MUST: write actions go through SDK command functions; pending UI uses real command status.** React's `useOptimistic` is for Actions/transitions and reverts on failure (docs), which is a good fit for the *online-only* path ("Reserving…"). **AVOID** using `useOptimistic` to show a queued custody or money change as confirmed (PRD §9.4 / ADR-0004): offline-capable commands show `Queued`, not success. Setter must be called inside a transition/Action or React logs a warning.
*Enforce:* review checklist; one Storybook story per command status via `StatusChip`; E2E for offline handover.

**RW-6 MUST: forms use react-hook-form + the zod schema from `packages/contracts`** (ADR-0015). RHF docs: give every field a `defaultValues` entry (never `undefined`); with a resolver put rules in the schema, not in `register`; use `valueAsNumber` for numbers; `formState` is tracked by what you read during render; `mode: 'onChange'` can hurt performance, `onTouched` is the suggested compromise; depend on `reset`, not the whole `useForm` return.
*Enforce:* lint `no-restricted-imports` banning `yup`/`joi`/inline schemas in `apps/*`; a helper `useContractForm(schema)` that sets defaults; review checklist. Money inputs use a string in the form and parse to integer paise in the schema (see X-4).

**RW-7 MUST: URL is state for tables and filters, validated.** TanStack Router: `validateSearch` with a zod schema (`.catch()` for quiet defaults); `Route.useSearch()` for typed access; `stripSearchParams` removes defaults (ADR-0015 says search params carry sort/filter).
*Enforce:* review checklist "every route with filters has `validateSearch`"; unit test that bad params fall back to defaults. TanStack Table "manual mode" is in ADR-0015; I could not open the Table docs page (404), so the exact option names (`manualSorting` etc.) are **[unverified]**.

**RW-8 MUST: tables never sort or filter rows in JS** *(decided, ARCHITECTURE §8)*. The sort/filter becomes part of the SDK query.
*Enforce:* lint `no-restricted-syntax` for `.sort(`/`.filter(` on SDK query results in `apps/web/**` (warn, with `// allowed: view-only` escape); `getSortedRowModel`/`getFilteredRowModel` banned by `no-restricted-imports` from `@tanstack/react-table`.

**RW-9 SHOULD: shadcn components are our code: edit them, keep them composable, keep a short diff note.** shadcn's own principles are Open Code and Composition. Prefer a composition API (parts like `Card.Header`) over prop-heavy components. Track upstream version in a comment in each copied file so hand-applied fixes are findable (ADR-0015 consequence).
*Enforce:* review checklist; Storybook is the gate.

**RW-10 MUST: accessibility to WCAG 2.1 AA.** Native HTML first. APG warns "incorrect ARIA can do more harm than no ARIA" and that a role is a promise of keyboard behaviour. Check keyboard (2.1.1), focus visible (2.4.7), name/role/value (4.1.2), contrast 1.4.3 and 1.4.11. Note: the WCAG 2.1 quickref lists 2.5.5 Target Size (Enhanced); 2.5.8 is WCAG 2.2 only, so the "24px minimum" in ADR-0015 is a Gearlivo rule, not a 2.1 criterion.
*Enforce:* `eslint-plugin-jsx-a11y` **[unverified, not opened]**; axe in Storybook and Playwright (DS-037); contrast script (DS-005); Playwright `getByRole` locators double as an a11y smoke test.

### Area 3. React Native CLI, New Architecture

**RN-1 MUST: target the New Architecture only.** Default since 0.76; libraries with TurboModules/Fabric components need it on. Vision-camera, FlashList v2 and op-sqlite all lean on it, but only "FlashList built for the new architecture" is confirmed on its page.
*Enforce:* CI builds with `newArchEnabled=true` and `RCT_NEW_ARCH_ENABLED=1`; dependency-add checklist item "supports New Architecture"; spike `RESULT.md` before adding a native lib.

**RN-2 MUST: measure in release builds, never in dev.** RN docs: dev mode adds checks that slow the JS thread; `console.log` is a big bottleneck in bundles.
*Enforce:* `transform-remove-console` in production Babel env (documented plugin) plus lint `no-console` (allow `warn`/`error` via logger wrapper); perf checks run against a release build in CI nightly **[proposal]**.

**RN-3 MUST: lists use a virtualised list with stable keys and light items.** Per RN docs: `keyExtractor`, `memo` items, stable `renderItem`, fixed-size items + `getItemLayout` for FlatList, avoid heavy items, small thumbnails. ADR-0015 picks FlashList; its page confirms New Architecture focus but I could not read its tuning options (**[unverified]**: `getItemType`, key rules, v2 sizing).
*Enforce:* lint `no-restricted-imports` banning `ScrollView` + `.map` for data lists (custom rule or review); a Maestro scroll flow on a 5k-row seed; RW-8 equivalent (rows ordered by SQL).

**RN-4 MUST: animations use the native driver or Reanimated-style UI-thread work; no JS-thread-driven animation for gestures.** RN docs: `useNativeDriver: true`; heavy `onPress` work can be deferred with `requestAnimationFrame`. Reanimated is **[unverified]**, not in the ADRs.

**RN-5 MUST: accessibility props on every interactive element.** `accessibilityRole`, `accessibilityLabel`, `accessibilityState` (disabled/busy/checked/expanded); announce changes with live regions (Android) (RN accessibility page). Status text independent of colour (PRD §9.4). Touch targets ≥ 48dp (ADR-0015).
*Enforce:* RNR composites own these props so screens inherit them; Storybook on-device checks; manual TalkBack + VoiceOver pass per release (VoiceOver needs a real device per RN docs); lint `eslint-plugin-react-native-a11y` **[unverified, not opened]**.

**RN-6 MUST: offline writes are commands in the queue; the batch endpoint answers 2xx with per-command results.** PowerSync docs: `uploadData` must call `complete()`; if the API returns 4xx for a permanent error and `complete()` is not called, the client retries forever and blocks the queue; return 5xx only for temporary faults; return 2xx and report the error, or write it to a table that syncs back. This shapes ADR-0004's `POST /v1/commands/batch`: a `rejected` command (including `IDEMPOTENCY_KEY_REUSED`) is a per-item result, not an HTTP 422 for the whole batch. Writes must be applied to the source DB before responding (no deferred queue).
*Enforce:* integration test "batch with one invalid command still completes the queue and surfaces rejection" (CMT-style test); contract test on the batch response schema.

**RN-7 MUST: one PowerSync DB instance per file; open it once at app start inside the SDK adapter.** (docs). Plain RN needs the WebSocket connection method because `fetch()` cannot stream (docs).
*Enforce:* only `packages/sdk/native` imports `@powersync/react-native` (RW-4 lint rule).

**RN-8 SHOULD: camera screens: request permission with `useCameraPermission`; set `isActive` only while the screen is focused** (the quickstart shows `isActive`; the focus-lifecycle advice is **[unverified]**, general practice). EXIF/GPS stripped before upload (ARCHITECTURE §9.4).
*Enforce:* review checklist; Maestro flow with permission denied.

**RN-9 MUST (design, unverified): large video uploads use R2 multipart with background transfer** *(decided, ADR-0013)*. I found no primary source for RN background-upload libraries, so the standard should say "choose library via spike" rather than name one. **[unverified]**.

**RN-10 SHOULD: NativeWind: use token-backed class names only (no raw hex, no arbitrary px).** NativeWind v5 is pre-release per its site; v4/Tailwind 3 constraint comes from ADR-0015, not verified by me.
*Enforce:* Tailwind ESLint plugin or a grep CI check for `#[0-9a-f]{3,6}` and `[` arbitrary values in `ui-native`; the 8px grid lint named in ADR-0015.

### Area 4. Hono and the backend

**HB-1 MUST: handlers inline on the route; no controller classes; one `new Hono()` per module mounted with `app.route()`** (Hono best-practices page; controllers lose path-param inference). Use `factory.createHandlers()` only if a shared handler is truly needed.
*Enforce:* review checklist; lint `no-restricted-syntax` against `class .*Controller`.

**HB-2 MUST: every route has a zod validator and a typed status for each response.** RPC types exist only if a validator is attached; passing a status to `c.json(..., 404)` adds it to the client type; `c.notFound()` is untyped; async/await rather than `.then` chains; global `onError` types are not inferred automatically. Chain route definitions and export `typeof app`; split per module (matches ADR-0005); use project references or precompiled client types if the IDE slows.
*Enforce:* a CI script walks the OpenAPI document: every operation must have request schema, at least one 2xx and the problem+json default response; `tsc --generateTrace` or build-time budget for the client types **[proposal]**.

**HB-3 MUST: command handler skeleton as one shared function** *(decided)*. Order per AGENTS.md: `can()` → validate → tx(`SET LOCAL app.org_id` → rules → writes → outbox → `command_log`). **Detail to settle:** CMD-008 puts the idempotency lookup *before* `can()` while AGENTS.md omits that step. Both can be true if lookup is keyed by `(org_id, command_id)` and a replayed result is only returned after `can()` passes for the same actor, or the log row stores `actor_id` and compares it. Raise in Open Questions.
*Enforce:* write handlers only through `defineCommand({ permission, schema, rules })` which builds the skeleton; lint bans `db.transaction(` outside that helper and `packages/db` internals; a unit test that fails if a registered command lacks a `permission` and a classification `online-only | offline-capable` (CMD-004).

**HB-4 MUST: middleware order is explicit and tested.** Hono runs middleware in registration order, onion style (before `next()` inward, after outward); a middleware can return early. Suggested order: request id → logger → secure headers/CORS → body size limit → rate limit → auth → org resolution → route (validator → handler). Errors from handlers go to `app.onError`, so no `try/catch` around `next()`.
*Enforce:* one `createApp()` factory is the only place that calls `app.use`; a test asserts the order list; 401/403/429 test per route group.

**HB-5 MUST: one `onError` maps everything to RFC 9457 problem+json.** Members: `type`, `title`, `status`, `detail`, `instance`; extension members allowed (add `code`, `request_id`); `status` must match the HTTP status; do not include stack traces or internals; `detail` should help the client fix things, and clients must not parse it. `HTTPException.getResponse()` does not know the context, so headers set on the context need copying. Use a stable `code` and absolute `type` URI per registry entry. Unknown errors: log with request id, return generic 500.
*Enforce:* contract test hitting each error code; lint bans `c.text(`/`c.json({ error` in route files; the registry test (X-3).

**HB-6 MUST: idempotency exactly as ADR-0004 / CMD-010..012.** Compare with Stripe docs: key plus parameter comparison, replay of the saved response, keys long enough to avoid collisions, no sensitive data inside keys, retention window. The IETF draft agrees with 422 for reuse with a different payload and suggests 409 for a concurrent in-flight duplicate; Gearlivo's CMD-012 returns the stored result instead, which is a deliberate difference (the draft is also past its listed expiry date).
*Enforce:* unique index `(org_id, command_id)`; test with two parallel requests and the same id (expect one commit); test with different payload hash (expect `IDEMPOTENCY_KEY_REUSED`); property test that hashing is canonical (key order does not change the hash).

**HB-7 MUST: tenant context only via `SET LOCAL` inside a transaction** *(decided)*. Postgres doc: `SET LOCAL` lasts to the end of the transaction and has no effect outside a transaction block (warns); plain `SET` persists on the connection, which is dangerous with PgBouncer transaction mode (the pooling note is general knowledge, not on the page). `set_config('app.org_id', $1, true)` is the parameterised form (is_local argument documented in section 9.28.1, which the page only references; mark **[unverified]**).
*Enforce:* a `withOrgTx(orgId, fn)` helper is the only DB entry point for tenant tables; lint bans raw `pool.query` in `apps/api` modules; test that after commit the setting is empty on the same pooled connection.

**HB-8 MUST: RLS correctness checklist** (Postgres RLS doc). RLS is off until `ENABLE`; with no policy it is default-deny; table owners bypass unless `FORCE`; superusers and `BYPASSRLS` roles always bypass; `USING` governs visible rows, `WITH CHECK` governs written rows (a USING-only policy reuses it as WITH CHECK, so write both explicitly for clarity); FK and unique checks bypass RLS (covert channel: avoid cross-tenant unique constraints that reveal existence, so unique keys include `org_id`); policy subqueries on other tables can race in READ COMMITTED; non-leakproof functions in policies can leak. The `app_user` role must not own tables nor have `BYPASSRLS`.
*Enforce:* migration lint script (parse SQL): new table must contain `org_id`, `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, and `CREATE POLICY` in the same migration; a catalog test that queries `pg_class`/`pg_policies` and fails for any tenant table without forced RLS; the two-org CI suite from ARCHITECTURE §9.4, table by table.

**HB-9 MUST: migration safety.** (a) `CREATE INDEX` without `CONCURRENTLY` blocks writes; `CONCURRENTLY` cannot run in a transaction block and can leave an `INVALID` index on failure. (b) Many `ALTER TABLE` forms take `ACCESS EXCLUSIVE`, which blocks even `SELECT`, and queued lock requests can stall everyone behind it; the suggestion to set `lock_timeout` and retry is **[unverified]** (not on the page, from the fetcher's general knowledge but widely used). (c) Use expand / migrate / contract for breaking changes: add new beside old, move clients gradually, remove only when unused, each step releasable (Fowler). This matters doubly for Gearlivo because **old mobile builds live for weeks** (no OTA, ADR-0007), so the contract step must wait until the minimum supported app version no longer uses the old shape.
*Enforce:* migration linter in CI (forbid `DROP COLUMN`, `RENAME`, `SET NOT NULL` without a backfill note, non-concurrent index on non-empty tables, and require a header comment `-- phase: expand|migrate|contract`); an invalid-index check (`pg_index.indisvalid`) in post-deploy; forward-only migrations with a restore-from-backup plan for rollbacks.

**HB-10 MUST: append-only tables are enforced by grants and triggers, not by convention** *(decided, PRD invariants)*. `app_user` gets INSERT/SELECT only on money and custody tables.
*Enforce:* catalog test on `information_schema.role_table_grants`; a test that `UPDATE` fails for `app_user`.

**HB-11 MUST: outbox + idempotent jobs** *(decided, ADR-0010)*. Outbox row written in the business transaction gives "sent if and only if committed"; the relay can publish twice, so every consumer is idempotent by business id; ordering per aggregate matters when many workers run. pg-boss needs a direct connection (ADR).
*Enforce:* handlers may enqueue only by inserting into `platform.outbox` (lint bans importing `pg-boss` in `apps/api`); each job declares an `idempotencyKey(payload)`; tests: crash mid-job, duplicate webhook, rolled-back tx sends nothing.

**HB-12 MUST: structured logs with pino; redact secrets by path.** Fields: `request_id`, `org_id`, `user_id`, `command_id`, `trace_id`. pino `redact` takes paths; `remove: true` drops the key; wildcards cost more than explicit paths; set at init, never from user input. OpenTelemetry names logs, traces, metrics as separate signals; linking logs to trace ids is **[unverified]** from the page opened (it said it would not explain it).
*Enforce:* a logger wrapper is the only logger; lint `no-console`; test that logging an object with `password`, `token`, `authorization` yields `[Redacted]`/removed; Sentry scrub config reviewed.

**HB-13 MUST: validate config at startup and fail fast; no secrets in git** (Node best practices; ARCHITECTURE §9.4). Parse `process.env` once with a zod schema in `apps/*/src/env.ts`; the rest of the code imports typed config.
*Enforce:* lint `no-restricted-properties` on `process.env` outside `env.ts`; secret scanner (gitleaks **[unverified]**, not opened) in CI and pre-commit.

**HB-14 MUST: graceful shutdown and crash policy.** After an unknown (programmer) error: log, close connections, exit, let Docker restart (Node best practices 2.6). Handle SIGTERM: stop accepting, drain in-flight transactions, stop pg-boss.
*Enforce:* integration test sending SIGTERM during a request.

**HB-15 MUST: security baseline mapped to OWASP.** API Top 10 (2023): BOLA, broken auth, property-level auth, resource consumption, function-level auth, sensitive business flows, SSRF, misconfiguration, inventory, unsafe consumption. Map to Gearlivo: BOLA is covered by `org_id` + RLS + `can()` with resource; property-level auth means response schemas are explicit allow-lists (never return the DB row); resource consumption = rate limits, body-size limits, pagination caps; business flows = OTP and link limits; SSRF = any URL fetch (webhook, media) uses an allow-list; inventory = OpenAPI is the single list of routes, so unregistered routes fail CI. ASVS 5.0.0 is the checklist; cite items as `v5.0.0-<chapter>.<section>.<req>`.
*Enforce:* `docs/standards/security.md` includes a table risk → control → test; CI check that routes in the running app equal routes in OpenAPI; response schema contract tests; ASVS item IDs in PR descriptions for security-sensitive changes.

### Area 5. Testing

**TE-1 MUST: the shape is a trophy with a real database.** Static (tsc, ESLint) at the base, many integration tests against Testcontainers Postgres, fewer unit tests (only for pure logic), few e2e. Kent Dodds' principle: the closer tests are to real use, the more confidence they give. This matches ARCHITECTURE §12. Vitest basics (needs Node ≥ 22.12 per its guide, test files `*.test.*`); test-project and coverage details are **[unverified]**.
*Enforce:* CI stages: static → unit → integration (Postgres) → e2e; coverage not a gate, but a "scenario matrix" check (below) is.

**TE-2 MUST: traceability, not coverage.** Every spec requirement ID (`CMD-`, `GP-`) and PRD §5.2 scenario has at least one test whose name or tag cites it.
*Enforce:* script that greps tests for IDs and compares to the spec tables (the spec-driven skill already requires "zero orphans"); fail CI on orphans.

**TE-3 MUST: RLS and tenancy tests** *(decided)*. Test as `app_user`, not owner. For each tenant table: seed two orgs, set `app.org_id` to A, assert zero B rows for SELECT, and that INSERT/UPDATE with B's `org_id` fails (WITH CHECK). Also test with the setting unset (expect zero rows, not error-and-leak). Include a "table has FORCE RLS" catalog assertion.
*Enforce:* generated test loop over `pg_tables`, so new tables are covered automatically.

**TE-4 MUST: sync-rule leak tests per role** *(decided, ADR-0006/0004)*. For each role, run the bucket/stream definitions against seeded multi-org data and assert the synced set equals the expected set from `can()`; add a negative test per sensitive table (money, customers' PII). Keep the sync-rule files under a CODEOWNERS entry. I found no primary source on PowerSync sync-rule testing tools, so the harness design is a proposal **[unverified]**.
*Enforce:* CI job `sync-leak`; PR template question "did sync rules change?".

**TE-5 MUST: contract tests from OpenAPI + zod.** Generate requests from schemas; check responses validate against the declared response schemas and problem+json. The batch endpoint contract (RN-6) is covered here. Add a snapshot of the OpenAPI document and fail on unreviewed breaking changes in `/v1` (ADR-0005 versioning).
*Enforce:* CI diff of `openapi.json` with a breaking-change classifier **[unverified tool choice]**.

**TE-6 SHOULD: property-based tests for money, dates, and idempotency hashing.** fast-check generates many inputs and shrinks failures to the smallest case (shrinking confirmed on its intro page; seed and Vitest wiring not read, **[unverified]**). Properties: sum of split payments equals total in paise; formatting then parsing money round-trips; rental end ≥ start under any timezone; overdue boundary is the same instant when computed in org time; hash is independent of key order.
*Enforce:* a `packages/domain/**/*.property.test.ts` convention; failing seed printed in CI logs.

**TE-7 MUST: web e2e with Playwright.** Test user-visible behaviour; `getByRole` locators; web-first assertions; isolated tests; traces on first retry; fulfil third-party calls with the Network API.
*Enforce:* eslint-plugin-playwright **[unverified]**; `no-floating-promises` (covered by TS-2).

**TE-8 MUST: mobile e2e with Maestro YAML flows for the golden path and offline handover.** Maestro is YAML flows and has a CLI and cloud runner (overview page). How it picks elements on RN (`testID` vs accessibility label) is **[unverified]**; the standard should say "select by accessibility label/text first, `testID` only when needed" after a spike.
*Enforce:* flows in `apps/mobile/.maestro/`, run nightly on an emulator, not on every PR.

**TE-9 SHOULD: selector and SDK tests need no React** *(decided, ADR-0007)*; command-status transition tests simulate offline → online with a fake `SyncAdapter`.
*Enforce:* lint bans `react` imports in `packages/sdk/core` and in `*.selector.ts`.

**TE-10 AVOID: mocking the database, `Date.now()` in domain code, or random ids.** Inject a clock and id generator ports.
*Enforce:* `no-restricted-globals` for `Date`/`Math.random` in `packages/domain` (use `Clock`); `vi.mock` of `packages/db` banned in integration folders.

### Area 6. Cross-cutting

**X-1 SHOULD: naming.** Files `kebab-case.ts`; React components `PascalCase.tsx` matching the export; hooks `useX`; types `PascalCase`; DB `snake_case`, plural tables, `org_id` first column; commands as verb-first (`reserve_asset`); permission names `resource.action`. Also: no abbreviations outside the glossary in `docs/specs/_vocabulary.md` (use it as the term list).
*Enforce:* `eslint-plugin-check-file` **[unverified]** or a small script; vocabulary check is a review item.

**X-2 MUST: folder structure by module, not by type.** `apps/api/src/modules/<module>/{routes.ts, commands/, queries/, index.ts}`; only `index.ts` is importable across modules (TS-6). UI packages: one folder per composite with `Component.tsx`, `Component.stories.tsx`, `Component.test.tsx`. Locale files per prefix (ADR-0016).
*Enforce:* boundaries lint (TS-6); a scaffold script `pnpm gen module` so structure is copied, not remembered.

**X-3 MUST: one error registry, shared by server, SDK, UI and tests** *(aligned to CMD-017 and spec §5.2)*. A single `packages/contracts/errors.ts` lists `code`, HTTP status, problem `type`, i18n key (`common.error.<code>`), retryable flag. Taxonomy: `VALIDATION_*` (400/422), `AUTH_*` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `*_CONFLICT`/`INVALID_TRANSITION` (409), `IDEMPOTENCY_KEY_REUSED` (422), `RATE_LIMITED` (429), `INTERNAL` (500). Rules: codes never change meaning (like i18n keys); every code has a copy key in `en`.
*Enforce:* tests: registry codes unique; every code has an i18n key (ADR-0016 catalogue check); every `DomainError` maps to a registry code; OpenAPI lists the codes per route.

**X-4 MUST: money is integer paise end to end** (ADR-0016). Use a `Paise` branded bigint/number type (decide in Open Questions), never `float`; formatting only in `MoneyAmount`; totals never go through `Number` if they might exceed safe integers. I have no external primary source for the minor-units rule; it is Gearlivo's own decision. JSON transports money as a string or integer per contracts rule (pick one, see Open Questions).
*Enforce:* lint `no-restricted-syntax` for `parseFloat`, `toFixed`, and `* 100`/`/ 100` in money files; property tests (TE-6); DB column type `bigint` with `CHECK`; review checklist.

**X-5 MUST: dates: instants vs calendar dates, org timezone** (ADR-0016). Store instants as `timestamptz` (UTC); store calendar dates (rental start/end) as `date`; "overdue" and day boundaries computed in `packages/domain` using the org IANA timezone from session context; UI only formats with `Intl.DateTimeFormat({ timeZone })`. Hermes time-zone support is **[unverified]** (ADR defers it to a spike).
*Enforce:* lint bans `new Date(` with arguments, `.getHours()`, `.toLocaleDateString()` outside `packages/domain/time` and `MoneyAmount`/`DateText` components; timezone tests run with `TZ=UTC` and `TZ=Pacific/Kiritimati`.

**X-6 MUST: i18n keys and ICU messages** (ADR-0016: `<pfx>.<screen>.<element>`, ICU only, no concatenation, `eslint-plugin-i18next` `no-literal-string`, catalogue check, pseudo-locale).
*Enforce:* exactly those CI checks; also forbid template-literal text in JSX via the same rule.

**X-7 SHOULD: feature flags are short-lived and typed.** **[unverified]** (no primary source opened). Proposal: a flag is a typed entry in `packages/contracts/flags.ts` with owner, spec ID, expiry date; the flag is deleted in the PR that removes the old path. Fowler's ParallelChange page supports flags to decouple client and supplier releases during migrate.
*Enforce:* CI fails when a flag is past expiry.

**X-8 MUST: code review follows Google's reviewer standard.** Approve when the change clearly improves code health, even if not perfect; facts and data beat preference; style questions defer to the style guide (here: the lint config); optional comments are prefixed "Nit:". Gearlivo adds a checklist: spec IDs cited, tests first, tenant scope, `can()` present, no UI fetch, migration phase, copy keys, a11y.
*Enforce:* PR template with the checklist; the `gearlivo-review` skill (below) walks the same list.

**X-9 MUST: Conventional Commits with requirement IDs.** Format `type(scope): description`, footers as git trailers, `!` or `BREAKING CHANGE:` for breaking changes. Gearlivo adds: scope is the module (`rentals`, `sdk`, `db`), and a footer `Refs: CMD-008, RNT-02`. Example: `feat(rentals): reserve asset command` + `Refs: RNT-02, CMD-008`.
*Enforce:* commitlint **[unverified]** (not opened) with a custom rule requiring a `Refs:` footer on `feat`/`fix`; PR title check in GitHub Actions.

### Area 7. Packaging as Claude Code skills and rules

**CS-1 MUST: use the right container for each kind of guidance.** Memory docs say CLAUDE.md files should stay under about 200 lines, instructions are context not enforcement, and to block an action regardless of what the model decides you use hooks. Path-scoped rules load only when matching files are read or edited; skills load on invocation or when the description matches. So: short always-true rules in `AGENTS.md`; per-area **rules** with `paths:`; multi-step workflows as **skills**; hard guarantees in lint/CI/hooks, never only in prose.

**CS-2 MUST: skill frontmatter and size.** `name`, `description` (key use case first, user phrases included); `description` + `when_to_use` under 1,536 characters; keep `SKILL.md` under 500 lines and move detail into sibling files (progressive disclosure); `paths` can limit auto-loading; `disable-model-invocation: true` for side-effect workflows; `allowed-tools` pre-approves only. Content stays in context after load, so write actions, not essays. Skills uploaded to claude.ai accept only a smaller field set (not relevant for a repo skill, but do not rely on Claude-Code-only fields if the founder wants portability).

**CS-3 MUST: rules use `paths` as a YAML list of quoted globs** (docs show `paths:\n  - "src/api/**/*.ts"`; brace expansion is supported; whole list has an expansion budget). Rules without `paths` load every session, so keep those few.

**CS-4 SHOULD: each rule/skill is a thin pointer to a standard doc.** One source of truth in `docs/standards/*.md`; the rule gives the 8 to 12 hardest MUSTs and says "read the doc section X for more". This avoids two copies drifting, which the memory docs warn about when instructions contradict.

**CS-5 SHOULD: AGENTS.md stays the cross-tool entry.** agents.md recommends commands, style, testing, security, commit guidance, and says the closest file wins in a monorepo; Claude Code reads AGENTS.md only when there is no CLAUDE.md (memory docs), which is Gearlivo's current state. Add `apps/*/AGENTS.md` only if an app needs rules that differ.

**CS-6 SHOULD: test skills before trusting them.** Write 3 sample prompts per skill ("add a command to cancel a rental") and check the skill triggers and the output passes lint. The Anthropic `skill-creator` tooling mentions evals; I did not open its docs **[unverified]**.

## 3. Conflicts with ADRs

No hard conflicts. Five points to confirm, none overridden:

1. **Idempotency lookup order.** CMD-008 puts the idempotency lookup before `can()`; AGENTS.md/ARCHITECTURE §7 do not list it. Needs one canonical order and a rule that a replay must not reveal another actor's stored result.
2. **Batch endpoint status codes (ADR-0004 vs PowerSync docs).** A whole-batch 422 or 4xx would block the PowerSync queue forever. ADR-0004 says "422 IDEMPOTENCY_KEY_REUSED" for the online path; for the batch path it must be a per-command `rejected` result inside a 2xx. Clarify in the spec.
3. **`turbo boundaries` is experimental.** ADR-0003 says "enforced by lint rules"; fine, but do not rely on Turborepo alone.
4. **Concurrent duplicate behaviour.** IETF draft suggests 409; CMD-012 returns the stored result. This is a conscious difference, not a defect; document it.
5. **React Compiler vs "memoized selectors" (ADR-0007).** Not a conflict unless the compiler is assumed to cover SDK selectors; keep selector memoization.

## 4. Proposed packaging

### 4.1 Standards docs (`docs/standards/`)

| File | Outline |
|---|---|
| `README.md` | purpose; MUST/SHOULD/AVOID meaning; how a rule is enforced (lint, CI, test, review); index; how to change a standard (ADR or PR); link to AGENTS.md |
| `typescript.md` | tsconfig base; ESLint presets; branded IDs; unions; Result vs throw; module boundaries and the 3-layer enforcement; banned patterns; import conventions |
| `react-web.md` | Rules of React; effects; compiler stance; SDK-only data; forms; URL state and tables; shadcn composition; a11y checklist; i18n in components |
| `react-native.md` | New Architecture; release-build measuring; lists; NativeWind/RNR conventions; a11y props; camera; offline UI states; upload and PowerSync adapter rules; Maestro hooks (`testID` policy) |
| `hono-backend.md` | module layout; `defineCommand` skeleton; validators and typed responses; middleware order; error mapping; idempotency; outbox/jobs; logging; config; shutdown |
| `postgres-and-migrations.md` | RLS checklist; roles and grants; `withOrgTx`; migration phases and lint rules; index and lock rules; expand/contract with mobile version window; append-only tables |
| `testing.md` | trophy and CI stages; traceability to IDs; Testcontainers; RLS and leak tests; contract tests; property tests; Playwright; Maestro; test data and clock/id ports |
| `security.md` | OWASP API Top 10 to control table; ASVS usage; secrets; redaction; rate limits; link tokens; AI proposal-only checks; dependency review |
| `shared-conventions.md` | naming; folders; error registry; money; dates; i18n keys; feature flags; commits; PR checklist; code review |
| `ai-tooling.md` | how rules and skills map to docs; how to add a skill; description-writing rules; test prompts |

### 4.2 Claude Code rules (`.claude/rules/*.md`, with `paths:`)

Each rule: 30 to 50 lines, the top MUSTs, one link to the doc.

| Rule file | `paths:` globs | Points to |
|---|---|---|
| `typescript.md` | `**/*.{ts,tsx}` | `docs/standards/typescript.md` |
| `domain-and-contracts.md` | `packages/domain/**`, `packages/contracts/**` | typescript.md + shared-conventions.md |
| `react-web.md` | `apps/web/**`, `packages/ui-web/**` | react-web.md |
| `react-native.md` | `apps/mobile/**`, `packages/ui-native/**` | react-native.md |
| `sdk.md` | `packages/sdk/**` | react-web.md (SDK rules) + react-native.md |
| `hono-backend.md` | `apps/api/**`, `apps/worker/**` | hono-backend.md |
| `database.md` | `packages/db/**`, `**/migrations/**/*.sql` | postgres-and-migrations.md |
| `testing.md` | `**/*.{test,spec}.{ts,tsx}`, `**/e2e/**`, `**/.maestro/**` | testing.md |
| `security.md` | `apps/api/src/**/auth/**`, `**/links/**`, `**/*sync-rules*` (adjust to final layout) | security.md |

### 4.3 Skills (`.claude/skills/<name>/SKILL.md`)

| Skill | Trigger description (draft) | Optional `paths` | Points to |
|---|---|---|---|
| `gearlivo-standards` | "Gearlivo coding standards index. Use when starting to write, review or refactor any Gearlivo application code, or when asked which standard applies." | none | `docs/standards/README.md` |
| `gearlivo-add-command` | "Add or change a Gearlivo write command (reserve, handover, approve, refund, ...). Use for new endpoints, command handlers, `command_id`, idempotency, outbox events." | `apps/api/**`, `packages/contracts/**`, `packages/sdk/**` | hono-backend.md, shared-conventions.md (error registry), testing.md |
| `gearlivo-write-migration` | "Write or review a PostgreSQL migration or RLS policy for Gearlivo. Use for new tables, columns, indexes, grants, renames, backfills." | `packages/db/**` | postgres-and-migrations.md |
| `gearlivo-build-screen` | "Build a Gearlivo web or mobile screen or composite. Use for UI components, forms, tables, lists, copy keys, accessibility." | `apps/web/**`, `apps/mobile/**`, `packages/ui-*/**` | react-web.md or react-native.md |
| `gearlivo-write-tests` | "Write tests for a Gearlivo requirement ID: integration with real Postgres, RLS and sync leak tests, selectors, Playwright, Maestro." | test globs | testing.md |
| `gearlivo-review` | "Review Gearlivo changes against the standards checklist (tenant scope, can(), idempotency, boundaries, a11y, i18n, migration phase, requirement IDs). Use before declaring work complete." | none; `disable-model-invocation` optional | all docs + the PR checklist |
| `gearlivo-commit` | "Write a Gearlivo commit message or PR description with a Conventional Commit header and requirement-ID footer." | none | shared-conventions.md |

Keep each `description` + `when_to_use` under 1,536 characters; keep each `SKILL.md` under 500 lines with detail in sibling files.

### 4.4 Enforcement files to ship with the docs (later, once code exists)

`packages/config/{tsconfig.base.json, eslint.config.js}`, `.dependency-cruiser.cjs`, `scripts/check-migrations.ts`, `scripts/check-traceability.ts`, `scripts/check-rls-catalog.ts`, commitlint config, PR template. Until the spec gate opens these stay as specs in the docs.

## 5. Open questions for the founder

1. **Zod in `packages/domain`?** AGENTS.md says domain imports no framework; zod is a library. *Default:* allow zod only in `contracts`; domain stays dependency-free and `contracts` wraps it.
2. **Result type: own tiny `Result` or a library?** *Default:* own 20-line type, no library.
3. **Money type:** `number` (safe up to about 9e15 paise, about 9e13 rupees) vs `bigint`. *Default:* `bigint` in domain, string in JSON, `bigint` in DB; revisit if the Hermes spike shows trouble.
4. **Idempotency order and replay visibility** (conflict point 1). *Default:* lookup keyed `(org_id, command_id)`, store `actor_id`; a replay by a different actor gets the same `IDEMPOTENCY_KEY_REUSED`-style rejection.
5. **Batch endpoint rejection model** (conflict point 2). *Default:* always 2xx with per-command results; 5xx only for temporary faults.
6. **React Compiler on?** *Default:* lint diagnostics now; enable the compiler in web after the spike and in mobile only after RNR/NativeWind spike passes.
7. **Boundary tooling.** *Default:* `no-restricted-imports` + `eslint-plugin-boundaries` for rules, `dependency-cruiser` for cycles, `turbo boundaries` informational only.
8. **Migration rollback policy.** *Default:* forward-only; expand/contract; contract step only after the minimum supported mobile version moves past it.
9. **Rules vs skills split.** *Default:* path-scoped rules for each area (short), skills for the 6 workflows in 4.3, standards docs as the single source.
10. **Who owns the enforcement scripts when no code exists yet?** *Default:* write them as part of the first approved spec's task list, with a `docs/standards/` doc stating the intended check until then.
