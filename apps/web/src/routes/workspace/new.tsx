import { fleetSizeBands, orgCreateSchema, startChoices } from '@gearlivo/contracts';
import {
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Input,
  Label,
  OfflineBanner,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useT,
} from '@gearlivo/ui-web';
import { createFileRoute, redirect, useRouter } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { Controller } from 'react-hook-form';
import { z } from 'zod';
import { ErrorSummary, FieldBlock, FieldError, errorIdOf } from '../../app/form-field.tsx';
import type { SummaryItem } from '../../app/form-field.tsx';
import { GatedPrimary } from '../../app/gated-primary.tsx';
import { PublicShell } from '../../app/public-shell.tsx';
import { SignOutDialog } from '../../app/sign-out-dialog.tsx';
import { useAction } from '../../app/use-action.ts';
import { fieldErrorKey, useContractForm } from '../../app/use-contract-form.ts';
import { useConnectionGate } from '../../app/use-command-gate.ts';
import { useBrowserOnline } from '../../app/use-online.ts';

// The contract schema accepts a missing phone or fleet band; the form holds '' for "not given" and drops it before sending.
const formSchema = orgCreateSchema.extend({
  businessPhone: z.string().trim().max(32),
  fleetSizeBand: z.union([z.enum(fleetSizeBands), z.literal('')]),
  termsAccepted: z.boolean().refine((value) => value),
});

const fieldIds = { name: 'name', businessContactEmail: 'businessContactEmail', businessPhone: 'businessPhone' } as const;

// Placeholder: the Terms page belongs to LGL, which is Draft (plan section 7, point 5). The workspace can be built but not opened to the public until it exists.
const termsHref = '/legal/terms';

export const Route = createFileRoute('/workspace/new')({
  beforeLoad: async ({ context }) => {
    await context.i18n.enterRoute(['wsp', 'cmd']);
    const snapshot = context.sdk.session.store.getSnapshot();
    if (snapshot.state === 'signed-out') throw redirect({ to: '/sign-in', search: { redirect: '/workspace/new' } });
    if (snapshot.orgId !== undefined) throw redirect({ to: '/' });
  },
  loader: async ({ context }) => {
    const result = await context.identity.me();
    if (result.kind === 'unauthenticated') throw redirect({ to: '/sign-in', search: { redirect: '/workspace/new' } });
    if (result.kind === 'unavailable') throw new Error('account unavailable');
    return result.me;
  },
  component: WorkspaceNewPage,
});

const timeZones = Intl.supportedValuesOf('timeZone');

// WSP-S04 and WSP-056: the only screen a user without a workspace sees on web, with join cards for the invites sent to this email.
function WorkspaceNewPage() {
  const t = useT();
  const router = useRouter();
  const context = Route.useRouteContext();
  const me = Route.useLoaderData();
  const online = useBrowserOnline();
  const action = useAction('org.create');
  const connection = useConnectionGate(action.handle);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [summary, setSummary] = useState<readonly SummaryItem[]>([]);
  const summaryRef = useRef<HTMLDivElement>(null);
  const form = useContractForm(formSchema, {
    name: '',
    timezone: 'Asia/Kolkata',
    businessContactEmail: me.user.email,
    businessPhone: '',
    fleetSizeBand: '',
    startChoice: 'my_file',
    termsAccepted: false,
  });
  const { errors } = form.formState;
  const termsAccepted = form.watch('termsAccepted');
  const reasonKey = !online ? 'common.offline.needsConnection' : connection.reasonKey ?? (termsAccepted ? undefined : 'wsp.create.termsReason');

  const submit = form.handleSubmit(
    async (values) => {
      setSummary([]);
      if (reasonKey !== undefined) return;
      const outcome = await action.run({
        name: values.name,
        timezone: values.timezone,
        businessContactEmail: values.businessContactEmail,
        startChoice: values.startChoice,
        termsAccepted: true,
        ...(values.businessPhone === '' ? {} : { businessPhone: values.businessPhone }),
        ...(values.fleetSizeBand === '' ? {} : { fleetSizeBand: values.fleetSizeBand }),
      });
      if (outcome.kind !== 'committed') return;
      await context.sdk.session.refresh();
      context.identity.invalidate();
      await router.navigate({ to: '/' });
    },
    (invalid) => {
      const items: SummaryItem[] = [];
      if (invalid.name) items.push({ id: 'name', label: t('wsp.create.name'), messageKey: fieldErrorKey(invalid.name.type) });
      if (invalid.businessContactEmail) items.push({ id: 'businessContactEmail', label: t('wsp.create.contactEmail'), messageKey: fieldErrorKey(invalid.businessContactEmail.type) });
      if (invalid.businessPhone) items.push({ id: 'businessPhone', label: t('wsp.create.phone'), messageKey: fieldErrorKey(invalid.businessPhone.type) });
      setSummary(items);
      requestAnimationFrame(() => {
        summaryRef.current?.focus();
      });
    },
  );

  return (
    <PublicShell>
      <h1 className="text-title-page">{t('wsp.create.title')}</h1>
      <OfflineBanner variant="inline" offline={!online} />
      {me.pendingInvites.length === 0 ? null : (
        <section aria-labelledby="invited" className="flex flex-col gap-2">
          <h2 id="invited" className="text-title-section">
            {t('wsp.create.invitedTitle')}
          </h2>
          {me.pendingInvites.map((invite) => (
            <Card key={invite.inviteId} data-invite-card="">
              <CardHeader>
                <CardTitle>{invite.orgName}</CardTitle>
                <CardDescription>
                  {invite.inviterName === null
                    ? t('wsp.invite.cardNoInviter', { org: invite.orgName, role: t(`wsp.role.${invite.role}`) })
                    : t('wsp.invite.card', { inviter: invite.inviterName, org: invite.orgName, role: t(`wsp.role.${invite.role}`) })}
                </CardDescription>
                <CardDescription>{t('wsp.invite.checkEmail')}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </section>
      )}
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          void submit(event);
        }}
      >
        <ErrorSummary items={summary} summaryRef={summaryRef} />
        <FieldBlock>
          <Label htmlFor="name" requirement="required">
            {t('wsp.create.name')}
          </Label>
          <Input id="name" autoComplete="organization" invalid={errors.name !== undefined} {...(errors.name === undefined ? {} : { describedBy: errorIdOf(fieldIds.name) })} {...form.register('name')} />
          <FieldError fieldId={fieldIds.name} messageKey={errors.name === undefined ? undefined : fieldErrorKey(errors.name.type)} />
        </FieldBlock>
        <FieldBlock>
          <Label htmlFor="timezone" requirement="required">
            {t('wsp.create.timezone')}
          </Label>
          <Controller
            control={form.control}
            name="timezone"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="timezone">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {timeZones.map((zone) => (
                    <SelectItem key={zone} value={zone}>
                      {zone}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <p className="text-caption text-muted-foreground">{t('wsp.create.timezoneHelp')}</p>
        </FieldBlock>
        <FieldBlock>
          <Label htmlFor="businessContactEmail" requirement="required">
            {t('wsp.create.contactEmail')}
          </Label>
          <Input
            id="businessContactEmail"
            type="email"
            autoComplete="email"
            invalid={errors.businessContactEmail !== undefined}
            {...(errors.businessContactEmail === undefined ? {} : { describedBy: errorIdOf(fieldIds.businessContactEmail) })}
            {...form.register('businessContactEmail')}
          />
          <FieldError fieldId={fieldIds.businessContactEmail} messageKey={errors.businessContactEmail === undefined ? undefined : fieldErrorKey(errors.businessContactEmail.type)} />
        </FieldBlock>
        <FieldBlock>
          <Label htmlFor="businessPhone" requirement="optional">
            {t('wsp.create.phone')}
          </Label>
          <Input id="businessPhone" type="tel" autoComplete="tel" invalid={errors.businessPhone !== undefined} {...(errors.businessPhone === undefined ? {} : { describedBy: errorIdOf(fieldIds.businessPhone) })} {...form.register('businessPhone')} />
          <FieldError fieldId={fieldIds.businessPhone} messageKey={errors.businessPhone === undefined ? undefined : fieldErrorKey(errors.businessPhone.type)} />
        </FieldBlock>
        <p className="text-body">{t('wsp.create.currency')}</p>
        <FieldBlock>
          <Label htmlFor="fleetSizeBand" requirement="optional">
            {t('wsp.create.fleetSize')}
          </Label>
          <Controller
            control={form.control}
            name="fleetSizeBand"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="fleetSizeBand">
                  <SelectValue placeholder={t('wsp.create.fleetPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {fleetSizeBands.map((band) => (
                    <SelectItem key={band} value={band}>
                      {t(`wsp.create.fleet.${band}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </FieldBlock>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-label">{t('wsp.create.start.label')}</legend>
          <Controller
            control={form.control}
            name="startChoice"
            render={({ field }) => (
              <RadioGroup value={field.value} onValueChange={field.onChange}>
                {startChoices.map((choice) => (
                  <div key={choice} className="flex items-start gap-2">
                    <RadioGroupItem id={`start-${choice}`} value={choice} aria-describedby={`start-${choice}-help`} />
                    <div className="flex flex-col">
                      <Label htmlFor={`start-${choice}`}>{t(`wsp.create.start.${choice}`)}</Label>
                      <p id={`start-${choice}-help`} className="text-caption text-muted-foreground">
                        {t(`wsp.create.start.${choice}Help`)}
                      </p>
                    </div>
                  </div>
                ))}
              </RadioGroup>
            )}
          />
        </fieldset>
        <div className="flex items-start gap-2">
          <Controller
            control={form.control}
            name="termsAccepted"
            render={({ field }) => (
              <Checkbox
                id="termsAccepted"
                checked={field.value}
                onCheckedChange={(checked) => {
                  field.onChange(checked === true);
                }}
              />
            )}
          />
          <div className="flex flex-col">
            <Label htmlFor="termsAccepted">{t('wsp.create.terms')}</Label>
            <a href={termsHref} className="text-caption text-link underline">
              {t('wsp.create.termsLink')}
            </a>
          </div>
        </div>
        <p className="text-caption text-muted-foreground">{t('wsp.create.dpaNote')}</p>
        {action.failure === undefined ? null : (
          <p role="alert" className="text-caption text-danger-subtle-foreground">
            {t(action.failure.copyKey)}
          </p>
        )}
        <GatedPrimary type="submit" reasonKey={reasonKey} pendingLabel={action.pending ? t('cmd.status.pending.saving') : undefined}>
          {t('wsp.create.submit')}
        </GatedPrimary>
      </form>
      <p className="text-caption text-muted-foreground">{t('wsp.welcome.waitInvite', { email: me.user.email })}</p>
      <Button
        variant="link"
        onClick={() => {
          setSignOutOpen(true);
        }}
      >
        {t('shl.more.signOut')}
      </Button>
      <SignOutDialog open={signOutOpen} onOpenChange={setSignOutOpen} />
    </PublicShell>
  );
}
