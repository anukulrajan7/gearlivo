import { Button, ErrorState, LoadingSkeleton, useT } from '@gearlivo/ui-web';
import { Link, createFileRoute, redirect } from '@tanstack/react-router';
import { z } from 'zod';
import { PublicShell } from '../../app/public-shell.tsx';

// The magic link in the email lands here with `?token=` (a search param, so the token never becomes a path segment in logs).
export const Route = createFileRoute('/auth/link')({
  validateSearch: z.object({ token: z.string().optional() }),
  beforeLoad: async ({ context, search }) => {
    await context.i18n.enterRoute(['wsp']);
    if (search.token === undefined) throw redirect({ to: '/sign-in' });
    const accepted = await context.sdk.session.verifyLink(search.token);
    if (!accepted) return;
    context.identity.invalidate();
    throw redirect({ to: '/' });
  },
  pendingMs: 0,
  pendingComponent: LinkPending,
  component: LinkFailed,
});

function LinkPending() {
  const t = useT();
  return (
    <PublicShell>
      <h1 className="text-title-page">{t('shl.signIn.verifying')}</h1>
      <LoadingSkeleton shape="line" />
    </PublicShell>
  );
}

function LinkFailed() {
  const t = useT();
  return (
    <PublicShell>
      <h1 className="text-title-page">{t('wsp.link.failedTitle')}</h1>
      <ErrorState variant="inline">
        <ErrorState.Body>{t('wsp.link.failed')}</ErrorState.Body>
      </ErrorState>
      <Button asChild>
        <Link to="/sign-in">{t('wsp.link.backToSignIn')}</Link>
      </Button>
    </PublicShell>
  );
}
