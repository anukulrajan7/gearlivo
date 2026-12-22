export { useCan, useCommand, useQuery, useSession, useSyncStatus } from './hooks.ts';
export type { CommandHandle, SyncSummary } from './hooks.ts';
export { SdkProvider, useSdk } from './provider.ts';
export type { Sdk } from './provider.ts';
export {
  useAction,
  useAssignedActions,
  useContractUrl,
  useHandoverLine,
  useInspection,
  usePendingDeposits,
  useProposals,
  useRental,
  useRentalDue,
  useRentals,
  useReturnLine,
  useSlice2Abilities,
  useSlice2Commands,
} from './slice2-hooks.ts';
export type { Loaded, Proposals, ServerRead, Slice2Abilities } from './slice2-hooks.ts';
// --- counter (S2-T18) ---
export { useActionAccessories, useAssetEvidence, useEvidenceUpload } from './counter-hooks.ts';
export type { EvidenceUpload } from './counter-hooks.ts';
// --- actions (S2-T17) ---
export { useAssignableMembers, useOpenActions, useTargetActions } from './action-hooks.ts';
// --- rates (S2-T16) ---
export { usePricePolicies, usePricingPreview, useRatesAccess } from './slice2-hooks.ts';
export type { RatesAccess } from './slice2-hooks.ts';
// --- rentals (S2-T16) ---
export { useCustomerOptions, useEligibleUnits, useRecipientOptions, useRentalCancellation, useRentalDeposit } from './slice2-hooks.ts';
export type { EligibleUnits } from './slice2-hooks.ts';
// --- customers (S2-T15) ---
export {
  useContactHistory,
  useCustomer,
  useCustomerAbilities,
  useCustomerDevices,
  useCustomerRecipients,
  useCustomers,
  useDuplicateCustomers,
  useRecipient,
  useRecipientDevices,
} from './slice2-hooks.ts';
export type { CustomerAbilities, CustomerPage } from './slice2-hooks.ts';
// --- money (S3-T3) ---
export {
  useCharge,
  useCustomerBalance,
  useCustomerStatement,
  useExtensionPreview,
  useLatePreview,
  useMoneyAbilities,
  useMoneyCommands,
  usePendingCharges,
  useReceivables,
  useReceivablesSummary,
  useRentalMoney,
  useServicePreview,
  useInvoice,
  useInvoiceDownload,
  useInvoices,
} from './money-hooks.ts';
export type { MoneyAbilities } from './money-hooks.ts';
