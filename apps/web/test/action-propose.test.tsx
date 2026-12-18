import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionId, actionRow, colleagueId, lineOne, lineTwo, rentalId, seedActions, unitId } from './actions-seed.ts';
import { assetRow, seedCatalog } from './catalog-seed.ts';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

function sent(world: World): { type: string; payload: Record<string, unknown> }[] {
  return world.requests.filter((request) => request.path === '/v1/commands/batch').flatMap((request) => (request.body as { commands: { type: string; payload: Record<string, unknown> }[] }).commands);
}

const rental = { id: rentalId, status: 'reserved', rate_basis: 'day', start_on: '2026-12-18', end_on: '2026-12-20', customer_id: 'c1', row_version: 2, created_at: '2026-12-16T09:00:00.000Z', updated_at: '2026-12-16T09:00:00.000Z', customer_name: 'Acme Traders', line_count: 2 };
const rentalLine = (id: string, status: string, businessId: string) => ({ id, rental_id: rentalId, asset_id: `asset-${businessId}`, recipient_id: 'r1', status, start_on: '2026-12-18', end_on: '2026-12-20', dispatched_at: null, returned_at: null, business_id: businessId, serial: `S-${businessId}`, asset_state: 'available', model_name: 'Latitude 5440', recipient_name: 'Asha' });

async function openAsset(options: WorldOptions = {}, state = 'available') {
  const world = await createWorld(options);
  const actions = seedActions(world, {});
  seedCatalog(world, { assets: [assetRow(unitId, 'GL-000001', '7XK2M91', state)] });
  const view = world.open(`/actions/propose?assetId=${unitId}`);
  await screen.findByRole('heading', { level: 1, name: 'Propose an action' });
  return { world, view, actions };
}

async function openRental(lineStatus: string, options: WorldOptions = {}) {
  const world = await createWorld(options);
  seedActions(world, { rentals: [rental], rentalLines: [rentalLine(lineOne, lineStatus, 'GL-000001'), rentalLine(lineTwo, lineStatus, 'GL-000002')] });
  world.open(`/actions/propose?rentalId=${rentalId}`);
  await screen.findByRole('heading', { level: 1, name: 'Propose an action' });
  return world;
}

describe('propose an action (SA-S03)', () => {
  it('SA-017, SA-023: from an asset only an inspection is offered, with a required reason, and it is created as approved', async () => {
    const user = userEvent.setup();
    const { world, actions } = await openAsset();
    expect(await screen.findByText('Unit GL-000001')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Inspection/ })).toBeChecked();
    expect(screen.getByText('Will be created as approved.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Say why you are inspecting this unit.')).toBeInTheDocument();
    expect(sent(world)).toHaveLength(0);
    world.server.commandResults['action.propose'] = { action_id: actionId, state: 'approved', row_version: 1 };
    await user.click(screen.getByRole('combobox', { name: /Why inspect/ }));
    await user.click(await screen.findByRole('option', { name: 'Fault check' }));
    await user.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => {
      expect(sent(world)).toHaveLength(1);
    });
    expect(sent(world)[0]).toMatchObject({ type: 'action.propose', payload: { type: 'INSPECT', asset_id: unitId, reason_code: 'fault_check' } });
    expect(world.router?.state.location.pathname).toBe('/actions/propose');
    actions.detail.push(actionRow(actionId, 'INSPECT', 'approved'));
    world.adapter.upsertRow('smart_action', { id: actionId, row_version: 1 });
    await waitFor(() => {
      expect(world.router?.state.location.pathname).toBe(`/actions/${actionId}`);
    });
  });

  it('SA-017: a unit that is out, lost or retired takes no action and the page says so', async () => {
    await openAsset({}, 'out');
    expect(await screen.findByText('No action is available for this right now.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('SA-S03: from a reserved rental a delivery is offered with every reserved line ticked, and the lines are sent', async () => {
    const user = userEvent.setup();
    const world = await openRental('reserved');
    expect(await screen.findByRole('radio', { name: /Delivery/ })).toBeChecked();
    expect(screen.queryByRole('radio', { name: /Pickup/ })).toBeNull();
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    world.server.commandResults['action.propose'] = { action_id: actionId, state: 'approved', row_version: 1 };
    await user.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => {
      expect(sent(world)).toHaveLength(1);
    });
    expect(sent(world)[0]).toMatchObject({ payload: { type: 'DELIVER', rental_id: rentalId, rental_line_ids: [lineOne, lineTwo] } });
  });

  it('SA-S03: from a rental with units out, pickup and return are offered and a deselected line is not sent', async () => {
    const user = userEvent.setup();
    const world = await openRental('out');
    expect(await screen.findByRole('radio', { name: /Pickup/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Return/ })).toBeInTheDocument();
    await user.click(screen.getAllByRole('checkbox').at(1) ?? document.body);
    world.server.commandResults['action.propose'] = { action_id: actionId, state: 'approved', row_version: 1 };
    await user.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => {
      expect(sent(world)).toHaveLength(1);
    });
    expect(sent(world)[0]?.payload).toMatchObject({ type: 'COLLECT', rental_line_ids: [lineOne] });
  });

  it('SA-S03: an assignee without a due time is refused before anything is sent', async () => {
    const user = userEvent.setup();
    const world = await openRental('reserved');
    await user.click(await screen.findByRole('combobox', { name: /Assign now/ }));
    await user.click(await screen.findByRole('option', { name: /Arjun K/ }));
    await user.click(screen.getByRole('button', { name: 'Create' }));
    expect(await screen.findByText('Pick a due time when you pick a person.')).toBeInTheDocument();
    expect(sent(world)).toHaveLength(0);
    expect(colleagueId).toBeTruthy();
  });

  it('CMD-014: when the new row has not reached the replica in 8 seconds the page says it is syncing and links to the list', async () => {
    const user = userEvent.setup();
    const { world } = await openAsset();
    world.server.commandResults['action.propose'] = { action_id: actionId, state: 'approved', row_version: 1 };
    await user.click(await screen.findByRole('combobox', { name: /Why inspect/ }));
    await user.click(await screen.findByRole('option', { name: 'Fault check' }));
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      await user.click(screen.getByRole('button', { name: 'Create' }));
      await waitFor(() => {
        expect(sent(world)).toHaveLength(1);
      });
      expect(screen.queryByText('Saved. Waiting for it to sync.')).toBeNull();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(8000);
      });
      expect(await screen.findByText(/Saved. Waiting for it to sync./)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Open the actions list' })).toHaveAttribute('href', '/actions');
      expect(screen.getByRole('button', { name: 'Create' })).not.toHaveAttribute('aria-busy');
    } finally {
      vi.useRealTimers();
    }
  });

  it('SA-019: a duplicate open action says so and links to the one that exists', async () => {
    const user = userEvent.setup();
    const world = await openRental('reserved');
    world.server.commandRejection = 'DUPLICATE_OPEN_ACTION';
    world.server.commandRejectionDetail = actionId;
    await user.click(await screen.findByRole('button', { name: 'Create' }));
    expect(await screen.findByText(/This already has an open job of the same kind/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the existing action' })).toHaveAttribute('href', `/actions/${actionId}`);
  });

  it('SA-S03: ACTION_TARGET_INELIGIBLE reads as the inline target message', async () => {
    const user = userEvent.setup();
    const world = await openRental('reserved');
    world.server.commandRejection = 'ACTION_TARGET_INELIGIBLE';
    await user.click(await screen.findByRole('button', { name: 'Create' }));
    expect(await screen.findByText('This job cannot be done on that rental or unit right now.')).toBeInTheDocument();
  });

  it('SA-S03: propose is online-only, so offline the button is disabled and says why', async () => {
    const user = userEvent.setup();
    const world = await openRental('reserved', { connected: false });
    const create = await screen.findByRole('button', { name: 'Create' });
    expect(create).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Needs connection')).toBeInTheDocument();
    await user.click(create);
    expect(sent(world)).toHaveLength(0);
  });

  it('SA-S03: warehouse and technician get the 403 page', async () => {
    for (const role of ['warehouse', 'technician'] as const) {
      const world = await createWorld({ role });
      seedActions(world, {});
      const view = world.open(`/actions/propose?assetId=${unitId}`);
      expect(await screen.findByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeInTheDocument();
      view.unmount();
    }
  });

  it('SA-S03: no axe violations on the form', async () => {
    const { view } = await openAsset();
    await screen.findByText('Unit GL-000001');
    expect(await axeViolations(view.container)).toEqual([]);
  });
});
