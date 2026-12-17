import { Button, Card, Input, Label, useT } from '@gearlivo/ui-web';
import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { z } from 'zod';
import { fieldErrorKey } from '../../app/use-contract-form.ts';
import { useContractForm } from '../../app/use-contract-form.ts';
import { useAction } from '../../app/use-action.ts';
import { useCommandGate } from '../../app/use-command-gate.ts';
import { FieldBlock, FieldError, errorIdOf } from '../../app/form-field.tsx';
import { GatedPrimary } from '../../app/gated-primary.tsx';
import { PageHeader, useHomeCrumb } from '../../app/page-header.tsx';
import { SignOutDialog } from '../../app/sign-out-dialog.tsx';

// The server checks profileUpdateSchema; this form only needs the one field it shows.
const fieldIds = { displayName: 'displayName' } as const;

const profileFormSchema = z.object({ displayName: z.string().trim().min(1).max(80) });

export const Route = createFileRoute('/_app/account')({
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['wsp']);
    const result = await context.identity.me();
    if (result.kind !== 'ok') throw new Error('account unavailable');
    const orgId = context.sdk.session.store.getSnapshot().orgId;
    const membership = result.me.memberships.find((entry) => entry.orgId === orgId);
    return { displayName: membership?.displayName ?? result.me.user.name, email: result.me.user.email };
  },
  component: AccountPage,
});

// WSP-S11 on web: display name, the language the office web ships (English only, WSP-026), and sign out. The sessions list is v1.x (WSP-027).
function AccountPage() {
  const t = useT();
  const home = useHomeCrumb();
  const router = useRouter();
  const context = Route.useRouteContext();
  const profile = Route.useLoaderData();
  const action = useAction('profile.update');
  const gate = useCommandGate(action.handle, 'profile.update');
  const [saved, setSaved] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const form = useContractForm(profileFormSchema, { displayName: profile.displayName });
  const error = form.formState.errors.displayName;

  const submit = form.handleSubmit(async (values) => {
    if (!gate.allowed) return;
    setSaved(false);
    const outcome = await action.run({ displayName: values.displayName });
    if (outcome.kind === 'committed') {
      context.identity.invalidate();
      await router.invalidate();
      setSaved(true);
    }
  });

  return (
    <>
      <PageHeader crumbs={[home, { label: t('wsp.profile.title') }]} title={t('wsp.profile.title')} />
      <Card>
        <form
          className="flex max-w-read flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            void submit(event);
          }}
        >
          <FieldBlock>
            <Label htmlFor="displayName" requirement="required">
              {t('wsp.profile.displayName')}
            </Label>
            <Input id="displayName" invalid={error !== undefined} {...(error === undefined ? {} : { describedBy: errorIdOf(fieldIds.displayName) })} {...form.register('displayName')} />
            <FieldError fieldId={fieldIds.displayName} messageKey={error === undefined ? undefined : fieldErrorKey(error.type)} />
          </FieldBlock>
          <FieldBlock>
            <p className="text-label">{t('shl.locale.label')}</p>
            <p className="text-body">{t('shl.locale.en')}</p>
          </FieldBlock>
          <GatedPrimary type="submit" reasonKey={gate.reasonKey} pendingLabel={action.pending ? t('cmd.status.pending.saving') : undefined}>
            {t('common.action.save')}
          </GatedPrimary>
          <div role="status" aria-live="polite">
            {saved ? t('wsp.profile.saved') : ''}
            {action.failure === undefined ? null : t(action.failure.copyKey)}
          </div>
        </form>
      </Card>
      <div>
        <Button
          variant="outline"
          onClick={() => {
            setSignOutOpen(true);
          }}
        >
          {t('shl.more.signOut')}
        </Button>
        <SignOutDialog open={signOutOpen} onOpenChange={setSignOutOpen} />
      </div>
    </>
  );
}
