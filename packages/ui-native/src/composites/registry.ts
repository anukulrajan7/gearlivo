import { AssetCard } from './asset-card/asset-card.tsx';
import assetCardSlots from './asset-card/slots.json';
import { ConfirmDangerous } from './confirm-dangerous/confirm-dangerous.tsx';
import confirmDangerousSlots from './confirm-dangerous/slots.json';
import { DisabledReason } from './disabled-reason/disabled-reason.tsx';
import disabledReasonSlots from './disabled-reason/slots.json';
import { EmptyState } from './empty-state/empty-state.tsx';
import emptyStateSlots from './empty-state/slots.json';
import { ErrorState } from './error-state/error-state.tsx';
import errorStateSlots from './error-state/slots.json';
import { LoadingSkeleton } from './loading-skeleton/loading-skeleton.tsx';
import loadingSkeletonSlots from './loading-skeleton/slots.json';
import { LocaleSwitcher } from './locale-switcher/locale-switcher.tsx';
import localeSwitcherSlots from './locale-switcher/slots.json';
import { MoneyAmount } from './money-amount/money-amount.tsx';
import moneyAmountSlots from './money-amount/slots.json';
import { OfflineBanner } from './offline-banner/offline-banner.tsx';
import offlineBannerSlots from './offline-banner/slots.json';
import { OrgDate } from './org-date/org-date.tsx';
import orgDateSlots from './org-date/slots.json';
import { OtpInput } from './otp-input/otp-input.tsx';
import otpInputSlots from './otp-input/slots.json';
import { PrimaryActionBar } from './primary-action-bar/primary-action-bar.tsx';
import primaryActionBarSlots from './primary-action-bar/slots.json';
import { RecordList } from './record-list/record-list.tsx';
import recordListSlots from './record-list/slots.json';
import { ScanSheet } from './scan-sheet/scan-sheet.tsx';
import scanSheetSlots from './scan-sheet/slots.json';
import { StateBadge } from './state-badge/state-badge.tsx';
import stateBadgeSlots from './state-badge/slots.json';
import { StatusChip } from './status-chip/status-chip.tsx';
import statusChipSlots from './status-chip/slots.json';

export interface SlotsManifest {
  composite: string;
  platforms: string[];
  slots: string[];
  slotProps?: Record<string, string>;
  variants: Record<string, string[]>;
}

interface RegistryEntry {
  component: object;
  manifest: SlotsManifest;
}

// DST-090: the data the workbench parity script (T14) compares with ui-web. Order follows the spec slot lists.
export const compositeRegistry: readonly RegistryEntry[] = [
  { component: AssetCard, manifest: assetCardSlots },
  { component: ConfirmDangerous, manifest: confirmDangerousSlots },
  { component: DisabledReason, manifest: disabledReasonSlots },
  { component: EmptyState, manifest: emptyStateSlots },
  { component: ErrorState, manifest: errorStateSlots },
  { component: LoadingSkeleton, manifest: loadingSkeletonSlots },
  { component: LocaleSwitcher, manifest: localeSwitcherSlots },
  { component: MoneyAmount, manifest: moneyAmountSlots },
  { component: OfflineBanner, manifest: offlineBannerSlots },
  { component: OrgDate, manifest: orgDateSlots },
  { component: OtpInput, manifest: otpInputSlots },
  { component: PrimaryActionBar, manifest: primaryActionBarSlots },
  { component: RecordList, manifest: recordListSlots },
  { component: ScanSheet, manifest: scanSheetSlots },
  { component: StateBadge, manifest: stateBadgeSlots },
  { component: StatusChip, manifest: statusChipSlots },
];
