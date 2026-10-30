# Spec change list: mobile (field app)

- **Status:** Proposal for the spec writer and the founder
- **Date:** 2026-10-30
- **Source:** [mobile-ia-and-patterns.md](mobile-ia-and-patterns.md) · [flows-mobile.md](flows-mobile.md)
- **Why a separate file:** `docs/design/spec-change-list.md` (the lead designer's list, IDs `DSC-xx`) did not exist when this was written. Fold this file into it as a section "Mobile spec changes" when it lands. IDs here use the owning spec's prefix plus `-C` (for example `GP-C3`) so they never collide with `DSC-xx` or with requirement IDs.
- **Decisions applied:** H-31, **H-33** (2026-10-30: English + Hindi field app, job runner, quiet tone, one-way share sheet, Finder-G logo), cto-review §8.6 v1 scope.

## How to read

Each row names the requirement or screen to change, the change, and the reason. **Flag** marks a row that needs extra care:
- **Approved spec**: commands-and-sync is Approved. Its rows are copy and navigation only, except CMD-C2, which is marked essential.
- **Custody review**: the change touches how custody evidence is gathered. It keeps every rule, but the founder should read it.

**No change in this list adds a command, a state, an enum value, a permission key or an error code.** One contract field is proposed (CMD-C2).

## Size by spec

| Spec | Status | Changes | Flags |
|---|---|---|---|
| app-shell (SHL) | Draft | 10 | — |
| home-and-reports (HOM) | Draft | 6 | — |
| smart-actions (SA) | Draft | 4 | — |
| rental-golden-path (GP) | Draft | 12 | 2 custody review (GP-C3, GP-C6) |
| evidence-video-ai (EVD) | Draft | 6 | — |
| design-system (DS) | Draft | 9 | 3 overlap the lead designer's list (DS-C2, DS-C4, DS-C6) |
| commands-and-sync (CMD) | **Approved** | 3 | all 3 flagged; 1 essential (CMD-C2) |
| workspace-and-team (WSP) | Draft | 3 | — |
| asset-catalog (CAT) | Draft | 2 | — |
| secure-links (LNK) | Draft | 1 | — |
| **Total** | | **56** | |

---

## Mobile spec changes

### app-shell

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| SHL-C1 | SHL-001, SHL-002, SHL-048, SHL-S01, §3.1 matrix | Mobile v1 tabs: **Today · Due · More** (technician: Today · More). "Home" is labelled "Today". Assets, Rentals and Actions tabs move to v1.x. `role="tab"` labels use the real count ("Today, tab 1 of 3") | cto-review §8.6 cut 1 (field work only); Home and My actions showed the same work twice |
| SHL-C2 | SHL-004 | On Today, the full-width Scan button ("Scan a laptop", 56 dp, icon and text) is the screen's **primary** (ink), not a secondary dock; the separate "Start" bar is removed (Start moves into the Next job card). The header Scan control stays only on the Due tab. Still opens `ScanSheet` lookup `single` with the manual path; still hides with the keyboard; still works offline | H-33 job runner ("Home opens on Next job with a full-width Scan button"); one primary per screen (DS-027); two bottom bands instead of three on a 640 dp screen |
| SHL-C3 | SHL-010, SHL-051, SHL-S02 | More on mobile v1: Waiting to send (CMD-S02, with the Uploads section), This phone (SHL-C6), Profile and language, Help, Sign out. Customers, Vendors and Settings are not on mobile in v1 | v1 scope; fewer places |
| SHL-C4 | SHL-026, SHL-S12 | On mobile the sync indicator is a **pill** in the Today header and in every flow header, with the states All synced · Sending N… · N waiting · N not accepted · Sign in to send; it opens CMD-S02 | One tap to the outbox from where the work is (flow f: 2 taps → 1) |
| SHL-C5 | new requirement (focus mode) | While a field flow is open (GP-S07, GP-S08, GP-S09, GP-S13, EVD-S01, `ScanSheet`), the tab bar is hidden; the header shows back, "Step n of N", the sync pill and "?"; back never discards saved work | The bottom belongs to the step's primary; fewer mis-taps |
| SHL-C6 | new screen **SHL-S15 This phone** | Scan sounds on/off, vibration on/off, Upload on Wi-Fi only (EVD-021), storage used by evidence, and "Ready to work offline" status | EVD-021 needs a home; sound must be switchable (DS-025) |
| SHL-C7 | SHL-050 | First sync shows "Getting your jobs ready · n of N"; when the first full checkpoint is reached, Today shows "✓ Ready to work offline" once, inline. Before that, no offline promise is made | Honest offline (HOM-029); flow g |
| SHL-C8 | SHL-041, SHL-054 | Field app launches with **en-IN and hi-IN** (H-33). A language switch (English · हिन्दी, each in its own script) on the sign-in screen and in Profile; default Hindi when the device language is Hindi. Other five locales v1.x | H-33; research F18 |
| SHL-C9 | new shell slot | A fixed "?" help control (48 dp) at the top right of every field flow header, opening a picture-plus-text card for the current step; never needed to finish | H-33; research F17 |
| SHL-C10 | SHL-S01 (brand) | Launcher: Android adaptive icon from `docs/brand/app-icon-background.svg`, `app-icon-foreground.svg`, `app-icon-monochrome.svg`. Splash: static stacked lockup while the database opens. No logo in app chrome | H-33 (Finder-G); design-language §6 |

### home-and-reports

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| HOM-C1 | HOM-S02, HOM-022, HOM-023 | Mobile HOM-S02 becomes **Today**, the job runner: header (date, sync pill, "?"), Fix first, Needs your approval (when allowed), **Next job card** (Start / Continue as secondary), My jobs grouped Overdue · Today · Later (absorbs SA-S01), Team today (read-only), scope line; primary = Scan a laptop | H-33; one list instead of two; flow a: 4 taps → 1 |
| HOM-C2 | HOM-024, HOM-S04 (mobile) | On mobile the Today tiles become **count chips** that filter the list in place. Each count still equals its rows. HOM-S04 stays on web; mobile v1 does not need it | One screen fewer; "tap a count" is familiar (research §3.1) |
| HOM-C3 | HOM-046 | Replace "below the Start action … secondary appearance" with SHL-C2: the Scan button is Today's primary; Start lives in the Next job card | Follows SHL-C2 |
| HOM-C4 | HOM-020, HOM-021, HOM-S01 (mobile) | Owner and operations on mobile v1 get Today plus **Needs your approval** (HOM-013 rows). Fleet tiles, Due back this week and the full Needs you stay on web | v1 scope; H-33 "owners can approve on the phone" |
| HOM-C5 | Appendix A (new row type) | Add a derived row "{n} laptops passed inspection · Mark ready" for users who may mark ready; source `inspection.markReady` is online-only, so HOM-030 omits it offline and lists it in "Some items need a connection" | Mark ready is online-only; the job must not be forgotten after offline inspection (flow e) |
| HOM-C6 | HOM-S02 rows | Normal rows use the `quiet` stamp (the lead designer's DSC-13); only exceptions (overdue, not accepted, blocked, approvals) carry a state colour | H-33 quiet tone; research change #1 |

### smart-actions

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| SA-C1 | SA-S01, SA-047 | On mobile v1, My actions is shown inside Today (HOM-C1); there is no Actions tab. Grouping (Overdue / Today / Upcoming → "Later"), "no New button" and "no free title" are unchanged | One list, not two |
| SA-C2 | SA-065 | The Scan dock moves with the list to Today (SHL-C2, HOM-C3) | Follows SHL-C2 |
| SA-C3 | SA-S02, SA-056 (mobile) | For the assignee of an `assigned` or `executing` DELIVER, COLLECT, RETURN or INSPECT, "Start" / "Continue" on Today and on a scan result sends `action.start` (when needed) and opens the type's step directly. SA-S02 stays reachable as "Job details" in the flow header. **SA-040 is unchanged:** the tap is the explicit start | Removes the detail-page hop (flows a, c, d, e) |
| SA-C4 | SA-S04 (mobile, v1) | Keep SA-S04 on mobile in v1 for owner and operations approvals, opened from Today "Needs your approval". Online-only; separation of duties and the solo-owner rule unchanged | H-33 "owners can approve on the phone" |

### rental-golden-path

| ID | Requirement / screen | Change | Reason | Flag |
|---|---|---|---|---|
| GP-C1 | GP-S07 steps | Four steps: **1 Scan · 2 Check each laptop** (accessories → guided photos → grade, per laptop) **· 3 Customer confirms · 4 Receipt**. Same commands, same order of facts; GP-053 announcements unchanged | 27 → 13 taps for 1 laptop; 426 → 184 for 20 | |
| GP-C2 | GP-068, GP-S07 step 0 | The preflight is **one line** at the top of step 1, shown before the first scan, blocking nothing; not a separate screen | Saves a tap; EVD-030 is still met | |
| GP-C3 | GP-S07 step 3, GP-016, GP-047 | **One confirmation per recipient.** The recipient sees every laptop of theirs (last 4 serials and accessories) and confirms once; the app sends one `handover.acknowledgeOnDevice` **per line**, each with the same signer name and method. Each line keeps its own custody movement (GP-019) and its own idempotency (GP-043). The name is never pre-filled | 20 signatures → 1 for a 20-laptop delivery | **Custody review** |
| GP-C4 | GP-S07 typed-name path | The button is the confirmation ("I received these 4 laptops"); no separate checkbox (with DS-C4) | One tap fewer; same as GP-S10 | |
| GP-C5 | GP-S07 "Send acknowledgement link" | Replace with the shared **"Share link"** pattern (components §16) for a customer who is not present: `link.issue` (online-only, purpose `handover_ack`), then the **Android share sheet** (WhatsApp, SMS, email), "Copy link" as fallback, and a line naming the recipient and expiry. One-way: the app reads no replies. GP-017 and GP-018 unchanged. Offline: issuing is disabled with "Needs connection"; an issued link can still be shared | H-33 sharing decision | |
| GP-C6 | GP-S07 / GP-S08 entry from a scan (CAT-C1) | **Scan carry.** When the user taps "Hand over this laptop" or "Receive this laptop" on a lookup result, the app sends `action.start` if needed and then records that laptop as `handover.scanOut` / `return.scanIn` (method `scan`, client time = the tap). Lookup itself still records nothing (CAT-030). GP-010 local and server checks apply | Removes a second scan of the same laptop (flow b: 7 taps + 2 scans → 2 taps + 1 scan) | **Custody review** |
| GP-C7 | GP-S07 step 5 copy, GP-048 | The end screen is the **receipt**: "◷ {n} waiting · ✓✓ {m} synced · ⚠ {k} not accepted", and each laptop shows its own status. Replace "18 handed over · 1 queued · 1 needs attention" | "Handed over" for queued lines contradicts GP-048 and CMD-016 | |
| GP-C8 | GP-S08, GP-067 | Return: 1 Scan in (**continuous by default**, extend GP-067 to `return.scanIn`) · 2 Check each laptop (accessories "Came back / Missing", then guided return photos per the org's policy) · 3 Receipt with "Problems to check" and "No charge is made" (GP-023). Preflight line as GP-C2 | 23 → 10 taps; return photos were not a visible step | |
| GP-C9 | GP-S09 (mobile) | Inspection as a short wizard: Checks (Pass / Fail each) → What's wrong? (choices, only for failed checks) → guided photos → Grade and "Save inspection" (offline) → Result with "Mark ready to rent" (online-only, blockers as text, GP-054) | 27 → 17 taps; one question per screen where it matters | |
| GP-C10 | GP-S06, GP-S01, GP-S05 (mobile) | GP-S06 is the mobile **Due** tab (read-only; hidden for technician). GP-S01 and GP-S05 on mobile move to v1.x | v1 scope (cto-review §8.6) | |
| GP-C11 | GP-011 (mobile) | Manual entry in a batch picks only from the **expected** laptops; the confirm button is the reason ("Label can't be scanned · use GL-000126"), recording `label unreadable` and method `manual`. No free text | One tap; DS-026 still met | |
| GP-C12 | new screen **GP-S13** (mobile) | "Approve deposit deduction" sheet for owner (and approvers allowed by policy): amount, deposit held shown apart, reason, linked discrepancy or finding, proposer and time; primary "Approve ₹{amount}", "Reject" away from it. Online-only. GP-031, GP-055 and the solo-owner rule (WSP-053) unchanged | H-33 "owners can approve on the phone"; GP-S11 is web-only today | |

### evidence-video-ai

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| EVD-C1 | EVD-S01 (mobile) | One **guided camera session** per laptop takes every required angle in order and closes itself after the last; the checklist view is for review only | 3 taps per photo → 1 |
| EVD-C2 | EVD-S02 | **Auto-keep** after the shutter; "Saved on this phone · Retake" on the new thumbnail for 3 s, a "Retake last" control, and any thumbnail opens with "Retake". EVD-026 retake and supersede rules unchanged | Removes the Keep tap per photo |
| EVD-C3 | EVD-030 (mobile) | On mobile the preflight is one line at the top of the flow's first step (with GP-C2) | Same content, no tap |
| EVD-C4 | EVD-023, EVD-S01 | Add "Tap the label to focus" on the serial-label angle; the torch stays on for the rest of the session and turns off when the camera closes | ux-review §4.3; battery |
| EVD-C5 | EVD-S03 copy | Item states read "Saved on this phone" (`captured`) and "Uploaded" (`stored`); the screen is the Uploads section of "Waiting to send" | Plain words; matches CMD-C1 and DSC-22 |
| EVD-C6 | EVD-S01 overlay | Each angle shows a simple line illustration plus its name ("Charger, plug visible") | Research F15 |

### design-system

| ID | Composite / requirement | Change | Reason | Note |
|---|---|---|---|---|
| DS-C1 | `ScanSheet` (E.3), DS-025, GP-046 | Camera detects **QR only**; accept a value only after consistent reads in consecutive frames; hold ~150 ms on the result. The result shows the **last 4 serial characters** in large mono, the business ID and model, and the running count ("3 of 4"). Add a duplicate state ("already scanned", light haptic, not an error). `continuous` closes itself after the last expected unit | H-33; research F14 | |
| DS-C2 | Appendix C.1 (mobile) | Add `mono-xl` 24/32 for the serial plate on scan results and on the unit card of a flow | H-33 "large mono"; research F15 (`text-2xl` or larger) | Conflicts with design-language `mono-lg` 17 (A-3) |
| DS-C3 | `PrimaryActionBar` (E.2) | On mobile the bar rides above the keyboard; dangerous actions are never in the bar and sit at least 64 dp above it | H-33 "dangerous actions away from the thumb"; research F13 | |
| DS-C4 | `SignaturePad` (E.3), DS-024 | On-device typed path: name field plus `.Submit` that states the confirmation; no `.TypedConfirm` checkbox. Add a `.Units` slot to list several units for one recipient (GP-C3) | One tap fewer; group confirmation | Conflicts with components §15 (A-2) |
| DS-C5 | `EvidenceCapture` (E.3) | Slots and states for auto-keep, "Retake last", a thumbnail strip, a per-angle illustration, and the always-dark camera surface | EVD-C1, EVD-C2, EVD-C6 | |
| DS-C6 | Appendix A.6, `StateBadge` | Supports the lead designer's **DSC-04**: tomato 11 on tomato 3 measures 4.33:1 (fails AA for text). Field state words use step 12 on tints | Sunlight legibility | Same as DSC-04 |
| DS-C7 | `AccessoryChecklist` (E.3) | 56 dp two-option segmented control per item; variant labels "Packed / Missing" (`handover`) and "Came back / Missing" (`return`); nothing pre-selected | Clear words at a doorstep | Default words in components are "Present · Missing" (A-6) |
| DS-C8 | `OfflineBanner` `compact` (DS-056) | The "What works?" text lists exactly: scan, delivery, pickup, return, inspection, photos work offline; mark ready, approvals, sharing a link and sign-in need connection | The current banner copy omits return and photos | |
| DS-C9 | `StatusChip` (E.1), DS-016 | Field labels: "Saving…", "Saved on this phone", "Synced", "Not accepted: {reason}" (see CMD-C1) | Plain words for non-fluent readers | "Rejected" in components §5 (A-4) |

### commands-and-sync (Approved: every row is flagged)

| ID | Requirement / screen | Change | Reason | Essential? |
|---|---|---|---|---|
| CMD-C1 | §6.5 copy only | `cmd.status.queued` → "Saved on this phone" (also DSC-22); `cmd.status.rejected` → "Not accepted: {reason}"; `cmd.outbox.title` → "Waiting to send"; `cmd.outbox.needsAttention` → "Not accepted"; `cmd.rejected.action.discard` → "Remove from phone"; `cmd.banner.offline` adds returns and photos. **No behaviour change**: the four CMD-014 statuses, their order and their rules stay | Plain words for staff with little English; Hindi translation is easier from plain English | No (recommended) |
| CMD-C2 | CMD-S03, CMD-043, `cmd.discard.bodyFact`, §5.2 problem body | (a) In v1, while CMD-042 is v1.x, CMD-S03's primary is **"Open the job"** when the action is open and in scope: navigation only; redoing the step creates a new command through the feature screen, and the old item is removed only after the new one is durably saved (the CMD-042 rule). (b) When a physical-fact rejection created a CMD-022 discrepancy, the problem body carries its reference (`discrepancy_id`), and the discard dialog says "The office already has a record of {unit} to check" instead of "The physical event it describes won't be recorded" | (a) Without it, Discard is the only action in v1, which nudges staff to throw work away. (b) The current copy can state something false, which breaks "state only verified facts" (§6.5 rules) | **Yes for (b)**: honest copy needs one optional field in the problem body. (a) recommended |
| CMD-C3 | CMD-S02 entry points; §6.2 wireframe | Add entry points: the sync pill (SHL-C4) and the Today "Fix first" row. Section headers in sentence case (the wireframe's "NEEDS ATTENTION" must not be built in caps, DS-059) | Reach; Indic rules | No |

**Invariant check for CMD:** queue order (CMD-018), per-device creation order, idempotency, `synced` only after server commit **and** replica rows (CMD-014), never drop silently (CMD-015), last server-confirmed state plus marker (CMD-016), and the discrepancy rule (CMD-022) are all unchanged.

### workspace-and-team

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| WSP-C1 | WSP-S01, WSP-S02 (mobile) | Primary "Send sign-in link" (the email carries the magic link `/auth/link/:token` and the code); "Open email app" button; the code auto-verifies on the 6th digit; horizontal lockup on top; the language switch of SHL-C8 | Flow g: 9 → 5 taps; H-33 |
| WSP-C2 | WSP-S04 (mobile v1) | Invite-first: with a pending invite, "Join {org}" is the only primary. Creating a workspace is web-only in v1: with no invite, show "There is no workspace for {email}. Ask your owner to invite this email." and "Use a different email" | Field staff must not land on "Create workspace" |
| WSP-C3 | WSP-S11 language picker | At launch the field app offers English and हिन्दी (H-33); SHL-054's seven-locale list applies when each locale ships | H-33 |

### asset-catalog

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| CAT-C1 | CAT-S07 (mobile) | The mobile scan result is the field **unit card**: last 4 serial in large mono, business ID and model, state stamp and custodian (CAT-034 order), then **one primary from the user's own open jobs on this laptop** ("Hand over this laptop", "Receive this laptop", "Inspect this laptop") or none with "Not on your jobs today". It no longer opens CAT-S02 on mobile v1. Not-found copy unchanged (CAT-029) | Flow b; scan-first; no dead end |
| CAT-C2 | CAT-S01, CAT-S02, CAT-S03, CAT-S06 (mobile) | Move to v1.x | v1 scope (cto-review §8.6) |

### secure-links

| ID | Requirement / screen | Change | Reason |
|---|---|---|---|
| LNK-C1 | `handover_ack` link delivery | Besides email, a staff user may hand the link to the **Android share sheet** (GP-C5). One-way: no reply is read, no thread is created, no contact list is read. The link stays single-use, scoped to one handover, expiring and revocable, with the purpose's OTP rule (GP-017, LNK rules); a forwarded link is covered by the same rules | H-33; WhatsApp is how documents travel (research §3.1 point 6) |

---

## PRD §5.1 invariant check

| Invariant | Effect of this list |
|---|---|
| Custody moves only through recorded events with evidence (#3) | Unchanged. GP-C3 still writes one acknowledgement and one movement per line, with the signer's typed name. GP-C6 still records a scan through `handover.scanOut` / `return.scanIn` after an explicit start. `EVIDENCE_MISSING` (GP-013) and "only `stored` evidence counts" (EVD-016) are untouched. Both rows are flagged for the founder's review |
| Append-only money and custody (#9) | Unchanged. "Remove from phone" only deletes a local, rejected command (CMD-043); nothing on the server is edited |
| Approvals and separation of duties | Unchanged. Mobile approvals (SA-C4, GP-C12) use the same online-only commands and the same proposer and solo-owner rules |
| Tenant isolation and links (#10) | Unchanged. The scan result keeps the neutral not-found text (CAT-029); shared links keep their single-use, scoped, expiring rules |
| Retries give one outcome (#7) | Unchanged. GP-043 applies to every per-line command, including grouped confirmations |
| CMD outbox rules (Approved spec) | Unchanged in behaviour. CMD-C1 and CMD-C3 are copy and entry points; CMD-C2 adds one optional problem-body field and a navigation action |
