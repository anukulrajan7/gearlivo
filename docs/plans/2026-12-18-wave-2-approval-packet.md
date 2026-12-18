# Wave 2 approval packet

- **Date:** 2026-12-18
- **Status:** Working document for the founder. It is not a spec and changes no status. Only the founder approves specs and accepts ADRs. **Decided 2026-12-18:** the founder approved all specs; every checklist item in §1, the 81 default rows and amendments A1 to A5 are accepted (PLAN.md H-38).
- **Written from:** `main` at `211ea05` (slice 1 web and server merged, PRs #3 to #17). Android is parked.
- **Inputs read:** the six spec files below (header, §2.1, §4, §5, §6.1, §8, §9), [README](../specs/README.md), [PLAN](../specs/PLAN.md) §5, [REVIEW-GUIDE](../specs/REVIEW-GUIDE.md) §2, [OPEN-QUESTIONS](../specs/OPEN-QUESTIONS.md), [launch-scope](../strategy/launch-scope.md) §7.1, [WAVE-7-DECISIONS](../strategy/WAVE-7-DECISIONS.md), [PRD](../product/PRD.md) §5.1 and §5.2, [scope-and-guardrails](../product/scope-and-guardrails.md) §2, every ADR status line, `apps/api/src/pipeline/*` and `packages/db/migrations/*`.

## 1. One-page summary

### What approving wave 2 unlocks

The **rental golden path, end to end, on the web**:

```
customer + recipients -> new rental (price preview) -> reserve (no double booking)
  -> deposit -> "Hand over" at the counter (scan, accessories, photos, signature or link)
  -> due list -> "Receive return" at the counter -> inspection -> "Mark ready" -> deposit release
```

Every step is an online-only command with a `command_id`. Custody and money are append-only. Field staff can run the counter handover in a phone browser while online (GP-OQ-17), until the Android app returns.

### What stays out of wave 2

| Out | Why | When |
|---|---|---|
| The Android field app screens (GP-S07, GP-S08, GP-S13, SA-S01, CUR-S09/S10) and the offline handover | Android is parked (founder, 2026-12-17) | After slice 2, see §3 item 7 |
| Monthly rate basis (RBS-S06, GP-082, the monthly half of RF-016 and RF-018) | recurring-billing-and-swaps is still Draft | Wave 3, first item (monthly is in M1, launch-scope §7.1) |
| REPAIR, REPLACE and EXTEND effects, the public QR report page | service-and-replacement, extensions and vendors are wave 3 | Wave 3 |
| Video, resumable upload, all AI checks (EVD v1.x rows, every AIC row) | ADR-0013 and ADR-0014 stay Proposed; launch-scope §7.1 defers them | v1.x |
| Production email sending | notifications is Draft; slice 2 writes notices to the outbox and uses the dev mail sink (as invites do today) | Wave 3, before launch |
| Recipient device page and every link purpose except `handover_ack` | launch-scope §7.1, LNK v1.x rows | v1.x |

### Status changes requested (copy and paste)

```
Wave 2 approval, 2026-12-18

Specs:
- [x] customers: Draft -> Approved
- [x] secure-links: Draft -> Approved
- [x] smart-actions: Draft -> Approved
- [x] rental-golden-path: Draft -> Approved
- [x] evidence-video-ai: Draft -> Approved for its v1 subset only
      (the v1.x rows, EVD-006/007/008/014/022/025/026/027 and AIC-001..021,
      stay unbuildable until ADR-0013 and ADR-0014 are Accepted)
- [x] rental-finance: Draft -> Approved (needed by the golden path for price
      policies, pricing.preview, the price snapshot and the ledger)

ADRs:
- [x] ADR-0001 reservation concurrency: Proposed -> Accepted
      (review answered in the ADR, section "Review 2026-12-18")
- [x] ADR-0013 and ADR-0014: no change (stay Proposed; they gate v1.x only)

Open questions:
- [x] Accept every row marked "Proposed default 2026-12-18" in the six specs'
      section 8.1 tables, plus SHL-OQ-12 (app-shell 8.1) and DS-OQ-19
      (OPEN-QUESTIONS.md), unless I write a different decision there (81 rows)

Small spec amendments (say yes or no to each; none blocks approval):
- [x] A1 GP-007: with "Cancel after reserve" on, rental.cancel of a reserved
      rental becomes a pending cancellation approved by rental.cancel.approve
      (thin alias of the shared approval function) (GP-OQ-08)
- [x] A2 GP: add deposit.adjust.reject (online-only, money, reason code)
      (GP-OQ-22)
- [x] A3 EVD-031: allow web photo capture in the web inspection GP-S09 too
- [x] A4 app-shell SHL-020/SHL-051: no "Unsynced changes" entry on the web
      in v1 (CMD section 6.1 wins)
- [x] A5 workspace-and-team: member.acceptInvite also accepts an inviteId when
      the signed-in verified email equals the invite email
```

Not requested now: service-and-replacement, recurring-billing-and-swaps, notifications, extensions and vendors stay Draft (wave 3).

## 2. Per spec

Readiness was checked with a throwaway script (not committed): it reads the §4 requirement tables and the §7 test tables and checks that every requirement is proven by a test and that every test proves a known requirement. There is no spec-check script in the repo (`scripts/` does not exist; H-20 allows one).

| Spec | Requirements (v1 / v1.x) | Tests | Orphans | Research note | ADRs it cites, and their status |
|---|---|---|---|---|---|
| customers | 49 (43 / 6) | 53 | 0 | yes, CLEAR | 0006, 0010, 0015, 0016: all Accepted (the header still says 0015 and 0016 are Proposed; stale) |
| secure-links | 55 (46 / 9) | 61 | 0 | yes, CLEAR | 0006, 0008, 0010: all Accepted |
| smart-actions | 73 (69 / 4) | 85 | 0 | yes, RESHAPE → CLEAR | 0004, 0006, 0010, 0015, 0016: all Accepted |
| rental-golden-path | 84 (82 / 2) | 103 | 0 | yes, CLEAR | **0001 Proposed (blocks)**, 0002, 0006, 0010 Accepted, 0013 Proposed (v1.x only), 0015, 0016 Accepted |
| evidence-video-ai | 53 (24 / 29) | 68 | 0 | yes, CLEAR | 0009, 0006, 0015, 0016 Accepted; **0013 and 0014 Proposed** (v1.x rows only) |
| rental-finance | 65 (64 / 1) | 82 | 0 | yes, CLEAR | 0004, 0006, 0009, 0016: all Accepted |
| service-and-replacement | 62 (32 / 30) | 68 | 0 | yes, RESHAPE → CLEAR | 0001, 0014, 0018 Proposed; not in wave 2 (§2.7) |

Each open question below is listed with the proposed default and a one-line reason. "Keep" means the spec's own default is kept. The same text is in each spec's new §8.1 table, marked "Proposed default 2026-12-18". Decided rows (Decision cell filled) are not repeated.

### 2.1 customers (CUR)

- **Status:** Draft. **Depends on:** commands-and-sync, design-system, app-shell, workspace-and-team (Approved); rental-golden-path (this packet).
- **Non-overlap:** CLEAR. Contacts are versioned records of one customer; the only email is the system OTP and notices (guardrails §2.2). No inbox, no thread.
- **Web vs mobile:** everything in v1 is web (CUR-S01…S08). The mobile read-only screens CUR-S09/S10 are v1.x (CUR-OQ-12, decided). Nothing waits for Android.
- **Watch:** CUR-OQ-11 (decided) keeps changed-email OTP in v1, so `contact.verify` sends email in slice 2. It goes through the outbox to the dev mail sink until notifications is Approved.

| OQ | Proposed default 2026-12-18 | Reason |
|---|---|---|
| CUR-OQ-01 | Keep: no verification needed to reserve; notices are held and flagged until verified (CUR-020) | Reserving must not wait on a customer's inbox, and no mail goes to an unverified address |
| CUR-OQ-02 | Keep: operations may change contacts, with audit and the notice to the old address (CUR-022) | Operations takes these calls every day; the old-address notice is the control |
| CUR-OQ-03 | Keep: 24 hours, then `expired` | A short window limits a redirect attempt and matches the OTP pattern |
| CUR-OQ-05 | Keep: no customer-level balance for operations in v1 | The balance needs full-ledger `finance.read`; operations see rental-level amounts |
| CUR-OQ-06 | Keep: no archive in v1; filter "has active devices" | Archiving adds a state; a filter is enough for small fleets |
| CUR-OQ-07 | Keep: pseudonymise the signer name too; the signature image follows evidence retention | Same personal-data rule as contacts; the custody fact stays |
| CUR-OQ-08 | Keep: no owner approval on contact changes | The old-address notice and audit are the control; an approval would block urgent fixes |
| CUR-OQ-09 | Keep: out of scope; moving a device between recipients is a COLLECT then a DELIVER | Keeps every custody change a movement (PRD §5.1 #3) |
| CUR-OQ-10 | Keep: email OTP only until DLT is registered | No SMS without DLT; the phone method is decided with rental-messaging later |

### 2.2 secure-links (LNK)

- **Status:** Draft. **Depends on:** commands-and-sync, design-system, app-shell, workspace-and-team (Approved).
- **Non-overlap:** CLEAR. A link is a capability for one record and one purpose (guardrails §2.2, ADR-0006). No portal, no conversation; sharing is one-way through the share sheet (H-33 #4).
- **Web vs mobile:** the link pages (L) and the issue and revoke panel (W) are web. Slice 2 builds one purpose, `handover_ack` (launch-scope §7.1, H-34 #2), plus the shared mechanism and the OTP step-up (LNK-OQ-12, decided). `preference_opt_out` comes with notifications. The recipient device page and the other purposes are v1.x.

| OQ | Proposed default 2026-12-18 | Reason |
|---|---|---|
| LNK-OQ-01 | Keep: `replaceState` to `/l`, token kept in tab `sessionStorage` | Keeps the token out of screenshots and history; single-purpose links gain little from bookmarks |
| LNK-OQ-02 | Keep: device page always asks for a code; 7-day expiry; unlimited uses (v1.x page) | That page shows more data than an acknowledgement, so it needs the step-up |
| LNK-OQ-03 | Keep: no; warehouse uses the on-device signature | Matches Appendix A; issuing a link is an online command with customer data |
| LNK-OQ-04 | Keep: 3 distinct client networks within 24 hours | Catches a forward without flagging a normal Wi-Fi to mobile switch |
| LNK-OQ-05 | Keep: 14 days, at most 5 per device (v1.x page) | Enough to see a recent request without becoming a history feed |
| LNK-OQ-06 | Keep: `a•••@•••.in` | Shows enough to recognise the address, not enough to harvest it |
| LNK-OQ-07 | Keep: yes, a brand-new customer uses the on-device signature | First-contact verification can lag the first delivery; the signature is equal evidence (GP-047) |
| LNK-OQ-08 | Keep: no revoke of non-OTP links on an email change | Grants follow the new contact (LNK-018, LNK-021); non-OTP links show purpose-limited data only |
| LNK-OQ-10 | Keep: encrypted in the outbox, redacted after send | ADR-0010: no email on the request path. Reuse the same pattern to close the raw invite token item (NTF-016) |
| LNK-OQ-11 | Keep: 30 days maximum | Long enough for a slow customer, short enough that old links die |

### 2.3 smart-actions (SA)

- **Status:** Draft. **Depends on:** commands-and-sync, design-system, app-shell, workspace-and-team (Approved); rental-golden-path, evidence-video-ai (this packet).
- **Non-overlap (the risky one): CLEAR, and it stays inside guardrails §2.2.** Checked in the text:

| Guardrail §2.1 ban | How smart-actions stays out |
|---|---|
| Generic task or to-do | Seven fixed types in code (Appendix C). A DB check rejects an action with neither `asset_id` nor `rental_id` (SA-015). No title, no description, no "New" button (SA-016, SA-047) |
| Free-form assign anything | The assignee must be an active member whose role can run that type (SA-034). No standalone assignment |
| Board, kanban | `DataTable` only, no drag-to-change-state anywhere (SA-048) |
| Comment thread | One note of at most 500 characters on your own event; no replies, mentions, reactions or notifications (SA-043, SA-044) |
| SLA engine | Due time is one timestamp; overdue is a computed label; no timers or escalation (SA-038, SA-055) |
| Workflow builder | Fixed approval points from WSP-023, one decision, separation of duties (SA-022, SA-025) |

  The packet adds one build rule: slice 2 enables only the four golden-path types (DELIVER, COLLECT, RETURN, INSPECT). REPAIR, REPLACE and EXTEND stay off until their effect owners (service-and-replacement, extensions, vendors) are Approved, so no action exists whose effect nobody owns.
- **Web vs mobile:** web has the Actions table, detail, propose, assign and notes (SA-S02…S09). "My jobs" in Today (SA-S01, SA-069) is mobile and waits for Android. The web "Open step" goes to GP-S12, GP-S14 or GP-S09 (SA-072), so the golden path runs fully on web.

| OQ | Proposed default 2026-12-18 | Reason |
|---|---|---|
| SA-OQ-02 | Keep: in-house REPAIR needs no `verified`; vendor REPAIR always does | A passing inspection is already required before the unit is available (GP-027) |
| SA-OQ-04 | Keep: no amount limit for operations in v1 | WSP-023 has on/off and one threshold only; more is a policy engine |
| SA-OQ-05 | Keep: no automatic close; staff block with `awaiting_customer`; owner cancels only with no committed effect | An auto-close would hide a custody fact and turn due time into an SLA |
| SA-OQ-06 | Keep: reject the retire while a committed effect exists; otherwise cancel with `asset_retired` | Never loses a committed custody or money effect |
| SA-OQ-07 | Keep: a failed offline `action.start` creates no discrepancy | Start records no physical fact |
| SA-OQ-08 | Keep: mobile shows only "My jobs"; the team view is on web | The field app is a job runner (H-33 #7) |
| SA-OQ-09 | Keep: 500 characters | The guardrail cap that keeps notes from becoming comments (SA-043) |
| SA-OQ-10 | Keep: technicians report through the owning flow; operations proposes | Keeps proposals typed and with the role that owns them |

### 2.4 rental-golden-path (GP)

- **Status:** Draft. **Blocked by ADR-0001 (Proposed).** The header says "must be Accepted before approval". The review question is answered in the ADR (§2 of this packet's checklist).
- **Depends on:** commands-and-sync, workspace-and-team, asset-catalog, design-system, app-shell (Approved); customers, smart-actions, secure-links, evidence-video-ai, rental-finance (this packet). recurring-billing-and-swaps only for monthly lines (GP-082).
- **Non-overlap:** CLEAR. Every object is a rental, line, typed action, movement, ledger entry, discrepancy or inspection of one unit. The due list is computed at read time; nobody assigns, snoozes or comments on a row (GP-051).
- **Web vs mobile:**

| Step | Web path in slice 2 | Mobile path (waits for Android) |
|---|---|---|
| Draft, reserve, cancel | GP-S02, S03, S04, S05 (web only anyway, H-10) | none |
| Hand over | GP-S12 counter handover with webcam or file photos (GP-062…065, EVD-031); a warehouse user may run it in a phone browser while online (GP-OQ-17) | GP-S07 stepper, offline-capable |
| Acknowledge | On-device signature on GP-S12 (typed name first without touch, GP-OQ-18) or the `handover_ack` link GP-S10 | GP-S07 step 3 |
| Due list | GP-S06 | Due tab (read-only) |
| Return | GP-S14 counter return (no photos in v1, by spec) | GP-S08 |
| Inspect, mark ready | GP-S09 web (checks, grade, findings); photos only if amendment A3 is accepted | GP-S09 mobile wizard with guided photos |
| Deposits | GP-S11 panel; approval on web | GP-S13 approval sheet |

  Gap found: on the web-only path there are no "after" photos, because EVD-031 allows web capture only inside GP-S12 and GP-S14 captures none. A damage deduction then rests on checklist answers alone. Amendment A3 closes it with the same component.
- **Coupling to note:** GP-001, GP-007, GP-056 and GP-061 call rental-finance (price policy, `pricing.preview`, `preview_hash`, `postRentCharges`, `reverseRentCharges`). That is why rental-finance is in the checklist. GP-035 (contract PDF) needs the DS-060 engine (§3 item 4).

| OQ | Proposed default 2026-12-18 | Reason |
|---|---|---|
| GP-OQ-01 | Keep: 72 hours | Covers a weekend; shorter than the 30-day link maximum (LNK-OQ-11) |
| GP-OQ-02 | Keep: on-device signature by default, link as fallback | The person is usually present; the link covers absent recipients |
| GP-OQ-03 | Keep: equal split, editable before recording; the leftover paise go to the first line so the lines add up exactly | Integer paise (GP-002) cannot always split evenly |
| GP-OQ-04 | **Changed:** no cut-off hour in v1. The end date is inclusive (RF-OQ-01), so any return on the end date is on time; a later return is late by whole periods (RF-013). A cut-off hour becomes an org setting in v1.x | One rule, matching the reservation range of ADR-0001; no hour logic until hourly rentals |
| GP-OQ-06 | Accept ADR-0001 as reviewed in its "Review 2026-12-18" section | The exclusion constraint was shown safe at `READ COMMITTED` on Postgres 17 |
| GP-OQ-07 | Keep: the first handover acknowledgement records acceptance of the terms | No extra pre-dispatch step; the terms version is pinned at reserve (GP-036) |
| GP-OQ-08 | Keep "yes", made concrete as amendment A1: with the point on, `rental.cancel` of a `reserved` rental returns `APPROVAL_REQUIRED` and creates a pending cancellation; `rental.cancel.approve` (thin alias of the shared approval function, like `rental.amendDates.approve`) executes it; the solo-owner rule applies (WSP-053) | The setting already shows on Settings > Approvals ("Cancel after reserve"); it must not be silently ignored |
| GP-OQ-09 | Keep: silent success, no discrepancy | Same facts twice is a retry, not a disagreement (PRD §5.1 #7) |
| GP-OQ-10 | Keep: operations waives online before the trip; warehouse sees "Needs operations to waive" | A waiver is a decision with a reason; it stays online |
| GP-OQ-11 | Keep: one platform terms template seeded in code, versioned by release | Per-org editing is CFG-02 (P1) |
| GP-OQ-13 | Keep: 100 units per action, tested at 20 | Above any v1 delivery size |
| GP-OQ-14 | Keep: contract PDF in English only in v1 | English app at launch (D-4, H-31) |
| GP-OQ-15 | Keep: no COLLECT creation on mobile | Creating is online and on web; the mobile Due tab is read-only |
| GP-OQ-17 | Keep: yes, a warehouse user may run GP-S12 for an assigned DELIVER, with the mobile limits (no waiver, no money) | This is the field path while Android is parked |
| GP-OQ-18 | Keep: typed name first when the device has no touch input | Drawing with a mouse is poor; both stay reachable (GP-047) |
| GP-OQ-19 | Keep: no video on the web in v1 | Video is v1.x everywhere (launch-scope §7.1) |
| GP-OQ-20 | Keep: `/open/action/:actionId` with the plain id | The link grants nothing; the server checks `can()` on every call |
| GP-OQ-21 | Keep: the mobile stepper does not remove a synced scan in v1 | Web has the removal (GP-078); mobile waits for field feedback |
| GP-OQ-22 | Add `deposit.adjust.reject` (amendment A2): online-only, gate class money, reason code required, `ConfirmDangerous`; any holder of `deposit.adjust.approve` may reject, and the proposer may withdraw their own; it appends a rejection record and never touches the ledger | Without it a wrong proposal can only sit pending forever on the deposit panel |
| GP-OQ-23 | Keep: no reason code on a scan removal | The removal record names actor, time and scan; it closes before custody moves |
| GP-OQ-24 | Keep: only `label unreadable` in v1 | GP-011 already fixes the list; each new value is a vocabulary change |

### 2.5 evidence-video-ai (EVD, AIC)

- **Status:** Draft. **Proposed approval: the v1 subset only.** v1 photos use one presigned PUT to R2 (EVD-005, amended 2026-12-01), which ADR-0009 (Accepted) covers. ADR-0013 (multipart) and ADR-0014 (AI) are needed only by the v1.x rows. The spec's "spikes before approval" apply to the v1.x half.
- **Depends on:** commands-and-sync, design-system, app-shell, workspace-and-team (Approved); secure-links (this packet).
- **Non-overlap:** CLEAR. Evidence attaches to typed rental operations; no messages or threads. AI only proposes findings (AIC-007), and AIC is v1.x.
- **Web vs mobile:** web gets photo capture by webcam or file inside GP-S12 (EVD-031), the evidence grid (EVD-S04) and, with A3, the web inspection. The guided camera session (EVD-032), the Uploads screen (EVD-S03), the storage preflight and the low-light hint are mobile.

| OQ | Proposed default 2026-12-18 | Reason |
|---|---|---|
| EVD-OQ-01 | Keep: 720p, decided with video in v1.x | No video in v1 |
| EVD-OQ-02 | v1: at most 12 photos per step, each at most 10 MB as declared (photos are scaled to 1600 px first, EVD-003, so real files are far smaller); the video limits wait for v1.x | Gives EVD-004 a concrete v1 limit without guessing video numbers |
| EVD-OQ-03 | Keep: 15 minutes | Long enough for one photo on a slow link; short enough to be useless if leaked |
| EVD-OQ-04 | Keep: 7 days | Clears abandoned uploads without racing a slow user |
| EVD-OQ-05 | Keep: a vendor sees only that action's before set (v1.x, vendor link) | Scoped to one action (PRD §5.1 #10) |
| EVD-OQ-07 | Set from data when Android resumes; nothing needed on the web in v1 | Only the mobile preview checks light; blur checks are AI (v1.x) |
| EVD-OQ-08 | Keep: false positives at most 5% on no-change pairs, `new_damage` recall at least 80% (v1.x gate) | ADR-0014 makes the false-positive rate the release gate |
| EVD-OQ-09 | Stays OPEN; decide after `spikes/ai-condition-compare/` | AI is v1.x; nothing in slice 2 needs a provider |
| EVD-OQ-10 | Keep: from `spikes/rn-multipart-upload/RESULT.md` (v1.x) | Multipart starts with video |
| EVD-OQ-11 | Keep: gallery import allowed, labelled "From gallery", capture time unverified. On the web the file picker is the same case: label "From file" | A web file has no trusted capture time either |
| EVD-OQ-12 | Keep (mobile only) | No storage preflight on the web |
| EVD-OQ-13 | Keep: off, with a prompt on the first video (v1.x) | Only video is big enough to matter |
| EVD-OQ-14 | Keep: 200 pipeline runs per month, owner editable (v1.x) | Caps AI cost per org |
| EVD-OQ-15 | Keep: a decided finding is not reopened; a new discrepancy corrects it | Append-only decisions |
| EVD-OQ-16 | Keep: 10 seconds per file | Tune in assistive-tech testing |
| EVD-OQ-17 | Keep: MP4, MOV, JPEG, HEIC; confirm in the browser notes of the multipart spike (v1.x) | Vendor link is v1.x |
| EVD-OQ-18 | Keep: 10 s per photo, 45 s per video, 20 s per unit, shown as "About" | Honest estimate; tune with field data |
| EVD-OQ-19 | Keep: no resume after a reload; a photo is retried whole | A photo is one small PUT |
| EVD-OQ-20 | Keep: the walkaround cap and 720p stay open with video (v1.x) | The "Tap the label" part is already applied (EVD-032) |
| EVD-OQ-21 | Keep "not applied": decided AI findings stay in the AI panel under "Reviewed" | The AI origin of a finding must stay visible (AI never commits) |

### 2.6 rental-finance (RF), companion for the golden path

- **Status:** Draft (wave 3 in the README). It is in this packet because GP cannot price, reserve or cancel without it. Slice 2 builds only its core: RF-001…011, RF-015…019, RF-056 for daily and weekly lines. Charges, payments, statements and draft invoices follow in slice 3.
- **ADRs:** 0004, 0006, 0009, 0016, all Accepted. RF-003 uses the same `btree_gist` exclusion mechanism as ADR-0001, for price-policy windows.
- **Non-overlap:** CLEAR (not accounting; no chart of accounts, no gateway).
- **Web vs mobile:** every money command is web (RF-054). Mobile is owner read-only and waits for Android.

| OQ | Proposed default 2026-12-18 | Reason |
|---|---|---|
| RF-OQ-01 | Keep: inclusive, 1–3 Nov = 3 days | How operators say it; it also fixes the ADR-0001 range as `[start, end + 1)` |
| RF-OQ-02 | Keep: the expected deposit lives on the price policy; `deposit.record` records the actual amount | One source; GP-001 shows it |
| RF-OQ-03 | Keep: extensions use the locked snapshot rate | A policy change never reprices a running rental |
| RF-OQ-04 | Keep: "charges and fees" on, threshold ₹2,000, unless the default approval policy says otherwise | Small late fees post under policy; big ones need a second person |
| RF-OQ-05 | Keep: no grace period in v1; `grace_given` lowers a proposal | One less setting; staff keep discretion |
| RF-OQ-07 | Keep: credit stays in the balance; refunds happen outside the app | No money leaves through Gearlivo (D-12) |
| RF-OQ-08 | English only in v1 (D-4); human translation before each locale ships | No Indian-language money text at launch |
| RF-OQ-09 | Keep: customer level, with a billing-contact override | Most customers have one language |
| RF-OQ-10 | Keep: no; below the threshold the policy posts it | No approval is needed below the line |
| RF-OQ-11 | Keep: yes for drafts; the single-use rule is for tax invoices only (PTI-019) | Drafts are non-binding |
| RF-OQ-12 | Keep: no limit back, warning beyond 90 days, never in the future | Operators enter late; the warning catches typos |

### 2.7 service-and-replacement (SVC): not needed for wave 2

The golden path does not need it. A failed inspection keeps the unit in `inspection` (GP-028). Staff fix it, record a new inspection, and "Mark ready" works once the latest inspection passes (GP-027). "Start repair" on GP-S09 is hidden until SVC ships. GP-057, GP-058 and GP-059 are hooks for SVC: the `swap_id` column and the replacement-line function can wait, and the GP-059 blocker is always empty while no REPAIR or REPLACE type is enabled. SVC also depends on ADR-0018 (Proposed). Its 10 open questions are left for the wave 3 packet.

## 3. Founder rulings still pending from slice 1

| # | Item | Where | Recommended default | Reason |
|---|---|---|---|---|
| 1 | **DS-OQ-19** axe `aria-hidden-focus` on open Radix `Select` and `DropdownMenu` | OPEN-QUESTIONS.md; `apps/workbench/gates/axe-allowlist.json` | (a) keep the two allowlist entries with the stale check, so the gate fails when upstream fixes it | Focus is trapped in the popup, so no user can reach the trigger; `modal={false}` would lose the focus trap |
| 2 | **SHL-OQ-12** for web `/q/:code` | app-shell §8 | Signed-in staff with `asset.read` go to `/assets/:assetId` (CAT-S02). Anyone else sees the neutral page "Nothing to show for this label" (SVC-003 text) with a quiet "Staff sign in" that continues to the unit (SHL-008). Mobile keeps the unit card (plan §7 point 7) | Web has the asset detail; the public report page (SRV-01) is v1.x, so a stranger sees nothing |
| 3 | **`/unsynced` on web** (SHL-020, SHL-051 vs CMD §6.1 "web has no outbox in P0") | app-shell (Approved) | Amendment A4: drop "Unsynced changes" from the web user menu in v1; the web never queues (GP-064), and Uploads is a mobile screen | Approved CMD text wins; slice 1 already ships it this way (plan §7 point 8) |
| 4 | **DS-060 PDF engine** | CAT-S06 labels; also **GP-035 contract PDF** (slice 2) | HTML printed by headless Chromium in the worker, with the subset Noto fonts embedded and network blocked during render; prove it with the DST-080 fixtures in `spikes/pdf-shaping/`, then record a small ADR (ADR-0016 already asks for it) | Chromium shapes Indic scripts; a non-shaping PDF library is banned by DS-060. This now blocks the golden path too |
| 5 | **Invite accept without the raw token** (web join cards on `/workspace/new` are information only) | workspace-and-team WSP-056 | Amendment A5: `member.acceptInvite` takes `inviteId` as an alternative to `token`, allowed only when the signed-in verified email equals the invite email | The email OTP sign-in already proves the mailbox, which is all the token proves; the cards then work as WSP-056 says |
| 6 | **Linux visual baselines** | `apps/workbench/README.md` | Generate the `-linux` set once in the Playwright Docker image and commit it; CI uses it; the `-darwin` set stays for local runs | Font rendering differs per OS; one image gives a stable CI set |
| 7 | **Android timing** | memory and plan status block | Start T8 (op-sqlite + SQLCipher) as soon as slice 2 server is merged, then T12/T13 and the mobile half of the golden path (GP-S07, S08, S13) as slice 3 mobile | The handover is the first real offline command; SQLCipher is the biggest unknown (CMD-030); the launch go/no-go needs the duplicate offline handover test on a device |

Other older open items (approval-policy defaults, `identity.session.ip_address`, canonical JSON form, the raw invite token in the outbox, queue #108 gate classes, WSP-OQ-03, CMD-OQ-09, VPS sizing) are not in scope here. The raw invite token item is solved by the LNK-OQ-10 pattern.

## 4. Dependency order and slice 2 build plan (outline)

```
ADR-0001 accepted ─┐
spike pdf-shaping ─┤          (server)                                        (web)
spike storage-put ─┤
                   ▼
T0 schemas + worker ──► W1: customers · pricing+ledger · links · evidence · actions
                         ──► W2: reservations ──► handover ──► return+inspection ──► deposits
                                                   contract PDF · notices · sync streams
                                                              ──► W3 sdk + ui-web ──► W4 screens ──► W5 proof
```

Rules as in [slice-1-client §3](2026-12-12-slice-1-client.md#3-rules-for-every-task): tests first, named `"<ID>: …"`; every write through `defineCommand` in the CMD-008 order; no screen for a requirement that is not listed. **Security code** (needs founder review): every migration with RLS, every sync stream (with a leak test per role), the link token path. **Money and custody** commands are append-only: no `UPDATE` or `DELETE` grant on ledger or movement tables, corrections are reversals.

Size: S = under a day of agent work, M = one to two days, L = three or more.

### Wave 0 (one agent, runs first)

| Task | Content | Size |
|---|---|---|
| S2-T0 | Migrations: `btree_gist` (verified: a trusted extension, installable by the non-superuser `migrator`); schemas for customers, rentals, actions, finance, links and evidence, each table with `org_id`, `ENABLE` + `FORCE ROW LEVEL SECURITY` and its policy in the same migration. `apps/worker` skeleton: pg-boss on a direct connection, the outbox relay (ADR-0010), idempotent job keys | L |

### Wave 1 server (parallel)

| Task | Requirement IDs | Notes | Size |
|---|---|---|---|
| S2-T1 customers | CUR v1 rows (CUR-001…040, 044, 048, 049; not the v1.x rows 041…043, 045…047) | Contact versions insert-only; `contact.verify` email via the outbox | M |
| S2-T2 pricing and ledger core | RF-001…011, RF-015…019, RF-056 (daily and weekly) | Policy windows by exclusion constraint (RF-003); ledger `bigint` paise, `UPDATE`/`DELETE` revoked (RF-017); `pricing.preview` read. **Money** | L |
| S2-T3 secure-links mechanism | every LNK row tagged v1 (all except the v1.x rows LNK-006, 027, 039…044, 052) | Token hash only; encrypted token in the outbox (LNK-OQ-10); Valkey rate limits (ADR-0008). **Security** | M |
| S2-T4 evidence v1 | EVD v1 server rows: EVD-004, 005, 009…013, 015…017 | One presigned PUT, hash check in the worker, presigned GET, immutable after `stored`. Needs the storage spike | M |
| S2-T5 smart-actions core | SA v1 rows for the four golden-path types: lifecycle, Appendix B transitions held in the DB too, SA-015 check, timeline, notes (SA-073 online) | REPAIR, REPLACE, EXTEND disabled | L |

### Wave 2 server (mostly in order)

| Task | Requirement IDs | Notes | Size |
|---|---|---|---|
| S2-T6 reservations | GP-001…008, 038…042, 056, 061; RF-016, RF-018 (daily, weekly); CAT-019, CAT-021; A1 if accepted | ADR-0001: `EXCLUDE … WHERE status IN ('held','active')`, `[start, end + 1)`, inserts sorted by unit id, SAVEPOINT + `23P01` → `409 RESERVATION_CONFLICT` with alternatives. Two-connection race test (§5.2 #1). **Custody-adjacent** | L |
| S2-T7 handover and custody | GP-009…019, 043, 045, 049, 062…065, 073, 074, 078, 080 | Reuses `catalog.movement` and the CAT-018 transition function; one movement per line (§5.2 #2 at command level). **Custody** | L |
| S2-T8 return and inspection | GP-020…028, 051, 054, 059, 071, 072, 081 | Discrepancies typed; due list computed at read time | M |
| S2-T9 deposits | GP-029…033, 055, 079; A2 if accepted | Serialised per rental (GP-032); refund repeated test (§5.2 #10). **Money** | M |
| S2-T10 contract PDF | GP-035…037 | Needs the DS-060 ruling and spike; renders in the worker | M |
| S2-T11 notices | GP-034 | Three fixed notice types into the outbox; dev mail sink | S |
| S2-T12 sync streams | New streams for customers, recipients, rentals, lines, actions, movements, evidence metadata, link list (never tokens) | Per-role leak tests (warehouse sees no money, technician only assigned INSPECT). Ledger reads stay online (RF-043). **Security** | M |

### Wave 3 web foundation (parallel, after the server contracts exist)

| Task | Content | Size |
|---|---|---|
| S2-T13 ui-web composites | `ScanField` continuous, `AssetCard` selectable, `PriceBreakdown`, `WizardSteps`, `AccessoryChecklist` (handover, return), `SignaturePad`, `EvidenceCapture` web, `ApprovalBanner`, `DiscrepancyList`, `EvidenceGrid`, `LinkPageShell`, `OtpStep`, QR dialog; stories and axe gates | L |
| S2-T14 sdk | Queries and selectors (rentals, due list, eligible units, actions, customers, deposit), command functions, online reads | M |

### Wave 4 web screens

| Task | Screens | Size |
|---|---|---|
| S2-T15 customers | CUR-S01…S08 | M |
| S2-T16 rentals and rates | GP-S01…S06, GP-S11; the rates screen of rental-finance needed by `set_rates` | L |
| S2-T17 actions | SA-S02…S09 (web) | M |
| S2-T18 counter flows | GP-S12, GP-S14, GP-S09 web, EVD-031 (and A3) | L |
| S2-T19 link pages | GP-S10, LNK-S02…S07, the link shell routes of app-shell (SHL-035…040) | M |

### Wave 5

| Task | Content | Size |
|---|---|---|
| S2-T20 proof | Playwright golden path end to end on the docker stack; traceability update; explainers for each feature (H-30); `gearlivo-reviewer` per PR | M |

**Deferred in slice 2:** all mobile screens; monthly lines; REPAIR, REPLACE, EXTEND; video and AI; GP-060 and GP-084 (v1.x); every link purpose except `handover_ack`.

## 5. Risks and unknowns

| # | Risk or unknown | Impact | Cheapest spike or check |
|---|---|---|---|
| 1 | No PDF engine chosen (DS-060) | Blocks GP-035 contract PDF and CAT-S06 labels | `spikes/pdf-shaping/`: render the DST-080 fixtures (Devanagari, Bengali, Tamil, Telugu, Kannada plus a Latin serial) with headless Chromium in a container, no network; check shaping and file size. Half a day |
| 2 | Object storage in dev and tests, and the browser PUT | Blocks S2-T4; the docker stack has no S3 store, and ADR-0009 rejects MinIO for production | `spikes/storage-put/`: a browser presigned PUT to an R2 dev bucket with CORS and a declared size, plus one S3-compatible store for CI. Pick one for tests |
| 3 | First worker (pg-boss, direct connection) | Outbox relay, hash check, expiry and rent posting all need it | No spike; S2-T0 proves it with a crash-mid-job test (ADR-0010 "must test") |
| 4 | Multi-line reserve deadlock | Two reserves on the same units in different order wait on each other; Postgres kills one (`40P01`) | No spike; insert lines sorted by unit id and test it in S2-T6 |
| 5 | Production email | Customer verification, the acknowledgement link email and notices only reach Mailpit until notifications is Approved | No spike; approve notifications in wave 3 before launch |
| 6 | Web-only evidence is thin | No "after" photos on the web path (§2.4) | Amendment A3 |
| 7 | Payment gateway (ADR-0020) | None for v1: Proposed stub, v1 records payments manually (D-12) | None |
| 8 | R2 multipart and video (ADR-0013) | v1.x only | `spikes/rn-multipart-upload/` when Android resumes |
| 9 | AI vendor (ADR-0014, EVD-OQ-09) | v1.x only | `spikes/ai-condition-compare/` (about 50 labelled pairs) |
| 10 | Offline handover never proven on a device | The launch go/no-go needs it (WAVE-7-DECISIONS §2) | Android timing, §3 item 7 |
| 11 | Key for encrypted tokens in the outbox (LNK-OQ-10) | A leaked key exposes unsent link tokens | No spike; one env key read in `env.ts`, documented rotation |
| 12 | B1 employment and IP check | Gates public launch and selling, not the build (H-32) | Founder, outside the repo |

## 6. What this packet did not change

No spec Status, ADR Status or Decision cell was edited. The only spec edits are the new §8.1 "Proposed defaults 2026-12-18" tables, a dated review section in ADR-0001, and one proposed-default row for DS-OQ-19 at the end of OPEN-QUESTIONS.md.
