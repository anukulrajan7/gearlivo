import { formatPaise } from '@gearlivo/i18n';
import type { ReactNode } from 'react';
import { StateGate } from '../../lib/state-gate.tsx';
import type { ViewState } from '../../lib/state-gate.tsx';
import { useUi } from '../../lib/ui-context.tsx';
import { Card, CardHeader, CardTitle } from '../../primitives/card.tsx';
import { EmptyState } from '../empty-state/empty-state.tsx';
import { MoneyAmount } from '../money-amount/money-amount.tsx';

const TITLE_ID = 'deposit-balance-title';

export interface DepositBalanceCardProps {
  showMoney: boolean;
  heldPaise: bigint | number;
  adjustedPaise: bigint | number;
  releasedPaise: bigint | number;
  remainingPaise: bigint | number;
  pendingAdjustmentPaise?: bigint | number;
  actions?: ReactNode;
  state?: ViewState;
  onRetry?: () => void;
}

// GP-S11: integer paise in, the shared MoneyAmount out. Without finance access nothing renders, not even a placeholder (warehouse sees no deposit).
export function DepositBalanceCard({ showMoney, heldPaise, adjustedPaise, releasedPaise, remainingPaise, pendingAdjustmentPaise, actions, state = 'ready', onRetry }: DepositBalanceCardProps) {
  const { t, locale } = useUi();
  if (!showMoney) return null;
  const rows = [
    { id: 'held', label: t('gp.deposit.held'), paise: heldPaise },
    { id: 'adjusted', label: t('gp.deposit.adjusted'), paise: adjustedPaise },
    { id: 'released', label: t('gp.deposit.released'), paise: releasedPaise },
    { id: 'remaining', label: t('gp.deposit.remaining'), paise: remainingPaise },
  ];
  return (
    <StateGate state={state} shape="card" rows={1} onRetry={onRetry}>
      <Card data-deposit-balance-card="" aria-labelledby={TITLE_ID} role="group">
        <CardHeader>
          <CardTitle id={TITLE_ID}>{t('gp.deposit.title')}</CardTitle>
        </CardHeader>
        {BigInt(heldPaise) === 0n ? (
          <EmptyState>
            <EmptyState.Body>{t('gp.deposit.empty')}</EmptyState.Body>
          </EmptyState>
        ) : (
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {rows.map((row) => (
              <div key={row.id} data-row={row.id} className="flex flex-col gap-2">
                <dt className="text-caption text-muted-foreground">{row.label}</dt>
                <dd>
                  <MoneyAmount paise={row.paise} variant={row.id === 'remaining' ? 'emphasis' : 'exact'} />
                </dd>
              </div>
            ))}
          </dl>
        )}
        {pendingAdjustmentPaise === undefined ? null : (
          <p role="status" className="text-body">
            {t('gp.deposit.pending', { amount: formatPaise(BigInt(pendingAdjustmentPaise), locale) })}
          </p>
        )}
        {actions === undefined ? null : <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </Card>
    </StateGate>
  );
}
