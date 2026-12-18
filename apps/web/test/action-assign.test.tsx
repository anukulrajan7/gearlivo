import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { actionId, actionRow, colleagueId, lineRow, lineOne, lineTwo, seedActions, lastButton, firstButton } from './actions-seed.ts';
import { seedCatalog } from './catalog-seed.ts';
import { createWorld, expectNoMissingKeys, stubOnline, userId } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

function sent(world: World): { type: string; payload: Record<string, unknown> }[] {
  return world.requests.filter((request) => request.path === '/v1/commands/batch').flatMap((request) => (request.body as { commands: { type: string; payload: Record<string, unknown> }[] }).commands);
}

async function open(type: string, state: string, options: WorldOptions = {}) {
  const world = await createWorld(options);
  seedActions(world, {
    detail: [actionRow(actionId, type, state, { assignee_id: state === 'approved' ? null : colleagueId, due_at: state === 'approved' ? null : '2026-12-20T10:00:00.000Z' })],
    lines: type === 'INSPECT' ? [] : [lineRow(lineOne, 'reserved', 'GL-000001'), lineRow(lineTwo, 'reserved', 'GL-000002')],
    members: [
      { id: 'm1', user_id: userId, email: null, display_name: 'Ravi Kumar', role: 'owner', status: 'active', joined_at: null, removed_at: null },
      { id: 'm2', user_id: colleagueId, display_name: 'Arjun K', email: null, role: 'warehouse', status: 'active', joined_at: null, removed_at: null },
      { id: 'm3', user_id: 'tech-1', display_name: 'Tara T', email: null, role: 'technician', status: 'active', joined_at: null, removed_at: null },
    ],
    open: [actionRow('x1', 'DELIVER', 'assigned', { assignee_id: colleagueId }), actionRow('x2', 'DELIVER', 'assigned', { assignee_id: colleagueId })],
  });
  seedCatalog(world);
  world.open(`/actions/${actionId}`);
  await screen.findByRole('heading', { level: 1 });
  return world;
}

describe('assign and reassign (SA-S06)', () => {
  it('SA-033, SA-034: an approved delivery is assigned to a member whose role can run it, with their open count, and the due time is read in the org timezone', async () => {
    const user = userEvent.setup();
    const world = await open('DELIVER', 'approved');
    await user.click(screen.getByRole('button', { name: 'Assign' }));
    await user.click(await screen.findByRole('combobox', { name: /Assignee/ }));
    expect(screen.queryByRole('option', { name: /Tara T/ })).toBeNull();
    expect(await screen.findByRole('option', { name: 'Ravi Kumar · 0 open actions' })).toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: 'Arjun K · 2 open actions' }));
    fireEvent.change(screen.getByLabelText(/Due date and time/), { target: { value: '2030-01-02T10:00' } });
    world.server.commandResults['action.assign'] = { row_version: 4, state: 'assigned' };
    await user.click(lastButton('Assign'));
    await waitFor(() => {
      expect(sent(world).map((command) => command.type)).toEqual(['action.assign']);
    });
    expect(sent(world)[0]?.payload).toEqual({ action_id: actionId, expected_version: 3, assignee_id: colleagueId, due_at: '2030-01-02T04:30:00.000Z' });
  });

  it('SA-036: a due time in the past is refused before anything is sent', async () => {
    const user = userEvent.setup();
    const world = await open('DELIVER', 'approved');
    await user.click(screen.getByRole('button', { name: 'Assign' }));
    await user.click(await screen.findByRole('combobox', { name: /Assignee/ }));
    await user.click(await screen.findByRole('option', { name: /Arjun K/ }));
    fireEvent.change(screen.getByLabelText(/Due date and time/), { target: { value: '2020-01-02T10:00' } });
    await user.click(lastButton('Assign'));
    expect(await screen.findByText('Pick a time in the future.')).toBeInTheDocument();
    expect(sent(world)).toHaveLength(0);
  });

  it('SA-034: an inspection offers only members who can inspect', async () => {
    const user = userEvent.setup();
    await open('INSPECT', 'approved');
    await user.click(screen.getByRole('button', { name: 'Assign' }));
    await user.click(await screen.findByRole('combobox', { name: /Assignee/ }));
    expect(await screen.findByRole('option', { name: /Tara T/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Arjun K/ })).toBeNull();
  });

  it('SA-S06: ASSIGNEE_INELIGIBLE reads as the assignee message and reassign uses the Reassign title', async () => {
    const user = userEvent.setup();
    const world = await open('DELIVER', 'assigned');
    await user.click(firstButton('Reassign'));
    expect(await screen.findByRole('heading', { name: 'Reassign' })).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: /Assignee/ }));
    await user.click(await screen.findByRole('option', { name: /Ravi Kumar/ }));
    fireEvent.change(screen.getByLabelText(/Due date and time/), { target: { value: '2030-01-02T10:00' } });
    world.server.commandRejection = 'ASSIGNEE_INELIGIBLE';
    await user.click(lastButton('Reassign'));
    expect(await screen.findByText('That person cannot do this kind of job.')).toBeInTheDocument();
  });

  it('SA-S06: assigning is online-only; offline the button is disabled with its reason', async () => {
    const user = userEvent.setup();
    const world = await open('DELIVER', 'approved', { connected: false });
    await user.click(screen.getByRole('button', { name: 'Assign' }));
    const submit = lastButton('Assign');
    expect(submit).toHaveAttribute('aria-disabled', 'true');
    expect(await screen.findByText('Needs connection')).toBeInTheDocument();
    await user.click(submit);
    expect(sent(world)).toHaveLength(0);
  });

  it('SA-S06: a warehouse member never sees Assign or Reassign', async () => {
    await open('DELIVER', 'assigned', { role: 'warehouse' });
    expect(screen.queryByRole('button', { name: 'Assign' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Reassign' })).toBeNull();
  });
});
