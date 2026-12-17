import { memberInviteSchema, memberRoles } from '@gearlivo/contracts';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Label, RadioGroup, RadioGroupItem, useT } from '@gearlivo/ui-web';
import { useRef, useState } from 'react';
import { Controller } from 'react-hook-form';
import { ErrorSummary, FieldBlock, FieldError, errorIdOf } from './form-field.tsx';
import type { SummaryItem } from './form-field.tsx';
import { GatedPrimary } from './gated-primary.tsx';
import { useAction } from './use-action.ts';
import { useCommandGate } from './use-command-gate.ts';
import { fieldErrorKey, useContractForm } from './use-contract-form.ts';

const roleDescriptionKeys = {
  owner: 'wsp.invite.roleOwner',
  operations: 'wsp.invite.roleOperations',
  warehouse: 'wsp.invite.roleWarehouse',
  technician: 'wsp.invite.roleTechnician',
} as const;

const fieldIds = { email: 'invite-email' } as const;

interface InviteDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSent: (email: string) => void;
}

// WSP-S07: email, role with a one-line description each, one primary. A refused invite keeps the dialog open with the reason beside the field.
export function InviteDialog({ open, onOpenChange, onSent }: InviteDialogProps) {
  const t = useT();
  const action = useAction('member.invite');
  const gate = useCommandGate(action.handle, 'member.manage');
  const [summary, setSummary] = useState<readonly SummaryItem[]>([]);
  const summaryRef = useRef<HTMLDivElement>(null);
  const form = useContractForm(memberInviteSchema, { email: '', role: 'technician' });
  const emailError = form.formState.errors.email;

  function change(next: boolean): void {
    if (!next) {
      form.reset();
      action.clear();
      setSummary([]);
    }
    onOpenChange(next);
  }

  const submit = form.handleSubmit(
    async (values) => {
      setSummary([]);
      if (!gate.allowed) return;
      const outcome = await action.run(values);
      if (outcome.kind !== 'committed') return;
      onSent(values.email);
      change(false);
    },
    (invalid) => {
      setSummary(invalid.email ? [{ id: fieldIds.email, label: t('wsp.invite.email'), messageKey: fieldErrorKey(invalid.email.type) }] : []);
      requestAnimationFrame(() => {
        summaryRef.current?.focus();
      });
    },
  );

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('wsp.invite.dialogTitle')}</DialogTitle>
          <DialogDescription>{t('wsp.invite.note')}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            void submit(event);
          }}
        >
          <ErrorSummary items={summary} summaryRef={summaryRef} />
          <FieldBlock>
            <Label htmlFor="invite-email" requirement="required">
              {t('wsp.invite.email')}
            </Label>
            <Input
              id="invite-email"
              type="email"
              autoComplete="off"
              invalid={emailError !== undefined}
              {...(emailError === undefined ? {} : { describedBy: errorIdOf(fieldIds.email) })}
              {...form.register('email')}
            />
            <FieldError fieldId={fieldIds.email} messageKey={emailError === undefined ? undefined : fieldErrorKey(emailError.type)} />
          </FieldBlock>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-label">{t('wsp.invite.role')}</legend>
            <Controller
              control={form.control}
              name="role"
              render={({ field }) => (
                <RadioGroup value={field.value} onValueChange={field.onChange}>
                  {memberRoles.map((role) => (
                    <div key={role} className="flex items-start gap-2">
                      <RadioGroupItem id={`invite-role-${role}`} value={role} />
                      <Label htmlFor={`invite-role-${role}`}>{t(roleDescriptionKeys[role])}</Label>
                    </div>
                  ))}
                </RadioGroup>
              )}
            />
          </fieldset>
          {action.failure === undefined ? null : (
            <p role="alert" className="text-caption text-danger-subtle-foreground">
              {t(action.failure.copyKey, { email: form.getValues('email') })}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                change(false);
              }}
            >
              {t('common.action.cancel')}
            </Button>
            <GatedPrimary type="submit" reasonKey={gate.reasonKey} pendingLabel={action.pending ? t('wsp.invite.sending') : undefined}>
              {t('wsp.invite.send')}
            </GatedPrimary>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
