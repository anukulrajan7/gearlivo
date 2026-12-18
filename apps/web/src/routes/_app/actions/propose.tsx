import { useT } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { requireCan } from '../../../app/guards.ts';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';
import { ProposeForm } from '../../../app/actions/propose-form.tsx';

const searchSchema = z.object({ assetId: z.string().optional().catch(undefined), rentalId: z.string().optional().catch(undefined), type: z.string().optional().catch(undefined) });

export const Route = createFileRoute('/_app/actions/propose')({
  validateSearch: searchSchema,
  beforeLoad: ({ context }) => {
    requireCan(context, 'action.propose');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['sa', 'cat', 'cmd']);
  },
  component: ProposePage,
});

// SA-S03: opened from an asset or a rental with the target preset in the URL.
function ProposePage() {
  const t = useT();
  const home = useHomeCrumb();
  const { assetId, rentalId, type } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <>
      <PageHeader crumbs={[home, { label: t('sa.list.title'), to: '/actions' }, { label: t('sa.propose.title') }]} title={t('sa.propose.title')} />
      <div className="max-w-read">
        <ProposeForm
          assetId={assetId}
          rentalId={rentalId}
          initialType={type}
          onCreated={(actionId) => {
            void navigate({ to: '/actions/$actionId', params: { actionId } });
          }}
          onCancel={() => {
            window.history.back();
          }}
        />
      </div>
    </>
  );
}
