import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { Row } from '@gearlivo/sdk';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

const rentalId = '30000000-0000-4000-8000-0000000000a1';
const lineId = '40000000-0000-4000-8000-0000000000a1';
const customerId = '50000000-0000-4000-8000-0000000000a1';
const chargeId = '60000000-0000-4000-8000-0000000000a1';
const proposedId = '60000000-0000-4000-8000-0000000000a2';
const paymentId = '70000000-0000-4000-8000-0000000000a1';
const moneyPath = `/v1/rentals/${rentalId}/money`;
const balancePath = `/v1/finance/customers/${customerId}/balance`;

const rentalRow: Row = {
  id: rentalId,
  status: 'active',
  rate_basis: 'daily',
  start_on: '2026-12-10',
  end_on: '2026-12-14',
  customer_id: customerId,
  row_version: 1,
  created_at: '2026-12-10T09:00:00.000Z',
  updated_at: '2026-12-10T09:00:00.000Z',
  customer_name: 'Sharma Traders',
  line_count: 1,
};

const lineRow: Row = {
  id: lineId,
  rental_id: rentalId,
  asset_id: '20000000-0000-4000-8000-0000000000a1',
  recipient_id: 'r1',
  status: 'delivered',
  start_on: '2026-12-10',
  end_on: '2026-12-14',
  rate_basis: 'daily',
  rate_paise: 50000,
  expected_deposit_paise: 500000,
  business_id: 'GL-000007',
  serial: 'SER-7',
  asset_state: 'rented',
  make: 'Dell',
  model_name: 'Latitude 5440',
  recipient_name: 'Asha Verma',
};

function charge(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    charge_id: chargeId,
    rental_id: rentalId,
    rental_line_id: lineId,
    kind: 'damage',
    state: 'posted',
    amount_paise: 300000,
    estimate_paise: null,
    amount_reason: null,
    note: null,
    effective_from: '2026-12-15',
    discrepancy_id: null,
    finding_id: null,
    action_id: null,
    proposed_by: null,
    proposed_at: '2026-12-15T09:00:00.000Z',
    approver_type: null,
    decided_by: null,
    decided_at: null,
    decision_reason: null,
    self_approved: false,
    approval: null,
    can_approve: false,
    solo_eligible: false,
    ...extra,
  };
}

const payment = { payment_id: paymentId, amount_paise: 100000, method: 'upi', reference: '412345678901', received_on: '2026-12-16', posted_on: '2026-12-16', note: null, reversed: false };

function money(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    rental_id: rentalId,
    billed_paise: 300000,
    collected_paise: 100000,
    net_paise: 200000,
    due_paise: 200000,
    credit_paise: 0,
    includes_tax: false,
    estimated_paise: 150000,
    deposit_held_paise: 500000,
    charges: [charge(), charge({ charge_id: proposedId, kind: 'service', state: 'proposed', amount_paise: 150000 })],
    payments: [payment],
    estimated: [{ source: 'proposed_charge', rental_id: rentalId, charge_id: proposedId, kind: 'service', amount_paise: 150000 }],
    ...extra,
  };
}

const preview = {
  late: { rental_line_id: lineId, qualifier: 'estimated', late_periods: 3, rate_basis: 'daily', rate_paise: 50000, late_fee_bp: 10000, amount_paise: 150000, rounded: false, until: '2026-12-17' },
  service: (amount: number) => ({ qualifier: 'estimated', amount_paise: amount, approval: { required: amount >= 100000, reason: amount >= 100000 ? 'threshold_met' : 'below_threshold', threshold_paise: 100000, policy_version: 4 } }),
};

// Another rental of the same customer.
const otherRentalId = 'b0000000-0000-4000-8000-0000000000b2';

async function openMoney(data: Record<string, unknown> = money(), options: WorldOptions = {}, prepare?: (world: World) => void) {
  const world = await createWorld(options);
  world.adapter.onQuery(/FROM rental r LEFT JOIN customer c/, (_sql, params) => [params.includes(otherRentalId) ? { ...rentalRow, id: otherRentalId } : rentalRow]);
  world.adapter.onQuery(/FROM rental_line l/, () => [lineRow]);
  world.server.getBodies[moneyPath] = data;
  prepare?.(world);
  Object.assign(world.sdk.reads, {
    post: (path: string, body: { amount_paise?: number }) =>
      Promise.resolve({ kind: 'ok', data: path.endsWith('/late') ? preview.late : preview.service(body.amount_paise ?? 0) }),
  });
  const view = world.open(`/rentals/${rentalId}`);
  const panel = await screen.findByRole('region', { name: 'Money' });
  return { world, view, panel };
}

interface Sent {
  readonly command_id: string;
  readonly type: string;
  readonly payload: Record<string, unknown>;
}

function sent(world: World, type: string): Sent[] {
  return world.requests
    .filter((request) => request.path === '/v1/commands/batch')
    .flatMap((request) => (request.body as { commands: Sent[] }).commands)
    .filter((command) => command.type === type);
}

async function openPayment(panel: HTMLElement) {
  const button = await within(panel).findByRole('button', { name: 'Record payment' });
  await waitFor(() => {
    expect(button).not.toHaveAttribute('aria-disabled', 'true');
  });
  await userEvent.click(button);
  return screen.findByRole('dialog', { name: 'Record payment' });
}

async function typeReference(dialog: HTMLElement, value: string) {
  await userEvent.type(within(dialog).getByRole('textbox', { name: 'UPI reference' }), value);
}

describe('rental money panel (RF-S09)', () => {
  it('RF-060 RF-064 RFT-075 RFT-079: one ledger sum, then billed, collected, estimated and deposit, each total with its GST label', async () => {
    const { panel } = await openMoney();
    expect(await within(panel).findByText(/Due now ₹2,000(\.00)? = Billed ₹3,000(\.00)? − Collected ₹1,000(\.00)?/)).toHaveTextContent('excl. GST');
    const groups = within(panel).getAllByRole('group');
    expect(groups.map((group) => group.getAttribute('data-money-group'))).toEqual(['billed', 'collected', 'estimated', 'deposit']);
    expect(groups[0]).toHaveTextContent('excl. GST');
    expect(groups[3]).toHaveTextContent('not part of the balance');
  });

  it('RF-055 RFT-063: a proposed charge sits under estimated, not in due, and is not in the billed list', async () => {
    const { panel } = await openMoney();
    const estimated = await within(panel).findByRole('group', { name: /Estimated/ });
    expect(estimated).toHaveTextContent('not in due');
    expect(estimated).toHaveTextContent('Service');
    expect(within(panel).getByRole('group', { name: /Billed/ })).not.toHaveTextContent('Service');
  });

  it('RF-060: with nothing billed it says so, and the estimate of a late unit still shows apart', async () => {
    const empty = { billed_paise: 0, collected_paise: 0, net_paise: 0, due_paise: 0, estimated_paise: 0, deposit_held_paise: 0, charges: [], payments: [], estimated: [] };
    const { panel } = await openMoney(money(empty));
    expect(await within(panel).findByText('Nothing billed yet.')).toBeInTheDocument();
  });

  it('RF-051: operations sees rental amounts and can record a payment and propose, but cannot reverse or read a customer balance', async () => {
    const { world, panel } = await openMoney(money(), { role: 'operations' });
    await within(panel).findByRole('group', { name: /Billed/ });
    expect(within(panel).queryByRole('button', { name: /^Reverse/ })).toBeNull();
    expect(within(panel).getByRole('button', { name: 'Record payment' })).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: 'Propose charge' })).toBeInTheDocument();
    expect(world.requests.some((request) => request.path === balancePath)).toBe(false);
  });

  it('RF-051: the warehouse gets no money panel', async () => {
    const world = await createWorld({ role: 'warehouse' });
    world.adapter.onQuery(/FROM rental r LEFT JOIN customer c/, () => [rentalRow]);
    world.adapter.onQuery(/FROM rental_line l/, () => [lineRow]);
    world.open(`/rentals/${rentalId}`);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('region', { name: 'Money' })).toBeNull();
  });

  it('RF-054: when only the server cannot be reached, the panel offers a retry', async () => {
    const { world, panel } = await openMoney(money(), {}, (made) => {
      made.server.unreachablePaths.add(moneyPath);
      made.server.getBodies[`/v1/finance/invoices?rental_id=${rentalId}&limit=50`] = { items: [] };
    });
    const retry = await within(panel).findByRole('button', { name: /try again|retry/i });
    expect(within(panel).getByText('Money figures need a connection.', { selector: '[role="status"]' })).toBeInTheDocument();
    world.server.unreachablePaths.clear();
    await userEvent.click(retry);
    expect(await within(panel).findAllByRole('group')).not.toHaveLength(0);
  });

  it('RF-054 RFT-062: offline, figures are unavailable and every money action is disabled with its reason', async () => {
    stubOnline(false);
    const { world, panel } = await openMoney(money(), { connected: false });
    expect(await within(panel).findByText('Money figures need a connection.')).toBeInTheDocument();
    expect(within(panel).queryByRole('group')).toBeNull();
    for (const name of ['Record payment', 'Propose charge']) {
      const button = within(panel).getByRole('button', { name });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).toHaveAccessibleDescription(/connection/i);
    }
    await userEvent.click(within(panel).getByRole('button', { name: 'Record payment' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(world.requests.some((request) => request.path === '/v1/commands/batch')).toBe(false);
  });

  it('RFT-065: the panel and the payment form have no axe violations', async () => {
    const { view, panel } = await openMoney();
    await within(panel).findByRole('group', { name: /Billed/ });
    expect(await axeViolations(view.container)).toEqual([]);
    const dialog = await openPayment(panel);
    expect(await axeViolations(dialog)).toEqual([]);
  });
});

describe('record payment (RF-S05)', () => {
  it('RF-062 RFT-077: the full due is preselected and the button follows the edited amount', async () => {
    const { world, panel } = await openMoney();
    const dialog = await openPayment(panel);
    expect(within(dialog).getByRole('radio', { name: /Full due ₹2,000/ })).toBeChecked();
    expect(within(dialog).getByRole('button', { name: /Record ₹2,000/ })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Other amount' }));
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Amount (₹)' }), '2500');
    expect(within(dialog).getByText(/Balance after this payment: ₹500(\.00)? credit/)).toBeInTheDocument();
    await typeReference(dialog, '4123 4567 8901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,500/ }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(sent(world, 'payment.record')[0]?.payload).toMatchObject({ rental_id: rentalId, amount_paise: 250000, method: 'upi', received_on: '2026-12-17' });
    expect(within(panel).getByText('Payment recorded')).toBeInTheDocument();
  });

  it('RF-031: a non-cash payment without a reference is not sent', async () => {
    const { world, panel } = await openMoney();
    const dialog = await openPayment(panel);
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    expect(within(dialog).getByText('Enter the reference')).toBeInTheDocument();
    expect(sent(world, 'payment.record')).toHaveLength(0);
  });

  it('RF-052 RFT-060: a double click and a retry after a lost response use one command_id', async () => {
    const { world, panel } = await openMoney();
    world.server.commandNetworkFailures['payment.record'] = 1;
    const dialog = await openPayment(panel);
    await typeReference(dialog, '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('it will not be recorded twice');
    expect(sent(world, 'payment.record')).toHaveLength(1);
    await userEvent.dblClick(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    const attempts = sent(world, 'payment.record');
    expect(attempts).toHaveLength(2);
    expect(attempts[1]?.command_id).toBe(attempts[0]?.command_id);
    expect(attempts[1]?.payload).toEqual(attempts[0]?.payload);
  });

  it('RF-052: an edit of the open form after no answer keeps the id, so the entry cannot be recorded twice', async () => {
    const { world, panel } = await openMoney();
    world.server.commandNetworkFailures['payment.record'] = 1;
    const dialog = await openPayment(panel);
    await typeReference(dialog, '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    await within(dialog).findByRole('alert');
    world.server.commandProblems['payment.record'] = { code: 'IDEMPOTENCY_KEY_REUSED', status: 409 };
    await userEvent.click(within(dialog).getByRole('radio', { name: 'Other amount' }));
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Amount (₹)' }), '100');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹100/ }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Your earlier attempt was already sent');
    const attempts = sent(world, 'payment.record');
    expect(attempts[1]?.command_id).toBe(attempts[0]?.command_id);
    expect(within(dialog).getByRole('button', { name: /Record ₹100/ })).toHaveAttribute('aria-disabled', 'true');
  });

  async function unansweredPayment() {
    const opened = await openMoney();
    opened.world.server.commandNetworkFailures['payment.record'] = 1;
    const dialog = await openPayment(opened.panel);
    await typeReference(dialog, '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    await within(dialog).findByRole('alert');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(within(opened.panel).getByText(/The last attempt got no answer/)).toBeInTheDocument();
    const button = within(opened.panel).getByRole('button', { name: 'Record payment' });
    await waitFor(() => {
      expect(button).not.toHaveAttribute('aria-disabled', 'true');
    });
    await userEvent.click(button);
    return { ...opened, question: await screen.findByRole('dialog', { name: 'Was this already recorded?' }) };
  }

  it('RF-052: a second payment after an unanswered one gets its own id when the user says it is new', async () => {
    const { world, question } = await unansweredPayment();
    await userEvent.click(within(question).getByRole('button', { name: 'It is a new payment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record payment' });
    await typeReference(dialog, '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    await waitFor(() => {
      expect(sent(world, 'payment.record')).toHaveLength(2);
    });
    const attempts = sent(world, 'payment.record');
    expect(attempts[1]?.payload).toEqual(attempts[0]?.payload);
    expect(attempts[1]?.command_id).not.toBe(attempts[0]?.command_id);
  });

  it('RF-052: trying the same payment again sends the first payload under the first id', async () => {
    const { world, question } = await unansweredPayment();
    await userEvent.click(within(question).getByRole('button', { name: 'Try the same one again' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    const attempts = sent(world, 'payment.record');
    expect(attempts).toHaveLength(2);
    expect(attempts[1]?.command_id).toBe(attempts[0]?.command_id);
    expect(attempts[1]?.payload).toEqual(attempts[0]?.payload);
  });

  it('RF-052: the question names the rental, method, reference and date of the unanswered payment', async () => {
    const { question } = await unansweredPayment();
    expect(question).toHaveTextContent('R-');
    expect(question).toHaveTextContent('UPI 412345678901');
    expect(question).toHaveTextContent('17 Dec 2026');
  });

  it('RF-052: choosing new and then cancelling keeps the unanswered payment, so it is asked about again', async () => {
    const { panel, question } = await unansweredPayment();
    await userEvent.click(within(question).getByRole('button', { name: 'It is a new payment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record payment' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(within(panel).getByText(/The last attempt got no answer/)).toBeInTheDocument();
    const button = within(panel).getByRole('button', { name: 'Record payment' });
    await waitFor(() => {
      expect(button).not.toHaveAttribute('aria-disabled', 'true');
    });
    await userEvent.click(button);
    expect(await screen.findByRole('dialog', { name: 'Was this already recorded?' })).toBeInTheDocument();
  });

  it('RF-052: a refused new payment keeps the unanswered one, and its next try gets another id', async () => {
    const { world, panel, question } = await unansweredPayment();
    await userEvent.click(within(question).getByRole('button', { name: 'It is a new payment' }));
    const dialog = await screen.findByRole('dialog', { name: 'Record payment' });
    world.server.commandProblems['payment.record'] = { code: 'DUPLICATE_PAYMENT_REFERENCE', status: 409, extensions: { earlier: { entry_id: paymentId, type: 'payment_recorded', posted_on: '2026-12-16' } } };
    await typeReference(dialog, '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    await userEvent.click(await within(dialog).findByRole('checkbox', { name: 'This is a different payment' }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    await waitFor(() => {
      expect(sent(world, 'payment.record')).toHaveLength(3);
    });
    expect(new Set(sent(world, 'payment.record').map((attempt) => attempt.command_id)).size).toBe(3);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(within(panel).getByText(/The last attempt got no answer/)).toBeInTheDocument();
  });

  it('RF-052: on another rental of the customer, the question and the notice name the rental the payment belongs to', async () => {
    const { world, view, question } = await unansweredPayment();
    await userEvent.click(within(question).getByRole('button', { name: 'Cancel' }));
    view.unmount();
    world.server.getBodies[moneyPath.replace(rentalId, otherRentalId)] = money();
    world.open(`/rentals/${otherRentalId}`);
    const panel = await screen.findByRole('region', { name: 'Money' });
    const button = await within(panel).findByRole('button', { name: 'Record payment' });
    await waitFor(() => {
      expect(button).not.toHaveAttribute('aria-disabled', 'true');
    });
    await userEvent.click(button);
    const asked = await screen.findByRole('dialog', { name: 'Was this already recorded?' });
    const name = `R-${rentalId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
    expect(asked).toHaveTextContent(name);
    await userEvent.click(within(asked).getByRole('button', { name: 'Try the same one again' }));
    expect(await within(panel).findByText(`The earlier payment is recorded: ${name}`)).toBeInTheDocument();
    expect(sent(world, 'payment.record')[1]?.payload['rental_id']).toBe(rentalId);
  });

  it('RF-052: a payment left while its request hangs is asked about, not sent again under a second id', async () => {
    const { world, panel } = await openMoney();
    world.server.commandHangs.add('payment.record');
    const dialog = await openPayment(panel);
    await typeReference(dialog, '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    await waitFor(() => {
      expect(sent(world, 'payment.record')).toHaveLength(1);
    });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await userEvent.click(within(panel).getByRole('button', { name: 'Record payment' }));
    expect(await screen.findByRole('dialog', { name: 'Was this already recorded?' })).toBeInTheDocument();
    expect(sent(world, 'payment.record')).toHaveLength(1);
  });

  it('RF-052 RFT-060: duplicate and overpayment prompts are inline, and each acknowledgement goes under a new command_id', async () => {
    const { world, panel } = await openMoney();
    world.server.commandProblems['payment.record'] = { code: 'DUPLICATE_PAYMENT_REFERENCE', status: 409, extensions: { earlier: { entry_id: paymentId, type: 'payment_recorded', posted_on: '2026-12-16' } } };
    const dialog = await openPayment(panel);
    await typeReference(dialog, '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    // Operations may get no amount and no customer with the warning (RF-051).
    expect(await within(dialog).findByText(/This reference was already recorded on 16 Dec 2026\.$/)).toBeInTheDocument();
    world.server.commandProblems['payment.record'] = { code: 'OVERPAYMENT_NEEDS_CONFIRMATION', status: 409, extensions: { excess_paise: 5000, due_paise: 195000 } };
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'This is a different payment' }));
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    expect(await within(dialog).findByText(/This is ₹50(\.00)? more than is due/)).toBeInTheDocument();
    delete world.server.commandProblems['payment.record'];
    await userEvent.click(within(dialog).getByRole('button', { name: 'Record anyway' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    const attempts = sent(world, 'payment.record');
    expect(new Set(attempts.map((attempt) => attempt.command_id)).size).toBe(3);
    expect(attempts[0]?.payload['acknowledge_duplicate']).toBeUndefined();
    expect(attempts[1]?.payload['acknowledge_duplicate']).toBe(true);
    expect(attempts[2]?.payload).toMatchObject({ acknowledge_duplicate: true, acknowledge_overpayment: true });
  });
});

describe('late answers and focus on the rental (RF-052)', () => {
  it('RF-052: a late payment answer does not close the charge form opened after it', async () => {
    const { world, panel } = await openMoney();
    await within(panel).findByRole('group', { name: /Billed/ });
    let release = (): void => undefined;
    world.server.commandHold = new Promise((resolve) => {
      release = resolve;
    });
    const dialog = await openPayment(panel);
    await typeReference(dialog, '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await userEvent.click(within(panel).getByRole('button', { name: 'Propose charge' }));
    await screen.findByRole('dialog', { name: 'Propose a charge' });
    release();
    expect(await screen.findByText('Payment recorded')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Propose a charge' })).toBeInTheDocument();
  });

  it('RF-S05: closing the payment form returns the focus to Record payment', async () => {
    const { panel } = await openMoney();
    const dialog = await openPayment(panel);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(within(panel).getByRole('button', { name: 'Record payment' })).toHaveFocus();
    });
  });

  it('RF-S05: after a saved payment the focus is on the message', async () => {
    const { panel } = await openMoney();
    const dialog = await openPayment(panel);
    await typeReference(dialog, '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    await waitFor(() => {
      expect(within(panel).getByText('Payment recorded').closest('[role="status"]')).toHaveFocus();
    });
  });
});

describe('reverse entry (RF-S06)', () => {
  it('RF-053 RFT-061: the consequence is stated, and nothing is sent before a reason is picked', async () => {
    const { world, panel } = await openMoney();
    world.server.getBodies[balancePath] = { customer_id: customerId, billed_paise: 300000, collected_paise: 340000, net_paise: -40000, due_paise: 0, credit_paise: 40000, includes_tax: false, estimated_paise: 0, deposit_held_paise: 0 };
    await userEvent.click(await within(panel).findByRole('button', { name: /Reverse UPI 412345678901/ }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Reverse payment' });
    expect(dialog).toHaveTextContent(/This adds ₹1,000(\.00)? back to the balance/);
    expect(await within(dialog).findByText(/₹400(\.00)? of this payment is credit now and will be removed. The amount due after reversal is ₹600/)).toBeInTheDocument();
    const confirm = within(dialog).getByRole('button', { name: 'Reverse' });
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(confirm);
    expect(sent(world, 'payment.reverse')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Reason' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Bounced cheque' }));
    await userEvent.click(confirm);
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    expect(sent(world, 'payment.reverse')[0]?.payload).toEqual({ payment_id: paymentId, reason_code: 'bounced_cheque' });
  });

  it('RF-037: when the customer balance cannot be read, the reversal warns that a credit may be removed and names the entry date', async () => {
    const { panel } = await openMoney();
    await userEvent.click(await within(panel).findByRole('button', { name: /Reverse UPI/ }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Reverse payment' });
    expect(await within(dialog).findByText(/credit could not be read/)).toBeInTheDocument();
    expect(dialog).toHaveTextContent(/Dec 2026/);
  });

  it('RF-S09: no form opens on figures that could not be read again', async () => {
    const { world, panel } = await openMoney();
    world.server.commandProblems['payment.record'] = { code: 'INTERNAL', status: 409 };
    const dialog = await openPayment(panel);
    await typeReference(dialog, '412345678901');
    world.server.getBodies = {};
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
    await within(dialog).findByRole('alert');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    const button = within(panel).getByRole('button', { name: 'Record payment' });
    await waitFor(() => {
      expect(button).toHaveAttribute('aria-disabled', 'true');
    });
    expect(button).toHaveAccessibleDescription('The figures could not be read. Try again first.');
  });

  it('RF-053: a charge reversal sends the charge and its reason, and a reversed entry is marked with words', async () => {
    const { world, panel } = await openMoney(money({ payments: [{ ...payment, reversed: true }] }));
    expect(await within(panel).findByText('Reversed')).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: /Reverse Damage/ }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Reverse charge' });
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Reason' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Charged in error' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reverse' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    expect(sent(world, 'charge.reverse')[0]?.payload).toEqual({ charge_id: chargeId, reason_code: 'charged_in_error' });
  });
});

describe('propose charge (RF-S07)', () => {
  async function openCharge(panel: HTMLElement) {
    await within(panel).findByRole('group', { name: /Billed/ });
    await userEvent.click(within(panel).getByRole('button', { name: 'Propose charge' }));
    return screen.findByRole('dialog', { name: 'Propose a charge' });
  }

  it('RF-021 RF-025: the late fee is prefilled from the estimate, previews approval, and a changed amount needs a reason', async () => {
    const { world, panel } = await openMoney();
    world.server.commandResults['charge.propose'] = { state: 'proposed' };
    const dialog = await openCharge(panel);
    const amount = within(dialog).getByRole('textbox', { name: 'Amount (₹)' });
    await waitFor(() => {
      expect(amount).toHaveValue('1500');
    });
    expect(dialog).toHaveTextContent('3 late periods');
    expect(await within(dialog).findByText('Needs approval (policy version 4)')).toBeInTheDocument();
    await userEvent.clear(amount);
    await userEvent.type(amount, '500');
    expect(await within(dialog).findByText('Will be billed now')).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Bill charge' }));
    expect(within(dialog).getByText('Say why the amount differs from the estimate.')).toBeInTheDocument();
    expect(sent(world, 'charge.propose')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Why the amount differs' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Grace given' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Bill charge' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(sent(world, 'charge.propose')[0]?.payload).toEqual({ rental_id: rentalId, rental_line_id: lineId, kind: 'late_fee', amount_paise: 50000, amount_reason: 'grace_given' });
    expect(within(panel).getByText('Charge sent for approval')).toBeInTheDocument();
  });

  it('RF-023 RF-024: a damage charge needs a link, and a duplicate link shows the earlier charge', async () => {
    const { world, panel } = await openMoney();
    world.server.commandProblems['charge.propose'] = { code: 'CHARGE_DUPLICATE_LINK', status: 409, extensions: { charge_id: chargeId } };
    const dialog = await openCharge(panel);
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Kind' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Damage' }));
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Amount (₹)' }), '900');
    await within(dialog).findByText('Will be billed now');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Bill charge' }));
    expect(within(dialog).getByText('Paste the ID of the discrepancy or finding')).toBeInTheDocument();
    expect(sent(world, 'charge.propose')).toHaveLength(0);
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'ID of the discrepancy or finding' }), '90000000-0000-4000-8000-0000000000a1');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Bill charge' }));
    expect(await within(dialog).findByText(/Earlier charge: Damage, ₹3,000/)).toBeInTheDocument();
  });

  it('RF-025: a late fee refused because someone else just added one asks for the reason, and can then be sent', async () => {
    const { world, panel } = await openMoney();
    world.server.commandProblems['charge.propose'] = { code: 'VALIDATION_FAILED', status: 422, extensions: { charge_id: chargeId } };
    const dialog = await openCharge(panel);
    await waitFor(() => {
      expect(within(dialog).getByRole('textbox', { name: 'Amount (₹)' })).toHaveValue('1500');
    });
    await userEvent.click(within(dialog).getByRole('button', { name: /charge$/ }));
    expect(await within(dialog).findByText('This unit already has a late fee. Another one needs a reason.')).toBeInTheDocument();
    world.server.commandProblems = {};
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Why the amount differs' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Other' }));
    await userEvent.click(within(dialog).getByRole('button', { name: /charge$/ }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(sent(world, 'charge.propose')[1]?.payload).toMatchObject({ amount_reason: 'other' });
  });

  it('RF-052: an unanswered charge is asked about, and trying it again sends the same charge under the same id', async () => {
    const { world, panel } = await openMoney();
    world.server.commandNetworkFailures['charge.propose'] = 1;
    const dialog = await openCharge(panel);
    await waitFor(() => {
      expect(within(dialog).getByRole('textbox', { name: 'Amount (₹)' })).toHaveValue('1500');
    });
    await userEvent.click(within(dialog).getByRole('button', { name: /charge$/ }));
    await within(dialog).findByRole('alert');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    const button = within(panel).getByRole('button', { name: 'Propose charge' });
    await waitFor(() => {
      expect(button).not.toHaveAttribute('aria-disabled', 'true');
    });
    await userEvent.click(button);
    const question = await screen.findByRole('dialog', { name: 'Was this already recorded?' });
    expect(question).toHaveTextContent('Late fee');
    await userEvent.click(within(question).getByRole('button', { name: 'Try the same one again' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    const attempts = sent(world, 'charge.propose');
    expect(attempts).toHaveLength(2);
    expect(attempts[1]).toMatchObject({ command_id: attempts[0]?.command_id, payload: attempts[0]?.payload });
  });
});

function hold(world: World): () => void {
  let release = (): void => undefined;
  world.server.commandHold = new Promise((resolve) => {
    release = resolve;
  });
  return () => {
    release();
  };
}

async function press(panel: HTMLElement, name: string) {
  const button = await within(panel).findByRole('button', { name });
  await waitFor(() => {
    expect(button).not.toHaveAttribute('aria-disabled', 'true');
  });
  await userEvent.click(button);
}

const asked = () => screen.findByRole('dialog', { name: 'Was this already recorded?' });
const noPrompt = () =>
  waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });

// The first send hangs, the form is cancelled and the same button is pressed again.
async function askedWhileHeld(kind: 'payment' | 'charge', first: 'held' | 'no answer' = 'held') {
  const opened = await openMoney();
  await within(opened.panel).findByRole('group', { name: /Billed/ });
  let release = (): void => undefined;
  if (first === 'held') release = hold(opened.world);
  else opened.world.server.commandNetworkFailures[kind === 'payment' ? 'payment.record' : 'charge.propose'] = 1;
  const name = kind === 'payment' ? 'Record payment' : 'Propose charge';
  await press(opened.panel, name);
  const dialog = await screen.findByRole('dialog', { name: kind === 'payment' ? 'Record payment' : 'Propose a charge' });
  if (kind === 'payment') {
    await typeReference(dialog, '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
  } else {
    await waitFor(() => {
      expect(within(dialog).getByRole('textbox', { name: 'Amount (₹)' })).toHaveValue('1500');
    });
    await userEvent.click(within(dialog).getByRole('button', { name: /charge$/ }));
  }
  if (first === 'no answer') await within(dialog).findByRole('alert');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  await press(opened.panel, name);
  await asked();
  if (first === 'no answer') release = hold(opened.world);
  return { ...opened, release };
}

describe('an answer to the attempt the question is about (RF-052)', () => {
  it('RF-052: a recorded payment closes the question, says so and takes the focus', async () => {
    const { panel, release } = await askedWhileHeld('payment');
    release();
    await noPrompt();
    await waitFor(() => {
      expect(within(panel).getByText('Payment recorded').closest('[role="status"]')).toHaveFocus();
    });
  });

  it('RF-052: a recorded charge closes the question and says so', async () => {
    const { world, panel, release } = await askedWhileHeld('charge');
    world.server.commandResults['charge.propose'] = { state: 'proposed' };
    release();
    await noPrompt();
    expect(within(panel).getByText('Charge sent for approval')).toBeInTheDocument();
  });

  it.each(['payment', 'charge'] as const)('RF-052: a refused %s closes the question and gives the refusal', async (kind) => {
    const { world, panel, release } = await askedWhileHeld(kind);
    world.server.commandProblems[kind === 'payment' ? 'payment.record' : 'charge.propose'] = { code: 'FORBIDDEN', status: 403 };
    release();
    await noPrompt();
    expect(within(panel).getByText(world.i18n.t('cmd.error.forbidden'))).toBeInTheDocument();
  });
});

describe('an answer after the question was cancelled (RF-052)', () => {
  it.each([
    ['payment', 'Payment recorded'],
    ['charge', 'Charge sent for approval'],
  ] as const)('RF-052: cancelling while a %s is sent again still says it was saved and reads the figures again', async (kind, said) => {
    const opened = await askedWhileHeld(kind, 'no answer');
    const { world, panel } = opened;
    world.server.commandResults['charge.propose'] = { state: 'proposed' };
    await userEvent.click(within(await asked()).getByRole('button', { name: 'Try the same one again' }));
    await userEvent.click(within(await asked()).getByRole('button', { name: 'Cancel' }));
    await noPrompt();
    expect(within(panel).queryByText(/The last attempt got no answer/)).toBeNull();
    expect(within(panel).getByText('The previous entry is still being sent. Wait for its answer.')).toBeInTheDocument();
    const reads = () => world.requests.filter((request) => request.path === moneyPath).length;
    const before = reads();
    opened.release();
    expect(await within(panel).findByText(said)).toBeInTheDocument();
    expect(within(panel).queryByText('The previous entry is still being sent. Wait for its answer.')).toBeNull();
    await waitFor(() => {
      expect(reads()).toBeGreaterThan(before);
    });
  });

  it('RF-052: a payment refused after its form was cancelled gives the refusal', async () => {
    const { world, panel, release } = await askedWhileHeld('payment');
    await userEvent.click(within(await asked()).getByRole('button', { name: 'Cancel' }));
    await noPrompt();
    world.server.commandProblems['payment.record'] = { code: 'FORBIDDEN', status: 403 };
    release();
    expect(await within(panel).findByText(world.i18n.t('cmd.error.forbidden'))).toBeInTheDocument();
  });

  it('RF-052: an answer that comes while another form is open leaves that form open', async () => {
    const { panel, release } = await askedWhileHeld('payment');
    await userEvent.click(within(await asked()).getByRole('button', { name: 'Cancel' }));
    await noPrompt();
    await press(panel, 'Propose charge');
    const dialog = await screen.findByRole('dialog', { name: 'Propose a charge' });
    release();
    await waitFor(() => {
      expect(panel).toHaveTextContent('Payment recorded');
    });
    expect(dialog).toBeInTheDocument();
  });
});

describe('an old command and a newer form (RF-052)', () => {
  it('RF-052 RF-053: a reversal still being sent does not show as the next one, and its refusal stays out of that form', async () => {
    const second = { ...payment, payment_id: '70000000-0000-4000-8000-0000000000a2', reference: '999999999999' };
    const { world, panel } = await openMoney(money({ payments: [payment, second] }));
    const release = hold(world);
    await userEvent.click(await within(panel).findByRole('button', { name: /Reverse UPI 412345678901/ }));
    let dialog = await screen.findByRole('alertdialog', { name: 'Reverse payment' });
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Reason' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Bounced cheque' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reverse' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await userEvent.click(within(panel).getByRole('button', { name: /Reverse UPI 999999999999/ }));
    dialog = await screen.findByRole('alertdialog', { name: 'Reverse payment' });
    expect(within(dialog).queryByRole('button', { name: 'Reversing…' })).toBeNull();
    expect(within(dialog).getByRole('button', { name: 'Reverse' })).toHaveAttribute('aria-disabled', 'true');
    expect(within(dialog).getByText('The previous entry is still being sent. Wait for its answer.')).toBeInTheDocument();
    world.server.commandProblems['payment.reverse'] = { code: 'FORBIDDEN', status: 403 };
    release();
    await waitFor(() => {
      expect(within(dialog).queryByText('The previous entry is still being sent. Wait for its answer.')).toBeNull();
    });
    expect(within(dialog).queryByRole('alert')).toBeNull();
  });
});

describe('focus after closing (RF-S07, RF-052)', () => {
  it('RF-S07: closing the charge form returns the focus to Propose charge', async () => {
    const { panel } = await openMoney();
    await within(panel).findByRole('group', { name: /Billed/ });
    await press(panel, 'Propose charge');
    const dialog = await screen.findByRole('dialog', { name: 'Propose a charge' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(within(panel).getByRole('button', { name: 'Propose charge' })).toHaveFocus();
    });
  });

  it('RF-052: closing the question returns the focus to Record payment', async () => {
    const { panel } = await askedWhileHeld('payment');
    await userEvent.click(within(await asked()).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(within(panel).getByRole('button', { name: 'Record payment' })).toHaveFocus();
    });
  });
});

describe('retry when only the server cannot be reached (RF-054)', () => {
  it('RF-054: the money panel’s retry reads the drafts again too', async () => {
    const draftsPath = `/v1/finance/invoices?rental_id=${rentalId}&limit=50`;
    const { world, panel } = await openMoney(money(), {}, (made) => {
      made.server.unreachablePaths.add(moneyPath);
      made.server.unreachablePaths.add(draftsPath);
      made.server.getBodies[draftsPath] = { items: [] };
    });
    await waitFor(() => {
      expect(within(panel).getAllByRole('button', { name: /try again|retry/i })).toHaveLength(2);
    });
    world.server.unreachablePaths.clear();
    const [retry] = within(panel).getAllByRole('button', { name: /try again|retry/i });
    if (retry === undefined) throw new Error('there is nothing to retry');
    await userEvent.click(retry);
    expect(await within(panel).findByText('No drafts yet.')).toBeInTheDocument();
  });
});

// Sends one entry from its form and closes the form, without waiting for an answer.
async function sendAndCancel(panel: HTMLElement, kind: 'payment' | 'charge') {
  await press(panel, kind === 'payment' ? 'Record payment' : 'Propose charge');
  const dialog = await screen.findByRole('dialog', { name: kind === 'payment' ? 'Record payment' : 'Propose a charge' });
  if (kind === 'payment') {
    await typeReference(dialog, '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹2,000/ }));
  } else {
    await waitFor(() => {
      expect(within(dialog).getByRole('textbox', { name: 'Amount (₹)' })).toHaveValue('1500');
    });
    await userEvent.click(within(dialog).getByRole('button', { name: /charge$/ }));
  }
  await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  await noPrompt();
}

async function heldPanel() {
  const opened = await openMoney();
  await within(opened.panel).findByRole('group', { name: /Billed/ });
  return { ...opened, release: hold(opened.world) };
}

const paymentRefused = 'The payment of ₹2,000.00 was not recorded.';
const chargeRefused = 'The charge of ₹1,500.00 was not recorded.';

describe('a refusal that arrives with no form open (RF-052)', () => {
  it.each([
    ['payment', 'OVERPAYMENT_NEEDS_CONFIRMATION', paymentRefused, 'It was more than was due, and keeping the extra as credit was not confirmed.'],
    ['payment', 'VALIDATION_FAILED', paymentRefused, 'Some details were not accepted.'],
    ['charge', 'CHARGE_LINK_REQUIRED', chargeRefused, 'It needs a confirmed finding or a discrepancy on this rental.'],
    ['charge', 'FORBIDDEN', chargeRefused, 'You don\u2019t have permission to do this.'],
  ] as const)('RF-052: a %s refused with %s is named with its amount and the reason', async (kind, code, entry, reason) => {
    const { world, panel, release } = await heldPanel();
    await sendAndCancel(panel, kind);
    world.server.commandProblems[kind === 'payment' ? 'payment.record' : 'charge.propose'] = { code, status: 409 };
    release();
    expect(await within(panel).findByText(entry)).toBeInTheDocument();
    expect(within(panel).getByText(reason.replace('\u2019', "'"))).toBeInTheDocument();
    expect(panel).not.toHaveTextContent(/Confirm to keep|Close this/);
  });
});

describe('a refusal because an earlier attempt was already sent (RF-052, CMD-010)', () => {
  it.each([
    ['payment', 'payment.record'],
    ['charge', 'charge.propose'],
  ] as const)('RF-052 CMD-010: a %s is never called not recorded, because the earlier attempt may be', async (kind, command) => {
    const { world, panel, release } = await heldPanel();
    await sendAndCancel(panel, kind);
    world.server.commandProblems[command] = { code: 'IDEMPOTENCY_KEY_REUSED', status: 409 };
    release();
    expect(await within(panel).findByText(`The last change to the ${kind} was not accepted. An earlier attempt was already sent and may be recorded. Check the entries before you record it again.`)).toBeInTheDocument();
    expect(panel).not.toHaveTextContent(/was not recorded/);
  });
});

describe('a refusal shown on another rental (RF-052)', () => {
  it('RF-052: names the rental the payment was for', async () => {
    const { world, view, panel: first } = await openMoney();
    await within(first).findByRole('group', { name: /Billed/ });
    world.server.commandNetworkFailures['payment.record'] = 1;
    await sendAndCancel(first, 'payment');
    view.unmount();
    world.server.getBodies[moneyPath.replace(rentalId, otherRentalId)] = money();
    world.open(`/rentals/${otherRentalId}`);
    const panel = await screen.findByRole('region', { name: 'Money' });
    await press(panel, 'Record payment');
    world.server.commandProblems['payment.record'] = { code: 'OVERPAYMENT_NEEDS_CONFIRMATION', status: 409 };
    await userEvent.click(within(await asked()).getByRole('button', { name: 'Try the same one again' }));
    const name = `R-${rentalId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
    expect(await within(panel).findByText(`${name}: the payment of ₹2,000.00 was not recorded.`)).toBeInTheDocument();
  });
});

describe('a reversal whose form was closed (RF-043 RF-052 RF-053)', () => {
  async function reversedAndCancelled() {
    const opened = await heldPanel();
    await userEvent.click(within(opened.panel).getByRole('button', { name: /Reverse Damage/ }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Reverse charge' });
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Reason' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Charged in error' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reverse' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await within(opened.panel).findByRole('group', { name: /Billed/ });
    return opened;
  }

  it('RF-053: a refusal names the reversal and the reason', async () => {
    const { world, panel, release } = await reversedAndCancelled();
    world.server.commandProblems['charge.reverse'] = { code: 'FORBIDDEN', status: 403 };
    release();
    expect(await within(panel).findByText(/^The reversal of ₹[\d,.]+ was not recorded\.$/)).toBeInTheDocument();
    expect(within(panel).getByText(world.i18n.t('cmd.error.forbidden'))).toBeInTheDocument();
  });

  it('RF-043 RF-053: with no answer the page says so and reads the figures again', async () => {
    const { world, panel, release } = await reversedAndCancelled();
    const reads = () => world.requests.filter((request) => request.path === moneyPath).length;
    const before = reads();
    world.server.commandNetworkFailures['charge.reverse'] = 1;
    release();
    expect(await within(panel).findByText('The reversal of ₹3,000.00 got no answer. Check the entries before you record it again.')).toBeInTheDocument();
    await waitFor(() => {
      expect(reads()).toBeGreaterThan(before);
    });
    expect(panel).not.toHaveTextContent(/was not recorded/);
  });
});

describe('two entries in the same state (RF-052)', () => {
  it('RF-052: both being sent are named', async () => {
    const { panel } = await heldPanel();
    await sendAndCancel(panel, 'payment');
    await sendAndCancel(panel, 'charge');
    expect(within(panel).getByText('The payment is still being sent. Wait for its answer.')).toBeInTheDocument();
    expect(within(panel).getByText('The charge is still being sent. Wait for its answer.')).toBeInTheDocument();
  });
});

describe('two late answers (RF-052)', () => {
  it('RF-052: the charge answer does not replace the payment answer, and opening a form clears both', async () => {
    const { world, panel, release } = await heldPanel();
    await sendAndCancel(panel, 'payment');
    await sendAndCancel(panel, 'charge');
    world.server.commandResults['charge.propose'] = { state: 'proposed' };
    release();
    expect(await within(panel).findByText('Charge sent for approval')).toBeInTheDocument();
    expect(within(panel).getByText('Payment recorded')).toBeInTheDocument();
    await press(panel, 'Record payment');
    expect(panel).not.toHaveTextContent(/Payment recorded|Charge sent for approval/);
  });

  it('RF-052: two refusals are both kept', async () => {
    const { world, panel, release } = await heldPanel();
    await sendAndCancel(panel, 'payment');
    await sendAndCancel(panel, 'charge');
    world.server.commandProblems['payment.record'] = { code: 'FORBIDDEN', status: 403 };
    world.server.commandProblems['charge.propose'] = { code: 'FORBIDDEN', status: 403 };
    release();
    expect(await within(panel).findByText(chargeRefused)).toBeInTheDocument();
    expect(within(panel).getByText(paymentRefused)).toBeInTheDocument();
  });
});

describe('a cancelled send that ends with no answer (RF-043 RF-052)', () => {
  it.each(['payment', 'charge'] as const)('RF-043 RF-052: the figures are read again when a %s gets no answer', async (kind) => {
    const { world, panel, release } = await heldPanel();
    await sendAndCancel(panel, kind);
    const reads = () => world.requests.filter((request) => request.path === moneyPath).length;
    // The read made by closing the form is over before the answer is.
    await within(panel).findByRole('group', { name: /Billed/ });
    const before = reads();
    world.server.commandNetworkFailures[kind === 'payment' ? 'payment.record' : 'charge.propose'] = 1;
    release();
    expect(await within(panel).findByText('The last attempt got no answer. Check the entries before you record it again.')).toBeInTheDocument();
    await waitFor(() => {
      expect(reads()).toBeGreaterThan(before);
    });
    expect(panel).not.toHaveTextContent(/No answer from the server/);
  });
});

describe('one entry without an answer while another is being sent (RF-052)', () => {
  it.each([
    ['payment', 'charge'],
    ['charge', 'payment'],
  ] as const)('RF-052: an unanswered %s and a %s being sent are each named', async (lost, held) => {
    const { world, panel } = await openMoney();
    await within(panel).findByRole('group', { name: /Billed/ });
    world.server.commandNetworkFailures[lost === 'payment' ? 'payment.record' : 'charge.propose'] = 1;
    await sendAndCancel(panel, lost);
    hold(world);
    await sendAndCancel(panel, held);
    expect(within(panel).getByText(`The last ${lost} got no answer. Check the entries before you record it again.`)).toBeInTheDocument();
    expect(within(panel).getByText(`The ${held} is still being sent. Wait for its answer.`)).toBeInTheDocument();
  });
});

const refusedRepeat = 'This try was not accepted. The earlier attempt got no answer and may be recorded. Check the entries before you record it again.';

describe('a repeated send refused as a whole request (RF-052, CMD-008, CMD-010)', () => {
  it.each([400, 403, 413, 422])('RF-052 CMD-010: a %i keeps the attempt and its id, and nothing says not recorded', async (status) => {
    const { world, panel } = await openMoney();
    await within(panel).findByRole('group', { name: /Billed/ });
    world.server.commandNetworkFailures['payment.record'] = 1;
    await sendAndCancel(panel, 'payment');
    world.server.commandRefusals['payment.record'] = status;
    await press(panel, 'Record payment');
    await userEvent.click(within(await asked()).getByRole('button', { name: 'Try the same one again' }));
    expect(await within(await asked()).findByText(refusedRepeat)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/was not recorded/);
    await userEvent.click(within(await asked()).getByRole('button', { name: 'Cancel' }));
    await noPrompt();
    expect(within(panel).getByText(/The last attempt got no answer/)).toBeInTheDocument();
    delete world.server.commandRefusals['payment.record'];
    await press(panel, 'Record payment');
    await userEvent.click(within(await asked()).getByRole('button', { name: 'Try the same one again' }));
    expect(await within(panel).findByText('Payment recorded')).toBeInTheDocument();
    const attempts = sent(world, 'payment.record');
    expect(attempts).toHaveLength(3);
    expect(new Set(attempts.map((attempt) => attempt.command_id)).size).toBe(1);
  });

  it('RF-052 CMD-010: one that arrives after the question was cancelled does not call the payment not recorded', async () => {
    const { world, panel, release } = await askedWhileHeld('payment', 'no answer');
    await userEvent.click(within(await asked()).getByRole('button', { name: 'Try the same one again' }));
    await userEvent.click(within(await asked()).getByRole('button', { name: 'Cancel' }));
    await noPrompt();
    world.server.commandRefusals['payment.record'] = 403;
    release();
    expect(await within(panel).findByText('The last attempt got no answer. Check the entries before you record it again.')).toBeInTheDocument();
    expect(panel).not.toHaveTextContent(/was not recorded|permission/);
  });

  it('RF-052 RF-053: a reversal sent again keeps its id, and the form asks to check the entries', async () => {
    const { world, panel } = await openMoney();
    await within(panel).findByRole('group', { name: /Billed/ });
    world.server.commandNetworkFailures['charge.reverse'] = 1;
    const dialog = await openReversal(panel, /Reverse Damage/, 'Reverse charge', 'Charged in error');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reverse' }));
    await within(dialog).findByRole('alert');
    world.server.commandRefusals['charge.reverse'] = 422;
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reverse' }));
    expect(await within(dialog).findByText(refusedRepeat)).toBeInTheDocument();
    delete world.server.commandRefusals['charge.reverse'];
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reverse' }));
    await noPrompt();
    const attempts = sent(world, 'charge.reverse');
    expect(attempts).toHaveLength(3);
    expect(new Set(attempts.map((attempt) => attempt.command_id)).size).toBe(1);
  });

  it('RF-052 CMD-010: a first send refused as a whole request is a plain refusal, and the next one gets a new id', async () => {
    const { world, panel, release } = await heldPanel();
    await sendAndCancel(panel, 'payment');
    world.server.commandRefusals['payment.record'] = 403;
    release();
    expect(await within(panel).findByText(paymentRefused)).toBeInTheDocument();
    delete world.server.commandRefusals['payment.record'];
    world.server.commandHold = undefined;
    await sendAndCancel(panel, 'payment');
    const attempts = sent(world, 'payment.record');
    expect(attempts[1]?.command_id).not.toBe(attempts[0]?.command_id);
  });
});

async function openReversal(panel: HTMLElement, button: RegExp, title: string, reason: string): Promise<HTMLElement> {
  await userEvent.click(await within(panel).findByRole('button', { name: button }));
  const dialog = await screen.findByRole('alertdialog', { name: title });
  await userEvent.click(within(dialog).getByRole('combobox', { name: 'Reason' }));
  await userEvent.click(await screen.findByRole('option', { name: reason }));
  return dialog;
}

describe('late reversal answers, one line for each entry (RF-052, RF-053)', () => {
  const second = { ...payment, payment_id: '70000000-0000-4000-8000-0000000000a2', reference: '999999999999', amount_paise: 70000 };

  async function reverseAndClose(panel: HTMLElement, reference: string) {
    const dialog = await openReversal(panel, new RegExp(`Reverse UPI ${reference}`), 'Reverse payment', 'Bounced cheque');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reverse' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  }

  // The first reversal is answered by the first release, the second by the second.
  async function twoReversals() {
    const { world, panel } = await openMoney(money({ payments: [payment, second] }));
    await within(panel).findByRole('group', { name: /Billed/ });
    const first = hold(world);
    await reverseAndClose(panel, '412345678901');
    const next = hold(world);
    const dialog = await openReversal(panel, /Reverse Damage/, 'Reverse charge', 'Charged in error');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reverse' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    return { world, panel, first, next };
  }

  it('RF-053: a refusal is not lost behind a success, and each line names its amount', async () => {
    const { world, panel, first, next } = await twoReversals();
    world.server.commandProblems['payment.reverse'] = { code: 'FORBIDDEN', status: 403 };
    first();
    expect(await within(panel).findByText('The reversal of ₹1,000.00 was not recorded.')).toBeInTheDocument();
    next();
    expect(await within(panel).findByText('The reversal of ₹3,000.00 was recorded.')).toBeInTheDocument();
    expect(within(panel).getByText('The reversal of ₹1,000.00 was not recorded.')).toBeInTheDocument();
    await press(panel, 'Record payment');
    expect(panel).not.toHaveTextContent(/The reversal of/);
  });

  it.each([
    ['refused as already sent', { code: 'IDEMPOTENCY_KEY_REUSED', status: 409 }, 'The last change to the reversal of ₹1,000.00 was not accepted. An earlier attempt was already sent and may be recorded. Check the entries before you record it again.'],
    ['not answered', undefined, 'The reversal of ₹1,000.00 got no answer. Check the entries before you record it again.'],
  ] as const)('RF-053 CMD-010: a reversal that is %s names its amount', async (_how, refusal, line) => {
    const { world, panel, first } = await twoReversals();
    if (refusal === undefined) world.server.commandNetworkFailures['payment.reverse'] = 1;
    else world.server.commandProblems['payment.reverse'] = refusal;
    first();
    expect(await within(panel).findByText(line)).toBeInTheDocument();
  });

  it.each([
    ['refused', ''],
    ['not answered', 'No answer from the server, so this may already be recorded. Try again: it will not be recorded twice.'],
  ] as const)('RF-053: a reversal %s while its entry is open again is shown once', async (how, said) => {
    const { world, panel } = await openMoney();
    await within(panel).findByRole('group', { name: /Billed/ });
    const release = hold(world);
    const dialog = await openReversal(panel, /Reverse UPI 412345678901/, 'Reverse payment', 'Bounced cheque');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reverse' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await userEvent.click(within(panel).getByRole('button', { name: /Reverse UPI 412345678901/ }));
    const reopened = await screen.findByRole('alertdialog', { name: 'Reverse payment' });
    if (how === 'refused') world.server.commandProblems['payment.reverse'] = { code: 'FORBIDDEN', status: 403 };
    else world.server.commandNetworkFailures['payment.reverse'] = 1;
    release();
    expect(await within(reopened).findByRole('alert')).toHaveTextContent(how === 'refused' ? world.i18n.t('cmd.error.forbidden') : said);
    expect(document.body).not.toHaveTextContent(/The reversal of/);
  });
});
