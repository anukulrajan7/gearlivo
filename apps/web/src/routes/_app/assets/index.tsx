import { EmptyState, useT } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';
import { requireCan } from '../../../app/guards.ts';

export const Route = createFileRoute('/_app/assets/')({
  beforeLoad: ({ context }) => {
    requireCan(context, 'asset.read');
  },
  component: AssetsPage,
});

// T11 replaces this body with the asset list (CAT-S01). The route exists now so the sidebar link works.
function AssetsPage() {
  const t = useT();
  const home = useHomeCrumb();
  return (
    <>
      <PageHeader crumbs={[home, { label: t('shl.nav.assets') }]} title={t('shl.nav.assets')} />
      <EmptyState>
        <EmptyState.Body>{t('shl.assets.empty')}</EmptyState.Body>
      </EmptyState>
    </>
  );
}
