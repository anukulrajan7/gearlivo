import type { ReactNode } from 'react';
import { formatDay } from '../../lib/format-day.ts';
import { StateGate } from '../../lib/state-gate.tsx';
import type { ViewState } from '../../lib/state-gate.tsx';
import { useUi } from '../../lib/ui-context.tsx';
import { RecordHeader } from '../record-header/record-header.tsx';
import { StaleLabel } from '../stale-label/stale-label.tsx';
import { StateBadge } from '../state-badge/state-badge.tsx';

const RENTAL_GROUP = 'rental';

export interface RentalHeaderProps {
  rentalId: string;
  customerName: string;
  start: string;
  end: string;
  basis: 'daily' | 'weekly' | 'monthly';
  unitCount: number;
  status: string;
  showMoney?: boolean;
  money?: ReactNode;
  staleState?: 'fresh' | 'stale' | 'unknown';
  updatedAt?: string;
  actions?: ReactNode;
  state?: ViewState;
  onRetry?: () => void;
}

// GP-S05: money is a slot the screen fills, and it renders only when showMoney is true (warehouse sees no money).
export function RentalHeader({
  rentalId,
  customerName,
  start,
  end,
  basis,
  unitCount,
  status,
  showMoney = false,
  money,
  staleState = 'fresh',
  updatedAt,
  actions,
  state = 'ready',
  onRetry,
}: RentalHeaderProps) {
  const { t, locale, orgTimeZone } = useUi();
  return (
    <StateGate state={state} shape="line" rows={3} onRetry={onRetry}>
      <RecordHeader variant="rental">
        <RecordHeader.Title>{t('gp.detail.title', { rental: rentalId, customer: customerName })}</RecordHeader.Title>
        <RecordHeader.State>
          <StateBadge group={RENTAL_GROUP} value={status} />
          <StaleLabel state={staleState} {...(updatedAt === undefined ? {} : { updatedAt })} />
        </RecordHeader.State>
        <RecordHeader.Meta>
          {t('gp.detail.meta', {
            start: formatDay(start, locale, orgTimeZone),
            end: formatDay(end, locale, orgTimeZone),
            basis: t(`gp.wizard.rate.${basis}`),
            count: unitCount,
          })}
        </RecordHeader.Meta>
        {showMoney && money !== undefined ? <div data-rental-money="">{money}</div> : null}
        {actions === undefined ? null : <RecordHeader.Actions>{actions}</RecordHeader.Actions>}
      </RecordHeader>
    </StateGate>
  );
}
