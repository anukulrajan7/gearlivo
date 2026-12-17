import { Button, Input, Label, OfflineBanner, useT } from '@gearlivo/ui-web';
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { z } from 'zod';
import { FieldBlock, FieldError, errorIdOf } from '../app/form-field.tsx';
import { GatedPrimary } from '../app/gated-primary.tsx';
import { safeRedirect } from '../app/guards.ts';
import { OtpStep } from '../app/otp-step.tsx';
import { PublicShell } from '../app/public-shell.tsx';
import { useBrowserOnline } from '../app/use-online.ts';
import { fieldErrorKey, useContractForm } from '../app/use-contract-form.ts';

const fieldIds = { email: 'email' } as const;

const emailFormSchema = z.object({ email: z.email() });

export const Route = createFileRoute('/sign-in')({
  validateSearch: z.object({ redirect: z.string().optional() }),
  beforeLoad: async ({ context, search }) => {
    await context.i18n.enterRoute(['wsp']);
    if (context.sdk.session.store.getSnapshot().state !== 'signed-out') throw redirect({ to: safeRedirect(search.redirect) ?? '/' });
  },
  component: SignInPage,
});

// WSP-S01 and WSP-S02 on one page (WSP-061): email first, then the code cells below it. The legal footer waits for the LGL routes (Draft).
function SignInPage() {
  const t = useT();
  const router = useRouter();
  const context = Route.useRouteContext();
  const search = Route.useSearch();
  const online = useBrowserOnline();
  const [email, setEmail] = useState<string | undefined>(undefined);
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const form = useContractForm(emailFormSchema, { email: '' });
  const error = form.formState.errors.email;

  const submit = form.handleSubmit(async (values) => {
    if (!online) return;
    setSending(true);
    setSendFailed(false);
    const address = values.email.trim().toLowerCase();
    const sent = await context.sdk.session.requestCode(address);
    setSending(false);
    if (sent) setEmail(address);
    else setSendFailed(true);
  });

  async function verify(code: string): Promise<boolean> {
    if (email === undefined) return false;
    const accepted = await context.sdk.session.verifyCode(email, code);
    if (accepted) {
      context.identity.invalidate();
      await router.navigate({ to: safeRedirect(search.redirect) ?? '/' });
    }
    return accepted;
  }

  return (
    <PublicShell>
      <h1 className="text-title-page">{t('wsp.signin.title')}</h1>
      <OfflineBanner variant="inline" offline={!online} />
      {email === undefined ? (
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            void submit(event);
          }}
        >
          <FieldBlock>
            <Label htmlFor="email" requirement="required">
              {t('wsp.signin.emailLabel')}
            </Label>
            <Input id="email" type="email" autoComplete="email" invalid={error !== undefined} {...(error === undefined ? {} : { describedBy: errorIdOf(fieldIds.email) })} {...form.register('email')} />
            <FieldError fieldId={fieldIds.email} messageKey={error === undefined ? undefined : fieldErrorKey(error.type)} />
          </FieldBlock>
          <p className="text-caption text-muted-foreground">{t('wsp.signin.note')}</p>
          {sendFailed ? <p role="alert" className="text-caption text-danger-subtle-foreground">{t('wsp.signin.sendFailed')}</p> : null}
          <GatedPrimary type="submit" reasonKey={online ? undefined : 'wsp.signin.needsInternet'} pendingLabel={sending ? t('wsp.signin.sending') : undefined}>
            {t('wsp.signin.send')}
          </GatedPrimary>
        </form>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-body">{email}</p>
            <Button
              variant="link"
              onClick={() => {
                setEmail(undefined);
              }}
            >
              {t('wsp.code.change')}
            </Button>
          </div>
          <OtpStep email={email} verify={verify} resend={() => context.sdk.session.requestCode(email)} />
        </div>
      )}
    </PublicShell>
  );
}
