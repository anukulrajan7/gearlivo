import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { actionId, actionRow, rentalId, seedActions, lastButton } from './actions-seed.ts';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

const adjustmentId = '80000000-0000-4000-8000-000000000001';

function sent(world: World): { type: string; payload: Record<string, unknown> }[] {
  return world.requests.filter((request) => request.path === '/v1/commands/batch').flatMap((request) => (request.body as { commands: { type: string; payload: Record<string, unknown> }[] }).commands);
}

async function open(options: WorldOptions = {}, items: unknown[] = [{ adjustment_id: adjustmentId, rental_id: rentalId, since: '2026-12-16T09:00:00.000Z', solo_eligible: false, amount_paise: 150000 }], proposed = false) {
  const world = await createWorld(options);
  seedActions(world, proposed ? { proposed: [actionRow(actionId, 'DELIVER', 'proposed')] } : {});
  world.server.getBodies['/v1/deposits/pending-adjustments'] = { items };
  world.server.getBodies['/v1/finance/charges/pending-approval'] = { items: [] };
  const view = world.open('/actions/approvals');
  await screen.findByRole('heading', { level: 1, name: 'Needs your approval' });
  return { world, view };
}

describe('approve or reject a proposal (SA-S04)', () => {
  it('GP-077: a deposit deduction waits as a proposal card with its amount; Approve sends the decision once', async () => {
    const user = userEvent.setup();
    const { world } = await open();
    const card = await screen.findByRole('group', { name: 'Deposit deduction on a rental' });
    expect(within(card).getByText(/1,500/)).toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Approve' }));
    await waitFor(() => {
      expect(sent(world)).toHaveLength(1);
    });
    expect(sent(world)[0]).toMatchObject({ type: 'deposit.adjust.approve', payload: { adjustment_id: adjustmentId } });
    expect(await screen.findByText('Approved')).toBeInTheDocument();
  });

  it('GP-079: Reject asks for a typed reason inside a confirm and sends it', async () => {
    const user = userEvent.setup();
    const { world } = await open();
    const card = await screen.findByRole('group', { name: 'Deposit deduction on a rental' });
    await user.click(within(card).getByRole('button', { name: 'Reject' }));
    await user.click(lastButton('Reject'));
    expect(await screen.findByText('Pick a reason to continue')).toBeInTheDocument();
    expect(sent(world)).toHaveLength(0);
    await user.click(screen.getByRole('combobox', { name: /Reason/ }));
    await user.click(await screen.findByRole('option', { name: 'Not justified' }));
    await user.click(lastButton('Reject'));
    await waitFor(() => {
      expect(sent(world)).toHaveLength(1);
    });
    expect(sent(world)[0]).toMatchObject({ type: 'deposit.adjust.reject', payload: { adjustment_id: adjustmentId, reason_code: 'not_justified' } });
  });

  it('SA-025: the server refuses the proposer deciding their own proposal and the page shows the refusal', async () => {
    const user = userEvent.setup();
    const { world } = await open();
    world.server.commandRejection = 'FORBIDDEN';
    await user.click(within(await screen.findByRole('group', { name: 'Deposit deduction on a rental' })).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/permission|allowed/i);
  });

  it('SA-S04: deciding is online-only, so offline the reason shows and nothing is sent', async () => {
    const user = userEvent.setup();
    const { world } = await open({ connected: false });
    const card = await screen.findByRole('group', { name: 'Deposit deduction on a rental' });
    expect(within(card).getAllByText('Needs connection').length).toBeGreaterThan(0);
    const approve = within(card).getByRole('button', { name: 'Approve' });
    expect(approve).toHaveAttribute('aria-disabled', 'true');
    await user.click(approve);
    expect(sent(world)).toHaveLength(0);
  });

  it('SA-S04: a proposed action opens its detail; nothing here approves it, because the four enabled types never wait', async () => {
    await open({}, [], true);
    const link = await screen.findByRole('link', { name: 'Open' });
    expect(link).toHaveAttribute('href', `/actions/${actionId}`);
  });

  it('SA-S04: nothing waiting reads as an all-clear', async () => {
    await open({}, []);
    expect(await screen.findByText('Nothing is waiting for your approval.')).toBeInTheDocument();
  });

  it('SA-S04: warehouse and technician get the 403 page; operations may open it', async () => {
    for (const role of ['warehouse', 'technician'] as const) {
      const world = await createWorld({ role });
      seedActions(world, {});
      const view = world.open('/actions/approvals');
      expect(await screen.findByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeInTheDocument();
      view.unmount();
    }
    await open({ role: 'operations' });
  });

  it('SA-S04: no axe violations with a proposal on screen', async () => {
    const { view } = await open();
    await screen.findByRole('group', { name: 'Deposit deduction on a rental' });
    expect(await axeViolations(view.container)).toEqual([]);
  });
});
