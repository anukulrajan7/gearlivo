import { recipientCreateSchema, recipientUpdateSchema } from '@gearlivo/contracts';
import { normalizePhone } from '@gearlivo/sdk';
import type { DeliveryAddress, RecipientDetail } from '@gearlivo/sdk';
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from '@gearlivo/ui-web';
import { useRef, useState } from 'react';
import { Controller } from 'react-hook-form';
import { z } from 'zod';
import { ErrorSummary, FieldBlock, useFocusErrorSummary } from '../form-field.tsx';
import type { SummaryItem } from '../form-field.tsx';
import { GatedPrimary } from '../gated-primary.tsx';
import { useAction } from '../use-action.ts';
import { useCommandGate } from '../use-command-gate.ts';
import type { FormErrors } from './customer-form-model.ts';
import { RuleField } from './rule-field.tsx';
import { serverFieldKey } from './server-errors.ts';
import { useRuleForm } from './use-rule-form.ts';
import { serverFields } from './keys.ts';

interface RecipientValues {
  name: string;
  email: string;
  phone: string;
  employeeId: string;
  addressId: string;
}

const none = '__none';

export interface RecipientDialogProps {
  readonly customerId: string;
  readonly addresses: readonly DeliveryAddress[];
  // Set for an edit: the email is then read-only (CUR-008).
  readonly recipient?: RecipientDetail;
  readonly phone?: string | null;
  readonly onClose: () => void;
  // After a create, the page opens the verification step for the new recipient (CUR-S07).
  readonly onSaved: (result: { readonly created: boolean; readonly recipientId: string }) => void;
}

function blank(value: string): boolean {
  return value.trim() === '';
}

function validate(mode: 'create' | 'edit'): (values: RecipientValues) => FormErrors {
  return (values) => {
    const errors: Record<string, string> = {};
    if (blank(values.name)) errors['name'] = 'common.form.error.required';
    if (mode === 'create') {
      if (blank(values.email)) errors['email'] = 'common.form.error.required';
      else if (!z.email().safeParse(values.email.trim()).success) errors['email'] = 'common.form.error.format';
    }
    if (!blank(values.phone) && !normalizePhone(values.phone).ok) errors['phone'] = 'common.form.error.format';
    if (values.employeeId.trim().length > 60) errors['employeeId'] = 'common.form.error.tooLong';
    return errors;
  };
}

// CUR-S05: name, employee ID, email (create only), phone and a delivery address chosen from the customer's addresses.
export function RecipientDialog({ customerId, addresses, recipient, phone, onClose, onSaved }: RecipientDialogProps) {
  const t = useT();
  const mode = recipient === undefined ? 'create' : 'edit';
  const action = useAction(mode === 'create' ? 'recipient.create' : 'recipient.update');
  const gate = useCommandGate(action.handle, 'recipient.manage');
  const [summary, setSummary] = useState<readonly SummaryItem[]>([]);
  const summaryRef = useRef<HTMLDivElement>(null);
  useFocusErrorSummary(summary, summaryRef);
  const form = useRuleForm<RecipientValues>(validate(mode), {
    name: recipient?.displayName ?? '',
    email: '',
    phone: phone ?? '',
    employeeId: recipient?.employeeId ?? '',
    addressId: recipient?.deliveryAddressId ?? none,
  });

  const submit = form.handleSubmit(
    async (values) => {
      setSummary([]);
      if (!gate.allowed) return;
      const addressId = values.addressId === none ? undefined : values.addressId;
      const phoneValue = blank(values.phone) ? undefined : values.phone;
      const employeeId = blank(values.employeeId) ? undefined : values.employeeId;
      if (recipient === undefined) {
        const payload = recipientCreateSchema.parse({
          customer_id: customerId,
          name: values.name,
          email: values.email,
          ...(phoneValue === undefined ? {} : { phone: phoneValue }),
          ...(employeeId === undefined ? {} : { employee_id: employeeId }),
          ...(addressId === undefined ? {} : { delivery_address_id: addressId }),
        });
        const outcome = await action.run(payload);
        const created = outcome.kind === 'committed' ? outcome.result?.['recipient_id'] : undefined;
        if (typeof created === 'string') onSaved({ created: true, recipientId: created });
        return;
      }
      if (recipient.rowVersion === null) return;
      const payload = recipientUpdateSchema.parse({
        recipient_id: recipient.id,
        expected_version: recipient.rowVersion,
        name: values.name,
        phone: phoneValue ?? null,
        employee_id: employeeId ?? null,
        delivery_address_id: addressId ?? null,
      });
      const outcome = await action.run(payload);
      if (outcome.kind === 'committed') onSaved({ created: false, recipientId: recipient.id });
    },
    () => {
      const flat = validate(mode)(form.getValues());
      const labels: Readonly<Record<string, string>> = { name: 'cur.recipient.name', email: 'cur.form.contactEmail', phone: 'cur.form.contactPhone', employeeId: 'cur.recipient.employeeId' };
      setSummary(Object.entries(flat).map(([path, messageKey]) => ({ id: `recipient-${path}`, label: t(labels[path] ?? 'cur.recipient.name'), messageKey })));
    },
  );

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === 'create' ? t('cur.recipient.title.create') : t('cur.recipient.title.edit')}</DialogTitle>
          <DialogDescription>{t('cur.recipient.note')}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            void submit(event);
          }}
        >
          <ErrorSummary items={summary} summaryRef={summaryRef} />
          <RuleField form={form} name="name" id="recipient-name" label={t('cur.recipient.name')} requirement="required" autoComplete="off" />
          <RuleField form={form} name="employeeId" id="recipient-employeeId" label={t('cur.recipient.employeeId')} serverKey={serverFieldKey(action.failure, serverFields.employeeId)} />
          <RuleField
            form={form}
            name="email"
            id="recipient-email"
            label={t('cur.form.contactEmail')}
            type="email"
            {...(mode === 'create' ? { requirement: 'required' as const } : { readOnly: true, help: t('cur.form.emailLocked') })}
            serverKey={serverFieldKey(action.failure, serverFields.email)}
          />
          <RuleField form={form} name="phone" id="recipient-phone" label={t('cur.form.contactPhone')} type="tel" help={t('cur.contact.phoneNote')} />
          <FieldBlock>
            <Label htmlFor="recipient-address">{t('cur.recipient.address')}</Label>
            <Controller
              control={form.control}
              name="addressId"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="recipient-address">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={none}>{t('cur.recipient.noAddress')}</SelectItem>
                    {addresses
                      .filter((address) => !address.retired)
                      .map((address) => (
                        <SelectItem key={address.id} value={address.id}>
                          {address.label}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              )}
            />
          </FieldBlock>
          {action.failure === undefined ? null : (
            <p role="alert" className="text-caption text-danger-subtle-foreground">
              {t(action.failure.copyKey)}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.action.cancel')}
            </Button>
            <GatedPrimary type="submit" reasonKey={gate.reasonKey} pendingLabel={action.saving ? t('cmd.status.pending.saving') : undefined}>
              {t('cur.recipient.save')}
            </GatedPrimary>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
