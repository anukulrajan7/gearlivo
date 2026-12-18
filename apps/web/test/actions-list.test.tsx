import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { actionId, actionRow, colleagueId, otherActionId, seedActions } from './actions-seed.ts';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { WorldOptions } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

const thirdId = '30000000-0000-4000-8000-000000000003';
const fourthId = '30000000-0000-4000-8000-000000000004';

const rows = [
  actionRow(actionId, 'COLLECT', 'assigned', { due_at: '2026-12-10T10:00:00.000Z' }),
  actionRow(otherActionId, 'DELIVER', 'assigned'),
  actionRow(thirdId, 'INSPECT', 'executing', { due_at: '2026-12-30T10:00:00.000Z' }),
  actionRow(fourthId, 'RETURN', 'approved', { assignee_id: null, due_at: null }),
];

async function open(path: string, options: WorldOptions = {}, seedRows = rows) {
  const world = await createWorld(options);
  seedActions(world, { open: seedRows });
  const view = world.open(path);
  await screen.findByRole('heading', { level: 1, name: 'Actions' });
  return { world, view };
}

describe('actions list (SA-S05)', () => {
  it('SA-038: groups by due bucket in the org timezone and shows the overdue days; no board, no bulk control', async () => {
    await open('/actions');
    expect(await screen.findByRole('heading', { level: 2, name: 'Overdue (1)' })).toBeInTheDocument();
    for (const name of ['Today (1)', 'Later (1)', 'Not scheduled (1)']) expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
    const overdue = screen.getByRole('heading', { level: 2, name: 'Overdue (1)' }).closest('section');
    if (overdue === null) throw new Error('no overdue group');
    expect(overdue).toHaveTextContent('Collect');
    expect(overdue).toHaveTextContent('7 days overdue');
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(document.querySelector('[data-board], [data-kanban]')).toBeNull();
  });

  it('SA-067: group by kind of job names each type as a word', async () => {
    await open('/actions?by=type');
    for (const name of ['Delivery (1)', 'Pickup (1)', 'Return (1)', 'Inspection (1)']) expect(await screen.findByRole('heading', { level: 2, name })).toBeInTheDocument();
  });

  it('SA-048: "Mine" keeps only what is assigned to the viewer', async () => {
    await open('/actions?view=mine');
    await screen.findByRole('heading', { level: 2, name: 'Overdue (1)' });
    expect(screen.queryByRole('heading', { level: 2, name: 'Not scheduled (1)' })).toBeNull();
    expect(screen.getAllByRole('group')).toHaveLength(3);
  });

  it('SA-S05: the assignee shows as "You" or the member name, and an unassigned row says so', async () => {
    const world = await createWorld();
    seedActions(world, { open: [actionRow(actionId, 'DELIVER', 'assigned', { assignee_id: colleagueId }), actionRow(otherActionId, 'DELIVER', 'approved', { assignee_id: null })] });
    world.open('/actions');
    expect(await screen.findByText('Assigned to Arjun K')).toBeInTheDocument();
    expect(screen.getByText('Not assigned yet')).toBeInTheDocument();
  });

  it('SA-S05: a row opens the detail; its accessible name carries the type and target', async () => {
    const user = userEvent.setup();
    const { world } = await open('/actions');
    const card = await screen.findByRole('group', { name: 'Pickup: Rental for Acme Traders, 2 units' });
    await user.click(within(card).getByRole('button', { name: 'Pickup: Rental for Acme Traders, 2 units' }));
    await waitFor(() => {
      expect(world.router?.state.location.pathname).toBe(`/actions/${actionId}`);
    });
  });

  it('SA-S05: first run and "mine" empty states read differently and the first run offers no create button', async () => {
    const first = await open('/actions', {}, []);
    expect(await screen.findByText('No actions yet. Propose one from an asset or rental.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /propose|create/i })).toBeNull();
    first.view.unmount();
    await open('/actions?view=mine', {}, []);
    expect(await screen.findByText('Nothing is assigned to you right now.')).toBeInTheDocument();
  });

  it('SA-S05: the approvals link shows for a role that can decide and not for the warehouse, who still reads its own rows', async () => {
    const owner = await open('/actions');
    expect(await screen.findByRole('link', { name: 'Needs your approval' })).toHaveAttribute('href', '/actions/approvals');
    owner.view.unmount();
    await open('/actions', { role: 'warehouse' });
    await screen.findByRole('heading', { level: 2, name: 'Overdue (1)' });
    expect(screen.queryByRole('link', { name: 'Needs your approval' })).toBeNull();
  });

  it('SA-S05: no axe violations on the populated list', async () => {
    const { view } = await open('/actions');
    await screen.findByRole('heading', { level: 2, name: 'Overdue (1)' });
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('SA-S05: offline the list still reads from the replica', async () => {
    const world = await createWorld({ connected: false });
    seedActions(world, { open: rows });
    world.open('/actions');
    expect(await screen.findByRole('heading', { level: 2, name: 'Overdue (1)' })).toBeInTheDocument();
  });
});
