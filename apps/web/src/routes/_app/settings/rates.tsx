import { useT } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { requireCan } from '../../../app/guards.ts';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';
import { RatesScreen } from '../../../app/rates/rates-screen.tsx';

export const Route = createFileRoute('/_app/settings/rates')({
  beforeLoad: ({ context }) => {
    // RF-063: gated by pricePolicy.manage. The 403 variant of SHL-S09 is for everyone else.
    requireCan(context, 'pricePolicy.manage');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cmd', 'rf', 'gp']);
  },
  component: RatesPage,
});

function RatesPage() {
  const t = useT();
  const home = useHomeCrumb();
  return (
    <>
      <PageHeader crumbs={[home, { label: t('shl.nav.settings') }, { label: t('rf.rates.title') }]} title={t('rf.rates.title')} />
      <RatesScreen />
    </>
  );
}
