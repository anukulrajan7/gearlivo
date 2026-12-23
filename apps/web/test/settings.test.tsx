import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { Row } from '@gearlivo/sdk';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

interface Sent {
  readonly type: string;
  readonly payload: unknown;
}

function sentCommands(world: World): Sent[] {
  return world.requests.filter((request) => request.path === '/v1/commands/batch').flatMap((request) => (request.body as { commands: Sent[] }).commands);
}

const officeHours = '{"mon":{"open":"09:00","close":"18:00"},"tue":{"open":"09:00","close":"18:00"},"sat":{"open":"10:00","close":"14:00"}}';

function seedSettings(world: World, overrides: Partial<Row> = {}): void {
  const row: Row = { id: 'org-1', name: 'Acme Rentals', currency: 'INR', timezone: 'Asia/Kolkata', working_hours: officeHours, ...overrides };
  world.adapter.onQuery(/FROM organization o LEFT JOIN org_settings/, () => [row]);
}

function seedPolicy(world: World, options: { points?: string; ownerCount?: number } = {}): void {
  const points =
    options.points ??
    '{"depositAdjustment":{"enabled":true,"thresholdPaise":null},"chargeFee":{"enabled":true,"thresholdPaise":50000},"cancellationAfterReservation":{"enabled":true,"thresholdPaise":null},"replacement":{"enabled":true,"thresholdPaise":null},"extension":{"enabled":false,"thresholdPaise":null},"vendorCostOverEstimate":{"enabled":true,"thresholdPaise":0}}';
  world.adapter.onQuery(/FROM approval_policy p/, () => [
    { id: 'org-1:3', version: 3, points, created_by: 'u-priya', created_by_name: 'Priya Rao', created_at: '2026-12-10T08:00:00.000Z' },
  ]);
  world.adapter.onQuery(/COUNT\(\*\) AS owners FROM member/, () => [{ owners: options.ownerCount ?? 1 }]);
}

describe('general settings (WSP-S09)', () => {
  it('WST-021: the owner sees the name, the fixed currency, the timezone and one row per weekday from the synced copy', async () => {
    const world = await createWorld({ role: 'owner' });
    seedSettings(world);
    world.open('/settings/general');
    expect(await screen.findByRole('heading', { level: 1, name: 'General and hours' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Organization name/ })).toHaveValue('Acme Rentals');
    const currency = screen.getByRole('textbox', { name: 'Default currency' });
    expect(currency).toHaveValue('Indian rupee (₹)');
    expect(currency).toHaveAttribute('readonly');
    expect(currency).toHaveAccessibleDescription('Set when the workspace was created. It cannot be changed.');
    expect(screen.getByRole('combobox', { name: 'Timezone' })).toHaveTextContent('Asia/Kolkata');
    expect(screen.getByRole('checkbox', { name: 'Open on Monday' })).toBeChecked();
    expect(screen.getByLabelText('Monday opens at')).toHaveValue('09:00');
    expect(screen.getByLabelText('Monday closes at')).toHaveValue('18:00');
    expect(screen.getByLabelText('Saturday closes at')).toHaveValue('14:00');
    expect(screen.getByRole('checkbox', { name: 'Open on Sunday' })).not.toBeChecked();
    expect(screen.queryByLabelText('Sunday opens at')).toBeNull();
    expect(screen.getAllByText('Closed')).toHaveLength(4);
    expect(screen.queryByText('Holidays')).toBeNull();
  });

  it('WSP-020: saving a changed name and closing time sends org.settings.update with only those fields and says "Settings saved"', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedSettings(world);
    world.open('/settings/general');
    const save = await screen.findByRole('button', { name: 'Save changes' });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).toHaveAccessibleDescription('Change something to save.');
    const name = screen.getByRole('textbox', { name: /Organization name/ });
    await user.clear(name);
    await user.type(name, 'Acme Laptops');
    fireEvent.change(screen.getByLabelText('Monday closes at'), { target: { value: '19:30' } });
    await user.click(screen.getByRole('checkbox', { name: 'Open on Sunday' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Settings saved')).toBeInTheDocument();
    const [command] = sentCommands(world);
    expect(sentCommands(world)).toHaveLength(1);
    expect(command).toMatchObject({
      type: 'org.settings.update',
      payload: {
        name: 'Acme Laptops',
        workingHours: { mon: { open: '09:00', close: '19:30' }, tue: { open: '09:00', close: '18:00' }, sat: { open: '10:00', close: '14:00' }, sun: { open: '09:00', close: '18:00' } },
      },
    });
    expect(command?.payload).not.toHaveProperty('timezone');
    expect(screen.getByRole('button', { name: 'Save changes' })).toHaveAccessibleDescription('Change something to save.');
  });

  it('WSP-021: changing the timezone asks first and names the zone; Cancel sends nothing, the confirm sends only the timezone', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedSettings(world);
    world.open('/settings/general');
    await user.click(await screen.findByRole('combobox', { name: 'Timezone' }));
    await user.click(await screen.findByRole('option', { name: 'Asia/Dubai' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Change timezone?' });
    expect(dialog).toHaveTextContent('Change timezone to Asia/Dubai? Due times and reminders will use the new timezone. Rental start and end dates stay the same.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(sentCommands(world)).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Change timezone and save' }));
    expect(await screen.findByText('Settings saved')).toBeInTheDocument();
    expect(sentCommands(world)).toHaveLength(1);
    expect(sentCommands(world)[0]).toMatchObject({ type: 'org.settings.update', payload: { timezone: 'Asia/Dubai' } });
    expect(sentCommands(world)[0]?.payload).not.toHaveProperty('workingHours');
    expect(sentCommands(world)[0]?.payload).not.toHaveProperty('name');
  });

  it('WSP-020: a day that closes before it opens is not sent; the error is linked to the field and listed in the summary', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedSettings(world);
    world.open('/settings/general');
    await screen.findByRole('button', { name: 'Save changes' });
    fireEvent.change(screen.getByLabelText('Monday closes at'), { target: { value: '08:00' } });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const summary = await screen.findByRole('alert');
    expect(summary).toHaveTextContent('Monday: Opening time must be before closing time.');
    expect(screen.getByLabelText('Monday closes at')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Monday closes at')).toHaveAccessibleDescription('Opening time must be before closing time.');
    expect(sentCommands(world)).toHaveLength(0);
  });

  it('WSP-020: a blank name is not sent', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedSettings(world);
    world.open('/settings/general');
    await user.clear(await screen.findByRole('textbox', { name: /Organization name/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Organization name: Fill in this field.');
    expect(sentCommands(world)).toHaveLength(0);
  });

  it('WSP-022: the hours the screen shows are the ones other specs read: a missing or malformed hours value shows every day closed', async () => {
    const world = await createWorld({ role: 'owner' });
    seedSettings(world, { working_hours: null });
    world.open('/settings/general');
    await screen.findByRole('button', { name: 'Save changes' });
    expect(screen.getAllByText('Closed')).toHaveLength(7);
    expect(screen.getAllByRole('checkbox').some((box) => box.getAttribute('aria-checked') === 'true')).toBe(false);
  });

  it('CMD-005: offline, Save changes stays focusable, says "Needs connection" and sends nothing', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner', connected: false });
    seedSettings(world);
    world.open('/settings/general');
    const name = await screen.findByRole('textbox', { name: /Organization name/ });
    await user.type(name, 'X');
    const save = screen.getByRole('button', { name: 'Save changes' });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).toHaveAccessibleDescription('Needs connection');
    await user.click(save);
    expect(sentCommands(world)).toHaveLength(0);
  });

  it('CMD-010: one click on Save changes sends exactly one command', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedSettings(world);
    world.open('/settings/general');
    await user.type(await screen.findByRole('textbox', { name: /Organization name/ }), 'X');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await screen.findByText('Settings saved');
    expect(sentCommands(world)).toHaveLength(1);
  });

  it('WSP-S09: a server rejection shows its message and keeps the edits', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedSettings(world);
    world.server.commandRejection = 'FORBIDDEN';
    world.open('/settings/general');
    const name = await screen.findByRole('textbox', { name: /Organization name/ });
    await user.type(name, 'X');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(name).toHaveValue('Acme RentalsX');
    expect(screen.queryByText('Settings saved')).toBeNull();
  });

  it('WSP-S09: unsaved changes block leaving the screen with a dialog; staying keeps the edits and leaving goes on', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedSettings(world);
    world.open('/settings/general');
    const name = await screen.findByRole('textbox', { name: /Organization name/ });
    await user.type(name, 'X');
    act(() => {
      void world.router?.navigate({ to: '/settings/team' });
    });
    const dialog = await screen.findByRole('alertdialog', { name: 'Leave without saving?' });
    await user.click(within(dialog).getByRole('button', { name: 'Stay and keep editing' }));
    expect(screen.getByRole('textbox', { name: /Organization name/ })).toHaveValue('Acme RentalsX');
    act(() => {
      void world.router?.navigate({ to: '/settings/team' });
    });
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Leave and lose changes' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Team' })).toBeInTheDocument();
  });

  it('WST-037: operations, warehouse and technician get the 403 page and no form', async () => {
    for (const role of ['operations', 'warehouse', 'technician'] as const) {
      const world = await createWorld({ role });
      seedSettings(world);
      const view = world.open('/settings/general');
      expect(await screen.findByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: /Organization name/ })).toBeNull();
      view.unmount();
    }
  });

  it('WSP-S09: before the settings have synced the screen shows a placeholder and the reason, not an empty form', async () => {
    const world = await createWorld({ role: 'owner' });
    world.adapter.onQuery(/FROM organization o LEFT JOIN org_settings/, () => []);
    world.open('/settings/general');
    expect(await screen.findByText('Settings have not reached this device yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).toBeNull();
  });

  it('WSP-S09: no axe violations on the form', async () => {
    const world = await createWorld({ role: 'owner' });
    seedSettings(world);
    const view = world.open('/settings/general');
    await screen.findByRole('button', { name: 'Save changes' });
    expect(await axeViolations(view.container)).toEqual([]);
  });
});

describe('approval policy (WSP-S10)', () => {
  it('WST-038: separation of duties and deposit adjustment are locked rows announced as always on with the reason visible, then the solo-owner line and count', async () => {
    const world = await createWorld({ role: 'owner' });
    seedPolicy(world);
    world.open('/settings/approvals');
    expect(await screen.findByRole('heading', { level: 1, name: 'Approvals' })).toBeInTheDocument();
    const sod = screen.getByRole('checkbox', { name: 'Separation of duties: always on, cannot be changed' });
    expect(sod).toBeDisabled();
    expect(sod).toBeChecked();
    expect(sod).toHaveAccessibleDescription('The person who proposes can never approve.');
    const deposit = screen.getByRole('checkbox', { name: 'Deposit adjustment: always on, cannot be changed' });
    expect(deposit).toBeDisabled();
    expect(screen.getByText('The person who proposes can never approve.')).toBeVisible();
    const solo = screen.getByText('With one approver, you may approve your own proposal with a reason. It is flagged.');
    const count = screen.getByText('Self-approved this month: 0');
    expect(sod.compareDocumentPosition(solo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(deposit.compareDocumentPosition(count) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('WSP-025: the header names the current version, who saved it and when', async () => {
    const world = await createWorld({ role: 'owner' });
    seedPolicy(world);
    world.open('/settings/approvals');
    expect(await screen.findByText('Version 3 · Priya Rao · 10 Dec 2026')).toBeInTheDocument();
  });

  it('WSP-023: each switchable point shows its state and thresholds in rupees from paise; extension is off', async () => {
    const world = await createWorld({ role: 'owner' });
    seedPolicy(world);
    world.open('/settings/approvals');
    await screen.findByRole('heading', { level: 1, name: 'Approvals' });
    expect(screen.getByRole('checkbox', { name: 'Needs a second approver: Charges and fees' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Needs a second approver: Extension' })).not.toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Charges and fees: only from this amount in rupees (optional)' })).toHaveValue('500');
    expect(screen.getByRole('textbox', { name: 'Vendor cost over estimate: only from this amount in rupees (optional)' })).toHaveValue('0');
    expect(screen.queryByRole('textbox', { name: /Extension/ })).toBeNull();
  });

  it('WSP-025: saving sends the whole policy with the threshold in paise and the deposit point on, and names the new version', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedPolicy(world);
    world.server.commandResults['approvalPolicy.update'] = { version: 4 };
    world.open('/settings/approvals');
    const threshold = await screen.findByRole('textbox', { name: /^Charges and fees/ });
    await user.clear(threshold);
    await user.type(threshold, '750.5');
    await user.click(screen.getByRole('checkbox', { name: 'Needs a second approver: Extension' }));
    await user.click(screen.getByRole('button', { name: 'Save policy' }));
    expect(await screen.findByText('Approval policy saved as version 4')).toBeInTheDocument();
    expect(sentCommands(world)).toHaveLength(1);
    expect(sentCommands(world)[0]).toMatchObject({
      type: 'approvalPolicy.update',
      payload: {
        points: {
          depositAdjustment: { enabled: true, thresholdPaise: null },
          chargeFee: { enabled: true, thresholdPaise: 75050 },
          cancellationAfterReservation: { enabled: true, thresholdPaise: null },
          replacement: { enabled: true, thresholdPaise: null },
          extension: { enabled: true, thresholdPaise: null },
          vendorCostOverEstimate: { enabled: true, thresholdPaise: 0 },
        },
      },
    });
  });

  it('WSP-023: switching a point off asks first; Cancel sends nothing and the confirm sends the policy', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedPolicy(world);
    world.open('/settings/approvals');
    await user.click(await screen.findByRole('checkbox', { name: 'Needs a second approver: Replacement' }));
    await user.click(screen.getByRole('button', { name: 'Save policy' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Turn off approval?' });
    expect(dialog).toHaveTextContent('Turn off approval for Replacement? Staff with permission can then do this without a second person.');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(sentCommands(world)).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Save policy' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Turn off and save' }));
    await waitFor(() => {
      expect(sentCommands(world)).toHaveLength(1);
    });
    expect(sentCommands(world)[0]).toMatchObject({ type: 'approvalPolicy.update', payload: { points: { replacement: { enabled: false }, depositAdjustment: { enabled: true } } } });
  });

  it('WSP-023: a threshold that is not a rupee amount is not sent and is linked to its field', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedPolicy(world);
    world.open('/settings/approvals');
    const threshold = await screen.findByRole('textbox', { name: /^Charges and fees/ });
    await user.clear(threshold);
    await user.type(threshold, 'five hundred');
    await user.click(screen.getByRole('button', { name: 'Save policy' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Charges and fees: Enter an amount in rupees, like 500 or 500.50.');
    expect(threshold).toHaveAttribute('aria-invalid', 'true');
    expect(sentCommands(world)).toHaveLength(0);
  });

  it('WSP-023: an empty threshold is saved as no threshold', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedPolicy(world);
    world.open('/settings/approvals');
    await user.clear(await screen.findByRole('textbox', { name: /^Charges and fees/ }));
    await user.click(screen.getByRole('button', { name: 'Save policy' }));
    await waitFor(() => {
      expect(sentCommands(world)).toHaveLength(1);
    });
    expect(sentCommands(world)[0]).toMatchObject({ payload: { points: { chargeFee: { enabled: true, thresholdPaise: null } } } });
  });

  it('WSP-053, WSP-054: with one owner the solo-owner exception is described and the count shown; there is no switch for it', async () => {
    const world = await createWorld({ role: 'owner' });
    seedPolicy(world, { ownerCount: 1 });
    world.open('/settings/approvals');
    expect(await screen.findByText('With one approver, you may approve your own proposal with a reason. It is flagged.')).toBeInTheDocument();
    expect(screen.getByText('Self-approved this month: 0')).toBeInTheDocument();
    expect(screen.queryByText('Another person can approve right now, so this exception does not apply.')).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /solo|own proposal|self/i })).toBeNull();
  });

  it('WSP-055: with a second owner the same screen says the exception does not apply right now', async () => {
    const world = await createWorld({ role: 'owner' });
    seedPolicy(world, { ownerCount: 2 });
    world.open('/settings/approvals');
    expect(await screen.findByText('Another person can approve right now, so this exception does not apply.')).toBeInTheDocument();
  });

  it('CMD-005: offline, Save policy says "Needs connection" and sends nothing', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner', connected: false });
    seedPolicy(world);
    world.open('/settings/approvals');
    await user.click(await screen.findByRole('checkbox', { name: 'Needs a second approver: Extension' }));
    const save = screen.getByRole('button', { name: 'Save policy' });
    expect(save).toHaveAccessibleDescription('Needs connection');
    await user.click(save);
    expect(sentCommands(world)).toHaveLength(0);
  });

  it('WST-037: operations, warehouse and technician get the 403 page and no policy', async () => {
    for (const role of ['operations', 'warehouse', 'technician'] as const) {
      const world = await createWorld({ role });
      seedPolicy(world);
      const view = world.open('/settings/approvals');
      expect(await screen.findByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Save policy' })).toBeNull();
      view.unmount();
    }
  });

  it('WSP-S10: no axe violations on the policy list', async () => {
    const world = await createWorld({ role: 'owner' });
    seedPolicy(world);
    const view = world.open('/settings/approvals');
    await screen.findByRole('button', { name: 'Save policy' });
    expect(await axeViolations(view.container)).toEqual([]);
  });
});

describe('settings navigation (WSP-S09, WSP-S10)', () => {
  it('SHT-013: the owner sees General, Approvals and Team under Settings once inside it, plus Rates and deposits and the Rentals entry (S2-T16)', async () => {
    const world = await createWorld({ role: 'owner' });
    seedSettings(world);
    world.open('/settings/general');
    await screen.findByRole('heading', { level: 1, name: 'General and hours' });
    const nav = within(screen.getByRole('navigation', { name: 'Primary' }));
    expect(nav.getAllByRole('link').map((link) => link.getAttribute('aria-label') ?? link.textContent)).toEqual(['Home', 'Assets', 'Rentals', 'Actions', 'Customers', 'Finance', 'Settings', 'General', 'Approvals', 'Team', 'Rates and deposits']);
    expect(nav.getByRole('link', { name: 'General' })).toHaveAttribute('href', '/settings/general');
    expect(nav.getByRole('link', { name: 'Approvals' })).toHaveAttribute('href', '/settings/approvals');
    expect(nav.getByRole('link', { name: 'General' })).toHaveAttribute('aria-current', 'page');
    expect(nav.getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/settings/general');
  });

  it('SHT-013: warehouse and technician see no Settings entry and no sections', async () => {
    for (const role of ['operations', 'warehouse', 'technician'] as const) {
      const world = await createWorld({ role });
      const view = world.open('/');
      await screen.findByRole('navigation', { name: 'Primary' });
      const nav = within(screen.getByRole('navigation', { name: 'Primary' }));
      expect(nav.queryByRole('link', { name: 'Settings' })).toBeNull();
      expect(nav.queryByRole('link', { name: 'Approvals' })).toBeNull();
      view.unmount();
    }
  });
});
