import { createFileRoute } from '@tanstack/react-router';
import { requireCanSee } from '../../../../app/guards.ts';
import { InspectionFlow } from '../../../../app/counter/inspection-flow.tsx';

// GP-S09 web, SA-083: one unit's inspection. `queue` is the comma list of units of a return, for the pager of GP-054.
export const Route = createFileRoute('/_app/assets/$assetId/inspection')({
  validateSearch: (search: Record<string, unknown>): { queue?: string } => (typeof search['queue'] === 'string' && search['queue'] !== '' ? { queue: search['queue'] } : {}),
  beforeLoad: ({ context }) => {
    requireCanSee(context, 'inspection.record');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['gp', 'cmd', 'cat']);
  },
  component: InspectionPage,
});

function InspectionPage() {
  const { assetId } = Route.useParams();
  const { queue } = Route.useSearch();
  return <InspectionFlow key={assetId} assetId={assetId} queue={queue === undefined ? [] : queue.split(',')} />;
}
