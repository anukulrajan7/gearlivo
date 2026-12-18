import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { ReactElement } from 'react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { I18n } from '@gearlivo/i18n';
import { ContractDownloadButton, DepositBalanceCard, DueList, InspectionChecklist } from '../src/index.ts';
import type { InspectionCheckKey, InspectionFindingType, InspectionGrade } from '../src/index.ts';
import { Wrap, expectAxeClean, loadI18n, renderUi, rowOf } from './helpers.tsx';

let i18n: I18n;
beforeAll(async () => {
  i18n = await loadI18n();
});

const wrapped = (ui: ReactElement) => <Wrap i18n={i18n}>{ui}</Wrap>;

describe('DueList', () => {
  const overdue = [{ id: 'r1', rental: 'R-1093', unit: 'GL-000412', customer: 'Acme Pvt Ltd', dueDate: '2026-12-10', daysLate: 3 }];
  const soon = [
    { id: 'r2', rental: 'R-1101', unit: 'GL-000388', customer: 'Beta Co', dueDate: '2026-12-20' },
    { id: 'r3', rental: 'R-1102', unit: 'GL-000389', customer: 'Beta Co', dueDate: '2026-12-21', hasOpenCollect: true },
  ];

  it('GP-S06: two groups with counts, overdue rows say Overdue and days late', async () => {
    const { container } = renderUi(<DueList overdue={overdue} soon={soon} />, i18n);
    expect(screen.getByRole('heading', { name: 'Overdue (1)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Due in the next 7 days (2)' })).toBeInTheDocument();
    const overdueGroup = screen.getByRole('region', { name: 'Overdue (1)' });
    expect(within(overdueGroup).getByText('Overdue')).toBeInTheDocument();
    expect(within(overdueGroup).getByText('3 days late')).toBeInTheDocument();
    expect(within(overdueGroup).getByText('Due 10 Dec 2026')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Schedule pickup/ })).toBeNull();
    await expectAxeClean(container);
  });

  it('GP-S06: with permission the row actions are available; an open pickup disables its row with the reason; offline disables every row', async () => {
    const user = userEvent.setup();
    const onPickup = vi.fn();
    const onExtend = vi.fn();
    const { rerender } = renderUi(<DueList overdue={overdue} soon={soon} canAct onSchedulePickup={onPickup} onExtend={onExtend} />, i18n);
    await user.click(screen.getByRole('button', { name: 'Schedule pickup for GL-000412' }));
    expect(onPickup).toHaveBeenCalledWith('r1');
    await user.click(screen.getByRole('button', { name: 'Extend GL-000388' }));
    expect(onExtend).toHaveBeenCalledWith('r2');
    const blocked = screen.getByRole('button', { name: 'Schedule pickup for GL-000389' });
    expect(blocked).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('A pickup is already scheduled')).toBeInTheDocument();
    await user.click(blocked);
    expect(onPickup).toHaveBeenCalledTimes(1);
    rerender(wrapped(<DueList overdue={overdue} soon={soon} canAct offline onSchedulePickup={onPickup} />));
    expect(screen.getAllByText('Needs connection')).toHaveLength(3);
  });

  it('GP-S06: all-clear, filtered, loading and error states', () => {
    const { rerender } = renderUi(<DueList overdue={[]} soon={[]} />, i18n);
    expect(screen.getByText('Nothing is overdue and nothing is due in the next 7 days.')).toBeInTheDocument();
    rerender(wrapped(<DueList overdue={[]} soon={[]} filtered onClearFilters={() => undefined} />));
    expect(screen.getByText('No matches')).toBeInTheDocument();
    rerender(wrapped(<DueList overdue={overdue} soon={soon} state="loading" />));
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    rerender(wrapped(<DueList overdue={overdue} soon={soon} state="error" />));
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });
});

function Inspection() {
  const [results, setResults] = useState<Partial<Record<InspectionCheckKey, 'pass' | 'fail'>>>({});
  const [findings, setFindings] = useState<Partial<Record<InspectionCheckKey, InspectionFindingType>>>({});
  const [grade, setGrade] = useState<InspectionGrade | undefined>(undefined);
  return (
    <InspectionChecklist
      results={results}
      onResultChange={(key, result) => { setResults({ ...results, [key]: result }); }}
      findings={findings}
      onFindingChange={(key, finding) => { setFindings({ ...findings, [key]: finding }); }}
      onGradeChange={setGrade}
      {...(grade === undefined ? {} : { grade })}
    />
  );
}

describe('InspectionChecklist', () => {
  it('GP-026: nothing is pre-filled and the result says to answer every check', async () => {
    const { container } = renderUi(<Inspection />, i18n);
    expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0);
    expect(screen.getByRole('status')).toHaveTextContent('Answer every check to see the result');
    await expectAxeClean(container);
  });

  it('GP-026: a failed check asks for a finding from a closed list and the result becomes failed', async () => {
    const user = userEvent.setup();
    renderUi(<Inspection />, i18n);
    await user.click(within(screen.getByRole('radiogroup', { name: 'Display' })).getByRole('radio', { name: 'Fail' }));
    await user.click(screen.getByRole('combobox', { name: /What is wrong/ }));
    const options = await screen.findAllByRole('option');
    expect(options).toHaveLength(7);
    await user.click(screen.getByRole('option', { name: 'Screen damage' }));
    expect(screen.getByRole('combobox', { name: /What is wrong/ })).toHaveTextContent('Screen damage');
    expect(screen.getByRole('status')).toHaveTextContent('Result: failed');
  });

  it('GP-026: all six checks passing, with a grade, reads passed', async () => {
    const user = userEvent.setup();
    renderUi(<Inspection />, i18n);
    for (const radio of screen.getAllByRole('radio', { name: 'Pass' })) await user.click(radio);
    expect(screen.getByRole('status')).toHaveTextContent('Result: passed');
    await user.click(screen.getByRole('radio', { name: 'Grade B: minor wear' }));
    expect(screen.getByRole('radio', { name: 'Grade B: minor wear' })).toBeChecked();
  });

  it('GP-026: loading and error states', () => {
    const props = { results: {}, onResultChange: () => undefined, findings: {}, onFindingChange: () => undefined, onGradeChange: () => undefined } as const;
    const { rerender } = renderUi(<InspectionChecklist {...props} state="loading" />, i18n);
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    rerender(wrapped(<InspectionChecklist {...props} state="error" />));
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });
});

describe('DepositBalanceCard', () => {
  const amounts = { heldPaise: 1_000_000n, adjustedPaise: 250_000n, releasedPaise: 100_000n, remainingPaise: 650_000n } as const;

  it('GP-S11: shows held, adjusted, released and remaining in paise formatted as rupees', async () => {
    const { container } = renderUi(<DepositBalanceCard showMoney {...amounts} />, i18n);
    expect(screen.getByRole('group', { name: 'Deposit' })).toBeInTheDocument();
    const remaining = rowOf(container, 'remaining');
    expect(within(remaining).getByText('Remaining')).toBeInTheDocument();
    expect(within(remaining).getByText('₹6,500.00')).toBeInTheDocument();
    expect(within(rowOf(container, 'held')).getByText('₹10,000.00')).toBeInTheDocument();
    await expectAxeClean(container);
  });

  it('GP-S11: renders nothing without finance access, shows a pending deduction, and the empty, loading and error states', () => {
    const { container, rerender } = renderUi(<DepositBalanceCard showMoney={false} {...amounts} />, i18n);
    expect(container).toBeEmptyDOMElement();
    rerender(wrapped(<DepositBalanceCard showMoney {...amounts} pendingAdjustmentPaise={50_000} />));
    expect(screen.getByRole('status')).toHaveTextContent('₹500.00 deduction is waiting for approval by another user');
    rerender(wrapped(<DepositBalanceCard showMoney heldPaise={0} adjustedPaise={0} releasedPaise={0} remainingPaise={0} />));
    expect(screen.getByText('No deposit recorded yet')).toBeInTheDocument();
    rerender(wrapped(<DepositBalanceCard showMoney {...amounts} state="loading" />));
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    rerender(wrapped(<DepositBalanceCard showMoney {...amounts} state="error" />));
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });
});

describe('ContractDownloadButton', () => {
  it('GP-S05: not rendered yet shows the render button and reports a click; rendering shows a busy word', async () => {
    const onRender = vi.fn();
    const { container, rerender } = renderUi(<ContractDownloadButton status="notRendered" onRender={onRender} />, i18n);
    await userEvent.click(screen.getByRole('button', { name: 'Contract PDF' }));
    expect(onRender).toHaveBeenCalledOnce();
    await expectAxeClean(container);
    rerender(wrapped(<ContractDownloadButton status="rendering" onRender={onRender} />));
    expect(screen.getByRole('button', { name: 'Generating…' })).toBeDisabled();
  });

  it('GP-S05: ready is a download link', () => {
    renderUi(<ContractDownloadButton status="ready" onRender={() => undefined} href="/contracts/r1.pdf" />, i18n);
    const link = screen.getByRole('link', { name: 'Download contract PDF' });
    expect(link).toHaveAttribute('href', '/contracts/r1.pdf');
    expect(link).toHaveAttribute('download');
  });

  it('GP-S05: offline disables render with "Needs connection"; without permission nothing renders; a failure is an alert', async () => {
    const onRender = vi.fn();
    const { container, rerender } = renderUi(<ContractDownloadButton status="notRendered" onRender={onRender} offline />, i18n);
    expect(screen.getByText('Needs connection')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Contract PDF' }));
    expect(onRender).not.toHaveBeenCalled();
    rerender(wrapped(<ContractDownloadButton status="notRendered" onRender={onRender} failed />));
    expect(screen.getByRole('alert')).toHaveTextContent('The contract could not be generated. Try again.');
    rerender(wrapped(<ContractDownloadButton status="notRendered" onRender={onRender} canRender={false} />));
    expect(container).toBeEmptyDOMElement();
  });
});
