import { ASSET_STATES, assetCountQuery, assetListQuery, modelListQuery, selectAssetList, selectModelList, selectRowTotal } from '@gearlivo/sdk';
import type { AssetListItem } from '@gearlivo/sdk';
import { useCan, useCommand, useQuery, useSdk } from '@gearlivo/sdk/react';
import {
  Button,
  Checkbox,
  DataTable,
  EmptyState,
  Icon,
  Input,
  Label,
  OrgDate,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StateBadge,
  useT,
  useUi,
} from '@gearlivo/ui-web';
import type { DataTableColumn, DataTableQuery } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { assetSearchSchema, categories, custodianTypes, filtersOf, gradeValues, hasActiveFilter, listStateOf, pageSize, searchWith, warrantyWindows } from '../../../app/asset-search.ts';
import type { AssetSearch } from '../../../app/asset-search.ts';
import { custodyKey } from '../../../app/custody.ts';
import { Freshness } from '../../../app/freshness.tsx';
import { GatedPrimary } from '../../../app/gated-primary.tsx';
import { requireCanSee } from '../../../app/guards.ts';
import { isoDayIn } from '../../../app/org-date.ts';
import { assetGroup, gradeGroup } from '../../../app/state-groups.ts';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';
import { useCommandGate } from '../../../app/use-command-gate.ts';

export const Route = createFileRoute('/_app/assets/')({
  validateSearch: assetSearchSchema,
  beforeLoad: ({ context }) => {
    // The technician's asset.read is "assigned": the screen opens and the replica holds only their assets (CAT-038).
    requireCanSee(context, 'asset.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cat', 'cmd']);
  },
  component: AssetsPage,
});

const any = '__any';

interface FilterSelectProps {
  readonly id: string;
  readonly label: string;
  readonly value: string | undefined;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly onChange: (value: string | undefined) => void;
}

function FilterSelect({ id, label, value, options, onChange }: FilterSelectProps) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Select
        value={value ?? any}
        onValueChange={(next) => {
          onChange(next === any ? undefined : next);
        }}
      >
        <SelectTrigger id={id} className="w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={any}>{t('cat.filter.any')}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

interface Chip {
  readonly id: string;
  readonly label: string;
  readonly clear: Partial<Record<keyof AssetSearch, undefined>>;
}

// CAT-S01: filter, sort and page live in the URL and run as SQL on the replica (CAT-032). Rows link to the detail screen.
function AssetsPage() {
  const t = useT();
  const sdk = useSdk();
  const { orgTimeZone } = useUi();
  const home = useHomeCrumb();
  const navigate = Route.useNavigate();
  const search = Route.useSearch();
  const state = listStateOf(search);
  const canAdd = useCan('asset.create');
  const canReadModels = useCan('asset.read');
  const addHandle = useCommand('asset.create');
  const addGate = useCommandGate(addHandle, 'asset.create');
  const today = useMemo(() => isoDayIn(sdk.now(), orgTimeZone), [sdk, orgTimeZone]);
  const filters = filtersOf(state, today);
  const list = useQuery(assetListQuery({ ...filters, sort: state.sort, direction: state.direction, limit: pageSize, offset: (state.page - 1) * pageSize }), selectAssetList);
  const total = useQuery(assetCountQuery(filters), selectRowTotal);
  const models = useQuery(modelListQuery({ includeArchived: true }), selectModelList);
  const [text, setText] = useState(state.q);
  useEffect(() => {
    setText(state.q);
  }, [state.q]);

  function go(change: Partial<Record<keyof AssetSearch, string | undefined>>, replace = false): void {
    void navigate({ search: (previous) => searchWith(previous, change), replace });
  }

  const query: DataTableQuery = { page: state.page, sort: { column: state.sort, direction: state.direction } };
  const modelName = models.data.find((model) => model.id === state.model);
  const chips: Chip[] = [
    ...(state.q === '' ? [] : [{ id: 'q', label: `${t('cat.list.search')}: ${state.q}`, clear: { q: undefined } }]),
    ...(state.states.length === 0 ? [] : [{ id: 'state', label: `${t('cat.filter.state')}: ${state.states.map((value) => t(`common.state.asset.${value}`)).join(', ')}`, clear: { state: undefined } }]),
    ...(state.category === undefined ? [] : [{ id: 'category', label: `${t('cat.filter.category')}: ${t(`cat.category.${state.category}`)}`, clear: { category: undefined } }]),
    ...(state.model === undefined ? [] : [{ id: 'model', label: `${t('cat.filter.model')}: ${modelName === undefined ? '' : `${modelName.make} ${modelName.name}`}`, clear: { model: undefined } }]),
    ...(state.grade === undefined ? [] : [{ id: 'grade', label: `${t('cat.filter.grade')}: ${t(`common.state.grade.${state.grade}`)}`, clear: { grade: undefined } }]),
    ...(state.custody === undefined ? [] : [{ id: 'custody', label: `${t('cat.filter.custodianType')}: ${t(custodyKey(state.custody) ?? 'common.state.unknown')}`, clear: { custody: undefined } }]),
    ...(state.warranty === undefined ? [] : [{ id: 'warranty', label: t(`cat.filter.warranty${state.warranty}`), clear: { warranty: undefined } }]),
    ...(state.showRetired ? [{ id: 'retired', label: t('cat.list.showRetired'), clear: { retired: undefined } }] : []),
  ];

  const columns: readonly DataTableColumn<AssetListItem>[] = [
    {
      id: 'business_id',
      label: t('cat.list.column.id'),
      sortable: true,
      cell: (item) => (
        <Link to="/assets/$assetId" params={{ assetId: item.id }} data-latin-only className="font-mono text-mono-sm text-link underline">
          {item.businessId}
        </Link>
      ),
    },
    { id: 'model', label: t('cat.list.column.model'), sortable: true, cell: (item) => [item.make, item.modelName].filter((part) => part !== null).join(' ') },
    {
      id: 'serial',
      label: t('cat.list.column.serial'),
      cell: (item) => (
        <span data-latin-only className="font-mono text-mono-sm">
          {item.serial ?? ''}
        </span>
      ),
      className: 'hidden lg:table-cell',
    },
    { id: 'state', label: t('cat.list.column.state'), sortable: true, cell: (item) => <StateBadge group={assetGroup} value={item.state} size="sm" /> },
    { id: 'where', label: t('cat.list.column.where'), cell: (item) => t(custodyKey(item.custodian.type) ?? 'common.state.unknown') },
    { id: 'grade', label: t('cat.list.column.grade'), cell: (item) => (item.grade === null ? '' : <StateBadge group={gradeGroup} value={item.grade} size="sm" />) },
    {
      id: 'warranty_end',
      label: t('cat.list.column.warranty'),
      sortable: true,
      cell: (item) => (item.warrantyEnd === null ? '' : <OrgDate value={item.warrantyEnd} kind="date" />),
      className: 'hidden md:table-cell',
    },
  ];

  const loading = list.loading || total.loading;
  const addAsset = canAdd ? (
    <GatedPrimary asChild reasonKey={addGate.reasonKey} pendingLabel={undefined}>
      <Link to="/assets/new">{t('cat.list.add')}</Link>
    </GatedPrimary>
  ) : null;

  return (
    <>
      <PageHeader crumbs={[home, { label: t('cat.list.title') }]} title={t('cat.list.title')} />
      <div className="flex flex-wrap items-center gap-4">
        {addAsset}
        {canReadModels ? (
          <Link to="/assets/models" className="text-link underline">
            {t('cat.list.models')}
          </Link>
        ) : null}
        <Freshness />
      </div>
      <section aria-label={t('cat.list.filters')} className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex min-w-64 flex-1 flex-col gap-2">
            <Label htmlFor="asset-search">{t('cat.list.search')}</Label>
            <Input
              id="asset-search"
              type="search"
              autoComplete="off"
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                go({ q: event.target.value }, true);
              }}
            />
          </div>
          <FilterSelect
            id="asset-filter-state"
            label={t('cat.filter.state')}
            value={state.states.length === 1 ? state.states[0] : undefined}
            options={ASSET_STATES.map((value) => ({ value, label: t(`common.state.asset.${value}`) }))}
            onChange={(value) => {
              go({ state: value });
            }}
          />
          <FilterSelect
            id="asset-filter-category"
            label={t('cat.filter.category')}
            value={state.category}
            options={categories.map((value) => ({ value, label: t(`cat.category.${value}`) }))}
            onChange={(value) => {
              go({ category: value });
            }}
          />
          <FilterSelect
            id="asset-filter-model"
            label={t('cat.filter.model')}
            value={state.model}
            options={models.data.map((model) => ({ value: model.id, label: `${model.make} ${model.name}` }))}
            onChange={(value) => {
              go({ model: value });
            }}
          />
          <FilterSelect
            id="asset-filter-grade"
            label={t('cat.filter.grade')}
            value={state.grade}
            options={gradeValues.map((value) => ({ value, label: t(`common.state.grade.${value}`) }))}
            onChange={(value) => {
              go({ grade: value });
            }}
          />
          <FilterSelect
            id="asset-filter-custody"
            label={t('cat.filter.custodianType')}
            value={state.custody}
            options={custodianTypes.map((value) => ({ value, label: t(custodyKey(value) ?? 'common.state.unknown') }))}
            onChange={(value) => {
              go({ custody: value });
            }}
          />
          <FilterSelect
            id="asset-filter-warranty"
            label={t('cat.filter.warranty')}
            value={state.warranty}
            options={warrantyWindows.map((value) => ({ value, label: t(`cat.filter.warranty${value}`) }))}
            onChange={(value) => {
              go({ warranty: value });
            }}
          />
          <div className="flex items-center gap-2 pb-2">
            <Checkbox
              id="asset-show-retired"
              checked={state.showRetired}
              onCheckedChange={(checked) => {
                go({ retired: checked === true ? '1' : undefined });
              }}
            />
            <Label htmlFor="asset-show-retired">{t('cat.list.showRetired')}</Label>
          </div>
        </div>
        <p role="status" aria-live="polite" className="text-body">
          {loading ? '' : t('cat.list.count', { count: total.data })}
        </p>
        {chips.length === 0 ? null : (
          <ul aria-label={t('cat.list.activeFilters')} className="flex flex-wrap gap-2">
            {chips.map((chip) => (
              <li key={chip.id}>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={t('cat.list.removeFilter', { filter: chip.label })}
                  onClick={() => {
                    go(chip.clear);
                  }}
                >
                  {chip.label}
                  <Icon as={X} size={16} />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <DataTable
        columns={columns}
        rows={list.data}
        getRowId={(item) => item.id}
        query={query}
        onQueryChange={(next) => {
          go({ sort: next.sort?.column, dir: next.sort?.direction, page: next.page === 1 ? undefined : String(next.page) });
        }}
        totalCount={total.data}
        pageSize={pageSize}
        caption={t('cat.list.title')}
        state={loading ? 'loading' : 'ready'}
      >
        <DataTable.Empty>
          {hasActiveFilter(state) ? (
            <EmptyState
              variant="filtered"
              onClearFilters={() => {
                void navigate({ search: {} });
              }}
            />
          ) : (
            <EmptyState>
              <EmptyState.Title>{t('cat.list.emptyTitle')}</EmptyState.Title>
              <EmptyState.Body>{t('cat.list.emptyBody')}</EmptyState.Body>
              {addAsset === null ? null : <EmptyState.Action>{addAsset}</EmptyState.Action>}
            </EmptyState>
          )}
        </DataTable.Empty>
      </DataTable>
    </>
  );
}
