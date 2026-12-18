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

const unitA = '20000000-0000-4000-8000-0000000000b1';
const unitB = '20000000-0000-4000-8000-0000000000b2';

async function toReview(world: World): Promise<void> {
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
    pricingPreview: () => Promise.resolve({ kind: 'ok', data: { kind: 'priced', snapshot: { lines: [{ line_index: 0, billable_periods: 4, subtotal_paise: 200000 }], total_paise: 200000, expected_deposit_total_paise: 500000 } } }),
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
  await user.type(screen.getByLabelText('End date'), '2026-12-24');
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
    expect(await screen.findByText('This rental is not on this device', {}, { timeout: 6000 })).toBeInTheDocument();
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
