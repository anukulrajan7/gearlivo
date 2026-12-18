# Rentals and rates web screens: how it works

- **Status:** Current
- **Last updated:** 2026-12-18 (update with every behaviour change, STD-DOC-09)
- **Owner area:** `apps/web` (`src/app/rentals`, `src/app/rates`, routes `_app/rentals/*` and `_app/settings/rates`)

## 1. What it does, in simple English

Booking laptops for a customer is like booking rooms at a hotel desk. You say who, what, and when. The desk checks the diary, quotes a price, and only then writes your name in. Unlike a hotel desk, two staff can book the same unit at once, so the server decides who wins and the screen shows the loser the alternatives.

The owner and operations staff list rentals (with what is due), start a new rental in five steps, open a rental to read its lines, download the contract, cancel it, and work with the deposit. The owner also sets the daily and weekly rate for each model.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| GP-S01 | Rentals list with due groups and a status filter | `apps/web/test/rentals.test.tsx` |
| GP-S02, GP-S03, GP-S04 | New rental wizard: customer, laptops, dates, units, review; reserve; conflict panel | `apps/web/test/rentals.test.tsx` |
| GP-S05 | Rental detail: lines, contract, cancel with approval | `apps/web/test/rentals.test.tsx` |
| GP-S06 | Extend: not built (no `rental.extend` command exists in the registry) | n/a |
| GP-S11 | Deposit panel and online-only deposit actions | `apps/web/test/rentals.test.tsx` |
| RF-063 | Rates screen for `pricePolicy.manage` | `apps/web/test/rentals.test.tsx` |
| GP-S01..S05, RF-063 | One path on the real stack | `tests/e2e-web/specs/gp-s01-s05-rentals.e2e.ts` |

## 3. The step-by-step flow

1. **Screen:** `new-rental-wizard.tsx`. Step 1 customer and recipient, 2 model, count and rate basis, 3 dates, 4 units, 5 review with the price.
2. **SDK:** `useCustomerOptions`, `useRecipientOptions`, `useEligibleUnits` read the local replica. `usePricingPreview` reads `POST /v1/pricing/preview` online. Reserve sends `rental.createDraft`, then `rental.reserve` with the preview hash, through `useRentalAction` (one `command_id` per user action, reused on retry, CMD-010).
3. **API:** `RESERVATION_CONFLICT` comes back with `extensions.conflicts` and alternatives. `PRICE_CHANGED` comes back when the price moved. `APPROVAL_REQUIRED` on `rental.cancel` carries `proposal_id`.
4. **DB:** the server owns reservations, deposits and price policies. The screens read policies (`GET /v1/pricing/policies`) and deposit balances (`GET /v1/rentals/{id}/deposit`) online because neither is synced.
5. **Outbox:** none from the screens.

Cancel: `rental.cancel`. If the org needs approval, the page keeps `proposal_id` in memory, shows a pending notice, and `rental.cancel.approve` runs. A sole owner who is refused with `solo_eligible` gets a dialog for a reason (10 to 200 characters) and a confirm box.

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `rental`, `rental_line`, `reservation` (replica) | what the list and detail read | sync rules by org | no |
| `pricing.price_policy` | rates; a change supersedes the old window | `tenant_isolation` | yes (superseded, never edited) |
| `deposits.*` | held, released and adjusted amounts | `tenant_isolation` | yes |

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| "This rental is not on this device" right after Reserve | the replica row has not arrived; the page waits 4 seconds before saying it | `useArrivalGrace` in `rental-detail.tsx` | `command_id` |
| Reserve button stays off | no price (no rate set for the model and basis) | rates screen, `rf.error.noPolicy` | `request_id` |
| The pending cancel notice is gone after a reload | no read lists pending cancellations; the id is only in page state | `CancelSection` in `rental-detail.tsx` | `proposal_id` |
| Deposit buttons grey with "needs connection" | deposit commands are online-only (CMD-005) | `useOnlineGate` in `use-command-gate.ts` | `command_id` |
| A draft is left after a conflict | each changed payload makes a new draft; the old one is not cancelled | `submitReserve` in `new-rental-wizard.tsx` | `rental_id` |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/web exec vitest run test/rentals.test.tsx
pnpm --filter @gearlivo/e2e-web-tests exec playwright test specs/gp-s01-s05-rentals.e2e.ts
```

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| TanStack Router | 1.171.0 | https://tanstack.com/router/latest/docs/framework/react/api/router/useBlockerHook | `useBlocker` with `withResolver` gives `status`, `proceed`, `reset`. **[unverified this session: read from `leave-guard.tsx`]** |
