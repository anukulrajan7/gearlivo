import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { acmeId, seedCustomers } from './customer-seed.ts';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

const rentalId = '30000000-0000-4000-8000-0000000000a1';
const chargeEntryId = '80000000-0000-4000-8000-0000000000a1';
const paymentEntryId = '80000000-0000-4000-8000-0000000000a2';
const reversedEntryId = '80000000-0000-4000-8000-0000000000a3';
const reversalEntryId = '80000000-0000-4000-8000-0000000000a4';
const chargeId = '60000000-0000-4000-8000-0000000000a1';

const listPath = (query = '') => `/v1/finance/receivables?${query}limit=50&offset=0`;
const summaryPath = '/v1/finance/receivables/summary';
const balancePath = `/v1/finance/customers/${acmeId}/balance`;
// The harness clock is 17 Dec 2026, so the default range is the 90 days that end then.
const statementPath = (from = '2026-09-19', to = '2026-12-17') => `/v1/finance/customers/${acmeId}/statement?from=${from}&to=${to}`;

const owing = { customer_id: acmeId, customer_name: 'Acme Infra Pvt Ltd', due_paise: 12000000, estimated_paise: 450000, last_payment_on: '2026-12-12', open_rentals: 2 };
const summary = { customer_count: 1, total_due_paise: 12000000, includes_tax: false };

function seedReceivables(world: World, items: readonly unknown[] = [owing], totals: Record<string, unknown> = summary, path = listPath()): void {
  world.server.getBodies[path] = { summary: totals, items };
  world.server.getBodies[summaryPath] = totals;
}

const balance = { customer_id: acmeId, billed_paise: 36000000, collected_paise: 24000000, net_paise: 12000000, due_paise: 12000000, credit_paise: 0, includes_tax: false, estimated_paise: 450000, deposit_held_paise: 4000000 };

function entry(extra: Record<string, unknown>): Record<string, unknown> {
  return {
    entry_id: chargeEntryId,
    type: 'charge_posted',
    qualifier: 'billed',
    posted_on: '2026-12-01',
    charge_kind: 'rent',
    charge_id: chargeId,
    rental_id: rentalId,
    payment_method: null,
    reference: null,
    received_on: null,
    note: null,
    reason_code: null,
    reverses_entry_id: null,
    reversed: false,
    effect_paise: 36000000,
    running_net_paise: 36000000,
    ...extra,
  };
}

const paid = { type: 'payment_recorded', qualifier: 'collected', charge_kind: null, charge_id: null, payment_method: 'upi' };
const entries = [
  entry({ ...paid, entry_id: reversalEntryId, type: 'reversal', posted_on: '2026-12-14', reference: '999', reverses_entry_id: reversedEntryId, effect_paise: 100000, running_net_paise: 12000000 }),
  entry({ ...paid, entry_id: reversedEntryId, posted_on: '2026-12-13', reference: '999', reversed: true, effect_paise: -100000, running_net_paise: 11900000 }),
  entry({ ...paid, entry_id: paymentEntryId, posted_on: '2026-12-12', reference: '447112345678', effect_paise: -24000000, running_net_paise: 12000000 }),
  entry({}),
];

function statement(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    customer_id: acmeId,
    customer_name: 'Acme Infra Pvt Ltd',
    from: '2026-09-19',
    to: '2026-12-17',
    opening_net_paise: 0,
    closing_net_paise: 12000000,
    entries,
    balance,
    estimated: [{ source: 'late_estimate', rental_id: rentalId, rental_line_id: '40000000-0000-4000-8000-0000000000a1', late_periods: 3, amount_paise: 450000 }],
    ...extra,
  };
}

async function world(options: WorldOptions = {}): Promise<World> {
  const made = await createWorld(options);
  seedCustomers(made);
  return made;
}

async function openStatement(extra: { readonly balance?: Record<string, unknown>; readonly statement?: Record<string, unknown>; readonly search?: string } = {}) {
  const made = await world();
  made.server.getBodies[balancePath] = { ...balance, ...extra.balance };
  made.server.getBodies[statementPath()] = statement(extra.statement);
  const view = made.open(`/finance/customers/${acmeId}${extra.search ?? ''}`);
  await screen.findByRole('heading', { level: 1, name: 'Acme Infra Pvt Ltd' });
  return { world: made, view };
}

interface Sent {
  readonly command_id: string;
  readonly payload: Record<string, unknown>;
}

function sent(made: World, type: string): Sent[] {
  return made.requests
    .filter((request) => request.path === '/v1/commands/batch')
    .flatMap((request) => (request.body as { commands: (Sent & { type: string })[] }).commands)
    .filter((command) => command.type === type);
}

// Queried again on each try: the button is a new element once it stops being disabled.
async function recordButton(): Promise<HTMLElement> {
  return waitFor(() => {
    const button = screen.getByRole('button', { name: 'Record payment' });
    expect(button).not.toHaveAttribute('aria-disabled', 'true');
    return button;
  });
}

async function openPayment() {
  await userEvent.click(await recordButton());
  return screen.findByRole('dialog', { name: 'Record payment' });
}

function rowAt(rows: readonly HTMLElement[], index: number): HTMLElement {
  const row = rows[index];
  if (row === undefined) throw new Error(`no row ${String(index)}`);
  return row;
}

describe('access to customer money (RF-051)', () => {
  it('RF-051 RF-041: the owner has Finance in the sidebar', async () => {
    const made = await world();
    seedReceivables(made);
    made.open('/finance');
    const nav = await screen.findByRole('navigation', { name: 'Primary' });
    expect(within(nav).getByRole('link', { name: 'Finance' })).toHaveAttribute('href', '/finance');
  });

  it.each(['operations', 'warehouse', 'technician'] as const)('RF-051 RFT-059: %s gets no Finance entry, no customer totals and no read is sent', async (role) => {
    for (const path of ['/finance', `/finance/customers/${acmeId}`]) {
      const made = await world({ role });
      seedReceivables(made);
      const view = made.open(path);
      expect(await screen.findByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Finance' })).toBeNull();
      expect(made.requests.some((request) => request.path.startsWith('/v1/finance'))).toBe(false);
      view.unmount();
    }
  });
});

describe('receivables (RF-S03)', () => {
  it('RF-041 RF-064 RFT-079: who owes, the total with its GST label, and the estimate apart from the due', async () => {
    const made = await world();
    seedReceivables(made);
    const view = made.open('/finance');
    const link = await screen.findByRole('link', { name: 'Acme Infra Pvt Ltd' });
    expect(link).toHaveAttribute('href', `/finance/customers/${acmeId}`);
    const total = view.container.querySelector('[data-receivables-total]');
    expect(total).toHaveTextContent(/Total due₹1,20,000\.00.*excl\. GST/);
    expect(total).not.toHaveTextContent('1,24,500');
    const row = link.closest('tr') as HTMLElement;
    expect(row).toHaveTextContent('₹1,20,000.00');
    expect(row).toHaveTextContent('₹4,500.00');
    expect(screen.getByRole('columnheader', { name: 'Estimated (not in due)' })).toBeInTheDocument();
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('RF-064: a total that holds a posted tax charge says incl. GST', async () => {
    const made = await world();
    seedReceivables(made, [owing], { ...summary, includes_tax: true });
    const view = made.open('/finance');
    await screen.findByRole('link', { name: 'Acme Infra Pvt Ltd' });
    expect(view.container.querySelector('[data-receivables-total]')).toHaveTextContent('incl. GST');
  });

  it('RF-041: the search and the page are kept in the URL and sent to the server', async () => {
    const made = await world();
    seedReceivables(made, [owing], { ...summary, customer_count: 120 });
    made.server.getBodies['/v1/finance/receivables?limit=50&offset=50'] = { summary: { ...summary, customer_count: 120 }, items: [{ ...owing, customer_name: 'Page Two Traders' }] };
    made.server.getBodies[listPath('q=a&')] = { summary, items: [{ ...owing, customer_name: 'Searched Labs' }] };
    made.open('/finance');
    await screen.findByRole('link', { name: 'Acme Infra Pvt Ltd' });
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByRole('link', { name: 'Page Two Traders' })).toBeInTheDocument();
    expect(made.router?.state.location.href).toBe('/finance?page=2');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search by customer' }), 'a');
    expect(await screen.findByRole('link', { name: 'Searched Labs' })).toBeInTheDocument();
    expect(made.router?.state.location.search).toEqual({ q: 'a' });
  });

  it('RF-041: typing a name sends one read, not one per letter', async () => {
    const made = await world();
    seedReceivables(made, [owing], summary);
    seedReceivables(made, [{ ...owing, customer_name: 'Searched Labs' }], summary, listPath('q=lab&'));
    made.open('/finance');
    await screen.findByRole('link', { name: 'Acme Infra Pvt Ltd' });
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search by customer' }), 'lab');
    expect(await screen.findByRole('link', { name: 'Searched Labs' })).toBeInTheDocument();
    expect(made.requests.map((request) => request.path).filter((path) => path.includes('q='))).toEqual([listPath('q=lab&')]);
  });

  it('RF-041: nobody owing is a first-run empty state, and a search with no match can be cleared', async () => {
    const made = await world();
    const none = { customer_count: 0, total_due_paise: 0, includes_tax: false };
    seedReceivables(made, [], none);
    seedReceivables(made, [], none, listPath('q=zz&'));
    made.open('/finance');
    expect(await screen.findByText('No customer owes anything right now.')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search by customer' }), 'z');
    made.server.getBodies[listPath('q=zz&')] = { summary: none, items: [] };
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search by customer' }), 'z');
    expect(await screen.findByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });

  it('RF-041: a failed read shows an error that can be retried', async () => {
    const made = await world();
    made.open('/finance');
    const retry = await screen.findByRole('button', { name: /try again|retry/i });
    seedReceivables(made);
    await userEvent.click(retry);
    expect(await screen.findByRole('link', { name: 'Acme Infra Pvt Ltd' })).toBeInTheDocument();
  });

  it('RF-043 RFT-062: offline, it says the figures need a connection and shows none', async () => {
    stubOnline(false);
    const made = await world({ connected: false });
    seedReceivables(made);
    made.open('/finance');
    expect(await screen.findByText('Money figures need a connection.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });
});

describe('customer statement (RF-S04)', () => {
  it('RF-060 RF-064 RFT-075: the ledger sum and tiles carry the GST label; the estimate and deposit stay out of the due', async () => {
    const { view } = await openStatement();
    expect(await screen.findByText(/Due now ₹1,20,000(\.00)? = Billed ₹3,60,000(\.00)? − Collected ₹2,40,000(\.00)?/)).toHaveTextContent('excl. GST');
    for (const name of [/^Billed/, /^Due/]) expect(screen.getByRole('group', { name })).toHaveTextContent('excl. GST');
    expect(screen.getByRole('group', { name: /^Estimated.*not in due/ })).toBeInTheDocument();
    expect(screen.getByText(/Deposits held \(₹40,000(\.00)?\) are not part of the balance\./)).toBeInTheDocument();
    await waitFor(() => {
      expect(view.container.querySelector('[data-statement-estimates]')).toHaveTextContent(/3 late periods.*₹4,500/);
    });
    expect(screen.getByRole('table')).not.toHaveTextContent('4,500');
  });

  it('RF-039: newest first with the running balance, reversed entries in words, rental links and the opening balance', async () => {
    const { view } = await openStatement();
    const table = await screen.findByRole('table', { name: 'Entries' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent('Reversal: UPI');
    expect(rows[1]).toHaveTextContent('Reversed');
    expect(rows[2]).toHaveTextContent('447112345678');
    expect(rows[3]).toHaveTextContent('Rent');
    expect(rows[3]).toHaveTextContent('₹3,60,000.00');
    expect(within(rowAt(rows, 3)).getByRole('link', { name: /^R-/ })).toHaveAttribute('href', `/rentals/${rentalId}`);
    expect(within(rowAt(rows, 1)).queryByRole('button')).toBeNull();
    expect(within(rowAt(rows, 0)).queryByRole('button')).toBeNull();
    expect(view.container.querySelector('[data-opening-balance]')).toHaveTextContent('Balance at start of range ₹0.00');
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('RF-038: a customer in credit reads Credit, not Due', async () => {
    await openStatement({ balance: { net_paise: -50000, due_paise: 0, credit_paise: 50000 } });
    expect(await screen.findByRole('group', { name: /^Credit/ })).toHaveTextContent('₹500.00');
    expect(screen.queryByRole('group', { name: /^Due/ })).toBeNull();
  });

  it('RF-039 RF-040: the date range is kept in the URL, and a range that ends before it starts is not sent', async () => {
    const { world: made } = await openStatement();
    await screen.findByRole('table', { name: 'Entries' });
    made.server.getBodies[statementPath('2026-12-15')] = statement({ entries: [], opening_net_paise: 12000000 });
    const from = screen.getByLabelText('From');
    fireEvent.change(from, { target: { value: '2026-12-15' } });
    expect(await screen.findByText('No entries in this range.')).toBeInTheDocument();
    expect(made.router?.state.location.search).toEqual({ from: '2026-12-15' });
    fireEvent.change(from, { target: { value: '2026-12-31' } });
    expect(await screen.findByText('Pick a start date on or before the end date')).toBeInTheDocument();
    expect(made.requests.some((request) => request.path.includes('from=2026-12-31'))).toBe(false);
  });

  it('RF-039: a range in the URL is read as it is', async () => {
    const made = await world();
    made.server.getBodies[balancePath] = balance;
    made.server.getBodies[statementPath('2026-10-01', '2026-10-31')] = statement({ entries: [] });
    made.open(`/finance/customers/${acmeId}?from=2026-10-01&to=2026-10-31`);
    expect(await screen.findByText('No entries in this range.')).toBeInTheDocument();
    expect(screen.getByLabelText('To')).toHaveValue('2026-10-31');
  });

  it('RF-050: a customer the server does not have is the not-found page', async () => {
    const made = await world();
    made.open(`/finance/customers/${acmeId}`);
    expect(await screen.findByRole('heading', { level: 1, name: "We can't find that." })).toBeInTheDocument();
  });

  it('RF-043 RF-054 RFT-062: offline, no figures, and Record payment is disabled with its reason', async () => {
    stubOnline(false);
    const made = await world({ connected: false });
    made.server.getBodies[balancePath] = balance;
    made.open(`/finance/customers/${acmeId}`);
    expect(await screen.findByText('Money figures need a connection.')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Record payment' });
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveAccessibleDescription(/connection/i);
    await userEvent.click(button);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('RF-030 RF-052 RF-062: a payment from the statement names the customer and keeps one command_id across a retry', async () => {
    const { world: made } = await openStatement();
    made.server.commandNetworkFailures['payment.record'] = 1;
    const dialog = await openPayment();
    expect(within(dialog).getByRole('radio', { name: /Full due ₹1,20,000/ })).toBeChecked();
    expect(await axeViolations(dialog)).toEqual([]);
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'UPI reference' }), '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹1,20,000/ }));
    await within(dialog).findByRole('alert');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹1,20,000/ }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    const attempts = sent(made, 'payment.record');
    expect(attempts).toHaveLength(2);
    expect(attempts[1]?.command_id).toBe(attempts[0]?.command_id);
    expect(attempts[0]?.payload).toEqual({ customer_id: acmeId, amount_paise: 12000000, method: 'upi', received_on: '2026-12-17', reference: '412345678901' });
    expect(screen.getByText('Payment recorded')).toBeInTheDocument();
  });

  it('RF-052: an unanswered payment is asked about before a new form opens, and is sent again as it was', async () => {
    const { world: made } = await openStatement();
    made.server.commandNetworkFailures['payment.record'] = 1;
    const dialog = await openPayment();
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'UPI reference' }), '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹1,20,000/ }));
    await within(dialog).findByRole('alert');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    const button = screen.getByRole('button', { name: 'Record payment' });
    await waitFor(() => {
      expect(button).not.toHaveAttribute('aria-disabled', 'true');
    });
    await userEvent.click(button);
    const question = await screen.findByRole('dialog', { name: 'Was this already recorded?' });
    await userEvent.click(within(question).getByRole('button', { name: 'Try the same one again' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    const attempts = sent(made, 'payment.record');
    expect(attempts).toHaveLength(2);
    expect(attempts[1]?.command_id).toBe(attempts[0]?.command_id);
    expect(attempts[1]?.payload).toEqual(attempts[0]?.payload);
  });

  it('RF-037 RF-053: reversing from the statement states the effect on the customer and sends the payment id', async () => {
    const { world: made } = await openStatement();
    await userEvent.click(await screen.findByRole('button', { name: /^Reverse UPI 447112345678/ }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Reverse payment' });
    expect(within(dialog).getByText(/Due from this customer after this: ₹3,60,000/)).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Reason' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Bounced cheque' }));
    const confirm = within(dialog).getByRole('button', { name: 'Reverse' });
    await waitFor(() => {
      expect(confirm).not.toHaveAttribute('aria-disabled', 'true');
    });
    await userEvent.click(confirm);
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    expect(sent(made, 'payment.reverse')[0]?.payload).toEqual({ payment_id: paymentEntryId, reason_code: 'bounced_cheque' });
  });
});

const moneyPath = `/v1/rentals/${rentalId}/money`;
const rentalRow = { id: rentalId, status: 'active', rate_basis: 'daily', start_on: '2026-12-10', end_on: '2026-12-14', customer_id: acmeId, row_version: 1, created_at: '2026-12-10T09:00:00.000Z', updated_at: '2026-12-10T09:00:00.000Z', customer_name: 'Acme Infra Pvt Ltd', line_count: 0 };
const rentalMoney = { rental_id: rentalId, billed_paise: 300000, collected_paise: 100000, net_paise: 200000, due_paise: 200000, credit_paise: 0, includes_tax: false, estimated_paise: 0, deposit_held_paise: 0, charges: [], payments: [], estimated: [] };

function seedRental(made: World): void {
  made.adapter.onQuery(/FROM rental r LEFT JOIN customer c/, () => [rentalRow]);
  made.server.getBodies[moneyPath] = rentalMoney;
}

// The rental handlers come first: the first match wins, and the customer seed answers the same query with no rows.
async function rentalAndStatement(): Promise<World> {
  const made = await createWorld();
  seedRental(made);
  seedCustomers(made);
  made.server.getBodies[balancePath] = balance;
  made.server.getBodies[statementPath()] = statement();
  return made;
}

async function payWithoutAnswer(made: World) {
  made.server.commandNetworkFailures['payment.record'] = 1;
  const dialog = await openPayment();
  await userEvent.type(within(dialog).getByRole('textbox', { name: 'UPI reference' }), '412345678901');
  await userEvent.click(within(dialog).getByRole('button', { name: /^Record ₹/ }));
  await within(dialog).findByRole('alert');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
}

async function repeatEarlier(made: World) {
  await userEvent.click(await recordButton());
  const question = await screen.findByRole('dialog', { name: 'Was this already recorded?' });
  await userEvent.click(within(question).getByRole('button', { name: 'Try the same one again' }));
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  const attempts = sent(made, 'payment.record');
  expect(attempts).toHaveLength(2);
  expect(attempts[1]?.command_id).toBe(attempts[0]?.command_id);
}

function holdCommands(made: World): () => void {
  let release = (): void => undefined;
  made.server.commandHold = new Promise((resolve) => {
    release = resolve;
  });
  return () => {
    release();
  };
}

async function submitPayment() {
  const dialog = await openPayment();
  await userEvent.type(within(dialog).getByRole('textbox', { name: 'UPI reference' }), '412345678901');
  await userEvent.click(within(dialog).getByRole('button', { name: /^Record ₹/ }));
  return dialog;
}

// Without it the drafts list fails too, with a retry of its own.
const draftsPath = `/v1/finance/invoices?customer_id=${acmeId}&limit=50`;

describe('statement money actions', () => {
  it('RF-052: a payment left unanswered on a rental is asked about on the customer statement, under the same id', async () => {
    const made = await rentalAndStatement();
    const view = made.open(`/rentals/${rentalId}`);
    await screen.findByRole('region', { name: 'Money' });
    await payWithoutAnswer(made);
    view.unmount();
    made.open(`/finance/customers/${acmeId}`);
    await repeatEarlier(made);
  });

  it('RF-052: a payment left unanswered on the statement is asked about on the rental, under the same id', async () => {
    const made = await rentalAndStatement();
    const view = made.open(`/finance/customers/${acmeId}`);
    await payWithoutAnswer(made);
    view.unmount();
    made.open(`/rentals/${rentalId}`);
    await screen.findByRole('region', { name: 'Money' });
    await repeatEarlier(made);
  });

  it('RF-039: after a payment the entries are read again', async () => {
    const { world: made } = await openStatement();
    const table = await screen.findByRole('table', { name: 'Entries' });
    expect(table).not.toHaveTextContent('555000111');
    made.server.getBodies[statementPath()] = statement({ entries: [entry({ ...paid, entry_id: '80000000-0000-4000-8000-0000000000a9', reference: '555000111', effect_paise: -100 }), ...entries] });
    await submitPayment();
    expect(await screen.findByText('555000111')).toBeInTheDocument();
  });

  it('RF-052 RF-053: a late payment answer does not close the reversal opened after it', async () => {
    const { world: made } = await openStatement();
    await screen.findByRole('table', { name: 'Entries' });
    const release = holdCommands(made);
    const dialog = await submitPayment();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: /^Reverse UPI 447112345678/ }));
    await screen.findByRole('alertdialog', { name: 'Reverse payment' });
    const reads = made.requests.filter((request) => request.path === balancePath).length;
    release();
    expect(await screen.findByText('Payment recorded')).toBeInTheDocument();
    expect(screen.getByRole('alertdialog', { name: 'Reverse payment' })).toBeInTheDocument();
    await waitFor(() => {
      expect(made.requests.filter((request) => request.path === balancePath).length).toBeGreaterThan(reads);
    });
  });

  it('RF-S05: closing the payment form returns the focus to Record payment', async () => {
    await openStatement();
    const dialog = await openPayment();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Record payment' })).toHaveFocus();
    });
  });

  it('RF-S05: after a saved payment the focus is on the message', async () => {
    await openStatement();
    await submitPayment();
    await waitFor(() => {
      expect(screen.getByText('Payment recorded').closest('[role="status"]')).toHaveFocus();
    });
  });

  it('RF-043: a customer this device has not synced shows the server figures and name, not "not found"', async () => {
    const made = await createWorld();
    made.server.getBodies[balancePath] = balance;
    made.server.getBodies[statementPath()] = statement();
    made.open(`/finance/customers/${acmeId}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Acme Infra Pvt Ltd' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /^Due/ })).toBeInTheDocument();
  });

  it.each(['unavailable', 'offline'] as const)('RF-043: an unsynced customer with an %s balance read is not "not found"', async (kind) => {
    const made = await createWorld();
    made.server.getBodies[draftsPath] = { items: [] };
    if (kind === 'offline') made.server.unreachablePaths.add(balancePath);
    else made.server.getBodies[balancePath] = {};
    made.open(`/finance/customers/${acmeId}`);
    expect(await screen.findByRole('button', { name: /try again|retry/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Statement' })).toBeInTheDocument();
  });

  it('RF-043: when only the server cannot be reached, the statement offers a retry', async () => {
    const made = await world();
    made.server.getBodies[draftsPath] = { items: [] };
    made.server.getBodies[balancePath] = balance;
    made.server.getBodies[statementPath()] = statement();
    made.server.unreachablePaths.add(balancePath);
    made.open(`/finance/customers/${acmeId}`);
    const retry = await screen.findByRole('button', { name: /try again|retry/i });
    expect(screen.getByText('Money figures need a connection.')).toBeInTheDocument();
    made.server.unreachablePaths.clear();
    await userEvent.click(retry);
    expect(await screen.findByRole('table', { name: 'Entries' })).toBeInTheDocument();
  });

  it('RF-043: when only the server cannot be reached, receivables offers a retry', async () => {
    const made = await world();
    seedReceivables(made);
    made.server.unreachablePaths.add(listPath());
    made.open('/finance');
    const retry = await screen.findByRole('button', { name: /try again|retry/i });
    expect(screen.getByText('Money figures need a connection.')).toBeInTheDocument();
    made.server.unreachablePaths.clear();
    await userEvent.click(retry);
    expect(await screen.findByRole('link', { name: 'Acme Infra Pvt Ltd' })).toBeInTheDocument();
  });
});

describe('customer page', () => {
  it('RF-039: the owner reaches the statement from the customer; operations gets no link', async () => {
    const owner = await world();
    const view = owner.open(`/customers/${acmeId}`);
    expect(await screen.findByRole('link', { name: 'Statement' })).toHaveAttribute('href', `/finance/customers/${acmeId}`);
    view.unmount();
    const operations = await world({ role: 'operations' });
    operations.open(`/customers/${acmeId}`);
    await screen.findByRole('heading', { level: 1, name: 'Acme Infra Pvt Ltd' });
    expect(screen.queryByRole('link', { name: 'Statement' })).toBeNull();
  });
});

describe('a late answer on the statement (RF-052)', () => {
  async function sentAndCancelled() {
    const { world: made } = await openStatement();
    await screen.findByRole('table', { name: 'Entries' });
    const release = holdCommands(made);
    const dialog = await submitPayment();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await screen.findByRole('table', { name: 'Entries' });
    return { made, release };
  }

  it('RF-052: a refused payment is named with its amount and the reason', async () => {
    const { made, release } = await sentAndCancelled();
    made.server.commandProblems['payment.record'] = { code: 'OVERPAYMENT_NEEDS_CONFIRMATION', status: 409 };
    release();
    expect(await screen.findByText('The payment of ₹1,20,000.00 was not recorded.')).toBeInTheDocument();
    expect(screen.getByText('It was more than was due, and keeping the extra as credit was not confirmed.')).toBeInTheDocument();
  });

  it('RF-043 RF-052: with no answer, the balance and the entries are read again', async () => {
    const { made, release } = await sentAndCancelled();
    const count = (path: string) => made.requests.filter((request) => request.path === path).length;
    const balances = count(balancePath);
    const statements = count(statementPath());
    made.server.commandNetworkFailures['payment.record'] = 1;
    release();
    expect(await screen.findByText('The last attempt got no answer. Check the entries before you record it again.')).toBeInTheDocument();
    await waitFor(() => {
      expect(count(balancePath)).toBeGreaterThan(balances);
      expect(count(statementPath())).toBeGreaterThan(statements);
    });
  });
});

describe('a reversal on the statement whose form was closed (RF-043 RF-052 RF-053)', () => {
  const paymentRow = /^Reverse UPI 447112345678/;
  const refused = 'The reversal of ₹2,40,000.00 was not recorded.';

  async function openReversal() {
    await userEvent.click(await screen.findByRole('button', { name: paymentRow }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Reverse payment' });
    await userEvent.click(within(dialog).getByRole('combobox', { name: 'Reason' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Bounced cheque' }));
    const confirm = within(dialog).getByRole('button', { name: 'Reverse' });
    await waitFor(() => {
      expect(confirm).not.toHaveAttribute('aria-disabled', 'true');
    });
    return { dialog, confirm };
  }

  async function reversedAndCancelled() {
    const { world: made } = await openStatement();
    await screen.findByRole('table', { name: 'Entries' });
    const release = holdCommands(made);
    const { dialog, confirm } = await openReversal();
    await userEvent.click(confirm);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    await screen.findByRole('table', { name: 'Entries' });
    return { made, release };
  }

  it('RF-053: a refusal names the amount and the reason', async () => {
    const { made, release } = await reversedAndCancelled();
    made.server.commandProblems['payment.reverse'] = { code: 'FORBIDDEN', status: 403 };
    release();
    expect(await screen.findByText(refused)).toBeInTheDocument();
    expect(screen.getByText(made.i18n.t('cmd.error.forbidden'))).toBeInTheDocument();
  });

  it('RF-043 RF-053: with no answer the page says so and reads the entries again', async () => {
    const { made, release } = await reversedAndCancelled();
    const reads = () => made.requests.filter((request) => request.path === statementPath()).length;
    const before = reads();
    made.server.commandNetworkFailures['payment.reverse'] = 1;
    release();
    expect(await screen.findByText('The reversal of ₹2,40,000.00 got no answer. Check the entries before you record it again.')).toBeInTheDocument();
    await waitFor(() => {
      expect(reads()).toBeGreaterThan(before);
    });
    expect(document.body).not.toHaveTextContent(/was not recorded/);
  });

  it('RF-053: a recorded one is said with its amount', async () => {
    const { release } = await reversedAndCancelled();
    release();
    expect(await screen.findByText('The reversal of ₹2,40,000.00 was recorded.')).toBeInTheDocument();
  });

  it('RF-053: a refusal for an entry that is open again is shown once', async () => {
    const { made, release } = await reversedAndCancelled();
    await userEvent.click(await screen.findByRole('button', { name: paymentRow }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Reverse payment' });
    made.server.commandProblems['payment.reverse'] = { code: 'FORBIDDEN', status: 403 };
    release();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(made.i18n.t('cmd.error.forbidden'));
    expect(screen.queryByText(refused)).toBeNull();
  });
});
