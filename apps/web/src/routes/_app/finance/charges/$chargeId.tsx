import { useT } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { ChargeReview } from '../../../../app/finance/charge-review.tsx';
import { requireCan } from '../../../../app/guards.ts';
import { PageHeader, useHomeCrumb } from '../../../../app/page-header.tsx';

export const Route = createFileRoute('/_app/finance/charges/$chargeId')({
  beforeLoad: ({ context }) => {
    // RF-051: owner and operations read a rental's money; the warehouse and technician get no money fields.
    requireCan(context, 'finance.read', { satisfied: ['rental_level_amounts'] });
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cmd', 'gp', 'sa', 'rf']);
  },
  component: ChargePage,
});

// RF-061: the link form of the review. After a decision it goes to the rental's money, which says what happened (RF-S08 states).
function ChargePage() {
  const t = useT();
  const home = useHomeCrumb();
  const { chargeId } = Route.useParams();
  const navigate = Route.useNavigate();
  return (
    <>
      <PageHeader crumbs={[home, { label: t('gp.list.title'), to: '/rentals' }, { label: t('rf.review.title') }]} title={t('rf.review.title')} />
      <div className="flex max-w-read flex-col gap-4">
        <ChargeReview
          key={chargeId}
          heading="h2"
          chargeId={chargeId}
          onDecided={(moneyNotice, rentalId) => {
            void navigate({ to: '/rentals/$rentalId', params: { rentalId }, state: { moneyNotice } });
          }}
        />
      </div>
    </>
  );
}
