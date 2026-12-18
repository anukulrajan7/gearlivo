import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { ReactElement } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { I18n } from '@gearlivo/i18n';
import {
  AvailabilityCalendar,
  Button,
  DateRangePicker,
  RentalHeader,
  RentalLineTable,
  ReservationConflictPanel,
} from '../src/index.ts';
import type { PickedRange } from '../src/index.ts';
import { Wrap, expectAxeClean, loadI18n, nth, renderUi } from './helpers.tsx';

let i18n: I18n;
beforeAll(async () => {
  i18n = await loadI18n();
});

const wrapped = (ui: ReactElement) => <Wrap i18n={i18n}>{ui}</Wrap>;

const blocked = [{ start: '2026-12-10', end: '2026-12-12', reason: 'reserved' }];

describe('RentalHeader', () => {
  const base = { rentalId: 'R-1093', customerName: 'Acme Pvt Ltd', start: '2026-12-01', end: '2026-12-15', basis: 'daily', unitCount: 2, status: 'active' } as const;

  it('GP-S05: shows title, dates, status badge and unit count', async () => {
    const { container } = renderUi(<RentalHeader {...base} />, i18n);
    expect(screen.getByRole('heading', { level: 1, name: 'R-1093 · Acme Pvt Ltd' })).toBeInTheDocument();
    expect(screen.getByText(/1 Dec 2026 to 15 Dec 2026 · Daily · 2 units/)).toBeInTheDocument();
    expect(container.querySelector('[data-state-badge]')).toHaveTextContent('Active');
    await expectAxeClean(container);
  });

  it('GP-S05: the money slot shows only with showMoney', () => {
    const money = <span>MONEY-SLOT</span>;
    const { rerender } = renderUi(<RentalHeader {...base} money={money} />, i18n);
    expect(screen.queryByText('MONEY-SLOT')).toBeNull();
    rerender(wrapped(<RentalHeader {...base} money={money} showMoney />));
    expect(screen.getByText('MONEY-SLOT')).toBeInTheDocument();
  });

  it('GP-S05: loading and error states replace the header; retry is offered', async () => {
    const onRetry = vi.fn();
    const { rerender } = renderUi(<RentalHeader {...base} state="loading" />, i18n);
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    rerender(wrapped(<RentalHeader {...base} state="error" onRetry={onRetry} />));
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe('RentalLineTable', () => {
  const lines = [
    { id: 'l1', unit: 'GL-000233', serial: 'SN123', status: 'out', due: { kind: 'overdue', date: '2026-12-01', daysLate: 3 } },
    { id: 'l2', unit: 'GL-000234', serial: 'SN124', status: 'reserved', queued: true },
  ] as const;

  it('GP-S05: one row per line with unit, serial, status, overdue word and per-line actions', async () => {
    const { container } = renderUi(
      <RentalLineTable lines={lines} renderActions={(line) => <Button size="sm">{`Open ${line.unit}`}</Button>} />,
      i18n,
    );
    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(3);
    expect(within(nth(rows, 1)).getByText('Overdue')).toBeInTheDocument();
    expect(within(nth(rows, 1)).getByText('3 days overdue')).toBeInTheDocument();
    expect(within(nth(rows, 2)).getByText('Saved on this phone')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open GL-000234' })).toBeInTheDocument();
    await expectAxeClean(container);
  });

  it('GP-S05: empty, loading and error states', () => {
    const { rerender } = renderUi(<RentalLineTable lines={[]} />, i18n);
    expect(screen.getByText('No units on this rental')).toBeInTheDocument();
    rerender(wrapped(<RentalLineTable lines={lines} state="loading" />));
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    rerender(wrapped(<RentalLineTable lines={lines} state="error" />));
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });
});

function Calendar({ onValue }: { onValue?: (value: PickedRange) => void }) {
  const [month, setMonth] = useState('2026-12');
  const [value, setValue] = useState<PickedRange>({});
  return (
    <AvailabilityCalendar
      month={month}
      onMonthChange={setMonth}
      value={value}
      onChange={(next) => {
        setValue(next);
        onValue?.(next);
      }}
      blocked={blocked}
    />
  );
}

describe('AvailabilityCalendar', () => {
  it('GP-S02: blocked days say why in their name and cannot be picked', async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    renderUi(<Calendar onValue={onValue} />, i18n);
    const day = screen.getByRole('button', { name: '10 Dec 2026, not available: reserved' });
    expect(day).toHaveAttribute('aria-disabled', 'true');
    await user.click(day);
    expect(onValue).not.toHaveBeenCalled();
  });

  it('GP-S02: picks a start then an end, and restarts when the range would cross a blocked day', async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    renderUi(<Calendar onValue={onValue} />, i18n);
    await user.click(screen.getByRole('button', { name: '3 Dec 2026' }));
    await user.click(screen.getByRole('button', { name: '8 Dec 2026' }));
    expect(onValue).toHaveBeenLastCalledWith({ start: '2026-12-03', end: '2026-12-08' });
    await user.click(screen.getByRole('button', { name: '3 Dec 2026, start date' }));
    await user.click(screen.getByRole('button', { name: '14 Dec 2026' }));
    expect(onValue).toHaveBeenLastCalledWith({ start: '2026-12-14' });
  });

  it('GP-S02: arrow keys move focus by day and week, and month buttons change the month', async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<Calendar />, i18n);
    screen.getByRole('button', { name: '1 Dec 2026' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('button', { name: '2 Dec 2026' })).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('button', { name: '9 Dec 2026' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(screen.getByRole('grid', { name: /January 2027/ })).toBeInTheDocument();
    await expectAxeClean(container);
  });

  it('GP-S02: PageDown and PageUp move focus by month and keep the day', async () => {
    const user = userEvent.setup();
    renderUi(<Calendar />, i18n);
    screen.getByRole('button', { name: '9 Dec 2026' }).focus();
    await user.keyboard('{PageDown}');
    expect(screen.getByRole('grid', { name: /January 2027/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '9 Jan 2027' })).toHaveFocus();
    await user.keyboard('{PageUp}');
    expect(screen.getByRole('grid', { name: /December 2026/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '9 Dec 2026' })).toHaveFocus();
  });

  it('GP-S02: loading and error states', () => {
    const props = { month: '2026-12', onMonthChange: () => undefined, value: {}, onChange: () => undefined, blocked } as const;
    const { rerender } = renderUi(<AvailabilityCalendar {...props} state="loading" />, i18n);
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    rerender(wrapped(<AvailabilityCalendar {...props} state="error" />));
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });
});

function Picker({ initial }: { initial: PickedRange }) {
  const [value, setValue] = useState<PickedRange>(initial);
  return <DateRangePicker value={value} onChange={setValue} blocked={blocked} initialMonth="2026-12" />;
}

describe('DateRangePicker', () => {
  it('GP-S02: typed dates show an error tied to the end field when the end is before the start, and a one-day range is allowed', async () => {
    const { container } = renderUi(<Picker initial={{ start: '2026-12-05', end: '2026-12-04' }} />, i18n);
    const end = screen.getByLabelText('End date');
    expect(end).toHaveAttribute('aria-invalid', 'true');
    const message = screen.getByText('The end date must be after the start date');
    expect(end.getAttribute('aria-describedby')).toContain(message.id);
    expect(message).toHaveAttribute('role', 'alert');
    await expectAxeClean(container);
  });

  it('GP-S02: a one-day range (end on the start date) shows no error', () => {
    renderUi(<Picker initial={{ start: '2026-12-05', end: '2026-12-05' }} />, i18n);
    expect(screen.getByLabelText('End date')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('GP-S02: a range that crosses a blocked day is refused with a message', () => {
    renderUi(<Picker initial={{ start: '2026-12-08', end: '2026-12-14' }} />, i18n);
    expect(screen.getByText('Some days in this range are not available')).toBeInTheDocument();
  });

  it('GP-S02: a valid range shows no error and the timezone help text', () => {
    renderUi(<Picker initial={{ start: '2026-12-01', end: '2026-12-05' }} />, i18n);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('Dates use Asia/Kolkata time.')).toBeInTheDocument();
  });
});

describe('ReservationConflictPanel', () => {
  const conflicts = [
    { id: 'c1', unit: 'GL-000233', model: 'Dell Latitude 5440', rental: 'R-1001', from: '2026-12-10', to: '2026-12-15', alternatives: [{ id: 'a1', unit: 'GL-000240' }, { id: 'a2', unit: 'GL-000241' }] },
    { id: 'c2', unit: 'GL-000250', model: 'HP EliteBook', rental: 'R-1002', from: '2026-12-10', to: '2026-12-15', alternatives: [], freeFrom: '2026-12-20' },
  ];

  it('GP-S04: an alert says nothing was reserved, lists alternatives, and reports the chosen one', async () => {
    const user = userEvent.setup();
    const onUse = vi.fn();
    const { container } = renderUi(<ReservationConflictPanel conflicts={conflicts} onUseAlternative={onUse} onChangeDates={() => undefined} onChangeModel={() => undefined} />, i18n);
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText("Couldn't reserve. No units were reserved.")).toBeInTheDocument();
    expect(screen.getByText(/GL-000233 is already reserved for R-1001, 10 Dec 2026 to 15 Dec 2026\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Use GL-000241 instead of GL-000233' }));
    expect(onUse).toHaveBeenCalledWith('c1', 'a2');
    await expectAxeClean(container);
  });

  it('GP-S04: with no alternatives it says so, shows the free date and offers Change dates and Change model', async () => {
    const user = userEvent.setup();
    const onDates = vi.fn();
    renderUi(<ReservationConflictPanel conflicts={conflicts} onUseAlternative={() => undefined} onChangeDates={onDates} onChangeModel={() => undefined} />, i18n);
    expect(screen.getByText('No other HP EliteBook is free for these dates.')).toBeInTheDocument();
    expect(screen.getByText('Free from 20 Dec 2026')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Change dates' }));
    expect(onDates).toHaveBeenCalledOnce();
  });
});
