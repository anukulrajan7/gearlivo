import { View } from 'react-native';
import { formatPaise } from '@gearlivo/i18n';
import { useCopy } from '../../copy/copy-provider.tsx';
import { cn } from '../../lib/cn.ts';
import { reportDevError } from '../../lib/dev-error.ts';
import { Text } from '../../primitives/text.tsx';
import { StateBadge } from '../state-badge/state-badge.tsx';

const QUALIFIER_GROUP = 'qualifier';

type Qualifier = 'estimated' | 'billed' | 'collected';

interface MoneyAmountProps {
  paise: number | bigint;
  qualifier?: Qualifier;
  variant?: 'compact' | 'exact' | 'emphasis';
}

function MoneyValue({ text, emphasis }: { text: string; emphasis: boolean }) {
  // numberOfLines 1 is the native form of white-space: nowrap (DS-030).
  return (
    <Text numberOfLines={1} variant={emphasis ? 'titleSection' : 'body'} className="tabular-nums">
      {text}
    </Text>
  );
}

function MoneyQualifier({ value }: { value: Qualifier }) {
  return <StateBadge group={QUALIFIER_GROUP} value={value} />;
}

// DS-030: integer arithmetic only (formatPaise), en-IN grouping, Latin digits, the whole amount spoken.
function MoneyAmountRoot({ paise, qualifier, variant = 'exact' }: MoneyAmountProps) {
  const { t, locale } = useCopy();
  if (typeof paise === 'number' && !Number.isInteger(paise)) {
    reportDevError(`MoneyAmount: ${String(paise)} is not a whole number of paise. Pass integer paise (DS-030).`);
    return null;
  }
  const amount = BigInt(paise);
  const text = formatPaise(amount, locale);
  const shown = variant === 'compact' && text.endsWith('.00') ? text.slice(0, -3) : text;
  const magnitude = amount < 0n ? -amount : amount;
  const rupees = magnitude / 100n;
  // Above 2^53 a number would round, so the full grouped figure is read as written.
  const spoken =
    rupees <= BigInt(Number.MAX_SAFE_INTEGER)
      ? t('common.money.spoken', { rupees: Number(rupees), paise: Number(magnitude % 100n) })
      : formatPaise(magnitude, locale);
  const label = amount < 0n ? t('common.money.negative', { amount: spoken }) : spoken;
  const qualifierWord = qualifier === undefined ? '' : `, ${t(`common.state.qualifier.${qualifier}`)}`;
  return (
    <View accessible accessibilityLabel={`${label}${qualifierWord}`} className={cn('flex-row flex-wrap items-center gap-2')}>
      <MoneyValue text={shown} emphasis={variant === 'emphasis'} />
      {qualifier === undefined ? null : <MoneyQualifier value={qualifier} />}
    </View>
  );
}

export const MoneyAmount = Object.assign(MoneyAmountRoot, { Value: MoneyValue, Qualifier: MoneyQualifier });
