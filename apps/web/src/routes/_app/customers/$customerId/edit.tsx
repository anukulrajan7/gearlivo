import { useContactHistory, useCustomer } from '@gearlivo/sdk/react';
import { LoadingSkeleton, useT } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { CustomerForm } from '../../../../app/customers/customer-form.tsx';
import { requireCan } from '../../../../app/guards.ts';
import { NotAvailable } from '../../../../app/not-available.tsx';
import { PageHeader, useHomeCrumb } from '../../../../app/page-header.tsx';

export const Route = createFileRoute('/_app/customers/$customerId/edit')({
  beforeLoad: ({ context }) => {
    requireCan(context, 'customer.manage');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cur', 'cmd']);
  },
  component: EditCustomerPage,
});

// CUR-S03, edit. The email is read-only here (CUR-005); the name and phone follow the verified contact.
function EditCustomerPage() {
  const t = useT();
  const home = useHomeCrumb();
  const { customerId } = Route.useParams();
  const customer = useCustomer(customerId);
  const history = useContactHistory('customer', customerId);
  if (customer.loading || history.loading) return <LoadingSkeleton shape="line" count={3} />;
  if (customer.data === undefined) return <NotAvailable variant="404" />;
  const active = history.data.active;
  return (
    <>
      <PageHeader
        crumbs={[home, { label: t('cur.nav.customers'), to: '/customers' }, { label: customer.data.legalName }, { label: t('cur.form.title.edit') }]}
        title={t('cur.form.title.edit')}
      />
      <CustomerForm mode="edit" customer={customer.data} contact={active === undefined ? undefined : { name: active.name, email: active.email, phone: active.phone }} />
    </>
  );
}
