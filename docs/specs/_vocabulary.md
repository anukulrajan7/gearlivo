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
| `out` | With delivering staff, a recipient or a vendor (see custody) |
| `inspection` | Returned or received back; quarantined until marked ready |
| `repair` | Being repaired (in-house or vendor) |
| `retired` | Permanently out of the fleet |
| `lost` | Missing; can be marked found |

**Derived labels** (computed, never stored):

| Label | Rule |
|---|---|
| `reserved` | `available` **and** has a `held` reservation starting in the future |
| `returning` | `out` **and** has a COLLECT or RETURN action in `executing` |
| `overdue` | `out` **and** its rental line's end date is before today (org timezone), not returned |
| `awaiting acknowledgement` | `out` **and** custodian is the delivering staff member (GP-015 → GP-016) |

**Condition grade:** `A` (as new) · `B` (minor wear) · `C` (visible wear, fully working) · `D` (functional defect). A failed inspection keeps the asset unavailable regardless of grade.

**Custody custodian types:** `stock_location` · `staff` · `recipient` · `vendor`.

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
| `evidence.step` | `dispatch` · `handover` · `return` · `inspection` · `repair` · `vendor_pickup` · `vendor_completion` · `issue_report` |
| `ai.condition_finding.type` | `missing_angle` · `wrong_device` · `serial_unreadable` · `poor_quality` · `new_damage` · `missing_item` |
| Finding status (human or AI) | `undecided` · `confirmed` · `dismissed` |
| `ai.proposal.status` (intake) | `draft` · `accepted` · `edited_and_accepted` · `rejected` · `expired` |

## 8. Links

| Entity | Values |
|---|---|
| `link.purpose` | `handover_ack` · `recipient_device_page` · `issue_report` · `extension_request` · `vendor_assignment` · `vendor_upload` · `preference_opt_out` |
| `link.state` | `active` · `used` · `expired` · `revoked` |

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
| Amount qualifier (display) | `estimated` · `billed` · `collected` |
| Currency | INR only in P0; stored as integer paise; displayed with `en-IN` grouping (₹1,50,000) |

## 11. Notices

| Entity | Values |
|---|---|
| `notice.type` (fixed, code-defined) | `rental_reserved` · `handover_acknowledged` · `line_returned` · `return_due_soon` · `return_overdue` · `action_status_changed` · `otp` |
| `delivery_attempt.status` | `queued` · `sent` · `delivered` · `bounced` · `failed` |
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
| `history.fetchOlder` (read) | search-and-history | online |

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
