import type { RentalLine } from '@gearlivo/sdk';
import { formatPaise } from '@gearlivo/i18n';
import { useUi } from '@gearlivo/ui-web';

/** Amount text for an ICU placeholder; a figure on its own uses MoneyAmount (STD-WEB-27). */
export function useMoneyText(): (paise: number) => string {
  const { locale } = useUi();
  return (paise) => formatPaise(BigInt(paise), locale);
}

export function unitOf(line: RentalLine): string {
  return line.businessId ?? line.serial ?? line.assetId;
}

export function unitById(lines: readonly RentalLine[], lineId: string | null): string | undefined {
  const found = lines.find((line) => line.id === lineId);
  return found === undefined ? undefined : unitOf(found);
}

// State-map entries (tokens), shown as icon plus text.
export const badges = {
  billed: { group: 'qualifier', value: 'billed' },
  collected: { group: 'qualifier', value: 'collected' },
  estimated: { group: 'qualifier', value: 'estimated' },
  selfApproved: { group: 'approvalFlag', value: 'selfApproved' },
  awaitingApproval: { group: 'blockedReason', value: 'awaiting_approval' },
} as const;
