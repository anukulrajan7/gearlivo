import { Navigate, createFileRoute, redirect } from '@tanstack/react-router';
import { useSession } from '@gearlivo/sdk/react';
import { AppFrame } from '../app/app-frame.tsx';

export const Route = createFileRoute('/_app')({
  beforeLoad: ({ context, location }) => {
    const snapshot = context.sdk.session.store.getSnapshot();
    if (snapshot.state === 'signed-out') throw redirect({ to: '/sign-in', search: { redirect: location.href } });
    if (snapshot.orgId === undefined) throw redirect({ to: '/workspace/new' });
  },
  loader: async ({ context, location }) => {
    await context.i18n.enterRoute(['cmd', 'wsp']);
    const result = await context.identity.me();
    if (result.kind === 'unauthenticated') throw redirect({ to: '/sign-in', search: { redirect: location.href } });
    if (result.kind === 'unavailable') throw new Error('account unavailable');
    const orgId = context.sdk.session.store.getSnapshot().orgId;
    const membership = result.me.memberships.find((entry) => entry.orgId === orgId) ?? result.me.memberships[0];
    return { name: membership?.displayName ?? result.me.user.name, email: result.me.user.email, orgName: membership?.orgName ?? '' };
  },
  component: AppLayout,
});

function AppLayout() {
  const identity = Route.useLoaderData();
  const session = useSession();
  if (session.state === 'signed-out') return <Navigate to="/sign-in" />;
  return <AppFrame identity={identity} />;
}
