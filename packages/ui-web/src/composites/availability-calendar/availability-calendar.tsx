import { Ban, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { cn } from '../../lib/cn.ts';
import { Icon } from '../../lib/icon.tsx';
import { addDays, addMonths, blockedOn, monthDays, monthOf, weekdayOf } from '../../lib/plain-date.ts';
import { StateGate } from '../../lib/state-gate.tsx';
import type { ViewState } from '../../lib/state-gate.tsx';
import { useUi } from '../../lib/ui-context.tsx';
import { formatDay } from '../../lib/format-day.ts';
import { Button } from '../../primitives/button.tsx';

export interface BlockedRange {
  start: string;
  end: string;
  reason?: string | undefined;
}

export interface PickedRange {
  start?: string | undefined;
  end?: string | undefined;
}

export interface AvailabilityCalendarProps {
  month: string;
  onMonthChange: (month: string) => void;
  value: PickedRange;
  onChange: (value: PickedRange) => void;
  blocked: readonly BlockedRange[];
  minDate?: string;
  state?: ViewState;
  onRetry?: () => void;
}

function overlapsBlocked(start: string, end: string, blocked: readonly BlockedRange[]): boolean {
  return blocked.some((range) => range.start <= end && start <= range.end);
}

// GP-S02: dates are plain YYYY-MM-DD and never shift with the device zone (DS-031). A blocked day cannot be picked and says why, in words.
export function AvailabilityCalendar({ month, onMonthChange, value, onChange, blocked, minDate, state = 'ready', onRetry }: AvailabilityCalendarProps) {
  const { t, locale, orgTimeZone } = useUi();
  const days = monthDays(month);
  const [focused, setFocused] = useState<string | undefined>(undefined);
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const moveFocus = useRef(false);
  const target = focused !== undefined && monthOf(focused) === month ? focused : (days.find((day) => blockedOn(day, blocked) === undefined) ?? days[0]);

  useEffect(() => {
    if (!moveFocus.current || focused === undefined) return;
    moveFocus.current = false;
    refs.current.get(focused)?.focus();
  }, [focused, month]);

  const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
  const weekdayLabels = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 4 + index))),
  );
  const lead = days[0] === undefined ? 0 : weekdayOf(days[0]);
  const cells: (string | undefined)[] = [...Array.from({ length: lead }, () => undefined), ...days];
  while (cells.length % 7 !== 0) cells.push(undefined);
  const rows = Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));

  function pick(day: string): void {
    const { start, end } = value;
    if (start === undefined || end !== undefined || day <= start || overlapsBlocked(start, day, blocked)) onChange({ start: day });
    else onChange({ start, end: day });
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, day: string): void {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const delta = step[event.key];
    let next: string | undefined;
    if (delta !== undefined) next = addDays(day, delta);
    else if (event.key === 'PageDown') next = `${addMonths(monthOf(day), 1)}-${day.slice(8)}`;
    else if (event.key === 'PageUp') next = `${addMonths(monthOf(day), -1)}-${day.slice(8)}`;
    if (next === undefined) return;
    event.preventDefault();
    moveFocus.current = true;
    setFocused(next);
    if (monthOf(next) !== month) onMonthChange(monthOf(next));
  }

  function label(day: string): string {
    const date = formatDay(day, locale, orgTimeZone);
    const range = blockedOn(day, blocked);
    if (range !== undefined) return range.reason === undefined ? t('gp.calendar.dayBlocked', { date }) : t('gp.calendar.dayBlockedReason', { date, reason: range.reason });
    if (day === value.start) return t('gp.calendar.dayStart', { date });
    if (day === value.end) return t('gp.calendar.dayEnd', { date });
    return date;
  }

  return (
    <StateGate state={state} shape="card" rows={1} onRetry={onRetry}>
      <div data-availability-calendar="" className="flex w-fit max-w-full flex-col gap-2 rounded-md border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" size="icon" aria-label={t('gp.calendar.previousMonth')} onClick={() => { onMonthChange(addMonths(month, -1)); }}>
            <Icon as={ChevronLeft} size={20} />
          </Button>
          <p aria-live="polite" className="text-label">
            {monthLabel}
          </p>
          <Button variant="ghost" size="icon" aria-label={t('gp.calendar.nextMonth')} onClick={() => { onMonthChange(addMonths(month, 1)); }}>
            <Icon as={ChevronRight} size={20} />
          </Button>
        </div>
        <table role="grid" aria-label={monthLabel} className="border-separate border-spacing-0">
          <thead>
            <tr>
              {weekdayLabels.map((name) => (
                <th key={name} scope="col" className="size-10 text-caption text-muted-foreground">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={String(rowIndex)}>
                {row.map((day, cellIndex) => {
                  if (day === undefined) return <td key={String(cellIndex)} />;
                  const range = blockedOn(day, blocked);
                  const isBlocked = range !== undefined || (minDate !== undefined && day < minDate);
                  const isStart = day === value.start;
                  const isEnd = day === value.end;
                  const inside = value.start !== undefined && value.end !== undefined && day > value.start && day < value.end;
                  return (
                    <td key={day} role="gridcell" className="p-0">
                      <button
                        type="button"
                        ref={(node) => {
                          if (node === null) refs.current.delete(day);
                          else refs.current.set(day, node);
                        }}
                        tabIndex={day === target ? 0 : -1}
                        aria-label={label(day)}
                        aria-pressed={isStart || isEnd || inside}
                        aria-disabled={isBlocked ? true : undefined}
                        onClick={() => {
                          if (!isBlocked) pick(day);
                        }}
                        onKeyDown={(event) => { onKeyDown(event, day); }}
                        className={cn(
                          'flex size-10 items-center justify-center rounded-sm text-body tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                          isBlocked && 'cursor-not-allowed text-muted-foreground line-through',
                          !isBlocked && 'hover:bg-accent',
                          inside && 'bg-accent',
                          (isStart || isEnd) && 'bg-primary text-primary-foreground hover:bg-primary-hover',
                        )}
                      >
                        {Number(day.slice(8))}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="flex items-center gap-2 text-caption text-muted-foreground">
          <Icon as={Ban} size={16} />
          {t('gp.calendar.legendBlocked')}
        </p>
      </div>
    </StateGate>
  );
}
