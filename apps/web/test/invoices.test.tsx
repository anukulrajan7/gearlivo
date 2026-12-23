import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Row } from '@gearlivo/sdk';
import { acmeId, seedCustomers } from './customer-seed.ts';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  stubOnline(true);
  expectNoMissingKeys();
});

const rentalId = '30000000-0000-4000-8000-0000000000a1';
const lineId = '40000000-0000-4000-8000-0000000000a1';
const chargeId = '60000000-0000-4000-8000-0000000000a1';
const secondChargeId = '60000000-0000-4000-8000-0000000000a2';
const proposedId = '60000000-0000-4000-8000-0000000000a3';
const reversedChargeId = '60000000-0000-4000-8000-0000000000a4';
const invoiceId = '90000000-0000-4000-8000-0000000000a1';

const moneyPath = `/v1/rentals/${rentalId}/money`;
const balancePath = `/v1/finance/customers/${acmeId}/balance`;
// The harness clock is 17 Dec 2026, so the statement page reads the 90 days that end then; the dialog reads the whole ledger.
const statementPath = `/v1/finance/customers/${acmeId}/statement?from=2026-09-19&to=2026-12-17`;
const wholeLedgerPath = `/v1/finance/customers/${acmeId}/statement?from=2000-01-01&to=9999-12-31`;
const rentalDraftsPath = `/v1/finance/invoices?rental_id=${rentalId}&limit=50`;
const customerDraftsPath = `/v1/finance/invoices?customer_id=${acmeId}&limit=50`;
const detailPath = `/v1/finance/invoices/${invoiceId}`;
const downloadPath = `${detailPath}/pdf`;

const rentalRow: Row = {
  id: rentalId,
  status: 'active',
  rate_basis: 'daily',
  start_on: '2026-12-10',
  end_on: '2026-12-14',
  customer_id: acmeId,
  row_version: 1,
  created_at: '2026-12-10T09:00:00.000Z',
  updated_at: '2026-12-10T09:00:00.000Z',
  customer_name: 'Acme Infra Pvt Ltd',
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
    kind: 'rent',
    state: 'posted',
    amount_paise: 4000000,
    estimate_paise: null,
    amount_reason: null,
    note: null,
    effective_from: '2026-12-10',
    discrepancy_id: null,
    finding_id: null,
    action_id: null,
    proposed_by: null,
    proposed_at: '2026-12-10T09:00:00.000Z',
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

const rentalMoney = {
  rental_id: rentalId,
  billed_paise: 4100000,
  collected_paise: 0,
  net_paise: 4100000,
  due_paise: 4100000,
  credit_paise: 0,
  includes_tax: false,
  estimated_paise: 50000,
  deposit_held_paise: 0,
  charges: [
    charge(),
    charge({ charge_id: secondChargeId, kind: 'late_fee', amount_paise: 100000 }),
    charge({ charge_id: proposedId, kind: 'service', state: 'proposed', amount_paise: 50000 }),
    charge({ charge_id: reversedChargeId, kind: 'damage', state: 'reversed', amount_paise: 70000 }),
  ],
  payments: [],
  estimated: [{ source: 'proposed_charge', rental_id: rentalId, charge_id: proposedId, kind: 'service', amount_paise: 50000 }],
};

const balance = { customer_id: acmeId, billed_paise: 4100000, collected_paise: 0, net_paise: 4100000, due_paise: 4100000, credit_paise: 0, includes_tax: false, estimated_paise: 50000, deposit_held_paise: 0 };

function entry(extra: Record<string, unknown>): Record<string, unknown> {
  return {
    entry_id: '80000000-0000-4000-8000-0000000000a1',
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
    effect_paise: 4000000,
    running_net_paise: 4000000,
    ...extra,
  };
}

function statement(entries: readonly unknown[]): Record<string, unknown> {
  return {
    customer_id: acmeId,
    customer_name: 'Acme Infra Pvt Ltd',
    from: '2000-01-01',
    to: '9999-12-31',
    opening_net_paise: 0,
    closing_net_paise: 4100000,
    entries,
    balance,
    estimated: [{ source: 'late_estimate', rental_id: rentalId, rental_line_id: lineId, late_periods: 3, amount_paise: 50000 }],
  };
}

const ledger = [
  entry({}),
  entry({ entry_id: '80000000-0000-4000-8000-0000000000a2', charge_id: reversedChargeId, charge_kind: 'damage', reversed: true, effect_paise: 70000 }),
  entry({ entry_id: '80000000-0000-4000-8000-0000000000a3', type: 'payment_recorded', qualifier: 'collected', charge_kind: null, charge_id: null, payment_method: 'upi', effect_paise: -100000 }),
];

const summary = { invoice_id: invoiceId, number: 'INV-0042', state: 'draft', customer_id: acmeId, customer_name: 'Acme Infra Pvt Ltd', rental_id: rentalId, issued_on: '2026-12-17', total_paise: 4100000 };

const line = {
  charge_id: chargeId,
  amount_paise: 4000000,
  kind: 'rent',
  rental_id: rentalId,
  rental_line_id: lineId,
  asset: { business_id: 'GL-000007', model: 'Dell Latitude 5440', serial: 'SER-7' },
  return_status: 'returned',
  returned_on: '2026-12-14',
};

const file = { locale: 'en-IN', template_version: '1', legal_text_version: '1', sha256: 'a'.repeat(64), byte_size: 100, rendered_at: '2026-12-17T10:00:00.000Z' };

function detail(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ...summary,
    customer: { name: 'Acme Infra Pvt Ltd', gstin: '36ABCDE1234F1Z5', billing_address: '1 Road, Hyderabad' },
    organization_name: 'Acme Rentals',
    lines: [
      line,
      { ...line, charge_id: secondChargeId, amount_paise: 100000, kind: 'late_fee', return_status: 'not_returned', returned_on: null },
    ],
    documents: [],
    ...extra,
  };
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

const reads = (world: World, path: string): number => world.requests.filter((request) => request.path === path).length;

async function makeWorld(options: WorldOptions = {}): Promise<World> {
  const world = await createWorld(options);
  // The first matching handler wins, and the customer seed has an empty one for rentals.
  world.adapter.onQuery(/FROM rental r LEFT JOIN customer c/, () => [rentalRow]);
  world.adapter.onQuery(/FROM rental_line l/, () => [lineRow]);
  seedCustomers(world);
  world.server.getBodies[moneyPath] = rentalMoney;
  world.server.getBodies[balancePath] = balance;
  world.server.getBodies[statementPath] = statement(ledger);
  world.server.getBodies[wholeLedgerPath] = statement(ledger);
  world.server.getBodies[rentalDraftsPath] = { items: [] };
  world.server.getBodies[customerDraftsPath] = { items: [] };
  world.server.getBodies[detailPath] = detail();
  world.server.commandResults['invoice.createDraft'] = { invoice_id: invoiceId, number: 'INV-0042', total_paise: 4100000, line_count: 2, excluded_charge_ids: [] };
  return world;
}

async function openRental(options: WorldOptions = {}, prepare?: (world: World) => void) {
  const world = await makeWorld(options);
  prepare?.(world);
  const view = world.open(`/rentals/${rentalId}`);
  const panel = await screen.findByRole('region', { name: 'Money' });
  return { world, view, panel };
}

async function openDialog(scope: HTMLElement | Document = document) {
  const button = await within(scope as HTMLElement).findByRole('button', { name: 'New draft invoice' });
  await waitFor(() => {
    expect(button).not.toHaveAttribute('aria-disabled', 'true');
  });
  await userEvent.click(button);
  return screen.findByRole('dialog', { name: 'New draft invoice' });
}

function first(elements: readonly HTMLElement[]): HTMLElement {
  const [element] = elements;
  if (element === undefined) throw new Error('there is nothing to pick');
  return element;
}

const create = (dialog: HTMLElement) => within(dialog).getByRole('button', { name: 'Create draft' });

describe('new draft invoice (RF-S10 selection)', () => {
  it('RF-044 RF-055: from a rental, posted charges can be ticked, the rest is listed apart, and the draft opens', async () => {
    const { world, panel } = await openRental();
    const dialog = await openDialog(panel);
    expect(within(dialog).getByText('DRAFT, not a tax invoice')).toBeInTheDocument();
    const boxes = await within(dialog).findAllByRole('checkbox');
    expect(boxes).toHaveLength(2);
    expect(within(dialog).getByRole('checkbox', { name: /Rent · GL-000007.*40,000 rupees/ })).not.toBeChecked();
    const excluded = within(dialog).getByRole('region', { name: 'Not included: 1 estimated charge' });
    expect(excluded).toHaveTextContent('Service');
    expect(excluded).toHaveTextContent('₹500.00');
    expect(create(dialog)).toHaveAttribute('aria-disabled', 'true');
    expect(create(dialog)).toHaveAccessibleDescription('Pick at least one billed charge.');
    await userEvent.click(create(dialog));
    expect(sent(world, 'invoice.createDraft')).toHaveLength(0);
    for (const box of boxes) await userEvent.click(box);
    expect(dialog).toHaveTextContent(/Total \(no tax\)₹41,000\.00/);
    expect(await axeViolations(dialog)).toEqual([]);
    await userEvent.click(create(dialog));
    expect(await screen.findByRole('heading', { level: 1, name: 'INV-0042' })).toBeInTheDocument();
    expect(world.router?.state.location.pathname).toBe(`/finance/invoices/${invoiceId}`);
    expect(screen.getByText('Draft INV-0042 created')).toBeInTheDocument();
    expect(sent(world, 'invoice.createDraft')[0]?.payload).toEqual({ customer_id: acmeId, rental_id: rentalId, charge_ids: [chargeId, secondChargeId] });
  });

  it('RF-044: from the statement the owner drafts customer-wide; a reversed charge and a payment are not offered', async () => {
    const world = await makeWorld();
    world.open(`/finance/customers/${acmeId}`);
    const dialog = await openDialog();
    const boxes = await within(dialog).findAllByRole('checkbox');
    expect(boxes).toHaveLength(1);
    expect(within(dialog).getByRole('region', { name: 'Not included: 1 estimated charge' })).toHaveTextContent('Late fee');
    await userEvent.click(first(boxes));
    await userEvent.click(create(dialog));
    await waitFor(() => {
      expect(sent(world, 'invoice.createDraft')[0]?.payload).toEqual({ customer_id: acmeId, charge_ids: [chargeId] });
    });
  });

  it('RF-044: charges the server left out are said on the new draft', async () => {
    const { panel } = await openRental({}, (made) => {
      made.server.commandResults['invoice.createDraft'] = { invoice_id: invoiceId, number: 'INV-0042', excluded_charge_ids: [secondChargeId] };
    });
    const dialog = await openDialog(panel);
    for (const box of await within(dialog).findAllByRole('checkbox')) await userEvent.click(box);
    await userEvent.click(create(dialog));
    expect(await screen.findByText('Draft INV-0042 created. A ticked charge was no longer billed and was left out.')).toBeInTheDocument();
  });

  it('RF-044: with no billed charge it says so and nothing can be created', async () => {
    const { panel } = await openRental({}, (made) => {
      made.server.getBodies[moneyPath] = { ...rentalMoney, charges: [charge({ state: 'reversed' })], estimated: [] };
    });
    const dialog = await openDialog(panel);
    expect(within(dialog).queryByRole('checkbox')).toBeNull();
    expect(within(dialog).getAllByText('Pick at least one billed charge.').length).toBeGreaterThan(0);
    expect(create(dialog)).toHaveAttribute('aria-disabled', 'true');
  });

  it('RF-044: INVOICE_EMPTY from the server is shown in the dialog, which stays open', async () => {
    const { world, panel } = await openRental();
    world.server.commandRejection = 'INVOICE_EMPTY';
    const dialog = await openDialog(panel);
    await userEvent.click(first(await within(dialog).findAllByRole('checkbox')));
    await userEvent.click(create(dialog));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Pick at least one billed charge.');
    expect(world.router?.state.location.pathname).toBe(`/rentals/${rentalId}`);
  });

  it('RF-019: after no answer a retry, even from a reopened dialog, sends the same command_id', async () => {
    const { world, panel } = await openRental();
    world.server.commandNetworkFailures['invoice.createDraft'] = 1;
    let dialog = await openDialog(panel);
    await userEvent.click(first(await within(dialog).findAllByRole('checkbox')));
    await userEvent.click(create(dialog));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('it will not be done twice');
    await userEvent.keyboard('{Escape}');
    expect(await within(panel).findByText('The last attempt got no answer. Check the drafts before you create another.')).toBeInTheDocument();
    dialog = await openDialog(panel);
    await userEvent.click(first(await within(dialog).findAllByRole('checkbox')));
    await userEvent.click(create(dialog));
    await screen.findByRole('heading', { level: 1, name: 'INV-0042' });
    const attempts = sent(world, 'invoice.createDraft');
    expect(attempts).toHaveLength(2);
    expect(attempts[1]?.command_id).toBe(attempts[0]?.command_id);
  });

  it('RF-044: a failed statement read can be retried inside the dialog', async () => {
    const world = await makeWorld();
    Reflect.deleteProperty(world.server.getBodies, wholeLedgerPath);
    world.open(`/finance/customers/${acmeId}`);
    const dialog = await openDialog();
    const retry = await within(dialog).findByRole('button', { name: /try again|retry/i });
    world.server.getBodies[wholeLedgerPath] = statement(ledger);
    await userEvent.click(retry);
    expect(await within(dialog).findByRole('checkbox')).toBeInTheDocument();
  });

  it('RF-054: offline, New draft invoice is disabled with its reason on the statement and the rental', async () => {
    stubOnline(false);
    for (const path of [`/finance/customers/${acmeId}`, `/rentals/${rentalId}`]) {
      const world = await makeWorld({ connected: false });
      const view = world.open(path);
      const button = await screen.findByRole('button', { name: 'New draft invoice' });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).toHaveAccessibleDescription(/connection/i);
      expect(await screen.findByText('Drafts need a connection.')).toBeInTheDocument();
      await userEvent.click(button);
      expect(screen.queryByRole('dialog')).toBeNull();
      view.unmount();
    }
  });

  it('RF-051: operations drafts for one rental only, and reads that rental’s drafts', async () => {
    const { world, panel } = await openRental({ role: 'operations' });
    const dialog = await openDialog(panel);
    expect(await within(dialog).findAllByRole('checkbox')).toHaveLength(2);
    expect(world.requests.some((request) => request.path.startsWith('/v1/finance/customers'))).toBe(false);
    expect(reads(world, rentalDraftsPath)).toBeGreaterThan(0);
    expect(reads(world, customerDraftsPath)).toBe(0);
  });

  it.each(['warehouse', 'technician'] as const)('RF-051: %s gets no draft entry point, and the draft page is refused', async (role) => {
    const world = await makeWorld({ role });
    const view = world.open(`/rentals/${rentalId}`);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: 'New draft invoice' })).toBeNull();
    view.unmount();
    world.open(detailPath.replace('/v1', ''));
    expect(await screen.findByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeInTheDocument();
    expect(world.requests.some((request) => request.path.startsWith('/v1/finance'))).toBe(false);
  });
});

describe('drafts list', () => {
  it.each([
    [`/finance/customers/${acmeId}`, customerDraftsPath],
    [`/rentals/${rentalId}`, rentalDraftsPath],
  ])('RF-044: %s lists its drafts with a link to each', async (path, listPath) => {
    const world = await makeWorld();
    world.server.getBodies[listPath] = { items: [summary] };
    world.open(path);
    const link = await screen.findByRole('link', { name: 'INV-0042' });
    expect(link).toHaveAttribute('href', `/finance/invoices/${invoiceId}`);
    expect(link.closest('li')).toHaveTextContent('Total (no tax)₹41,000.00');
  });

  it('RF-044: no drafts yet, and a failed list can be retried', async () => {
    const { world, panel } = await openRental({}, (made) => {
      Reflect.deleteProperty(made.server.getBodies, rentalDraftsPath);
    });
    const retry = await within(panel).findByRole('button', { name: /try again|retry/i });
    world.server.getBodies[rentalDraftsPath] = { items: [] };
    await userEvent.click(retry);
    expect(await within(panel).findByText('No drafts yet.')).toBeInTheDocument();
  });
});

async function openInvoice(options: WorldOptions = {}, prepare?: (world: World) => void) {
  const world = await makeWorld(options);
  prepare?.(world);
  const view = world.open(`/finance/invoices/${invoiceId}`);
  return { world, view };
}

const button = (name: string) => screen.getByRole('button', { name });

describe('draft invoice page (RF-S10)', () => {
  it('RF-044 RF-046 RF-048 RF-055: the marker, number, customer, lines with return status, a total with no tax and the no-tax sentence', async () => {
    const { view } = await openInvoice();
    expect(await screen.findByRole('heading', { level: 1, name: 'INV-0042' })).toBeInTheDocument();
    expect(screen.getByText('DRAFT, not a tax invoice')).toBeInTheDocument();
    expect(view.container).toHaveTextContent('Acme Infra Pvt Ltd');
    expect(view.container).toHaveTextContent('36ABCDE1234F1Z5');
    const table = screen.getByRole('table', { name: 'Lines' });
    const rows = within(table).getAllByRole('row');
    expect(rows[1]).toHaveTextContent(/Rent · GL-000007.*Returned 14 Dec 2026.*₹40,000\.00/);
    expect(rows[2]).toHaveTextContent(/Late fee · GL-000007.*Not returned yet.*₹1,000\.00/);
    expect(view.container.querySelector('[data-invoice-total]')).toHaveTextContent('Total (no tax)₹41,000.00');
    expect(screen.getByText('Amounts are shown without tax. Statutory invoicing stays in your accounting tool.')).toBeInTheDocument();
    expect(screen.queryByText(/incl\. GST/)).toBeNull();
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByText('The PDF is in English (India). No other language has approved legal text yet.')).toBeInTheDocument();
    expect(button('Download')).toHaveAttribute('aria-disabled', 'true');
    expect(button('Download')).toHaveAccessibleDescription('Create the PDF first.');
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('RF-047: Create PDF says the file is being made and enables Download once the read lists it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { world } = await openInvoice();
    await userEvent.click(await screen.findByRole('button', { name: 'Create PDF' }));
    expect(await screen.findByText('The PDF is being made.')).toBeInTheDocument();
    expect(button('Download')).toHaveAccessibleDescription('You can download it when it is ready.');
    expect(button('Create PDF')).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button('Create PDF'));
    expect(sent(world, 'invoice.renderPdf')).toHaveLength(1);
    expect(sent(world, 'invoice.renderPdf')[0]?.payload).toEqual({ invoice_id: invoiceId });
    world.server.getBodies[detailPath] = detail({ documents: [file] });
    await act(() => vi.advanceTimersByTimeAsync(2_000));
    expect(await screen.findByText('PDF ready')).toBeInTheDocument();
    expect(button('Download')).not.toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByRole('button', { name: 'Create PDF' })).toBeNull();
    const seen = reads(world, detailPath);
    await act(() => vi.advanceTimersByTimeAsync(600_000));
    expect(reads(world, detailPath)).toBe(seen);
  });

  it('RF-047: the wait gives up after a few reads and offers to check again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { world } = await openInvoice();
    await userEvent.click(await screen.findByRole('button', { name: 'Create PDF' }));
    await screen.findByText('The PDF is being made.');
    for (let step = 0; step < 6; step += 1) await act(() => vi.advanceTimersByTimeAsync(30_000));
    expect(reads(world, detailPath)).toBe(6);
    expect(screen.getByText('The PDF is taking longer than usual.')).toBeInTheDocument();
    world.server.getBodies[detailPath] = detail({ documents: [file] });
    await userEvent.click(button('Check again'));
    expect(await screen.findByText('PDF ready')).toBeInTheDocument();
  });

  it('RF-047: Download asks for a fresh link on the click and opens it', async () => {
    const opened: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      opened.push(this.href);
    });
    const { world } = await openInvoice({}, (made) => {
      made.server.getBodies[detailPath] = detail({ documents: [file] });
      made.server.getBodies[downloadPath] = { ...file, url: 'https://files.example/inv.pdf', expires_at: '2026-12-17T10:02:00.000Z', content_type: 'application/pdf' };
    });
    await screen.findByText('PDF ready');
    expect(reads(world, downloadPath)).toBe(0);
    // Looked up after the file is there: a disabled control is a different element from the enabled one.
    const download = button('Download');
    await userEvent.click(download);
    await waitFor(() => {
      expect(opened).toEqual(['https://files.example/inv.pdf']);
    });
    Reflect.deleteProperty(world.server.getBodies, downloadPath);
    await userEvent.click(download);
    expect(await screen.findByRole('alert')).toHaveTextContent('The file could not be downloaded. Try again.');
  });

  it('RF-019: a Create PDF with no answer is retried with the same command_id', async () => {
    const { world } = await openInvoice();
    world.server.commandNetworkFailures['invoice.renderPdf'] = 1;
    await userEvent.click(await screen.findByRole('button', { name: 'Create PDF' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('it will not be done twice');
    await userEvent.click(button('Create PDF'));
    await screen.findByText('The PDF is being made.');
    const attempts = sent(world, 'invoice.renderPdf');
    expect(attempts).toHaveLength(2);
    expect(attempts[1]?.command_id).toBe(attempts[0]?.command_id);
  });

  it('RF-043 RF-054: offline, no figures and Create PDF is disabled with its reason', async () => {
    stubOnline(false);
    await openInvoice({ connected: false });
    expect(await screen.findByText('Money figures need a connection.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    expect(button('Create PDF')).toHaveAccessibleDescription(/connection/i);
  });

  it('RF-050: a draft the server does not have is the not-found page', async () => {
    await openInvoice({}, (made) => {
      Reflect.deleteProperty(made.server.getBodies, detailPath);
    });
    expect(await screen.findByRole('heading', { level: 1, name: "We can't find that." })).toBeInTheDocument();
  });

  it('RF-044: a failed read shows an error that can be retried', async () => {
    const { world } = await openInvoice({}, (made) => {
      made.server.getBodies[detailPath] = { nonsense: true };
    });
    const retry = await screen.findByRole('button', { name: /try again|retry/i });
    world.server.getBodies[detailPath] = detail();
    await userEvent.click(retry);
    expect(await screen.findByRole('table', { name: 'Lines' })).toBeInTheDocument();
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

const newDraft = () => screen.getByRole('button', { name: 'New draft invoice' });
const stillCreating = 'A draft is still being created. Wait for its answer.';

async function closedWhileCreating() {
  const world = await makeWorld();
  const release = hold(world);
  world.open(`/finance/customers/${acmeId}`);
  const dialog = await openDialog();
  await userEvent.click(await within(dialog).findByRole('checkbox'));
  await userEvent.click(create(dialog));
  await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
  return { world, release };
}

describe('a create that is still pending (RF-044)', () => {
  it('RF-044: no second draft can be started, and the answer is shown in the section', async () => {
    const { world, release } = await closedWhileCreating();
    expect(newDraft()).toHaveAttribute('aria-disabled', 'true');
    expect(newDraft()).toHaveAccessibleDescription(stillCreating);
    await waitFor(() => {
      expect(newDraft()).toHaveFocus();
    });
    expect(screen.queryByText('The last attempt got no answer. Check the drafts before you create another.')).toBeNull();
    await userEvent.click(newDraft());
    expect(screen.queryByRole('dialog')).toBeNull();
    release();
    expect(await screen.findByText('Draft INV-0042 created')).toBeInTheDocument();
    expect(newDraft()).not.toHaveAttribute('aria-disabled', 'true');
    expect(world.router?.state.location.pathname).toBe(`/finance/customers/${acmeId}`);
    expect(sent(world, 'invoice.createDraft')).toHaveLength(1);
  });

  it('RF-044: a refusal that arrives after the dialog was closed is shown in the section, not in the next dialog', async () => {
    const { world, release } = await closedWhileCreating();
    world.server.commandProblems['invoice.createDraft'] = { code: 'INVOICE_EMPTY', status: 409 };
    release();
    expect(await screen.findByText('The draft invoice was not created.')).toBeInTheDocument();
    expect(screen.getByText('It had no billed charge.')).toBeInTheDocument();
    const dialog = await openDialog();
    expect(within(dialog).queryByRole('alert')).toBeNull();
  });

  it('RF-044: after leaving the page and coming back it is still blocked, and the answer is shown', async () => {
    const { world, release } = await closedWhileCreating();
    await act(() => world.router?.navigate({ to: '/finance' }));
    await act(() => world.router?.navigate({ to: '/finance/customers/$customerId', params: { customerId: acmeId } }));
    await waitFor(() => {
      expect(newDraft()).toHaveAccessibleDescription(stillCreating);
    });
    release();
    expect(await screen.findByText('Draft INV-0042 created')).toBeInTheDocument();
  });
});

describe('statement payment question (RF-052)', () => {
  async function askedOnStatement() {
    const world = await makeWorld();
    const release = hold(world);
    world.open(`/finance/customers/${acmeId}`);
    const record = () => screen.getByRole('button', { name: 'Record payment' });
    await screen.findByRole('button', { name: 'Record payment' });
    await waitFor(() => {
      expect(record()).not.toHaveAttribute('aria-disabled', 'true');
    });
    await userEvent.click(record());
    const dialog = await screen.findByRole('dialog', { name: 'Record payment' });
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'UPI reference' }), '412345678901');
    await userEvent.click(within(dialog).getByRole('button', { name: /Record ₹41,000/ }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await userEvent.click(record());
    await screen.findByRole('dialog', { name: 'Was this already recorded?' });
    return { world, release };
  }

  it('RF-052: an answer to the attempt closes the question and says what happened', async () => {
    const { release } = await askedOnStatement();
    release();
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.getByText('Payment recorded')).toBeInTheDocument();
  });

  it.each(['cancelled', 'left and opened again'] as const)('RF-052: an answer that comes after the question was %s is still said, and the figures are read again', async (how) => {
    const { world, release } = await askedOnStatement();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    if (how !== 'cancelled') {
      await act(() => world.router?.navigate({ to: '/finance' }));
      await act(() => world.router?.navigate({ to: '/finance/customers/$customerId', params: { customerId: acmeId } }));
    }
    expect(await screen.findByText('The previous entry is still being sent. Wait for its answer.')).toBeInTheDocument();
    await screen.findByRole('table', { name: 'Entries' });
    const reads = () => world.requests.filter((request) => request.path.includes('balance')).length;
    const before = reads();
    release();
    expect(await screen.findByText('Payment recorded')).toBeInTheDocument();
    await waitFor(() => {
      expect(reads()).toBeGreaterThan(before);
    });
  });
});

describe('focus and retry (RF-S10)', () => {
  it('RF-044: closing the draft dialog returns the focus to New draft invoice', async () => {
    const { panel } = await openRental();
    await openDialog(panel);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => {
      expect(within(panel).getByRole('button', { name: 'New draft invoice' })).toHaveFocus();
    });
  });

  it('RF-054: a draft page the server cannot be reached for offers a retry', async () => {
    const { world } = await openInvoice({}, (made) => {
      made.server.unreachablePaths.add(detailPath);
    });
    const retry = await screen.findByRole('button', { name: /try again|retry/i });
    world.server.unreachablePaths.clear();
    await userEvent.click(retry);
    expect(await screen.findByRole('table', { name: 'Lines' })).toBeInTheDocument();
  });

  it('RF-054: a drafts list the server cannot be reached for offers a retry', async () => {
    const world = await makeWorld();
    world.server.unreachablePaths.add(customerDraftsPath);
    world.open(`/finance/customers/${acmeId}`);
    const retry = await screen.findByRole('button', { name: /try again|retry/i });
    world.server.unreachablePaths.clear();
    await userEvent.click(retry);
    expect(await screen.findByText('No drafts yet.')).toBeInTheDocument();
  });

  it('RF-054: a draft dialog whose charges cannot be reached offers a retry', async () => {
    const world = await makeWorld();
    world.server.unreachablePaths.add(wholeLedgerPath);
    world.open(`/finance/customers/${acmeId}`);
    const dialog = await openDialog();
    const retry = await within(dialog).findByRole('button', { name: /try again|retry/i });
    world.server.unreachablePaths.clear();
    await userEvent.click(retry);
    expect(await within(dialog).findByRole('checkbox')).toBeInTheDocument();
  });
});

describe('a proposal left on a cancelled rental (RF-044)', () => {
  it('RF-044 RF-055: it is listed as not billable, not as an estimate', async () => {
    const { panel } = await openRental({}, (made) => {
      made.server.getBodies[moneyPath] = { ...rentalMoney, estimated: [] };
    });
    const dialog = await openDialog(panel);
    const row = within(dialog).getByText(/^Service/).closest('li');
    expect(row).toHaveTextContent('Rental cancelled: this proposal cannot be billed');
    expect(row).not.toHaveTextContent('Estimated');
    expect(dialog).not.toHaveTextContent(/estimated charge/);
  });
});

describe('a late answer about a draft (RF-044)', () => {
  it('RF-044 CMD-010: a refusal because an earlier attempt was sent never says the draft was not created', async () => {
    const { world, release } = await closedWhileCreating();
    world.server.commandProblems['invoice.createDraft'] = { code: 'IDEMPOTENCY_KEY_REUSED', status: 422 };
    release();
    expect(await screen.findByText('An earlier attempt was already sent and may have created a draft. Check the drafts before you create another.')).toBeInTheDocument();
    expect(screen.queryByText(/Close this|was not created/)).toBeNull();
  });

  it('RF-043 RF-044: with no answer, the drafts are read again', async () => {
    const { world, release } = await closedWhileCreating();
    await screen.findByText('No drafts yet.');
    const before = reads(world, customerDraftsPath);
    world.server.commandNetworkFailures['invoice.createDraft'] = 1;
    release();
    expect(await screen.findByText('The last attempt got no answer. Check the drafts before you create another.')).toBeInTheDocument();
    await waitFor(() => {
      expect(reads(world, customerDraftsPath)).toBeGreaterThan(before);
    });
    expect(screen.queryByText(/No answer from the server/)).toBeNull();
  });
});

describe('a draft sent again and refused as a whole request (RF-044, CMD-008, CMD-010)', () => {
  const refused = 'This try was not accepted. The earlier attempt got no answer and may have created a draft. Check the drafts before you create another.';
  const checkList = 'The last attempt got no answer. Check the drafts before you create another.';

  async function unanswered() {
    const world = await makeWorld();
    world.server.commandNetworkFailures['invoice.createDraft'] = 1;
    world.open(`/finance/customers/${acmeId}`);
    const dialog = await openDialog();
    await userEvent.click(await within(dialog).findByRole('checkbox'));
    await userEvent.click(create(dialog));
    await within(dialog).findByRole('alert');
    world.server.commandRefusals['invoice.createDraft'] = 403;
    return { world, dialog };
  }

  it('RF-044 CMD-010: the dialog asks to check the drafts, and the next send keeps the id', async () => {
    const { world, dialog } = await unanswered();
    await userEvent.click(create(dialog));
    expect(await within(dialog).findByText(refused)).toBeInTheDocument();
    delete world.server.commandRefusals['invoice.createDraft'];
    await userEvent.click(create(dialog));
    await waitFor(() => {
      expect(sent(world, 'invoice.createDraft')).toHaveLength(3);
    });
    expect(new Set(sent(world, 'invoice.createDraft').map((command) => command.command_id)).size).toBe(1);
  });

  it('RF-044 CMD-010: after the dialog was closed, nothing says the draft was not created', async () => {
    const { world, dialog } = await unanswered();
    const release = hold(world);
    await userEvent.click(create(dialog));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    release();
    expect(await screen.findByText(checkList)).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/was not created/);
  });
});

describe('Create PDF sent again and refused as a whole request (RF-047, CMD-008, CMD-010)', () => {
  const noAnswer = 'No answer from the server, so the PDF may already be on its way. Try Create PDF again: it will not be done twice.';
  const refused = 'This try was not accepted. The earlier request got no answer, so the PDF may still be on its way. Try Create PDF again.';

  it('RF-047 CMD-010: speaks of the PDF, not of a draft, and keeps one id until it is answered', async () => {
    const { world } = await openInvoice({}, (prepared) => {
      prepared.server.commandNetworkFailures['invoice.renderPdf'] = 1;
    });
    const createPdf = await screen.findByRole('button', { name: 'Create PDF' });
    await userEvent.click(createPdf);
    expect(await screen.findByText(noAnswer)).toHaveAttribute('role', 'alert');
    world.server.commandRefusals['invoice.renderPdf'] = 403;
    await userEvent.click(createPdf);
    expect(await screen.findByText(refused)).toHaveAttribute('role', 'alert');
    delete world.server.commandRefusals['invoice.renderPdf'];
    await userEvent.click(createPdf);
    expect(await screen.findByText('The PDF is being made.')).toBeInTheDocument();
    expect(screen.queryByText(refused)).toBeNull();
    expect(sent(world, 'invoice.renderPdf')).toHaveLength(3);
    expect(new Set(sent(world, 'invoice.renderPdf').map((command) => command.command_id)).size).toBe(1);
  });

  it('RF-044 CMD-008: a refused repeat of Create draft reads the figures again', async () => {
    const world = await makeWorld();
    world.server.commandNetworkFailures['invoice.createDraft'] = 1;
    world.open(`/finance/customers/${acmeId}`);
    const dialog = await openDialog();
    await userEvent.click(await within(dialog).findByRole('checkbox'));
    await userEvent.click(create(dialog));
    await within(dialog).findByRole('alert');
    world.server.commandRefusals['invoice.createDraft'] = 403;
    const seen = reads(world, wholeLedgerPath);
    await userEvent.click(create(dialog));
    await waitFor(() => {
      expect(reads(world, wholeLedgerPath)).toBeGreaterThan(seen);
    });
  });
});
