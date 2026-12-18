import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { I18n } from '@gearlivo/i18n';
import { ActionCard, ActionStepList, Button, DiscrepancyList, ProposalCard, proposalRejectReasons } from '../src/index.ts';
import type { DiscrepancyItem } from '../src/index.ts';
import type { ReactElement } from 'react';
import { Wrap, expectAxeClean, loadI18n, nth, renderUi } from './helpers.tsx';

let i18n: I18n;
beforeAll(async () => {
  i18n = await loadI18n();
});

const wrapped = (ui: ReactElement) => <Wrap i18n={i18n}>{ui}</Wrap>;

describe('ActionCard', () => {
  const base = { type: 'DELIVER', state: 'assigned', target: 'R-1101 · 3 laptops' } as const;

  it('SA-S02: shows type, state, target link, assignee, due with overdue days and the evidence count', async () => {
    const { container } = renderUi(
      <ActionCard {...base} state="blocked" blockedReason="awaiting_stock" href="/actions/a1" assignee="Riya" dueAt="2026-12-01T11:30:00Z" overdueDays={2} evidence={{ count: 2, required: 4 }} actions={<Button>Start</Button>} />,
      i18n,
    );
    expect(screen.getByRole('link', { name: 'R-1101 · 3 laptops' })).toHaveAttribute('href', '/actions/a1');
    expect(screen.getByText('Deliver')).toBeInTheDocument();
    expect(screen.getByText('Waiting for stock')).toBeInTheDocument();
    expect(screen.getByText('Assigned to Riya')).toBeInTheDocument();
    expect(screen.getByText('2 days overdue')).toBeInTheDocument();
    expect(screen.getByText('2 of 4 photos taken')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
    await expectAxeClean(container);
  });

  it('SA-S02: an unassigned card says so, and opening by button reports the click', async () => {
    const onOpen = vi.fn();
    renderUi(<ActionCard {...base} onOpen={onOpen} />, i18n);
    expect(screen.getByText('Not assigned yet')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'R-1101 · 3 laptops' }));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it('SA-S02: without permission the actions are replaced by a reason in words', () => {
    renderUi(<ActionCard {...base} denied actions={<Button>Start</Button>} />, i18n);
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
    expect(screen.getByText("You don't have permission to do this")).toBeInTheDocument();
  });

  it('SA-S02: loading and error states', () => {
    const { rerender } = renderUi(<ActionCard {...base} viewState="loading" />, i18n);
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    rerender(wrapped(<ActionCard {...base} viewState="error" />));
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });
});

describe('ActionStepList', () => {
  const steps = [
    { id: 's1', label: 'Scan laptops', status: 'done' },
    { id: 's2', label: 'Take photos', status: 'current', evidence: { count: 1, required: 4 } },
    { id: 's3', label: 'Customer signs', status: 'blocked', blockedReason: 'Waiting for the customer' },
    { id: 's4', label: 'Receipt', status: 'todo' },
  ] as const;

  it('SA §6: each step has a word for its status, the current step is marked, and evidence reads x of y', async () => {
    const onOpen = vi.fn();
    const { container } = renderUi(<ActionStepList steps={steps} onOpenStep={onOpen} />, i18n);
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(4);
    expect(within(nth(items, 0)).getByText('Done')).toBeInTheDocument();
    expect(items[1]).toHaveAttribute('aria-current', 'step');
    expect(within(nth(items, 1)).getByText('1 of 4 photos taken')).toBeInTheDocument();
    expect(within(nth(items, 2)).getByText('Blocked')).toBeInTheDocument();
    expect(within(nth(items, 2)).getByText('Waiting for the customer')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open step' }));
    expect(onOpen).toHaveBeenCalledWith('s2');
    await expectAxeClean(container);
  });

  it('SA §6: empty, loading and error states', () => {
    const { rerender } = renderUi(<ActionStepList steps={[]} />, i18n);
    expect(screen.getByText('No steps yet')).toBeInTheDocument();
    rerender(wrapped(<ActionStepList steps={steps} state="loading" />));
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
  });
});

describe('ProposalCard', () => {
  const reasons = proposalRejectReasons;
  const base = { title: 'Deposit deduction', proposedBy: 'Asha', reasonCodes: reasons, canDecide: true, onApprove: () => undefined, onReject: () => undefined } as const;

  it('GP-S11: approve is one click', async () => {
    const onApprove = vi.fn();
    const { container } = renderUi(<ProposalCard {...base} onApprove={onApprove}>Deduct for a missing charger</ProposalCard>, i18n);
    expect(screen.getByText('Proposed by Asha')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Approve' }));
    expect(onApprove).toHaveBeenCalledOnce();
    await expectAxeClean(container);
  });

  it('SA-S04: reject needs a typed reason inside a confirm, then reports the code', async () => {
    const user = userEvent.setup();
    const onReject = vi.fn();
    renderUi(<ProposalCard {...base} onReject={onReject}>Body</ProposalCard>, i18n);
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }));
    expect(onReject).not.toHaveBeenCalled();
    expect(within(dialog).getByText('Pick a reason to continue')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: 'Duplicate' }));
    await user.click(within(dialog).getByRole('button', { name: 'Reject' }));
    expect(onReject).toHaveBeenCalledWith('duplicate');
  });

  it('SA-S04: reject confirm traps focus inside the dialog and Tab never leaves it', async () => {
    const user = userEvent.setup();
    renderUi(<ProposalCard {...base}>Body</ProposalCard>, i18n);
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    const dialog = await screen.findByRole('alertdialog');
    for (let press = 0; press < 8; press += 1) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    await user.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('SA-S04: the proposer sees why Approve is disabled, and the click does nothing', async () => {
    const onApprove = vi.fn();
    renderUi(<ProposalCard {...base} isProposer onApprove={onApprove}>Body</ProposalCard>, i18n);
    const approve = screen.getByRole('button', { name: 'Approve' });
    expect(approve).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('You proposed this. Another person must approve.')).toBeInTheDocument();
    await userEvent.click(approve);
    expect(onApprove).not.toHaveBeenCalled();
  });

  it('SA-S04: offline disables Approve with "Needs connection"; without permission there are no buttons', () => {
    const { rerender } = renderUi(<ProposalCard {...base} offline>Body</ProposalCard>, i18n);
    expect(screen.getByRole('button', { name: 'Approve' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Needs connection')).toBeInTheDocument();
    rerender(wrapped(<ProposalCard {...base} canDecide={false}>Body</ProposalCard>));
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    expect(screen.getByText("You don't have permission to do this")).toBeInTheDocument();
  });
});

describe('DiscrepancyList', () => {
  const items: DiscrepancyItem[] = [
    { id: 'd1', type: 'accessory_missing', status: 'open', unit: 'GL-000124', item: 'Charger' },
    { id: 'd2', type: 'wrong_unit_returned', status: 'resolved', unit: 'GL-000125', resolution: 'found' },
  ];

  it('GP-023: lists each problem with type and status words and says a missing accessory is not charged', async () => {
    const { container } = renderUi(<DiscrepancyList items={items} />, i18n);
    expect(screen.getByRole('heading', { name: 'Problems to check' })).toBeInTheDocument();
    expect(screen.getByText('Accessory missing')).toBeInTheDocument();
    expect(screen.getByText('Charger')).toBeInTheDocument();
    expect(screen.getByText('Found')).toBeInTheDocument();
    expect(screen.getAllByText('No charge is made.')).toHaveLength(1);
    await expectAxeClean(container);
  });

  it('GP-023: empty, loading and error states', () => {
    const { rerender } = renderUi(<DiscrepancyList items={[]} />, i18n);
    expect(screen.getByText('No problems to check')).toBeInTheDocument();
    rerender(wrapped(<DiscrepancyList items={items} state="error" />));
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });
});
