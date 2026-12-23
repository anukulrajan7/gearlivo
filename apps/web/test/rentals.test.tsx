import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Row, SubmitOutcome } from '@gearlivo/sdk';
import { modelId, modelRow } from './catalog-seed.ts';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

const rentalId = '30000000-0000-4000-8000-0000000000a1';
const lineId = '40000000-0000-4000-8000-0000000000a1';
const assetId = '20000000-0000-4000-8000-0000000000a1';
const recipientId = '80000000-0000-4000-8000-0000000000a1';
const customerId = '50000000-0000-4000-8000-0000000000a1';

function rentalRow(status: string, extra: Row = {}): Row {
  return {
    id: rentalId,
    status,
    rate_basis: 'daily',
    start_on: '2026-12-20',
    end_on: '2026-12-24',
    customer_id: customerId,
    row_version: 1,
    created_at: '2026-12-17T09:00:00.000Z',
    updated_at: '2026-12-17T09:00:00.000Z',
    customer_name: 'Sharma Traders',
    line_count: 1,
    ...extra,
  };
}

function lineRow(extra: Row = {}): Row {
  return {
    id: lineId,
    rental_id: rentalId,
    asset_id: assetId,
    recipient_id: 'r1',
    status: 'reserved',
    start_on: '2026-12-20',
    end_on: '2026-12-24',
    dispatched_at: null,
    returned_at: null,
    rate_basis: 'daily',
    rate_paise: 50000,
    expected_deposit_paise: 500000,
    business_id: 'GL-000007',
    serial: 'SER-7',
    asset_state: 'available',
    make: 'Dell',
    model_name: 'Latitude 5440',
    recipient_name: 'Asha Verma',
    reservation_id: 'rs1',
    reservation_status: 'held',
    ...extra,
  };
}

function seedRentals(world: World, rentals: Row[], lines: Row[] = [lineRow()]): void {
  world.adapter.onQuery(/FROM rental r LEFT JOIN customer c ON c\.id = r\.customer_id WHERE r\.id = \?/, (_sql, params) => rentals.filter((row) => row['id'] === params[0]));
  world.adapter.onQuery(/FROM rental r LEFT JOIN customer c/, () => rentals);
  world.adapter.onQuery(/FROM rental_line l/, () => lines);
  world.adapter.onQuery(/FROM model m/, () => [modelRow(modelId, 'laptop', 'Dell', 'Latitude 5440')]);
}

function spySubmit(world: World, answer: (type: string) => SubmitOutcome) {
  const spy = vi.fn((type: string, _payload?: unknown) => Promise.resolve(answer(type)));
  Object.assign(world.sdk.commands, { submit: spy });
  return spy;
}

function rejected(code: string, extensions: Record<string, unknown> = {}, status = 409): SubmitOutcome {
  return { kind: 'rejected', commandId: 'c1', problem: { type: 'about:blank', title: code, status, detail: code, instance: '/v1/commands/batch', code, request_id: 'r', extensions } } as unknown as SubmitOutcome;
}

async function openAs(path: string, options: WorldOptions = {}) {
  const world = await createWorld(options);
  return { world, open: () => world.open(path) };
}

describe('rentals list (GP-S01)', () => {
  it('GP-S01: lists rentals with customer, dates and status, and links to the detail', async () => {
    const { world, open } = await openAs('/rentals');
    seedRentals(world, [rentalRow('reserved')]);
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Rentals' })).toBeInTheDocument();
    const link = await screen.findByRole('link', { name: /Sharma Traders|R-30000000/ });
    expect(link.getAttribute('href')).toContain(rentalId);
    expect(screen.getByRole('link', { name: 'New rental' })).toHaveAttribute('href', '/rentals/new');
  });

  it('GP-S01: with no rentals it shows the empty state', async () => {
    const { world, open } = await openAs('/rentals');
    seedRentals(world, []);
    open();
    expect(await screen.findByText('No rentals yet')).toBeInTheDocument();
  });

  it('GP-S01: the warehouse can read the list but gets no New rental button', async () => {
    const { world, open } = await openAs('/rentals', { role: 'warehouse' });
    seedRentals(world, [rentalRow('reserved')]);
    open();
    await screen.findByRole('heading', { level: 1, name: 'Rentals' });
    expect(screen.queryByRole('link', { name: 'New rental' })).toBeNull();
  });

  it('GP-S01: the list has no axe violations', async () => {
    const { world, open } = await openAs('/rentals');
    seedRentals(world, [rentalRow('reserved')]);
    const view = open();
    await screen.findByRole('heading', { level: 1, name: 'Rentals' });
    expect(await axeViolations(view.container)).toEqual([]);
  });
});

describe('new rental wizard (GP-S02, GP-S03)', () => {
  it('GP-S02: Next on the first step without a customer shows the error and stays on the step', async () => {
    const { world, open } = await openAs('/rentals/new');
    world.adapter.onQuery(/FROM customer c/, () => [{ id: customerId, legal_name: 'Sharma Traders' }]);
    open();
    await screen.findByRole('heading', { level: 1, name: 'New rental' });
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Pick a customer to continue')).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Steps' })).toHaveTextContent('Step 1 of 5');
  });

  it('GP-S02: the warehouse gets the permission-denied page', async () => {
    const { open } = await openAs('/rentals/new', { role: 'warehouse' });
    open();
    expect(await screen.findByRole('heading', { level: 1, name: /permission|allowed|access/i })).toBeInTheDocument();
  });
});

const shownHash = 'a'.repeat(64);
const unitA = '20000000-0000-4000-8000-0000000000b1';
const unitB = '20000000-0000-4000-8000-0000000000b2';

async function toReview(world: World, endOn = '2026-12-24'): Promise<void> {
  const user = userEvent.setup();
  world.adapter.onQuery(/FROM customer c/, () => [{ id: customerId, legal_name: 'Sharma Traders' }]);
  world.adapter.onQuery(/FROM recipient rc/, () => [{ id: recipientId, display_name: 'Asha Verma' }]);
  world.adapter.onQuery(/FROM model m/, () => [modelRow(modelId, 'laptop', 'Dell', 'Latitude 5440')]);
  world.adapter.onQuery(/FROM asset_unit a WHERE a\.model_id/, () => [
    { id: unitA, business_id: 'GL-000011', serial: 'S1', state: 'available', condition_grade: 'A' },
    { id: unitB, business_id: 'GL-000012', serial: 'S2', state: 'available', condition_grade: 'A' },
  ]);
  world.adapter.onQuery(/FROM reservation rs/, () => []);
  Object.assign(world.sdk.reads, {
    pricingPreview: () => Promise.resolve({ kind: 'ok', data: { kind: 'priced', snapshot: { lines: [{ line_index: 0, billable_periods: 4, subtotal_paise: 200000 }], total_paise: 200000, expected_deposit_total_paise: 500000, preview_hash: shownHash } } }),
  });
  world.open('/rentals/new');
  await user.click(await screen.findByRole('combobox', { name: /Customer/ }));
  await user.click(await screen.findByRole('option', { name: 'Sharma Traders' }));
  await user.click(await screen.findByRole('combobox', { name: /Who receives/ }));
  await user.click(await screen.findByRole('option', { name: 'Asha Verma' }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await user.click(await screen.findByRole('combobox', { name: /Laptop model/ }));
  await user.click(await screen.findByRole('option', { name: /Latitude 5440/ }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await user.type(await screen.findByLabelText('Start date'), '2026-12-20');
  await user.type(screen.getByLabelText('End date'), endOn);
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
}

describe('reserve step (GP-S03, GP-069)', () => {
  it('GP-S03: a RESERVATION_CONFLICT shows the panel and picking an alternative swaps the unit and reserves again', async () => {
    const world = await createWorld();
    let reserves = 0;
    const spy = spySubmit(world, (type) => {
      if (type === 'rental.createDraft') return { kind: 'committed', commandId: 'c1', result: { rental_id: rentalId, line_ids: [lineId], preview: { preview_hash: 'a'.repeat(64) } } } as unknown as SubmitOutcome;
      reserves += 1;
      if (reserves === 1) {
        return rejected('RESERVATION_CONFLICT', { conflicts: [{ line_id: lineId, asset_id: unitA, business_id: 'GL-000011', conflicting_rental_id: '30000000-0000-4000-8000-0000000000ff', conflicting_start_on: '2026-12-22', conflicting_end_on: '2026-12-26', alternatives: [{ asset_id: unitB, business_id: 'GL-000012' }] }] });
      }
      return { kind: 'committed', commandId: 'c3', result: {} };
    });
    await toReview(world);
    await userEvent.click(await screen.findByRole('button', { name: /^Reserve/ }));
    expect((await screen.findAllByText(/GL-000011/)).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /^Reserve/ })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(screen.getByRole('button', { name: /GL-000012/ }));
    await waitFor(() => { expect(screen.queryByText(/R-30000000/)).toBeNull(); });
    await userEvent.click(await screen.findByRole('button', { name: /^Reserve/ }));
    await waitFor(() => { expect(spy.mock.calls.filter((call) => call[0] === 'rental.createDraft')).toHaveLength(2); });
    await waitFor(() => { expect(spy.mock.calls.filter((call) => call[0] === 'rental.cancel')).toHaveLength(1); });
    expect(spy.mock.calls.find((call) => call[0] === 'rental.cancel')?.[1]).toEqual({ rental_id: rentalId });
    const second = spy.mock.calls.filter((call) => call[0] === 'rental.createDraft')[1]?.[1] as { lines: { asset_id: string }[] };
    expect(second.lines.map((line) => line.asset_id)).toEqual([unitB]);
  });

  it('GP-S03: PRICE_CHANGED tells the user the price changed and nothing is reserved', async () => {
    const world = await createWorld();
    spySubmit(world, (type) => (type === 'rental.createDraft' ? ({ kind: 'committed', commandId: 'c1', result: { rental_id: rentalId, line_ids: [lineId], preview: { preview_hash: 'a'.repeat(64) } } } as unknown as SubmitOutcome) : rejected('PRICE_CHANGED', { delta_paise: 5000 })));
    await toReview(world);
    await userEvent.click(await screen.findByRole('button', { name: /^Reserve/ }));
    await waitFor(() => { expect(document.body.textContent).toContain('Nothing was reserved'); });
  });
});

function sent(world: World, type: string): { command_id: string; payload: Record<string, unknown> }[] {
  return world.requests
    .filter((request) => request.path === '/v1/commands/batch')
    .flatMap((request) => (request.body as { commands: { type: string; command_id: string; payload: Record<string, unknown> }[] }).commands)
    .filter((command) => command.type === type);
}

function drafted(hash: string, totalPaise: number): SubmitOutcome {
  return { kind: 'committed', commandId: 'c1', result: { rental_id: rentalId, line_ids: [lineId], preview: { preview_hash: hash, total_paise: totalPaise } } } as unknown as SubmitOutcome;
}

describe('dates (GP-S02)', () => {
  it('GP-S02: a one-day rental (end on the start date) goes through to the review', async () => {
    const world = await createWorld();
    await toReview(world, '2026-12-20');
    expect(await screen.findByRole('button', { name: /^Reserve/ })).toBeInTheDocument();
    expect(screen.queryByText('The end date must be after the start date')).toBeNull();
  });
});

describe('reserve with the shown price (GP-056, GP-069)', () => {
  it('GP-056: a draft priced differently from the preview on screen reserves nothing, shows old and new totals and asks again', async () => {
    const world = await createWorld();
    const spy = spySubmit(world, (type) => (type === 'rental.createDraft' ? drafted('b'.repeat(64), 210000) : { kind: 'committed', commandId: 'c2', result: {} }));
    let previews = 0;
    await toReview(world);
    const preview = world.sdk.reads.pricingPreview.bind(world.sdk.reads);
    Object.assign(world.sdk.reads, { pricingPreview: (input: Parameters<typeof preview>[0]) => { previews += 1; return preview(input); } });
    await userEvent.click(await screen.findByRole('button', { name: /^Reserve/ }));
    const panel = await screen.findByText(/The price changed since you built this draft/);
    expect(panel.closest('[data-price-changed]')).toHaveTextContent(/2,000\.00/);
    expect(panel.closest('[data-price-changed]')).toHaveTextContent(/2,100\.00/);
    expect(spy.mock.calls.filter((call) => call[0] === 'rental.reserve')).toHaveLength(0);
    await waitFor(() => { expect(previews).toBeGreaterThan(0); });
  });

  it('GP-056: when the draft has the hash the user saw, reserve is sent with that hash and nothing is cancelled', async () => {
    const world = await createWorld();
    const spy = spySubmit(world, (type) => (type === 'rental.createDraft' ? drafted(shownHash, 200000) : { kind: 'committed', commandId: 'c2', result: {} }));
    await toReview(world);
    await userEvent.click(await screen.findByRole('button', { name: /^Reserve/ }));
    await waitFor(() => { expect(spy.mock.calls.filter((call) => call[0] === 'rental.reserve')).toHaveLength(1); });
    expect(spy.mock.calls.find((call) => call[0] === 'rental.reserve')?.[1]).toEqual({ rental_id: rentalId, preview_hash: shownHash });
    expect(spy.mock.calls.filter((call) => call[0] === 'rental.cancel')).toHaveLength(0);
  });

  it('CMD-010: a reserve that got no answer is retried with the same command_id and payload', async () => {
    const world = await createWorld();
    world.server.commandResults['rental.createDraft'] = { rental_id: rentalId, line_ids: [lineId], preview: { preview_hash: shownHash, total_paise: 200000 } };
    world.server.commandNetworkFailures['rental.reserve'] = 1;
    await toReview(world);
    await userEvent.click(await screen.findByRole('button', { name: /^Reserve/ }));
    await waitFor(() => { expect(sent(world, 'rental.reserve')).toHaveLength(1); });
    await userEvent.click(await screen.findByRole('button', { name: /^Reserve/ }));
    await waitFor(() => { expect(sent(world, 'rental.reserve')).toHaveLength(2); });
    const [first, second] = sent(world, 'rental.reserve');
    expect(second?.command_id).toBe(first?.command_id);
    expect(second?.payload).toEqual(first?.payload);
    expect(sent(world, 'rental.createDraft')).toHaveLength(1);
  });

  it('GP-S02: after the reserve commits, leaving for the rental page opens no "leave without reserving" dialog', async () => {
    const world = await createWorld();
    seedRentals(world, [rentalRow('reserved')]);
    world.server.commandResults['rental.createDraft'] = { rental_id: rentalId, line_ids: [lineId], preview: { preview_hash: shownHash, total_paise: 200000 } };
    await toReview(world);
    await userEvent.click(await screen.findByRole('button', { name: /^Reserve/ }));
    expect(await screen.findByRole('heading', { level: 1, name: /^R-30000000/ })).toBeInTheDocument();
    expect(screen.queryByText('Leave without reserving?')).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('rental detail (GP-S05)', () => {
  it('GP-S05: shows the lines, hides the deposit card from the warehouse and offers no cancel', async () => {
    const { world, open } = await openAs(`/rentals/${rentalId}`, { role: 'warehouse' });
    seedRentals(world, [rentalRow('reserved')]);
    open();
    expect(await screen.findByRole('heading', { level: 1, name: /^R-30000000/ })).toBeInTheDocument();
    expect(await screen.findByText('GL-000007')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Deposit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel rental' })).toBeNull();
  });

  it('GP-S05: an unknown rental reads not found after the grace period', async () => {
    const { world, open } = await openAs(`/rentals/${rentalId}`);
    seedRentals(world, []);
    open();
    expect(await screen.findByText('This rental is not on this device', {}, { timeout: 12_000 })).toBeInTheDocument();
  });

  it('GP-S05: cancel with approval required shows the pending banner; the solo owner approves with a reason', async () => {
    const { world, open } = await openAs(`/rentals/${rentalId}`);
    seedRentals(world, [rentalRow('reserved')]);
    const calls: { type: string; payload: Record<string, unknown> }[] = [];
    let approvals = 0;
    const spy = spySubmit(world, (type) => {
      if (type === 'rental.cancel') return rejected('APPROVAL_REQUIRED', { proposal_id: '60000000-0000-4000-8000-0000000000a1', rental_id: rentalId });
      approvals += 1;
      return approvals === 1 ? rejected('FORBIDDEN', { solo_eligible: true }, 403) : { kind: 'committed', commandId: 'c2' };
    });
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel rental' }));
    const confirm = await screen.findByRole('alertdialog');
    await userEvent.click(within(confirm).getByRole('button', { name: /Cancel rental|Yes/ }));
    expect(await screen.findByText(/waiting for a second approver|needs approval/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Approve cancellation' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Reason/), 'Customer called to cancel the booking');
    await userEvent.click(within(dialog).getByRole('checkbox'));
    await userEvent.click(within(dialog).getByRole('button', { name: /Approve|Submit/ }));
    await waitFor(() => { expect(spy.mock.calls.map((call) => call[0])).toEqual(['rental.cancel', 'rental.cancel.approve', 'rental.cancel.approve']); });
    calls.push(...spy.mock.calls.map((call) => ({ type: call[0], payload: call[1] as Record<string, unknown> })));
    expect(calls[2]?.payload['soloApproval']).toEqual({ reason: 'Customer called to cancel the booking', confirmed: true });
  });

  it('GP-S05: the operations user holds finance.read at rental level and sees the deposit card', async () => {
    const { world, open } = await openAs(`/rentals/${rentalId}`, { role: 'operations' });
    seedRentals(world, [rentalRow('reserved')]);
    open();
    expect(await screen.findByRole('region', { name: 'Deposit' })).toBeInTheDocument();
  });

  it('GP-007: after a reload a cancellation that is still waiting for approval shows as pending', async () => {
    const { world, open } = await openAs(`/rentals/${rentalId}`);
    seedRentals(world, [rentalRow('reserved')]);
    Object.assign(world.sdk.reads, { rentalCancellation: () => Promise.resolve({ kind: 'ok', data: { rental_id: rentalId, pending_proposal_id: '60000000-0000-4000-8000-0000000000a1' } }) });
    open();
    expect(await screen.findByText('Cancellation waiting for approval')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve cancellation' })).toBeInTheDocument();
  });

  it('GP-007: with no proposal waiting there is no pending notice', async () => {
    const { world, open } = await openAs(`/rentals/${rentalId}`);
    seedRentals(world, [rentalRow('reserved')]);
    Object.assign(world.sdk.reads, { rentalCancellation: () => Promise.resolve({ kind: 'ok', data: { rental_id: rentalId, pending_proposal_id: null } }) });
    open();
    await screen.findByRole('button', { name: 'Cancel rental' });
    expect(screen.queryByText('Cancellation waiting for approval')).toBeNull();
  });

  it('GP-031: a deduction ID that is not a valid UUID shows on its own field and sends nothing', async () => {
    const { world, open } = await openAs(`/rentals/${rentalId}`);
    seedRentals(world, [rentalRow('reserved')]);
    Object.assign(world.sdk.reads, { rentalDeposit: () => Promise.resolve({ kind: 'ok', data: { rental_id: rentalId, lines: [{ rental_line_id: lineId, held_paise: 500000, released_paise: 0, adjusted_paise: 0, remaining_paise: 500000, pending_adjustment_paise: 0 }] } }) });
    const spy = spySubmit(world, () => ({ kind: 'committed', commandId: 'x' }));
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Propose deduction' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText(/Amount/), '100');
    await userEvent.type(within(dialog).getByLabelText('Reason'), 'Scratched lid');
    await userEvent.type(within(dialog).getByLabelText(/ID of the discrepancy/), '11111111-1111-1111-1111-111111111111');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Propose deduction' }));
    expect(await within(dialog).findByText('Paste the ID of the discrepancy or finding')).toBeInTheDocument();
    expect(within(dialog).queryByText('Check the highlighted fields and try again.')).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });

  it('GP-S11: a deposit action offline shows the needs-connection reason and sends nothing', async () => {
    const { world, open } = await openAs(`/rentals/${rentalId}`, { connected: false });
    seedRentals(world, [rentalRow('reserved')]);
    const spy = spySubmit(world, () => ({ kind: 'committed', commandId: 'x' }));
    open();
    const record = await screen.findByRole('button', { name: 'Record deposit' });
    expect(record).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(record);
    expect(spy).not.toHaveBeenCalled();
  });
});

describe('rates screen (RF-063)', () => {
  const policy = { policy_id: '70000000-0000-4000-8000-0000000000a1', model_id: modelId, rate_basis: 'daily', rate_paise: 50000, expected_deposit_paise: 500000, late_fee_bp: 0, effective_from: '2026-12-01', effective_to: null, version: 1 };

  it('RF-063: the owner sees the policies and the Change rate action', async () => {
    const { world, open } = await openAs('/settings/rates');
    seedRentals(world, []);
    Object.assign(world.sdk.reads, { pricePolicies: () => Promise.resolve({ kind: 'ok', data: { items: [policy] } }) });
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Rates and deposits' })).toBeInTheDocument();
    expect(await screen.findByText('Dell Latitude 5440')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Change rate/ })).toBeInTheDocument();
  });

  it('RF-065, WSP-064: the owner sees the switch off by default; turning it on sends org.settings.update with only that setting', async () => {
    const { world, open } = await openAs('/settings/rates');
    seedRentals(world, []);
    world.adapter.onQuery(/operations_can_set_rates/, () => [{ operations_can_set_rates: 0 }]);
    Object.assign(world.sdk.reads, { pricePolicies: () => Promise.resolve({ kind: 'ok', data: { items: [] } }) });
    open();
    const toggle = await screen.findByRole('switch', { name: 'Operations can set rates' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText('Only owners set rates')).toBeInTheDocument();
    await userEvent.click(toggle);
    await waitFor(() => { expect(sent(world, 'org.settings.update')).toHaveLength(1); });
    expect(sent(world, 'org.settings.update')[0]?.payload).toEqual({ operationsCanSetRates: true });
    expect(await screen.findByText(/Settings saved/)).toBeInTheDocument();
  });

  it('RF-065, WSP-065: operations with the setting on sees the rates with Add rate and no switch', async () => {
    const { world, open } = await openAs('/settings/rates', { role: 'operations' });
    seedRentals(world, []);
    world.adapter.onQuery(/operations_can_set_rates/, () => [{ operations_can_set_rates: 1 }]);
    Object.assign(world.sdk.reads, { pricePolicies: () => Promise.resolve({ kind: 'ok', data: { items: [policy] } }) });
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Rates and deposits' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Add rate' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Change rate/ })).toBeInTheDocument();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('RF-065, WSP-065: operations with the setting off gets the permission-denied page', async () => {
    const { world, open } = await openAs('/settings/rates', { role: 'operations' });
    seedRentals(world, []);
    world.adapter.onQuery(/operations_can_set_rates/, () => [{ operations_can_set_rates: 0 }]);
    open();
    expect(await screen.findByRole('heading', { level: 1, name: /permission|allowed|access/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add rate' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Rates and deposits' })).toBeNull();
  });

  it('RF-065: the warehouse stays denied with the setting on', async () => {
    const { world, open } = await openAs('/settings/rates', { role: 'warehouse' });
    world.adapter.onQuery(/operations_can_set_rates/, () => [{ operations_can_set_rates: 1 }]);
    open();
    expect(await screen.findByRole('heading', { level: 1, name: /permission|allowed|access/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add rate' })).toBeNull();
  });

  it('CMD-010: a rate that got no answer is retried with the same command_id and payload', async () => {
    const { world, open } = await openAs('/settings/rates');
    seedRentals(world, []);
    world.adapter.onQuery(/operations_can_set_rates/, () => [{ operations_can_set_rates: 0 }]);
    Object.assign(world.sdk.reads, { pricePolicies: () => Promise.resolve({ kind: 'ok', data: { items: [] } }) });
    world.server.commandNetworkFailures['pricePolicy.create'] = 1;
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Add rate' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(within(dialog).getByRole('combobox', { name: /Model/ }));
    await userEvent.click(await screen.findByRole('option', { name: /Latitude 5440/ }));
    await userEvent.type(within(dialog).getByLabelText(/^Rate \(/), '500');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save rate' }));
    await waitFor(() => { expect(sent(world, 'pricePolicy.create')).toHaveLength(1); });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save rate' }));
    await waitFor(() => { expect(sent(world, 'pricePolicy.create')).toHaveLength(2); });
    const [first, second] = sent(world, 'pricePolicy.create');
    expect(second?.command_id).toBe(first?.command_id);
    expect(second?.payload).toEqual(first?.payload);
  });

  it('RF-063: the warehouse gets the permission-denied page', async () => {
    const { open } = await openAs('/settings/rates', { role: 'warehouse' });
    open();
    expect(screen.queryByRole('button', { name: 'Add rate' })).toBeNull();
    await waitFor(() => { expect(screen.queryByRole('heading', { level: 1, name: 'Rates and deposits' })).toBeNull(); });
  });

  it('RF-063: an empty list shows the empty state with Add rate', async () => {
    const { world, open } = await openAs('/settings/rates');
    seedRentals(world, []);
    Object.assign(world.sdk.reads, { pricePolicies: () => Promise.resolve({ kind: 'ok', data: { items: [] } }) });
    open();
    expect(await screen.findByRole('button', { name: 'Add rate' })).toBeInTheDocument();
    expect(await screen.findByText('No rates yet')).toBeInTheDocument();
  });
});

describe('new rental: a repeat refused as a whole request (GP-056, CMD-008, CMD-010)', () => {
  const refused = 'This try was refused, but your earlier try may have gone through. Try again without changing anything, or check first and then start again.';

  async function throughRefusal(type: 'rental.createDraft' | 'rental.reserve'): Promise<World> {
    const world = await createWorld();
    seedRentals(world, [rentalRow('reserved')]);
    world.server.commandResults['rental.createDraft'] = { rental_id: rentalId, line_ids: [lineId], preview: { preview_hash: shownHash, total_paise: 200000 } };
    world.server.commandNetworkFailures[type] = 1;
    await toReview(world);
    const reserve = () => screen.findByRole('button', { name: /^Reserve/ });
    await userEvent.click(await reserve());
    await screen.findByRole('alert');
    world.server.commandRefusals[type] = 403;
    await userEvent.click(await reserve());
    expect(await screen.findByText(refused)).toHaveAttribute('role', 'alert');
    Reflect.deleteProperty(world.server.commandRefusals, type);
    await userEvent.click(await reserve());
    expect(await screen.findByRole('heading', { level: 1, name: /^R-30000000/ })).toBeInTheDocument();
    return world;
  }

  it('CMD-008 CMD-010: the draft is repeated under one id until it is answered', async () => {
    const world = await throughRefusal('rental.createDraft');
    expect(sent(world, 'rental.createDraft')).toHaveLength(3);
    expect(new Set(sent(world, 'rental.createDraft').map((command) => command.command_id)).size).toBe(1);
  });

  it('CMD-008 CMD-010: the reserve is repeated under one id, and no second draft is made', async () => {
    const world = await throughRefusal('rental.reserve');
    expect(sent(world, 'rental.reserve')).toHaveLength(3);
    expect(new Set(sent(world, 'rental.reserve').map((command) => command.command_id)).size).toBe(1);
    expect(sent(world, 'rental.createDraft')).toHaveLength(1);
  });
});
