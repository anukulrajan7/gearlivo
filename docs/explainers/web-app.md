# Web app (frame, sign-in, team, catalog, settings): how it works

- **Status:** Current
- **Last updated:** 2026-12-18
- **Owner area:** `apps/web`, `tests/e2e-web`

## 1. What it does, in simple English

The web app is the office floor of Gearlivo. Think of a shop with a front door and a back office. The front door (sign-in, create workspace, accept invite) has no menu. The back office has a sidebar, a top bar and the screens for assets, models, the team and your account. Unlike a shop, the back office keeps a copy of your data in the browser (the local replica), so lists open fast and a lost connection does not blank the page.

A person signs in with a code from their email, creates a workspace, adds a model and an asset, invites a teammate and changes or removes that teammate's role. Every change is an SDK command with a `command_id`. The screen says "pending" until the server answers and shows the result only when the row is back in the replica (CMD-014).

## 2. Requirement IDs

Only web proof counts: the check reads tests under `apps/web`, `packages` (not `ui-native`), `tests/e2e-web` and `tests/client-sync`, and ignores skipped tests. An ID proven only by a server or native test is deferred with that reason.

The full list of slice-1 IDs, with the file that proves each (or the reason it is deferred), is printed by `pnpm --filter @gearlivo/e2e-web-tests traceability`. The test `tests/e2e-web/test/traceability.test.ts` fails when an ID has no test, no design-review row and no entry in `tests/e2e-web/traceability/deferred.json`.

| ID | One-line meaning | Test file |
|---|---|---|
| WST-074, WST-062 | One-page sign-in with code cells; create workspace | `tests/e2e-web/specs/wst-074-sign-in.e2e.ts`, `wst-062-063-036-workspace-new.e2e.ts` |
| WST-011, WST-012 | Invite link: right email only, neutral page for a dead link | `tests/e2e-web/specs/wst-011-012-invite-link.e2e.ts` |
| WST-034, WST-037 | Remove and demote ask first; role-based Team page | `tests/e2e-web/specs/wst-034-member-danger.e2e.ts`, `wst-037-roles-team.e2e.ts` |
| WSP-020, WSP-021, WSP-023, WSP-025 | Settings: timezone (asks first), working hours, approval policy versions; owner only | `tests/e2e-web/specs/wsp-s09-s10-settings.e2e.ts`, `apps/web/test/settings.test.tsx` |
| WST-038, WSP-053..055 | Locked approval rows announced as always on; solo-owner note and count | `apps/web/test/settings.test.tsx` |
| CTT-046, CTT-047 | Add model and asset; serial hint; list and detail | `tests/e2e-web/specs/ctt-046-047-add-model-asset.e2e.ts`, `apps/web/test/catalog-forms.test.tsx` |
| CTT-045 | Leaving a dirty asset form opens a "Leave without saving?" dialog (`ConfirmDangerous`, driven by TanStack Router `useBlocker` with a resolver): Keep editing stays, Discard changes leaves | `apps/web/test/catalog-forms.test.tsx` |
| CMD-035 | Offline, a record whose last sync is older than 10 minutes shows "Updated <time>"; younger or online shows nothing | `apps/web/test/frame.test.tsx` |
| SHL-013, SHL-021 | Top bar order (trigger, sync indicator, user menu); Home mounts only the empty slot for every role | `apps/web/test/frame.test.tsx` |
| CMD-029, CMT-029 | Sign-out deletes the local database (OPFS) | `tests/e2e-web/specs/slice-1-web-proof.e2e.ts`, `packages/sdk/test/browser/web-adapter.spec.ts` |
| SHL-016 (SHT-017) | No bell, inbox, chat or feed in the frame | `apps/web/test/frame.test.tsx` |
| DST-053, DST-077 | en-XA screens do not overflow or clip | `tests/e2e-web/specs/dst-077-en-xa-screens.e2e.ts` |
| WST-039, WST-067 | axe and 200% text on the web screens | `tests/e2e-web/specs/wst-039-067-a11y.e2e.ts` |

Parts a browser test cannot prove (real viewports, zoom, computed styles) are in `apps/web/DESIGN-REVIEW.md`.

## 3. The step-by-step flow

1. **Screen:** `apps/web/src/routes/**` and `apps/web/src/app/*`. A form calls `useAction('<command type>')`.
2. **SDK:** `packages/sdk/src/core/commands/*` makes the envelope (one `command_id` per user action, reused on retry). `readSend` in `apps/web/src/app/command-attempt.ts` decides when that id is finished: a commit, or a rejection of the command itself. No answer keeps it. After no answer, a repeat refused as a whole request (400, 403, 413 or 422, see [sdk-commands-and-sync.md](sdk-commands-and-sync.md)) keeps it too, and the form says the earlier try may have gone through instead of saying the change was refused. An edited form is a new action with a new id, and closing and reopening a dialog forgets the id. `useAction`, `useRentalAction`, `useMoneyAction` and the counter flows all use this one rule. `packages/sdk/src/web/*` opens the OPFS database and talks to PowerSync.
3. **API:** `apps/api` (`POST /v1/commands/batch` for staff commands, `POST /account/commands` for `org.create` and `member.acceptInvite`): authenticate, org check, replay lookup, `can()`, validate, transaction.
4. **DB:** one transaction (`SET LOCAL app.org_id`), then rules, writes, outbox row, command log.
5. **Back to the screen:** PowerSync streams the changed rows into the local replica. The screen reads them through SDK selectors and drops "pending".

### Settings screens (WSP-S09, WSP-S10)

Think of the settings as the notice board by the shop door: the owner changes it, everyone else only lives by it. `/settings/general` holds the business name, the fixed currency, the timezone and the opening hours for each weekday. `/settings/approvals` holds which actions need a second approver.

1. The screens read two owner-only streams, `org_settings_owner` (working hours) and `approval_policy_owner` (every saved policy version), plus the `organization` row (name, currency, timezone). Other roles never receive them (`tests/sync-leak`).
2. Save sends `org.settings.update` or `approvalPolicy.update` through `useAction`. Only the fields that changed go in the payload, so the audit event shows real old and new values (WSP-020).
3. Changing the timezone opens a `ConfirmDangerous` first (WSP-021). Switching an approval point off does the same. Saving the policy always creates a new version (WSP-025); decisions already made keep their old version.
4. Both commands are online-only: offline, the Save button stays focusable and says "Needs connection" (CMD-005). Unsaved edits block in-app navigation with a dialog and the browser prompt on tab close.
5. The forms use RHF `values` with `keepDirtyValues`, so a row that arrives from sync updates fields the person has not touched and never overwrites their edits.
6. The solo-owner note (WSP-053..055) is information only. The count "Self-approved this month" reads 0 until an approval history stream exists; there is no approve command yet. With two or more owners the screen adds that the exception does not apply right now.

Holidays and the business contact email and phone are not on the screen in this release: holidays are out of scope, and the contact details are kept off the device on purpose (WSP-059), so there is nothing to prefill a form with.

The end-to-end browser proof (`slice-1-web-proof.e2e.ts`) walks this path with two browser contexts (owner and invited member) on the real stack.

The dev-only `?lng=en-XA` page parameter (read in `apps/web/src/main.tsx`, only when `import.meta.env.DEV`) shows the pseudo-locale. Production builds ignore it. A removed member's next page load lands on the sign-in page, because removal ends their sessions (WSP-015).

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| Browser OPFS database (PowerSync replica) | Copy of the rows this role may read. Deleted at sign-out (CMD-029). | n/a on the client; the sync streams are the security boundary (`packages/db/sync/sync-config.yaml`) | no |
| `asset_model`, `asset_unit` | Models and units | scoped by `org_id`, forced | no (lifecycle is by command) |
| `org_member`, `org_invite` | Team and pending invites | scoped by `org_id`, forced | no |
| `platform.outbox` | Invite links (no mail sender yet, NTF-016); the e2e reads the link here | platform table (ADR-0019), read by `platform_ops` | yes |

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| Every API call from the browser fails at once, nothing in the API log | The CORS preflight did not allow the `x-app-version` header the SDK sends | `apps/api` CORS setup (fix 503c60d) | browser network tab, `request_id` absent |
| After a failed submit the error summary loses focus to the first field | react-hook-form focuses the first invalid field after the summary took focus | `apps/web/src/app/use-contract-form.ts`, `use-focus-error-summary` (fix efe8b33) | n/a |
| Focus ring missing in the browser while jsdom tests pass | In Tailwind 4, `outline-none` beside `focus-visible:outline-2` sets `outline-style: none` | `packages/ui-web/test/css.test.ts` (DS-036) | n/a |
| en-XA page scrolls sideways or a chip clips | Padding or a `whitespace-nowrap` chip cannot wrap | `packages/i18n/src/pseudo.ts`, the composite's classes, the offender list from `tests/e2e-web/src/overflow.ts` | offender text and widths in the test failure |
| Sign-in test times out waiting for the code | Mailpit has no new mail: API not started with `MAIL_SINK=mailpit`, or a dev API on port 3000 is reused | `tests/e2e-web/src/run-stack.ts`, `http://localhost:18025` | `to:` address |
| Dirty form leaves without asking | `useBlocker` was not mounted, or the form is not dirty (`formState.isDirty`) | `apps/web/src/app/asset-form.tsx`, `apps/web/test/catalog-forms.test.tsx` | n/a |
| Settings or Approvals shows a skeleton and "has not reached this device yet" | The owner streams have not synced (first load offline, or the API/PowerSync stack was started before migration 0403) | `packages/db/sync/sync-config.yaml`, `identity.approval_policy` in the `powersync` publication | n/a |
| Save on Settings or Approvals says "Needs connection" | Both commands are online-only (CMD-005); the sync connection is down | `apps/web/src/app/use-command-gate.ts` | n/a |
| Policy saved but the screen still shows the old version for a moment | The new row has not streamed back yet; the save message names the version the server returned | `apps/web/src/app/approvals-form.tsx` | n/a |
| e2e row shows old role for a few seconds | The replica has not received the change yet | wait with `toContainText(..., { timeout: 45_000 })`, as the specs do | n/a |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/web test                      # component tests (jsdom)
pnpm e2e:web                                          # all browser specs (needs Docker and Chromium)
pnpm e2e:web -- slice-1-web-proof                     # the end-to-end proof only
pnpm e2e:web -- dst-077                               # en-XA screens, writes tests/e2e-web/snapshots/en-XA/*.png
pnpm --filter @gearlivo/e2e-web-tests traceability    # table: ID -> test, design-review row, or deferred
pnpm --filter @gearlivo/web dev                       # then open http://localhost:5173/sign-in?lng=en-XA
```

In the browser: DevTools, Application, Storage, "Origin private file system" shows the replica files. Sign-out empties it.

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| Playwright | 1.66.0 | https://playwright.dev/docs/locators#locate-by-role | `getByRole` finds by accessible name; `page.evaluate` runs in the page. **[unverified this session: read from the existing specs]** |
| TanStack Router | 1.171.0 | https://tanstack.com/router/latest/docs/framework/react/api/router/useBlockerHook | `useBlocker({ shouldBlockFn, enableBeforeUnload })`; a blocked `navigate` stays pending until allowed. **[unverified this session: read from `asset-form.tsx` and seen in the test]** |
| File System API (OPFS) | n/a | https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system | `navigator.storage.getDirectory()` returns the origin's root; `entries()` lists it. **[unverified this session]** |
| Vite env | 8.4.0 | https://vite.dev/guide/env-and-mode | `import.meta.env.DEV` is true in `vite dev` and false in a build. **[unverified this session]** |
