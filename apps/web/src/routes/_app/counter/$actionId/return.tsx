import { createFileRoute } from '@tanstack/react-router';
import { requireCanSee } from '../../../../app/guards.ts';
import { ReturnFlow } from '../../../../app/counter/return-flow.tsx';

// GP-S14: the counter return, for a COLLECT or RETURN in executing.
export const Route = createFileRoute('/_app/counter/$actionId/return')({
  beforeLoad: ({ context }) => {
    requireCanSee(context, 'return.scanIn');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['gp', 'cmd']);
  },
  component: ReturnPage,
});

function ReturnPage() {
  const { actionId } = Route.useParams();
  return <ReturnFlow actionId={actionId} />;
}
