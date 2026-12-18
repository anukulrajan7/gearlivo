import { useT } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { Freshness } from '../../../app/freshness.tsx';
import { requireCanSee } from '../../../app/guards.ts';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';
import { DueSection } from '../../../app/rentals/due-section.tsx';

export const Route = createFileRoute('/_app/rentals/due')({
  beforeLoad: ({ context }) => {
    // GP-S06: owner, operations and the warehouse (read-only) open the list.
    requireCanSee(context, 'rental.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cmd', 'gp']);
  },
  component: DuePage,
});

function DuePage() {
  const t = useT();
  const home = useHomeCrumb();
  return (
    <>
      <PageHeader crumbs={[home, { label: t('gp.list.title'), to: '/rentals' }, { label: t('gp.due.pageTitle') }]} title={t('gp.due.pageTitle')} />
      <Freshness />
      <DueSection />
    </>
  );
}
