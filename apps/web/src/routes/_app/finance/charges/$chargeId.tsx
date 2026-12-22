import { useT } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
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

// RF-061: the link form of the review.
function ChargePage() {
  const t = useT();
  const home = useHomeCrumb();
  const { chargeId } = Route.useParams();
  const [notice, setNotice] = useState<string | undefined>(undefined);
  return (
    <>
      <PageHeader crumbs={[home, { label: t('gp.list.title'), to: '/rentals' }, { label: t('rf.review.title') }]} title={t('rf.review.title')} />
      <div className="flex max-w-read flex-col gap-4">
        {notice === undefined ? null : <p role="status" className="text-body">{t(notice)}</p>}
        <ChargeReview key={chargeId} heading="h2" chargeId={chargeId} onDecided={setNotice} />
      </div>
    </>
  );
}
