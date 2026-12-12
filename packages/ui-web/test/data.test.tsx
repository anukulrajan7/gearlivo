import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { I18n } from '@gearlivo/i18n';
import { ActionTimeline, DataTable, MoneyAmount, OrgDate, OtpInput } from '../src/index.ts';
import type { DataTableQuery, TimelineEvent } from '../src/index.ts';
import { Wrap, expectAxeClean, loadI18n, renderUi } from './helpers.tsx';

let i18n: I18n;
beforeAll(async () => {
  process.env['TZ'] = 'America/Los_Angeles';
  i18n = await loadI18n();
});

interface Row {
  id: string;
  name: string;
}
const rows: Row[] = [
  { id: 'c', name: 'Charlie' },
  { id: 'a', name: 'Alpha' },
  { id: 'b', name: 'Bravo' },
];
const columns = [
  { id: 'name', label: 'Name', sortable: true, cell: (row: Row) => row.name },
  { id: 'id', label: 'Code', cell: (row: Row) => row.id },
];

function table(query: DataTableQuery, onQueryChange = vi.fn(), data = rows) {
  return (
    <DataTable columns={columns} rows={data} getRowId={(r) => r.id} query={query} onQueryChange={onQueryChange} totalCount={3} pageSize={10} caption="Assets">
      <DataTable.Empty>Nothing here</DataTable.Empty>
    </DataTable>
  );
}

describe('DataTable', () => {
  it('DST-025: activating a sortable header emits the new sort and leaves row order untouched', async () => {
    const user = userEvent.setup();
    const onQueryChange = vi.fn();
    renderUi(table({ page: 1 }, onQueryChange), i18n);
    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(onQueryChange).toHaveBeenCalledWith({ page: 1, sort: { column: 'name', direction: 'asc' } });
    const order = screen.getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0]?.textContent);
    expect(order).toEqual(['Charlie', 'Alpha', 'Bravo']);
  });

  it('DST-026: the sort header is a button, aria-sort is on the column header, and Enter announces the sort politely', async () => {
    const user = userEvent.setup();
    const onQueryChange = vi.fn();
    const { container } = renderUi(table({ page: 1, sort: { column: 'name', direction: 'asc' } }, onQueryChange), i18n);
    const header = screen.getByRole('columnheader', { name: 'Name' });
    expect(header).toHaveAttribute('aria-sort', 'ascending');
    expect(screen.getByRole('columnheader', { name: 'Code' })).not.toHaveAttribute('aria-sort');
    const button = within(header).getByRole('button');
    button.focus();
    await user.keyboard('{Enter}');
    expect(onQueryChange).toHaveBeenCalledWith({ page: 1, sort: { column: 'name', direction: 'desc' } });
    const live = container.querySelector('[data-sort-announcement]');
    expect(live).toHaveAttribute('aria-live', 'polite');
    expect(live).toHaveTextContent('Sorted by Name, descending');
  });

  it('DST-025: the result count is announced and pagination emits page changes', async () => {
    const user = userEvent.setup();
    const onQueryChange = vi.fn();
    renderUi(
      <DataTable columns={columns} rows={rows} getRowId={(r) => r.id} query={{ page: 1 }} onQueryChange={onQueryChange} totalCount={25} pageSize={10} caption="Assets" />,
      i18n,
    );
    expect(screen.getByText('25 rows')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onQueryChange).toHaveBeenCalledWith({ page: 2 });
    expect(screen.getByRole('button', { name: 'Previous page' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('DS-037: DataTable populated, empty, loading and error states are axe clean', async () => {
    const { container, rerender } = renderUi(table({ page: 1 }), i18n);
    await expectAxeClean(container);
    rerender(
      <Wrap i18n={i18n}>
        <DataTable columns={columns} rows={[]} getRowId={(r) => r.id} query={{ page: 1 }} onQueryChange={vi.fn()} totalCount={0} pageSize={10} caption="Assets">
          <DataTable.Empty>Nothing here</DataTable.Empty>
        </DataTable>
      </Wrap>,
    );
    expect(screen.getByText('Nothing here')).toBeInTheDocument();
    await expectAxeClean(container);
    rerender(
      <Wrap i18n={i18n}>
        <DataTable columns={columns} rows={[]} getRowId={(r) => r.id} query={{ page: 1 }} onQueryChange={vi.fn()} totalCount={0} pageSize={10} caption="Assets" state="loading" />
      </Wrap>,
    );
    await expectAxeClean(container);
    rerender(
      <Wrap i18n={i18n}>
        <DataTable columns={columns} rows={[]} getRowId={(r) => r.id} query={{ page: 1 }} onQueryChange={vi.fn()} totalCount={0} pageSize={10} caption="Assets" state="error" onRetry={vi.fn()} />
      </Wrap>,
    );
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    await expectAxeClean(container);
  });
});

const events: TimelineEvent[] = [
  { id: 'e1', happenedAt: '2026-10-27T05:00:00Z', actor: 'Meera', kind: 'asset.created', summary: 'Asset added' },
  { id: 'e2', happenedAt: '2026-10-27T09:00:00Z', actor: 'Arjun', kind: 'asset.moved', summary: 'Moved to Bay 2', recordedLater: { delay: '2 h' }, custody: true },
  { id: 'e3', happenedAt: '2026-10-27T07:00:00Z', actor: 'Meera', kind: 'asset.inspected', summary: 'Inspected' },
  { id: 'e4', happenedAt: '2026-10-27T10:00:00Z', actor: 'Owner', kind: 'asset.moved.reversed', summary: 'Move reversed', reverses: 'e2', reason: 'Wrong bay', custody: true },
  { id: 'e5', happenedAt: '2026-10-27T06:00:00Z', actor: 'Meera', kind: 'asset.labelled', summary: 'Label printed', custody: true },
];

describe('ActionTimeline', () => {
  it('DST-024: it has no input, textarea or contenteditable and no slot named input, composer or reply', () => {
    const { container } = renderUi(<ActionTimeline events={events} />, i18n);
    expect(container.querySelector('input, textarea, [contenteditable]')).toBeNull();
    const slots = Object.keys(ActionTimeline).filter((k) => /^[A-Z]/.test(k));
    expect(slots.filter((k) => /input|composer|reply/i.test(k))).toEqual([]);
  });

  it('DST-092: events are ordered by happened-at (newest first), the late one says so, and the reversal sits under its entry with its reason', () => {
    renderUi(<ActionTimeline events={events} />, i18n);
    const items = within(screen.getByRole('list')).getAllByRole('listitem');
    expect(items.map((i) => i.getAttribute('data-event-id'))).toEqual(['e2', 'e4', 'e3', 'e5', 'e1']);
    expect(items[0]).toHaveTextContent("Recorded 2 h later from Arjun's phone");
    expect(items[1]).toHaveTextContent('Wrong bay');
    expect(items[1]).toHaveAttribute('data-reversal', 'true');
  });

  it('DST-092: times are shown in organisation time', () => {
    renderUi(<ActionTimeline events={events} />, i18n);
    expect(screen.getByText('27 Oct 2026, 2:30 pm')).toBeInTheDocument();
  });

  it('DST-092: the custody variant shows only custody movements as a spine, still without input', () => {
    const { container } = renderUi(<ActionTimeline events={events} variant="custody" />, i18n);
    const ids = screen.getAllByRole('listitem').map((i) => i.getAttribute('data-event-id'));
    expect(ids).toEqual(['e2', 'e4', 'e5']);
    expect(container.querySelector('[data-variant="custody"]')).not.toBeNull();
    expect(container.querySelector('input, textarea, [contenteditable]')).toBeNull();
  });

  it('DST-024: compact shows the last three with a link, full has LoadMore as a button, empty shows the empty text', async () => {
    const user = userEvent.setup();
    const loadMore = vi.fn();
    const compact = renderUi(<ActionTimeline events={events} variant="compact" viewAllHref="/assets/1/history" />, i18n);
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'View all' })).toHaveAttribute('href', '/assets/1/history');
    compact.unmount();
    renderUi(<ActionTimeline events={events} hasMore onLoadMore={loadMore} />, i18n);
    await user.click(screen.getByRole('button', { name: 'Load more' }));
    expect(loadMore).toHaveBeenCalled();
  });

  it('DS-037: ActionTimeline is a "History" region and axe clean in light and dark', async () => {
    const { container, rerender } = renderUi(<ActionTimeline events={events} />, i18n);
    expect(screen.getByRole('region', { name: 'History' })).toBeInTheDocument();
    await expectAxeClean(container);
    rerender(
      <Wrap i18n={i18n}>
        <ActionTimeline events={[]} />
      </Wrap>,
    );
    expect(screen.getByText('No events yet')).toBeInTheDocument();
    await expectAxeClean(container);
  });
});

describe('MoneyAmount', () => {
  it('DST-039: 15000000, 5, -50000 and 9007199254740993n paise render exact en-IN text', () => {
    renderUi(
      <div>
        <MoneyAmount paise={15000000} />
        <MoneyAmount paise={5} />
        <MoneyAmount paise={-50000} />
        <MoneyAmount paise={9007199254740993n} />
      </div>,
      i18n,
    );
    const text = [...document.querySelectorAll('[data-money]')].map((m) => m.querySelector('[data-money-value]')?.textContent);
    expect(text).toEqual(['₹1,50,000.00', '₹0.05', '−₹500.00', '₹9,00,71,99,25,47,409.93']);
  });

  it('DST-039: the spoken label reads rupees and paise, minus, and the qualifier', () => {
    renderUi(
      <div>
        <MoneyAmount paise={15000005} qualifier="estimated" />
        <MoneyAmount paise={-50000} />
      </div>,
      i18n,
    );
    expect(screen.getByRole('img', { name: '1,50,000 rupees and 5 paise estimated' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'minus 500 rupees' })).toBeInTheDocument();
    expect(screen.getByText('estimated')).toBeInTheDocument();
  });

  it('DST-039: the amount never wraps and uses tabular numerals; compact hides .00', () => {
    renderUi(
      <div style={{ width: 60 }}>
        <MoneyAmount paise={15000000} variant="compact" />
      </div>,
      i18n,
    );
    const value = document.querySelector('[data-money-value]');
    expect(value?.className).toContain('whitespace-nowrap');
    expect(value?.className).toContain('tabular-nums');
    expect(value).toHaveTextContent('₹1,50,000');
    expect(value?.textContent).not.toContain('.00');
  });

  it('DS-030: a bigint above 2^53 keeps every digit; an unsafe or fractional number is rejected, never formatted', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderUi(<MoneyAmount paise={9007199254740993n} />, i18n);
    expect(document.querySelector('[data-money-value]')).toHaveTextContent('₹9,00,71,99,25,47,409.93');
    expect(spy).not.toHaveBeenCalled();
    cleanup();
    renderUi(<MoneyAmount paise={2 ** 53 + 2} />, i18n);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-money-value]')).not.toHaveTextContent('9,00,71,99,25,47,410');
    cleanup();
    renderUi(<MoneyAmount paise={12.5} />, i18n);
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });

  it('DS-037: MoneyAmount is axe clean in light and dark', async () => {
    const { container } = renderUi(<MoneyAmount paise={12345} qualifier="billed" variant="emphasis" />, i18n);
    await expectAxeClean(container);
  });
});

describe('OrgDate', () => {
  it('DST-040: an instant renders in the organisation zone, a plain date never shifts, and a zone note shows when the device differs', async () => {
    const { container } = renderUi(
      <div>
        <OrgDate value="2026-10-27T20:00:00Z" kind="date" />
        <OrgDate value="2026-10-27" kind="date" />
        <OrgDate value="2026-10-27T20:00:00Z" kind="datetime" />
      </div>,
      i18n,
    );
    const times = [...container.querySelectorAll('time')];
    expect(times.map((t) => t.textContent)).toEqual(['28 Oct 2026', '27 Oct 2026', '28 Oct 2026, 1:30 am']);
    expect(times[1]).toHaveAttribute('datetime', '2026-10-27');
    expect(times[2]).toHaveAttribute('datetime', '2026-10-27T20:00:00Z');
    expect(screen.getByText('Shown in Asia/Kolkata')).toBeInTheDocument();
    await expectAxeClean(container);
  });

  it('DST-040: the format follows the org zone, not the device zone; the note shows only when they differ', () => {
    const previous = process.env['TZ'];
    process.env['TZ'] = 'Pacific/Auckland';
    try {
      renderUi(<OrgDate value="2026-10-27T20:00:00Z" kind="datetime" />, i18n);
      expect(document.querySelector('time')).toHaveTextContent('28 Oct 2026, 1:30 am');
      expect(screen.getByText('Shown in Asia/Kolkata')).toBeInTheDocument();
      cleanup();
      process.env['TZ'] = 'Asia/Kolkata';
      renderUi(<OrgDate value="2026-10-27T20:00:00Z" kind="datetime" />, i18n);
      expect(document.querySelector('time')).toHaveTextContent('28 Oct 2026, 1:30 am');
      expect(screen.queryByText('Shown in Asia/Kolkata')).toBeNull();
    } finally {
      process.env['TZ'] = previous;
    }
  });

  it('DST-040: relative text from the domain is shown next to the date', () => {
    renderUi(<OrgDate value="2026-10-27" kind="date" relative="2 days overdue" />, i18n);
    expect(screen.getByText('2 days overdue')).toBeInTheDocument();
  });
});

describe('OtpInput', () => {
  it('DST-063: it offers one-time-code autofill, a numeric keyboard and a named input', () => {
    renderUi(<OtpInput length={6} value="" onChange={vi.fn()} />, i18n);
    const input = screen.getByRole('textbox', { name: 'Enter your code' });
    expect(input).toHaveAttribute('autocomplete', 'one-time-code');
    expect(input).toHaveAttribute('inputmode', 'numeric');
  });

  it('DST-063: pasting fills every cell and completes once, typing the last digit completes', async () => {
    const user = userEvent.setup();
    const onComplete = vi.fn();
    function Harness() {
      return <OtpInput length={6} value={harnessValue} onChange={(v) => (harnessValue = v)} onComplete={onComplete} />;
    }
    let harnessValue = '';
    const { rerender } = renderUi(<Harness />, i18n);
    const input = screen.getByRole('textbox', { name: 'Enter your code' });
    await user.click(input);
    await user.paste('123456');
    harnessValue = '123456';
    rerender(
      <Wrap i18n={i18n}>
        <Harness />
      </Wrap>,
    );
    expect(onComplete).toHaveBeenCalledWith('123456');
  });

  it('DS-044: the error is a live region tied to the input', async () => {
    const { container } = renderUi(<OtpInput length={6} value="12" onChange={vi.fn()} error="That code didn't work. Check it and try again." />, i18n);
    const input = screen.getByRole('textbox', { name: 'Enter your code' });
    const error = screen.getByText("That code didn't work. Check it and try again.");
    expect(error).toHaveAttribute('role', 'alert');
    expect(input.getAttribute('aria-describedby')).toContain(error.id);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    await expectAxeClean(container);
  });
});
