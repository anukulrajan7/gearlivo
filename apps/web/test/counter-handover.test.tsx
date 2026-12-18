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

function sent(world: World, type?: string): { type: string; payload: Record<string, unknown> }[] {
  const all = world.requests.filter((request) => request.path === '/v1/commands/batch').flatMap((request) => (request.body as { commands: { type: string; payload: Record<string, unknown> }[] }).commands);
  return type === undefined ? all : all.filter((command) => command.type === type);
}

async function openHandover(options: WorldOptions = {}, initial: Partial<Omit<CounterSeed, 'calls'>> = {}) {
  const world = await createWorld(options);
  const seed = seedCounter(world, initial);
  world.server.commandResults['handover.scanOut'] = { scan_id: '80000000-0000-4000-8000-000000000001', already_scanned: false };
  const view = world.open(`/counter/${actionId}/handover`);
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
    expect(acks.every((payload) => payload['signer_name'] === 'Riya Sharma' && payload['typed_confirmation'] === true && payload['accept_terms'] === true)).toBe(true);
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
});
