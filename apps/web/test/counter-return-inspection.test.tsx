import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { assetRow } from './catalog-seed.ts';
import { actionId, assetIds, lineIds, seedCounter, serials } from './counter-seed.ts';
import { createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

function sent(world: World, type: string): { type: string; payload: Record<string, unknown> }[] {
  return world.requests.filter((request) => request.path === '/v1/commands/batch').flatMap((request) => (request.body as { commands: { type: string; payload: Record<string, unknown> }[] }).commands).filter((command) => command.type === type);
}

async function openReturn(options: WorldOptions = {}) {
  const world = await createWorld(options);
  const seed = seedCounter(world, { type: 'RETURN', lineStatus: 'out', accessories: ['Charger 65W'] });
  const view = world.open(`/counter/${actionId}/return`);
  await screen.findByRole('heading', { level: 1, name: /Receive return from Northwind Tech/ });
  return { world, seed, view };
}

describe('GP-S14 counter return (GP-022, GP-023, GP-071, GP-072)', () => {
  it('GP-022: a serial that is not on the return is an inline mismatch and sends nothing', async () => {
    const { world } = await openReturn();
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: 'Serial' }), 'NOPE-1');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong unit. NOPE-1 is not on this handover. Scan GL-000101.');
    expect(sent(world, 'return.scanIn')).toEqual([]);
  });

  it('GP-022: a lost unit is refused with the typed answer inline and the line stays out', async () => {
    const { world } = await openReturn();
    world.server.commandProblems['return.scanIn'] = { code: 'INVALID_TRANSITION', status: 409, detail: 'A unit in lost cannot be returned' };
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: 'Serial' }), serials[0]);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("This step isn't allowed in the record's current state.");
    expect(screen.getByText('GL-000101').closest('li')).toHaveTextContent('Still out');
  });

  it('GP-072, GP-023, GP-071: scan in, answer "Came back / Missing" with nothing pre-selected, receive, and the receipt lists the missing item with no charge', async () => {
    const { world } = await openReturn();
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: 'Serial' }), serials[0]);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await screen.findByRole('radio', { name: 'Missing' });
    expect(screen.getByRole('radio', { name: 'Came back' })).not.toBeChecked();
    const receive = screen.getByRole('button', { name: 'Receive 1 laptop' });
    expect(receive).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('radio', { name: 'Missing' }));
    await user.click(screen.getByRole('button', { name: 'Receive 1 laptop' }));
    await waitFor(() => { expect(sent(world, 'return.recordAccessories')).toHaveLength(1); });
    expect(sent(world, 'return.recordAccessories')[0]?.payload).toMatchObject({ rental_line_id: lineIds[0], items: [{ name: 'Charger 65W', answer: 'missing' }] });
    expect(await screen.findByText('1 of 2 received. 1 still out.')).toBeInTheDocument();
    expect(screen.getByText('No charge is made.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Inspect now' })).toHaveAttribute('href', expect.stringContaining(`/inspection/${assetIds[0]}`));
  });

  it('GP-064: offline the scan field is disabled', async () => {
    await openReturn({ connected: false });
    expect(screen.getByRole('textbox', { name: 'Serial' })).toBeDisabled();
  });
});

async function openInspection(options: WorldOptions = {}) {
  const world = await createWorld(options);
  world.adapter.onQuery(/SELECT id, state FROM asset_unit WHERE id = \?/, () => [{ id: assetIds[0], state: 'inspection' }]);
  world.adapter.onQuery(/type = 'INSPECT'/, () => [{ id: 'a0000000-0000-4000-8000-000000000001', state: 'executing', created_at: '2026-12-18T10:00:00.000Z' }]);
  world.adapter.onQuery(/WHERE a\.id = \? LIMIT 1/, () => [assetRow(assetIds[0], 'GL-000101', serials[0], 'inspection')]);
  world.adapter.onQuery(/FROM evidence_item WHERE asset_id = \?/, () => []);
  world.server.commandResults['inspection.record'] = { inspection_id: 'i1' };
  const view = world.open(`/inspection/${assetIds[0]}`);
  await screen.findByRole('heading', { level: 1, name: 'Inspect: GL-000101' });
  return { world, view };
}

function closestItem(name: string): HTMLElement {
  const item = screen.getByText(name).closest('li');
  if (item === null) throw new Error(`no row for ${name}`);
  return item;
}

async function fillPassing(user: ReturnType<typeof userEvent.setup>) {
  for (const name of ['Powers on', 'Display', 'Keyboard and trackpad', 'Ports', 'Battery', 'Body and hinges']) {
    await user.click(within(closestItem(name)).getByRole('radio', { name: 'Pass' }));
  }
}

describe('GP-S09 web inspection (GP-026, GP-027, GP-054, EVD-031 A3)', () => {
  it('GP-026: nothing is pre-filled; Save stays disabled until every check and the grade are answered, then sends the closed payload', async () => {
    const { world } = await openInspection();
    const user = userEvent.setup();
    expect(screen.getByRole('button', { name: 'Save inspection' })).toHaveAttribute('aria-disabled', 'true');
    await fillPassing(user);
    await user.click(screen.getByRole('radio', { name: 'Grade B: minor wear' }));
    await user.click(screen.getByRole('button', { name: 'Save inspection' }));
    await waitFor(() => { expect(sent(world, 'inspection.record')).toHaveLength(1); });
    expect(sent(world, 'inspection.record')[0]?.payload).toMatchObject({ action_id: 'a0000000-0000-4000-8000-000000000001', grade: 'B', outcome: 'ready', findings: [] });
    expect(await screen.findByText('Inspection saved.')).toBeInTheDocument();
  });

  it('GP-054: a refused markReady lists every blocker from extensions.blockers as text', async () => {
    const { world } = await openInspection();
    world.server.commandProblems['inspection.markReady'] = {
      code: 'INVALID_TRANSITION',
      status: 409,
      extensions: { blockers: [{ code: 'not_passed', count: 1 }, { code: 'undecided_finding', count: 2 }, { code: 'open_discrepancy', count: 1 }] },
    };
    const user = userEvent.setup();
    await fillPassing(user);
    await user.click(screen.getByRole('radio', { name: 'Grade B: minor wear' }));
    await user.click(screen.getByRole('button', { name: 'Save inspection' }));
    await screen.findByText('Inspection saved.');
    await user.click(screen.getByRole('button', { name: 'Mark ready' }));
    const list = await screen.findByRole('region', { name: "Can't mark ready yet" });
    expect(list).toHaveTextContent('The latest inspection has not passed');
    expect(list).toHaveTextContent('2 undecided findings');
    expect(list).toHaveTextContent('1 open discrepancy');
  });

  it('GP-027: markReady is online-only: offline it is disabled with the reason and sends nothing', async () => {
    const { world } = await openInspection({ connected: false });
    expect(screen.getByRole('button', { name: 'Mark ready' })).toHaveAttribute('aria-disabled', 'true');
    expect(sent(world, 'inspection.markReady')).toEqual([]);
  });

  it('EVD-031 (A3): the web inspection offers photo upload for the unit', async () => {
    await openInspection();
    expect(screen.getByLabelText('Choose photo files')).toBeInTheDocument();
  });
});
