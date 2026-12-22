export { createAccountApi } from './account/account-api.ts';
export type { AccountApi, AccountApiDeps, AccountMeResult, ClientConfigResult, InvitePreviewResult } from './account/account-api.ts';
export { createAppFlags } from './app-flags.ts';
export type { AppFlags } from './app-flags.ts';
export { createMemoryCredentialPort } from './auth/credential-port.ts';
export type { CredentialPort } from './auth/credential-port.ts';
export { getOrCreateDeviceId } from './auth/device-id.ts';
export type { DeviceIdStore } from './auth/device-id.ts';
export { createSession, decodeAccessClaims } from './auth/session.ts';
export type { AuthState, Session, SessionDeps, SessionPort, SessionSnapshot } from './auth/session.ts';
export { isBelowMinVersion, updateRequiredFor } from './client-config.ts';
export { ageFrom, createClockOffset } from './clock-offset.ts';
export type { Age, ClockOffset } from './clock-offset.ts';
export { canDo, canSeeEntry, createCanSee } from './can.ts';
export { ASSET_STATES, specAttributesFor } from '@gearlivo/domain';
export type { AssetState, AttributeRule, Category } from '@gearlivo/domain';
export type { CanContext, CanSee, PermissionKey, Role } from './can.ts';
export { createCommandClient } from './commands/client.ts';
export type { CommandClient, CommandClientDeps, SubmitOptions, SubmitOutcome } from './commands/client.ts';
export { accountCommandTypes, accountPath, batchPath, buildEnvelope, envelopeFromQueue, routeFor } from './commands/envelope.ts';
export type { EnvelopeInput, WireEnvelope } from './commands/envelope.ts';
export { awaitRows, committedRows, countQueueBuckets, heldRows, isHeld, uploadable } from './commands/queue.ts';
export type { QueueBuckets, UploadScope } from './commands/queue.ts';
export { announcementWindowMs, createStatusBook, initialState, mergeAnnouncements, reduceStatus, stateFromQueueRow } from './commands/status.ts';
export type { Announcement, AnnouncementEvent, CommandState, CommandStatus, StatusBook, StatusChange, StatusEvent } from './commands/status.ts';
export { abortableSleep, backoffBaseMs, backoffCapMs, backoffDelay, createUploader, maxRetryAfterMs, maxUnexpectedAttempts, parseRetryAfter } from './commands/uploader.ts';
export type { BackoffInput, DrainOutcome, Uploader, UploaderDeps } from './commands/uploader.ts';
export { createFakeAdapter } from './fake-adapter.ts';
export type { FakeAdapter } from './fake-adapter.ts';
export { createFetchTransport } from './http.ts';
export type { FetchTransportOptions, HttpHeaders, HttpRequest, HttpResult, HttpTransport } from './http.ts';
export { memoizeByKey, memoizeLast } from './memoize.ts';
export { commandQueueTable, replicaTables, resultProbeFor } from './probes.ts';
export type { ProbeFor, ReplicaTable, RowProbe } from './probes.ts';
export { assetCostQuery, assetCountQuery, assetDetailQuery, assetHistoryQuery, assetListQuery, assetManualQuery, assetScanQuery, assetSortKeys, serialClashQuery } from './queries/assets.sql.ts';
export type { AssetListFilters, AssetSortKey } from './queries/assets.sql.ts';
export { modelDetailQuery, modelListQuery, modelStateCountsQuery } from './queries/models.sql.ts';
export type { ModelListOptions } from './queries/models.sql.ts';
export { approvalPolicyQuery, orgSettingsQuery, ratesSettingQuery } from './queries/settings.sql.ts';
export { memberDetailQuery, memberListQuery, meQuery, orgBasicsQuery, ownerCountQuery, pendingInviteQuery } from './queries/team.sql.ts';
export type { MemberListFilters } from './queries/team.sql.ts';
export { rowProbeQuery } from './queries/probe.sql.ts';
export type { Query } from './queries/probe.sql.ts';
export { commandQueueColumns, queueQuery } from './queries/queue.sql.ts';
export { parseScanInput } from './scan-input.ts';
export type { ScanKeys } from './scan-input.ts';
export {
  selectAssetActions,
  selectAssetByScanInput,
  selectAssetDetail,
  selectAssetHistory,
  selectAssetList,
  selectManualMatches,
  selectPurchaseCost,
  selectRowTotal,
  toAssetItem,
} from './selectors/assets.selector.ts';
export type { AssetActions, AssetDetail, AssetHistoryEntry, AssetListItem, ScanResult } from './selectors/assets.selector.ts';
export { selectModelDetail, selectModelList, selectModelStateCounts } from './selectors/models.selector.ts';
export type { ExtraSpec, ModelDetail, ModelListItem, RequiredAccessory, StateCount } from './selectors/models.selector.ts';
export { selectBanner } from './selectors/banner.selector.ts';
export type { Banner, BannerInput, BannerKind } from './selectors/banner.selector.ts';
export { selectMoreBadge } from './selectors/more-badge.selector.ts';
export type { MoreBadge } from './selectors/more-badge.selector.ts';
export { selectOutbox } from './selectors/outbox.selector.ts';
export type { Outbox, OutboxContext, OutboxGroup, OutboxItem, OutboxSection } from './selectors/outbox.selector.ts';
export { selectSidebar } from './selectors/sidebar.selector.ts';
export type { SettingsSection, SettingsSectionId, Sidebar, SidebarItem, SidebarItemId } from './selectors/sidebar.selector.ts';
export { isLastOwner, selectOwnerCount, selectPendingInvites, selectTeam, selectTeamAccess, selectTeamMember, toTeamMember } from './selectors/team.selector.ts';
export type { PendingInvite, TeamAccess, TeamMember } from './selectors/team.selector.ts';
export { selectMobilePill, selectWebIndicator } from './selectors/sync-indicator.selector.ts';
export type { IndicatorInput, MobilePill, MobilePillState, WebIndicator, WebIndicatorState } from './selectors/sync-indicator.selector.ts';
export { selectMobileTabs } from './selectors/tabs.selector.ts';
export type { MobileTab, MobileTabId } from './selectors/tabs.selector.ts';
export { selectUnitCard } from './selectors/unit-card.selector.ts';
export type { UnitCard, UnitCardInput } from './selectors/unit-card.selector.ts';
export { createStore } from './store.ts';
export type { MutableStore, Store } from './store.ts';
export type { QueueEntry, QueuePatch, QueueRow, QueueRowStatus, QueueStore, Row, SqlParam, SyncAdapter, SyncAuth, SyncStatus } from './sync-adapter.ts';
export { createUuidV7Generator } from './uuid7.ts';
export { selectApprovalAccess, selectApprovalPolicy, selectOperationsCanSetRates, selectOrgSettings, selectSettingsAccess } from './selectors/settings.selector.ts';
export type { ApprovalPointId, ApprovalPolicy, ApprovalPoint, DayHours, OrgSettings, SettingsAccess, Weekday } from './selectors/settings.selector.ts';
export { createReadApi } from './read/read-api.ts';
export type { ContractDownload, ReadApi, ReadApiDeps, ReadResult } from './read/read-api.ts';
export { createSlice2Commands } from './commands/slice2-commands.ts';
export type { Slice2Command, Slice2Commands, Slice2Outcome } from './commands/slice2-commands.ts';
export { assignedActionsQuery, actionEventsQuery, actionEvidenceQuery, actionLinesQuery, actionNotesQuery, actionQuery, evidenceForLineQuery, proposedActionsQuery } from './queries/actions.sql.ts';
export { assetStateQuery, dueLinesQuery, inspectionActionsQuery, rentalDetailQuery, rentalLineQuery, rentalLinesQuery, rentalListQuery } from './queries/rentals.sql.ts';
export type { RentalListFilters } from './queries/rentals.sql.ts';
export { selectActionDetail, selectActionList, selectActionProgress, toActionItem } from './selectors/action.selector.ts';
export type { ActionDetail, ActionEvent, ActionEvidence, ActionItem, ActionLine, ActionNote, ActionProgress } from './selectors/action.selector.ts';
export { selectDepositDisplay } from './selectors/deposit.selector.ts';
export type { DepositDisplay, DepositDisplayInput, DepositState } from './selectors/deposit.selector.ts';
export { selectHandoverLine } from './selectors/handover-line.selector.ts';
export type { HandoverLine, HandoverScanState, PendingAccessory } from './selectors/handover-line.selector.ts';
export { selectInspection, selectReturnLine } from './selectors/return-line.selector.ts';
export type { InspectionView, ReturnLine, ReturnScanState } from './selectors/return-line.selector.ts';
export { selectProposals } from './selectors/proposal.selector.ts';
export type { ProposalItem } from './selectors/proposal.selector.ts';
export { fillTerms, termsTemplateFor } from '@gearlivo/domain';
export { DUE_SOON_DAYS, lineDueState, orgToday, rentalStatusLabelKey, selectDueList, selectRentalDetail, selectRentalLines, selectRentalList, toRentalLine, toRentalListItem } from './selectors/rental.selector.ts';
export type { DueLine, DueList, LineDueState, RentalDetail, RentalLine, RentalListItem } from './selectors/rental.selector.ts';
// --- counter (S2-T18) ---
export { actionAccessoriesQuery, assetEvidenceQuery } from './queries/counter.sql.ts';
export { selectLineAccessories } from './selectors/counter.selector.ts';
export type { LineAccessories, LineAccessory } from './selectors/counter.selector.ts';
export { createEvidenceUploader, sha256Hex } from './evidence/upload.ts';
export type { EvidenceFile, EvidenceStep, EvidenceTarget, EvidenceUploadDeps, EvidenceUploadOutcome } from './evidence/upload.ts';
// --- actions (S2-T17) ---
export { openActionsQuery, targetActionsQuery } from './queries/actions.sql.ts';
export { completionTarget, evidenceStepOf, groupActions, overdueDays, selectActionRows, selectActionSteps, selectAssignableMembers, toActionRow } from './selectors/action-screens.selector.ts';
export type { ActionGroup, ActionGroupBy, ActionRow, ActionStepStatus, ActionStepView, AssignableMember, CompletionKind, CompletionTarget, DueGroupKey } from './selectors/action-screens.selector.ts';
// --- rates (S2-T16) ---
export type { PreviewOutcome } from './read/read-api.ts';
// --- rentals (S2-T16) ---
export { customerPickQuery, modelReservationsQuery, modelUnitsQuery, recipientPickQuery } from './queries/rentals.sql.ts';
export { conflictsOf, priceChangeOf, proposalIdOf, selectBlockedRanges, selectCustomerOptions, selectEligibleUnits, selectRecipientOptions } from './selectors/rental-wizard.selector.ts';
export type { BlockedRange, ConflictAlternative, DateRange, EligibleUnit, PickOption, ReservationConflictItem } from './selectors/rental-wizard.selector.ts';
export { RENTAL_STATUSES } from '@gearlivo/domain';
export type { RentalStatus } from '@gearlivo/domain';
// --- customers (S2-T15) ---
export {
  contactEventsQuery,
  contactVersionsQuery,
  customerAddressesQuery,
  customerCountQuery,
  customerDevicesQuery,
  customerDetailQuery,
  customerDuplicatesQuery,
  customerListQuery,
  customerRecipientsQuery,
  recipientDetailQuery,
  recipientDevicesQuery,
} from './queries/customers.sql.ts';
export type { CustomerListFilters } from './queries/customers.sql.ts';
export {
  contactLabelKey,
  maskPhone,
  selectContactHistory,
  selectCustomerAddresses,
  selectCustomerDetail,
  selectCustomerList,
  selectRecipientDetail,
  selectRecipientDevices,
  selectRecipients,
  toCustomerListItem,
  toRecipientItem,
} from './selectors/customer.selector.ts';
export type {
  Address,
  ContactHistory,
  ContactMethod,
  ContactVersionView,
  CustomerDetail,
  CustomerListItem,
  DeliveryAddress,
  NoticePreferences,
  RecipientDetail,
  RecipientDevice,
  RecipientItem,
} from './selectors/customer.selector.ts';
// The customer rules the forms mirror (CUR-002, CUR-003, CUR-007, CUR-048); one source with the server.
export { GST_STATES, OTP_MAX_RESENDS, gstinStateCode, isPin, legalNameKey, maskEmail, normalizeGstin, normalizePhone, resolveGstState } from '@gearlivo/domain';
// --- money (S3-T3) ---
export { createMoneyCommands } from './commands/money-commands.ts';
export type { MoneyCommands } from './commands/money-commands.ts';
export { createMoneyReads } from './read/money-reads.ts';
export type { InvoiceFilter, MoneyReads, ReceivablesFilter, StatementRange } from './read/money-reads.ts';
