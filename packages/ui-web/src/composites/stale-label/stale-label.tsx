import { formatOrgDate } from '@gearlivo/i18n';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn.ts';
import { useUi } from '../../lib/ui-context.tsx';

export interface StaleLabelProps {
  state: 'fresh' | 'stale' | 'unknown';
  updatedAt?: string;
  tone?: 'subtle' | 'warning';
}

// Text only and never announced on a tick (Appendix E.1): it is plain text, not a live region.
function StaleLabelRoot({ state, updatedAt, tone = 'subtle' }: StaleLabelProps) {
  const { t, locale, orgTimeZone } = useUi();
  if (state === 'fresh') return null;
  const hasTime = state === 'stale' && updatedAt !== undefined;
  const text = hasTime
    ? t('common.stale.lastUpdated', { time: formatOrgDate(updatedAt, orgTimeZone, 'dateTime', locale) })
    : t('common.stale.mayBeOutdated');
  return <StaleLabelHint data-tone={tone}>{text}</StaleLabelHint>;
}

function StaleLabelHint({ className, ...props }: ComponentProps<'span'>) {
  return <span data-stale-label="" className={cn('text-caption text-muted-foreground data-[tone=warning]:text-warning-subtle-foreground', className)} {...props} />;
}

function StaleLabelTime({ className, ...props }: ComponentProps<'time'>) {
  return <time className={cn('tabular-nums whitespace-nowrap', className)} {...props} />;
}

export const StaleLabel = Object.assign(StaleLabelRoot, { Time: StaleLabelTime, Hint: StaleLabelHint });
