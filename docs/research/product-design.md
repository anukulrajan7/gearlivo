# Product design research: simple, clear and modern

- **Author:** Product design researcher (Wave 7 follow-up)
- **Date:** 2026-10-30
- **Status:** Research note. It proposes nothing binding. Each finding names the spec, screen or composite it touches, so a spec writer can pick it up.
- **Lens used:** the `frontend-design` skill (commit to one clear aesthetic direction, choose type with intent, use colour with restraint, let spacing and detail carry the quality). For Gearlivo that direction is **"the ledger"**: quiet, exact and trustworthy, where only exceptions are loud. This matches ADR-0015's Ink + Indigo amendment.
- **Inputs read:** PRD §2.3, §3; strategy/ux-review; strategy/product-vision; design-system spec §1–§4 and Appendices B, C, E (EmptyState), G; app-shell spec §1–§3; PLAN §3, §5; ADR-0015 and ADR-0016 amendments of 2026-10-30; home-and-reports and onboarding-and-import screen lists.
- **Not read:** no employer material. No prototype work was done.

**How to read this.** §1 lists sources. §2 has 25 findings. §3 is the market section the founder asked for. §4 gives 10 design principles. §5 lists anti-patterns, §6 the five biggest changes, and §7 open questions. "(unverified)" marks a claim I could not check on a page I opened.

---

## 1. Sources

Every source below was opened on 2026-10-30. Vendor pages state the vendor's own claims, not independent facts.

| # | Source | Type | Used for |
|---|---|---|---|
| S1 | [GOV.UK Service Manual: Writing for user interfaces](https://www.gov.uk/service-manual/design/writing-for-user-interfaces) | Gov guidance | Plain words, errors, tone |
| S2 | [GOV.UK Design System: Question pages](https://design-system.service.gov.uk/patterns/question-pages/) | Gov design system | One thing per page, optional labels |
| S3 | [GOV.UK Service Manual: Structuring forms](https://www.gov.uk/service-manual/design/form-structure) | Gov guidance | One thing per page, and the exception for internal staff |
| S4 | [GOV.UK Design System: Check answers](https://design-system.service.gov.uk/patterns/check-answers/) | Gov design system | Review before commit |
| S5 | [GOV.UK Design System: Complete multiple tasks (task list)](https://design-system.service.gov.uk/patterns/complete-multiple-tasks/) | Gov design system | Setup checklist statuses |
| S6 | [NN/g: Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) | Research firm | Staged vs progressive disclosure |
| S7 | [NN/g: Memory recognition and recall](https://www.nngroup.com/articles/recognition-and-recall/) | Research firm | Recents, visible labels |
| S8 | [NN/g: Preventing user errors (slips)](https://www.nngroup.com/articles/slips/) | Research firm | Constraints, defaults |
| S9 | [NN/g: Confirmation dialogs](https://www.nngroup.com/articles/confirmation-dialog/) | Research firm | Confirmation overuse, undo |
| S10 | [NN/g: Data tables](https://www.nngroup.com/articles/data-tables/) | Research firm | Four table tasks |
| S11 | [NN/g: Mobile input checklist](https://www.nngroup.com/articles/mobile-input-checklist/) | Research firm | Mobile forms |
| S12 | [NN/g: Touch targets](https://www.nngroup.com/articles/touch-target-size/) | Research firm | 1 cm targets |
| S13 | [NN/g: Empty states](https://www.nngroup.com/articles/empty-state-interface-design/) | Research firm | Status, learning cues, demo data |
| S14 | [NN/g: Mobile app onboarding](https://www.nngroup.com/articles/mobile-app-onboarding/) | Research firm | Skip tours |
| S15 | [NN/g: Visibility of system status](https://www.nngroup.com/articles/visibility-system-status/) | Research firm | Feedback |
| S16 | [Baymard: Inline form validation](https://baymard.com/blog/inline-form-validation) | Research firm | Validation timing |
| S17 | [Baymard: Required and optional fields](https://baymard.com/blog/required-optional-form-fields) | Research firm | Mark both |
| S18 | [Atlassian Design System: Lozenge](https://atlassian.design/components/lozenge/usage) | Design system | Status labels |
| S19 | [Atlassian: Empty state messages](https://atlassian.design/foundations/content/designing-messages/empty-state) | Design system | Empty-state copy |
| S20 | [Fluent 2: Typography](https://fluent2.microsoft.design/typography) | Design system | Type ramp, sentence case |
| S21 | [Fluent 2: Color](https://fluent2.microsoft.design/color) | Design system | Restrained brand, status colours |
| S22 | [Android Developers: Material 3 in Compose](https://developer.android.com/develop/ui/compose/designsystems/material3) | Design system | 15 type roles, "you won't need all" |
| S23 | [Apple HIG: Accessibility (data endpoint)](https://developer.apple.com/tutorials/data/design/human-interface-guidelines/accessibility.json) | Design system | 44 pt targets, spacing, colour alone |
| S24 | [Google Accessibility Help: Touch target size](https://support.google.com/accessibility/android/answer/7101858) | Platform guidance | 48dp, 8dp spacing |
| S25 | [Twilio Paste on GitHub](https://github.com/twilio-labs/paste) | Design system | Purpose only. The paste.twilio.design guidance pages now redirect to GitHub, so I could not read Paste's pattern guidance (unverified whether the docs moved) |
| S26 | [Hoober: How do users really hold mobile devices? (UXmatters)](https://www.uxmatters.com/mt/archives/2013/02/how-do-users-really-hold-mobile-devices.php) | Field study | Grip data |
| S27 | [web.dev: Offline UX design guidelines](https://web.dev/articles/offline-ux-design-guidelines) | Google guidance | Offline states |
| S28 | [Microsoft: Dynamics 365 Warehouse Management mobile app redesign](https://learn.microsoft.com/en-us/dynamics365-release-plan/2021wave1/finance-operations/dynamics365-supply-chain-management/warehouse-management-mobile-application) | Frontline case (archived) | Gloves, dirty screens, handedness |
| S29 | [Scandit: Scanning at scale, UX insights](https://www.scandit.com/blog/scanning-at-scale-ux-insights/) | Vendor case | Scan feedback |
| S30 | [Google ML Kit: Barcode scanning on Android](https://developers.google.com/ml-kit/vision/barcode-scanning/android) | Platform docs | Scan reliability |
| S31 | [Medhi, Sagar, Toyama 2007: Text-free UIs for illiterate and semi-literate users (MIT OCW PDF)](https://ocw.mit.edu/courses/mas-965-nextlab-i-designing-mobile-technologies-for-the-next-billion-users-fall-2008/8ccecb3eacd514b7ea0255f5158de907_MITMAS_965F08_medhi2007.pdf) | Peer-reviewed, Bangalore field study | Numerals, graphics, voice, help |
| S32 | [Medhi Thies 2015: UI design for low-literate and novice users (MSR page)](https://www.microsoft.com/en-us/research/?p=167992) | Monograph abstract | Context |
| S33 | [Google: How user research helps us build for the next billion users (2018)](https://blog.google/technology/next-billion-users/how-insights-user-research-help-us-build-next-billion-users/) | Google NBU | Mobile-first, local language |
| S34 | [Google: An anthology of insights for a more inclusive internet (2022)](https://blog.google/technology/next-billion-users/anthology-insights-more-inclusive-internet/) | Google NBU | Shared phones, voice/video |
| S35 | [Microsoft Research: Cracking code-mixing (2018)](https://www.microsoft.com/en-us/research/?p=546372) | Research blog | Code-mixing |
| S36 | [W3C: Indic Layout Requirements](https://www.w3.org/TR/ilreq/) | Standard (note) | Letter spacing, number breaks |
| S37 | [PhonePe: Vernacular voice notifications (2020)](https://www.phonepe.com/press/phonepe-launches-vernacular-voice-notifications-on-its-business-app/) | Vendor press | Voice confirmation |
| S38 | [Vyapar](https://vyaparapp.in/) | Vendor | Indian SMB expectations |
| S39 | [myBillBook](https://mybillbook.in/) | Vendor | Indian SMB expectations |
| S40 | [Khatabook on the App Store (India)](https://apps.apple.com/in/app/khatabook-credit-account-book/id1488204139) | Store listing + reviews | Languages, ledger complaint |
| S41 | [Zoho Inventory (India)](https://www.zoho.com/in/inventory/) | Vendor | Serial tracking, GST |
| S42 | [TallyPrime](https://tallysolutions.com/tally-prime/) | Vendor | Keyboard-first |
| S43 | [WhatsApp Business app](https://whatsappbusiness.com/products/business-app/) | Vendor | Familiar small-business patterns |
| S44 | [IndiaMART help: Android app 12.4.7](https://help.indiamart.com/knowledge-base/android-launch-app-version-12-4-7) | Vendor help | Summary bars, offline actions |
| S45 | [Booqable: Features](https://booqable.com/features/) | Competitor | Screens |
| S46 | [Booqable help: Account set-up checklist](https://help.booqable.com/en/articles/8915908-the-account-set-up-checklist) | Competitor docs | Onboarding |
| S47 | [Booqable: What's new, week 45 2024](https://booqable.com/whats-new/november_13_2024/) | Competitor | "Continue setup" |
| S48 | [Booqable Point of Sale on the App Store](https://apps.apple.com/app/apple-store/id1523493430) | Store listing + reviews | Mobile app gaps |
| S49 | [Kivotex](https://kivotex.com/) | Competitor (India) | Screens, GST, setup |
| S50 | [EZRentOut (ezo.io)](https://ezo.io/ezrentout/) | Competitor | Screens, setup |
| S51 | [Rentman](https://rentman.io/) | Competitor | Modules, setup |
| S52 | [Rentman mobile on the App Store](https://apps.apple.com/app/rentman-mobile/id998730270) | Store listing | Mobile app |
| S53 | [Stripe Docs: Web Dashboard](https://docs.stripe.com/dashboard/basics) | Quality reference | Home, shortcuts, sandbox |
| S54 | [Linear: How we redesigned the Linear UI (2024)](https://linear.app/now/how-we-redesigned-the-linear-ui) | Quality reference | Less noise, alignment |

**Could not open:** Google Play listings (the pages came back empty), Capterra, GetApp and Software Advice (HTTP 403), Medium (403), and Rentman's support pages (403). Review summaries from those sites are not used as evidence here. **RentInvoice:** I found no official product site. Search returned only a blog that describes it and a UK invoice template, so it is left out of the teardown (unverified).

---

## 2. Findings

Grouped by theme. Each finding has three parts: **Insight**, **Evidence** and **For Gearlivo**.

### A. Simplicity and clarity

**F1. One thing per page in the field. Grouped pages in the office.**
- **Evidence:** GOV.UK asks for one question per page because it helps users focus, recover from errors and work on mobile (S2, S3). The same guide also says research can show where to merge pages, "such as in internal services where staff switch tasks quickly" (S3).
- **For Gearlivo:** Two densities, on purpose:
  - **Phone and link pages** get one step per screen: GP-S07 handover steps, EVD-S01 capture items, `LinkPageShell` pages.
  - **Web office pages** may group related fields on one page: GP-S02 new rental, ONB-S10 quick start, customer forms.
  - Write this into design-system §6.7 as a rule, so each spec stops deciding it from scratch.

**F2. Two screens usually beat five when the steps depend on each other.**
- **Evidence:** NN/g says staged disclosure (wizards) works when steps "have little interaction". It goes wrong when steps depend on each other and users have to move back and forth. NN/g's hotel-booking example suggests that two screens beat both one screen and five (S6).
- **For Gearlivo:** The GP-S02 rental wizard has five steps (customer, recipients, dates, units, preview). Those steps depend on each other: the dates decide which units are free, and the units decide the price. ONB-S10 already fixes this for the *first* rental only.
  - Proposal: make the everyday GP-S02 one page plus a live summary panel, followed by a review step (F3).
  - The wizard stays as a fallback below the `md` breakpoint.

**F3. Review before a consequential commit, and name the action on the button.**
- **Evidence:** GOV.UK's check-answers page lets users "notice and correct errors before submitting data". The submit button says what it does ("Accept and send") (S4).
- **For Gearlivo:** Reserve, deposit release, charge approval and return close-out all need a review summary built from `PriceBreakdown`, `MoneyAmount` and `OrgDate`, each with "Change" links. The button names the outcome ("Reserve 12 laptops"). DS Appendix G already bans "OK" and "Yes". Keep that rule.

**F4. Confirm rarely. Give recovery for everything else.**
- **Evidence:** NN/g: "if you cry wolf too many times, people will stop paying attention". It recommends confirmations only for serious, irreversible actions, buttons that describe the outcome, and investment in undo (S9).
- **For Gearlivo:**
  - Keep `ConfirmDangerous` for the truly irreversible: forfeit a deposit, retire, mark lost, discard queued work.
  - Do **not** confirm routine steps such as removing a scanned unit, skipping an optional photo or changing a date before reserve.
  - Money and custody are append-only, so "undo" there means a reversal entry with a reason, and the UI should say so. For non-committed work (the scan list, the capture list), offer inline "Remove" on each row instead of a dialog.

**F5. Recognition over recall: show recents, label icons, search by what people remember.**
- **Evidence:** NN/g recommends surfacing history and recent items, visible controls over memorised commands, and labels on ambiguous icons (S7). Stripe's sidebar has a Shortcuts section of pinned and recently visited pages (S53).
- **For Gearlivo:**
  - ⌘K search (search-and-history) should open with "Recent" records before the user types.
  - `ScanField` and `ScanSheet` manual entry should search by the last 4 characters of the serial first (CAT-028 already resolves this).
  - The md icon rail must not rely on tooltips (ux-review §7 #1).

**F6. Plain, short and unremarkable copy. Fix the interface instead of adding help.**
- **Evidence:** GOV.UK: one idea per sentence, important words first, no "sorry" in validation errors, sentence case, and "if users need an explanation of how the interface works, fix the interface" (S1).
- **For Gearlivo:** DS Appendix G already matches this. Add two rules: (a) help text on a field needs a reason in the spec (§6.5 copy table), and (b) no apology in validation messages. Save "Sorry" for outages (`ErrorState`).

**F7. Forms: label above, mark required *and* optional fields, validate on blur, and prefill sensible defaults.**
- **Evidence:**
  - NN/g's mobile checklist: label above the field, the right keyboard for each field, sensible defaults and forgiving formats (S11).
  - Baymard: only 14% of sites mark both required and optional fields, and 75% of mobile testers had severe issues when forms did not (S17).
  - Baymard: validate on blur, or when a fixed-length field reaches its length, and clear the error as soon as the input becomes valid (S16).
  - NN/g: constrain input and preset good defaults to prevent slips (S8).
- **For Gearlivo:**
  - `GstinField` has a fixed length of 15, so validate it when the 15th character is entered.
  - Phone fields use the numeric keypad.
  - DS-044 should add "mark both required and optional" (GOV.UK S2 marks optional only, but Baymard's mobile data favours marking both).
  - `DateRangeField` defaults to today plus one billable period (H-17).

### B. Visual system: calm, modern, readable

**F8. Colour should mean "look here". Keep normal states quiet.**
- **Evidence:**
  - GOV.UK's task list shows "Completed" as plain black text with no background, "so tasks needing action stand out". Red is used only for errors (S5).
  - Fluent reserves status colours "for important information rather than decoration" and limits brand colour, because overuse weakens hierarchy (S21).
  - Atlassian: use filled icons sparingly, because "overuse weakens their impact" (S18).
  - Linear's redesign cut the chrome colour to get a more neutral, less noisy UI (S54).
- **For Gearlivo:** DS Appendix B maps `available` to `success` (green) and `out` to `info` (blue). In a 400-row asset table, almost every row would then be coloured, and "Overdue" stops being the loudest thing on screen, which was the stated reason for choosing Ink + Indigo (ux-review §6).
  - Proposal: a `quiet` tone for `StateBadge` in `DataTable` and `RecordList` rows. Healthy, expected states (`available`, `out`, `reserved`, `returning`) render as icon plus label in neutral ink.
  - Exceptions (`overdue`, `lost`, `repair`, `inspection`, `awaitingAcknowledgement`, conflicts) keep full role colour.
  - `RecordHeader` on a detail page keeps the full colour.
  - DS-014 (icon plus text, never colour alone) is unchanged.

**F9. Use few type styles. Build hierarchy from size and weight, not decoration.**
- **Evidence:** Material 3 defines 15 type roles but says "Your product will likely not need all 15 default styles" (S22). Fluent uses sentence case because all caps is harder to read, and adds emphasis by weight ("Strong") at the same size (S20). Linear uses Inter Display for headings and regular Inter for text (S54).
- **For Gearlivo:**
  - DS C.1 already has 9 tokens and 3 weights, which is good. Add a review rule: at most 3 text sizes per screen, plus mono for serials.
  - The "modern feel" should come from tabular numbers, mono serials, generous 8px-grid spacing and hairline borders, not from gradients or shadows. Those also hurt low-end Android (ux-review §4.4).
  - Option for the founder (§7): a display cut of Inter for Latin headings and `CountTile` numbers only. It adds character without touching the Indic fallbacks.

**F10. Tables serve four jobs: find, compare, view a row, act on many.**
- **Evidence:** NN/g: put a human-readable identifier in the first column, freeze headers, make active filters visible, and use batch actions with checkboxes. Inline single-row actions get crowded (S10).
- **For Gearlivo:**
  - `DataTable` (asset list, rentals, due list): serial in mono as column 1, plus model; sticky header; active filters shown as removable chips above the table.
  - Batch actions where they are real: print labels, add to a rental draft, export.
  - Row click opens the record. Avoid icon-only row actions.
  - This fits DS-021 (manual mode, no board).

**F11. Empty states should tell people why the list is empty and give one way forward. Demo data can be that way.**
- **Evidence:** NN/g: say whether the system is still loading or truly empty, teach what the area is for, and give a direct path. The Loggly example offers either "add sources" or "explore demo data". NN/g also warns not to show "No records" before data loads (S13). Atlassian: a short title, one or two sentences, a 1–2 word verb as the action, and not too many buttons (S19).
- **For Gearlivo:**
  - `EmptyState` `first-run` on Assets offers "Import your list" as the primary action and "Look at sample data" as a link (ONB-007 demo).
  - Before the first sync, show `LoadingSkeleton` with "Syncing…" (`hom.fresh.syncing`), never an empty state.

**F12. Touch targets: at least 48dp, about 1 cm. Bigger and further apart in the field.**
- **Evidence:**
  - Android: 48dp minimum and 8dp between targets; 48dp is about 9 mm (S24).
  - NN/g: at least 1 cm × 1 cm, larger for primary actions and use on the move (S12).
  - Apple: 44 × 44 pt by default, and about 12–24 pt of padding to prevent wrong taps (S23).
  - Microsoft's warehouse app redesign uses "large touch targets" that work with gloves, high contrast for "dirty screens", and button positions per worker's grip and handedness (S28).
- **For Gearlivo:** DS-035 (48dp) is the floor. On field flows (GP-S07, SA-S02, EVD-S01, the ScanSheet result), every control should use the `xl` 56dp height. Keep at least 16dp between a primary action and any destructive one. Whether staff wear gloves is unverified (§7).

### C. Field and frontline work

**F13. Put the main action within thumb reach. Keep dangerous actions away from it.**
- **Evidence:** Hoober saw 49% one-handed, 36% cradled and 15% two-handed use (780 observations). He advises keeping dangerous functions out of easy-reach zones. He later withdrew his reach drawings and noted that people touch the centre of the screen more (S26).
- **For Gearlivo:**
  - The bottom "Scan" button (SHL-004 amendment) and the sticky `PrimaryActionBar` are right.
  - Put "Report missing" and "Discard" in a lower-emphasis position, not next to "Complete".
  - Do not design to exact thumb-zone maps. The safe rule is simply "primary at the bottom, full width".

**F14. Scanning must give unmissable feedback, read reliably and keep going.**
- **Evidence:**
  - Scandit: "Make feedback unmissable" through visual, sound and haptic cues. A ~150 ms pause before closing the camera made users confident the right item was captured. Starting the camera hundreds of times a day needs a large, easy trigger (S29).
  - ML Kit: restrict detection to the formats you expect for speed, wait for the same value over consecutive frames before accepting it, and make sure the code has enough pixels (S30).
- **For Gearlivo:**
  - `ScanSheet` should detect QR only (opaque codes, H-12) and accept a value only after consistent reads.
  - On success, show the **model name and the last 4 serial characters in large mono** for about 150 ms, with haptic and sound (DS-025).
  - Continuous mode keeps a running count ("7 of 12 scanned").
  - Label print size (CAT-026) should be checked against the minimum pixel guidance at a typical scan distance (spike).

**F15. Glare, dirt and haste: high contrast, the key fact in large type, a picture of each step.**
- **Evidence:** Microsoft's warehouse redesign: "The most important information made easiest to see… in a large font", "clear titles and illustrations for each step", and full-screen photos to verify selections (S28).
- **For Gearlivo:**
  - Ink + Indigo (above 15:1 ink on sand) suits outdoor use.
  - On field screens, the one fact that matters (which unit, how many left) should be at `text-2xl` or larger.
  - EVD-S01 capture items should each carry a simple line illustration ("charger, plug visible").
  - Avoid amber-filled warning badges as the only cue in sunlight. Keep the icon and the word.

**F16. Offline: say it early, use the same words every time, block nothing that can wait.**
- **Evidence:**
  - web.dev: "Clearly inform the user when a change in state occurs as soon as possible". Disable only features that need a connection. Do not use colour alone. Greyed-out elements look disabled rather than offline. "Use the same phrasing in all cases" (S27).
  - NN/g: "A lack of information often equates to a lack of control" (S15).
  - IndiaMART's seller app added offline reply, call and reminder actions that sync later (S44), so Indian business users are starting to meet queued-offline behaviour in apps they already use.
- **For Gearlivo:**
  - The four `StatusChip` states and the compact `OfflineBanner` (DS-056) are right.
  - Add a copy test that "Queued: saved on this device" is the only wording for the queued state in every namespace.
  - Online-only actions show `DisabledReason` "Needs connection", never grey alone.

### D. Language, literacy and Indian users

**F17. Numbers are the universal anchor. Pair icons with words, use simple pictures, and keep help in the same place.**
- **Evidence:** In Bangalore field studies with low-literate users, Medhi et al. found that users "could easily recognize numerals", so numerals can stay in the UI. Users recognised semi-abstract cartoons better than complex abstract graphics. Voice feedback and a consistent help feature reassured users, who returned to help "three or four times" before acting (S31). The 2015 monograph frames the scale of the problem (S32).
- **For Gearlivo:**
  - Make the last 4 serial characters and counts the visual anchor on field screens (DS-009 already uses Latin digits everywhere).
  - Every icon carries a text label (DS-014 already does this for state; extend it to the tab bar and buttons).
  - Field screens get one consistent "?" in the same spot, opening a short picture-plus-text explanation of *this step*.

**F18. Indian SMB users expect their own language. The incumbents treat it as basic.**
- **Evidence:**
  - Vyapar lists 9+ languages including Hindi, Tamil, Telugu, Marathi, Bengali and Kannada (S38).
  - Khatabook's iOS listing has 13 languages (S40).
  - PhonePe for Business ships in 11 languages, with voice confirmations in 9+ (S37).
  - Google's NBU research describes these users as mobile-first, often on shared phones, and preferring voice or video over text (S33, S34).
- **For Gearlivo:** D-4 (H-31) moved the app to English-only at launch. For owners that is fine. For warehouse staff and technicians it is the biggest usability risk in this note. See change #4 in §6 and §7 Q1.

**F19. Keep common English loanwords. Never break numbers. Space Indic text correctly.**
- **Evidence:**
  - W3C ILREQ: in Indic text, spacing goes between syllables, not characters, and a line must not break inside amounts like "10,000" or times like "12:59" (S36).
  - Microsoft Research: code-mixing is "extremely common" in multilingual societies but mostly in speech and rare in text (S35).
  - I found no study of which English words Indian users prefer to keep in a Hindi UI (unverified).
- **For Gearlivo:**
  - Add a "keep in English" glossary to the translation process in ADR-0016 (likely laptop, charger, serial, GST, QR, OTP), to be tested with real staff.
  - `MoneyAmount` and serials get `white-space: nowrap`.
  - DS-059 (no letter-spacing on Indic) matches ILREQ.

**F20. Spoken confirmation is a familiar Indian pattern.**
- **Evidence:** PhonePe added voice confirmations so merchants do not have to check the customer's phone during "peak business hours" (S37). Medhi et al. saw users "thrilled" by voice feedback in their own language (S31).
- **For Gearlivo:** v1.x idea, not v1. An optional spoken line after a handover saves ("12 laptops saved on this phone") in the user's language, as an extension of DS-025 sound feedback. It must never replace the on-screen `StatusChip`.

### E. Money, trust and history

**F21. Show money the way Indian businesses read it, and spell out GST every time.**
- **Evidence:** Vyapar headlines "GST-Ready Billing" and myBillBook headlines GSTR reports (S38, S39). Kivotex shows prices "GST exclusive" and puts GST lines on quotes (S49).
- **For Gearlivo:**
  - Every price on screen says either "+ 18% GST" or "incl. GST". Never a bare rupee figure that could be either.
  - `PriceBreakdown` variant `gst` shows: taxable value, CGST + SGST or IGST, then total.
  - Keep en-IN digit grouping (₹1,50,000) in tables and avoid "1.5 L" abbreviations, except in `CountTile`, where "₹4.2 lakh" with the full amount in the spoken label may read faster (open question).

**F22. History is a ledger, not a conversation. Order it by when things happened, and show late entries.**
- **Evidence:** A Khatabook reviewer complains that back-dated entries appear at the top as the latest, not in date order (S40). Stripe groups each object's details on its own page rather than in a feed (S53).
- **For Gearlivo:**
  - `ActionTimeline` (no input box, DS-020) should sort by when the event happened in org time (`OrgDate`).
  - When an event was recorded later, for example an offline handover synced 2 hours after the fact, mark it inline ("recorded 2 h later on Arjun's phone").
  - Reversals sit next to the entry they reverse, with the reason.
  - This builds trust without any thread or comment pattern.

### F. Onboarding and first value

**F23. Skip the tour. Teach in place with a short checklist that is always one tap away.**
- **Evidence:**
  - NN/g: "avoid creating app onboarding whenever possible". Deck-of-cards tutorials did not improve task performance. Contextual tips work better (S14).
  - Booqable's checklist has 4 steps and 14 sub-steps, starting with a tax profile and ending with payments (S46). Booqable added a persistent "Continue setup" button in the main menu (S47).
  - Kivotex claims about 10 minutes from signup to first booking (S49).
  - myBillBook offers "100% Free Complete Account Setup" (S39).
  - GOV.UK task lists use few statuses, and "Cannot start yet" shows as grey and unlinked (S5).
- **For Gearlivo:**
  - Group ONB-001's 8 fixed items under 3 plain headings without changing their order: **Set up** (workspace, invite team), **Add your laptops** (models, assets, rates, labels), **First rental** (customer, first rental).
  - Use the GOV.UK statuses: "Incomplete", "Cannot start yet" and "Completed" as plain text.
  - Add a "Continue setup" item in the sidebar until activation.
  - Show a time estimate on each group ("About 5 minutes").
  - No intro carousel on mobile.

**F24. A mobile app that cannot finish the job gets poor reviews.**
- **Evidence:**
  - Booqable's POS app is rated 2.6/5 from 19 ratings. Reviewers say "Its halfway useful" and complain they must return to a desktop to email quotes, invoices or contracts (S48). The main platform is reviewed far better (unverified; aggregator pages were blocked).
  - Rentman's mobile app is rated 3.4/5 from 14 ratings (S52).
- **For Gearlivo:**
  - Every field job (DELIVER, COLLECT, RETURN, INSPECT, REPAIR steps) must finish on the phone. No "continue on web" dead ends.
  - The owner's phone must be able to approve and to see money (`ApprovalBanner`, `PriceBreakdown`), even though creating a rental stays web-only (H-10).
  - GP-S12 (web counter handover) covers the reverse case.

**F25. Modern B2B quality comes from less chrome, strict alignment, keyboard speed and a safe practice space.**
- **Evidence:**
  - Linear aimed to "reduce visual noise, maintain visual alignment, and increase the hierarchy and density of navigation elements" and cut its theme to three inputs: base, accent and contrast (S54).
  - Stripe lists keyboard shortcuts on "?", surfaces urgent items such as unresolved disputes on Home, and provides sandboxes that do not touch live data (S53).
  - TallyPrime, which Indian accountants know well, is keyboard-first with function keys and a "Gateway" menu (S42).
- **For Gearlivo:**
  - Web gets a "?" shortcut sheet, Enter-to-submit on review pages, and ⌘K.
  - HOM-S01 "Needs you" is Gearlivo's version of Stripe's urgent items: a fixed list, not customisable widgets.
  - The demo workspace (H-14, ONB-008) plays the role of Stripe's sandbox, with a permanent banner.

---

## 3. Market: what our users already know

*(Added at the founder's request.)* Public pages and store listings only. Play Store pages and review aggregators could not be loaded, so review notes come from the iOS App Store only. Treat review counts as small samples.

### 3.1 Apps Indian SMB owners and staff use every day

| App | What the user sees (from the page) | Language | Money / GST | How it keeps things simple | Reviews seen |
|---|---|---|---|---|---|
| **Vyapar** (S38) | Billing, inventory with barcode, POS, WhatsApp bill sharing and reminders; Android, iOS, Windows, Mac | "9+ Language Support" (hi, en, ta, te, mr, gu, bn, kn) | "GST-Ready Billing", e-invoice, e-way bill | "10-Second Invoicing", "No accounting expertise is required", lifetime free mobile plan, works offline and syncs later | Not opened (Play blocked) |
| **Khatabook** (S40) | Two-button ledger per customer, SMS updates, backup, multi-phone | 13 languages on iOS | Simple credit/debit with reminders | One screen per customer and two choices per entry (see S40 description) | 4.7/5 (124k). Praise: "intuitive". Complaint: back-dated entries show at the top, not in date order |
| **myBillBook** (S39) | GST/non-GST invoices, stock alerts, WhatsApp/SMS reminders with UPI links; PC, web, Android, iOS | Not stated on page | GSTR-1/2/3B reports automatically | "Create GST bill in 8 seconds", "100% Free Complete Account Setup" (they set it up for you) | Not opened |
| **Zoho Inventory** (S41) | Serial and batch tracking, barcode scanners, GST invoices, e-way bills; mobile apps | Not listed (page greets "Namaste", "Vanakkam") | GSTIN, HSN/SAC, e-invoicing | Demo account, free webinars; mega-menu marketing nav and an AI chat widget | Not opened |
| **TallyPrime** (S42) | Function-key bar ("F1 Help"), "Gateway of Tally" menu | Not described on page | Deep GST compliance | "Simple and consistent" navigation: learn one task, repeat the pattern everywhere | Not opened |
| **WhatsApp Business** (S43) | Business profile, item list with prices, greeting and away messages | (app-level) | Prices on items | "In just a few taps" | Not opened |
| **IndiaMART seller app** (S44) | Lead Manager with summary bars (unread, missed calls, follow-ups) that open filtered views; offline actions | Not confirmed | — | Tap a count to get its filtered list | Not opened |
| **PhonePe for Business** (S37) | Payment received, announced by voice | 11 app languages, voice in 9+ | Amount spoken aloud | No need to check the customer's phone or SMS | Not opened |

**What these teach about user expectations**
1. **Speed is the promise.** "8 seconds" and "10 seconds" are headline claims (S38, S39). Owners will judge Gearlivo against billing apps, not against rental ERPs.
2. **Their language is normal.** Every mass-market app above ships many Indian languages.
3. **Free setup help is normal.** myBillBook sets up the account for free. Gearlivo's async concierge (D-7) meets this, so say it on the first screen.
4. **Offline works.** Vyapar bills offline and IndiaMART replies offline. Staff will expect to keep working without signal.
5. **A count you can tap.** IndiaMART's summary bars and Khatabook's balances use the same pattern as Gearlivo's `CountTile`, which opens a filtered list. This is already familiar.
6. **WhatsApp is how documents travel.** Vyapar and myBillBook share bills and reminders through WhatsApp. Gearlivo's guardrails ban chat, but sharing a *secure link* through the phone's own share sheet is a user action, not a chat feature (open question §7 Q4).

**Match (familiar)**
- ₹ with en-IN grouping and explicit GST.
- Tap-a-count to open a list.
- A free setup offer.
- Offline-first field work.
- A one-tap share of a link or PDF.
- Keyboard speed on web, for Tally users.

**Do better**
- **Proof.** None of these apps record custody with scan, photos and acknowledgement.
- **Honest sync state.** They say "Instant Cloud Sync" (S38), but none show *queued vs synced* per record.
- **Calmer screens.** Their marketing sites use mega-menus, many modules and chat widgets (S38, S41). Gearlivo should show fewer things.
- **History in the right order** (F22).

### 3.2 Rental software teardown

| | **Booqable** (S45–S48) | **Kivotex** (S49) | **EZRentOut** (S50) | **Rentman** (S51, S52) |
|---|---|---|---|---|
| **Dashboard** | Scheduled pickups, deliveries, returns and pending orders for any period; late orders "clearly marked" | Units screen with counts (42 units, 38 available, 3 on rent, 1 in repair) above a table: Serial, Product, Status, Day rate | "Run the whole day from one screen": available, reserved, out, due back, overdue | Timeline-style availability, crew scheduling board with drag and drop |
| **Booking** | Orders with status, payment and tag filters; availability calendar | Quote → Book → Deposit → Invoice; mid-booking unit swaps | Request-to-order, swaps and returns in the orders view; webstore | Project-based booking, subrentals, shortage prevention |
| **Check-out / check-in** | Scan, or pick items by hand; note damage | Not shown on page | Mobile rent-out and return, scanning, damage photos; offline work logs sync later | Warehouse scanning with QR, barcode or RFID; packing lists |
| **Mobile app** | POS app 2.6/5 (19): create orders, pickups and returns, scan, signatures, Tap to Pay. Complaints: must go to desktop to email documents | "iOS & Android apps" (no detail) | Phone use for rent-outs, returns, scans and photos (alt-text level detail) | 3.4/5 (14): scan in/out with camera or Zebra, schedules, time clock |
| **Setup effort** | 4-step checklist, 14 sub-steps, tax profile first; "Continue setup" in menu; demo video first | Claims ~10 minutes to first booking; 30-day trial, no card; WhatsApp support | Specialist-led rollout; "Go live in weeks, not months" | Personal implementation plan and role training; 30-day trial |
| **Feels modern or dated** | Modern, card-based; each screen has a narrow job | Clean, table-first; the closest to Gearlivo's IT-rental shape, with serials in the first column | Broad ERP: maintenance, GPS, BI, webstore, many integrations; heavy to learn (a user called it "overwhelming", unverified, aggregator blocked) | Modular product plus add-ons (Crew, Inventory, Organize, Equipment Tracking, History Logs); boards and drag-and-drop |
| **Where it asks too much** | Desktop needed for documents; payments and webstore setup inside onboarding | Lead pipeline and "Public & SEO" tier add surface area | Rollout needs a specialist; GPS and telematics are out of Gearlivo's scope (guardrails §1) | Users must understand modules and licences; history is a paid add-on |

**What Gearlivo should take**
- Kivotex's table-first Units screen with counts on top (our `CountTile` row plus `DataTable`).
- Booqable's "today / tomorrow / late" grouping (our HOM-S04 queue).
- Booqable's persistent "Continue setup".
- EZRentOut's "one screen for the day" (our HOM-S01 "Needs you").

**What Gearlivo should avoid**
- Boards and drag-and-drop schedulers (Rentman), which are banned scope anyway.
- Add-on module sprawl in the navigation.
- A mobile app that cannot finish a job.
- Specialist-led rollouts.

### 3.3 Quality references (non-rental)

| Product | What makes it feel simple | Gearlivo use |
|---|---|---|
| **Stripe Dashboard** (S53) | Home shows urgent items first; a fixed sidebar (Balances, Transactions, Customers, Products); pinned and recent shortcuts; "?" shortcut list; sandboxes | Home "Needs you"; ⌘K recents; demo workspace as a sandbox. *Do not copy* Stripe's customisable Home widgets (a builder) |
| **Linear** (S54) | Less chrome colour, strict alignment, dense but ordered navigation, Inter Display headings | Sidebar and table alignment rules; restrained indigo; a heading face option |

---

## 4. Design principles for Gearlivo

Each principle gives a one-line rule, a **Do** and a **Don't**. "(market)" marks principles shaped by §3.

1. **One job per screen in the field. One page per task in the office.**
   - Rule: phones and link pages show one step. Web groups what belongs together (F1, F2).
   - Do: the handover is one step per screen; a new rental is one page with a live summary.
   - Don't: a five-step wizard for something the office does twenty times a day.

2. **Colour means "look here".**
   - Rule: normal states are quiet ink. Only exceptions get colour (F8).
   - Do: "Overdue" in tomato on a page of neutral rows.
   - Don't: a table where every row is green or blue.

3. **Always show the next step.**
   - Rule: every screen has one primary action that names its outcome (F3; PRD §3.4).
   - Do: "Hand over 12 laptops" at the bottom, full width.
   - Don't: three equal buttons, or "Submit" and "OK".

4. **Numbers and serials are the anchor.**
   - Rule: last-4 serials, counts and amounts are the largest, steadiest things on a field screen, in Latin digits (F14, F17).
   - Do: "…3192 · ThinkPad E14 · 7 of 12" in large mono.
   - Don't: hide the serial under a model name, or wrap a number across lines.

5. **Never lie about saving.**
   - Rule: queued, synced, rejected and conflict always use the same words, on the row, not in a toast (F16).
   - Do: "Queued: saved on this device" next to each unit.
   - Don't: a green tick before the server has the rows, or greying out work while offline.

6. **Show the money before you commit, in the way Indian businesses read it.** (market)
   - Rule: show a breakdown with GST stated, en-IN grouping, a review step, and a button that names the amount (F3, F21).
   - Do: "Taxable ₹42,000 · CGST ₹3,780 · SGST ₹3,780 · Total ₹49,560", then "Reserve for ₹49,560".
   - Don't: a bare "₹42,000" that could include GST or not.

7. **Words with icons, in the user's words.** (market)
   - Rule: every icon has a label; copy uses the operator's own words; loanwords stay as people say them (F17, F18, F19).
   - Do: a [scan icon] "Scan" tab label, and "Charger" kept in English inside Hindi text if testing confirms it.
   - Don't: icon-only tabs, jargon like "sync conflict resolution", or literal translations nobody speaks.

8. **Built for thumbs, glare and hurry.**
   - Rule: 56dp field controls, primary at the bottom, high contrast, and dangerous actions away from the thumb (F12, F13, F15).
   - Do: a full-width "Complete" at the bottom and "Report missing" up in the content.
   - Don't: a top-right "Done" or a small destructive icon next to the main button.

9. **Finish where you started.** (market)
   - Rule: a job started on the phone ends on the phone, and a job started at the desk ends at the desk (F24; GP-S12).
   - Do: phone approvals for the owner and a web counter handover.
   - Don't: "Open Gearlivo on a computer to continue."

10. **Teach in place, fast to first value.** (market)
    - Rule: no tours. Use empty states with one action, a grouped checklist with time estimates, sample data one tap away, and free async setup help (F11, F23).
    - Do: "Add your laptops · about 5 minutes", plus a "Continue setup" link in the sidebar.
    - Don't: a five-card intro carousel, or a checklist that hides a prerequisite.

---

## 5. Anti-patterns to avoid

| Anti-pattern | Why it is wrong here | Banned scope? |
|---|---|---|
| A ticket list, task list or "assign anything" queue for work | Work is a typed Smart Action on an asset or rental | **Yes**: guardrails §2.1, PRD §3.3 |
| Kanban board or drag-and-drop scheduler (as in Rentman's planning board) | Turns custody into card-moving, with no proof | **Yes**: DS-021, PLAN §3 |
| A comment box under `ActionTimeline`, or a chat-like history | History is a ledger of typed events | **Yes**: DS-020 |
| A notification bell, unread badge or activity feed | Creates an inbox. Use `ApprovalBanner` and Home "Needs you" | **Yes**: app-shell §2.1, DS C.6 |
| Customer or vendor "conversation" threads on link pages | Link pages do one purpose; rental conversations are IP-gated (H-23) | **Yes**, until B1 and H-23 specs |
| A customisable dashboard widget builder (like Stripe's Home) | A builder; owners need fixed, honest counts | **Yes**: product-vision §7 #11 |
| "Are you sure?" on routine steps | Trains users to click through real warnings (S9) | — |
| Colour-only or greyed-out state | Fails colour-blind users and sunlight; grey looks disabled, not offline (S27) | DS-014 |
| Toasts for essential state | They disappear; queued work must stay visible | DS Appendix G |
| A mobile app that says "finish on desktop" | Gets the 2–3 star reviews competitors get (S48, S52) | — |
| A deck-of-cards intro tour | No measured benefit, adds effort (S14) | — |
| Mega-menus and module sprawl (Zoho, Vyapar marketing nav; Rentman add-ons) | Users must learn the product's structure before their job | — |
| Truncated state badges; uppercase or letter-spaced Indic text | Hides state; breaks conjunct shaping (S36) | DS-059 |
| AI confidence percentages as verdicts | Reads as a decision; AI only proposes | DS-023, Appendix G |
| Asterisk-only required marking, or placeholder-as-label | Causes skipped fields and errors on mobile (S11, S17) | — |

---

## 6. The five biggest changes I would make

These come on top of what the specs already adopted from the ux-review (GP-S12, ONB-S10, bottom Scan button, compact offline banner, Ink + Indigo).

1. **"Quiet normal" state colouring.** Add a `quiet` tone to `StateBadge` and use it in `DataTable` and `RecordList` rows for healthy, expected states (`available`, `out`, `reserved`, `returning`). Colour only exceptions. `RecordHeader` keeps the full role colour. *Touches:* DS Appendix B, DS-014, DS-021, E (StateBadge). *Why:* F8. Without this, a 400-unit fleet table is a wall of green and blue, and "Overdue" stops standing out.

2. **One-page rental creation for everyday use, not only the first rental.** Replace the 5-step GP-S02 wizard on `md`+ with one page: customer, dates, units and rates, with a sticky live `PriceBreakdown` and a check-answers review step before "Reserve for ₹X". Keep the wizard as the narrow-screen fallback. *Touches:* GP-S02, ONB-S10 (same layout), `ConflictAlternatives` inline. *Why:* F2, F3; incumbents promise "8-second" bills (§3.1).

3. **Make the field app a job runner.** For warehouse and technician roles:
   - Home (HOM-S02) opens on "Next job" with a full-width Scan button.
   - Every field control is 56dp.
   - The scan result shows model and last-4 serial in large mono with haptic and sound.
   - Continuous scan shows "7 of 12".
   - Each capture step has a simple line illustration and a fixed "?" help.
   - The owner can approve and see money on the phone.

   *Touches:* SHL-004, HOM-S02, `ScanSheet`, `PrimaryActionBar`, EVD-S01, `ApprovalBanner` on mobile. *Why:* F12–F15, F17, F24.

4. **Bring Hindi (and the top field language of the first customers) to the field screens and link pages first.** Revisit D-4 for **field roles and link pages only**, which is a small string set: shell, HOM-S02, SA-S01/S02, GP-S07, EVD-S01, LNK pages. Ship it with a tested "keep in English" glossary. Owners' web screens can stay English at launch. *Touches:* ADR-0016, H-24/D-4 timing, DS Appendix G. *Why:* F18, F19; every daily-use Indian app ships 9–13 languages (§3.1). Founder decision (§7 Q1).

5. **A setup checklist people finish.** Group ONB-001's 8 fixed items under 3 headings (Set up · Add your laptops · First rental), use GOV.UK statuses ("Cannot start yet" in grey), show time per group, add a sidebar "Continue setup" until activation, and offer free async setup help on the checklist itself. *Touches:* ONB-001, ONB-S01, SHL sidebar, platform-admin concierge (D-7). *Why:* F23; Booqable's 4-step checklist, Kivotex's "10 minutes", myBillBook's free setup (§3).

Close runner-up: **ledger-ordered history** (F22). Sort `ActionTimeline` by when the event happened, and mark entries recorded late.

---

## 7. Open questions

| # | Question | Who decides | Why it matters |
|---|---|---|---|
| Q1 | Should Hindi (and one South Indian language) ship for field screens and link pages at launch, as an exception to D-4? | Founder | F18. English-only field screens are the biggest usability risk for warehouse staff |
| Q2 | Is the `quiet` badge tone acceptable, given ADR-0015 says colour serves state? | Founder + DS writer | F8 changes how often colour appears, not what it means |
| Q3 | A display cut of Inter (Latin headings and `CountTile` numbers only) for a more distinctive feel? | Founder | F9. The `frontend-design` lens favours a characterful heading face; H-4 fixes Inter for UI |
| Q4 | May users share a secure link or PDF through the phone's own share sheet (for example to WhatsApp)? | Founder (guardrails) | §3.1 #6. Familiar to every Indian SMB, but it must not become a chat feature |
| Q5 | Do warehouse staff wear gloves, and what phones do they carry? | Field research with 3–5 operators | F12, ux-review §4.4. The glove need is unverified |
| Q6 | Which English words should stay English in each Indic UI? | Translator + field test | F19. No published study was found |
| Q7 | Should `CountTile` show "₹4.2 lakh" or the full "₹4,20,000"? | Founder + test with owners | F21 |
| Q8 | Optional spoken confirmation after handover (v1.x)? | Founder | F20 |
| Q9 | Is the Twilio Paste docs site retired (paste.twilio.design redirects to GitHub)? | Nobody; recheck later | S25. Paste is one of the founder's named references |
| Q10 | Which product is "RentInvoice"? | Founder | §1. No official site found, so it is not in the teardown |
| Q11 | Run a 5-person hallway test of the GP-S07 handover on a ₹8–10k Android phone in sunlight before the RN UI spike verdict (2026-11-20, missed; superseded 2026-12-03: deferred)? | Founder | Turns F12–F15 from guidance into evidence |
