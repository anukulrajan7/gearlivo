import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { availableId, modelId, newAssetId, newModelId, seedCatalog } from './catalog-seed.ts';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World } from './harness.tsx';

afterEach(() => {
  vi.restoreAllMocks();
  stubOnline(true);
  expectNoMissingKeys();
});

function sent(world: World): { type: string; payload: Record<string, unknown> }[] {
  return world.requests.filter((request) => request.path === '/v1/commands/batch').flatMap((request) => (request.body as { commands: { type: string; payload: Record<string, unknown> }[] }).commands);
}

async function pickModel(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('combobox', { name: /Model/ }));
  await user.click(await screen.findByRole('option', { name: /Latitude 5440/ }));
}

describe('add and edit asset (CAT-S03)', () => {
  it('CTT-047: typing a serial that the replica already holds shows a warning naming the unit, and does not block the save', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    seedCatalog(world);
    world.open('/assets/new');
    await screen.findByRole('heading', { level: 1, name: 'Add asset' });
    await pickModel(user);
    await user.type(screen.getByRole('textbox', { name: /Serial number/ }), '7xk 2m-91');
    const hint = await screen.findByText('GL-000001 already has this serial.');
    expect(hint.closest('[role="status"]')).toHaveAttribute('data-serial-hint');
    world.server.commandResults['asset.create'] = { asset_id: newAssetId, row_version: 1 };
    await user.click(screen.getByRole('button', { name: 'Save asset' }));
    await waitFor(() => {
      expect(sent(world)).toHaveLength(1);
    });
  });

  it('CTT-047: the replica is stale, so the server refuses with SERIAL_DUPLICATE and the copy names the unit that has it', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    seedCatalog(world, { assets: [] });
    world.server.commandRejection = 'SERIAL_DUPLICATE';
    world.server.commandRejectionDetail = 'Serial already used by GL-000009';
    world.open('/assets/new');
    await screen.findByRole('heading', { level: 1, name: 'Add asset' });
    await pickModel(user);
    await user.type(screen.getByRole('textbox', { name: /Serial number/ }), 'ZZ-9');
    await user.click(screen.getByRole('button', { name: 'Save asset' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('GL-000009 already has serial ZZ-9.');
    expect(world.router?.state.location.pathname).toBe('/assets/new');
  });

  it('CAT-S03: an empty form shows an error summary that takes focus and links each field; nothing is sent', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    seedCatalog(world);
    world.open('/assets/new');
    await screen.findByRole('heading', { level: 1, name: 'Add asset' });
    await user.click(screen.getByRole('button', { name: 'Save asset' }));
    const summary = await screen.findByRole('alert', { name: /problem/i }).catch(() => screen.findByRole('alert'));
    await waitFor(() => {
      expect(summary.contains(document.activeElement) || summary === document.activeElement).toBe(true);
    });
    expect(within(summary).getByRole('link', { name: /Model/ })).toBeInTheDocument();
    expect(within(summary).getByRole('link', { name: /Serial number/ })).toBeInTheDocument();
    expect(sent(world)).toHaveLength(0);
  });

  it('CTT-046: Add asset sends one command, stays on the form until the replica holds the new row, then opens the detail screen', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    seedCatalog(world);
    world.server.commandResults['asset.create'] = { asset_id: newAssetId, row_version: 1 };
    world.open('/assets/new');
    await screen.findByRole('heading', { level: 1, name: 'Add asset' });
    await pickModel(user);
    await user.type(screen.getByRole('textbox', { name: /Serial number/ }), 'NEW-0001');
    await user.click(screen.getByRole('button', { name: 'Save asset' }));
    await waitFor(() => {
      expect(sent(world)).toHaveLength(1);
    });
    expect(sent(world)[0]).toMatchObject({ type: 'asset.create', payload: { model_id: modelId, serial: 'NEW-0001', condition_grade: 'A', initial_state: 'available' } });
    expect(world.router?.state.location.pathname).toBe('/assets/new');
    world.adapter.upsertRow('asset_unit', { id: newAssetId, row_version: 1 });
    await waitFor(() => {
      expect(world.router?.state.location.pathname).toBe(`/assets/${newAssetId}`);
    });
  });

  it('CTT-049: operations may add an asset and sees no cost field; the owner sees it; warehouse and technician get the 403 page', async () => {
    const owner = await createWorld({ role: 'owner' });
    seedCatalog(owner);
    const ownerView = owner.open('/assets/new');
    expect(await screen.findByRole('textbox', { name: /Purchase cost/ })).toBeInTheDocument();
    ownerView.unmount();
    const operations = await createWorld({ role: 'operations' });
    seedCatalog(operations);
    const operationsView = operations.open('/assets/new');
    await screen.findByRole('heading', { level: 1, name: 'Add asset' });
    expect(screen.queryByRole('textbox', { name: /Purchase cost/ })).toBeNull();
    operationsView.unmount();
    for (const role of ['warehouse', 'technician'] as const) {
      const world = await createWorld({ role });
      seedCatalog(world);
      const view = world.open('/assets/new');
      expect(await screen.findByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeInTheDocument();
      view.unmount();
    }
  });

  it('CMD-005: offline, Save asset stays focusable, says "Needs connection" and sends nothing', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ connected: false });
    seedCatalog(world);
    world.open('/assets/new');
    await screen.findByRole('heading', { level: 1, name: 'Add asset' });
    const save = screen.getByRole('button', { name: 'Save asset' });
    expect(save).toHaveAttribute('aria-disabled', 'true');
    expect(save).toHaveAccessibleDescription('Needs connection');
    await user.click(save);
    expect(sent(world)).toHaveLength(0);
  });

  it('CAT-S03: with no models the picker is replaced by a prompt to add one', async () => {
    const world = await createWorld();
    seedCatalog(world, { models: [] });
    world.open('/assets/new');
    expect(await screen.findByText('Add a model before you add an asset.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Add a model' })).toHaveAttribute('href', '/assets/models/new');
  });

  it('CTT-048: no axe violations on the add asset form', async () => {
    const world = await createWorld();
    seedCatalog(world);
    const view = world.open('/assets/new');
    await screen.findByRole('heading', { level: 1, name: 'Add asset' });
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('CAT-S03: editing shows the model and serial as read-only text, and saves only what changed', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    seedCatalog(world);
    world.open(`/assets/${availableId}/edit`);
    await screen.findByRole('heading', { level: 1, name: 'Edit asset' });
    expect(screen.getByText('7XK2M91')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /Serial number/ })).toBeNull();
    await user.type(screen.getByRole('textbox', { name: /Asset tag/ }), 'TAG-77');
    await user.click(screen.getByRole('button', { name: 'Save asset' }));
    await waitFor(() => {
      expect(sent(world)).toHaveLength(1);
    });
    expect(sent(world)[0]).toMatchObject({ type: 'asset.update', payload: { asset_id: availableId, row_version: 1, asset_tag: 'TAG-77' } });
  });

  it('CAT-S03: editing an unknown unit shows the not-found page', async () => {
    const world = await createWorld();
    seedCatalog(world);
    world.open('/assets/30000000-0000-4000-8000-0000000000ff/edit');
    expect(await screen.findByRole('heading', { level: 1, name: "We can't find that." })).toBeInTheDocument();
  });
});

describe('unsaved changes guard (CAT-S03)', () => {
  it('CTT-045: leaving a dirty form opens a dialog first, and Keep editing stays put', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    seedCatalog(world);
    world.open('/assets/new');
    await screen.findByRole('heading', { level: 1, name: 'Add asset' });
    await user.type(screen.getByRole('textbox', { name: /Serial number/ }), 'DIRTY-1');
    void world.router?.navigate({ to: '/assets' });
    const dialog = await screen.findByRole('alertdialog', { name: 'Leave without saving?' });
    expect(within(dialog).getByText('Your changes to this form will be lost.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(world.router?.state.location.pathname).toBe('/assets/new');
    expect(screen.getByRole('textbox', { name: /Serial number/ })).toHaveValue('DIRTY-1');
  });

  it('CTT-045: Discard changes in the dialog lets the navigation go ahead', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    seedCatalog(world);
    world.open('/assets/new');
    await screen.findByRole('heading', { level: 1, name: 'Add asset' });
    await user.type(screen.getByRole('textbox', { name: /Serial number/ }), 'DIRTY-2');
    void world.router?.navigate({ to: '/assets' });
    const dialog = await screen.findByRole('alertdialog', { name: 'Leave without saving?' });
    await user.click(within(dialog).getByRole('button', { name: 'Discard changes' }));
    await waitFor(() => {
      expect(world.router?.state.location.pathname).toBe('/assets');
    });
  });

  it('CTT-045: a clean form leaves without a dialog', async () => {
    const world = await createWorld();
    seedCatalog(world);
    world.open('/assets/new');
    await screen.findByRole('heading', { level: 1, name: 'Add asset' });
    await world.router?.navigate({ to: '/assets' });
    await waitFor(() => {
      expect(world.router?.state.location.pathname).toBe('/assets');
    });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('CTT-045: after a successful save the form opens the new asset without a dialog', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    seedCatalog(world);
    world.server.commandResults['asset.create'] = { asset_id: newAssetId, row_version: 1 };
    world.open('/assets/new');
    await screen.findByRole('heading', { level: 1, name: 'Add asset' });
    await pickModel(user);
    await user.type(screen.getByRole('textbox', { name: /Serial number/ }), 'SAVED-1');
    await user.click(screen.getByRole('button', { name: 'Save asset' }));
    await waitFor(() => {
      expect(sent(world)).toHaveLength(1);
    });
    world.adapter.upsertRow('asset_unit', { id: newAssetId, row_version: 1 });
    await waitFor(() => {
      expect(world.router?.state.location.pathname).toBe(`/assets/${newAssetId}`);
    });
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});

describe('models (CAT-S04, CAT-S05)', () => {
  it('CAT-S04: the list shows make, model, category, unit count and status; archived models are hidden until asked for; the choice is in the URL', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    seedCatalog(world);
    world.open('/assets/models');
    const table = await screen.findByRole('table', { name: 'Models' });
    expect(within(table).getByRole('link', { name: 'Latitude 5440' })).toHaveAttribute('href', `/assets/models/${modelId}`);
    expect(within(table).getByText('2 units')).toBeInTheDocument();
    expect(within(table).queryByText('ProBook 450')).toBeNull();
    await user.click(screen.getByRole('checkbox', { name: 'Show archived' }));
    expect(await within(table).findByText('ProBook 450')).toBeInTheDocument();
    expect(world.router?.state.location.searchStr).toBe('?archived=1');
  });

  it('CAT-S04: with no models the empty state offers Add model to those who can manage models', async () => {
    const world = await createWorld();
    seedCatalog(world, { models: [] });
    world.open('/assets/models');
    expect(await screen.findByText('No models yet')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Add model' })[0]).toHaveAttribute('href', '/assets/models/new');
  });

  it('CTT-049: warehouse reads models without Add model; operations manages them; technician gets the 403 page', async () => {
    const warehouse = await createWorld({ role: 'warehouse' });
    seedCatalog(warehouse);
    const view = warehouse.open('/assets/models');
    await screen.findByRole('table', { name: 'Models' });
    expect(screen.queryByRole('link', { name: 'Add model' })).toBeNull();
    view.unmount();
    const operations = await createWorld({ role: 'operations' });
    seedCatalog(operations);
    const operationsView = operations.open('/assets/models');
    await screen.findByRole('table', { name: 'Models' });
    expect(screen.getByRole('link', { name: 'Add model' })).toBeInTheDocument();
    operationsView.unmount();
    const technician = await createWorld({ role: 'technician' });
    seedCatalog(technician);
    technician.open('/assets/models');
    expect(await screen.findByRole('heading', { level: 1, name: "You don't have access to this page." })).toBeInTheDocument();
  });

  it('CTT-046: Add model sends one command with the required accessories, then opens the model once the replica holds it', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    seedCatalog(world);
    world.server.commandResults['model.create'] = { model_id: newModelId, row_version: 1 };
    world.open('/assets/models/new');
    await screen.findByRole('heading', { level: 1, name: 'Add model' });
    await user.type(screen.getByRole('textbox', { name: /Make/ }), 'Lenovo');
    await user.type(screen.getByRole('textbox', { name: /Model name/ }), 'ThinkPad T14');
    await user.click(screen.getByRole('combobox', { name: /Category/ }));
    await user.click(await screen.findByRole('option', { name: 'Laptop' }));
    await user.click(screen.getByRole('button', { name: 'Add accessory' }));
    await user.type(screen.getByRole('textbox', { name: 'Accessory name' }), 'Charger');
    await user.click(screen.getByRole('button', { name: 'Save model' }));
    await waitFor(() => {
      expect(sent(world)).toHaveLength(1);
    });
    expect(sent(world)[0]).toMatchObject({ type: 'model.create', payload: { make: 'Lenovo', name: 'ThinkPad T14', category: 'laptop', required_accessories: [{ name: 'Charger', quantity: 1 }] } });
    world.adapter.upsertRow('model', { id: newModelId, row_version: 1 });
    await waitFor(() => {
      expect(world.router?.state.location.pathname).toBe(`/assets/models/${newModelId}`);
    });
  });

  it('CAT-S05: the model screen shows the editor, units by state and the units; warehouse gets it read-only; an unknown model is a 404', async () => {
    const world = await createWorld({ role: 'warehouse' });
    seedCatalog(world, { stateCounts: [{ state: 'available', total: 1 }, { state: 'out', total: 1 }] });
    const view = world.open(`/assets/models/${modelId}`);
    await screen.findByRole('heading', { level: 1, name: 'Dell Latitude 5440' });
    expect(screen.getByText('You can read this model but not change it.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save model' })).toBeNull();
    expect(within(screen.getByRole('list', { name: 'Units' })).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getAllByRole('link', { name: /GL-00000/ }).length).toBeGreaterThan(0);
    view.unmount();
    const missing = await createWorld();
    seedCatalog(missing);
    missing.open('/assets/models/10000000-0000-4000-8000-0000000000ff');
    expect(await screen.findByRole('heading', { level: 1, name: "We can't find that." })).toBeInTheDocument();
  });

  it('CMD-005: offline, Save model says "Needs connection" and sends nothing', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ role: 'owner', connected: false });
    seedCatalog(world);
    world.open(`/assets/models/${modelId}`);
    await screen.findByRole('heading', { level: 1, name: 'Edit model' });
    const save = screen.getByRole('button', { name: 'Save model' });
    expect(save).toHaveAccessibleDescription('Needs connection');
    await user.click(save);
    expect(sent(world)).toHaveLength(0);
  });

  it('CTT-048: no axe violations on the models list and the model editor', async () => {
    const world = await createWorld();
    seedCatalog(world);
    const list = world.open('/assets/models');
    await screen.findByRole('table', { name: 'Models' });
    expect(await axeViolations(list.container)).toEqual([]);
    list.unmount();
    const detail = world.open(`/assets/models/${modelId}`);
    await screen.findByRole('heading', { level: 1, name: 'Edit model' });
    expect(await axeViolations(detail.container)).toEqual([]);
  });
});
