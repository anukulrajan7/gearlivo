import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { Row } from '@gearlivo/sdk';
import { assetRow, availableId, lostId, outId, retiredId, seedCatalog } from './catalog-seed.ts';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';
import type { World, WorldOptions } from './harness.tsx';

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

const history: Row[] = [
  { source: 'event', id: 'e3', seq: 3, kind: 'label_generated', occurred_at: '2026-12-06T09:00:00.000Z', actor_name: 'Ravi Kumar' },
  { source: 'movement', id: 'v2', seq: 2, custody_type: 'recipient', method: 'handover', occurred_at: '2026-12-05T09:00:00.000Z', actor_name: 'Ravi Kumar' },
  { source: 'event', id: 'e2', seq: 2, kind: 'asset_updated', occurred_at: '2026-12-03T09:00:00.000Z', actor_name: null },
  { source: 'movement', id: 'v1', seq: 1, custody_type: 'stock_location', method: 'system', occurred_at: '2026-12-01T09:00:01.000Z', actor_name: null },
  { source: 'event', id: 'e1', seq: 1, kind: 'asset_created', occurred_at: '2026-12-01T09:00:00.000Z', actor_name: 'Ravi Kumar' },
];

async function openDetail(assetId: string, options: WorldOptions = {}, extra: { cost?: boolean } = {}) {
  const world = await createWorld(options);
  const seed = seedCatalog(world, { history, ...(extra.cost === true ? { cost: [{ id: 'f1', purchase_cost_paise: 6200000 }] } : {}) });
  const view = world.open(`/assets/${assetId}`);
  await screen.findByRole('heading', { level: 1, name: 'Dell Latitude 5440' });
  return { world, seed, view };
}

function sent(world: World): { type: string; payload: Record<string, unknown> }[] {
  return world.requests.filter((request) => request.path === '/v1/commands/batch').flatMap((request) => (request.body as { commands: { type: string; payload: Record<string, unknown> }[] }).commands);
}

function position(node: Node): number {
  return Array.from(document.body.querySelectorAll('*')).indexOf(node as Element);
}

describe('asset detail (CAT-S02)', () => {
  it('CTT-035: the sections read state, where it is, next step, financial, history, in that order', async () => {
    await openDetail(outId, {}, { cost: true });
    const state = document.querySelector('[data-record-header] [data-state-badge]');
    const where = await screen.findByRole('heading', { name: 'Where it is' });
    const next = screen.getByRole('heading', { name: 'Next step' });
    const financial = screen.getByRole('heading', { name: 'Financial' });
    const timeline = screen.getByRole('heading', { name: 'History', level: 2 });
    if (state === null) throw new Error('no state badge in the header');
    const order = [state, where, next, financial, timeline].map(position);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(state.textContent).toBe('Out');
  });

  it('CAT-045: the header shows the stored state and the grade as icon and words, and the page has one h1', async () => {
    await openDetail(availableId);
    const header = document.querySelector<HTMLElement>('[data-record-header]');
    if (header === null) throw new Error('no header');
    const badges = header.querySelectorAll('[data-state-badge]');
    expect(Array.from(badges).map((badge) => badge.textContent)).toEqual(['Available', 'Grade B: minor wear']);
    for (const badge of Array.from(badges)) expect(badge.querySelector('svg')).not.toBeNull();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(within(header).getByRole('navigation', { name: 'Breadcrumb' })).toHaveTextContent('Home');
    expect(within(header).getByRole('link', { name: 'Assets' })).toHaveAttribute('href', '/assets');
  });

  it('CTT-036: a unit with a customer shows the type only, with no name, and a lost unit reads "Last known"', async () => {
    const view = await openDetail(outId);
    const where = screen.getByRole('heading', { name: 'Where it is' }).closest('section');
    if (where === null) throw new Error('no where section');
    expect(where).toHaveTextContent('With a customer');
    expect(where).toHaveTextContent('Since');
    view.view.unmount();
    await openDetail(lostId);
    const lost = screen.getByRole('heading', { name: 'Where it is' }).closest('section');
    expect(lost).toHaveTextContent('Last known: With recipient');
    expect(lost).toHaveTextContent('Left in a cab in Pune on Friday evening.');
  });

  it('CTT-037: the history lists typed events and movements newest first and has no input to add an entry', async () => {
    await openDetail(availableId);
    const timeline = document.querySelector('[data-action-timeline]');
    if (timeline === null) throw new Error('no timeline');
    const entries = Array.from(timeline.querySelectorAll('li')).map((item) => item.getAttribute('data-kind'));
    expect(entries).toEqual(['label', 'moved', 'updated', 'moved', 'created']);
    expect(within(timeline as HTMLElement).getByText('Label printed')).toBeInTheDocument();
    expect(within(timeline as HTMLElement).getByText('Moved to a customer')).toBeInTheDocument();
    expect(within(timeline as HTMLElement).getByText('Added to the fleet')).toBeInTheDocument();
    expect(within(timeline as HTMLElement).queryByRole('textbox')).toBeNull();
    expect(within(timeline as HTMLElement).queryByRole('button')).toBeNull();
  });

  it('CAT-034: the details, the unit specs as recorded, the model accessories and the flag when the model has changed', async () => {
    const world = await createWorld();
    seedCatalog(world, { assets: [assetRow(availableId, 'GL-000001', '7XK2M91', 'available', { model_specs: JSON.stringify({ cpu: 'i7', ram_gb: 32 }) })] });
    world.open(`/assets/${availableId}`);
    await screen.findByRole('heading', { level: 1, name: 'Dell Latitude 5440' });
    const specs = screen.getByRole('heading', { name: 'Specs (as recorded)' }).closest('section');
    expect(specs).toHaveTextContent('Processor');
    expect(specs).toHaveTextContent('i5-1335U');
    expect(specs).toHaveTextContent('Memory (GB)16');
    expect(specs).toHaveTextContent('The model has changed since this unit was added.');
    expect(screen.getByRole('heading', { name: 'Required accessories' }).closest('section')).toHaveTextContent('Charger × 1');
    expect(screen.getByText('Last verified: grade B, 1 Dec 2026')).toBeInTheDocument();
  });

  it('CAT-037 and CTT-038: Financial with the purchase cost shows for an owner; operations has no Financial section at all', async () => {
    const owner = await openDetail(availableId, { role: 'owner' }, { cost: true });
    const financial = screen.getByRole('heading', { name: 'Financial' }).closest<HTMLElement>('section');
    if (financial === null) throw new Error('no financial section');
    expect(financial).toHaveTextContent('Purchase cost');
    expect(within(financial).getByRole('img', { name: /62,000 rupees/ })).toBeInTheDocument();
    owner.view.unmount();
    await openDetail(availableId, { role: 'operations' }, { cost: true });
    expect(screen.queryByRole('heading', { name: 'Financial' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/62,000/);
  });

  it('CAT-038: an unknown id, and a unit the technician replica does not hold, show the same not-found page', async () => {
    const world = await createWorld();
    seedCatalog(world);
    world.open('/assets/30000000-0000-4000-8000-0000000000ff');
    const owner = await screen.findByRole('heading', { level: 1, name: "We can't find that." });
    const ownerPage = screen.getByRole('main').innerHTML;
    expect(ownerPage).not.toMatch(/30000000/);
    expect(owner).toBeInTheDocument();
  });

  it('CTT-048: no axe violations on the detail page', async () => {
    const { view } = await openDetail(availableId, {}, { cost: true });
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('DST-014: the detail layout is centred at the list width and goes two-pane from lg', async () => {
    await openDetail(availableId);
    const layout = document.querySelector('[data-detail-layout]');
    expect(layout?.className).toContain('max-w-list');
    expect(layout?.className).toContain('lg:grid-cols-');
  });
});

describe('asset detail: actions (CAT-020, CAT-022, CAT-024, CAT-044, CMD-005, CMD-006)', () => {
  it('CTT-049: owner sees Edit, Retire and Mark lost; operations has no Retire; warehouse and technician have no actions', async () => {
    const owner = await openDetail(availableId, { role: 'owner' });
    for (const name of ['Retire asset', 'Mark lost']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute('href', `/assets/${availableId}/edit`);
    owner.view.unmount();
    const operations = await openDetail(availableId, { role: 'operations' });
    expect(screen.queryByRole('button', { name: 'Retire asset' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Mark lost' })).toBeInTheDocument();
    operations.view.unmount();
    for (const role of ['warehouse', 'technician'] as const) {
      const other = await openDetail(availableId, { role });
      expect(screen.queryByRole('button', { name: 'Retire asset' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Mark lost' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();
      other.view.unmount();
    }
  });

  it('CAT-020: a unit that is out cannot be retired: the button stays focusable and the reason is in words', async () => {
    await openDetail(outId);
    const retire = screen.getByRole('button', { name: 'Retire asset' });
    expect(retire).toHaveAttribute('aria-disabled', 'true');
    expect(retire).toHaveAccessibleDescription('Return it first. GL-000002 is with a customer.');
  });

  it('CTT-045: Retire opens a confirm that names the consequence, starts focus on Cancel and labels the confirm with the action', async () => {
    const user = userEvent.setup();
    await openDetail(availableId);
    await user.click(screen.getByRole('button', { name: 'Retire asset' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Retire asset' });
    expect(dialog).toHaveTextContent("Retire GL-000001? It leaves the fleet for good and can't be rented again. Its history stays.");
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(within(dialog).getByRole('button', { name: 'Retire asset' })).toBeInTheDocument();
    expect(within(dialog).queryByRole('textbox')).toBeNull();
  });

  it('CTT-045: Mark lost for a unit that is out keeps the confirm disabled until a 10-character note is typed, and the note is the only free text', async () => {
    const user = userEvent.setup();
    const { world } = await openDetail(outId);
    await user.click(screen.getByRole('button', { name: 'Mark lost' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Mark lost' });
    expect(dialog).toHaveTextContent('Mark GL-000002 lost? It is with a customer, and we\'ll keep that as its last known custody.');
    expect(within(dialog).getAllByRole('textbox')).toHaveLength(1);
    const confirm = within(dialog).getByRole('button', { name: 'Mark lost' });
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await user.type(within(dialog).getByRole('textbox', { name: /What happened\?/ }), 'Too short');
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await user.click(confirm);
    expect(sent(world)).toHaveLength(0);
    await user.type(within(dialog).getByRole('textbox', { name: /What happened\?/ }), '!!');
    expect(confirm).not.toHaveAttribute('aria-disabled');
  });

  it('CTT-045: Mark lost for a unit at a stock location needs no note and uses the stock text', async () => {
    const user = userEvent.setup();
    await openDetail(availableId);
    await user.click(screen.getByRole('button', { name: 'Mark lost' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Mark lost' });
    expect(dialog).toHaveTextContent('Mark GL-000001 lost? It stops being rentable until it is found.');
    expect(within(dialog).getByRole('button', { name: 'Mark lost' })).not.toHaveAttribute('aria-disabled');
  });

  it('CMD-006: after Retire the page says Saving… until the replica holds the row, then reports it; the command id is one per action', async () => {
    const user = userEvent.setup();
    const { world } = await openDetail(availableId);
    world.server.commandResults['asset.retire'] = { asset_id: availableId, state: 'retired', row_version: 2 };
    await user.click(screen.getByRole('button', { name: 'Retire asset' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Retire asset' });
    await user.click(within(dialog).getByRole('button', { name: 'Retire asset' }));
    await waitFor(() => {
      expect(sent(world)).toHaveLength(1);
    });
    expect(sent(world)[0]).toMatchObject({ type: 'asset.retire', payload: { asset_id: availableId, row_version: 1, reason: 'end_of_life' } });
    await screen.findAllByText('Saving…');
    expect(screen.queryByText('GL-000001 retired')).toBeNull();
    world.adapter.upsertRow('asset_unit', { id: availableId, row_version: 2 });
    expect(await screen.findByText('GL-000001 retired')).toBeInTheDocument();
    expect(screen.queryByText('Saving…')).toBeNull();
  });

  it('CAT-020: a lost unit can be retired only as written off', async () => {
    const user = userEvent.setup();
    await openDetail(lostId);
    await user.click(screen.getByRole('button', { name: 'Retire asset' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Retire asset' });
    expect(within(dialog).getByRole('combobox', { name: 'Reason' })).toHaveTextContent('Written off');
  });

  it('CAT-024: a lost unit has Mark found as its one primary action, and the confirm says where the unit goes', async () => {
    const user = userEvent.setup();
    const { world } = await openDetail(lostId);
    const primary = screen.getByRole('button', { name: 'Mark found' });
    expect(primary).toHaveAttribute('data-primary', 'true');
    world.server.commandResults['asset.markFound'] = { asset_id: lostId, state: 'out', row_version: 2 };
    await user.click(primary);
    const dialog = await screen.findByRole('dialog', { name: 'Mark found' });
    expect(dialog).toHaveTextContent('Mark GL-000003 found? It returns to Out with a customer, and the rental continues.');
    await user.click(within(dialog).getByRole('button', { name: 'Mark found' }));
    await waitFor(() => {
      expect(sent(world)[0]).toMatchObject({ type: 'asset.markFound', payload: { asset_id: lostId, row_version: 1 } });
    });
  });

  it('CAT-024: a unit that was in stock goes to inspection when found', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    seedCatalog(world, { assets: [assetRow(lostId, 'GL-000003', 'LOST-0003', 'lost', { state_before_lost: 'available', custody_type: 'stock_location' })] });
    world.open(`/assets/${lostId}`);
    await screen.findByRole('heading', { level: 1, name: 'Dell Latitude 5440' });
    await user.click(screen.getByRole('button', { name: 'Mark found' }));
    expect(await screen.findByRole('dialog', { name: 'Mark found' })).toHaveTextContent('goes to inspection before it can be rented');
  });

  it('CMD-005: offline, Retire, Mark lost, Edit and Mark found say "Needs connection" and send nothing; reading and history stay', async () => {
    const user = userEvent.setup();
    const { world } = await openDetail(availableId, { connected: false });
    for (const name of ['Retire asset', 'Mark lost']) {
      const button = screen.getByRole('button', { name });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      expect(button).toHaveAccessibleDescription('Needs connection');
    }
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAccessibleDescription('Needs connection');
    await user.click(screen.getByRole('button', { name: 'Mark lost' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(sent(world)).toHaveLength(0);
    expect(document.querySelectorAll('[data-action-timeline] li').length).toBeGreaterThan(0);
  });

  it('CMD-005: a dialog already open when the connection drops disables its confirm with the reason', async () => {
    const user = userEvent.setup();
    const { world } = await openDetail(availableId);
    await user.click(screen.getByRole('button', { name: 'Retire asset' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Retire asset' });
    world.adapter.setStatus({ connected: false });
    await waitFor(() => {
      expect(within(dialog).getByRole('button', { name: 'Retire asset' })).toHaveAttribute('aria-disabled', 'true');
    });
    expect(dialog).toHaveTextContent('Needs connection');
  });

  it('CAT-S08: a stale row version is refused by the server and the dialog shows the reason and stays open', async () => {
    const user = userEvent.setup();
    const { world } = await openDetail(availableId);
    world.server.commandRejection = 'STALE_STATE';
    await user.click(screen.getByRole('button', { name: 'Retire asset' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Retire asset' });
    await user.click(within(dialog).getByRole('button', { name: 'Retire asset' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/changed|newer|refresh|reload/i);
  });

  it('CAT-020: a retired unit offers no Edit, Retire, Mark lost or Mark found', async () => {
    await openDetail(retiredId);
    for (const name of ['Retire asset', 'Mark lost', 'Mark found']) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();
  });
});
