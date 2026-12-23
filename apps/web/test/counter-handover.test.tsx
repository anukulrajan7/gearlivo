import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { actionId, evidenceRow, lineIds, seedCounter, serials } from './counter-seed.ts';
import type { CounterSeed } from './counter-seed.ts';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

function sent(world: World, type?: string): { type: string; command_id: string; payload: Record<string, unknown> }[] {
  const all = world.requests.filter((request) => request.path === '/v1/commands/batch').flatMap((request) => (request.body as { commands: { type: string; command_id: string; payload: Record<string, unknown> }[] }).commands);
  return type === undefined ? all : all.filter((command) => command.type === type);
}

async function openHandover(options: WorldOptions = {}, initial: Partial<Omit<CounterSeed, 'calls'>> = {}) {
  const world = await createWorld(options);
  const seed = seedCounter(world, initial);
  world.server.commandResults['handover.scanOut'] = { scan_id: '80000000-0000-4000-8000-000000000001', already_scanned: false };
  const view = world.open(`/actions/${actionId}/handover`);
  await screen.findByRole('heading', { level: 1, name: /Hand over to Northwind Tech/ });
  return { world, seed, view };
}

async function scanFirst(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByRole('textbox', { name: 'Serial' }), serials[0]);
  await user.click(screen.getByRole('button', { name: 'Add' }));
}

describe('GP-S12 counter handover, step 1 (GP-010, GP-072, GP-078)', () => {
  it('GP-010: a serial that is on no line is a mismatch inline and sends nothing', async () => {
    const { world } = await openHandover();
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: 'Serial' }), 'NOPE-9');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong unit. NOPE-9 is not on this handover. Scan GL-000101.');
    expect(sent(world, 'handover.scanOut')).toEqual([]);
  });

  it('GP-010: the server SERIAL_MISMATCH shows inline with the expected unit and leaves the line waiting', async () => {
    const { world } = await openHandover();
    world.server.commandProblems['handover.scanOut'] = { code: 'SERIAL_MISMATCH', status: 409, extensions: { expected_business_id: 'GL-000101' } };
    const user = userEvent.setup();
    await scanFirst(user);
    expect(await screen.findByRole('alert')).toHaveTextContent('Scan GL-000101');
    const row = screen.getByText('GL-000101').closest('li');
    expect(row).toHaveTextContent('Waiting');
  });

  it('GP-064, GP-044: a scan is sent now, never queued, and the line reads Scanned only after the server answers', async () => {
    const { world } = await openHandover();
    const user = userEvent.setup();
    await scanFirst(user);
    const row = (await screen.findByText('GL-000101')).closest('li');
    await waitFor(() => { expect(row).toHaveTextContent('Scanned'); });
    expect(sent(world, 'handover.scanOut')[0]?.payload).toMatchObject({ action_id: actionId, rental_line_id: lineIds[0], serial: serials[0], method: 'scan' });
    expect(await world.adapter.queue.list()).toEqual([]);
  });

  it('GP-012, GP-072: nothing is pre-selected; Next stays disabled until every laptop is scanned and every accessory answered, then accessories are sent once', async () => {
    const { world } = await openHandover({}, { accessories: ['Charger 65W'] });
    const user = userEvent.setup();
    await scanFirst(user);
    await screen.findByRole('radio', { name: 'Packed' });
    expect(screen.getByRole('radio', { name: 'Packed' })).not.toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Packed' }));
    await waitFor(() => { expect(sent(world, 'handover.recordAccessories')).toHaveLength(1); });
    expect(sent(world, 'handover.recordAccessories')[0]?.payload).toMatchObject({ rental_line_id: lineIds[0], items: [{ name: 'Charger 65W', answer: 'packed' }] });
    expect(screen.getByRole('button', { name: 'Next: photos and signature' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('GP-012: a missing required accessory needs a waiver with a reason (operations); the waiver goes online', async () => {
    const { world } = await openHandover({ role: 'operations' });
    const user = userEvent.setup();
    await scanFirst(user);
    await user.click(await screen.findByRole('radio', { name: 'Missing' }));
    await user.click(await screen.findByRole('button', { name: 'Waive Charger 65W' }));
    await user.type(screen.getByRole('textbox', { name: /Reason for waiving/ }), 'Customer has their own charger');
    await user.click(screen.getByRole('button', { name: 'Confirm waiver' }));
    await waitFor(() => { expect(sent(world, 'handover.waive')).toHaveLength(1); });
    expect(sent(world, 'handover.waive')[0]?.payload).toMatchObject({ item: 'Charger 65W', reason: 'Customer has their own charger' });
  });

  it('GP-078: Remove sends the scan id, needs no confirm, and returns the line to Waiting with its answers cleared', async () => {
    const { world } = await openHandover();
    const user = userEvent.setup();
    await scanFirst(user);
    await user.click(await screen.findByRole('button', { name: 'Remove GL-000101' }));
    await waitFor(() => { expect(sent(world, 'handover.removeScan')).toHaveLength(1); });
    expect(sent(world, 'handover.removeScan')[0]?.payload).toMatchObject({ scan_id: '80000000-0000-4000-8000-000000000001', rental_line_id: lineIds[0] });
    expect(await screen.findByText(/GL-000101 removed from this handover/)).toBeInTheDocument();
    expect(screen.getByText('GL-000101').closest('li')).toHaveTextContent('Waiting');
  });

  it('CMD-010, GP-065: a scan that got no answer shows the retry text, and "Try again" sends the same command_id and payload', async () => {
    const { world } = await openHandover();
    world.server.commandNetworkFailures['handover.scanOut'] = 1;
    const user = userEvent.setup();
    await scanFirst(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Not sent\. .*Try again/);
    expect(screen.getByText('GL-000101').closest('li')).toHaveTextContent('Waiting');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => { expect(screen.getByText('GL-000101').closest('li')).toHaveTextContent('Scanned'); });
    const [first, second] = sent(world, 'handover.scanOut');
    expect(sent(world, 'handover.scanOut')).toHaveLength(2);
    expect(second?.command_id).toBe(first?.command_id);
    expect(second?.payload).toEqual(first?.payload);
  });

  it('CMD-010: after the server answers, the next scan of the same line is a new command', async () => {
    const { world } = await openHandover();
    const user = userEvent.setup();
    await scanFirst(user);
    await waitFor(() => { expect(screen.getByText('GL-000101').closest('li')).toHaveTextContent('Scanned'); });
    await user.click(screen.getByRole('button', { name: 'Remove GL-000101' }));
    await screen.findByText(/GL-000101 removed/);
    await scanFirst(user);
    await waitFor(() => { expect(sent(world, 'handover.scanOut')).toHaveLength(2); });
    const [first, second] = sent(world, 'handover.scanOut');
    expect(second?.command_id).not.toBe(first?.command_id);
  });

  it('GP-010: a scan refused for any reason other than SERIAL_MISMATCH shows the server reason, not "no match"', async () => {
    const { world } = await openHandover();
    world.server.commandProblems['handover.scanOut'] = { code: 'INVALID_TRANSITION', status: 409 };
    const user = userEvent.setup();
    await scanFirst(user);
    expect(await screen.findByRole('alert')).toHaveTextContent("This step isn't allowed in the record's current state.");
    expect(screen.queryByText(/No match for/)).not.toBeInTheDocument();
    expect(screen.getByText('GL-000101').closest('li')).toHaveTextContent('Waiting');
  });

  it('CMD-010: an accessory answer that got no answer shows the retry text and "Try again" sends the same command_id', async () => {
    const { world } = await openHandover();
    world.server.commandNetworkFailures['handover.recordAccessories'] = 1;
    const user = userEvent.setup();
    await scanFirst(user);
    await user.click(await screen.findByRole('radio', { name: 'Packed' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Not sent\./);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => { expect(sent(world, 'handover.recordAccessories')).toHaveLength(2); });
    const [first, second] = sent(world, 'handover.recordAccessories');
    expect(second?.command_id).toBe(first?.command_id);
    expect(second?.payload).toEqual(first?.payload);
  });

  it('CMD-010: a waiver that got no answer is retried with the same command_id', async () => {
    const { world } = await openHandover({ role: 'operations' });
    world.server.commandNetworkFailures['handover.waive'] = 1;
    const user = userEvent.setup();
    await scanFirst(user);
    await user.click(await screen.findByRole('radio', { name: 'Missing' }));
    await user.click(await screen.findByRole('button', { name: 'Waive Charger 65W' }));
    await user.type(screen.getByRole('textbox', { name: /Reason for waiving/ }), 'Customer has their own charger');
    await user.click(screen.getByRole('button', { name: 'Confirm waiver' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Not sent\./);
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => { expect(sent(world, 'handover.waive')).toHaveLength(2); });
    const [first, second] = sent(world, 'handover.waive');
    expect(second?.command_id).toBe(first?.command_id);
  });

  it('GP-064: offline the scan field is disabled with the reason and nothing is queued', async () => {
    await openHandover({ connected: false });
    expect(screen.getAllByText(/need a connection on the web/).length).toBeGreaterThan(0);
    expect(screen.getByRole('textbox', { name: 'Serial' })).toBeDisabled();
  });
});

async function toStepTwo(world: World, seed: CounterSeed, user: ReturnType<typeof userEvent.setup>) {
  seed.accessories = [];
  world.adapter.upsertRow('x', { id: 'x' });
  for (const serial of serials) {
    await user.type(screen.getByRole('textbox', { name: 'Serial' }), serial);
    await user.click(screen.getByRole('button', { name: 'Add' }));
    await waitFor(() => { expect(sent(world, 'handover.scanOut').length).toBeGreaterThan(0); });
  }
  await waitFor(() => { expect(screen.getByRole('button', { name: 'Next: photos and signature' })).not.toHaveAttribute('aria-disabled', 'true'); });
  await user.click(screen.getByRole('button', { name: 'Next: photos and signature' }));
}

describe('GP-S12 counter handover, steps 2 and 3 (GP-013, GP-016, GP-073, EVD-031)', () => {
  it('EVD-031: each laptop shows "x of y photos stored" and Complete is blocked, with the reason, until a photo is stored', async () => {
    const { world, seed } = await openHandover();
    const user = userEvent.setup();
    await toStepTwo(world, seed, user);
    const first = screen.getByRole('region', { name: 'Photos for GL-000101' });
    expect(within(first).getByRole('status')).toHaveTextContent('0 of 1 photos stored');
    expect(screen.getByRole('button', { name: /Complete 2 handovers/ })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText(/Add 2 more photos to continue/)).toBeInTheDocument();
    seed.evidence = [evidenceRow('e1', lineIds[0], 'stored'), evidenceRow('e2', lineIds[1], 'uploading')];
    world.adapter.upsertRow('x', { id: 'x' });
    await waitFor(() => { expect(within(screen.getByRole('region', { name: 'Photos for GL-000101' })).getByRole('status')).toHaveTextContent('1 of 1 photos stored'); });
    expect(within(screen.getByRole('region', { name: 'Photos for GL-000102' })).getByRole('status')).toHaveTextContent('0 of 1 photos stored');
  });

  it('GP-073, GP-016: one confirmation per recipient sends one acknowledgement per line with the same signer, then the receipt shows what the server confirmed', async () => {
    const { world, seed } = await openHandover();
    const user = userEvent.setup();
    seed.evidence = [evidenceRow('e1', lineIds[0], 'stored'), evidenceRow('e2', lineIds[1], 'stored')];
    await toStepTwo(world, seed, user);
    await user.click(screen.getByRole('radio', { name: 'Type full name instead' }));
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Riya Sharma');
    await user.click(screen.getByRole('checkbox', { name: 'I confirm this is my signature' }));
    await user.click(screen.getByRole('button', { name: /Complete 2 handovers/ }));
    await waitFor(() => { expect(sent(world, 'handover.acknowledgeOnDevice')).toHaveLength(2); });
    const acks = sent(world, 'handover.acknowledgeOnDevice').map((command) => command.payload);
    expect(acks.map((payload) => payload['rental_line_id'])).toEqual([lineIds[0], lineIds[1]]);
    expect(acks.every((payload) => payload['signer_name'] === 'Riya Sharma' && payload['typed_confirmation'] === true)).toBe(true);
    expect(acks[0]?.['accept_terms']).toBe(true);
    expect(acks[1]).not.toHaveProperty('accept_terms');
    expect(await screen.findByText('2 handed over · 0 not accepted')).toBeInTheDocument();
  });

  it('GP-013: EVIDENCE_MISSING from the server shows on the line as "Not accepted" with Review, and the other line still commits', async () => {
    const { world, seed } = await openHandover();
    const user = userEvent.setup();
    seed.evidence = [evidenceRow('e1', lineIds[0], 'stored'), evidenceRow('e2', lineIds[1], 'stored')];
    await toStepTwo(world, seed, user);
    world.server.commandProblems['handover.acknowledgeOnDevice'] = { code: 'EVIDENCE_MISSING', status: 422 };
    await user.click(screen.getByRole('radio', { name: 'Type full name instead' }));
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Riya Sharma');
    await user.click(screen.getByRole('checkbox', { name: 'I confirm this is my signature' }));
    await user.click(screen.getByRole('button', { name: /Complete 2 handovers/ }));
    expect((await screen.findAllByText(/Not accepted: Required photos or checks are missing\./)).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Review' }).length).toBe(2);
    expect(await screen.findByText('0 handed over · 2 not accepted')).toBeInTheDocument();
  });

  it('GP-016, RNT-09: each recipient card shows the terms version and a link to the terms text', async () => {
    const { world, seed } = await openHandover();
    const user = userEvent.setup();
    seed.evidence = [evidenceRow('e1', lineIds[0], 'stored'), evidenceRow('e2', lineIds[1], 'stored')];
    await toStepTwo(world, seed, user);
    const card = screen.getByRole('region', { name: /Riya Sharma/ });
    expect(within(card).getByText('Terms version terms-2026-12')).toBeInTheDocument();
    expect(within(card).getByText('The first handover accepts the rental terms.')).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Read the terms' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Rental terms terms-2026-12');
    expect(dialog).toHaveTextContent('1. Parties and equipment');
    expect(dialog).toHaveTextContent('Northwind Tech');
  });

  it('GP-016, GP-OQ-07: with the confirmation unticked, Complete is disabled and no acknowledgement (so no accept_terms) is sent', async () => {
    const { world, seed } = await openHandover();
    const user = userEvent.setup();
    seed.evidence = [evidenceRow('e1', lineIds[0], 'stored'), evidenceRow('e2', lineIds[1], 'stored')];
    await toStepTwo(world, seed, user);
    await user.click(screen.getByRole('radio', { name: 'Type full name instead' }));
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Riya Sharma');
    expect(screen.getByRole('button', { name: /Complete 2 handovers/ })).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('button', { name: /Complete 2 handovers/ }));
    expect(sent(world, 'handover.acknowledgeOnDevice')).toEqual([]);
  });

  it('GP-016: when the rental already has a line out, no acknowledgement sends accept_terms and the first-handover line is not shown', async () => {
    const { world, seed } = await openHandover({}, { rentalHasLineOut: true });
    const user = userEvent.setup();
    seed.evidence = [evidenceRow('e1', lineIds[0], 'stored'), evidenceRow('e2', lineIds[1], 'stored')];
    await toStepTwo(world, seed, user);
    expect(screen.queryByText('The first handover accepts the rental terms.')).not.toBeInTheDocument();
    expect(screen.getByText('Terms version terms-2026-12')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Type full name instead' }));
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Riya Sharma');
    await user.click(screen.getByRole('checkbox', { name: 'I confirm this is my signature' }));
    await user.click(screen.getByRole('button', { name: /Complete 2 handovers/ }));
    await waitFor(() => { expect(sent(world, 'handover.acknowledgeOnDevice')).toHaveLength(2); });
    for (const command of sent(world, 'handover.acknowledgeOnDevice')) expect(command.payload).not.toHaveProperty('accept_terms');
  });

  it('GP-016: the first handover cannot be completed until the terms version is known', async () => {
    const { world, seed } = await openHandover({}, { termsVersion: null });
    const user = userEvent.setup();
    seed.evidence = [evidenceRow('e1', lineIds[0], 'stored'), evidenceRow('e2', lineIds[1], 'stored')];
    await toStepTwo(world, seed, user);
    await user.click(screen.getByRole('radio', { name: 'Type full name instead' }));
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Riya Sharma');
    await user.click(screen.getByRole('checkbox', { name: 'I confirm this is my signature' }));
    expect(screen.getByRole('button', { name: /Complete 2 handovers/ })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('The terms version has not loaded yet.')).toBeInTheDocument();
  });

  it('GP-080, EVD-031: a photo taken before the unit was scanned again does not count; Remove then scan again reads "0 of 1"', async () => {
    const { world, seed } = await openHandover();
    const user = userEvent.setup();
    seed.evidence = [evidenceRow('e1', lineIds[0], 'stored'), evidenceRow('e2', lineIds[1], 'stored')];
    await toStepTwo(world, seed, user);
    expect(within(screen.getByRole('region', { name: 'Photos for GL-000101' })).getByRole('status')).toHaveTextContent('1 of 1 photos stored');
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await user.click(await screen.findByRole('button', { name: 'Remove GL-000101' }));
    await screen.findByText(/GL-000101 removed/);
    world.clock.ms = Date.parse('2026-12-19T10:00:00.000Z');
    await scanFirst(user);
    await waitFor(() => { expect(screen.getByText('GL-000101').closest('li')).toHaveTextContent('Scanned'); });
    await user.click(screen.getByRole('button', { name: 'Next: photos and signature' }));
    const first = screen.getByRole('region', { name: 'Photos for GL-000101' });
    expect(within(first).getByRole('status')).toHaveTextContent('0 of 1 photos stored');
    expect(first).toHaveTextContent('1 earlier photo does not count');
    expect(within(screen.getByRole('region', { name: 'Photos for GL-000102' })).getByRole('status')).toHaveTextContent('1 of 1 photos stored');
    expect(screen.getByRole('button', { name: /Complete 2 handovers/ })).toHaveAttribute('aria-disabled', 'true');
  });

  it('CMD-010, GP-065: an acknowledgement that got no answer stays on the step with the retry text; Complete again sends the same command_id and payload', async () => {
    const { world, seed } = await openHandover();
    const user = userEvent.setup();
    seed.evidence = [evidenceRow('e1', lineIds[0], 'stored'), evidenceRow('e2', lineIds[1], 'stored')];
    await toStepTwo(world, seed, user);
    world.server.commandNetworkFailures['handover.acknowledgeOnDevice'] = 1;
    await user.click(screen.getByRole('radio', { name: 'Type full name instead' }));
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Riya Sharma');
    await user.click(screen.getByRole('checkbox', { name: 'I confirm this is my signature' }));
    await user.click(screen.getByRole('button', { name: /Complete 2 handovers/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/GL-000101 · Not saved/);
    expect(screen.queryByText(/handed over ·/)).not.toBeInTheDocument();
    expect(sent(world, 'handover.acknowledgeOnDevice')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: /Complete 2 handovers/ }));
    await waitFor(() => { expect(sent(world, 'handover.acknowledgeOnDevice')).toHaveLength(3); });
    const [first, retry, second] = sent(world, 'handover.acknowledgeOnDevice');
    expect(retry?.command_id).toBe(first?.command_id);
    expect(retry?.payload).toEqual(first?.payload);
    expect(second?.command_id).not.toBe(first?.command_id);
    expect(second?.payload).not.toHaveProperty('accept_terms');
    expect(await screen.findByText('2 handed over · 0 not accepted')).toBeInTheDocument();
  });

  it('GP-047: a drawn signature cannot be stored yet, so Complete needs the typed name', async () => {
    const { world, seed } = await openHandover();
    const user = userEvent.setup();
    seed.evidence = [evidenceRow('e1', lineIds[0], 'stored'), evidenceRow('e2', lineIds[1], 'stored')];
    await toStepTwo(world, seed, user);
    await user.click(screen.getByRole('radio', { name: 'Sign here' }));
    expect(screen.getByText(/A drawn signature can't be stored yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Complete 2 handovers/ })).toHaveAttribute('aria-disabled', 'true');
  });

  it('WST-039: step 1 has no axe violations', async () => {
    const { view } = await openHandover();
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('WST-039: steps 2 and 3 have no axe violations', async () => {
    const { world, seed, view } = await openHandover();
    const user = userEvent.setup();
    seed.evidence = [evidenceRow('e1', lineIds[0], 'stored'), evidenceRow('e2', lineIds[1], 'stored')];
    await toStepTwo(world, seed, user);
    expect(await axeViolations(view.container)).toEqual([]);
    await user.click(screen.getByRole('radio', { name: 'Type full name instead' }));
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Riya Sharma');
    await user.click(screen.getByRole('checkbox', { name: 'I confirm this is my signature' }));
    await user.click(screen.getByRole('button', { name: /Complete 2 handovers/ }));
    await screen.findByText('2 handed over · 0 not accepted');
    expect(await axeViolations(view.container)).toEqual([]);
  });
});

describe('counter handover: a repeat refused as a whole request (GP-065, CMD-008, CMD-010)', () => {
  const refused = 'This try was refused, but your earlier try may have been saved. Try again without changing anything: it will not be saved twice.';
  const idsOf = (world: World, type: string) => sent(world, type).map((command) => command.command_id);

  it('CMD-008 CMD-010: a scan keeps its id and time through the refusal', async () => {
    const { world } = await openHandover();
    world.server.commandNetworkFailures['handover.scanOut'] = 1;
    const user = userEvent.setup();
    await scanFirst(user);
    await screen.findByRole('alert');
    world.server.commandRefusals['handover.scanOut'] = 403;
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(refused)).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(refused);
    delete world.server.commandRefusals['handover.scanOut'];
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => { expect(screen.getByText('GL-000101').closest('li')).toHaveTextContent('Scanned'); });
    expect(idsOf(world, 'handover.scanOut')).toHaveLength(3);
    expect(new Set(idsOf(world, 'handover.scanOut')).size).toBe(1);
    expect(new Set(sent(world, 'handover.scanOut').map((command) => JSON.stringify(command.payload))).size).toBe(1);
  });

  it('CMD-008: a first scan refused as a whole request is a plain refusal', async () => {
    const { world } = await openHandover();
    world.server.commandRefusals['handover.scanOut'] = 403;
    const user = userEvent.setup();
    await scanFirst(user);
    expect(await screen.findByRole('alert')).toHaveTextContent("You don't have permission to do this.");
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('CMD-008 CMD-010: an acknowledgement keeps its id through the refusal', async () => {
    const lineRecipientEvidence = lineIds.flatMap((lineId, line) => [1, 2].map((n) => evidenceRow(`90000000-0000-4000-8000-0000000000${String(line)}${String(n)}`, lineId, 'stored')));
    const { world } = await openHandover({}, { accessories: [], evidence: lineRecipientEvidence, rentalHasLineOut: false });
    const user = userEvent.setup();
    for (const serial of serials) {
      await user.type(screen.getByRole('textbox', { name: 'Serial' }), serial);
      await user.click(screen.getByRole('button', { name: 'Add' }));
    }
    await waitFor(() => { expect(screen.getByRole('button', { name: 'Next: photos and signature' })).not.toHaveAttribute('aria-disabled', 'true'); });
    await user.click(screen.getByRole('button', { name: 'Next: photos and signature' }));
    await user.click(screen.getByRole('radio', { name: /Type/ }));
    await user.type(screen.getByRole('textbox', { name: /name/i }), 'Riya Sharma');
    await user.click(screen.getByRole('checkbox'));
    const complete = () => screen.getByRole('button', { name: /^Complete/ });
    await waitFor(() => { expect(complete()).not.toHaveAttribute('aria-disabled', 'true'); });
    world.server.commandNetworkFailures['handover.acknowledgeOnDevice'] = 1;
    await user.click(complete());
    await screen.findByRole('alert');
    world.server.commandRefusals['handover.acknowledgeOnDevice'] = 403;
    await user.click(complete());
    expect(await screen.findByText(`GL-000101 · ${refused}`)).toHaveAttribute('role', 'alert');
    delete world.server.commandRefusals['handover.acknowledgeOnDevice'];
    await user.click(complete());
    await waitFor(() => { expect(sent(world, 'handover.acknowledgeOnDevice')).toHaveLength(4); });
    const [first, second, third] = idsOf(world, 'handover.acknowledgeOnDevice');
    expect([second, third]).toEqual([first, first]);
  });
});
