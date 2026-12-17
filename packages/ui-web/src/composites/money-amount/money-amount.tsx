import { formatPaise } from '@gearlivo/i18n';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn.ts';
import { reportDevError } from '../../lib/dev-error.ts';
import { useUi } from '../../lib/ui-context.tsx';

export interface MoneyAmountProps {
  paise: bigint | number;
  qualifier?: string;
  variant?: 'compact' | 'exact' | 'emphasis';
}

function toBigInt(paise: bigint | number): bigint {
  if (typeof paise === 'bigint') return paise;
  if (!Number.isSafeInteger(paise)) {
    reportDevError(`MoneyAmount: ${String(paise)} is not a whole number of paise. Pass integer paise (DS-030).`);
    return BigInt(Math.trunc(paise));
  }
  return BigInt(paise);
}

// DS-030: integer paise in, text out. No float maths: the formatter splits rupees and paise with BigInt division.
function MoneyAmountRoot({ paise, qualifier, variant = 'exact' }: MoneyAmountProps) {
  const { t, locale } = useUi();
  const amount = toBigInt(paise);
  const exact = formatPaise(amount, locale);
  const visible = variant === 'compact' && exact.endsWith('.00') ? exact.slice(0, -3) : exact;
  const absolute = amount < 0n ? -amount : amount;
  const rupees = absolute / 100n;
  const rest = absolute % 100n;
  const spokenAmount =
    rupees <= BigInt(Number.MAX_SAFE_INTEGER) ? t('common.money.spoken', { rupees: Number(rupees), paise: Number(rest) }) : visible;
  const spoken = amount < 0n ? t('common.money.negative', { amount: spokenAmount }) : spokenAmount;
  return (
    <span
      role="img"
      aria-label={qualifier === undefined ? spoken : `${spoken} ${qualifier}`}
      data-money=""
      data-variant={variant}
      className="inline-flex items-baseline gap-2"
    >
      <span
        data-money-value=""
        data-latin-only
        className={cn('whitespace-nowrap tabular-nums', variant === 'emphasis' ? 'text-display-number' : 'text-body')}
      >
        {visible}
      </span>
      {qualifier === undefined ? null : <MoneyAmountQualifier>{qualifier}</MoneyAmountQualifier>}
    </span>
  );
}

function MoneyAmountValue({ className, ...props }: ComponentProps<'span'>) {
  return <span className={cn('whitespace-nowrap tabular-nums', className)} {...props} />;
}

function MoneyAmountQualifier({ className, ...props }: ComponentProps<'span'>) {
  return <span className={cn('text-caption text-muted-foreground', className)} {...props} />;
}

export const MoneyAmount = Object.assign(MoneyAmountRoot, { Value: MoneyAmountValue, Qualifier: MoneyAmountQualifier });
