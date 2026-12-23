import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { assetRow } from './catalog-seed.ts';
import { actionId, assetIds, lineIds, seedCounter, serials } from './counter-seed.ts';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

function sent(world: World, type: string): { type: string; command_id: string; payload: Record<string, unknown> }[] {
  return world.requests.filter((request) => request.path === '/v1/commands/batch').flatMap((request) => (request.body as { commands: { type: string; command_id: string; payload: Record<string, unknown> }[] }).commands).filter((command) => command.type === type);
}

async function openReturn(options: WorldOptions = {}) {
  const world = await createWorld(options);
  const seed = seedCounter(world, { type: 'RETURN', lineStatus: 'out', accessories: ['Charger 65W'] });
  const view = world.open(`/actions/${actionId}/return`);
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
    expect(screen.getByRole('link', { name: 'Inspect now' })).toHaveAttribute('href', expect.stringContaining(`/assets/${assetIds[0]}/inspection`));
  });

  it('CMD-010: a return scan that got no answer shows the retry text; scanning again sends the same command_id and payload', async () => {
    const { world } = await openReturn();
    world.server.commandNetworkFailures['return.scanIn'] = 1;
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: 'Serial' }), serials[0]);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Not sent\./);
    expect(screen.getByText('GL-000101').closest('li')).toHaveTextContent('Still out');
    await user.type(screen.getByRole('textbox', { name: 'Serial' }), serials[0]);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => { expect(screen.getByText('GL-000101').closest('li')).toHaveTextContent('Received'); });
    const [first, second] = sent(world, 'return.scanIn');
    expect(second?.command_id).toBe(first?.command_id);
    expect(second?.payload).toEqual(first?.payload);
  });

  async function scanAndAnswerFirst(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByRole('textbox', { name: 'Serial' }), serials[0]);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(await screen.findByRole('radio', { name: 'Missing' }));
  }

  it('GP-023, GP-076: when recording the accessories fails the screen stays on the check step, shows the failure and no receipt', async () => {
    const { world } = await openReturn();
    world.server.commandProblems['return.recordAccessories'] = { code: 'INVALID_TRANSITION', status: 409 };
    const user = userEvent.setup();
    await scanAndAnswerFirst(user);
    await user.click(screen.getByRole('button', { name: 'Receive 1 laptop' }));
    expect(await screen.findByText(/GL-000101 · Not accepted: This step isn't allowed/)).toBeInTheDocument();
    expect(screen.queryByText('No charge is made.')).not.toBeInTheDocument();
    expect(screen.queryByText(/of 2 received/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Receive 1 laptop' })).toBeInTheDocument();
  });

  it('CMD-010, GP-076: a receive that got no answer is retried with the same command_id and then shows the receipt with the missing item', async () => {
    const { world } = await openReturn();
    world.server.commandNetworkFailures['return.recordAccessories'] = 1;
    const user = userEvent.setup();
    await scanAndAnswerFirst(user);
    await user.click(screen.getByRole('button', { name: 'Receive 1 laptop' }));
    expect(await screen.findByText(/GL-000101 · Not saved/)).toBeInTheDocument();
    expect(screen.queryByText('No charge is made.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Receive 1 laptop' }));
    expect(await screen.findByText('1 of 2 received. 1 still out.')).toBeInTheDocument();
    const [first, second] = sent(world, 'return.recordAccessories');
    expect(sent(world, 'return.recordAccessories')).toHaveLength(2);
    expect(second?.command_id).toBe(first?.command_id);
    expect(second?.payload).toEqual(first?.payload);
    expect(screen.getByText('No charge is made.')).toBeInTheDocument();
  });

  it('WST-039: the return screen has no axe violations', async () => {
    const { view } = await openReturn();
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('GP-064: offline the scan field is disabled', async () => {
    await openReturn({ connected: false });
    expect(screen.getByRole('textbox', { name: 'Serial' })).toBeDisabled();
  });
});

const inspectId = 'a0000000-0000-4000-8000-000000000001';

async function openInspection(options: WorldOptions = {}, action: { state: string; row_version: number } = { state: 'executing', row_version: 5 }) {
  const world = await createWorld(options);
  world.adapter.onQuery(/SELECT id, state FROM asset_unit WHERE id = \?/, () => [{ id: assetIds[0], state: 'inspection' }]);
  world.adapter.onQuery(/type = 'INSPECT'/, () => [{ id: inspectId, state: action.state, row_version: action.row_version, created_at: '2026-12-18T10:00:00.000Z' }]);
  world.adapter.onQuery(/WHERE a\.id = \? LIMIT 1/, () => [assetRow(assetIds[0], 'GL-000101', serials[0], 'inspection')]);
  world.adapter.onQuery(/FROM evidence_item WHERE asset_id = \?/, () => []);
  world.server.commandResults['inspection.record'] = { inspection_id: 'i1' };
  const view = world.open(`/assets/${assetIds[0]}/inspection`);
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

  async function saveInspection(user: ReturnType<typeof userEvent.setup>) {
    await fillPassing(user);
    await user.click(screen.getByRole('radio', { name: 'Grade B: minor wear' }));
    await user.click(screen.getByRole('button', { name: 'Save inspection' }));
  }

  it('SA-019, SA-070: an INSPECT that is already assigned is only started, with its row version, and never proposed again', async () => {
    const { world } = await openInspection({}, { state: 'assigned', row_version: 4 });
    const user = userEvent.setup();
    await saveInspection(user);
    await waitFor(() => { expect(sent(world, 'inspection.record')).toHaveLength(1); });
    expect(sent(world, 'action.propose')).toEqual([]);
    expect(sent(world, 'action.start')).toHaveLength(1);
    expect(sent(world, 'action.start')[0]?.payload).toEqual({ action_id: inspectId, expected_version: 4 });
    expect(sent(world, 'inspection.record')[0]?.payload).toMatchObject({ action_id: inspectId });
  });

  it('SA-019: an approved INSPECT is started too', async () => {
    const { world } = await openInspection({}, { state: 'approved', row_version: 2 });
    const user = userEvent.setup();
    await saveInspection(user);
    await waitFor(() => { expect(sent(world, 'action.start')).toHaveLength(1); });
    expect(sent(world, 'action.propose')).toEqual([]);
  });

  it('SA-070: a refused start shows the server reason and records nothing', async () => {
    const { world } = await openInspection({}, { state: 'assigned', row_version: 4 });
    world.server.commandProblems['action.start'] = { code: 'INVALID_TRANSITION', status: 409 };
    const user = userEvent.setup();
    await saveInspection(user);
    expect(await screen.findByRole('alert')).toHaveTextContent("This step isn't allowed in the record's current state.");
    expect(sent(world, 'inspection.record')).toEqual([]);
  });

  it('CMD-010: a start that got no answer is retried with the same command_id', async () => {
    const { world } = await openInspection({}, { state: 'assigned', row_version: 4 });
    world.server.commandNetworkFailures['action.start'] = 1;
    const user = userEvent.setup();
    await saveInspection(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('The inspection could not be started.');
    await user.click(screen.getByRole('button', { name: 'Save inspection' }));
    await waitFor(() => { expect(sent(world, 'inspection.record')).toHaveLength(1); });
    const [first, second] = sent(world, 'action.start');
    expect(sent(world, 'action.start')).toHaveLength(2);
    expect(second?.command_id).toBe(first?.command_id);
  });

  it('CMD-010: with no INSPECT a proposal that got no answer is retried with the same command_id and due time', async () => {
    const { world } = await openInspection({}, { state: 'completed', row_version: 9 });
    world.server.commandNetworkFailures['action.propose'] = 1;
    world.server.commandResults['action.propose'] = { action_id: 'a0000000-0000-4000-8000-000000000002', row_version: 1 };
    const user = userEvent.setup();
    await saveInspection(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('The inspection could not be started.');
    await user.click(screen.getByRole('button', { name: 'Save inspection' }));
    await waitFor(() => { expect(sent(world, 'inspection.record')).toHaveLength(1); });
    const [first, second] = sent(world, 'action.propose');
    expect(sent(world, 'action.propose')).toHaveLength(2);
    expect(second?.command_id).toBe(first?.command_id);
    expect(second?.payload).toEqual(first?.payload);
    expect(sent(world, 'action.start')[0]?.payload).toEqual({ action_id: 'a0000000-0000-4000-8000-000000000002', expected_version: 1 });
  });

  it('WST-039: the inspection screen has no axe violations', async () => {
    const { view } = await openInspection();
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('EVD-031 (A3): the web inspection offers photo upload for the unit', async () => {
    await openInspection();
    expect(screen.getByLabelText('Choose photo files')).toBeInTheDocument();
  });
});

describe('counter return and inspection: a repeat refused as a whole request (GP-065, CMD-008, CMD-010)', () => {
  const refused = 'This try was refused, but your earlier try may have been saved. Try again without changing anything: it will not be saved twice.';
  const idsOf = (world: World, type: string) => sent(world, type).map((command) => command.command_id);
  const oneId = (world: World, type: string, sends: number) => {
    expect(idsOf(world, type)).toHaveLength(sends);
    expect(new Set(idsOf(world, type)).size).toBe(1);
    expect(new Set(sent(world, type).map((command) => JSON.stringify(command.payload))).size).toBe(1);
  };

  it('CMD-008 CMD-010: a return scan keeps its id through the refusal', async () => {
    const { world } = await openReturn();
    world.server.commandNetworkFailures['return.scanIn'] = 1;
    const user = userEvent.setup();
    const scan = async () => {
      await user.type(screen.getByRole('textbox', { name: 'Serial' }), serials[0]);
      await user.click(screen.getByRole('button', { name: 'Add' }));
    };
    await scan();
    await screen.findByRole('alert');
    world.server.commandRefusals['return.scanIn'] = 403;
    await scan();
    expect(await screen.findByText(refused)).toHaveAttribute('role', 'alert');
    delete world.server.commandRefusals['return.scanIn'];
    await scan();
    await waitFor(() => { expect(screen.getByText('GL-000101').closest('li')).toHaveTextContent('Received'); });
    oneId(world, 'return.scanIn', 3);
  });

  it('CMD-008 CMD-010: return accessories keep their id through the refusal', async () => {
    const { world } = await openReturn();
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: 'Serial' }), serials[0]);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await user.click(await screen.findByRole('radio', { name: 'Missing' }));
    const receive = () => screen.getByRole('button', { name: 'Receive 1 laptop' });
    world.server.commandNetworkFailures['return.recordAccessories'] = 1;
    await user.click(receive());
    await screen.findByRole('alert');
    world.server.commandRefusals['return.recordAccessories'] = 403;
    await user.click(receive());
    expect(await screen.findByText(`GL-000101 · ${refused}`)).toHaveAttribute('role', 'alert');
    delete world.server.commandRefusals['return.recordAccessories'];
    await user.click(receive());
    expect(await screen.findByText('1 of 2 received. 1 still out.')).toBeInTheDocument();
    oneId(world, 'return.recordAccessories', 3);
  });

  async function fill(user: ReturnType<typeof userEvent.setup>) {
    await fillPassing(user);
    await user.click(screen.getByRole('radio', { name: 'Grade B: minor wear' }));
  }

  for (const [type, state, rowVersion] of [['action.start', 'assigned', 4], ['action.propose', 'completed', 9], ['inspection.record', 'executing', 3]] as const) {
    it(`CMD-008 CMD-010: ${type} keeps its id through the refusal`, async () => {
      const { world } = await openInspection({}, { state, row_version: rowVersion });
      world.server.commandResults['action.propose'] = { action_id: 'a0000000-0000-4000-8000-000000000002', row_version: 1 };
      world.server.commandNetworkFailures[type] = 1;
      const user = userEvent.setup();
      const save = () => user.click(screen.getByRole('button', { name: 'Save inspection' }));
      await fill(user);
      await save();
      await screen.findByRole('alert');
      world.server.commandRefusals[type] = 403;
      await save();
      expect(await screen.findByText(refused)).toHaveAttribute('role', 'alert');
      Reflect.deleteProperty(world.server.commandRefusals, type);
      await save();
      expect(await screen.findByText('Inspection saved.')).toBeInTheDocument();
      oneId(world, type, 3);
    });
  }

  it('CMD-008 CMD-010: markReady keeps its id through the refusal', async () => {
    const { world } = await openInspection();
    const user = userEvent.setup();
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Save inspection' }));
    await screen.findByText('Inspection saved.');
    const mark = () => user.click(screen.getByRole('button', { name: 'Mark ready' }));
    world.server.commandNetworkFailures['inspection.markReady'] = 1;
    await mark();
    await waitFor(() => { expect(sent(world, 'inspection.markReady')).toHaveLength(1); });
    world.server.commandRefusals['inspection.markReady'] = 403;
    await mark();
    expect(await screen.findByText('This try was refused, but your earlier try may have gone through. Try again without changing anything, or check first and then start again.')).toHaveAttribute('role', 'alert');
    delete world.server.commandRefusals['inspection.markReady'];
    await mark();
    await waitFor(() => { expect(screen.queryByText(/This try was refused/)).toBeNull(); });
    oneId(world, 'inspection.markReady', 3);
  });

  it('CMD-008: a first inspection record refused as a whole request is a plain refusal', async () => {
    const { world } = await openInspection();
    world.server.commandRefusals['inspection.record'] = 403;
    const user = userEvent.setup();
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Save inspection' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("You don't have permission to do this.");
  });
});
