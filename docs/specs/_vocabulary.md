# Shared vocabulary

- **Status:** Accepted (Wave 0), 2026-10-27
- **Writer:** integrator only. Specs propose changes in their own §5.z.
- **Rule:** every spec uses these exact names (enum values, composite names, command names). The design system maps **every enum value** to a `StateBadge` role, icon and label.

## 1. ID conventions

| Kind | Format | Example |
|---|---|---|
| Requirement | `<PFX>-001` | `CAT-004` |
| Acceptance test | `<TPFX>-001` | `CTT-004` |
| Screen | `<PFX>-S01` | `GP-S03` |
| Open question | `<PFX>-OQ-01` | `SA-OQ-02` |
| Outline key rule | `<PFX>-K01` | `RBS-K03` |
| Copy key | `<pfx>.<screen>.<element>` (lowercase) | `gp.handover.scanTitle` |
| Permission | `<resource>.<verb>` | `rental.reserve` |

Existing IDs are never renumbered; new ones are appended. Registered prefixes are listed in the [spec index](README.md). Prefixes must not collide with PRD prefixes (`FND AST CUS RNT ACT HND SRV VND FIN COM AI RPT CFG`).

## 2. Roles

`owner` · `operations` · `warehouse` · `technician`. Custom roles (CFG-02, P1) are composed from existing permissions.

External actors are not users: `recipient` and `vendor` act only through [capability links](#8-links).

## 3. Assets

**Stored state** (`asset.state`, decision H-6):

| Value | Meaning |
|---|---|
| `available` | Ready and at a stock location. Eligibility for a date window also needs no overlapping reservation (GP-006). |
| `out` | With a customer: delivering staff or a recipient only (see custody). Never a vendor (H-26) |
| `inspection` | Returned or received back; quarantined until marked ready |
| `repair` | Being repaired, in-house or vendor-held. The custodian tells them apart: `stock_location` or `staff` in-house, `vendor` with a vendor (H-26) |
| `retired` | Permanently out of the fleet |
| `lost` | Missing; can be marked found |

**Derived labels** (computed, never stored):

| Label | Rule |
|---|---|
| `reserved` | `available` **and** has a `held` reservation starting in the future |
| `returning` | `out` **and** has a COLLECT or RETURN action in `executing` |
| `overdue` | `out` **and** its rental line's end date is before today (org timezone), not returned |
| `awaiting acknowledgement` (code `awaiting_acknowledgement`; copy key `awaitingAcknowledgement`) | `out` **and** custodian is the delivering staff member (GP-015 → GP-016) |

**Condition grade:** `A` (as new) · `B` (minor wear) · `C` (visible wear, fully working) · `D` (functional defect). A failed inspection keeps the asset unavailable regardless of grade.

**Custody custodian types:** `stock_location` · `staff` · `recipient` · `vendor`.

A vendor-held unit is `repair` with custodian `vendor`. The transitions `available → repair`, `inspection → repair` (hand-off) and `repair → inspection` (receipt) are performed by `vendor.handoff` and `vendor.receiveBack`. The `overdue`, `returning` and `awaiting acknowledgement` labels never apply to it.

**Movement method:** `scan` · `manual` (with reason) · `link_ack` · `signature` · `opening_balance` (H-15) · `system`.

## 4. Rentals

| Entity | Values |
|---|---|
| `rental.status` | `draft` · `reserved` · `active` · `partially_returned` · `completed` · `cancelled` (GP-008) |
| `rental_line.status` | `reserved` · `out` · `returned` · `released` (cancelled before dispatch) |
| `reservation.status` | `held` · `active` · `ended` · `released`. Overlap is blocked for `held` and `active` (ADR-0001) |
| `rate_basis` | `daily` · `weekly` · `monthly` |

## 5. Smart Actions

| Entity | Values |
|---|---|
| `action.type` | `DELIVER` · `COLLECT` · `RETURN` · `INSPECT` · `REPAIR` · `REPLACE` · `EXTEND` |
| `action.state` | `requested` · `proposed` · `approved` · `assigned` · `executing` · `verified` · `completed` · `blocked` · `cancelled` |
| `action.blocked_reason` | `awaiting_stock` · `awaiting_vendor` · `awaiting_customer` · `awaiting_approval` · `awaiting_parts` |
| `action.origin` | `operator` · `ai_proposal` · `link_request` · `system` |

| `action_event.kind` | `requested` · `proposed` · `auto_approved` · `approved` · `rejected` · `assigned` · `reassigned` · `started` · `blocked` · `unblocked` · `amended` · `amendment_approved` · `amendment_rejected` · `effect_recorded` · `evidence_attached` · `verified` · `verification_failed` · `vendor_reported` · `completed` · `cancelled`. Added by vendors: `vendor_assigned` · `vendor_accepted` · `vendor_declined` · `vendor_promise_updated` · `handed_to_vendor` · `received_from_vendor` · `reopened`. Added by service-and-replacement: `report_attached` · `quarantined` · `replacement_reserved` · `replacement_released` · `diagnosis_recorded` · `cost_recorded` · `swap_closed` |
| `action.outcome_code` (by type) | DELIVER `delivered_acknowledged` · COLLECT and RETURN `returned` · INSPECT `inspection_passed`, `inspection_failed` · REPAIR `repaired`, `not_repairable`, `no_fault_found` · REPLACE `replacement_delivered` · EXTEND `dates_extended`, `dates_shortened` |
| `action.cancel_reason` | `withdrawn` · `no_longer_needed` · `customer_changed_mind` · `superseded` · `rejected` · `declined` (a customer request declined by staff). System-only: `rental_cancelled` · `asset_retired` · `asset_lost` |
| `action.decision_reason` (reject) | `not_needed` · `wrong_details` · `cost_too_high` · `policy` |
| `action.approval_reason` (auto-approval) | `reserved_rental` · `active_rental` · `no_approval_point` · `point_off` · `below_threshold` |

`verified` means the outcome evidence has been checked by an authorized internal user. It is required before `completed` wherever the smart-actions spec says so (always for vendor-executed REPAIR, VND-05). Exact transitions are owned by `smart-actions`.

## 6. Commands and sync

| Entity | Values |
|---|---|
| Command status (CMD-014) | `pending` · `queued` · `synced` · `rejected` |
| Command path (CMD-004) | `online-only` · `offline-capable` · `link-api` |
| Error codes | Registry in [commands-and-sync §5.2](commands-and-sync/spec.md#52-error-code-registry) |

User-facing labels: `pending` → "Reserving…" / "Saving…" (verb per command) · `queued` → "Queued: saved on this device" · `synced` → "Synced" · `rejected` → "Rejected: \<reason\>".

## 7. Evidence and AI

| Entity | Values |
|---|---|
| `evidence.status` | `captured` (local only) · `uploading` · `stored` · `integrity_failed` · `invalid_media` · `upload_expired` · `superseded` |
| `evidence.kind` | `photo` · `video` · `document` · `signature` |
| `evidence.step` | `dispatch` · `handover` · `return` · `inspection` · `repair` · `vendor_pickup` · `vendor_completion` · `issue_report` · `catalog` (asset photos) |
| `ai.condition_finding.type` | `missing_angle` · `wrong_device` · `serial_unreadable` · `poor_quality` · `new_damage` · `missing_item` |
| Finding status (human or AI) | `undecided` · `confirmed` · `dismissed` |
| `ai.proposal.status` (intake) | `draft` · `accepted` · `edited_and_accepted` · `rejected` · `expired` |
| `ai.intake.source` (also `ai.proposal.source`) | `link_report` · `staff_note` · `voice` (`voice` is IP-gated, H-23) |
| `ai.intent` | `report_fault` · `request_replacement` · `request_extension` · `request_return` · `unsupported` |
| `ai.missing_fact` | `which_device` · `when_started` · `accessory_involved` · `requested_end_date` · `requested_return_date` · `fault_details` |
| `ai.intake.skip_reason` | `ai_disabled` · `quota_reached` · `locale_below_threshold` · `provider_unavailable` · `timeout` · `no_suggestion` |
| `ai.proposal.reject_reason` | `wrong_device` · `wrong_intent` · `not_needed` · `other` |
| `ai.fact.validation` | `matches_scope` · `not_in_scope` · `near_match` · `unreadable` · `out_of_range` · `ambiguous` |
| `ai.urgency` | `normal` · `high` |
| `ai.confidence_band` | `high` · `medium` · `low` |

The ai-intake enums are display and audit values, not states of any entity.

## 8. Links

| Entity | Values |
|---|---|
| `link.purpose` | `handover_ack` · `recipient_device_page` · `issue_report` · `extension_request` · `vendor_assignment` · `vendor_upload` · `preference_opt_out` · `conversation` (IP-gated, H-23) |
| `link.state` | `active` · `used` · `expired` · `revoked` |
| `link.revoke_reason` | `manual` · `reissued` · `resource_closed` |
| Audit actor type | `user` · `link` · `system` |

## 9. Discrepancies

| Entity | Values |
|---|---|
| `discrepancy.type` | `accessory_missing` · `custody_fact_rejected` (CMD-022) · `wrong_unit_returned` · `serial_mismatch_override` |
| `discrepancy.status` | `open` · `resolved` |
| `discrepancy.resolution` | `found` · `charged_via_deposit` · `written_off` · `data_corrected` |

Discrepancies are typed and linked to an asset or rental line. They have no comment thread ([guardrails §2](../product/scope-and-guardrails.md#2-employer-non-overlap-hard-rule)).

## 10. Money

| Entity | Values |
|---|---|
| `ledger_entry.type` | `deposit_held` · `deposit_released` · `deposit_adjusted` · `charge_posted` · `payment_recorded` · `reversal` |
| `charge.kind` | `rent` · `extension` · `late_fee` · `damage` · `missing_accessory` · `service`. A `charge_posted` entry carries its `charge.kind` |
| `charge.state` | `proposed` · `posted` · `rejected` · `reversed` |
| `charge.decision_reason` (reject) | `not_chargeable` · `wrong_amount` · `waived` · `withdrawn` |
| `charge.amount_reason` (amount differs from the estimate) | `partial_waiver` · `grace_given` · `extra_damage` · `other` |
| `payment.method` | `upi` · `neft` · `cash` · `cheque` |
| `payment.reversal_reason` | `bounced_cheque` · `wrong_customer` · `wrong_amount` · `duplicate` · `other` |
| `charge.reversal_reason` | `wrong_amount` · `charged_in_error` · `customer_dispute_resolved` · `other` |
| `invoice.state` | `draft` (the only P0 value; FIN-10 adds issued states) |
| `price_policy.window` (derived) | `scheduled` · `active` · `ended` |
| Amount qualifier (display) | `estimated` · `billed` · `collected` |
| Currency | INR only in P0; stored as integer paise; displayed with `en-IN` grouping (₹1,50,000) |

## 11. Notices

| Entity | Values |
|---|---|
| `notice.type` (fixed, code-defined) | `rental_reserved` · `handover_acknowledged` · `line_returned` · `return_due_soon` · `return_overdue` · `action_status_changed` · `otp` · `contact_changed` · `link_issued` · `member_invite` · `conversation_message_waiting` (IP-gated) · `conversation_opened` (IP-gated) |
| `delivery_attempt.status` | `queued` · `sent` · `delivered` · `bounced` · `failed` · `suppressed` (not sent, with a reason) |
| `delivery_attempt.suppression_reason` | `no_verified_contact` · `recipient_inactive` · `opted_out` · `email_disabled` · `fact_changed` · `address_undeliverable` |
| `delivery_attempt.failure_reason` | `provider_unavailable` · `expired_unsent` · `invalid_recipient` · `provider_rejected` · `bounced` · `provider_suppressed` |
| Channel | `email` (system email via Resend, outbound only) · `whatsapp` (approved templates; consent + DLT; P1) · `voice` (AI receptionist; IP-gated) |

## 12. Design-system composites

Defined only in `design-system`. Names and slots are identical on web and mobile:

`StatusChip`, `StateBadge`, `RecordHeader`, `DetailLayout`, `PrimaryActionBar`, `DisabledReason`, `ConfirmDangerous`, `AssetCard`, `ScanSheet` (mobile), `ScanField` (web), `AccessoryChecklist`, `EvidenceCapture`, `EvidenceUploader`, `EvidenceGrid`, `AISuggestionPanel`, `AIProposalCard`, `ActionTimeline`, `MoneyAmount`, `PriceBreakdown`, `ApprovalBanner`, `ConflictAlternatives`, `DiscrepancyList`, `OrgDate`, `DateRangeField`, `SignaturePad`, `CountTile`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `OfflineBanner`, `StaleLabel`, `LinkPageShell`, `OtpStep`, `DataTable` (web), `RecordList` (mobile).

## 13. Reserved cross-spec command names

To prevent naming collisions before the owning spec is written:

| Command | Owner spec | Path |
|---|---|---|
| `pricing.preview` (read) | rental-finance | online |
| `issue.report` | service-and-replacement | link-api |
| `extension.request` | extensions | link-api |
| `rental.amendDates.propose` / `.approve` | extensions | online |
| `vendor.accept` / `.decline` / `.updatePromise` / `.reportDone` | vendors | link-api |
| `vendor.handoff` / `vendor.receiveBack` | vendors | offline-capable |
| `link.resolve` / `link.otp.request` / `link.otp.verify` | secure-links | link-api |
| `ai.proposal.accept` / `ai.proposal.reject` | ai-intake | online |
| `contract.render` | rental-golden-path | online |
| `export.request` | home-and-reports | online |
| `import.upload` / `.validate` / `.commit` / `.revert` | onboarding-and-import | online |
| `notice.retry` | notifications | online |
| `history.fetchOlder` (read) | search-and-history |
| `importTemplate.save` / `demo.create` / `demo.remove` | onboarding-and-import | online | online |

## 14. Languages (H-24)

| Entity | Values |
|---|---|
| `locale` | `en-IN` · `hi-IN` · `te-IN` · `ta-IN` · `kn-IN` · `mr-IN` · `bn-IN` |
| Locale fallback | user preference → org default → `en-IN` |
| `language_detection.kind` | `native_script` · `romanised` · `code_mixed` |
| AI language status (per locale) | `available` · `below_threshold` (UI works; AI shows "Not available in this language yet") |

## 15. Rental conversations (H-23, IP-gated)

| Entity | Values |
|---|---|
| `conversation.subject_type` | `rental` · `asset` · `action` (every conversation belongs to exactly one) |
| `conversation.participant_role` | `staff` · `customer_contact` · `recipient` · `vendor` (no staff-only conversations) |
| `message.channel` | `link_page` · `whatsapp` · `voice_transcript` |
| `message.direction` | `inbound` · `outbound` |
| `message.ai_status` | `none` · `summarised` · `proposal_created` |
| `conversation.status` | `open` · `closed` |
| `messaging_consent.status` | `active` · `revoked` |
| `message.translation_mode` | `original_only` · `reviewed_translation` · `approved_template` · `attested` |
| `whatsapp.window` (derived) | `open` · `closed` |

## 16. Record flags

| Flag | Meaning |
|---|---|
| `voided` | Set by `import.revert` (ONB-040) on a record the import created. The record stays for audit, with compensating events and no deletes. A voided record is excluded from lists, search, sync, uniqueness checks (CAT-009) and counts, its serial is free for reuse, and its business ID is never reused (CAT-008). Honoured by asset-catalog, customers and rental-golden-path. Search and History show "Imported" on records an import created |

## 17. Assets and catalog additions

| Entity | Values |
|---|---|
| `asset.category` | `laptop` · `desktop` · `monitor` · `accessory` |
| `asset.retire_reason` | `end_of_life` · `sold` · `written_off` · `unrepairable` |
| `asset_event.kind` | `created` · `updated` · `state_changed` · `moved` · `condition_recorded` · `photo_added` · `label_generated` |
| Condition source | `catalog` · `handover` · `return` · `inspection` |

## 18. Customers

| Entity | Values |
|---|---|
| `contact_version.status` | `pending_verification` · `active` · `superseded` · `cancelled` · `expired` (plus the event `erased`) |
| `contact_version.verification_method` | `code` · `carried` |
| `recipient.status` | `active` · `inactive` |

## 19. Vendors

| Entity | Values |
|---|---|
| `vendor.trade` | `laptop_repair` · `mobile_tablet` · `display_panel` · `printer_peripheral` · `camera_av` · `network_server` · `general_electronics` · `courier` |
| `vendor_assignment.status` | `offered` · `accepted` · `declined` · `with_vendor` · `reported_done` · `received_back` · `reopened` · `verified` · `withdrawn` |
| `vendor.decline_reason` | `cannot_repair` · `no_capacity` · `cost_too_high` · `wrong_trade` · `other` |
| `vendor.promise_reason` | `parts_delay` · `workload` · `diagnosis_changed` · `other` |
| `vendor.reopen_reason` | `inspection_failed` · `wrong_device` · `evidence_insufficient` · `work_incomplete` · `cost_dispute` |
| `vendor.withdraw_reason` | `chose_other_vendor` · `no_longer_needed` · `vendor_unreachable` · `entered_by_mistake` |
| `vendor.cost_reason` | `parts_extra` · `labor_extra` · `diagnosis_changed` · `other` |

## 20. Service and replacement

| Entity | Values |
|---|---|
| `fault.category` | `wont_charge` · `wont_turn_on` · `screen` · `keyboard_trackpad` · `damage` · `slow_or_software` · `accessory_problem` · `other` |
| `diagnosis.cause`, `repair.part_type` | Lists in [service-and-replacement Appendix B](service-and-replacement/spec.md) |
| `repair.cost_kind` | `part` · `labour` |
| `replace.reason` | `fault` · `damage` · `customer_request` |
| `service.quarantine_reason` | `fault_reported` · `fault_found` |
| `issue_report.reporter_kind` | `recipient_link` · `public_qr` |
| `reporter_match` (derived) | `unverified` · `email_matches_recipient` |
| `swap.progress` (derived) | `awaiting_delivery` · `awaiting_collection` · `closed` · `closed_unrecovered` |

## 21. Extensions

| Entity | Values |
|---|---|
| `extension.decline_reason` (customer-facing, translated per locale) | `unit_unavailable` · `not_approved` · `return_required` |

Extension decisions use the existing `notice.type` `action_status_changed`. The outcome `dates_shortened` and cancel reason `declined` are in §5.

## 22. History, search and audit

| Entity | Values |
|---|---|
| `history.class` | `state` · `custody` · `money` · `evidence` · `action` · `contact` · `admin` |
| `history.actor_kind` | `user` · `system` · `recipient_link` · `vendor_link` |
| `history.record_type` | `asset` · `rental` · `action` · `customer` · `recipient` · `vendor` · `org` |
| `search.result_type` | `asset` · `rental` · `customer` · `recipient` · `action` · `vendor` |

## 23. Home and export

| Entity | Values |
|---|---|
| `export.status` | `queued` · `running` · `ready` · `failed` · `expired` |
| `export.dataset` | `rental_lines` |
| `home.row_type` | `X01` … `X21` (catalogue in [home-and-reports Appendix A](home-and-reports/spec.md)) |
| `home.severity` | `attention` · `warning` · `info` |

## 24. Onboarding and import

| Entity | Values |
|---|---|
| `import.kind` | `assets` · `customers` · `recipients` · `opening_handover` |
| `import.status` | `uploaded` · `validated` · `committing` · `committed` · `failed` · `reverted` · `discarded` |
| `import.row_status` | `ready` · `warning` · `error` · `skipped` · `created` |
| `import.duplicate_policy` | `skip` · `keep_first` · `reject_file` · `create_anyway` (customers only) |
| `import.model_policy` | `reject_rows` · `create_models` |
| `org.kind` | `real` · `demo` |
| `demo.status` | `seeding` · `ready` · `removing` |
| `onboarding.item` | `workspace` · `invite_team` · `add_models` · `add_assets` · `add_customer` · `print_labels` · `first_rental` |

## 25. AI voice receptionist (IP-gated, H-23)

| Entity | Values |
|---|---|
| `call.identity_level` | `unknown` · `caller_id_matched` · `verified` |
| `call.outcome` | `faq_answered` · `proposal_created` · `transferred` · `callback_flagged` · `voicemail` · `declined_out_of_scope` · `abandoned` · `quota_blocked` |
| `call.flag` | `identity_risk` · `injection_signal` · `policy_block` · `urgent` · `repeat_call` · `caller_disconnected` |
| `call.handoff_reason` | `caller_request` · `low_confidence` · `repeated_misunderstanding` · `angry_caller` · `emergency` · `out_of_scope` · `injection_signal` · `max_duration` · `language_unavailable` |
| `call.callback_status` | `needed` · `scheduled` · `done` · `cancelled` |
| `call.callback_reason` | `no_human_available` · `outside_hours` · `caller_requested` · `unverified_caller` · `low_confidence` · `intake_unavailable` · `provider_down` · `quota_reached` |
| `receptionist.after_hours_mode` | `ai_intake` · `voicemail_only` |
| `receptionist.identity_method` | `otp` · `security_question` |

`ai.intake.source` gains `voice` (§7). The OTP step-up for calls uses `notice.type` `otp` and the link-less purpose `call_step_up`.

## 17. Contact and channel fields (Wave 5, from customers)

| Field | Meaning |
|---|---|
| `contact.locale` | Preferred locale of a customer, recipient or vendor contact. One of §14 `locale`. Fallback: org default, then `en-IN` |
| `contact.phoneVerified` | `true` once the phone number has been verified by OTP. Phone OTP needs `sms.dlt_registered` |
| `sms.dlt_registered` | Org-level flag. SMS (OTP or notices) may be sent only when the TRAI DLT sender and templates are registered. Until then, email OTP is the verification path |

Phone verification mechanism: customers (CUR-041..047). WhatsApp consent record: rental-messaging (IP-gated).
