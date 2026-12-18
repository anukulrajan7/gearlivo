import type { CustomerDetail } from '@gearlivo/sdk';
import { legalNameKey, normalizeGstin } from '@gearlivo/sdk';
import { useCustomer, useDuplicateCustomers } from '@gearlivo/sdk/react';
import { optOutNoticeTypes } from '@gearlivo/contracts';
import { Alert, Button, Card, CardContent, CardHeader, CardTitle, Checkbox, Label, useT } from '@gearlivo/ui-web';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { Controller, useFieldArray } from 'react-hook-form';
import { ErrorSummary, FieldBlock, useFocusErrorSummary } from '../form-field.tsx';
import type { SummaryItem } from '../form-field.tsx';
import { GatedPrimary } from '../gated-primary.tsx';
import { LeaveGuard } from '../leave-guard.tsx';
import { useAction } from '../use-action.ts';
import { useCommandGate } from '../use-command-gate.ts';
import { customerCreatePayload, customerUpdatePayload, emptyAddress, emptyCustomerValues, gstinStateMismatch, validateCustomer, valuesOfCustomer } from './customer-form-model.ts';
import type { CustomerFormValues } from './customer-form-model.ts';
import { RuleField, StateField } from './rule-field.tsx';
import { serverFieldKey } from './server-errors.ts';
import { useRuleForm } from './use-rule-form.ts';
import { serverFields } from './keys.ts';

// CUR-003: the server names the matches by id only, in the `warnings` of the committed result.
function duplicateIdsOf(result: Readonly<Record<string, unknown>> | undefined): readonly string[] {
  const warnings = result?.['warnings'];
  if (!Array.isArray(warnings)) return [];
  const ids: string[] = [];
  for (const warning of warnings as readonly unknown[]) {
    if (typeof warning !== 'object' || warning === null || !('code' in warning) || warning.code !== 'POSSIBLE_DUPLICATE' || !('matches' in warning) || !Array.isArray(warning.matches)) continue;
    for (const match of warning.matches as readonly unknown[]) {
      if (typeof match === 'object' && match !== null && 'customer_id' in match && typeof match.customer_id === 'string') ids.push(match.customer_id);
    }
  }
  return ids;
}

function ServerDuplicate({ customerId }: { readonly customerId: string }) {
  const t = useT();
  const name = useCustomer(customerId).data?.legalName ?? t('cur.duplicate.unknownName');
  return (
    <p>
      {t('cur.duplicate.saved', { name })}{' '}
      <Link to="/customers/$customerId" params={{ customerId }} className="text-link underline">
        {name}
      </Link>
    </p>
  );
}

interface Contact {
  readonly name: string;
  readonly email: string | null;
  readonly phone: string | null;
}

interface CustomerFormProps {
  readonly mode: 'create' | 'edit';
  readonly customer?: CustomerDetail;
  readonly contact?: Contact | undefined;
}

const noticeKeys = {
  rental_reserved: 'cur.notice.rental_reserved',
  handover_acknowledged: 'cur.notice.handover_acknowledged',
  line_returned: 'cur.notice.line_returned',
  return_due_soon: 'cur.notice.return_due_soon',
  return_overdue: 'cur.notice.return_overdue',
  action_status_changed: 'cur.notice.action_status_changed',
  link_issued: 'cur.notice.link_issued',
} as const;

const labelKeys: Readonly<Record<string, string>> = {
  legalName: 'cur.form.legalName',
  gstin: 'cur.form.gstin',
  contactName: 'cur.form.contactName',
  contactEmail: 'cur.form.contactEmail',
  contactPhone: 'cur.form.contactPhone',
  billingLines: 'cur.form.addressLines',
  billingCity: 'cur.form.city',
  billingState: 'cur.form.billingState',
  billingPin: 'cur.form.pin',
};

// CUR-S03: one column, grouped. Save never waits on the duplicate warning (CUR-003) or the state mismatch (CUR-048).
export function CustomerForm({ mode, customer, contact }: CustomerFormProps) {
  const t = useT();
  const navigate = useNavigate();
  const action = useAction(mode === 'create' ? 'customer.create' : 'customer.update');
  const gate = useCommandGate(action.handle, 'customer.manage');
  const [summary, setSummary] = useState<readonly SummaryItem[]>([]);
  const [saved, setSaved] = useState(false);
  const [landing, setLanding] = useState<string | undefined>(undefined);
  const [held, setHeld] = useState<{ readonly id: string; readonly matches: readonly string[] } | undefined>(undefined);
  const summaryRef = useRef<HTMLDivElement>(null);
  useFocusErrorSummary(summary, summaryRef);
  const form = useRuleForm<CustomerFormValues>((values) => validateCustomer(values, mode), customer === undefined ? emptyCustomerValues() : valuesOfCustomer(customer, contact));
  const addresses = useFieldArray({ control: form.control, name: 'addresses' });
  const watched = form.watch();
  const gstinOk = normalizeGstin(watched.gstin);
  const duplicates = useDuplicateCustomers(legalNameKey(watched.legalName), gstinOk.ok ? gstinOk.value : undefined, customer?.id);
  const mismatch = gstinStateMismatch(watched);
  const retiredNow = new Set(watched.retireIds);

  // The leave guard reads `saved` at render time, so the move waits for the render that clears it.
  useEffect(() => {
    if (landing !== undefined) void navigate({ to: '/customers/$customerId', params: { customerId: landing }, search: mode === 'create' ? { verify: '1' } : {} });
  }, [landing, mode, navigate]);

  const submit = form.handleSubmit(
    async (values) => {
      setSummary([]);
      if (!gate.allowed) return;
      const payload = mode === 'create' ? customerCreatePayload(values) : customer === undefined ? undefined : customerUpdatePayload(values, customer, contact);
      if (payload === undefined) return;
      const outcome = await action.run(payload);
      if (outcome.kind !== 'committed') return;
      const id = mode === 'create' ? outcome.result?.['customer_id'] : customer?.id;
      setSaved(true);
      form.reset(values);
      if (typeof id !== 'string') return;
      const matches = duplicateIdsOf(outcome.result);
      if (matches.length > 0) setHeld({ id, matches });
      else setLanding(id);
    },
    (invalid) => {
      const flat = validateCustomer(form.getValues(), mode);
      const items = Object.entries(flat).map(([path, messageKey]) => ({ id: `customer-${path.replaceAll('.', '-')}`, label: t(labelKeys[path] ?? 'cur.form.addresses'), messageKey }));
      setSummary(Object.keys(invalid).length === 0 ? [] : items);
    },
  );

  return (
    <form
      className="flex max-w-read flex-col gap-6"
      noValidate
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <LeaveGuard dirty={form.formState.isDirty && !saved} />
      <ErrorSummary items={summary} summaryRef={summaryRef} />
      <section aria-labelledby="customer-identity" className="flex flex-col gap-4">
        <h2 id="customer-identity" className="text-title-section">
          {t('cur.form.identity')}
        </h2>
        <RuleField form={form} name="legalName" id="customer-legalName" label={t('cur.form.legalName')} requirement="required" serverKey={serverFieldKey(action.failure, serverFields.legalName)} />
        {held === undefined && duplicates.data.length > 0 ? (
          <Alert variant="warning" role="status" data-duplicate-warning="">
            <div className="flex flex-col gap-2">
              {duplicates.data.map((match) => (
                <p key={match.id}>
                  {t('cur.duplicate.warning', { name: match.name })}{' '}
                  <Link to="/customers/$customerId" params={{ customerId: match.id }} className="text-link underline">
                    {match.name}
                  </Link>
                </p>
              ))}
            </div>
          </Alert>
        ) : null}
        {held === undefined ? null : (
          <Alert variant="warning" role="status" data-duplicate-warning="">
            <div className="flex flex-col gap-2">
              {held.matches.map((customerId) => (
                <ServerDuplicate key={customerId} customerId={customerId} />
              ))}
              <div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setLanding(held.id);
                  }}
                >
                  {t('cur.duplicate.continue')}
                </Button>
              </div>
            </div>
          </Alert>
        )}
        <RuleField form={form} name="gstin" id="customer-gstin" label={t('cur.form.gstin')} help={t('cur.form.gstinHelp')} serverKey={serverFieldKey(action.failure, serverFields.gstin)} />
      </section>
      <section aria-labelledby="customer-billing" className="flex flex-col gap-4">
        <h2 id="customer-billing" className="text-title-section">
          {t('cur.form.billingAddress')}
        </h2>
        <RuleField form={form} name="billingLines" id="customer-billingLines" label={t('cur.form.addressLines')} autoComplete="address-line1" />
        <RuleField form={form} name="billingCity" id="customer-billingCity" label={t('cur.form.city')} autoComplete="address-level2" />
        <StateField form={form} name="billingState" id="customer-billingState" label={t('cur.form.billingState')} />
        {mismatch ? (
          <Alert variant="warning" role="status">
            {t('cur.field.stateMismatch')}
          </Alert>
        ) : null}
        <RuleField form={form} name="billingPin" id="customer-billingPin" label={t('cur.form.pin')} autoComplete="postal-code" />
      </section>
      <section aria-labelledby="customer-contact" className="flex flex-col gap-4">
        <h2 id="customer-contact" className="text-title-section">
          {t('cur.form.billingContact')}
        </h2>
        <RuleField form={form} name="contactName" id="customer-contactName" label={t('cur.form.contactName')} requirement="required" autoComplete="name" />
        <RuleField
          form={form}
          name="contactEmail"
          id="customer-contactEmail"
          label={t('cur.form.contactEmail')}
          type="email"
          autoComplete="email"
          {...(mode === 'create' ? { requirement: 'required' as const } : { readOnly: true, help: t('cur.form.emailLocked') })}
          serverKey={serverFieldKey(action.failure, serverFields.email)}
        />
        <RuleField form={form} name="contactPhone" id="customer-contactPhone" label={t('cur.form.contactPhone')} type="tel" autoComplete="tel" help={t('cur.contact.phoneNote')} />
      </section>
      <section aria-labelledby="customer-addresses" className="flex flex-col gap-4">
        <h2 id="customer-addresses" className="text-title-section">
          {t('cur.form.addresses')}
        </h2>
        {customer?.addresses
          .filter((address) => !address.retired)
          .map((address) => (
            <Card key={address.id}>
              <CardHeader>
                <CardTitle>{address.label}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-body">{[address.lines, address.city, address.pin].join(', ')}</p>
                <Button
                  type="button"
                  variant="outline"
                  aria-pressed={retiredNow.has(address.id)}
                  onClick={() => {
                    const next = retiredNow.has(address.id) ? watched.retireIds.filter((id) => id !== address.id) : [...watched.retireIds, address.id];
                    form.setValue('retireIds', next, { shouldDirty: true });
                  }}
                >
                  {retiredNow.has(address.id) ? t('cur.form.retireUndo') : t('cur.form.retireAddress')}
                </Button>
              </CardContent>
            </Card>
          ))}
        {addresses.fields.map((field, index) => (
          <Card key={field.id}>
            <CardHeader>
              <CardTitle>{t('cur.form.newAddress', { number: index + 1 })}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <RuleField form={form} name={`addresses.${String(index)}.label` as 'addresses.0.label'} id={`customer-addresses-${String(index)}-label`} label={t('cur.form.addressLabel')} requirement="required" />
              <RuleField form={form} name={`addresses.${String(index)}.lines` as 'addresses.0.lines'} id={`customer-addresses-${String(index)}-lines`} label={t('cur.form.addressLines')} />
              <RuleField form={form} name={`addresses.${String(index)}.city` as 'addresses.0.city'} id={`customer-addresses-${String(index)}-city`} label={t('cur.form.city')} />
              <StateField form={form} name={`addresses.${String(index)}.state` as 'addresses.0.state'} id={`customer-addresses-${String(index)}-state`} label={t('cur.form.billingState')} />
              <RuleField form={form} name={`addresses.${String(index)}.pin` as 'addresses.0.pin'} id={`customer-addresses-${String(index)}-pin`} label={t('cur.form.pin')} />
              <div>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    addresses.remove(index);
                  }}
                >
                  {t('common.action.remove')}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              addresses.append({ ...emptyAddress });
            }}
          >
            {t('cur.form.addAddress')}
          </Button>
        </div>
      </section>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-title-section">{t('cur.form.prefs')}</legend>
        <Controller
          control={form.control}
          name="emailEnabled"
          render={({ field }) => (
            <div className="flex items-center gap-2">
              <Checkbox id="customer-emailEnabled" checked={field.value} onCheckedChange={(checked) => { field.onChange(checked === true); }} />
              <Label htmlFor="customer-emailEnabled">{t('cur.form.emailEnabled')}</Label>
            </div>
          )}
        />
        <Controller
          control={form.control}
          name="optedOut"
          render={({ field }) => (
            <FieldBlock>
              {optOutNoticeTypes.map((type) => (
                <div key={type} className="flex items-center gap-2">
                  <Checkbox
                    id={`customer-optout-${type}`}
                    checked={field.value.includes(type)}
                    onCheckedChange={(checked) => {
                      field.onChange(checked === true ? [...field.value, type] : field.value.filter((entry) => entry !== type));
                    }}
                  />
                  <Label htmlFor={`customer-optout-${type}`}>{t('cur.form.optOut', { notice: t(noticeKeys[type]) })}</Label>
                </div>
              ))}
            </FieldBlock>
          )}
        />
        <p className="text-caption text-muted-foreground">{t('cur.form.prefsNote')}</p>
      </fieldset>
      {action.failure === undefined ? null : (
        <p role="alert" className="text-body text-danger-subtle-foreground">
          {t(action.failure.copyKey)}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <GatedPrimary type="submit" reasonKey={gate.reasonKey} pendingLabel={action.saving ? t('cmd.status.pending.saving') : undefined}>
          {t('cur.form.save')}
        </GatedPrimary>
        <Button variant="outline" asChild>
          <Link to={customer === undefined ? '/customers' : '/customers/$customerId'} {...(customer === undefined ? {} : { params: { customerId: customer.id } })}>
            {t('common.action.cancel')}
          </Link>
        </Button>
      </div>
    </form>
  );
}
