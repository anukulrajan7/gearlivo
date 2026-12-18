import { useId, useState } from 'react';
import { monthOf, overlapsRange } from '../../lib/plain-date.ts';
import type { ViewState } from '../../lib/state-gate.tsx';
import { useUi } from '../../lib/ui-context.tsx';
import { Input } from '../../primitives/input.tsx';
import { Label } from '../../primitives/label.tsx';
import { AvailabilityCalendar } from '../availability-calendar/availability-calendar.tsx';
import type { BlockedRange, PickedRange } from '../availability-calendar/availability-calendar.tsx';

export interface DateRangePickerProps {
  value: PickedRange;
  onChange: (value: PickedRange) => void;
  blocked: readonly BlockedRange[];
  initialMonth: string;
  minDate?: string;
  state?: ViewState;
  onRetry?: () => void;
}

// GP-S02: typed entry stays an equal path to the calendar. The error text is linked to the end field (GP-053, §6.6).
export function DateRangePicker({ value, onChange, blocked, initialMonth, minDate, state = 'ready', onRetry }: DateRangePickerProps) {
  const { t, orgTimeZone } = useUi();
  const base = useId();
  const [month, setMonth] = useState(monthOf(value.start !== undefined && value.start !== '' ? value.start : initialMonth));
  const { start, end } = value;
  const hasRange = start !== undefined && end !== undefined && start !== '' && end !== '';
  let errorKey: string | undefined;
  if (hasRange && end <= start) errorKey = 'gp.wizard.endBeforeStart';
  else if (hasRange && overlapsRange({ start, end }, blocked)) errorKey = 'gp.calendar.rangeBlocked';
  const errorId = `${base}-error`;
  const helpId = `${base}-help`;
  return (
    <div data-date-range-picker="" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${base}-start`}>{t('gp.wizard.startDate')}</Label>
          <Input
            id={`${base}-start`}
            type="date"
            value={start ?? ''}
            describedBy={helpId}
            {...(minDate === undefined ? {} : { min: minDate })}
            onChange={(event) => {
              onChange({ start: event.target.value, end });
              if (event.target.value !== '') setMonth(monthOf(event.target.value));
            }}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${base}-end`}>{t('gp.wizard.endDate')}</Label>
          <Input
            id={`${base}-end`}
            type="date"
            value={end ?? ''}
            invalid={errorKey !== undefined}
            describedBy={errorKey === undefined ? helpId : `${helpId} ${errorId}`}
            onChange={(event) => {
              onChange({ start, end: event.target.value });
            }}
          />
        </div>
      </div>
      <p id={helpId} className="text-caption text-muted-foreground">
        {t('gp.wizard.datesHelp', { tz: orgTimeZone })}
      </p>
      <p id={errorId} role={errorKey === undefined ? undefined : 'alert'} className="text-caption text-danger-subtle-foreground empty:hidden">
        {errorKey === undefined ? null : t(errorKey)}
      </p>
      <AvailabilityCalendar
        month={month}
        onMonthChange={setMonth}
        value={value}
        onChange={onChange}
        blocked={blocked}
        state={state}
        {...(minDate === undefined ? {} : { minDate })}
        {...(onRetry === undefined ? {} : { onRetry })}
      />
    </div>
  );
}
