import { modelListQuery, selectModelList } from '@gearlivo/sdk';
import type { ModelListItem } from '@gearlivo/sdk';
import { useCan, useCommand, useQuery } from '@gearlivo/sdk/react';
import { Checkbox, DataTable, EmptyState, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from '@gearlivo/ui-web';
import type { DataTableColumn, DataTableQuery } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { z } from 'zod';
import { categories, searchText } from '../../../../app/asset-search.ts';
import { Freshness } from '../../../../app/freshness.tsx';
import { GatedPrimary } from '../../../../app/gated-primary.tsx';
import { requireCan } from '../../../../app/guards.ts';
import { PageHeader, useHomeCrumb } from '../../../../app/page-header.tsx';
import { useCommandGate } from '../../../../app/use-command-gate.ts';

const searchSchema = z.object({ category: searchText, archived: searchText });

export const Route = createFileRoute('/_app/assets/models/')({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    // Owner and operations edit, warehouse reads; the technician's asset.read is scoped, so this guard keeps them out (CTT-049).
    requireCan(context, 'asset.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cat', 'cmd']);
  },
  component: ModelsPage,
});

const any = '__any';
const pageSize = 50;

// CAT-S04: make, model, category, units, required accessories and status. The unit count is a SQL subquery.
function ModelsPage() {
  const t = useT();
  const home = useHomeCrumb();
  const navigate = Route.useNavigate();
  const search = Route.useSearch();
  const category = categories.find((entry) => entry === search.category);
  const showArchived = search.archived === '1';
  const models = useQuery(modelListQuery({ includeArchived: showArchived, ...(category === undefined ? {} : { category }) }), selectModelList);
  const canManage = useCan('model.manage');
  const addHandle = useCommand('model.create');
  const addGate = useCommandGate(addHandle, 'model.manage');
  const [page, setPage] = useState<DataTableQuery>({ page: 1 });
  const visible = models.data.slice((page.page - 1) * pageSize, page.page * pageSize);

  const columns: readonly DataTableColumn<ModelListItem>[] = [
    { id: 'make', label: t('cat.model.make'), cell: (model) => model.make },
    {
      id: 'name',
      label: t('cat.model.name'),
      cell: (model) => (
        <Link to="/assets/models/$modelId" params={{ modelId: model.id }} className="text-link underline">
          {model.name}
        </Link>
      ),
    },
    { id: 'category', label: t('cat.model.category'), cell: (model) => t(`cat.category.${model.category}`) },
    { id: 'units', label: t('cat.model.units'), cell: (model) => t('cat.model.unitCount', { count: model.unitCount }), className: 'hidden lg:table-cell' },
    { id: 'accessories', label: t('cat.model.accessories'), cell: (model) => String(model.accessoryCount), className: 'hidden md:table-cell' },
    { id: 'status', label: t('cat.model.status'), cell: (model) => t(model.archived ? 'cat.model.statusArchived' : 'cat.model.statusActive') },
  ];

  const addModel = canManage ? (
    <GatedPrimary asChild reasonKey={addGate.reasonKey} pendingLabel={undefined}>
      <Link to="/assets/models/new">{t('cat.model.add')}</Link>
    </GatedPrimary>
  ) : null;
  const filtered = category !== undefined || showArchived;

  return (
    <>
      <PageHeader crumbs={[home, { label: t('cat.list.title'), to: '/assets' }, { label: t('cat.model.title') }]} title={t('cat.model.title')} />
      <div className="flex flex-wrap items-center gap-4">
        {addModel}
        <Freshness />
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="model-filter-category">{t('cat.filter.category')}</Label>
          <Select
            value={category ?? any}
            onValueChange={(next) => {
              setPage({ page: 1 });
              void navigate({ search: (previous) => ({ ...previous, category: next === any ? undefined : next }) });
            }}
          >
            <SelectTrigger id="model-filter-category" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={any}>{t('cat.filter.any')}</SelectItem>
              {categories.map((value) => (
                <SelectItem key={value} value={value}>
                  {t(`cat.category.${value}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2 pb-2">
          <Checkbox
            id="model-show-archived"
            checked={showArchived}
            onCheckedChange={(checked) => {
              setPage({ page: 1 });
              void navigate({ search: (previous) => ({ ...previous, archived: checked === true ? '1' : undefined }) });
            }}
          />
          <Label htmlFor="model-show-archived">{t('cat.model.showArchived')}</Label>
        </div>
      </div>
      <DataTable
        columns={columns}
        rows={visible}
        getRowId={(model) => model.id}
        query={page}
        onQueryChange={setPage}
        totalCount={models.data.length}
        pageSize={pageSize}
        caption={t('cat.model.title')}
        state={models.loading ? 'loading' : 'ready'}
      >
        <DataTable.Empty>
          {filtered ? (
            <EmptyState
              variant="filtered"
              onClearFilters={() => {
                void navigate({ search: {} });
              }}
            />
          ) : (
            <EmptyState>
              <EmptyState.Title>{t('cat.model.emptyTitle')}</EmptyState.Title>
              <EmptyState.Body>{t('cat.model.emptyBody')}</EmptyState.Body>
              {addModel === null ? null : <EmptyState.Action>{addModel}</EmptyState.Action>}
            </EmptyState>
          )}
        </DataTable.Empty>
      </DataTable>
    </>
  );
}
