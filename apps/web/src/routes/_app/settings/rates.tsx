import { useRatesAccess } from '@gearlivo/sdk/react';
import { LoadingSkeleton, useT } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { requireCan } from '../../../app/guards.ts';
import { NotAvailable } from '../../../app/not-available.tsx';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';
import { RatesScreen } from '../../../app/rates/rates-screen.tsx';

export const Route = createFileRoute('/_app/settings/rates')({
  beforeLoad: ({ context }) => {
    // RF-063: warehouse and technician never hold pricePolicy.manage, whatever the setting. Whether operations does (WSP-064) is decided on the page, once the setting has synced.
    requireCan(context, 'pricePolicy.manage', { orgSettings: { operationsCanSetRates: true } });
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cmd', 'rf', 'gp', 'wsp']);
  },
  component: RatesPage,
});

function RatesPage() {
  const t = useT();
  const home = useHomeCrumb();
  const access = useRatesAccess();
  if (!access.loading && !access.allowed) return <NotAvailable variant="403" />;
  return (
    <>
      <PageHeader crumbs={[home, { label: t('shl.nav.settings') }, { label: t('rf.rates.title') }]} title={t('rf.rates.title')} />
      {access.loading ? <LoadingSkeleton shape="line" count={3} /> : <RatesScreen />}
    </>
  );
}
