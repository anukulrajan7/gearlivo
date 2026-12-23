# Rentals and rates web screens: how it works

- **Status:** Current
- **Last updated:** 2026-12-23 (update with every behaviour change, STD-DOC-09)
- **Owner area:** `apps/web` (`src/app/rentals`, `src/app/rates`, `src/app/finance`, routes `_app/rentals/*`, `_app/finance/*` and `_app/settings/rates`)

## 1. What it does, in simple English

Booking laptops for a customer is like booking rooms at a hotel desk. You say who, what, and when. The desk checks the diary, quotes a price, and only then writes your name in. Unlike a hotel desk, two staff can book the same unit at once, so the server decides who wins and the screen shows the loser the alternatives.

The owner and operations staff list rentals (with what is due), start a new rental in five steps, open a rental to read its lines, download the contract, cancel it, and work with the deposit. The Money section of a rental shows what is billed, collected and due, and lets staff record a payment, propose a charge, reverse an entry or make a draft invoice. The owner also sets the daily and weekly rate for each model.

## 2. Requirement IDs

| ID | One-line meaning | Test file |
|---|---|---|
| GP-S01 | Rentals list with due groups and a status filter | `apps/web/test/rentals.test.tsx` |
| GP-S02, GP-S03, GP-S04 | New rental wizard: customer, laptops, dates, units, review; reserve; conflict panel | `apps/web/test/rentals.test.tsx` |
| GP-S05 | Rental detail: lines, contract, cancel with approval | `apps/web/test/rentals.test.tsx` |
| GP-S06 | Extend: not built (no `rental.extend` command exists in the registry) | n/a |
| GP-S11 | Deposit panel and online-only deposit actions | `apps/web/test/rentals.test.tsx` |
| RF-S05, RF-S06, RF-S07, RF-S09 | Record payment, reverse an entry, propose a charge, the rental money panel | `apps/web/test/money.test.tsx` |
| RF-S05, RF-S09 | One path on the real stack | `tests/e2e-web/specs/rf-s05-s09-money.e2e.ts` |
| RF-S08, RF-061 | Charge review as a side sheet, and as a page for links | `apps/web/test/charge-review.test.tsx`, `tests/e2e-web/specs/rf-s08-charge-review.e2e.ts` |
| RF-S03, RF-S04, RF-041 | Receivables list and customer statement, with a customer-level payment | `apps/web/test/receivables.test.tsx`, `tests/e2e-web/specs/rf-s03-s04-receivables.e2e.ts` |
| RF-S10, RF-044..048, RF-055 | New draft invoice dialog, the drafts list, the draft page, Create PDF and Download | `apps/web/test/invoices.test.tsx`, `tests/e2e-web/specs/rf-s10-draft-invoice.e2e.ts` |
| RF-063 | Rates screen for `pricePolicy.manage` | `apps/web/test/rentals.test.tsx` |
| GP-S01..S05, RF-063 | One path on the real stack | `tests/e2e-web/specs/gp-s01-s05-rentals.e2e.ts` |

## 3. The step-by-step flow

1. **Screen:** `new-rental-wizard.tsx`. Step 1 customer and recipient, 2 model, count and rate basis, 3 dates, 4 units, 5 review with the price.
2. **SDK:** `useCustomerOptions`, `useRecipientOptions`, `useEligibleUnits` read the local replica. `usePricingPreview` reads `POST /v1/pricing/preview` online. Reserve sends `rental.createDraft`, compares the draft's `preview_hash` with the hash of the preview the user saw, and only then sends `rental.reserve` with the shown hash (GP-056). A different hash shows the price-changed panel (old and new totals), refreshes the preview and reserves nothing. Both go through `useRentalAction` (one `command_id` per user action, reused on retry, CMD-010). Drafts left behind by a conflict, a price change or an alternative swap are cancelled with `rental.cancel` after the next successful reserve.
3. **API:** `RESERVATION_CONFLICT` comes back with `extensions.conflicts` and alternatives. `PRICE_CHANGED` comes back when the price moved. `APPROVAL_REQUIRED` on `rental.cancel` carries `proposal_id`.
4. **DB:** the server owns reservations, deposits and price policies. The screens read policies (`GET /v1/pricing/policies`), deposit balances (`GET /v1/rentals/{id}/deposit`) and the pending cancellation (`GET /v1/rentals/{id}/cancellation`) online because none of them is synced.
5. **Outbox:** none from the screens.

Cancel: `rental.cancel`. If the org needs approval, the page keeps `proposal_id` in memory (and reads it again from `GET /v1/rentals/{id}/cancellation` after a reload), shows a pending notice, and `rental.cancel.approve` runs. A sole owner who is refused with `solo_eligible` gets a dialog for a reason (10 to 200 characters) and a confirm box.

Money: `money-panel.tsx` reads the rental's money online (`useRentalMoney`) and never caches it (RF-043). Each form sends one online-only command through `useMoneyAction`. The `command_id` and the payload are stored before the command is sent and kept until the server answers, so pressing the button again cannot record the payment twice, even if the user left the page while the request was hanging. If a new form is opened while an attempt has no answer, `earlier-attempt-dialog.tsx` asks whether to try the same entry again (same id, same payload) or record a new one (new id). It names the rental, method, reference and date, because the attempt may have been made on another of the customer's rentals. Choosing "new" keeps the old attempt until the new entry is recorded or is itself left unanswered, so cancelling loses nothing. Only the user can tell two equal cash payments apart (RF-052). The customer statement and the rental's money panel share this memory per customer, so a payment left unanswered on one is asked about on the other. After a refusal the next attempt gets a new id. One exception: when a repeated send is refused as a whole request (400, 403, 413 or 422, see [sdk-commands-and-sync.md](sdk-commands-and-sync.md)), that is no answer about the earlier send, so the attempt and its id are kept and the user is asked to check the entries or the drafts. Every other form follows the same rule (`readSend` in `app/command-attempt.ts`), with its own words for Create PDF and for a charge decision. The stored attempts are in memory, so a page reload loses them; after a reload, check the entries before recording again. The server's rules are in [rental-finance.md](rental-finance.md). An answer acts only on the form that sent it: if another form was opened in the meantime, the late answer reads the figures again and shows its message, and the newer form stays open. While an attempt is still being sent, the page says so and keeps listening, also after the question was cancelled or the page was left and opened again; when the answer comes, it says what happened and reads the figures again. If the answer to the attempt the question is about arrives while the question is open, the question closes and the page says what happened: saved, or why it was refused. Pending and error text belong to the form that sent the command; while another entry from the same page is still being sent, a newer form says so and cannot be sent. When the payment form, the charge form or the question closes, the keyboard focus goes back to the button that opened it, or to the message after a save.

Late answers: a payment or charge refused with no form open is named on the page with its amount, "was not recorded", and then the reason. If it was for another rental of the customer, that rental is named too. When the server refuses a changed entry because an earlier attempt under the same id was carried out, the page never says "not recorded": it says the earlier attempt may be recorded (CMD-010). A reversal whose form was closed is answered on the page in the same way, and each of its lines names the amount. If the same entry's reverse dialog is open again when a refusal or a lost answer arrives, only the dialog says it. Copy that only makes sense inside a form has its own late wording (`app/finance/late-answer.ts`). A refused draft says "The draft invoice was not created", with the same exception. The page keeps one message for payments, one for charges and one for each reversed entry, so one answer does not replace another; opening a form clears them. If a send ends with no answer, the page reads the figures again (for a draft, the drafts list), because the entry may have been recorded. When a payment and a charge are both waiting, each line names its type. The transport gives up after 60 seconds and counts that as no answer (see [sdk-commands-and-sync.md](sdk-commands-and-sync.md)).

Charge review: `charge-review.tsx` is one component with two frames. The Review button in the Money section and on `/actions/approvals` opens it as a sheet over the page; `/finance/charges/{id}` shows it as a page. The server decides who may approve: a proposer cannot, unless they are the only person who can, and then a reason is required. After no answer, or a refused repeat, the charge is read again, because the decision may be saved. After a decision on the page, the user goes to the rental's Money section. The message travels in browser history, not in the URL, so a copied link never claims a decision. It is removed from history once shown, so a reload does not repeat it. If the user closes the review or leaves the page before the server answers, the late answer only refreshes the figures: it does not close another review, show a message or move the user. When only one of the two lists on `/actions/approvals` can be read, the page shows the error and still lists the other.

Receivables and statement: `/finance` lists who owes money and `/finance/customers/{id}` shows one customer's entries with a running balance. Search, page and dates live in the URL; the search waits 250 ms after the last letter before it asks the server. Estimates and deposits are shown apart and are never part of the due. The payment and reverse forms are the same ones as on the rental page, but here they act on the whole customer. The statement says "not found" only when the server says so (or the sign-in is not accepted and this device has no such customer); a customer that has not synced yet still shows the server's figures and name. If sync says connected but the money server cannot be reached, both screens say the figures need a connection and offer a retry; so do the drafts list, the draft dialog and the draft page. The retry on the rental's Money section also reads the drafts again.

Draft invoices: "New draft invoice" sits on the rental's Money section and on the customer statement, with the drafts already made listed under it (`invoice-section.tsx`). A draft is like a photo of the bill on one day. If the dialog is closed before the server answers, New draft invoice stays disabled with its reason until the answer is in, also after leaving the page and coming back, so a second draft cannot be started by accident. The answer does not move the user: the section reads the list again and says which draft was made, or why none was. Each listed total is labelled "Total (no tax)" (RF-064). In the dialog, a proposal left on a cancelled rental says it cannot be billed and is not counted as an estimate.

1. **Pick.** The dialog lists billed charges to tick. Estimates and proposals are listed apart under "Not included" and can never be ticked (RF-044). A customer-wide dialog reads the whole statement; a rental dialog uses the rental's money.
2. **Create.** `invoice.createDraft` sends only the charge ids. The server takes the number and the amounts, and leaves out a ticked charge that is no longer billed; the new page says so.
3. **Page.** `/finance/invoices/{id}` shows the stored snapshot, read with `useInvoice`. Every draft screen carries the marker "DRAFT, not a tax invoice" (RF-055).
4. **PDF.** `invoice.renderPdf` only asks. The worker makes the file, so the page reads the draft again after 2, 4, 8, 15 and 30 seconds, then offers "Check again" (`use-pdf-wait.ts`, RF-047).
5. **Download.** `useInvoiceDownload` asks for a link on the click, because the link lives two minutes. The invoice link is signed as an attachment named after the draft number, so the browser saves the file and the app stays open; contract and evidence links still open in the browser.

Operations can draft for one rental only; the owner can also draft for a whole customer (RF-051). The server's side is in [rental-finance.md](rental-finance.md#7-draft-invoices).

## 4. Where the data lives

| Table | What it holds | RLS policy | Append-only? |
|---|---|---|---|
| `rental`, `rental_line`, `reservation` (replica) | what the list and detail read | sync rules by org | no |
| `finance.invoice_draft`, its lines and `finance.invoice_document` | the snapshot and its PDF, read online only | `tenant_isolation` | yes |
| `finance.price_policy` | rates; a change supersedes the old window | `tenant_isolation` | yes (superseded, never edited) |
| `deposits.*` | held, released and adjusted amounts | `tenant_isolation` | yes |

## 5. Known failure modes

| Symptom | Likely cause | Where to look | Log fields |
|---|---|---|---|
| "This rental is not on this device" right after Reserve | the replica row has not arrived; the page waits 4 seconds before saying it | `useArrivalGrace` in `rental-detail.tsx` | `command_id` |
| Reserve button stays off | no price (no rate set for the model and basis) | rates screen, `rf.error.noPolicy` | `request_id` |
| The pending cancel notice is missing after a reload | the cancellation read failed or the role holds neither `rental.cancel` nor `rental.cancel.approve` | `useRentalCancellation` in `CancelSection` | `proposal_id` |
| Deposit buttons grey with "needs connection" | deposit commands are online-only (CMD-005) | `useOnlineGate` in `use-command-gate.ts` | `command_id` |
| A draft is left after a conflict | drafts are cancelled only after a later successful reserve; leaving the wizard before that keeps them (harmless, nothing is held) | `submitReserve` in `new-rental-wizard.tsx` | `rental_id` |
| Operations sees the 403 page on `/settings/rates` | the owner's "Operations can set rates" switch is off (WSP-064); the setting is read from `operations_can_set_rates` on the synced `organization` row | `useRatesAccess` in `slice2-hooks.ts` | `org_id` |
| "The last attempt got no answer" after a payment or charge | the command may or may not be saved; retrying in the open form reuses its `command_id`, and opening the form again asks "Was this already recorded?" | `use-money-action.ts` | `command_id` |
| A late fee is refused although the form showed none on the unit | someone else added a late fee after this form's figures were read; the refusal names it and the form now asks for a reason | `charge-dialog.tsx` | `charge_id` |
| Record payment or Propose charge grey with "The figures could not be read" | the last read of the rental's money failed, so a form would open on old figures; press Try again | `money-panel.tsx` | `request_id` |
| Money buttons grey with "needs connection" | money commands are online-only (RF-054) | `useOnlineGate` in `use-command-gate.ts` | `command_id` |
| Approve is grey with "You proposed this" | another person must approve; `solo_eligible` is false because someone else can | `charge-review.tsx`, `GET /v1/finance/charges/{id}` | `command_id` |
| The review shows only an ID for a discrepancy or finding | no read returns its details yet (known gap in the slice 3 plan) | `charge-review.tsx` | n/a |
| A cash payment is on the statement twice | it got no answer on one screen and was entered again on the other; each screen has its own `command_id` and cash has no reference to compare. Reverse one of them | `use-money-action.ts`, `finance.ledger_entry` | `command_id` |
| A slow answer closed a form the user had opened since | an answer acted on whatever form was open (fixed) | `openedForm` in `money-panel.tsx` and `$customerId.tsx`, `mounted` in `invoice-dialog.tsx`, `useMoneyAnswer` for the question and the drafts section | `command_id` |
| A late refusal did not say which entry it was, or asked the user to confirm or close something that was not open | the page showed the form's own error copy (fixed) | `late-answer.ts`, `invoice-failure.ts` | `command_id` |
| Only one of two late answers was on the page | each answer replaced the whole message list (fixed) | `Notices` in `late-answer.ts` | `command_id` |
| A refusal of one reversal was replaced by "Reversed" from another | the reversals shared one message (fixed) | `NoticeSlot` in `late-answer.ts` | `command_id` |
| A retry was refused with 403 by a proxy, and the next entry got a new id | the refusal was read as an answer to the earlier attempt (fixed) | `wholeRequest` in `client.ts`, `refused-repeat` in `command-attempt.ts` | `command_id` |
| The page said "check the entries" but still showed the old entries | a send with no answer did not read the figures again (fixed) | the third argument of `useMoneyAnswer` | `command_id` |
| Money buttons stayed busy for a long time | a request hung; the transport had no time limit (fixed, 60 seconds) | `packages/sdk/src/core/http.ts` | `command_id` |
| The statement said "not found" for a real customer | the page asked the synced copy, which did not have the customer yet (fixed) | `$customerId.tsx` | `customer_id` |
| "Money figures need a connection" while sync says connected | the API cannot be reached; press Try again | `$customerId.tsx`, `finance/index.tsx` | `request_id` |
| "The PDF is taking longer than usual" | the worker is not running or the render job failed | worker logs, `apps/worker/src/invoice/`, the `invoice.pdf.render` outbox row | `invoice_id`, `command_id` |
| "Create the PDF first" although Create PDF was pressed, after leaving the page and coming back | the wait is kept only while the page is open; pressing Create PDF again is safe and starts the wait again | `use-pdf-wait.ts` | `invoice_id` |
| "The file could not be downloaded" | the link read failed: no connection, or the file row is missing | `GET /v1/finance/invoices/{id}/pdf` | `request_id` |
| A ticked charge is not on the new draft | it was reversed between opening the dialog and creating; the server left it out | `excluded_charge_ids` in the `invoice.createDraft` result | `command_id` |
| Two drafts hold the same charge | allowed: drafts do not bill anything (RF-OQ-11). After "no answer", the page asks the user to check the list first | `finance.invoice_draft` | `command_id` |
| A name prints with missing letters in the PDF | the worker bundles Latin and Devanagari fonts only (slice 3 plan §5) | `apps/worker/src/invoice/` | `invoice_id` |

## 6. How to debug it locally

```sh
pnpm --filter @gearlivo/web exec vitest run test/rentals.test.tsx test/money.test.tsx test/charge-review.test.tsx test/receivables.test.tsx test/invoices.test.tsx
pnpm --filter @gearlivo/e2e-web-tests exec playwright test specs/gp-s01-s05-rentals.e2e.ts
```

## 7. Official docs used

| Library / standard | Version | Link | Key facts used |
|---|---|---|---|
| TanStack Router | 1.171.0 | https://tanstack.com/router/latest/docs/framework/react/api/router/useBlockerHook | `useBlocker` with `withResolver` gives `status`, `proceed`, `reset`. **[unverified this session: read from `leave-guard.tsx`]** |

## 8. Decisions and gaps

- **Rates gate (RF-063, RF-065).** `can()` reads `orgSettings.operationsCanSetRates`. The setting is a column of `identity.organization`; the `org_state` sync stream (owner, operations, warehouse) now selects it, `useRatesAccess` feeds it to `can()`, and the route waits for the row before it decides. The owner's switch sends `org.settings.update` with `operationsCanSetRates`. There is no Switch primitive in `ui-web`, so the switch is a Checkbox with `role="switch"`. The Settings sidebar group is gated by `org.settings.manage`, so operations reaches Rates by link or URL only.
- **Rate basis (GP-082).** The wizard offers daily and weekly. A `monthly` rate needs the contract to accept `monthly` in `rental.createDraft`, which it does not yet; the wizard has no monthly path until GP-082 lands.
- **One recipient per rental (GP-069).** The wizard gives every laptop the one recipient picked in step 1. Per-laptop recipient assignment is deferred.
- **GST label (RF-064).** The preview carries no tax status, so the review total keeps the fixed label of `rf.preview.total` ("Total (excl. GST)"). A status read from the preview waits for the contract to carry one.
- **One-day rentals.** `end_on >= start_on` is valid; only an end before the start is refused, in the wizard and in `DateRangePicker`.
- **Draft invoices (RF-S10), not built.** No language picker: only `en-IN` has approved legal text (RF-OQ-08), so the page says the PDF is in English. No "Edit template": the template screen is v1.x (RF-049). No pre-ticked billing period and no period dates on lines: monthly billing is not built (RF-044, Wave 7).
