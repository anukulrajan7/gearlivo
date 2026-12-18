import { useT } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { CustomerForm } from '../../../app/customers/customer-form.tsx';
import { requireCan } from '../../../app/guards.ts';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';

export const Route = createFileRoute('/_app/customers/new')({
  beforeLoad: ({ context }) => {
    requireCan(context, 'customer.manage');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cur', 'cmd']);
  },
  component: NewCustomerPage,
});

// CUR-S03, create. After a save the person lands on the detail page, where the verification step opens (CUR-S07).
function NewCustomerPage() {
  const t = useT();
  const home = useHomeCrumb();
  return (
    <>
      <PageHeader crumbs={[home, { label: t('cur.nav.customers'), to: '/customers' }, { label: t('cur.form.title.create') }]} title={t('cur.form.title.create')} />
      <CustomerForm mode="create" />
    </>
  );
}
