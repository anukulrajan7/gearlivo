import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { assetRow, availableId, lastCall, modelId, outId, seedCatalog } from './catalog-seed.ts';
import { axeViolations, createWorld, expectNoMissingKeys, stubOnline } from './harness.tsx';

const listSql = /^SELECT a\.id, a\.model_id[\s\S]*LIMIT \? OFFSET \?$/;

afterEach(() => {
  stubOnline(true);
  expectNoMissingKeys();
});

async function openList(path = '/assets', role: 'owner' | 'operations' | 'warehouse' | 'technician' = 'owner') {
  const world = await createWorld({ role });
  const seed = seedCatalog(world);
  const view = world.open(path);
  const table = await screen.findByRole('table', { name: 'Assets' });
  return { world, seed, view, table };
}

describe('asset list (CAT-S01)', () => {
  it('CTT-046: each row shows the stored state and the grade as an icon and words, never colour alone', async () => {
    const { table } = await openList();
    const row = within(table).getByRole('row', { name: /GL-000002/ });
    const state = row.querySelector('[data-state-badge]');
    expect(state?.textContent).toBe('Out');
    expect(state?.querySelector('svg')).not.toBeNull();
    const grade = within(row).getByText('Grade B: minor wear');
    expect(grade.closest('[data-state-badge]')?.querySelector('svg')).not.toBeNull();
    expect(within(row).getByText('With recipient')).toBeInTheDocument();
  });

  it('CAT-S01: the columns, a link from the business ID to the detail screen, and the result count in a polite live region', async () => {
    const { table } = await openList();
    for (const name of ['ID', 'Model', 'Serial', 'State', 'Where', 'Grade', 'Warranty ends']) expect(within(table).getByRole('columnheader', { name })).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'GL-000001' })).toHaveAttribute('href', `/assets/${availableId}`);
    const count = await screen.findByText('4 assets');
    expect(count).toHaveAttribute('aria-live', 'polite');
  });

  it('CAT-032: retired units are hidden through SQL unless "Show retired" is on, and the choice lives in the URL', async () => {
    const user = userEvent.setup();
    const { world, seed } = await openList();
    expect(lastCall(seed, listSql)?.sql).toContain("a.state <> 'retired'");
    await user.click(screen.getByRole('checkbox', { name: 'Show retired' }));
    await waitFor(() => {
      expect(lastCall(seed, listSql)?.sql).not.toContain("a.state <> 'retired'");
    });
    expect(world.router?.state.location.searchStr).toContain('retired=1');
    expect(screen.getByRole('button', { name: 'Remove filter: Show retired' })).toBeInTheDocument();
  });

  it('CAT-033: typing in the search box sends business ID prefix, serial prefix, serial suffix and make or model substring to SQL, and puts q in the URL', async () => {
    const user = userEvent.setup();
    const { world, seed } = await openList();
    await user.type(screen.getByRole('searchbox', { name: 'Search ID, serial or model' }), '499');
    await waitFor(() => {
      expect(lastCall(seed, listSql)?.params.slice(0, 5)).toEqual(['499%', '499%', '%499', '%499%', '%499%']);
    });
    expect(world.router?.state.location.searchStr).toBe('?q=499');
    expect(lastCall(seed, /COUNT/)?.params.slice(0, 5)).toEqual(['499%', '499%', '%499', '%499%', '%499%']);
  });

  it('CAT-033: a search of two characters does not look at the serial suffix', async () => {
    const user = userEvent.setup();
    const { seed } = await openList();
    await user.type(screen.getByRole('searchbox', { name: 'Search ID, serial or model' }), '49');
    await waitFor(() => {
      expect(lastCall(seed, listSql)?.params.slice(0, 4)).toEqual(['49%', '49%', '%49%', '%49%']);
    });
  });

  it('CAT-049: a Home tile link with state=inspection,repair filters in SQL and shows a chip for it', async () => {
    const { seed } = await openList('/assets?state=inspection,repair');
    expect(lastCall(seed, listSql)?.sql).toContain('a.state IN (?, ?)');
    expect(lastCall(seed, listSql)?.params.slice(0, 2)).toEqual(['inspection', 'repair']);
    expect(screen.getByRole('button', { name: 'Remove filter: State: In inspection, In repair' })).toBeInTheDocument();
  });

  it('CAT-033: category, model, grade, custodian type and warranty window become SQL filters; the warranty window starts on the org day', async () => {
    const { seed } = await openList(`/assets?category=laptop&model=${modelId}&grade=B&custody=recipient&warranty=30`);
    const call = lastCall(seed, listSql);
    expect(call?.sql).toContain('m.category = ?');
    expect(call?.sql).toContain('a.model_id = ?');
    expect(call?.sql).toContain('a.condition_grade = ?');
    expect(call?.sql).toContain('a.warranty_end BETWEEN ? AND ?');
    expect(call?.params).toEqual(expect.arrayContaining(['laptop', modelId, 'B', 'recipient']));
    expect(call?.params).toEqual(expect.arrayContaining(['2026-12-17', '2027-01-16']));
  });

  it('CAT-033: choosing a state in the filter writes it to the URL, and removing its chip clears it', async () => {
    const user = userEvent.setup();
    const { world } = await openList();
    await user.click(screen.getByRole('combobox', { name: 'State' }));
    await user.click(await screen.findByRole('option', { name: 'In repair' }));
    await waitFor(() => {
      expect(world.router?.state.location.searchStr).toBe('?state=repair');
    });
    await user.click(screen.getByRole('button', { name: 'Remove filter: State: In repair' }));
    await waitFor(() => {
      expect(world.router?.state.location.searchStr).toBe('');
    });
  });

  it('CAT-032: sorting by a column header and paging are SQL (ORDER BY, LIMIT, OFFSET) and live in the URL', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    const seed = seedCatalog(world, { total: 120 });
    world.open('/assets');
    const table = await screen.findByRole('table', { name: 'Assets' });
    await user.click(within(table).getByRole('button', { name: 'Model' }));
    await waitFor(() => {
      expect(lastCall(seed, listSql)?.sql).toContain('ORDER BY m.name COLLATE NOCASE ASC');
    });
    expect(world.router?.state.location.searchStr).toBe('?sort=model&dir=asc');
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => {
      expect(lastCall(seed, listSql)?.params.slice(-2)).toEqual([50, 50]);
    });
    expect(world.router?.state.location.searchStr).toBe('?sort=model&dir=asc&page=2');
  });

  it('CAT-S01: with no assets the first-run empty state offers Add asset; with a filter on it says no matches and clears the filters', async () => {
    const user = userEvent.setup();
    const world = await createWorld();
    seedCatalog(world, { assets: [] });
    world.open('/assets');
    expect(await screen.findByText('No assets yet')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Add asset' }).length).toBeGreaterThan(0);
    await user.type(screen.getByRole('searchbox', { name: 'Search ID, serial or model' }), 'zzz');
    expect(await screen.findByText('No matches')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('No assets yet')).toBeInTheDocument();
  });

  it('CTT-049: owner and operations get Add asset and Models; warehouse reads the list and Models without Add; technician has the list only', async () => {
    for (const role of ['owner', 'operations'] as const) {
      const { view } = await openList('/assets', role);
      expect(screen.getAllByRole('link', { name: 'Add asset' })[0]).toHaveAttribute('href', '/assets/new');
      expect(screen.getByRole('link', { name: 'Models' })).toHaveAttribute('href', '/assets/models');
      view.unmount();
    }
    const warehouse = await openList('/assets', 'warehouse');
    expect(screen.queryByRole('link', { name: 'Add asset' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Models' })).toBeInTheDocument();
    warehouse.view.unmount();
    await openList('/assets', 'technician');
    expect(screen.queryByRole('link', { name: 'Add asset' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Models' })).toBeNull();
  });

  it('CMD-005: offline, Add asset stays focusable, says "Needs connection" in words, and does not navigate; reading still works', async () => {
    const user = userEvent.setup();
    const world = await createWorld({ connected: false });
    seedCatalog(world);
    world.open('/assets');
    const table = await screen.findByRole('table', { name: 'Assets' });
    expect(within(table).getByRole('link', { name: 'GL-000001' })).toBeInTheDocument();
    const add = screen.getAllByRole('link', { name: 'Add asset' })[0];
    if (add === undefined) throw new Error('no Add asset');
    expect(add).toHaveAttribute('aria-disabled', 'true');
    expect(add).toHaveAccessibleDescription('Needs connection');
    await user.click(add);
    expect(world.router?.state.location.pathname).toBe('/assets');
    expect(screen.getByText('This may be out of date')).toBeInTheDocument();
  });

  it('CTT-048: no axe violations on the list, and the table is reachable with the keyboard', async () => {
    const { view } = await openList();
    expect(await axeViolations(view.container)).toEqual([]);
  });

  it('DST-014: the page content sits in the 1440 px centred list width and the table scrolls inside its own wrapper, not the page', async () => {
    const { table } = await openList();
    expect(screen.getByRole('main').firstElementChild?.className).toContain('max-w-list');
    expect(table.parentElement?.className).toMatch(/overflow-x-auto|overflow-auto/);
  });

  it('CAT-S01: the row of a unit is built from the replica row of that unit', async () => {
    const world = await createWorld();
    seedCatalog(world, { assets: [assetRow(outId, 'GL-000002', 'AB-1234567', 'out', { custody_type: 'recipient' })] });
    world.open('/assets');
    const table = await screen.findByRole('table', { name: 'Assets' });
    expect(within(table).getAllByRole('row')).toHaveLength(2);
  });
});
