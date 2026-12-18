import { createFileRoute } from '@tanstack/react-router';
import { requireCanSee } from '../../../../app/guards.ts';
import { HandoverFlow } from '../../../../app/counter/handover-flow.tsx';

// GP-S12, SHL-056: the counter handover. The spec path (SA-072).
export const Route = createFileRoute('/_app/actions/$actionId/handover')({
  beforeLoad: ({ context }) => {
    requireCanSee(context, 'handover.scanOut');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['gp', 'cmd']);
  },
  component: HandoverPage,
});

function HandoverPage() {
  const { actionId } = Route.useParams();
  return <HandoverFlow actionId={actionId} />;
}
