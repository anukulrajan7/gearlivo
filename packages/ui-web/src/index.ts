export { cn } from './lib/cn.ts';
export { Icon } from './lib/icon.tsx';
export type { IconProps, IconSize } from './lib/icon.tsx';
export { ReversedMark } from './lib/reversed-mark.tsx';
export { UiProvider, useT, useUi } from './lib/ui-context.tsx';
export type { UiProviderProps, UiContextValue, Translate } from './lib/ui-context.tsx';

export { Alert, AlertDescription, AlertTitle, alertVariants } from './primitives/alert.tsx';
export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
} from './primitives/alert-dialog.tsx';
export { Badge, badgeVariants } from './primitives/badge.tsx';
export { Button, buttonVariants } from './primitives/button.tsx';
export type { ButtonProps } from './primitives/button.tsx';
export { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './primitives/card.tsx';
export { Checkbox } from './primitives/checkbox.tsx';
export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from './primitives/dialog.tsx';
export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './primitives/dropdown-menu.tsx';
export { Input } from './primitives/input.tsx';
export type { InputProps } from './primitives/input.tsx';
export { InputOTP, InputOTPGroup, InputOTPSlot } from './primitives/input-otp.tsx';
export { Label } from './primitives/label.tsx';
export type { LabelProps } from './primitives/label.tsx';
export { RadioGroup, RadioGroupItem } from './primitives/radio-group.tsx';
export { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from './primitives/select.tsx';
export {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './primitives/sheet.tsx';
export {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from './primitives/sidebar.tsx';
export { Skeleton } from './primitives/skeleton.tsx';
export { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from './primitives/table.tsx';
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './primitives/tooltip.tsx';

export { ActionTimeline } from './composites/action-timeline/action-timeline.tsx';
export type { ActionTimelineProps, TimelineEvent } from './composites/action-timeline/action-timeline.tsx';
export { ConfirmDangerous } from './composites/confirm-dangerous/confirm-dangerous.tsx';
export type { ConfirmDangerousProps } from './composites/confirm-dangerous/confirm-dangerous.tsx';
export { DataTable } from './composites/data-table/data-table.tsx';
export type { DataTableColumn, DataTableProps, DataTableQuery, SortDirection } from './composites/data-table/data-table.tsx';
export { DetailLayout } from './composites/detail-layout/detail-layout.tsx';
export { DisabledReason } from './composites/disabled-reason/disabled-reason.tsx';
export type { DisabledReasonProps } from './composites/disabled-reason/disabled-reason.tsx';
export { EmptyState } from './composites/empty-state/empty-state.tsx';
export type { EmptyStateProps, EmptyStateVariant } from './composites/empty-state/empty-state.tsx';
export { ErrorState } from './composites/error-state/error-state.tsx';
export type { ErrorStateProps } from './composites/error-state/error-state.tsx';
export { LoadingSkeleton } from './composites/loading-skeleton/loading-skeleton.tsx';
export type { LoadingSkeletonProps, SkeletonShape } from './composites/loading-skeleton/loading-skeleton.tsx';
export { MoneyAmount } from './composites/money-amount/money-amount.tsx';
export type { MoneyAmountProps } from './composites/money-amount/money-amount.tsx';
export { OfflineBanner } from './composites/offline-banner/offline-banner.tsx';
export type { OfflineBannerProps } from './composites/offline-banner/offline-banner.tsx';
export { OrgDate } from './composites/org-date/org-date.tsx';
export type { OrgDateProps } from './composites/org-date/org-date.tsx';
export { OtpInput } from './composites/otp-input/otp-input.tsx';
export type { OtpInputProps } from './composites/otp-input/otp-input.tsx';
export { PrimaryActionBar } from './composites/primary-action-bar/primary-action-bar.tsx';
export { RecordHeader } from './composites/record-header/record-header.tsx';
export type { BreadcrumbProps, Crumb, RecordHeaderProps } from './composites/record-header/record-header.tsx';
export { StaleLabel } from './composites/stale-label/stale-label.tsx';
export type { StaleLabelProps } from './composites/stale-label/stale-label.tsx';
export { StateBadge } from './composites/state-badge/state-badge.tsx';
export type { Appearance, BadgeContextName, StateBadgeProps } from './composites/state-badge/state-badge.tsx';
export { StatusChip } from './composites/status-chip/status-chip.tsx';
export type { CommandStatus, StatusChipProps, SummaryState } from './composites/status-chip/status-chip.tsx';
export { AccessoryChecklist } from './composites/accessory-checklist/accessory-checklist.tsx';
export type { AccessoryChecklistProps, AccessoryItem, AccessoryAnswer } from './composites/accessory-checklist/accessory-checklist.tsx';
export { ActionCard } from './composites/action-card/action-card.tsx';
export type { ActionCardProps } from './composites/action-card/action-card.tsx';
export { ActionStepList } from './composites/action-step-list/action-step-list.tsx';
export type { ActionStep, ActionStepListProps, StepStatus } from './composites/action-step-list/action-step-list.tsx';
export { AvailabilityCalendar } from './composites/availability-calendar/availability-calendar.tsx';
export type { AvailabilityCalendarProps, BlockedRange, PickedRange } from './composites/availability-calendar/availability-calendar.tsx';
export { ContractDownloadButton } from './composites/contract-download-button/contract-download-button.tsx';
export type { ContractDownloadButtonProps } from './composites/contract-download-button/contract-download-button.tsx';
export { DateRangePicker } from './composites/date-range-picker/date-range-picker.tsx';
export type { DateRangePickerProps } from './composites/date-range-picker/date-range-picker.tsx';
export { DepositBalanceCard } from './composites/deposit-balance-card/deposit-balance-card.tsx';
export type { DepositBalanceCardProps } from './composites/deposit-balance-card/deposit-balance-card.tsx';
export { DiscrepancyList, discrepancyResolutions, discrepancyTypes } from './composites/discrepancy-list/discrepancy-list.tsx';
export type { DiscrepancyItem, DiscrepancyListProps, DiscrepancyResolution, DiscrepancyType } from './composites/discrepancy-list/discrepancy-list.tsx';
export { DueList } from './composites/due-list/due-list.tsx';
export type { DueListProps, DueRow } from './composites/due-list/due-list.tsx';
export { EvidenceGrid } from './composites/evidence-grid/evidence-grid.tsx';
export type { EvidenceGridProps, EvidenceItem } from './composites/evidence-grid/evidence-grid.tsx';
export { InspectionChecklist, inspectionCheckKeys, inspectionFindingTypes, inspectionGrades } from './composites/inspection-checklist/inspection-checklist.tsx';
export type { CheckResult, InspectionChecklistProps, InspectionCheckKey, InspectionFindingType, InspectionGrade } from './composites/inspection-checklist/inspection-checklist.tsx';
export { ProposalCard, proposalRejectReasons } from './composites/proposal-card/proposal-card.tsx';
export type { ProposalCardProps, ProposalRejectReason } from './composites/proposal-card/proposal-card.tsx';
export { RentalHeader } from './composites/rental-header/rental-header.tsx';
export type { RentalHeaderProps } from './composites/rental-header/rental-header.tsx';
export { RentalLineTable } from './composites/rental-line-table/rental-line-table.tsx';
export type { LineDue, RentalLine, RentalLineTableProps } from './composites/rental-line-table/rental-line-table.tsx';
export { ReservationConflictPanel } from './composites/reservation-conflict-panel/reservation-conflict-panel.tsx';
export type { ConflictAlternative, ReservationConflict, ReservationConflictPanelProps } from './composites/reservation-conflict-panel/reservation-conflict-panel.tsx';
export { ScanInput } from './composites/scan-input/scan-input.tsx';
export type { ManualReason, ScanInputProps, ScanResult } from './composites/scan-input/scan-input.tsx';
export { SignaturePad } from './composites/signature-pad/signature-pad.tsx';
export type { SignatureMethod, SignaturePadProps } from './composites/signature-pad/signature-pad.tsx';
export { TermsAcceptance } from './composites/terms-acceptance/terms-acceptance.tsx';
export type { TermsAcceptanceProps, TermsUnit } from './composites/terms-acceptance/terms-acceptance.tsx';
export { StateGate } from './lib/state-gate.tsx';
export type { StateGateProps, ViewState } from './lib/state-gate.tsx';
// --- customers (S2-T15) ---
export { Tabs, TabsContent, TabsList, TabsTrigger } from './primitives/tabs.tsx';
