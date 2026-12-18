import { contactChangeProposeSchema, customerUpdateSchema, recipientUpdateSchema } from '@gearlivo/contracts';
import { OTP_MAX_RESENDS, maskEmail, normalizePhone } from '@gearlivo/sdk';
import { useContactHistory } from '@gearlivo/sdk/react';
import { Button, ConfirmDangerous, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, OtpInput, useT } from '@gearlivo/ui-web';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { ErrorSummary, useFocusErrorSummary } from '../form-field.tsx';
import type { SummaryItem } from '../form-field.tsx';
import { GatedPrimary } from '../gated-primary.tsx';
import { useAction } from '../use-action.ts';
import { useCommandGate } from '../use-command-gate.ts';
import { RuleField } from './rule-field.tsx';
import { serverFieldKey } from './server-errors.ts';
import { useRuleForm } from './use-rule-form.ts';
import type { FormErrors } from './customer-form-model.ts';
import { notices, serverFields } from './keys.ts';

export type OwnerKind = 'customer' | 'recipient';

interface ChangeValues {
  name: string;
  email: string;
  phone: string;
}

export interface ContactChangeDialogProps {
  readonly ownerKind: OwnerKind;
  readonly ownerId: string;
  readonly ownerRowVersion: number | null;
  readonly customerName: string;
  readonly initialStep: 'form' | 'verify';
  // After a create the step is "Verify later" rather than "Cancel change" (CUR-S07).
  readonly later: boolean;
  readonly onClose: () => void;
  // The key of the line the page announces: the contact changed, or only name and phone were saved.
  readonly onDone: (noticeKey: string) => void;
}

const resendWaitSeconds = 30;
const codeLength = 6;

function blank(value: string): boolean {
  return value.trim() === '';
}

// CUR-021: the same email as the verified one means only the name or phone changed; that saves a carried version and sends no code.
function sameEmail(a: string, b: string | null): boolean {
  return b !== null && a.trim().toLowerCase() === b.toLowerCase();
}

export function ContactChangeDialog({ ownerKind, ownerId, ownerRowVersion, customerName, initialStep, later, onClose, onDone }: ContactChangeDialogProps) {
  const t = useT();
  const [step, setStep] = useState<'form' | 'verify'>(initialStep);
  const [hint, setHint] = useState<string | undefined>(undefined);
  const history = useContactHistory(ownerKind, ownerId);
  const hadActive = history.data.active !== undefined;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{step === 'form' ? t('cur.change.title') : t('cur.verify.title')}</DialogTitle>
          <DialogDescription>{step === 'form' ? t('cur.change.explainer') : t('cur.verify.hint')}</DialogDescription>
        </DialogHeader>
        {step === 'form' ? (
          <ChangeForm
            ownerKind={ownerKind}
            ownerId={ownerId}
            ownerRowVersion={ownerRowVersion}
            customerName={customerName}
            loading={history.loading}
            current={history.data.active}
            onClose={onClose}
            onSaved={() => {
              onDone(notices.saved);
              onClose();
            }}
            onSent={(email) => {
              setHint(maskEmail(email));
              setStep('verify');
            }}
          />
        ) : (
          <VerifyStep
            ownerKind={ownerKind}
            ownerId={ownerId}
            hint={hint}
            later={later}
            onClose={onClose}
            onVerified={() => {
              onDone(hadActive ? notices.contactChanged : notices.saved);
              onClose();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface ChangeFormProps {
  readonly ownerKind: OwnerKind;
  readonly ownerId: string;
  readonly ownerRowVersion: number | null;
  readonly customerName: string;
  readonly loading: boolean;
  readonly current: { readonly name: string; readonly email: string | null; readonly phone: string | null; readonly maskedEmail: string | null } | undefined;
  readonly onClose: () => void;
  readonly onSaved: () => void;
  readonly onSent: (email: string) => void;
}

function ChangeForm({ ownerKind, ownerId, ownerRowVersion, customerName, loading, current, onClose, onSaved, onSent }: ChangeFormProps) {
  const t = useT();
  const propose = useAction('contact.change.propose');
  const carry = useAction(ownerKind === 'customer' ? 'customer.update' : 'recipient.update');
  const gate = useCommandGate(propose.handle, 'contact.change');
  const [confirming, setConfirming] = useState<ChangeValues | undefined>(undefined);
  const [summary, setSummary] = useState<readonly SummaryItem[]>([]);
  const summaryRef = useRef<HTMLDivElement>(null);
  useFocusErrorSummary(summary, summaryRef);

  const validate = (values: ChangeValues): FormErrors => {
    const errors: Record<string, string> = {};
    if (blank(values.name)) errors['name'] = 'common.form.error.required';
    if (blank(values.email)) errors['email'] = 'common.form.error.required';
    else if (!z.email().safeParse(values.email.trim()).success) errors['email'] = 'common.form.error.format';
    if (!blank(values.phone) && !normalizePhone(values.phone).ok) errors['phone'] = 'common.form.error.format';
    const unchanged = current !== undefined && sameEmail(values.email, current.email) && values.name.trim() === current.name && values.phone.trim() === (current.phone ?? '');
    if (unchanged && errors['email'] === undefined) errors['email'] = 'cur.field.sameEmail';
    return errors;
  };
  const form = useRuleForm<ChangeValues>(validate, { name: current?.name ?? '', email: current?.email ?? '', phone: current?.phone ?? '' });
  const values = form.watch();
  const carried = current !== undefined && sameEmail(values.email, current.email);

  const sendCode = async (entered: ChangeValues): Promise<void> => {
    const payload = contactChangeProposeSchema.parse({ owner_kind: ownerKind, owner_id: ownerId, email: entered.email, name: entered.name, ...(blank(entered.phone) ? {} : { phone: entered.phone })});
    const outcome = await propose.run(payload);
    if (outcome.kind === 'committed') onSent(payload.email);
  };

  const saveCarried = async (entered: ChangeValues): Promise<void> => {
    if (ownerRowVersion === null) return;
    const phone = blank(entered.phone) ? null : entered.phone.trim();
    const payload =
      ownerKind === 'customer'
        ? customerUpdateSchema.parse({ customer_id: ownerId, expected_version: ownerRowVersion, billing_contact: { name: entered.name, phone } })
        : recipientUpdateSchema.parse({ recipient_id: ownerId, expected_version: ownerRowVersion, name: entered.name, phone });
    const outcome = await carry.run(payload);
    if (outcome.kind === 'committed') onSaved();
  };

  const submit = form.handleSubmit(
    async (entered) => {
      setSummary([]);
      if (!gate.allowed) return;
      if (sameEmail(entered.email, current?.email ?? null)) await saveCarried(entered);
      else setConfirming(entered);
    },
    () => {
      const flat = validate(form.getValues());
      const labels: Readonly<Record<string, string>> = { name: 'cur.change.newName', email: 'cur.change.newEmail', phone: 'cur.change.newPhone' };
      setSummary(Object.entries(flat).map(([path, messageKey]) => ({ id: `change-${path}`, label: t(labels[path] ?? 'cur.change.title'), messageKey })));
    },
  );

  const failure = propose.failure ?? carry.failure;
  const busy = propose.saving || carry.saving;
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <ErrorSummary items={summary} summaryRef={summaryRef} />
      <div className="flex flex-col gap-2">
        <p className="text-label">{t('cur.change.current')}</p>
        {loading ? null : current === undefined ? (
          <p className="text-body">{t('cur.change.noCurrent')}</p>
        ) : (
          <p className="text-body">
            {current.name} {current.maskedEmail ?? ''}
          </p>
        )}
      </div>
      <RuleField form={form} name="name" id="change-name" label={t('cur.change.newName')} requirement="required" autoComplete="name" />
      <RuleField form={form} name="email" id="change-email" label={t('cur.change.newEmail')} requirement="required" type="email" autoComplete="off" serverKey={serverFieldKey(failure, serverFields.email)} />
      <RuleField form={form} name="phone" id="change-phone" label={t('cur.change.newPhone')} type="tel" autoComplete="off" help={t('cur.contact.phoneNote')} />
      {failure === undefined ? null : (
        <p role="alert" className="text-caption text-danger-subtle-foreground">
          {t(failure.copyKey)}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          {t('common.action.cancel')}
        </Button>
        <GatedPrimary type="submit" reasonKey={gate.reasonKey} pendingLabel={busy ? t('cur.change.sending') : undefined}>
          {carried ? t('cur.change.saveCarried') : t('cur.change.send')}
        </GatedPrimary>
      </DialogFooter>
      <ConfirmDangerous
        open={confirming !== undefined}
        onOpenChange={(open) => {
          if (!open) setConfirming(undefined);
        }}
        needsConnection={!gate.allowed}
        onConfirm={() => {
          const entered = confirming;
          setConfirming(undefined);
          if (entered !== undefined) void sendCode(entered);
        }}
      >
        <ConfirmDangerous.Title>{t('cur.change.title')}</ConfirmDangerous.Title>
        <ConfirmDangerous.Consequence>{t('cur.change.confirm', { customer: customerName, currentName: current?.name ?? '' })}</ConfirmDangerous.Consequence>
        <ConfirmDangerous.Cancel />
        <ConfirmDangerous.Confirm>{t('cur.change.send')}</ConfirmDangerous.Confirm>
      </ConfirmDangerous>
    </form>
  );
}

interface VerifyStepProps {
  readonly ownerKind: OwnerKind;
  readonly ownerId: string;
  readonly hint: string | undefined;
  readonly later: boolean;
  readonly onClose: () => void;
  readonly onVerified: () => void;
}

// CUR-S07 and CUR-038: the new email masked, six cells, the sixth digit submits, the resend waits 30 seconds, errors are read out politely.
function VerifyStep({ ownerKind, ownerId, hint, later, onClose, onVerified }: VerifyStepProps) {
  const t = useT();
  const history = useContactHistory(ownerKind, ownerId);
  const verify = useAction('contact.verify');
  const resend = useAction('contact.resendVerification');
  const gate = useCommandGate(verify.handle, 'contact.change');
  const [code, setCode] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(resendWaitSeconds);
  const [resends, setResends] = useState(0);
  const [resentNotice, setResentNotice] = useState<string | undefined>(undefined);
  const holder = useRef<HTMLDivElement>(null);
  const pending = history.data.pending;
  const masked = pending?.maskedEmail ?? hint;
  // CUR-017: after five wrong entries the code is void; the cells lock until a new code is sent.
  const locked = verify.failure?.problem?.code === 'RATE_LIMITED';

  useEffect(() => {
    holder.current?.querySelector('input')?.focus();
  }, []);

  useEffect(() => {
    const timer = globalThis.setInterval(() => {
      setSecondsLeft((current) => Math.max(0, current - 1));
    }, 1000);
    return () => {
      globalThis.clearInterval(timer);
    };
  }, []);

  async function submit(value: string): Promise<void> {
    if (value.length !== codeLength || verify.saving || locked || !gate.allowed) return;
    const outcome = await verify.run({ owner_kind: ownerKind, owner_id: ownerId, code: value, channel: 'email' });
    if (outcome.kind === 'committed') onVerified();
    else setCode('');
  }

  async function sendAgain(): Promise<void> {
    const outcome = await resend.run({ owner_kind: ownerKind, owner_id: ownerId });
    if (outcome.kind !== 'committed') return;
    verify.clear();
    setResends((count) => count + 1);
    setSecondsLeft(resendWaitSeconds);
    setResentNotice(t('cur.toast.codeResent', { maskedEmail: masked ?? '' }));
  }

  const failure = verify.failure ?? resend.failure;
  const noCode = !history.loading && pending === undefined && hint === undefined;
  return (
    <div className="flex flex-col gap-4">
      {masked === undefined ? null : <p className="text-body">{t('cur.verify.sentTo', { maskedEmail: masked })}</p>}
      {noCode ? <p className="text-body">{t('cur.verify.noPending')}</p> : null}
      <div ref={holder}>
        <OtpInput
          length={codeLength}
          value={code}
          onChange={setCode}
          onComplete={(value) => {
            void submit(value);
          }}
          disabled={verify.saving || locked}
          {...(failure === undefined ? {} : { error: t(failure.copyKey) })}
        />
      </div>
      <p role="status" aria-live="polite" className="text-caption text-muted-foreground">
        {verify.saving ? t('cur.verify.verifying') : (resentNotice ?? '')}
      </p>
      <GatedPrimary
        type="button"
        reasonKey={gate.reasonKey}
        pendingLabel={verify.saving ? t('cur.verify.verifying') : undefined}
        aria-disabled={code.length !== codeLength || locked ? true : undefined}
        onClick={() => {
          void submit(code);
        }}
      >
        {t('cur.verify.verify')}
      </GatedPrimary>
      <div className="flex flex-wrap items-center gap-4">
        {secondsLeft > 0 ? (
          <span className="text-caption text-muted-foreground">{t('common.otp.resendWait', { seconds: secondsLeft })}</span>
        ) : resends >= OTP_MAX_RESENDS ? (
          <span className="text-caption text-muted-foreground">{t('cmd.error.rateLimited')}</span>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              void sendAgain();
            }}
          >
            {t('cur.verify.resend')}
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={onClose}>
          {t(later ? 'cur.verify.later' : 'cur.verify.cancel')}
        </Button>
      </div>
    </div>
  );
}
