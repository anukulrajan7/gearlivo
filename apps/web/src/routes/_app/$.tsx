import { createFileRoute } from '@tanstack/react-router';
import { NotAvailable } from '../../app/not-available.tsx';

// SHL-019: an unknown URL inside the frame. The path is never echoed.
export const Route = createFileRoute('/_app/$')({ component: () => <NotAvailable variant="404" /> });
