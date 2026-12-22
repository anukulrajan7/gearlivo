import { createFileRoute } from '@tanstack/react-router';
import { requireCanSee } from '../../../app/guards.ts';
import { RentalDetailView } from '../../../app/rentals/rental-detail.tsx';

export const Route = createFileRoute('/_app/rentals/$rentalId')({
  beforeLoad: ({ context }) => {
    // GP-S05: owner and operations, and the warehouse read-only without money.
    requireCanSee(context, 'rental.read');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cmd', 'gp', 'sa', 'rf']);
  },
  component: RentalPage,
});

function RentalPage() {
  const { rentalId } = Route.useParams();
  return <RentalDetailView rentalId={rentalId} />;
}
