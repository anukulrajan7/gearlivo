import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { Row } from '@gearlivo/sdk';
import { axeViolations, createWorld, expectNoMissingKeys, inviteId, memberId, stubOnline, userId } from './harness.tsx';
import type { World } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

const arjunId = '66666666-6666-4666-8666-666666666666';
const priyaId = '77777777-7777-4777-8777-777777777777';

interface Seed {
  readonly members: readonly Row[];
  readonly invites: readonly Row[];
}

function member(id: string, name: string, role: string, email: string | null = `${name.split(' ')[0]?.toLowerCase() ?? 'x'}@acme.in`, status = 'active'): Row {
  return { id, user_id: `user-${id}`, email, display_name: name, role, status, joined_at: '2026-11-03T08:00:00.000Z', removed_at: null };
}

const sanaInvite: Row = { id: inviteId, email: 'sana@acme.in', role: 'technician', invited_by: userId, expires_at: '2026-12-24T10:00:00.000Z', resend_count: 0, created_at: '2026-12-17T09:00:00.000Z' };

function seed(world: World, data: Seed): void {
  const active = data.members.filter((row) => row['status'] === 'active');
  world.adapter.onQuery(/COUNT\(\*\) AS owners FROM member/, () => [{ owners: active.filter((row) => row['role'] === 'owner').length }]);
  world.adapter.onQuery(/FROM member WHERE id = \?/, (_sql, params) => data.members.filter((row) => row['id'] === params[0]));
  world.adapter.onQuery(/FROM member/, () => active);
  world.adapter.onQuery(/FROM invite/, () => data.invites);
}

const ravi = member(memberId, 'Ravi Kumar', 'owner', 'ravi@acme.in');
const arjun = member(arjunId, 'Arjun Kapoor', 'warehouse');
const priya = member(priyaId, 'Priya Rao', 'owner');

interface Sent {
  readonly type: string;
  readonly payload: unknown;
}

function sentCommands(world: World): Sent[] {
  return world.requests
    .filter((request) => request.path === '/v1/commands/batch')
    .flatMap((request) => (request.body as { commands: Sent[] }).commands);
}

describe('team list (WSP-S06, WSP-S07)', () => {
  it('WST-037: the owner sees every member with email and role, an Invite member button and the pending invites with Resend and Revoke', async () => {
    const world = await createWorld({ role: 'owner' });
    seed(world, { members: [ravi, arjun], invites: [sanaInvite] });
    world.open('/settings/team');
    const table = await screen.findByRole('table', { name: 'Team members' });
    expect(within(table).getByRole('link', { name: 'Arjun Kapoor' })).toHaveAttribute('href', `/settings/team/${arjunId}`);
    expect(within(table).getByRole('cell', { name: 'arjun@acme.in' })).toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: 'Warehouse' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Invite member' })).toBeInTheDocument();
    const pending = (await screen.findByRole('heading', { name: 'Pending invites (1)' })).closest('section');
    if (pending === null) throw new Error('no pending section');
    expect(within(pending).getByText('sana@acme.in')).toBeInTheDocument();
    expect(within(pending).getByRole('button', { name: 'Resend invite to sana@acme.in' })).toBeInTheDocument();
    expect(within(pending).getByRole('button', { name: 'Revoke invite to sana@acme.in' })).toBeInTheDocument();
  });

  it('WST-037: operations sees the same table read-only: no Invite, no links, no pending invites; warehouse and technician get the 403 page', async () => {
    const world = await createWorld({ role: 'operations' });
    seed(world, { members: [ravi, member(arjunId, 'Arjun Kapoor', 'warehouse', null)], invites: [sanaInvite] });
    const view = world.open('/settings/team');
    const table = await screen.findByRole('table', { name: 'Team members' });
    expect(within(table).getByText('Arjun Kapoor')).toBeInTheDocument();
    expect(within(table).queryByRole('link')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Invite member' })).toBeNull();
    expect(screen.queryByRole('heading', { name: /Pending invites/ })).toBeNull();
    view.unmount();
    for (const role of ['warehouse', 'technician'] as const) {
      const other = await createWorld({ role });
      const page = other.open('/settings/team');
      expect(await screen.findByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeInTheDocument();
      expect(screen.queryByRole('table')).toBeNull();
      page.unmount();
    }
  });

  it('WST-036: a one-person team shows its single row and the invite hint; operations cannot open a member', async () => {
    const world = await createWorld({ role: 'owner' });
    seed(world, { members: [ravi], invites: [] });
    const view = world.open('/settings/team');
    expect(await screen.findByText('Invite your warehouse, delivery and repair staff. Each sees only what their role needs.')).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Ravi Kumar' })).toBeInTheDocument();
    view.unmount();
    const operations = await createWorld({ role: 'operations' });
    seed(operations, { members: [ravi, arjun], invites: [] });
    operations.open(`/settings/team/${arjunId}`);
    expect(await screen.findByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeInTheDocument();
  });

  it('WSP-S07: Send invite sends member.invite with the lower-cased email and the chosen role, closes the dialog and says so', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seed(world, { members: [ravi], invites: [] });
    world.open('/settings/team');
    await user.click(await screen.findByRole('button', { name: 'Invite member' }));
    const dialog = await screen.findByRole('dialog', { name: 'Invite a team member' });
    expect(within(dialog).getByText("They'll get an email from Gearlivo. The link works for 7 days.")).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox', { name: /Email/ }), 'Sana@Acme.in');
    await user.click(within(dialog).getByRole('radio', { name: 'Warehouse: dispatch, returns and handovers' }));
    await user.click(within(dialog).getByRole('button', { name: 'Send invite' }));
    expect(await screen.findByText('Invite sent to sana@acme.in')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sentCommands(world)).toHaveLength(1);
    expect(sentCommands(world)[0]).toMatchObject({ type: 'member.invite', payload: { email: 'sana@acme.in', role: 'warehouse' } });
  });

  it('WSP-S07: a malformed email is not sent and the error is linked to the field; ALREADY_MEMBER keeps the dialog open with its message', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seed(world, { members: [ravi], invites: [] });
    world.open('/settings/team');
    await user.click(await screen.findByRole('button', { name: 'Invite member' }));
    const dialog = await screen.findByRole('dialog', { name: 'Invite a team member' });
    await user.type(within(dialog).getByRole('textbox', { name: /Email/ }), 'not-an-email');
    await user.click(within(dialog).getByRole('button', { name: 'Send invite' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Fix 1 problem to continue');
    expect(within(dialog).getByRole('textbox', { name: /Email/ })).toBeInvalid();
    expect(sentCommands(world)).toHaveLength(0);

    world.server.commandRejection = 'ALREADY_MEMBER';
    await user.clear(within(dialog).getByRole('textbox', { name: /Email/ }));
    await user.type(within(dialog).getByRole('textbox', { name: /Email/ }), 'arjun@acme.in');
    await user.click(within(dialog).getByRole('button', { name: 'Send invite' }));
    await waitFor(() => {
      expect(within(dialog).getByText('arjun@acme.in is already in this workspace.')).toBeInTheDocument();
    });
    expect(screen.getByRole('dialog', { name: 'Invite a team member' })).toBeInTheDocument();
  });

  it('WSP-S07: offline, Send invite says "Needs connection" and sends nothing', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner', connected: false });
    seed(world, { members: [ravi], invites: [] });
    world.open('/settings/team');
    await user.click(await screen.findByRole('button', { name: 'Invite member' }));
    const dialog = await screen.findByRole('dialog', { name: 'Invite a team member' });
    await user.type(within(dialog).getByRole('textbox', { name: /Email/ }), 'sana@acme.in');
    const send = within(dialog).getByRole('button', { name: 'Send invite' });
    expect(send).toHaveAccessibleDescription('Needs connection');
    await user.click(send);
    expect(sentCommands(world)).toHaveLength(0);
  });

  it('WSP-013: Resend and Revoke send member.resendInvite and member.revokeInvite with the invite id; the third resend disables Resend with the reason', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seed(world, { members: [ravi], invites: [sanaInvite, { ...sanaInvite, id: '88888888-8888-4888-8888-888888888888', email: 'dev@acme.in', resend_count: 3 }] });
    world.open('/settings/team');
    await user.click(await screen.findByRole('button', { name: 'Resend invite to sana@acme.in' }));
    expect(await screen.findByText('Invite resent to sana@acme.in')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Revoke invite to sana@acme.in' }));
    expect(await screen.findByText('Invite to sana@acme.in revoked')).toBeInTheDocument();
    expect(sentCommands(world).map((command) => command.type)).toEqual(['member.resendInvite', 'member.revokeInvite']);
    expect(sentCommands(world)[0]?.payload).toEqual({ inviteId });
    const limited = screen.getByRole('button', { name: 'Resend invite to dev@acme.in' });
    expect(limited).toHaveAttribute('aria-disabled', 'true');
    expect(limited).toHaveAccessibleDescription('Resent 3 times already. Revoke it and invite again.');
    await user.click(limited);
    expect(sentCommands(world)).toHaveLength(2);
  });
});

describe('member detail (WSP-S08)', () => {
  it('WST-034: Remove from team asks first with the consequence text; nothing is sent until Confirm, then member.remove goes out and the list opens', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seed(world, { members: [ravi, arjun], invites: [] });
    world.open(`/settings/team/${arjunId}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Arjun Kapoor' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove from team' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Remove from team' });
    expect(dialog).toHaveTextContent("Remove Arjun Kapoor? They'll be signed out of Acme Rentals on all devices right away. Their past work stays in history.");
    expect(sentCommands(world)).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(sentCommands(world)).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Remove from team' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove from team' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Team' })).toBeInTheDocument();
    expect(sentCommands(world)).toHaveLength(1);
    expect(sentCommands(world)[0]).toMatchObject({ type: 'member.remove', payload: { memberId: arjunId } });
  });

  it('WST-034: demoting an owner asks first with the demote text; a non-owner role change goes straight out', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seed(world, { members: [ravi, priya, arjun], invites: [] });
    const view = world.open(`/settings/team/${priyaId}`);
    await user.click(await screen.findByRole('combobox', { name: 'Role' }));
    await user.click(await screen.findByRole('option', { name: 'Warehouse' }));
    await user.click(screen.getByRole('button', { name: 'Save role' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Change owner role?' });
    expect(dialog).toHaveTextContent('Make Priya Rao Warehouse instead of Owner? They lose access to money, settings and team in Acme Rentals from their next request.');
    expect(sentCommands(world)).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Save role' }));
    expect(await screen.findByText('Changes saved')).toBeInTheDocument();
    expect(sentCommands(world)[0]).toMatchObject({ type: 'member.changeRole', payload: { memberId: priyaId, role: 'warehouse' } });
    view.unmount();

    const second = await createWorld({ role: 'owner' });
    seed(second, { members: [ravi, arjun], invites: [] });
    second.open(`/settings/team/${arjunId}`);
    await user.click(await screen.findByRole('combobox', { name: 'Role' }));
    await user.click(await screen.findByRole('option', { name: 'Operations' }));
    await user.click(screen.getByRole('button', { name: 'Save role' }));
    expect(await screen.findByText('Changes saved')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(sentCommands(second)[0]).toMatchObject({ type: 'member.changeRole', payload: { memberId: arjunId, role: 'operations' } });
  });

  it('WSP-016: the only owner cannot be demoted or removed; both controls say why and send nothing', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seed(world, { members: [ravi, arjun], invites: [] });
    world.open(`/settings/team/${memberId}`);
    const remove = await screen.findByRole('button', { name: 'Remove from team' });
    const reason = 'Acme Rentals needs at least one owner. Make someone else owner first.';
    expect(remove).toHaveAttribute('aria-disabled', 'true');
    expect(remove).toHaveAccessibleDescription(reason);
    expect(screen.getByRole('button', { name: 'Save role' })).toHaveAccessibleDescription(reason);
    expect(screen.getByRole('combobox', { name: 'Role' })).toBeDisabled();
    await user.click(remove);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(sentCommands(world)).toHaveLength(0);
  });

  it('WSP-016: when the server still refuses with LAST_OWNER the page shows its message', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seed(world, { members: [ravi, priya], invites: [] });
    world.server.commandRejection = 'LAST_OWNER';
    world.open(`/settings/team/${priyaId}`);
    await user.click(await screen.findByRole('button', { name: 'Remove from team' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Remove from team' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This would leave the workspace without an owner.');
  });

  it('WSP-S08: an unknown member id shows the neutral 404 page', async () => {
    const world = await createWorld({ role: 'owner' });
    seed(world, { members: [ravi], invites: [] });
    world.open(`/settings/team/${arjunId}`);
    expect(await screen.findByRole('heading', { level: 1, name: "We can't find that." })).toBeInTheDocument();
  });
});

describe('accessibility (WST-039, the axe half)', () => {
  it('WST-039: the team list, the invite dialog and a member page have no axe violations', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seed(world, { members: [ravi, arjun], invites: [sanaInvite] });
    const view = world.open('/settings/team');
    await screen.findByRole('table', { name: 'Team members' });
    expect(await axeViolations(view.container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Invite member' }));
    const dialog = await screen.findByRole('dialog', { name: 'Invite a team member' });
    expect(await axeViolations(dialog)).toEqual([]);
    view.unmount();
    const detail = world.open(`/settings/team/${arjunId}`);
    await screen.findByRole('heading', { level: 1, name: 'Arjun Kapoor' });
    expect(await axeViolations(detail.container)).toEqual([]);
  });
});
