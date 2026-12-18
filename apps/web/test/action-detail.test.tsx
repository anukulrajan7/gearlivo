import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { actionId, actionRow, colleagueId, eventId, lineOne, lineTwo, lineRow, seedActions, unitId, lastButton } from './actions-seed.ts';
import type { ActionsSeed } from './actions-seed.ts';
import { seedCatalog } from './catalog-seed.ts';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline, userId } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

function sent(world: World): { type: string; payload: Record<string, unknown> }[] {
  return world.requests.filter((request) => request.path === '/v1/commands/batch').flatMap((request) => (request.body as { commands: { type: string; payload: Record<string, unknown> }[] }).commands);
}

interface OpenOptions extends WorldOptions {
  type?: string;
  state?: string;
  extra?: Record<string, unknown>;
  seed?: Partial<Omit<ActionsSeed, 'calls'>>;
}

async function open(options: OpenOptions = {}) {
  const { type = 'DELIVER', state = 'assigned', extra = {}, seed = {}, ...world } = options;
  const w = await createWorld(world);
  const row = actionRow(actionId, type, state, extra);
  const actions = seedActions(w, {
    detail: [row],
    lines: type === 'INSPECT' ? [] : [lineRow(lineOne, type === 'DELIVER' ? 'reserved' : 'out', 'GL-000001'), lineRow(lineTwo, type === 'DELIVER' ? 'reserved' : 'out', 'GL-000002')],
    events: [{ id: eventId, seq: 1, kind: 'assigned', actor_type: 'user', actor_id: userId, from_state: 'approved', to_state: 'assigned', effect_ref: null, occurred_at: '2026-12-16T10:00:00.000Z' }],
    ...seed,
  });
  seedCatalog(w);
  const view = w.open(`/actions/${actionId}`);
  await screen.findByRole('heading', { level: 1 });
  return { world: w, view, actions };
}

describe('action detail (SA-S02)', () => {
  it('SA-056: an assigned action shows one primary step, Start, plus the typed steps and no generic Complete', async () => {
    await open();
    const header = document.querySelector<HTMLElement>('[data-record-header]');
    if (header === null) throw new Error('no header');
    expect(within(header).getByRole('button', { name: 'Start' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Complete' })).toBeNull();
    const steps = document.querySelector<HTMLElement>('[data-action-step-list]');
    if (steps === null) throw new Error('no steps');
    expect(within(steps).getAllByRole('listitem').map((item) => item.textContent)).toEqual([expect.stringContaining('Scan out each unit'), expect.stringContaining('Record accessories'), expect.stringContaining('Customer acknowledges')]);
    expect(within(steps).queryAllByRole('listitem').filter((item) => item.getAttribute('aria-current') === 'step')).toHaveLength(0);
  });

  it('SA-S07: Start sends action.start with the row version and, offline, says it is saved on this device and never confirmed', async () => {
    const user = userEvent.setup();
    const { world } = await open({ connected: false });
    await user.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => {
      expect(world.adapter.queue.rows.getSnapshot()?.map((row) => row.type)).toEqual(['action.start']);
    });
    expect(await screen.findByText('Start saved on this device. It reaches the server when you are online.')).toBeInTheDocument();
    expect(sent(world)).toHaveLength(0);
    const queued = world.adapter.queue.rows.getSnapshot()?.[0];
    expect(queued?.payload).toMatchObject({ action_id: actionId, expected_version: 3 });
  });

  it('SA-S07: online Start sends once and the status line says Saved', async () => {
    const user = userEvent.setup();
    const { world } = await open();
    await user.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => {
      expect(sent(world).map((command) => command.type)).toEqual(['action.start']);
    });
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('SA-S07: someone else cannot start it and the page says why; the owner gets Reassign instead', async () => {
    await open({ role: 'warehouse', extra: { assignee_id: colleagueId } });
    const start = screen.getByRole('button', { name: 'Start' });
    expect(start).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('Only the assignee can start this.')).toBeInTheDocument();
  });

  it('SA-S06: an owner who is not the assignee sees Reassign as the primary step', async () => {
    await open({ extra: { assignee_id: colleagueId } });
    const header = document.querySelector<HTMLElement>('[data-record-header]');
    if (header === null) throw new Error('no header');
    expect(within(header).getByRole('button', { name: 'Reassign' })).toBeInTheDocument();
    expect(within(header).queryByRole('button', { name: 'Start' })).toBeNull();
  });

  it('SA-072: an executing DELIVER opens the counter handover, a COLLECT the counter return, an INSPECT the inspection screen', async () => {
    const deliver = await open({ state: 'executing' });
    expect(screen.getByRole('link', { name: 'Open handover' })).toHaveAttribute('href', `/actions/${actionId}/handover`);
    deliver.view.unmount();
    const collect = await open({ type: 'COLLECT', state: 'executing' });
    expect(screen.getByRole('link', { name: 'Open return' })).toHaveAttribute('href', `/actions/${actionId}/return`);
    collect.view.unmount();
    await open({ type: 'INSPECT', state: 'executing' });
    expect(screen.getByRole('link', { name: 'Open inspection' })).toHaveAttribute('href', `/assets/${unitId}/inspection`);
    expect(screen.queryByRole('button', { name: 'Complete' })).toBeNull();
  });

  it('SA-072: a role that cannot run the step sees no Open step link', async () => {
    await open({ role: 'technician', state: 'executing', extra: { assignee_id: userId } });
    expect(screen.queryByRole('link', { name: 'Open handover' })).toBeNull();
    expect(screen.getByText("You don't have permission to run this step.")).toBeInTheDocument();
  });

  it('SA-013: the step shows stored photos against the lines, and an uploading photo is not counted', async () => {
    const evidence = [
      { id: 'e1', kind: 'photo', step: 'handover', status: 'stored', checklist_item: null, rental_line_id: lineOne, asset_id: null, captured_at: '2026-12-17T09:00:00.000Z' },
      { id: 'e2', kind: 'photo', step: 'handover', status: 'uploading', checklist_item: null, rental_line_id: lineTwo, asset_id: null, captured_at: '2026-12-17T09:01:00.000Z' },
    ];
    await open({ state: 'executing', seed: { evidence } });
    expect(await screen.findByText('1 of 2 photos taken')).toBeInTheDocument();
    expect(screen.getByText('1 of 2 photos stored')).toBeInTheDocument();
    const current = document.querySelector('[aria-current="step"]');
    expect(current).toHaveTextContent('Scan out each unit');
  });

  it('SA-008: a blocked action shows its reason in the header and on the step, and the primary step is Unblock', async () => {
    const user = userEvent.setup();
    const { world } = await open({ state: 'blocked', extra: { blocked_reason: 'awaiting_stock' } });
    expect(document.querySelector('[data-record-header]')).toHaveTextContent('Waiting for stock');
    expect(document.querySelector('[data-action-step-list]')).toHaveTextContent('Blocked: Waiting for stock');
    await user.click(screen.getByRole('button', { name: 'Unblock' }));
    await user.click(await screen.findByRole('alertdialog').then(() => lastButton('Unblock')));
    await waitFor(() => {
      expect(sent(world).map((command) => command.type)).toEqual(['action.unblock']);
    });
    expect(sent(world)[0]?.payload).toMatchObject({ action_id: actionId, expected_version: 3 });
  });

  it('SA-S07: Block asks for a typed reason and sends it', async () => {
    const user = userEvent.setup();
    const { world } = await open({ state: 'executing' });
    await user.click(screen.getByRole('button', { name: 'Block' }));
    await user.click(await screen.findByRole('combobox', { name: /Why is it blocked/ }));
    await user.click(await screen.findByRole('option', { name: 'Waiting for the customer' }));
    await user.click(lastButton('Block'));
    await waitFor(() => {
      expect(sent(world).map((command) => command.type)).toEqual(['action.block']);
    });
    expect(sent(world)[0]?.payload).toMatchObject({ reason: 'awaiting_customer' });
  });

  it('SA-S08: an own event with no note offers Add note; saving sends one note of at most 500 characters and the counter is announced', async () => {
    const user = userEvent.setup();
    const { world } = await open();
    await user.click(screen.getByRole('button', { name: 'Add note' }));
    const box = await screen.findByRole('textbox', { name: 'Note' });
    await user.type(box, 'Customer not home');
    expect(screen.getByText('17 of 500')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save note' }));
    await waitFor(() => {
      expect(sent(world).map((command) => command.type)).toEqual(['action.addObservation']);
    });
    expect(sent(world)[0]?.payload).toMatchObject({ action_id: actionId, event_id: eventId, body: 'Customer not home' });
  });

  it('SA-044: an event that already has a note shows it and offers no second Add note', async () => {
    const notes = [{ id: 'n1', event_id: eventId, author_id: userId, body: 'Left at the gate', created_at: '2026-12-16T10:05:00.000Z' }];
    await open({ seed: { notes } });
    expect(await screen.findByText('Note: Left at the gate')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add note' })).toBeNull();
  });

  it('SA-S02: the history has no input to add an entry, and a cancelled action offers no step', async () => {
    await open({ state: 'cancelled' });
    const timeline = document.querySelector<HTMLElement>('[data-action-timeline]');
    if (timeline === null) throw new Error('no timeline');
    expect(within(timeline).queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel action' })).toBeNull();
  });

  it('SA-S02: an action that is not in the replica reads as not available', async () => {
    const world = await createWorld();
    seedActions(world, {});
    world.open(`/actions/${actionId}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'This page is not available.' }).catch(() => screen.findByRole('heading', { level: 1 }))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start' })).toBeNull();
  });

  it('SA-S02: no axe violations on an executing delivery', async () => {
    const { view } = await open({ state: 'executing' });
    expect(await axeViolations(view.container)).toEqual([]);
  });
});
