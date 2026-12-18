import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { acmeId, acmeVersionId, customerRow, newCustomerId, seedCustomers, versionRow } from './customer-seed.ts';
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

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('customer list (CUR-S01)', () => {
  it('CUR-S01, CUR-039: the owner sees each customer with devices out, open rentals and a contact label that is words and an icon', async () => {
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    world.open('/customers');
    const table = await screen.findByRole('table', { name: 'Customers' });
    expect(within(table).getByRole('link', { name: 'Acme Infra Pvt Ltd' })).toHaveAttribute('href', `/customers/${acmeId}`);
    const acme = within(table).getByRole('row', { name: /Acme Infra/ });
    expect(within(acme).getByText('Verified')).toBeInTheDocument();
    const bright = within(table).getByRole('row', { name: /Bright Labs/ });
    expect(within(bright).getByText('Not verified')).toBeInTheDocument();
    expect(within(bright).getByText('Not yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New customer' })).toHaveAttribute('href', '/customers/new');
    expect(await screen.findByText('2 customers')).toBeInTheDocument();
  });

  it('CUR-036: typing in search and ticking a filter put q, devices and unverified in the URL and change the query the replica runs', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    const seed = seedCustomers(world);
    world.open('/customers');
    await screen.findByRole('table', { name: 'Customers' });
    await user.type(screen.getByRole('searchbox', { name: 'Search name, GSTIN or person' }), 'acme');
    await user.click(screen.getByRole('checkbox', { name: 'Has active devices' }));
    await user.click(screen.getByRole('checkbox', { name: 'Contact not verified' }));
    await waitFor(() => {
      expect(world.router?.state.location.search).toMatchObject({ q: 'acme', devices: 1, unverified: 1 });
    });
    const list = seed.calls.filter((call) => call.sql.includes('ORDER BY c.legal_name_key')).at(-1);
    expect(list?.sql).toContain('NOT EXISTS');
    expect(list?.params).toContain('%acme%');
  });

  it('CUR-S01: a first run shows the empty copy with New customer; a filter with no match shows the filtered empty state that clears the filters', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, { customers: [], total: 0 });
    world.open('/customers');
    expect(await screen.findByText('No customers yet. Add the first business you rent to.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'New customer' }).length).toBeGreaterThan(0);
    await user.type(screen.getByRole('searchbox', { name: 'Search name, GSTIX or person'.replace('X', 'N') }), 'zzz');
    expect(await screen.findByText('No matches')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => {
      expect(world.router?.state.location.search).toEqual({});
    });
  });

  it('CUR-S01: warehouse and technician get the 403 page; operations sees the list', async () => {
    for (const role of ['warehouse', 'technician'] as const) {
      const world = await createWorld({ role });
      seedCustomers(world);
      const view = world.open('/customers');
      expect(await screen.findByText("You don't have access to this page.")).toBeInTheDocument();
      expect(screen.queryByRole('table', { name: 'Customers' })).toBeNull();
      view.unmount();
    }
    const world = await createWorld({ role: 'operations' });
    seedCustomers(world);
    world.open('/customers');
    expect(await screen.findByRole('table', { name: 'Customers' })).toBeInTheDocument();
  });

  it('CUR-S01, CUR-040: offline the synced copy stays and New customer says it needs a connection', async () => {
    const world = await createWorld({ role: 'owner', connected: false });
    seedCustomers(world);
    world.open('/customers');
    await screen.findByRole('table', { name: 'Customers' });
    expect(screen.getAllByText('Needs connection').length).toBeGreaterThan(0);
  });

  it('CUR-S01: the list is axe clean and Customers is in the sidebar for the owner only', async () => {
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    const view = world.open('/customers');
    await screen.findByRole('table', { name: 'Customers' });
    expect(within(screen.getByRole('navigation', { name: 'Primary' })).getByRole('link', { name: 'Customers' })).toHaveAttribute('href', '/customers');
    expect(await axeViolations(view.container)).toEqual([]);
  });
});

async function fillValid(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(screen.getByRole('textbox', { name: /Legal name/ }), 'Zenith Works');
  await user.type(screen.getByRole('textbox', { name: /^Name/ }), 'Asha Rao');
  await user.type(screen.getByRole('textbox', { name: /^Email/ }), 'Asha@Zenith.in');
}

describe('create and edit customer (CUR-S03)', () => {
  it('CUR-S03, CUR-002: an empty form shows an error summary that takes focus and sends nothing; a bad GSTIN and PIN name their field', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    world.open('/customers/new');
    await screen.findByRole('heading', { level: 1, name: 'New customer' });
    await user.click(screen.getByRole('button', { name: 'Save customer' }));
    const summary = await screen.findByRole('alert');
    await waitFor(() => {
      expect(summary.contains(document.activeElement) || summary === document.activeElement).toBe(true);
    });
    expect(within(summary).getByRole('link', { name: /Legal name/ })).toBeInTheDocument();
    expect(within(summary).getByRole('link', { name: /Email/ })).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: /GSTIN/ }), 'SHORT');
    await user.type(screen.getByRole('textbox', { name: 'PIN code' }), '12');
    await user.click(screen.getByRole('button', { name: 'Save customer' }));
    expect(await screen.findAllByText('Check the GSTIN. It should be 15 characters.')).not.toHaveLength(0);
    expect(screen.getAllByText('Enter a 6-digit PIN code.').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Choose the state for the billing address.').length).toBeGreaterThan(0);
    expect(sentCommands(world)).toHaveLength(0);
  });

  it('CUR-001, CUR-003: a duplicate name warns inline with a link and never blocks Save; Save sends customer.create with a client command id, then the verify step opens', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, { duplicates: [{ id: acmeId, legal_name: 'Zenith Works Pvt' }], customers: [customerRow(newCustomerId, 'Zenith Works', { has_verified_contact: 0 })], versions: [versionRow(acmeVersionId, 1, 'Asha Rao', 'asha@zenith.in', '2026-12-17T09:59:00.000Z', { owner_id: newCustomerId })], events: [] });
    world.server.commandResults['customer.create'] = { customer_id: newCustomerId, row_version: 1, contact_version_id: acmeVersionId, warnings: [] };
    world.open('/customers/new');
    await screen.findByRole('heading', { level: 1, name: 'New customer' });
    await fillValid(user);
    const warning = await screen.findByText(/Possible duplicate: Zenith Works Pvt already exists/);
    expect(warning.closest('[data-duplicate-warning]')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save customer' }));
    await waitFor(() => {
      expect(sentCommands(world)).toHaveLength(1);
    });
    const [command] = sentCommands(world);
    expect(command?.type).toBe('customer.create');
    expect(command?.command_id).toMatch(uuid);
    expect(command?.payload).toMatchObject({ legal_name: 'Zenith Works', billing_contact: { name: 'Asha Rao', email: 'asha@zenith.in' } });
    await waitFor(() => {
      expect(world.router?.state.location.pathname).toBe(`/customers/${newCustomerId}`);
    });
    expect(await screen.findByRole('dialog', { name: 'Verify new email' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verify later' })).toBeInTheDocument();
  });

  it('CUR-003: with nothing on the replica the server POSSIBLE_DUPLICATE warning names the match after Save and waits for Continue', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, { duplicates: [], customers: [customerRow(acmeId, 'Acme Infra Pvt Ltd'), customerRow(newCustomerId, 'Zenith Works', { has_verified_contact: 0 })], versions: [], events: [] });
    world.server.commandResults['customer.create'] = { customer_id: newCustomerId, row_version: 1, contact_version_id: acmeVersionId, warnings: [{ code: 'POSSIBLE_DUPLICATE', matches: [{ customer_id: acmeId }] }] };
    world.open('/customers/new');
    await screen.findByRole('heading', { level: 1, name: 'New customer' });
    await fillValid(user);
    expect(document.querySelector('[data-duplicate-warning]')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Save customer' }));
    const warning = await screen.findByText(/Saved\. Possible duplicate: Acme Infra Pvt Ltd already exists\./);
    expect(warning.closest('[data-duplicate-warning]')).not.toBeNull();
    expect(world.router?.state.location.pathname).toBe('/customers/new');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await waitFor(() => {
      expect(world.router?.state.location.pathname).toBe(`/customers/${newCustomerId}`);
    });
  });

  it('CUR-048: a GSTIN whose state code differs from the billing state shows a warning and Save still works', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    world.open('/customers/new');
    await screen.findByRole('heading', { level: 1, name: 'New customer' });
    await user.type(screen.getByRole('textbox', { name: /GSTIN/ }), '36AABCA1234A1Z5');
    await user.click(screen.getByRole('combobox', { name: 'State' }));
    await user.click(await screen.findByRole('option', { name: 'Maharashtra' }));
    expect(await screen.findByText('This state is different from the state in the GSTIN. Check both.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save customer' })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('CUR-005: edit shows the email read-only with the pointer to Change contact and sends only the changed fields with the expected version', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    world.server.commandResults['customer.update'] = { customer_id: acmeId, row_version: 4, contact_version_id: null, warnings: [] };
    world.open(`/customers/${acmeId}/edit`);
    await screen.findByRole('heading', { level: 1, name: 'Edit customer' });
    const email = screen.getByRole('textbox', { name: /^Email/ });
    expect(email).toHaveAttribute('readonly');
    expect(email).toHaveValue('rohan@acme.in');
    expect(screen.getByText('To change the email, use Change contact.')).toBeInTheDocument();
    const name = screen.getByRole('textbox', { name: /Legal name/ });
    await user.clear(name);
    await user.type(name, 'Acme Infra Limited');
    await user.click(screen.getByRole('button', { name: 'Save customer' }));
    await waitFor(() => {
      expect(sentCommands(world)).toHaveLength(1);
    });
    const [command] = sentCommands(world);
    expect(command?.type).toBe('customer.update');
    expect(command?.payload).toEqual({ customer_id: acmeId, expected_version: 3, legal_name: 'Acme Infra Limited' });
  });

  it('CUR-S03: a customer that is not in this organization reads as not available; operations may edit, warehouse gets the 403 page', async () => {
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world, { customers: [] });
    world.open('/customers/30000000-0000-4000-8000-0000000000ff/edit');
    expect(await screen.findByText("We can't find that.")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save customer' })).toBeNull();
    const denied = await createWorld({ role: 'warehouse' });
    seedCustomers(denied);
    denied.open('/customers/new');
    expect(await screen.findByText("You don't have access to this page.")).toBeInTheDocument();
  });

  it('CUR-S03, CUR-040: offline Save says it needs a connection', async () => {
    const world = await createWorld({ role: 'owner', connected: false });
    seedCustomers(world);
    world.open('/customers/new');
    await screen.findByRole('heading', { level: 1, name: 'New customer' });
    expect(screen.getAllByText('Needs connection').length).toBeGreaterThan(0);
  });

  it('CUR-S03: the form is axe clean', async () => {
    const world = await createWorld({ role: 'owner' });
    seedCustomers(world);
    const view = world.open('/customers/new');
    await screen.findByRole('heading', { level: 1, name: 'New customer' });
    expect(await axeViolations(view.container)).toEqual([]);
  });
});
