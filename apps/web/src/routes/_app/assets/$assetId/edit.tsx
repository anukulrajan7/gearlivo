import { assetCostQuery, assetDetailQuery, selectAssetDetail, selectPurchaseCost } from '@gearlivo/sdk';
import type { Category } from '@gearlivo/sdk';
import { useQuery } from '@gearlivo/sdk/react';
import { LoadingSkeleton, useT } from '@gearlivo/ui-web';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useCallback } from 'react';
import { AssetForm } from '../../../../app/asset-form.tsx';
import { requireCan } from '../../../../app/guards.ts';
import { NotAvailable } from '../../../../app/not-available.tsx';
import { PageHeader, useHomeCrumb } from '../../../../app/page-header.tsx';

export const Route = createFileRoute('/_app/assets/$assetId/edit')({
  beforeLoad: ({ context }) => {
    requireCan(context, 'asset.update');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cat', 'cmd']);
  },
  component: EditAssetPage,
});

function EditAssetPage() {
  const t = useT();
  const home = useHomeCrumb();
  const navigate = useNavigate();
  const { assetId } = Route.useParams();
  const asset = useQuery(assetDetailQuery(assetId), selectAssetDetail);
  const cost = useQuery(assetCostQuery(assetId), selectPurchaseCost);
  const done = useCallback(
    (id: string) => {
      void navigate({ to: '/assets/$assetId', params: { assetId: id } });
    },
    [navigate],
  );
  if (asset.loading) return <LoadingSkeleton shape="line" count={3} />;
  const unit = asset.data;
  // A retired unit is terminal (CAT-020), so it has nothing left to edit.
  if (unit === undefined || unit.state === 'retired') return <NotAvailable variant="404" />;
  return (
    <>
      <PageHeader
        crumbs={[home, { label: t('cat.list.title'), to: '/assets' }, { label: unit.businessId }, { label: t('cat.form.editTitle') }]}
        title={t('cat.form.editTitle')}
      />
      <AssetForm asset={unit} costPaise={cost.data} category={unit.category as Category | null ?? undefined} onDone={done} />
    </>
  );
}
