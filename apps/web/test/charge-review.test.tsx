import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { Row } from '@gearlivo/sdk';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline, userId } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

const rentalId = '30000000-0000-4000-8000-0000000000a1';
const lineId = '40000000-0000-4000-8000-0000000000a1';
const customerId = '50000000-0000-4000-8000-0000000000a1';
const chargeId = '60000000-0000-4000-8000-0000000000a2';
const otherUser = '99999999-9999-4999-8999-999999999999';
const findingId = '80000000-0000-4000-8000-0000000000a1';
const actionId = '90000000-0000-4000-8000-0000000000a1';
const chargePath = `/v1/finance/charges/${chargeId}`;
const pendingPath = '/v1/finance/charges/pending-approval';
const moneyPath = `/v1/rentals/${rentalId}/money`;

const rentalRow: Row = {
  id: rentalId,
  status: 'active',
  rate_basis: 'daily',
  start_on: '2026-12-10',
  end_on: '2026-12-14',
  customer_id: customerId,
  row_version: 1,
  created_at: '2026-12-10T09:00:00.000Z',
  updated_at: '2026-12-10T09:00:00.000Z',
  customer_name: 'Sharma Traders',
  line_count: 1,
};

const lineRow: Row = {
  id: lineId,
  rental_id: rentalId,
  asset_id: '20000000-0000-4000-8000-0000000000a1',
  recipient_id: 'r1',
  status: 'delivered',
  start_on: '2026-12-10',
  end_on: '2026-12-14',
  rate_basis: 'daily',
  rate_paise: 50000,
  expected_deposit_paise: 500000,
  business_id: 'GL-000007',
  serial: 'SER-7',
  asset_state: 'rented',
  make: 'Dell',
  model_name: 'Latitude 5440',
  recipient_name: 'Asha Verma',
};

const memberRow: Row = { id: 'm2', user_id: otherUser, email: null, display_name: 'Meena Iyer', role: 'operations', status: 'active', joined_at: null, removed_at: null };

function charge(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    charge_id: chargeId,
    rental_id: rentalId,
    rental_line_id: lineId,
    kind: 'damage',
    state: 'proposed',
    amount_paise: 300000,
    estimate_paise: 250000,
    amount_reason: 'extra_damage',
    note: 'Cracked lid',
    effective_from: '2026-12-15',
    discrepancy_id: null,
    finding_id: findingId,
    action_id: null,
    proposed_by: otherUser,
    proposed_at: '2026-12-15T09:00:00.000Z',
    approver_type: null,
    decided_by: null,
    decided_at: null,
    decision_reason: null,
    self_approved: false,
    approval: { required: true, reason: 'threshold_met', threshold_paise: 200000, policy_version: 4 },
    solo_eligible: false,
    ...extra,
  };
}

async function setup(data: Record<string, unknown> = charge(), options: WorldOptions = {}, rental: Row = rentalRow) {
  const world = await createWorld(options);
  world.adapter.onQuery(/FROM rental r LEFT JOIN customer c ON c.id = r.customer_id[^]*r.id = \?/, () => [rental]);
  world.adapter.onQuery(/FROM rental_line l/, () => [lineRow]);
  world.adapter.onQuery(/FROM member/, () => [memberRow]);
  world.server.getBodies[chargePath] = data;
  return world;
}

async function openPage(data: Record<string, unknown> = charge(), options: WorldOptions = {}, rental: Row = rentalRow) {
  const world = await setup(data, options, rental);
  const view = world.open(`/finance/charges/${chargeId}`);
  await screen.findByRole('heading', { level: 1, name: 'Review charge' });
  return { world, view };
}

interface Sent {
  readonly command_id: string;
  readonly type: string;
  readonly payload: Record<string, unknown>;
}

function sent(world: World, type: string): Sent[] {
  return world.requests
    .filter((request) => request.path === '/v1/commands/batch')
    .flatMap((request) => (request.body as { commands: Sent[] }).commands)
    .filter((command) => command.type === type);
}

function first(elements: readonly HTMLElement[]): HTMLElement {
  const [element] = elements;
  if (element === undefined) throw new Error('there is nothing to pick');
  return element;
}

const approveButton = () => screen.findByRole('button', { name: 'Approve and bill' });

describe('charge review (RF-S08)', () => {
  it('RF-023 RF-S08: shows the unit, customer, proposer, estimate against amount, reason, link and the approval rule with its version', async () => {
    await openPage();
    expect(await screen.findByText('Damage · GL-000007')).toBeInTheDocument();
    expect(await screen.findByText('Sharma Traders')).toBeInTheDocument();
    expect(await screen.findByText('Meena Iyer')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Amount' })).toHaveTextContent(/₹2,500(\.00)?.*₹3,000(\.00)?.*Extra damage/);
    expect(screen.getByRole('region', { name: 'Linked evidence' })).toHaveTextContent(findingId);
    expect(screen.getByRole('region', { name: 'Approval rule' })).toHaveTextContent(/Needs approval: ₹2,000(\.00)? or more/);
    expect(screen.getByRole('region', { name: 'Approval rule' })).toHaveTextContent('Policy version 4');
  });

  it('RF-022: the photos of a linked action are shown', async () => {
    const world = await setup(charge({ kind: 'service', finding_id: null, action_id: actionId }));
    world.adapter.onQuery(/FROM smart_action a WHERE a.id/, () => [{ id: actionId, type: 'REPAIR', state: 'completed', row_version: 1 }]);
    world.adapter.onQuery(/FROM evidence_item WHERE action_id/, () => [{ id: 'e1', kind: 'photo', step: 'repair', status: 'stored' }]);
    world.open(`/finance/charges/${chargeId}`);
    expect(await screen.findByRole('img', { name: 'Photo 1 of the linked action' })).toBeInTheDocument();
  });

  it('RF-026: the owner approves and sends one charge.approve with no solo approval', async () => {
    const { world } = await openPage();
    await userEvent.click(await approveButton());
    expect(await screen.findByText('Charge approved and billed')).toBeInTheDocument();
    const commands = sent(world, 'charge.approve');
    expect(commands).toHaveLength(1);
    expect(commands[0]?.payload).toEqual({ charge_id: chargeId });
    expect(world.router?.state.location.href).toBe(`/rentals/${rentalId}`);
    // Shown once: a reload or Back must not say it again.
    await waitFor(() => {
      expect(world.router?.history.location.state).not.toHaveProperty('moneyNotice');
    });
    expect(screen.getByText('Charge approved and billed')).toBeInTheDocument();
  });

  it('RF-026: a proposer who is not the only approver sees why Approve is off, and can withdraw', async () => {
    const { world } = await openPage(charge({ proposed_by: userId }));
    const approve = await approveButton();
    expect(approve).toHaveAttribute('aria-disabled', 'true');
    expect(approve).toHaveAccessibleDescription('You proposed this. Another person must approve.');
    await userEvent.click(approve);
    expect(sent(world, 'charge.approve')).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Withdraw' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Withdraw this charge?' });
    expect(within(dialog).queryByRole('combobox')).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Withdraw' }));
    expect(await screen.findByText('Charge withdrawn')).toBeInTheDocument();
    expect(sent(world, 'charge.reject')[0]?.payload).toEqual({ charge_id: chargeId, reason_code: 'withdrawn' });
  });

  it('RF-027: operations can withdraw its own proposal but never approve or reject another', async () => {
    await openPage(charge({ proposed_by: userId }), { role: 'operations' });
    expect(await screen.findByRole('button', { name: 'Withdraw' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve and bill' })).toBeNull();
  });

  it('RF-027: operations viewing another proposal has no decision', async () => {
    await openPage(charge(), { role: 'operations' });
    await screen.findByText('Damage · GL-000007');
    for (const name of ['Approve and bill', 'Reject', 'Withdraw']) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it.each(['warehouse', 'technician'] as const)('RF-051: %s cannot open the route and no charge is read', async (role) => {
    const world = await setup(charge(), { role });
    world.open(`/finance/charges/${chargeId}`);
    expect(await screen.findByRole('heading', { name: /access/i })).toBeInTheDocument();
    expect(world.requests.some((request) => request.path === chargePath)).toBe(false);
  });

  it('RF-027: rejecting needs one of the contract reasons, and sends it', async () => {
    const { world } = await openPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Reject' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Reject this charge?' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Pick a reason to continue');
    expect(sent(world, 'charge.reject')).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('combobox', { name: /Reason/ }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Not chargeable', 'Wrong amount', 'Waived']);
    await userEvent.click(screen.getByRole('option', { name: 'Waived' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Reject' }));
    expect(await screen.findByText('Charge rejected')).toBeInTheDocument();
    expect(sent(world, 'charge.reject')[0]?.payload).toEqual({ charge_id: chargeId, reason_code: 'waived' });
  });

  it('WSP-053 WSP-054 WSP-055: a solo owner gives a reason of 10 to 200 characters and confirms', async () => {
    const { world } = await openPage(charge({ proposed_by: userId, solo_eligible: true }));
    await userEvent.click(await approveButton());
    const dialog = await screen.findByRole('dialog', { name: 'Approve your own charge?' });
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Reason/ }), 'too short');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    expect(sent(world, 'charge.approve')).toHaveLength(0);
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Reason/ }), ' but now long enough');
    await userEvent.click(within(dialog).getByRole('checkbox'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Charge approved and billed')).toBeInTheDocument();
    expect(sent(world, 'charge.approve')[0]?.payload).toEqual({ charge_id: chargeId, soloApproval: { reason: 'too short but now long enough', confirmed: true } });
  });

  it('WSP-055: a second approver who has joined is named by the server, and the charge is read again', async () => {
    const { world } = await openPage(charge({ proposed_by: userId, solo_eligible: true }));
    world.server.commandProblems['charge.approve'] = { code: 'FORBIDDEN', status: 403, extensions: { reason: 'separation_of_duties' } };
    await userEvent.click(await approveButton());
    const dialog = await screen.findByRole('dialog', { name: 'Approve your own charge?' });
    await userEvent.type(within(dialog).getByRole('textbox', { name: /Reason/ }), 'the only person on duty');
    await userEvent.click(within(dialog).getByRole('checkbox'));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You proposed this, so another person must approve it.');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(world.requests.filter((request) => request.path === chargePath).length).toBeGreaterThan(1);
  });

  it('RF-019 RF-052: an approval with no answer is retried with the same command_id', async () => {
    const { world } = await openPage();
    world.server.commandNetworkFailures['charge.approve'] = 1;
    await userEvent.click(await approveButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('it will not be recorded twice');
    await userEvent.click(await approveButton());
    expect(await screen.findByText('Charge approved and billed')).toBeInTheDocument();
    const commands = sent(world, 'charge.approve');
    expect(commands).toHaveLength(2);
    expect(commands[1]?.command_id).toBe(commands[0]?.command_id);
  });

  it('RF-019: a rejection with no answer is retried with the same command_id', async () => {
    const { world } = await openPage(charge({ proposed_by: userId }));
    world.server.commandNetworkFailures['charge.reject'] = 1;
    await userEvent.click(await screen.findByRole('button', { name: 'Withdraw' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Withdraw' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('it will not be recorded twice');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Withdraw' }));
    expect(await screen.findByText('Charge withdrawn')).toBeInTheDocument();
    const commands = sent(world, 'charge.reject');
    expect(commands).toHaveLength(2);
    expect(commands[1]?.command_id).toBe(commands[0]?.command_id);
  });

  it('RF-027: a charge decided by someone else answers the invalid step and then shows the decision', async () => {
    const { world } = await openPage();
    world.server.commandProblems['charge.approve'] = { code: 'INVALID_TRANSITION', status: 409 };
    const approve = await approveButton();
    world.server.getBodies[chargePath] = charge({ state: 'rejected', approver_type: 'user', decided_by: otherUser, decided_at: '2026-12-16T09:00:00.000Z', decision_reason: 'not_chargeable' });
    await userEvent.click(approve);
    expect(await screen.findByText('Rejected. Nothing was billed.')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent("This step isn't allowed");
    expect(screen.queryByRole('button', { name: 'Approve and bill' })).toBeNull();
  });

  it('WSP-054: an already approved charge shows who decided and the self-approved flag, with no decision', async () => {
    await openPage(charge({ state: 'posted', approver_type: 'user', decided_by: userId, decided_at: '2026-12-16T09:00:00.000Z', self_approved: true }));
    expect(await screen.findByText('Approved and billed')).toBeInTheDocument();
    expect(screen.getByText('Self-approved (only approver)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Approve|Reject|Withdraw/ })).toBeNull();
  });

  it('RF-021: on a cancelled rental the proposal can be rejected but not approved', async () => {
    await openPage(charge(), {}, { ...rentalRow, status: 'cancelled' });
    const approve = await approveButton();
    await waitFor(() => {
      expect(approve).toHaveAccessibleDescription('Rental cancelled: this proposal cannot be billed');
    });
    expect(approve).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: 'Reject' })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('RF-054: when only the server cannot be reached, the review offers a retry', async () => {
    const world = await setup();
    world.server.unreachablePaths.add(chargePath);
    world.open(`/finance/charges/${chargeId}`);
    const retry = await screen.findByRole('button', { name: /try again|retry/i });
    world.server.unreachablePaths.clear();
    await userEvent.click(retry);
    await waitFor(() => {
      expect(screen.queryByText('Money figures need a connection.')).toBeNull();
    });
    expect(screen.getByRole('button', { name: 'Reject' })).toBeInTheDocument();
  });

  it('RF-054: offline, the figures are unavailable and both decisions are off with the reason', async () => {
    stubOnline(false);
    const { world } = await openPage(charge(), { connected: false });
    expect(await screen.findByText('Money figures need a connection.')).toBeInTheDocument();
    for (const name of ['Approve and bill', 'Reject']) {
      const button = screen.getByRole('button', { name });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).toHaveAccessibleDescription(/connection/i);
      await userEvent.click(button);
    }
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(sent(world, 'charge.approve')).toHaveLength(0);
  });

  it('RF-050: an unknown charge is not found', async () => {
    const world = await createWorld();
    world.open(`/finance/charges/${chargeId}`);
    expect(await screen.findByText("We can't find that.")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve and bill' })).toBeNull();
  });

  it('RFT-065: the page has no axe violations', async () => {
    const { view } = await openPage();
    await approveButton();
    expect(await axeViolations(view.container)).toEqual([]);
  });
});

describe('charge review entry points', () => {
  const money = {
    rental_id: rentalId,
    billed_paise: 0,
    collected_paise: 0,
    net_paise: 0,
    due_paise: 0,
    credit_paise: 0,
    includes_tax: false,
    estimated_paise: 300000,
    deposit_held_paise: 0,
    charges: [charge()],
    payments: [],
    estimated: [{ source: 'proposed_charge', rental_id: rentalId, charge_id: chargeId, kind: 'damage', amount_paise: 300000 }],
  };

  it('RF-061: a proposed row on the rental opens the review as a sheet, and closing returns to the row', async () => {
    const world = await setup();
    world.server.getBodies[moneyPath] = money;
    world.open(`/rentals/${rentalId}`);
    const review = await screen.findByRole('button', { name: /^Review Damage · GL-000007/ });
    await userEvent.click(review);
    const sheet = await screen.findByRole('dialog', { name: 'Review charge' });
    await within(sheet).findByRole('button', { name: 'Approve and bill' });
    expect(await axeViolations(sheet)).toEqual([]);
    await userEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.getByRole('button', { name: /^Review Damage/ })).toHaveFocus();
  });

  it('RF-061: approving in the sheet closes it and says so on the rental', async () => {
    const world = await setup();
    world.server.getBodies[moneyPath] = money;
    world.open(`/rentals/${rentalId}`);
    await userEvent.click(await screen.findByRole('button', { name: /^Review Damage/ }));
    await userEvent.click(await approveButton());
    const panel = await screen.findByRole('region', { name: 'Money' });
    expect(await within(panel).findByText('Charge approved and billed')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('RF-057 WSP-053: a pending charge waits on the approvals page and opens the same sheet', async () => {
    const world = await setup();
    world.server.getBodies['/v1/deposits/pending-adjustments'] = { items: [] };
    world.server.getBodies[pendingPath] = { items: [{ charge_id: chargeId, kind: 'damage', rental_id: rentalId, since: '2026-12-15T09:00:00.000Z', solo_eligible: true, amount_paise: 300000 }] };
    world.open('/actions/approvals');
    expect(await screen.findByText('Only you can approve this')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^Review Damage/ }));
    expect(await screen.findByRole('dialog', { name: 'Review charge' })).toBeInTheDocument();
  });

  function hold(world: World): () => void {
    let release: () => void = () => undefined;
    world.server.commandHold = new Promise((resolve) => {
      release = resolve;
    });
    return release;
  }

  it('RF-061: a slow approval that answers after its sheet was closed does not close the next review or claim it was approved', async () => {
    const secondId = chargeId.replace(/1$/, '2');
    const world = await setup();
    world.server.getBodies[moneyPath] = { ...money, charges: [charge(), charge({ charge_id: secondId, kind: 'service', amount_paise: 100000 })], estimated: [...money.estimated, { source: 'proposed_charge', rental_id: rentalId, charge_id: secondId, kind: 'service', amount_paise: 100000 }] };
    world.server.getBodies[chargePath.replace(chargeId, secondId)] = charge({ charge_id: secondId, kind: 'service', amount_paise: 100000 });
    const release = hold(world);
    world.open(`/rentals/${rentalId}`);
    await userEvent.click(await screen.findByRole('button', { name: /^Review Damage/ }));
    await userEvent.click(await approveButton());
    await userEvent.click(within(screen.getByRole('dialog', { name: 'Review charge' })).getByRole('button', { name: 'Close' }));
    await userEvent.click(await screen.findByRole('button', { name: /^Review Service/ }));
    await approveButton();
    const reads = world.requests.filter((request) => request.path === moneyPath).length;
    release();
    await waitFor(() => {
      expect(world.requests.filter((request) => request.path === moneyPath).length).toBeGreaterThan(reads);
    });
    expect(screen.getByRole('dialog', { name: 'Review charge' })).toBeInTheDocument();
    expect(screen.queryByText('Charge approved and billed')).toBeNull();
  });

  it('RF-061: a slow approval does not pull the user back from a page they have moved to', async () => {
    const world = await setup();
    const release = hold(world);
    world.open(`/finance/charges/${chargeId}`);
    await userEvent.click(await approveButton());
    await userEvent.click(within(screen.getByRole('navigation', { name: /breadcrumb/i })).getByRole('link', { name: 'Rentals' }));
    await waitFor(() => {
      expect(screen.queryByRole('heading', { level: 1, name: 'Review charge' })).toBeNull();
    });
    release();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText('Charge approved and billed')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Money' })).toBeNull();
  });

  it('RF-061: after a decision in the sheet, focus goes to the notice that says what happened', async () => {
    const world = await setup();
    world.server.getBodies[moneyPath] = money;
    world.open(`/rentals/${rentalId}`);
    await userEvent.click(await screen.findByRole('button', { name: /^Review Damage/ }));
    await userEvent.click(await approveButton());
    const notice = await screen.findByText('Charge approved and billed');
    await waitFor(() => {
      expect(notice.closest('[role="status"]')).toHaveFocus();
    });
  });

  it('RF-057 GP-079: deposit deductions stay open for a decision when the pending charges cannot be read', async () => {
    const world = await setup();
    world.server.getBodies['/v1/deposits/pending-adjustments'] = { items: [{ adjustment_id: findingId, rental_id: rentalId, since: '2026-12-15T09:00:00.000Z', solo_eligible: false, amount_paise: 50000 }] };
    world.open('/actions/approvals');
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Approve' })).toBeInTheDocument();
  });

  it('RF-054: offline, the approvals page does not claim that nothing is waiting', async () => {
    stubOnline(false);
    const world = await setup(charge(), { connected: false });
    world.open('/actions/approvals');
    expect(await screen.findByText('Money figures need a connection.')).toBeInTheDocument();
    expect(screen.queryByText('Nothing is waiting for your approval.')).toBeNull();
  });
});

describe('a decision sent again and refused as a whole request (RF-043, RF-052, CMD-008, CMD-010)', () => {
  const noAnswer = 'No answer from the server, so your decision may or may not be saved. If the charge still waits for a decision, send the same one again: it will not be recorded twice.';
  const refused = 'This try was not accepted. Your earlier decision may still have been saved. If the charge still waits for a decision, send the same one again.';
  const chargeReads = (world: World) => world.requests.filter((request) => request.path === chargePath).length;

  async function decide(type: 'charge.approve' | 'charge.reject') {
    const { world } = await openPage();
    if (type === 'charge.approve') return { world, send: async () => userEvent.click(await approveButton()) };
    await userEvent.click(await screen.findByRole('button', { name: 'Reject' }));
    await userEvent.click(screen.getByRole('combobox'));
    await userEvent.click(first(screen.getAllByRole('option')));
    return { world, send: async () => userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Reject' })) };
  }

  for (const type of ['charge.approve', 'charge.reject'] as const) {
    it(`RF-052 CMD-010: ${type} reads the charge again after no answer and after a refused repeat, keeping one id`, async () => {
      const { world, send } = await decide(type);
      world.server.commandNetworkFailures[type] = 1;
      let seen = chargeReads(world);
      await send();
      expect(await screen.findByText(noAnswer)).toHaveAttribute('role', 'alert');
      await waitFor(() => { expect(chargeReads(world)).toBeGreaterThan(seen); });
      world.server.commandRefusals[type] = 403;
      seen = chargeReads(world);
      await send();
      expect(await screen.findByText(refused)).toHaveAttribute('role', 'alert');
      await waitFor(() => { expect(chargeReads(world)).toBeGreaterThan(seen); });
      Reflect.deleteProperty(world.server.commandRefusals, type);
      await send();
      await waitFor(() => { expect(sent(world, type)).toHaveLength(3); });
      await waitFor(() => { expect(screen.queryByText(refused)).toBeNull(); });
      expect(new Set(sent(world, type).map((command) => command.command_id)).size).toBe(1);
    });
  }

  it('RF-043: the message stays when the charge cannot be read again', async () => {
    const { world } = await openPage();
    world.server.commandNetworkFailures['charge.approve'] = 1;
    const button = await approveButton();
    world.server.unreachablePaths.add(chargePath);
    await userEvent.click(button);
    expect(await screen.findByText(noAnswer)).toHaveAttribute('role', 'alert');
    expect(await screen.findByRole('button', { name: /try again|retry/i })).toBeInTheDocument();
    expect(screen.getByText(noAnswer)).toBeInTheDocument();
  });
});
