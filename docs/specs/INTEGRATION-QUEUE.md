# Integration queue (Wave 5)

Decisions recorded 2026-10-28: **H-25** rent owed from the contract start date; **H-26** a vendor-held unit is `repair` with custodian `vendor`.

Cross-spec changes requested by one spec writer for a spec they don't own. The integrator applies them in Wave 5, or earlier if they block something. Each row cites the requesting spec section.

| # | Target spec / file | Change | Requested by | Status |
|---|---|---|---|---|
| 1 | smart-actions, Appendix C (EXTEND eligibility) | Include `partially_returned` rentals, not only `active` | extensions §5.z | **Done** (Wave 5) |
| 2 | smart-actions, SA-003 (`requested → proposed`) | Allow the operator to narrow lines and adjust the date when proposing from a customer request | extensions §5.z | **Done** (Wave 5) |
| 3 | commands-and-sync §5.1 | Register `rental.amendDates.propose`, `rental.amendDates.approve` (thin alias of `action.approve`), `extension.decline` (online) and `extension.request` (link-api) | extensions §5.x | **Done** (Wave 5) |
| 4 | app-shell (link bundle) | Load the `exn.link.` copy namespace in the external link bundle | extensions §5.z | **Done** (Wave 5) |
| 5 | _vocabulary.md | Outcome `dates_shortened`; cancel reason `declined`; `extension.decline_reason` (`unit_unavailable`, `not_approved`, `return_required`) | extensions §5.z | **Done** (Wave 5) |
| 6 | commands-and-sync §5.2 | Add `UPLOAD_EXPIRED`, `TERMS_TEMPLATE_MISSING`, `ACCESSORY_UNRESOLVED`, plus the WSP / CAT / CUR / LNK / SA error codes listed in their §5.x | Wave 2 specs §5.x | **Done** (Wave 5) |
| 7 | commands-and-sync §5.1 | Add the Wave 2 commands from WSP, CAT, CUR, LNK, SA, GP (`contract.render`, `handover.acknowledgeOnDevice`) and EVD (`evidence.abortUpload`, `vendor.evidence.presignParts`) | Wave 2 specs §5.x | **Done** (Wave 5) |
| 8 | smart-actions | Confirm DELIVER completes when the last line's handover completes (per-line `handover.complete`) | rental-golden-path §5.z | **Done** (Wave 5) |
| 9 | app-shell | Uploads: fold the entry into "Unsynced changes" or deep-link to it | evidence-video-ai §5.z | **Done** (Wave 5) |
| 11 | rental-golden-path | `rental.reserve` carries a `preview_hash` and handles `PRICE_CHANGED` (re-preview, then show the delta) | rental-finance §5.z | **Done** (Wave 5) |
| 12 | customers | Add `preferred_locale` to contacts (also needed for H-24 notices) | rental-finance §5.z | **Done** (Wave 5) |
| 13 | extensions | Call `postExtensionDelta` when an extension is approved | rental-finance §5.z | **Done** (Wave 5) |
| 14 | workspace-and-team Appendix A | Add `pricePolicy.manage`, `charge.propose`, `charge.approve`, `charge.reject`, `charge.reverse`, `payment.reverse`, `invoice.manage`, `invoiceTemplate.manage` | rental-finance §5.x | **Done** (Wave 5) |
| 15 | commands-and-sync §5.1/§5.2 | RF commands, incl. `charge.reverse` and `invoiceTemplate.update`; 10 RF error codes | rental-finance §5.x | **Done** (Wave 5) |
| 16 | _vocabulary.md §3 vs asset-catalog | Decide where a vendor-held unit sits: `repair` with custodian `vendor` (vendors' choice) or `out`. Align the vocabulary wording and the CAT transitions | vendors §5.z, VEN-OQ-02 | **Done** (Wave 5) |
| 17 | smart-actions §5.z | Vendor cost approval uses `vendorAssignment.cost.*` on the shared approval function (SA-032), because `action.amend` is blocked while `executing` (SA-029) | vendors §5.z | **Done** (Wave 5) |
| 18 | customers | Extend contact verification to vendor contacts | vendors §5.z | **Done** (Wave 5) |
| 19 | workspace-and-team Appendix A / CMD registries | VEN permission keys (`vendor.manage`, `vendorAssignment.manage`, `.verify`, `.cost.approve`, `vendor.handoff`, `vendor.receiveBack`); VEN commands and errors | vendors §5.x | **Done** (Wave 5) |
| 20 | smart-actions | `action.propose` accepts `supersedes_action_id` (REPAIR → REPLACE); rename proposed completion commands to `repair.recordResult`, `repair.verify`, `replacement.complete` | service-and-replacement §5.z | **Done** (Wave 5) |
| 21 | rental-golden-path | `swap_id` on custody movements; an add-replacement-line function; a mark-ready blocker for open repair | service-and-replacement §5.z | **Done** (Wave 5) |
| 22 | workspace-and-team Appendix A / CMD registries | SVC commands (incl. `issue.report` via `public_code`), 4 errors, 7 permission keys | service-and-replacement §5.x | **Done** (Wave 5) |
| 23 | app-shell | Add a Search icon to mobile headers (Home, Assets, Actions) | search-and-history §5.z | **Done** (Wave 5) |
| 24 | commands-and-sync §3 sync rules | Per-role history projection, `actor_directory` and `history_meta` streams | search-and-history §5.x | **Done** (Wave 5) |
| 25 | workspace-and-team Appendix A | `history.export`, `audit.read` (owner only) | search-and-history §5.x | **Done** (Wave 5) |
| 26 | prototype | ⌘K palette: results are records only. Drop the "History" group, or keep it only if SRH-OQ (history searchable) becomes yes | search-and-history | **Done** (History group removed from prototype palette) |
| 27 | design-system DS-043 lint | Scoped exception for `MessageList` and `MessageDraft`, valid ONLY inside rental-messaging (H-23) | rental-messaging §5.y | **Done** (Wave 5) |
| 28 | secure-links LNK-043 | "No message box" gets an exception for `link.purpose = conversation` only | rental-messaging §5.z | **Done** (Wave 5) |
| 29 | vendors | "No message thread" gets an exception for the assigned vendor's subject conversation | rental-messaging §5.z | **Done** (Wave 5) |
| 30 | _vocabulary.md / CMD / Appendix A | Link purpose `conversation`; notice types `conversation_message_waiting` and `conversation_opened`; 12 MSG commands (incl. `message.sendFromLink`), 11 errors, 7 permission keys (A.9) | rental-messaging §5.x | **Done** (Wave 5) |
| 31 | New ADR | WhatsApp access path (direct Cloud API vs BSP) before any MSG code | rental-messaging MSG-OQ-06 | Deferred (behind the IP gate, H-23) |
| 32 | customers | Phone verification (OTP to phone, needs DLT for SMS), needed by the receptionist (AVR-OQ-05) and WhatsApp consent (rental-messaging) | ai-voice-receptionist + rental-messaging §5.z | **Done** (Wave 5) |
| 33 | design-system | Composites `TranscriptView`, `AudioPlayer`, `UsageMeter` | ai-voice-receptionist §5.y | **Done** (Wave 5) |
| 34 | _vocabulary.md / CMD / Appendix A | AVR enums (identity level, outcome, flag, handoff reason, callback status and reason), `ai.proposal.source = voice`; 7 commands + `telephony.event.ingest`; 6 errors incl. `IP_GATE_CLOSED`; 4 permission keys | ai-voice-receptionist §5.x | **Done** (Wave 5) |
| 35 | workspace-and-team / customers | Org default locale in `org.settings.update`; `preferred_locale` per contact (also #12) | notifications §5.z | **Done** (Wave 5) |
| 36 | secure-links | Use `preference.optOut` (not `notice.preference.optOut`) | notifications §5.x | **Done** (Wave 5) |
| 37 | _vocabulary.md / CMD / Appendix A | Notice types `contact_changed`, `link_issued`, `member_invite`; status `suppressed`; `suppression_reason`, `failure_reason`; NTF commands, 3 errors, 4 permission keys | notifications §5.x | **Done** (Wave 5) |
| 38 | service-and-replacement SVC-050 | Allow up to 2 fixed, optional in-form clarifier questions (ITK) | ai-intake §5.z | **Done** (Wave 5) |
| 39 | _vocabulary.md / CMD / Appendix A | ITK commands (`ai.intake.create`, `.retry`, `ai.proposal.accept` with optional `edits`, `.reject`), 5 errors, `ai.proposal.review` + `ai.intake.create` (owner and operations), 6 display enums | ai-intake §5.x | **Done** (Wave 5) |
| 40 | COVERAGE | Consider moving CFG-04 (extra categories) from ALA to asset-catalog; FND-07 extends P0 `export.request` (RPT-03), not a replacement | outlines O1–O7 | Open (founder review) |
| 41 | _vocabulary.md | Future notice types `pickup_reminder`, `invoice_due`, `vendor_promise_overdue`, `appointment_confirmed`; evidence kind `voice_note` (add when promoted) | outlines O8–O13 | Deferred to promotion |
| 42 | COVERAGE note | COM-06 branding extends the P0 sender identity rules (NTF-039/040); ownership unchanged | reminders-and-channels | Noted |
| 43 | asset-catalog, customers, rental-golden-path | Honour a `voided` flag set by `import.revert` (compensating events, no deletes) | onboarding-and-import §5.z | **Done** (Wave 5) |
| 44 | design-system / CMD / Appendix A / vocabulary | Composites `WizardSteps`, `FileDropzone`; 7 ONB commands, 9 errors; `import.run`, `import.revert`, `demo.manage`; import/org enums | onboarding-and-import §5.x | **Done** (Wave 5) |
| 45 | PLAN H-15 vs CAT-011 | H-15 lists retired units as importable; CAT-011 excludes retired from uniqueness. ONB skips retired rows: align H-15 wording | onboarding-and-import | **Done** (H-15 amended) |
| 46 | rental-messaging | MST-005 conflicts with MSG-006: reword the test | home-and-reports §5.z | **Done** (Wave 5) |
| 47 | asset-catalog, rental-finance, others | Expose the Home exception selectors (X07, X09, X02 charges…) per Appendix A | home-and-reports §5.z | **Done** (Wave 5) |
| 48 | design-system / CMD / Appendix A / vocabulary | `homeSeverity` badge group, web inline `RecordList`, `CountTile` caption/derived slots; `export.request`; `EXPORT_EXPIRED`, `EXPORT_NOT_READY`; export/home enums | home-and-reports §5.x | **Done** (Wave 5) |
| 49 | service-and-replacement / vendors | `repair.verify` is a thin alias of `vendorAssignment.verify` (single handler for the vendor route) | CMD registry | **Resolved** (integrator) |
| 50 | rental-messaging | `IP_GATE_CLOSED` = IP gate not passed; `MESSAGING_DISABLED` = org messaging flag off. MSG adopts this wording at approval | CMD registry | **Resolved** (integrator) |
| 51 | secure-links LNK-OQ-09 | `return.request` (recipient "Request return") has no owner. Proposed owner: rental-golden-path (it creates a COLLECT/RETURN proposal) | CMD registry | Open (founder review) |
| 52 | commands-and-sync §5.1 | Remove the legacy umbrella row `rental.amendDates` at approval (`.propose`/`.approve` are the real commands) | CMD registry | Open (at approval) |
| 53 | secure-links | `CONTACT_UNVERIFIED` is 409 (customers owns the code) | CMD registry | **Done** |
| 54 | COVERAGE.md (HND-07 text), reminders-and-channels §1/§2/§4/RCH-OQ-03, PRD HND-07 wording | CBH now says "collection window" instead of "pickup appointment" (a courier's "pickup" is a different thing). Applied inside the CBH outline only. Other places still say "pickup": COVERAGE HND-07, RCH ("pickup/delivery appointment", `pickup_reminder`), and the PRD wording (an open question, not edited) | courier-and-bulk-handover research | Open (founder review) |
| 55 | _vocabulary.md / CMD registry | CBH proposes `collection.propose` and `collection.confirm` (were `pickup.propose`, `pickup.confirm`) and link purpose `collection_window` (was `pickup_slot`). None is registered yet. If accepted, row 41's `pickup_reminder` becomes `collection_reminder`. Register at promotion | courier-and-bulk-handover research | Open (founder review) |
| 56 | prototype (`insights`) | The chart shows a target line. INS-K15 now says there is no default target (the owner sets one, hidden until set) and utilization uses a neutral colour, not green and red. Prototype is not edited in Wave 6 | insights-and-analytics research | Open (founder review) |
| 57 | workspace-and-team Appendix A (role matrix) | PTR-K09: a permission key added after a custom role was saved is off for that role until the owner turns it on. State this in the matrix governance so every new key follows it | policies-templates-and-custom-roles research | Open (founder review) |
| 58 | workspace-and-team (org settings) | PTI-K12 needs a per-org flag "e-invoice applies" (so the app never calls a Gearlivo PDF the final invoice). Add to org settings when PTI is promoted | payments-and-tax-invoices research | Open (founder review) |
| 59 | _vocabulary.md | Terms for promotion: CBH reference fields `eway_bill_no`, `delivery_challan_no`; PPU PO line short-close reasons (vendor short-supply, cancelled, wrong item); INS "fleet days", "rentable days", "downtime"; the RCH fixed "notices only" answer to inbound messages (needs a notice type). Add on promotion | CBH, PPU, INS, RCH research | Open (founder review) |
| 60 | smart-actions SA-OQ-01 | PPU-OQ-07 (solo-owner PO approval) must match whatever SA-OQ-01 decides for a solo owner | parts-and-purchasing research | Noted |
| 61 | Non-overlap verdicts | Research notes for data-export-and-integrations, corporate-client-access and policies-templates-and-custom-roles say "RESHAPE → CLEAR". The outlines keep RESHAPE (the reshape is in the outline) and now add "CLEAR after the reshape, per the research note". The other ten verdicts already agree | Wave 6 integrator | Noted |
| 62 | reminders-and-channels RCH-K04 | Accepted: a fixed automatic "This number sends notices only" answer to any inbound WhatsApp or SMS message, with the support phone (WhatsApp policy asks for a human path). Nothing inbound is read or stored beyond opt-out keywords. Founder to confirm this stays inside guardrails §2 and the H-23 line that inbound is not read. No change was rejected under the ticket/board/comment/chat/thread/inbox/email-intake or PRD §5.1 rules | reminders-and-channels research | Open (founder review) |
| 10 | Open-question IDs | Rename any remaining bare `OQ-` references | PLAN H-19 | Done for all written specs |
