import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useCallback } from 'react';
import { useT } from '@gearlivo/ui-web';
import { AssetForm } from '../../../app/asset-form.tsx';
import { requireCan } from '../../../app/guards.ts';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';

export const Route = createFileRoute('/_app/assets/new')({
  beforeLoad: ({ context }) => {
    // CAT-S03 is hidden for warehouse and technician.
    requireCan(context, 'asset.create');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cat', 'cmd']);
  },
  component: NewAssetPage,
});

function NewAssetPage() {
  const t = useT();
  const home = useHomeCrumb();
  const navigate = useNavigate();
  const done = useCallback(
    (assetId: string) => {
      void navigate({ to: '/assets/$assetId', params: { assetId } });
    },
    [navigate],
  );
  return (
    <>
      <PageHeader crumbs={[home, { label: t('cat.list.title'), to: '/assets' }, { label: t('cat.form.createTitle') }]} title={t('cat.form.createTitle')} />
      <AssetForm asset={undefined} costPaise={undefined} category={undefined} onDone={done} />
    </>
  );
}
