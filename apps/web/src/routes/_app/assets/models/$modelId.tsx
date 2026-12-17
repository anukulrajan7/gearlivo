import { assetListQuery, modelDetailQuery, modelStateCountsQuery, selectAssetList, selectModelDetail, selectModelStateCounts } from '@gearlivo/sdk';
import type { AssetListItem } from '@gearlivo/sdk';
import { useCan, useQuery } from '@gearlivo/sdk/react';
import { DataTable, EmptyState, LoadingSkeleton, StateBadge, useT } from '@gearlivo/ui-web';
import type { DataTableColumn, DataTableQuery } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { Freshness } from '../../../../app/freshness.tsx';
import { requireCan } from '../../../../app/guards.ts';
import { assetGroup } from '../../../../app/state-groups.ts';
import { ModelForm } from '../../../../app/model-form.tsx';
import { NotAvailable } from '../../../../app/not-available.tsx';
import { PageHeader, useHomeCrumb } from '../../../../app/page-header.tsx';

export const Route = createFileRoute('/_app/assets/models/$modelId')({
  beforeLoad: ({ context }) => {
    requireCan(context, 'asset.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cat', 'cmd']);
  },
  component: ModelPage,
});

const unitPageSize = 25;

// CAT-S05: the editor (read-only for warehouse), the units of the model by state, and the units themselves, filtered in SQL by model.
function ModelPage() {
  const t = useT();
  const home = useHomeCrumb();
  const navigate = Route.useNavigate();
  const { modelId } = Route.useParams();
  const model = useQuery(modelDetailQuery(modelId), selectModelDetail);
  const counts = useQuery(modelStateCountsQuery(modelId), selectModelStateCounts);
  const [page, setPage] = useState<DataTableQuery>({ page: 1 });
  const units = useQuery(assetListQuery({ modelId, limit: unitPageSize, offset: (page.page - 1) * unitPageSize }), selectAssetList);
  const canManage = useCan('model.manage');

  if (model.loading) return <LoadingSkeleton shape="line" count={3} />;
  const current = model.data;
  if (current === undefined) return <NotAvailable variant="404" />;

  const columns: readonly DataTableColumn<AssetListItem>[] = [
    {
      id: 'business_id',
      label: t('cat.list.column.id'),
      cell: (item) => (
        <Link to="/assets/$assetId" params={{ assetId: item.id }} data-latin-only className="font-mono text-mono-sm text-link underline">
          {item.businessId}
        </Link>
      ),
    },
    {
      id: 'serial',
      label: t('cat.list.column.serial'),
      cell: (item) => (
        <span data-latin-only className="font-mono text-mono-sm">
          {item.serial ?? ''}
        </span>
      ),
    },
    { id: 'state', label: t('cat.list.column.state'), cell: (item) => <StateBadge group={assetGroup} value={item.state} size="sm" /> },
  ];
  const title = `${current.make} ${current.name}`;

  return (
    <>
      <PageHeader
        crumbs={[home, { label: t('cat.list.title'), to: '/assets' }, { label: t('cat.model.title'), to: '/assets/models' }, { label: title }]}
        title={canManage ? t('cat.model.editTitle') : title}
      />
      <Freshness />
      <ModelForm
        key={current.id}
        model={current}
        readOnly={!canManage}
        onCreated={() => {
          void navigate({ to: '/assets/models' });
        }}
      />
      <section aria-labelledby="model-units" className="flex flex-col gap-2">
        <h2 id="model-units" className="text-title-section">
          {t('cat.model.unitsHeading')}
        </h2>
        <ul aria-label={t('cat.model.units')} className="flex flex-wrap gap-4">
          {counts.data.map((entry) => (
            <li key={entry.state} className="flex items-center gap-2">
              <StateBadge group={assetGroup} value={entry.state} size="sm" />
              <span className="text-body">{entry.total}</span>
            </li>
          ))}
        </ul>
        <DataTable
          columns={columns}
          rows={units.data}
          getRowId={(item) => item.id}
          query={page}
          onQueryChange={setPage}
          totalCount={current.unitCount}
          pageSize={unitPageSize}
          caption={t('cat.model.unitsHeading')}
          state={units.loading ? 'loading' : 'ready'}
        >
          <DataTable.Empty>
            <EmptyState>
              <EmptyState.Body>{t('cat.model.noUnits')}</EmptyState.Body>
            </EmptyState>
          </DataTable.Empty>
        </DataTable>
      </section>
    </>
  );
}
