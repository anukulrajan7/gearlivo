import { useT } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { requireCan } from '../../../app/guards.ts';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';
import { NewRentalWizard } from '../../../app/rentals/new-rental-wizard.tsx';

export const Route = createFileRoute('/_app/rentals/new')({
  beforeLoad: ({ context }) => {
    // GP-S02: owner and operations only. The warehouse and the technician get the 403 variant.
    requireCan(context, 'rental.createDraft');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cmd', 'gp', 'rf', 'cat']);
  },
  component: NewRentalPage,
});

function NewRentalPage() {
  const t = useT();
  const home = useHomeCrumb();
  return (
    <>
      <PageHeader crumbs={[home, { label: t('gp.list.title'), to: '/rentals' }, { label: t('gp.wizard.title') }]} title={t('gp.wizard.title')} />
      <NewRentalWizard />
    </>
  );
}
