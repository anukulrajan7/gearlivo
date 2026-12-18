# Shared vocabulary

- **Status:** Accepted (Wave 0), 2026-10-27
- **Amended (integration):** 2026-12-01, queue #88, #92, #93: composites list closed (59 + 2 IP-gated, §12), `home.row_type` X23 and X24, one value set for the Wave 7 enum overlaps (§34 closed), platform notice scope and recipient kinds (§11), command labels per DS-016 (§6). Changed text is marked "amended 2026-12-01, integration".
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

| `action_event.kind` | `requested` · `proposed` · `auto_approved` · `approved` · `rejected` · `assigned` · `reassigned` · `started` · `blocked` · `unblocked` · `amended` · `amendment_approved` · `amendment_rejected` · `effect_recorded` · `evidence_attached` · `verified` · `verification_failed` · `vendor_reported` · `completed` · `cancelled`. Added by vendors: `vendor_assigned` · `vendor_accepted` · `vendor_declined` · `vendor_promise_updated` · `handed_to_vendor` · `received_from_vendor` · `reopened`. Added by service-and-replacement: `report_attached` · `quarantined` · `replacement_reserved` · `replacement_released` · `diagnosis_recorded` · `cost_recorded` · `swap_closed`. Added by rental-golden-path (2026-10-30, GP-078): `scan_removed` |
| `action.outcome_code` (by type) | DELIVER `delivered_acknowledged` · COLLECT and RETURN `returned` · INSPECT `inspection_passed`, `inspection_failed` · REPAIR `repaired`, `not_repairable`, `no_fault_found` · REPLACE `replacement_delivered` · EXTEND `dates_extended`, `dates_shortened` |
| `action.cancel_reason` | `withdrawn` · `no_longer_needed` · `customer_changed_mind` · `superseded` · `rejected` · `declined` (a customer request declined by staff). System-only: `rental_cancelled` · `asset_retired` · `asset_lost` |
| `action.decision_reason` (reject) | `not_needed` · `wrong_details` · `cost_too_high` · `policy` |
| `action.approval_reason` (auto-approval) | `reserved_rental` · `active_rental` · `no_approval_point` · `point_off` · `below_threshold` |

`verified` means the outcome evidence has been checked by an authorized internal user. It is required before `completed` wherever the smart-actions spec says so (always for vendor-executed REPAIR, VND-05). Exact transitions are owned by `smart-actions`.

## 6. Commands and sync

| Entity | Values |
|---|---|
| Command status (CMD-014) | `pending` · `queued` · `synced` · `rejected` |
| Command path (CMD-004) | `online-only` · `offline-capable` · `link-api` · `inbound-webhook` · `read` · `public-api` (Wave 7, anonymous public pages; see [commands-and-sync §5.1](commands-and-sync/spec.md#51-path-registry)) |
| Command registry columns (Wave 7) | `plan_gate` (`none` · `state` · `limit:<key>` · `feature:<key>` · `ceiling:<key>`) · gate class (§28) |
| Error codes | Registry in [commands-and-sync §5.2](commands-and-sync/spec.md#52-error-code-registry) |

User-facing labels: `pending` → "Reserving…" / "Saving…" (verb per command) · `queued` → "Saved on this phone" · `synced` → "Synced" · `rejected` → "Not accepted: {reason}" (DS-016; the phone app is the only place work queues, the web never does) (amended 2026-12-01, integration).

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
| Audit actor type | `user` · `link` · `system` · `support` (an operator inside a support grant, ADM) · `operator` (an operator console action, shown as "Gearlivo"). The actor is `operator`, never `platform` (SUB uses `operator`, plans-and-subscription SUB-050) (amended 2026-12-01, integration) |

## 9. Discrepancies

| Entity | Values |
|---|---|
| `discrepancy.type` | `accessory_missing` · `custody_fact_rejected` (CMD-022) · `wrong_unit_returned` · `serial_mismatch_override` |
| `discrepancy.status` | `open` · `resolved` |
| `discrepancy.resolution` | `found` · `charged_via_deposit` · `written_off` · `data_corrected` |

Discrepancies are typed and linked to an asset or rental line. They have no comment thread ([guardrails §2](../product/scope-and-guardrails.md#2-employer-non-overlap-hard-rule)).

### 9a. Inspection (agent-proposed, founder to confirm: GP-OQ-31)

| Entity | Values |
|---|---|
| `inspection.check_key` | `powers_on` · `display` · `keyboard_trackpad` · `ports` · `battery` · `body` |
| `inspection.check_result` | `pass` · `fail` |
| `inspection.finding_type` | `screen_damage` · `keyboard_trackpad_fault` · `port_damage` · `battery_fault` · `body_damage` · `wont_power_on` · `liquid_damage` |
| `inspection.grade` | `A` · `B` · `C` · `D` |
| `inspection.outcome` | `ready` · `needs_repair` |
| `inspection.markReady` blocker | `not_passed` · `undecided_finding` · `open_discrepancy` · `open_service_action` (GP-054, GP-059) |

## 10. Money

| Entity | Values |
|---|---|
| `ledger_entry.type` | `deposit_held` · `deposit_released` · `deposit_adjusted` · `charge_posted` · `payment_recorded` · `reversal` |
| `charge.kind` | `rent` · `extension` · `late_fee` · `damage` · `missing_accessory` · `service` · `tax` (PTI: a GST line posted by `taxInvoice.issue`). A `charge_posted` entry carries its `charge.kind` |
| `charge.state` | `proposed` · `posted` · `rejected` · `reversed` |
| `charge.decision_reason` (reject) | `not_chargeable` · `wrong_amount` · `waived` · `withdrawn` |
| `charge.amount_reason` (amount differs from the estimate) | `partial_waiver` · `grace_given` · `extra_damage` · `other` |
| `payment.method` | `upi` · `neft` · `cash` · `cheque` |
| `payment.reversal_reason` | `bounced_cheque` · `wrong_customer` · `wrong_amount` · `duplicate` · `other` |
| `charge.reversal_reason` | `wrong_amount` · `charged_in_error` · `customer_dispute_resolved` · `other` |
| `invoice.state` | `draft` (the only P0 value; FIN-10 adds issued states) |
| `price_policy.window` (derived) | `scheduled` · `active` · `ended` |
| Amount qualifier (display) | `estimated` · `billed` · `collected` · `scheduled` (RBS: a future billing period, shown apart and never summed into a due) |
| Currency | INR only in P0; stored as integer paise; displayed with `en-IN` grouping (₹1,50,000) |

## 11. Notices

| Entity | Values |
|---|---|
| `notice.type` (fixed, code-defined) | `rental_reserved` · `handover_acknowledged` · `line_returned` · `return_due_soon` · `return_overdue` · `action_status_changed` · `otp` · `contact_changed` · `link_issued` · `member_invite` · `conversation_message_waiting` (IP-gated) · `conversation_opened` (IP-gated) |
| `delivery_attempt.status` | `queued` · `sent` · `delivered` · `bounced` · `failed` · `suppressed` (not sent, with a reason) |
| `delivery_attempt.suppression_reason` | `no_verified_contact` · `recipient_inactive` · `opted_out` · `email_disabled` · `fact_changed` · `address_undeliverable` |
| `delivery_attempt.failure_reason` | `provider_unavailable` · `expired_unsent` · `invalid_recipient` · `provider_rejected` · `bounced` · `provider_suppressed` |
| `notice.type` additions, Wave 7 (platform notices to the owner; fixed text, no promotion) | **SUB:** `trial_ending` · `trial_ended` · `plan_invoice_issued` · `payment_received` · `payment_failed` · `plan_limit_near` · `plan_limit_reached` · `plan_changed`. **LGL:** `legal_update` · `privacy_request_received` · `privacy_request_new` · `privacy_request_outcome` · `account_deletion_scheduled` · `account_deleted` · `org_closed` · `org_deletion_warning` · `org_deleted` · `breach_notice`. **ADM:** `support_session_opened` · `support_session_summary` · `org_suspended` · `org_unsuspended`. **OPS:** `platform_incident` · `platform_maintenance`. **REL:** `platform_app_update`. **MKT:** `kit_order_status` (one type, field `status`, MKT-032; recipient `kit_buyer`, no account). (amended 2026-12-01, integration). Candidates for v1.x, not adopted: `tax_invoice_issued`, `payment_link_issued`, `billing_period_upcoming` |
| `notice.scope` (NTF-051) | `org` (default; stored under the org's `org_id`) · `platform` (exactly the types of [notifications Appendix A.2](notifications/spec.md); sent from "Gearlivo", no opt-out, no quiet hours) (amended 2026-12-01, integration) |
| `notice.recipient_kind` (NTF-052) | `org_owners` · `settings_managers` · `affected_users` · `self` · `owner_snapshot` · `requester` · `request_handler` · `kit_buyer` (amended 2026-12-01, integration) |
| `kit_order_status` (notice type, scope `platform`) | See the `notice.type` Wave 7 row above; its `status` field uses `kit_order.status` (§32) (amended 2026-12-01, integration) |
| Channel | `email` (system email via Resend, outbound only) · `whatsapp` (approved templates; consent + DLT; P1) · `voice` (AI receptionist; IP-gated) |

## 12. Design-system composites

Defined only in `design-system`. Names and slots are identical on web and mobile:

`StatusChip`, `StateBadge`, `RecordHeader`, `DetailLayout`, `PrimaryActionBar`, `DisabledReason`, `ConfirmDangerous`, `AssetCard`, `ScanSheet` (mobile), `ScanField` (web), `AccessoryChecklist`, `EvidenceCapture`, `EvidenceUploader`, `EvidenceGrid`, `AISuggestionPanel`, `AIProposalCard`, `ActionTimeline`, `MoneyAmount`, `PriceBreakdown`, `ApprovalBanner`, `ConflictAlternatives`, `DiscrepancyList`, `OrgDate`, `DateRangeField`, `SignaturePad`, `CountTile`, `EmptyState`, `ErrorState`, `LoadingSkeleton`, `OfflineBanner`, `StaleLabel`, `LinkPageShell`, `OtpStep`, `DataTable` (web), `RecordList` (mobile).

**Added by Wave 5 (DS-049, DS-050), missing from the list above until now:** `TranscriptView`, `AudioPlayer`, `UsageMeter`, `WizardSteps`, `FileDropzone`, `FieldDiff`, `OtpInput`, `WeekHoursEditor`.

**Added by Wave 7 (DS-051, [design-system E.8](design-system/spec.md#e8-wave-7-composites-and-extensions-2026-10-29)):** `PlanBanner`, `UpgradeSheet`, `PlanCard`, `PlanCompare`, `BillingSummary`, `GstinField`, `ConsentNotice`, `MarketingShell`, `PublicToolShell`, `HandoffCard`, `LocaleSwitcher`. Extensions to `UsageMeter`, `WizardSteps`, `FileDropzone`, `PriceBreakdown` (variant `gst`) and `OfflineBanner` (variant `compact`) are in DS-053..056.

**Integration additions, 2026-12-01 (DS-080…DS-085, [design-system E.9](design-system/spec.md#appendix-e-composite-specs)):** `PosterVideo`, `SupportSessionBar`, `HelpLink`, `MetricTile`, `FunnelBar`. `StateBadge` gains the groups `metricStatus` (`final` · `maturing` · `provisional`, §30 `metric.status`) and `approvalFlag` (`selfApproved`, §28 `approval.self_approved`). **Count: 35 (list above) + 8 (Wave 5) + 11 (Wave 7) + 5 (integration) = 59 composites, plus the two IP-gated `MessageList` and `MessageDraft` (DS-048).** `LegalDocViewer`, `CountdownLabel` and the `UpdateSheet` variant need **no composite**: they are page patterns over existing parts ([design-system §5.y](design-system/spec.md#5y-design-system-requests)) (amended 2026-12-01, integration).

~~Requested by Wave 7 specs, no design-system row yet (queue)~~ (closed 2026-12-01, kept for history): `PosterVideo` (marketing-site-and-free-tools), `SupportSessionBar` and `HelpLink` (platform-admin-and-support), `MetricTile` and `FunnelBar` (product-telemetry). Conditional: `LegalDocViewer` and `CountdownLabel` (privacy-terms-and-data-lifecycle, only if DS disagrees that existing primitives suffice) and an `UpdateSheet` variant of the re-auth sheet (mobile-release-and-versioning).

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
| `history.fetchOlder` (read) | search-and-history | read |
| `importTemplate.save` / `demo.create` / `demo.remove` | onboarding-and-import | online |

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
| `history.actor_kind` | `user` · `system` · `recipient_link` · `vendor_link` · `support` · `operator` (Wave 7, ADM) |
| `history.record_type` | `asset` · `rental` · `action` · `customer` · `recipient` · `vendor` · `org` |
| `search.result_type` | `asset` · `rental` · `customer` · `recipient` · `action` · `vendor` |

## 23. Home and export

| Entity | Values |
|---|---|
| `export.status` | `queued` · `running` · `ready` · `failed` · `expired` |
| `export.dataset` | `rental_lines` · `posted_charges` (PTI-030, accounting CSV). Requested by SUB-037: `assets` · `customers` · `ledger_entries` and the one workspace export bundle, named `workspace_bundle` in home-and-reports (HOM-OQ-13; built by the DXI-K01..K04 job). `owner_bundle` is withdrawn (amended 2026-12-01, integration) |
| `home.row_type` | `X01` … `X24` (X22 rent not posted; X23 laptops passed inspection, HOM-056; X24 privacy request due, HOM-058) (catalogue in [home-and-reports Appendix A](home-and-reports/spec.md)) |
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
| `onboarding.item` | `workspace` · `invite_team` · `add_models` · `add_assets` · `set_rates` · `add_customer` · `print_labels` · `first_rental` (eight items in this order, ONB-001; `set_rates` added Wave 7) |
| `onboarding.quick_start_step` (ONB-049, existing commands only) | `customer` · `recipient` · `rate` · `rental_draft` · `reserve` |
| `org.start_choice` (WSP-058) | `my_file` · `sample_data` · `one_laptop` |
| `org.fleet_size_band` (WSP-057) | `up_to_50` · `51_150` · `151_250` · `251_500` · `over_500` |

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

## 26. Platforms (Wave 7)

| Letter | Meaning |
|---|---|
| `M` | Mobile app (RN CLI) |
| `W` | Web admin |
| `L` | External capability-link page (`noindex`, `LinkPageShell`) |
| `P` | **Public page** (indexable marketing and free-tool pages, `MarketingShell`; added by design-system DS-051). Separate from `L` |

## 27. Plans and subscription (SUB; Wave 7)

All values are proposals from [plans-and-subscription](plans-and-subscription/spec.md). Prices, limits and counts are data, not code.

| Entity | Values |
|---|---|
| `plan_state` | `trial` · `active` · `past_due` · `custody_safe` (user label "Limited mode"). Same four values as `org.lifecycle_state` (§28) without `closed` |
| `custody_safe_reason` | `trial_ended` · `payment_overdue` · `cancelled` · `complimentary_ended` |
| `billing_mode` | `manual_invoice` · `gateway` (v1.x) · `complimentary` |
| `billing_interval` | `monthly` · `annual` |
| `plan.code` | `trial` · `starter` · `growth` · `advanced` |
| `limit_key` | `active_assets` · `staff_users` · `ai_runs_month` · `storage_gb` |
| `limit_level` | `ok` · `near` · `reached` |
| `feature_key` | `vendor_links` · `ai_comparison` · `automation` · `badge_removal` · `priority_support` |
| `addon.code` | `extra_user` · `ai_pack` · `storage_pack` · `assets_pack` · `badge_removal` · `priority_support` |
| `one_off.code` | `setup_pack` · `concierge_import` · `label_kit` |
| `one_off.fulfilment` | `ordered` · `in_progress` · `fulfilled` · `cancelled` |
| `plan_order.state` | `requested` · `invoiced` · `paid` · `applied` · `scheduled` · `cancelled` · `expired` |
| `plan_payment.method` | `upi` · `neft` · `gateway` (v1.x) |
| `plan_payment.reversal_reason` | `refund` · `bounced` · `duplicate` · `wrong_org` |
| `invoice_doc.type` | `tax_invoice` · `receipt` · `credit_note` (Gearlivo's invoice to an operator; not the operator's invoice to a customer) |
| `plan.cancel_reason` | `too_expensive` · `not_using` · `missing_feature` · `switching_tool` · `closing_business` · `other` |
| `trial.extend_reason` | `setup_delay` · `team_evaluating` · `our_fault` · `other` |
| `plan_change.kind` | `upgraded` · `downgraded` · `cancel_scheduled` · `cancel_withdrawn` · `limited_mode_entered` · `reactivated` · `trial_extended` · `complimentary_set` |
| `payment_failed.reason` | `overdue` · `declined` (v1.x) |
| `checkout_session.state` (v1.x) | `open` · `paid` · `failed` · `expired` · `needs_review` |
| `signup_source` | The same list as `signup.src` (§30, MKT-050): `direct` · `search` · `community` · `outreach` · `referral` · `partner` · `tool:<tool.id>` · `campaign:<slug>` · `unknown` (amended 2026-12-01, integration) |
| `commission_entry.kind` (v1.x) | `accrual` · `reversal` · `payout` |
| `subscription_event.kind` | `trial_started` · `trial_extended` · `state_changed` · `plan_applied` · `order_placed` · `payment_recorded` · `payment_reversed` · `cancel_scheduled` · `cancel_withdrawn` · `override_set` · `limit_crossed` |

## 28. Organization lifecycle, legal and privacy (WSP, LGL; Wave 7)

| Entity | Values |
|---|---|
| `org.lifecycle_state` (WSP-038) | `trial` · `active` · `past_due` · `custody_safe` · `closed`. A demo organization has none |
| `org.lifecycle_reason` (WSP-039) | `trial_started` · `trial_converted` · `trial_expired` · `payment_failed` · `payment_recovered` · `suspended` · `owner_closed` · `owner_reopened` · `abandoned` |
| Gate class (WSP-040) | `read` · `custody` · `money` · `growth` · `admin` · `lifecycle`. Proposed addition: `exempt` (operator pipeline, public routes, telemetry exception) |
| `approval.self_approved` flag (WSP-054) | Boolean on the audit and history event of a solo-owner approval. Shown as "Self-approved (only approver)" |
| `legal_doc.kind` | `terms` · `privacy` · `dpa` |
| `legal_doc.change_kind` | `material` · `notice_only` · `minor` |
| `legal_acceptance.method` | `signup` · `invite` · `reaccept` |
| `privacy_request.type` | `access` · `correction` · `erasure` · `grievance` · `nominate` |
| `privacy_request.relation` | `customer_contact` · `recipient` · `vendor_contact` · `reporter` · `staff_user` · `lead` |
| `privacy_request.status` | `awaiting_verification` · `open` · `completed` · `declined` · `expired` |
| `privacy_request.decline_reason` | `no_match` · `open_obligation` · `retention_required` · `out_of_scope` · `duplicate` |
| `consent.purpose` | `send_requested_file` · `product_updates` · `waitlist` (the one purpose list; MKT forms use it directly, LGL-039) (amended 2026-12-01, integration) |
| `breach.kind` | `unauthorised_access` · `loss` · `unauthorised_disclosure` · `other` |
| `account.deletion_status` | `scheduled` · `cancelled` · `completed` |
| `history.class` `admin` events | `legal_accepted` · `org_closed` · `org_reopened` · `org_purged` · `privacy_request_resolved` |

## 29. Platform admin and support (ADM; Wave 7)

| Entity | Values |
|---|---|
| `operator.role` | `platform_owner` (v1) · `platform_support` (v1.x). Not org roles (ADM-001) |
| `support_grant.scope` | `read_only` · `import_assist` |
| `support_grant.purpose` | `help_request` · `concierge_import` · `bug_investigation` |
| `support_grant.state` | `active` · `expired` (derived from the end time) · `revoked` |
| `support_grant.duration` | `1h` · `4h` · `24h` (default) · `72h` (maximum) |
| `org.abuse_state` | `none` · `flagged` · `suspended` |
| `abuse.reason` | `spam_notices` · `signup_abuse` · `storage_abuse` · `payment_dispute` · `security_concern` · `legal_request` · `other` |
| `admin.reason` (plan, trial, complimentary) | `founding_offer` · `pilot` · `goodwill` · `billing_fix` · `payment_pending` · `other` |
| `service_order.kind` | `import_only` · `setup_pack` |
| `service_order.size_band` | `up_to_300` · `up_to_1000` |
| `service_order.state` | `ordered` · `awaiting_owner` · `in_progress` · `review` · `completed` · `cancelled` |
| `service_order.block_reason` | `awaiting_sheet` · `awaiting_grant` · `awaiting_owner_decision` · `awaiting_labels` |
| `service_order.cancel_reason` | `owner_request` · `refunded` · `unreachable` · `out_of_scope` |
| `service_order.change_reason` | `missing_assets` · `wrong_models` · `wrong_customers` · `other` |
| `service_order.delivery_mode` | `async` (default) · `screen_share` |
| `deliverable.id` | `inputs_received` · `assets_imported` · `customers_imported` · `opening_handovers_recorded` · `labels_bound` · `completion_summary` |
| `deliverable.state` | `pending` · `done` · `not_applicable` |
| `help.context` | Ids from the help registry (ADM-037) |

## 30. Product telemetry (TEL; Wave 7)

| Entity | Values |
|---|---|
| `event.class` | `site` · `product` |
| `event.source` | `server` · `client` · `site` |
| `event.prop_type` | `enum` · `bool` · `count` · `bucket` · `seconds_bucket` · `ref` |
| `analytics.reject_reason` | `unknown_event` · `bad_property` · `demo_org` · `excluded_org` · `rate_limited` · `opted_out` · `bot` |
| `metric.id` | `M01` … `M10` ([product-telemetry §4.9](product-telemetry/spec.md)) |
| `metric.status` | `final` · `maturing` · `provisional` |
| `metric.period_kind` | `month` · `week` |
| `tel.consent_mode` | `none_needed` · `opt_in` |
| `tool.id` | `t1_labels` · `t2_roi` · `t3_quote` · `t4_sheet` · `t5_checklist` |
| `signup.current_tool` | `excel` · `paper` · `tally` · `other_software` · `nothing` |
| `fleet_size_band` (TEL) | Same as `org.fleet_size_band` (§24, WSP-057): `up_to_50` · `51_150` · `151_250` · `251_500` · `over_500` (amended 2026-12-01, integration) |
| `signup.start_choice` (TEL) | Same as `org.start_choice` (§24, WSP-058): `my_file` · `sample_data` · `one_laptop` (amended 2026-12-01, integration) |
| `signup.src` | MKT-050's list, owned by MKT and stored by SUB as `signup_source` (§27): `direct` · `search` · `community` · `outreach` · `referral` · `partner` · `tool:<tool.id>` · `campaign:<slug>` · `unknown` (amended 2026-12-01, integration) |

## 31. Platform operations and releases (OPS, REL; Wave 7)

| Entity | Values |
|---|---|
| `platform_notice.area` | `web_admin` · `mobile_sync` · `link_pages` · `email_notices` · `sign_in` |
| `platform_notice.cause` | `provider_outage` · `database_maintenance` · `software_update` · `capacity` · `security_fix` · `under_investigation` |
| `platform_notice.impact` | `none_expected` · `delayed_sync` · `short_downtime` · `changes_may_be_missing` |
| `platform_app_update` fields (REL) | `current_min` · `new_min` · `effective_date` · `store_url` |
| Request headers (REL) | `X-App-Platform` · `X-App-Version` · `X-App-Build` on every mobile request |

## 32. Marketing site and free tools (MKT; Wave 7)

| Entity | Values |
|---|---|
| `kit_order.status` | `requested` · `awaiting_payment` · `paid` · `printing` · `dispatched` · `delivered` · `cancelled` |
| `site.mode` | `waitlist` · `trial` (founder-controlled config; B1 gate) |
| `handoff.kind` | `assets_csv` · `quote` · `fleet_profile` |
| Command path | `public-api` (§6) |
| QR pool code state | `unclaimed` · `bound` (a `public_code` is bound once to a unit; CAT-010) |
| Audit events (platform) | `kit_order_status_changed` · `kit_order_codes_allocated` |

## 33. Recurring billing and tax invoices (RBS, PTI; Wave 7)

| Entity | Values |
|---|---|
| `billing_period.status` (derived) | `scheduled` · `billed` · `reversed` · `superseded` |
| `billing_period.supersede_reason` | `shortened` · `returned_early` · `cancelled` |
| `billing.repost_reason` | `reversed_in_error` · `dispute_resolved` · `other` |
| `rbs.schedule_rule` | `monthly_anchor_v1` |
| `charge_posted` system approver | Approver `system` with reason `scheduled_period` (RBS job) or `tax_invoice_issued` (PTI) |
| `tax_invoice.state` (derived) | `issued` · `partly_credited` · `fully_credited` |
| `credit_note.state` | `proposed` · `issued` · `rejected` |
| `credit_note.reason` | `price_correction` · `returned_early` · `service_issue` · `billing_error` · `other` |
| `credit_note.reject_reason` | `not_needed` · `wrong_details` · `other` |
| `tax.supply_type` (derived) | `intra_state` · `inter_state` |
| `tax.registration_type` | `regular` · `composition` · `unregistered` |
| `tax.series_type` | `tax_invoice` · `credit_note` |
| `tax.rule_scope` | `rental` · `other_charge` |
| `place_of_supply.override_reason` | `contract_terms` · `recipient_location_differs` · `other` |
| `e_invoice_applies` | `not_answered` · `yes` · `no` |
| Reference data | GST state and union-territory code table (seeded, CA-confirmed, PTI-OQ-22) |
| Platform flag | `tax_invoicing` (off until the CA sign-off) |

## 34. Wave 7 conflicts and aliases (settled or queued by the integrator)

No Wave 7 value reuses an existing value in the same enum. The enum overlaps below are **closed** by the 2026-12-01 integration pass (queue #84, #87, #88); the table records the single spelling each spec now uses (amended 2026-12-01, integration). Details in [INTEGRATION-QUEUE](INTEGRATION-QUEUE.md).

| Topic | Spellings | Used here (closed) |
|---|---|---|
| Plan limit error | `PLAN_LIMIT` (WSP, LGL) vs `PLAN_LIMIT_REACHED` (SUB) | `PLAN_LIMIT_REACHED`; WSP limit key `users` = SUB `staff_users` |
| Lifecycle vs plan state | `org.lifecycle_state` (WSP, LGL) vs `plan_state` (SUB) | Same four values; WSP/LGL add `closed`; SUB owns transitions |
| Suspension | `custody_safe` + reason `suspended` (WSP-039) vs `org.abuse_state = suspended` (ADM) | Both recorded; precedence in [commands-and-sync §5.1 resolutions](commands-and-sync/spec.md#51-path-registry). The WSP-039 text and reason `suspended` leave with queue row #116 (Approved-spec part pending founder) |
| Maintenance notice | `maintenance_planned` (ADM) vs `platform_maintenance` (OPS); `maintenance.area` vs `platform_notice.area` | `platform_maintenance` and `platform_notice.area` only; `maintenance_planned` and `maintenance.area` are deleted |
| Platform actor | `platform` (SUB) vs `operator` (ADM) | `operator` (closed) |
| Fleet size band | WSP-057 vs TEL Appendix B | WSP (closed; TEL now uses WSP-057 values) |
| Start choice | WSP-058 vs TEL `signup.start_choice` | WSP (closed) |
| Signup source | `signup_source` (SUB) vs `signup.src` (TEL, list owned by MKT) | One list, MKT-050, owned by MKT; SUB stores it as `signup_source` (closed) |
| Consent purpose | `consent.purpose` (LGL: `send_requested_file`, `product_updates`) vs `lead.purpose` (MKT: `tool_link`, `updates`, `waitlist`) | `lead.purpose` is withdrawn; `consent.purpose` has `send_requested_file`, `product_updates`, `waitlist` (closed) |
| Export bundle | `owner_bundle` (SUB-037) vs the workspace export bundle (LGL, DXI-K01..K04) | One bundle, dataset `workspace_bundle`; `owner_bundle` withdrawn (closed, HOM-OQ-13 confirms the name) |
| Public telemetry endpoint | `telemetry.record` (MKT) vs `telemetry.site` (TEL) | `telemetry.site` |
| `payment_received` | SUB notice (v1) vs a PTI v1.x candidate | SUB's; PTI to rename if built |
