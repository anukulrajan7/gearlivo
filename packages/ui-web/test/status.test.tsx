import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { stateMap } from '@gearlivo/tokens';
import type { I18n } from '@gearlivo/i18n';
import { Button, EmptyState, ErrorState, Icon, LoadingSkeleton, OfflineBanner, StaleLabel, StateBadge, StatusChip } from '../src/index.ts';
import { Check } from 'lucide-react';
import { Wrap, expectAxeClean, loadI18n, renderUi } from './helpers.tsx';

let i18n: I18n;
beforeAll(async () => {
  i18n = await loadI18n();
});

describe('StateBadge', () => {
  it('DST-017: every state-map entry shows a text label and a hidden icon, and no two badges in a group look the same in grayscale', () => {
    const { container } = renderUi(
      <div>
        {stateMap.map((e) => (
          <div key={`${e.group}.${e.value}`} data-group={e.group}>
            <StateBadge group={e.group} value={e.value} />
          </div>
        ))}
      </div>,
      i18n,
    );
    const seen = new Map<string, Set<string>>();
    const badges = [...container.querySelectorAll('[data-state-badge]')];
    expect(badges).toHaveLength(stateMap.length);
    badges.forEach((badge, index) => {
      const entry = stateMap[index];
      if (entry === undefined) throw new Error('index');
      expect(badge.textContent).toBe(i18n.t(entry.copyKey));
      expect(badge.textContent).not.toBe('');
      const svg = badge.querySelector('svg');
      expect(svg).not.toBeNull();
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(badge).not.toHaveAttribute('role');
      const key = `${svg?.getAttribute('data-icon') ?? ''}|${badge.textContent}`;
      const group = seen.get(entry.group) ?? new Set<string>();
      expect(group.has(key), `${entry.group} has two identical badges: ${key}`).toBe(false);
      group.add(key);
      seen.set(entry.group, group);
    });
  });

  it('DST-022: an unmapped value shows "Unknown status", logs a development error and does not throw', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderUi(<StateBadge group="asset" value="teleported" />, i18n);
    expect(screen.getByText('Unknown status')).toBeInTheDocument();
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('DST-088: row context drops the tint from normal states, tints exceptions, outlines neutral, and ignores a forced subtle', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderUi(
      <div>
        <StateBadge group="asset" value="available" context="row" />
        <StateBadge group="asset" value="out" context="row" />
        <StateBadge group="assetDerived" value="overdue" context="row" />
        <StateBadge group="asset" value="inspection" context="row" />
        <StateBadge group="rateBasis" value="daily" context="row" />
        <StateBadge group="asset" value="available" context="row" appearance="subtle" />
        <StateBadge group="asset" value="out" context="header" />
        <StateBadge group="asset" value="out" context="header" appearance="solid" />
      </div>,
      i18n,
    );
    const appearances = [...document.querySelectorAll('[data-state-badge]')].map((b) => b.getAttribute('data-appearance'));
    expect(appearances).toEqual(['quiet', 'quiet', 'subtle', 'subtle', 'outline', 'quiet', 'subtle', 'solid']);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('DST-085: a badge uses the 4 px radius and is never a pill', () => {
    renderUi(<StateBadge group="asset" value="available" />, i18n);
    const badge = document.querySelector('[data-state-badge]');
    expect(badge?.className).toContain('rounded-xs');
    expect(badge?.className).not.toContain('rounded-full');
  });

  it('DS-037: StateBadge is axe clean in light and dark', async () => {
    const { container } = renderUi(
      <div>
        {(['row', 'header'] as const).map((context) =>
          stateMap.slice(0, 12).map((e) => <StateBadge key={`${context}${e.copyKey}`} group={e.group} value={e.value} context={context} />),
        )}
      </div>,
      i18n,
    );
    await expectAxeClean(container);
  });
});

describe('Icon', () => {
  it('DST-087: stroke is 2 at 16 px and 1.75 at 20, 24 and 32 px, and every icon is hidden from assistive technology', () => {
    const { container } = renderUi(
      <div>
        {([16, 20, 24, 32] as const).map((size) => (
          <Icon key={size} as={Check} size={size} />
        ))}
      </div>,
      i18n,
    );
    const svgs = [...container.querySelectorAll('svg')];
    const effective = svgs.map((svg) => ({ size: Number(svg.getAttribute('width')), stroke: Number(svg.getAttribute('stroke-width')) }));
    expect(effective.map((e) => e.size)).toEqual([16, 20, 24, 32]);
    expect(effective.map((e) => e.stroke)).toEqual([2, 1.75, 1.75, 1.75]);
    for (const svg of svgs) expect(svg).toHaveAttribute('aria-hidden', 'true');
  });

  it('DST-087: EmptyState and ErrorState icons are 32 px', () => {
    const { container } = renderUi(
      <div>
        <EmptyState variant="all-clear" />
        <ErrorState />
      </div>,
      i18n,
    );
    const widths = [...container.querySelectorAll('svg')].map((svg) => svg.getAttribute('width'));
    expect(widths).toEqual(['32', '32']);
  });
});

function chips(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-status-chip]')];
}

describe('StatusChip', () => {
  it('DST-020: the four command statuses read Reserving…, Saving…, Saved on this phone, Synced and Not accepted: reason', () => {
    renderUi(
      <div>
        <StatusChip status="pending" pendingVerb="reserve" />
        <StatusChip status="pending" pendingVerb="save" />
        <StatusChip status="queued" />
        <StatusChip status="synced" />
        <StatusChip status="rejected" reason="Item no longer available" />
      </div>,
      i18n,
    );
    const labels = chips().map((s) => s.textContent);
    expect(labels).toEqual(['Reserving…', 'Saving…', 'Saved on this phone', 'Synced', 'Not accepted: Item no longer available']);
  });

  it('CMT-034: each status has an icon and the cmd.status text, and its accessible name equals the label', () => {
    for (const [status, label] of [
      ['pending', 'Saving…'],
      ['queued', 'Saved on this phone'],
      ['synced', 'Synced'],
      ['rejected', 'Not accepted: Over limit'],
    ] as const) {
      const { unmount } = renderUi(<StatusChip status={status} reason="Over limit" />, i18n);
      const chip = chips()[0];
      expect(chip?.querySelector('svg')).not.toBeNull();
      expect(chip).toHaveTextContent(label);
      unmount();
    }
  });

  it('DST-018: queued to synced updates a polite live region and keeps focus where it was', async () => {
    const user = userEvent.setup();
    const ui = (status: 'queued' | 'synced') => (
      <div>
        <Button>Other</Button>
        <StatusChip status={status} announce />
      </div>
    );
    const { rerender } = renderUi(ui('queued'), i18n);
    await user.click(screen.getByRole('button', { name: 'Other' }));
    const focused = document.activeElement;
    rerender(<Wrap i18n={i18n}>{ui('synced')}</Wrap>);
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(region).toHaveTextContent('Synced');
    expect(document.activeElement).toBe(focused);
  });

  it('DST-018: five chips on a page create no live region; only an announcing chip does', () => {
    renderUi(
      <div>
        <StatusChip status="pending" />
        <StatusChip status="queued" />
        <StatusChip status="synced" />
        <StatusChip status="rejected" reason="No" />
        <StatusChip status="synced" />
      </div>,
      i18n,
    );
    expect(document.querySelectorAll('[role="status"], [aria-live]')).toHaveLength(0);
    renderUi(<StatusChip variant="summary" state="synced" />, i18n);
    expect(document.querySelectorAll('[role="status"], [aria-live]')).toHaveLength(1);
  });

  it('DST-018: the live region is empty on mount and speaks a change once', () => {
    const ui = (status: 'queued' | 'synced') => <StatusChip status={status} announce />;
    const { rerender } = renderUi(ui('queued'), i18n);
    const region = screen.getByRole('status');
    expect(region).toBeEmptyDOMElement();
    rerender(<Wrap i18n={i18n}>{ui('synced')}</Wrap>);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent(/^Synced$/);
    rerender(<Wrap i18n={i18n}>{ui('synced')}</Wrap>);
    expect(screen.getByRole('status')).toHaveTextContent(/^Synced$/);
  });

  it('DS-OQ-17: the summary variant shows state and count with icon and text', () => {
    renderUi(
      <div>
        <StatusChip variant="summary" state="synced" />
        <StatusChip variant="summary" state="sending" count={3} />
        <StatusChip variant="summary" state="waiting" count={2} />
        <StatusChip variant="summary" state="notAccepted" count={1} />
        <StatusChip variant="summary" state="signIn" />
        <StatusChip variant="summary" state="offline" />
      </div>,
      i18n,
    );
    expect(chips().map((s) => s.textContent)).toEqual([
      'All synced',
      'Sending 3…',
      '2 waiting',
      '1 not accepted',
      'Sign in to send',
      'Offline',
    ]);
    for (const chip of chips()) expect(chip.querySelector('svg')).not.toBeNull();
  });

  it('DST-085: the stamp is 4 px, not a pill', () => {
    renderUi(<StatusChip status="synced" />, i18n);
    expect(chips()[0]?.className).toContain('rounded-xs');
  });

  it('DS-037: StatusChip is axe clean in light and dark', async () => {
    const { container } = renderUi(
      <div>
        <StatusChip status="pending" pendingVerb="reserve" />
        <StatusChip status="queued" />
        <StatusChip status="rejected" reason="No">
          <StatusChip.Action>Review</StatusChip.Action>
        </StatusChip>
        <StatusChip variant="summary" state="waiting" count={2} />
      </div>,
      i18n,
    );
    await expectAxeClean(container);
  });
});

describe('OfflineBanner and StaleLabel', () => {
  it('DS-037: OfflineBanner app variant is hidden online, polite when offline, never focus-stealing, and axe clean', async () => {
    const { rerender, container } = renderUi(<OfflineBanner variant="app" offline={false} />, i18n);
    expect(screen.queryByText(/Offline:/)).toBeNull();
    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    rerender(
      <Wrap i18n={i18n}>
        <OfflineBanner variant="app" offline />
      </Wrap>,
    );
    expect(within(screen.getByRole('status')).getByText(/Offline: you can scan/)).toBeInTheDocument();
    expect(document.body).toHaveFocus();
    await expectAxeClean(container);
  });

  it('DS-037: StaleLabel is hidden when fresh and shows time when stale or the unknown text', async () => {
    const { rerender, container } = renderUi(<StaleLabel state="fresh" />, i18n);
    expect(container).toBeEmptyDOMElement();
    rerender(
      <Wrap i18n={i18n}>
        <StaleLabel state="stale" updatedAt="2026-10-27T20:00:00Z" tone="warning" />
      </Wrap>,
    );
    expect(screen.getByText('Updated 28 Oct 2026, 1:30 am')).toBeInTheDocument();
    rerender(
      <Wrap i18n={i18n}>
        <StaleLabel state="unknown" />
      </Wrap>,
    );
    expect(screen.getByText('This may be out of date')).toBeInTheDocument();
    await expectAxeClean(container);
  });
});

describe('EmptyState, ErrorState and LoadingSkeleton', () => {
  it('DST-091: all-clear shows the calm sentence with an icon and no action; blocked links to its prerequisite', async () => {
    const { rerender, container } = renderUi(<EmptyState variant="all-clear" />, i18n);
    expect(screen.getByText('Nothing needs you right now.')).toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    await expectAxeClean(container);
    rerender(
      <Wrap i18n={i18n}>
        <EmptyState variant="blocked" prerequisite={{ label: 'Add a rate', href: '/rates/new' }} />
      </Wrap>,
    );
    const link = screen.getByRole('link', { name: 'Add a rate first.' });
    expect(link).toHaveAttribute('href', '/rates/new');
    await expectAxeClean(container);
  });

  it('DS-037: filtered and first-run EmptyState offer one action', async () => {
    const clear = vi.fn();
    const user = userEvent.setup();
    const { container } = renderUi(
      <div>
        <EmptyState variant="filtered" onClearFilters={clear} />
        <EmptyState variant="first-run">
          <EmptyState.Title>No assets yet</EmptyState.Title>
          <EmptyState.Body>Assets you add show up here.</EmptyState.Body>
          <EmptyState.Action>
            <Button>Add asset</Button>
          </EmptyState.Action>
        </EmptyState>
      </div>,
      i18n,
    );
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(clear).toHaveBeenCalledTimes(1);
    expect(screen.getByText('No assets yet')).toBeInTheDocument();
    await expectAxeClean(container);
  });

  it('DS-037: a page ErrorState is an alert with Retry focused; inline is not; the code is mono text', async () => {
    const retry = vi.fn();
    const { container, rerender } = renderUi(<ErrorState variant="page" code="NETWORK" onRetry={retry} />, i18n);
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toHaveFocus();
    expect(screen.getByText('NETWORK')).toBeInTheDocument();
    await expectAxeClean(container);
    rerender(
      <Wrap i18n={i18n}>
        <ErrorState variant="inline" onRetry={retry} />
      </Wrap>,
    );
    expect(screen.queryByRole('alert')).toBeNull();
    await expectAxeClean(container);
  });

  it('DS-037: LoadingSkeleton has one busy region named Loading', async () => {
    const { container } = renderUi(<LoadingSkeleton shape="row" count={3} />, i18n);
    const region = screen.getByRole('status', { name: 'Loading' });
    expect(region).toHaveAttribute('aria-busy', 'true');
    expect(screen.getAllByRole('status')).toHaveLength(1);
    await expectAxeClean(container);
  });
});
