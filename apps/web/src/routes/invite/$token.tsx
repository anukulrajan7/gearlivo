import { Button, Checkbox, EmptyState, Label, useT } from '@gearlivo/ui-web';
import { Link, createFileRoute, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { GatedPrimary } from '../../app/gated-primary.tsx';
import { PublicShell } from '../../app/public-shell.tsx';
import { useAction } from '../../app/use-action.ts';
import { useConnectionGate } from '../../app/use-command-gate.ts';

export const Route = createFileRoute('/invite/$token')({
  beforeLoad: async ({ context }) => {
    await context.i18n.enterRoute(['wsp', 'cmd']);
  },
  loader: async ({ context, params }) => {
    const preview = await context.sdk.account.invitePreview(params.token);
    if (preview.kind === 'unavailable') throw new Error('invite preview unavailable');
    const me = context.sdk.session.store.getSnapshot().state === 'signed-out' ? undefined : await context.identity.me();
    return { preview: preview.preview, email: me?.kind === 'ok' ? me.me.user.email : undefined };
  },
  component: InvitePage,
});

// WSP-S05: the preview needs no sign-in and gives the same page for an unknown, expired or used token (WSP-012).
function InvitePage() {
  const t = useT();
  const router = useRouter();
  const { token } = Route.useParams();
  const context = Route.useRouteContext();
  const { preview, email } = Route.useLoaderData();
  const action = useAction('member.acceptInvite');
  const connection = useConnectionGate(action.handle);
  const [terms, setTerms] = useState(false);

  if (!preview.valid) {
    return (
      <PublicShell>
        <h1 className="text-title-page">{t('wsp.invite.invalidTitle')}</h1>
        <EmptyState>
          <EmptyState.Body>{t('wsp.invite.invalid')}</EmptyState.Body>
        </EmptyState>
      </PublicShell>
    );
  }

  const role = t(`wsp.role.${preview.role}`);
  const heading =
    preview.inviterName === null
      ? t('wsp.invite.cardNoInviter', { org: preview.orgName, role })
      : t('wsp.invite.card', { inviter: preview.inviterName, org: preview.orgName, role });

  async function join(): Promise<void> {
    const outcome = await action.run({ token, termsAccepted: true });
    if (outcome.kind !== 'committed') return;
    await context.sdk.session.refresh();
    context.identity.invalidate();
    await router.navigate({ to: '/' });
  }

  async function switchAccount(): Promise<void> {
    await context.sdk.signOut();
    await router.navigate({ to: '/sign-in', search: { redirect: `/invite/${token}` } });
  }

  return (
    <PublicShell>
      <h1 className="text-title-page">{heading}</h1>
      <p className="text-body">{t(`wsp.invite.role${preview.role.charAt(0).toUpperCase()}${preview.role.slice(1)}`)}</p>
      {email === undefined ? (
        <Button asChild size="lg">
          <Link to="/sign-in" search={{ redirect: `/invite/${token}` }}>
            {t('wsp.invite.signInToJoin')}
          </Link>
        </Button>
      ) : (
        <>
          <p className="text-body text-muted-foreground">{t('wsp.invite.signedInAs', { email })}</p>
          <div className="flex items-start gap-2">
            <Checkbox
              id="terms"
              checked={terms}
              onCheckedChange={(checked) => {
                setTerms(checked === true);
              }}
            />
            <Label htmlFor="terms">{t('wsp.create.terms')}</Label>
          </div>
          {action.failure === undefined ? null : (
            <p role="alert" className="text-caption text-danger-subtle-foreground">
              {t(action.failure.copyKey)}
            </p>
          )}
          <GatedPrimary
            reasonKey={connection.reasonKey ?? (terms ? undefined : 'wsp.create.termsReason')}
            pendingLabel={action.pending ? t('cmd.status.pending.saving') : undefined}
            onClick={() => {
              void join();
            }}
          >
            {t('wsp.invite.join', { org: preview.orgName })}
          </GatedPrimary>
          <Button
            variant="link"
            onClick={() => {
              void switchAccount();
            }}
          >
            {action.failure?.problem?.code === 'INVITE_EMAIL_MISMATCH' ? t('wsp.invite.signInOther') : t('wsp.invite.switchAccount')}
          </Button>
        </>
      )}
    </PublicShell>
  );
}
