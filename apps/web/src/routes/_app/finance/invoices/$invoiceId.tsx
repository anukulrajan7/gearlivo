import { createFileRoute } from '@tanstack/react-router';
import { InvoiceView } from '../../../../app/finance/invoice-view.tsx';
import { requireCan } from '../../../../app/guards.ts';

export const Route = createFileRoute('/_app/finance/invoices/$invoiceId')({
  beforeLoad: ({ context }) => {
    // RF-051: operations opens the drafts of one rental; the server decides which.
    requireCan(context, 'invoice.manage', { satisfied: ['one_rental'] });
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cmd', 'gp', 'rf']);
  },
  component: InvoicePage,
});

function InvoicePage() {
  const { invoiceId } = Route.useParams();
  return <InvoiceView key={invoiceId} invoiceId={invoiceId} />;
}
