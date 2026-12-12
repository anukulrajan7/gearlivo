import type { ComponentProps } from 'react';
import { formatOrgDate, formatPlainDate } from '@gearlivo/i18n';
import { cn } from '../../lib/cn.ts';
import { useUi } from '../../lib/ui-context.tsx';

export interface OrgDateProps {
  value: string;
  kind: 'date' | 'datetime';
  relative?: string;
  showZone?: boolean;
}

const PLAIN_DATE = /^\d{4}-\d{2}-\d{2}$/;

// DS-031: a calendar date (YYYY-MM-DD) never shifts; an instant is shown in the organisation zone, never the device zone.
function OrgDateRoot({ value, kind, relative, showZone = true }: OrgDateProps) {
  const { t, locale, orgTimeZone } = useUi();
  const plain = PLAIN_DATE.test(value);
  const text = plain ? formatPlainDate(value, locale) : formatOrgDate(value, orgTimeZone, kind === 'date' ? 'date' : 'dateTime', locale);
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zoneNote = showZone && !plain && kind === 'datetime' && deviceZone !== orgTimeZone;
  return (
    <span data-org-date="" className="inline-flex flex-wrap items-baseline gap-2">
      <time dateTime={value} className="tabular-nums whitespace-nowrap">
        {text}
      </time>
      {zoneNote ? <OrgDateTz>{t('common.date.orgTz', { timezone: orgTimeZone })}</OrgDateTz> : null}
      {relative === undefined ? null : <span className="text-caption text-muted-foreground">{relative}</span>}
    </span>
  );
}

function OrgDateTz({ className, ...props }: ComponentProps<'span'>) {
  return <span className={cn('text-caption text-muted-foreground', className)} {...props} />;
}

export const OrgDate = Object.assign(OrgDateRoot, { Tz: OrgDateTz });
