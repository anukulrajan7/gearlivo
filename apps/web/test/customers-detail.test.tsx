import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { acmeId, acmeVersionId, customerRow, meeraId, newRecipientId, recipientRow, seedCustomers, versionRow } from './customer-seed.ts';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

interface Sent {
  readonly command_id: string;
  readonly type: string;
  readonly payload: Record<string, unknown>;
}

function sentCommands(world: World): Sent[] {
  return world.requests.filter((request) => request.path === '/v1/commands/batch').flatMap((request) => (request.body as { commands: Sent[] }).commands);
}

const pendingVersionId = '60000000-0000-4000-8000-000000000002';

describe('customer detail (CUR-S02)', () => {
  it('CUR-S02, CUR-039: the header, the verified contact with its label, the addresses and the devices-out line are shown; no balance region without a source', async () => {
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    world.open(`/customers/${acmeId}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Acme Infra Pvt Ltd' })).toBeInTheDocument();
    const header = document.querySelector('[data-record-header]');
    expect(header).toHaveTextContent('GSTIN 36AABCA1234A1Z5');
    expect(header).toHaveTextContent('2 devices out');
    const contact = screen.getByRole('heading', { name: 'Billing contact' }).closest('section');
    expect(contact).toHaveTextContent('Rohan K.');
    expect(contact).toHaveTextContent('r•••@•••.in');
    expect(contact).toHaveTextContent('Verified');
    expect(screen.getByText('Plot 4, Madhapur, Hyderabad, Telangana, 500081')).toBeInTheDocument();
    expect(screen.getByText('Plot 9, Pune, Maharashtra, 411001')).toBeInTheDocument();
    expect(screen.queryByText('Balance')).toBeNull();
    expect(screen.queryByText('No verified contact. Notices are not being sent.')).toBeNull();
  });

  it('CUR-020, CUR-039: a customer with no verified contact shows the warning banner and "Not verified" with an icon and text', async () => {
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, { customers: [customerRow(acmeId, 'Acme Infra Pvt Ltd', { has_verified_contact: 0 })], versions: [], events: [] });
    world.open(`/customers/${acmeId}`);
    expect(await screen.findByText('No verified contact. Notices are not being sent.')).toBeInTheDocument();
    expect(document.querySelector('[data-contact-status="cur.contact.unverified"]')).toHaveTextContent('Not verified');
  });

  it('CUR-S02: the tabs move by arrow keys; the recipients tab lists people with their status and links to their page', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    world.open(`/customers/${acmeId}`);
    const table = await screen.findByRole('table', { name: 'Recipients' });
    expect(within(table).getByRole('link', { name: 'Meera S.' })).toHaveAttribute('href', `/customers/${acmeId}/recipients/${meeraId}`);
    expect(within(table).getByText('Active')).toBeInTheDocument();
    expect(within(table).getByText('Inactive')).toBeInTheDocument();
    screen.getByRole('tab', { name: 'Recipients' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Devices out' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('No devices out with this customer right now.')).toBeInTheDocument();
  });

  it('CUR-S02: Home and End jump to the first and last tab, and Tab moves focus into the open panel', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    world.open(`/customers/${acmeId}`);
    await screen.findByRole('table', { name: 'Recipients' });
    const tabs = screen.getAllByRole('tab');
    screen.getByRole('tab', { name: 'Recipients' }).focus();
    await user.keyboard('{End}');
    expect(tabs.at(-1)).toHaveAttribute('aria-selected', 'true');
    expect(tabs.at(-1)).toHaveFocus();
    await user.keyboard('{Home}');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[0]).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('tabpanel')).toHaveFocus();
  });

  it('CMD-035: offline with an old sync the detail page says when the record was updated', async () => {
    const world = await createWorld({ role: 'owner', connected: false });
    seedCustomers(world);
    world.adapter.setStatus({ lastSyncedAt: new Date(world.sdk.now() - 30 * 60_000).toISOString() });
    const view = world.open(`/customers/${acmeId}`);
    await screen.findByRole('heading', { level: 1, name: 'Acme Infra Pvt Ltd' });
    await waitFor(() => {
      expect(view.container.querySelector('[data-stale-label]')?.textContent).toMatch(/^Updated /);
    });
  });

  it('CUR-023, CUR-019: the history tab shows every version newest first; a pending proposal is the top row with the masked address and a way to enter the code', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, {
      versions: [versionRow(pendingVersionId, 2, 'Asha R.', 'asha@acme.in', '2026-12-17T09:30:00.000Z', { verification_method: null }), versionRow(acmeVersionId, 1, 'Rohan K.', 'rohan@acme.in', '2026-12-01T10:00:00.000Z')],
      events: [{ contact_version_id: acmeVersionId, kind: 'verified', occurred_at: '2026-12-01T10:05:00.000Z', seq: 2 }],
    });
    world.open(`/customers/${acmeId}`);
    await user.click(await screen.findByRole('tab', { name: 'Contact history' }));
    const table = await screen.findByRole('table', { name: 'Contact history' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('Waiting for code');
    expect(rows[0]).toHaveTextContent('Pending: code sent to a•••@•••.in');
    expect(rows[1]).toHaveTextContent('Verified');
    expect(rows[1]).toHaveTextContent('by code');
    await user.click(within(rows[0] ?? table).getByRole('button', { name: 'Enter code' }));
    expect(await screen.findByRole('dialog', { name: 'Verify new email' })).toBeInTheDocument();
  });

  it('CUR-023: the history shows who proposed each version and the phone masked to its last digits', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, { versions: [versionRow(acmeVersionId, 1, 'Rohan K.', 'rohan@acme.in', '2026-12-01T10:00:00.000Z', { phone: '+91 98765 43210', proposed_by_name: 'Asha Rao' })] });
    world.open(`/customers/${acmeId}`);
    await user.click(await screen.findByRole('tab', { name: 'Contact history' }));
    const row = within(await screen.findByRole('table', { name: 'Contact history' })).getAllByRole('row')[1];
    expect(row).toHaveTextContent('••••3210');
    expect(row).not.toHaveTextContent('98765');
    expect(row).toHaveTextContent('by Asha Rao');
  });

  it('CUR-017: a pending row offers Resend code, which sends contact.resendVerification and then waits for the countdown', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, { versions: [versionRow(pendingVersionId, 2, 'Asha R.', 'asha@acme.in', '2026-12-17T09:30:00.000Z', { verification_method: null }), versionRow(acmeVersionId, 1, 'Rohan K.', 'rohan@acme.in', '2026-12-01T10:00:00.000Z')] });
    world.open(`/customers/${acmeId}`);
    await user.click(await screen.findByRole('tab', { name: 'Contact history' }));
    await user.click(await screen.findByRole('button', { name: 'Resend code' }));
    await waitFor(() => {
      expect(sentCommands(world)).toHaveLength(1);
    });
    expect(sentCommands(world)[0]).toMatchObject({ type: 'contact.resendVerification', payload: { owner_kind: 'customer', owner_id: acmeId } });
    expect(await screen.findByText(/You can ask for a new code in \d+ seconds/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Resend code' })).toBeNull();
    expect(screen.getByText('A new code was sent.')).toBeInTheDocument();
  });

  it('CUR-S02: a customer that is not in this organization reads as not available; warehouse gets the 403 page', async () => {
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, { customers: [] });
    world.open(`/customers/${acmeId}`);
    expect(await screen.findByText("We can't find that.")).toBeInTheDocument();
    const denied = await createWorld({ role: 'warehouse' });
    seedCustomers(denied);
    denied.open(`/customers/${acmeId}`);
    expect(await screen.findByText("You don't have access to this page.")).toBeInTheDocument();
  });

  it('CUR-040: offline the synced copy shows and Change contact says it needs a connection', async () => {
    const world = await createWorld({ role: 'owner', connected: false });
    seedCustomers(world);
    world.open(`/customers/${acmeId}`);
    await screen.findByRole('heading', { level: 1, name: 'Acme Infra Pvt Ltd' });
    expect(screen.getAllByText('Needs connection').length).toBeGreaterThan(0);
  });

  it('CUR-S02: the detail page is axe clean', async () => {
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    const view = world.open(`/customers/${acmeId}`);
    await screen.findByRole('heading', { level: 1, name: 'Acme Infra Pvt Ltd' });
    expect(await axeViolations(view.container)).toEqual([]);
  });
});

describe('change contact and verify (CUR-S06, CUR-S07)', () => {
  it('CUR-016, CUR-037, CUR-038: a new email asks for confirmation, sends contact.change.propose, shows the masked address, and the sixth digit sends contact.verify', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    world.server.commandResults['contact.change.propose'] = { contact_version_id: pendingVersionId, status: 'pending_verification', cancelled_version_id: null };
    world.server.commandResults['contact.verify'] = { contact_version_id: pendingVersionId, status: 'active', superseded_version_id: acmeVersionId };
    world.open(`/customers/${acmeId}`);
    await user.click(await screen.findByRole('button', { name: 'Change contact' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change contact' });
    expect(within(dialog).getByText(/Rohan K\./)).toBeInTheDocument();
    const email = within(dialog).getByRole('textbox', { name: /New email/ });
    await user.clear(email);
    await user.type(email, 'Neha@Acme.in');
    await user.click(within(dialog).getByRole('button', { name: 'Send code' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent('Notices keep going to Rohan K. until the new email is verified.');
    expect(sentCommands(world)).toHaveLength(0);
    await user.click(within(confirm).getByRole('button', { name: 'Send code' }));
    expect(await screen.findByRole('dialog', { name: 'Verify new email' })).toBeInTheDocument();
    expect(screen.getByText('Code sent to n•••@•••.in')).toBeInTheDocument();
    const [propose] = sentCommands(world);
    expect(propose?.type).toBe('contact.change.propose');
    expect(propose?.payload).toMatchObject({ owner_kind: 'customer', owner_id: acmeId, email: 'neha@acme.in' });
    await user.type(screen.getByRole('textbox', { name: 'Enter your code' }), '123456');
    await waitFor(() => {
      expect(sentCommands(world).map((command) => command.type)).toEqual(['contact.change.propose', 'contact.verify']);
    });
    expect(sentCommands(world)[1]?.payload).toEqual({ owner_kind: 'customer', owner_id: acmeId, code: '123456', channel: 'email' });
    expect(await screen.findByText('Contact changed. We told the previous address.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Verify new email' })).toBeNull();
  });

  it('CUR-017: a wrong code reads "That code didn\'t work", clears the cells and keeps the step open; the resend waits with a countdown', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, {
      versions: [versionRow(pendingVersionId, 2, 'Asha R.', 'asha@acme.in', '2026-12-17T09:30:00.000Z', { verification_method: null }), versionRow(acmeVersionId, 1, 'Rohan K.', 'rohan@acme.in', '2026-12-01T10:00:00.000Z')],
    });
    world.server.commandRejection = 'OTP_INVALID';
    world.open(`/customers/${acmeId}`);
    await user.click(await screen.findByRole('tab', { name: 'Contact history' }));
    await user.click(await screen.findByRole('button', { name: 'Enter code' }));
    const dialog = await screen.findByRole('dialog', { name: 'Verify new email' });
    expect(within(dialog).getByText('Code sent to a•••@•••.in')).toBeInTheDocument();
    expect(within(dialog).getByText(/You can ask for a new code in \d+ seconds/)).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox', { name: 'Enter your code' }), '000000');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent("That code didn't work. Check it and try again.");
    expect(within(dialog).getByRole('textbox', { name: 'Enter your code' })).toHaveValue('');
  });

  it('CUR-017: after RATE_LIMITED the code cells lock with the reason, Verify stays off, and the dialog closes with Close (there is no cancel command)', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, {
      versions: [versionRow(pendingVersionId, 2, 'Asha R.', 'asha@acme.in', '2026-12-17T09:30:00.000Z', { verification_method: null }), versionRow(acmeVersionId, 1, 'Rohan K.', 'rohan@acme.in', '2026-12-01T10:00:00.000Z')],
    });
    world.server.commandProblems['contact.verify'] = { code: 'RATE_LIMITED', status: 429 };
    world.open(`/customers/${acmeId}`);
    await user.click(await screen.findByRole('tab', { name: 'Contact history' }));
    await user.click(await screen.findByRole('button', { name: 'Enter code' }));
    const dialog = await screen.findByRole('dialog', { name: 'Verify new email' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Enter your code' }), '123456');
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Too many requests. Trying again shortly.');
    expect(within(dialog).getByRole('textbox', { name: 'Enter your code' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Verify' })).toHaveAttribute('aria-disabled', 'true');
    expect(within(dialog).queryByRole('button', { name: 'Cancel change' })).toBeNull();
    const closers = within(dialog).getAllByRole('button', { name: 'Close' });
    await user.click(closers[closers.length - 1] ?? dialog);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Verify new email' })).toBeNull();
    });
  });

  it('CUR-021: changing only the name keeps the verified email, the button reads Save and customer.update carries it with no code', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    world.server.commandResults['customer.update'] = { customer_id: acmeId, row_version: 4, contact_version_id: 'v', warnings: [] };
    world.open(`/customers/${acmeId}`);
    await user.click(await screen.findByRole('button', { name: 'Change contact' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change contact' });
    const name = within(dialog).getByRole('textbox', { name: /New name/ });
    await user.clear(name);
    await user.type(name, 'Rohan Kumar');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(sentCommands(world)).toHaveLength(1);
    });
    expect(sentCommands(world)[0]?.type).toBe('customer.update');
    expect(sentCommands(world)[0]?.payload).toEqual({ customer_id: acmeId, expected_version: 3, billing_contact: { name: 'Rohan Kumar', phone: null } });
    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('CUR-021: the same email and the same name and phone is refused in the form with "already the verified email"; nothing is sent', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    world.open(`/customers/${acmeId}`);
    await user.click(await screen.findByRole('button', { name: 'Change contact' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change contact' });
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect((await within(dialog).findAllByText('This is already the verified email.')).length).toBeGreaterThan(0);
    expect(sentCommands(world)).toHaveLength(0);
  });

  it('CUR-S06: a malformed email names the field and sends nothing', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    world.open(`/customers/${acmeId}`);
    await user.click(await screen.findByRole('button', { name: 'Change contact' }));
    const dialog = await screen.findByRole('dialog', { name: 'Change contact' });
    const email = within(dialog).getByRole('textbox', { name: /New email/ });
    await user.clear(email);
    await user.type(email, 'not-an-email');
    await user.click(within(dialog).getByRole('button', { name: 'Send code' }));
    expect((await within(dialog).findAllByText('Check the format of this field.')).length).toBeGreaterThan(0);
    expect(sentCommands(world)).toHaveLength(0);
  });
});

describe('recipients (CUR-S04, CUR-S05, CUR-S08)', () => {
  it('CUR-007: Add recipient validates, sends recipient.create with a client command id, then opens the verify step for the new person', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'operations' });
    seedCustomers(world);
    world.server.commandResults['recipient.create'] = { recipient_id: newRecipientId, row_version: 1, contact_version_id: pendingVersionId };
    world.open(`/customers/${acmeId}`);
    await user.click(await screen.findByRole('button', { name: 'Add recipient' }));
    const dialog = await screen.findByRole('dialog', { name: 'New recipient' });
    await user.click(within(dialog).getByRole('button', { name: 'Save recipient' }));
    expect((await within(dialog).findAllByText('Fill in this field.')).length).toBeGreaterThan(0);
    expect(sentCommands(world)).toHaveLength(0);
    await user.type(within(dialog).getByRole('textbox', { name: /^Name/ }), 'Dev Patel');
    await user.type(within(dialog).getByRole('textbox', { name: /^Email/ }), 'dev@acme.in');
    await user.type(within(dialog).getByRole('textbox', { name: /Employee ID/ }), 'E-9');
    await user.click(within(dialog).getByRole('button', { name: 'Save recipient' }));
    await waitFor(() => {
      expect(sentCommands(world)).toHaveLength(1);
    });
    const [command] = sentCommands(world);
    expect(command?.type).toBe('recipient.create');
    expect(command?.command_id).toMatch(/^[0-9a-f-]{36}$/);
    expect(command?.payload).toEqual({ customer_id: acmeId, name: 'Dev Patel', email: 'dev@acme.in', employee_id: 'E-9' });
    expect(await screen.findByRole('dialog', { name: 'Verify new email' })).toBeInTheDocument();
  });

  it('CUR-S04: the recipient page shows the name, employee ID, status, contact and devices; the customer link and breadcrumb are there', async () => {
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, {
      recipientDevices: [{ id: 'l1', rental_id: 'r1', asset_id: 'a1', end_on: '2026-12-30', business_id: 'GL-000001', serial: 'SER-1', make: 'Dell', model_name: 'Latitude 5440' }],
      recipientDetail: [recipientRow(meeraId, 'Meera S.', { devices_out: 1 })],
      versions: [versionRow(acmeVersionId, 1, 'Meera S.', 'meera@acme.in', '2026-12-01T10:00:00.000Z', { owner_kind: 'recipient', owner_id: meeraId })],
    });
    world.open(`/customers/${acmeId}/recipients/${meeraId}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Meera S.' })).toBeInTheDocument();
    const header = document.querySelector('[data-record-header]');
    expect(header).toHaveTextContent('Employee ID E-7');
    expect(header).toHaveTextContent('Active');
    expect(await screen.findByText('GL-000001')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Acme Infra Pvt Ltd' })).toHaveAttribute('href', `/customers/${acmeId}`);
    expect(screen.getByRole('heading', { name: 'Contact' }).closest('section')).toHaveTextContent('m•••@•••.in');
  });

  it('CUR-009, CUR-S08: a recipient who holds devices can open Deactivate; the dialog lists each device with a Propose COLLECT link and keeps Deactivate off with the reason', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    const rentalId = '70000000-0000-4000-8000-000000000001';
    const reservedRentalId = '70000000-0000-4000-8000-000000000002';
    seedCustomers(world, {
      recipientDetail: [recipientRow(meeraId, 'Meera S.', { devices_out: 2 })],
      recipientDevices: [
        { id: 'l1', rental_id: rentalId, asset_id: 'a1', status: 'out', end_on: '2026-12-30', business_id: 'GL-0001', serial: 'SER-1', make: 'Dell', model_name: 'Latitude' },
        { id: 'l2', rental_id: reservedRentalId, asset_id: 'a2', status: 'reserved', end_on: '2027-01-10', business_id: 'GL-0002', serial: 'SER-2', make: 'Dell', model_name: 'Latitude' },
      ],
    });
    world.open(`/customers/${acmeId}/recipients/${meeraId}`);
    await screen.findByRole('heading', { level: 1, name: 'Meera S.' });
    await user.click(screen.getByRole('button', { name: 'Deactivate' }));
    const dialog = await screen.findByRole('dialog', { name: 'Meera S. still has 2 devices' });
    const rows = within(within(dialog).getByRole('list', { name: 'Devices out' })).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    const [outRow = dialog, reservedRow = dialog] = rows;
    expect(within(outRow).getByRole('link', { name: 'Propose COLLECT' })).toHaveAttribute('href', `/actions/propose?rentalId=${rentalId}&type=COLLECT`);
    expect(within(reservedRow).queryByRole('link', { name: 'Propose COLLECT' })).toBeNull();
    expect(within(reservedRow).getByRole('link', { name: 'Reserved: open the rental' })).toHaveAttribute('href', `/rentals/${reservedRentalId}`);
    expect(within(dialog).getByText('Collect the devices first.')).toBeInTheDocument();
    expect(within(dialog).getAllByRole('button', { name: 'Deactivate' }).every((button) => button.hasAttribute('disabled') || button.getAttribute('aria-disabled') === 'true')).toBe(true);
    expect(sentCommands(world)).toHaveLength(0);
  });

  it('CUR-009, CUR-037: a recipient who holds nothing is deactivated after a confirmation with the consequence text, sending recipient.deactivate with the expected version', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    world.server.commandResults['recipient.deactivate'] = { recipient_id: meeraId, row_version: 3 };
    world.open(`/customers/${acmeId}/recipients/${meeraId}`);
    await user.click(await screen.findByRole('button', { name: 'Deactivate' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent("Deactivate Meera S.? They won't appear when creating rentals and won't get notices. Their history stays.");
    await user.click(within(confirm).getByRole('button', { name: 'Deactivate' }));
    await waitFor(() => {
      expect(sentCommands(world)).toHaveLength(1);
    });
    expect(sentCommands(world)[0]).toMatchObject({ type: 'recipient.deactivate', payload: { recipient_id: meeraId, expected_version: 2 } });
    expect(await screen.findByText('Meera S. deactivated')).toBeInTheDocument();
  });

  it('CUR-010: when the server refuses with RECIPIENT_HOLDS_DEVICES the reason shows in the confirmation and the dialog stays open', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    world.server.commandRejection = 'RECIPIENT_HOLDS_DEVICES';
    world.open(`/customers/${acmeId}/recipients/${meeraId}`);
    await user.click(await screen.findByRole('button', { name: 'Deactivate' }));
    const confirm = await screen.findByRole('alertdialog');
    await user.click(within(confirm).getByRole('button', { name: 'Deactivate' }));
    expect(await within(confirm).findByRole('alert')).toHaveTextContent('This person still holds devices. Collect them before deactivating.');
  });

  it('CUR-029: a sparse row with only the display name, address and status (the warehouse shape) still renders and breaks nothing', async () => {
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, { recipientDetail: [{ id: meeraId, delivery_address_id: null, display_name: 'Meera S.', status: 'active' }] });
    world.open(`/customers/${acmeId}/recipients/${meeraId}`);
    expect(await screen.findByRole('heading', { level: 1, name: 'Meera S.' })).toBeInTheDocument();
  });

  it('CUR-S04: an inactive recipient offers Reactivate, which sends recipient.update with status active; warehouse gets the 403 page', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, { recipientDetail: [recipientRow(meeraId, 'Meera S.', { status: 'inactive' })] });
    world.server.commandResults['recipient.update'] = { recipient_id: meeraId, row_version: 3, contact_version_id: null };
    world.open(`/customers/${acmeId}/recipients/${meeraId}`);
    await user.click(await screen.findByRole('button', { name: 'Reactivate' }));
    await waitFor(() => {
      expect(sentCommands(world)).toHaveLength(1);
    });
    expect(sentCommands(world)[0]).toMatchObject({ type: 'recipient.update', payload: { recipient_id: meeraId, expected_version: 2, status: 'active' } });
    const denied = await createWorld({ role: 'warehouse' });
    seedCustomers(denied);
    denied.open(`/customers/${acmeId}/recipients/${meeraId}`);
    expect(await screen.findByText("You don't have access to this page.")).toBeInTheDocument();
  });

  it('CUR-031: a recipient that belongs to another customer reads as not available', async () => {
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, { recipientDetail: [recipientRow(meeraId, 'Meera S.', { customer_id: 'other' })] });
    world.open(`/customers/${acmeId}/recipients/${meeraId}`);
    expect(await screen.findByText("We can't find that.")).toBeInTheDocument();
  });

  it('CUR-S04: the recipient page is axe clean', async () => {
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    const view = world.open(`/customers/${acmeId}/recipients/${meeraId}`);
    await screen.findByRole('heading', { level: 1, name: 'Meera S.' });
    expect(await axeViolations(view.container)).toEqual([]);
  });
});
