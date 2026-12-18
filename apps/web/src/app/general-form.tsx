import { orgSettingsUpdateSchema, weekdays } from '@gearlivo/contracts';
import type { OrgSettings, Weekday } from '@gearlivo/sdk';
import { Checkbox, ConfirmDangerous, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from '@gearlivo/ui-web';
import { useMemo, useRef, useState } from 'react';
import { Controller } from 'react-hook-form';
import { z } from 'zod';
import { ErrorSummary, FieldBlock, FieldError, errorIdOf, useFocusErrorSummary } from './form-field.tsx';
import type { SummaryItem } from './form-field.tsx';
import { GatedPrimary } from './gated-primary.tsx';
import { LeaveGuard } from './leave-guard.tsx';
import { timezoneOptions } from './timezones.ts';
import { useAction } from './use-action.ts';
import { useCommandGate } from './use-command-gate.ts';
import { fieldErrorKey, useContractForm } from './use-contract-form.ts';

interface DayValue {
  open: boolean;
  start: string;
  end: string;
}

interface FormValues {
  name: string;
  timezone: string;
  hours: Record<Weekday, DayValue>;
}

const defaultStart = '09:00';
const defaultEnd = '18:00';
const orderKey = 'wsp.settings.hoursOrder';

const dayShape = z.object({ open: z.boolean(), start: z.string(), end: z.string() });
const inputShape = z.object({ name: z.string(), timezone: z.string(), hours: z.record(z.enum(weekdays), dayShape) });

function defaultsOf(settings: OrgSettings): FormValues {
  const hours = Object.fromEntries(
    weekdays.map((day) => {
      const entry = settings.workingHours[day];
      return [day, entry === undefined ? { open: false, start: defaultStart, end: defaultEnd } : { open: true, start: entry.open, end: entry.close }];
    }),
  ) as Record<Weekday, DayValue>;
  return { name: settings.name, timezone: settings.timezone, hours };
}

function hoursPayload(hours: Record<Weekday, DayValue>): Partial<Record<Weekday, { open: string; close: string }>> {
  const open = weekdays.filter((day) => hours[day].open);
  return Object.fromEntries(open.map((day) => [day, { open: hours[day].start, close: hours[day].end }]));
}

// WSP-020: only the fields that changed are sent, so the audit event holds real old and new values. The contract schema checks the payload (STD-WEB-11).
function schemaFor(initial: FormValues) {
  return inputShape
    .superRefine((values, context) => {
      for (const day of weekdays) {
        const entry = values.hours[day];
        if (entry.open && !(entry.start < entry.end)) context.addIssue({ code: 'custom', path: ['hours', day, 'end'], message: orderKey });
      }
    })
    .transform((values): z.input<typeof orgSettingsUpdateSchema> => {
      const hours = hoursPayload(values.hours);
      return {
        ...(values.name === initial.name ? {} : { name: values.name }),
        ...(values.timezone === initial.timezone ? {} : { timezone: values.timezone }),
        ...(JSON.stringify(hours) === JSON.stringify(hoursPayload(initial.hours)) ? {} : { workingHours: hours }),
      };
    })
    .pipe(orgSettingsUpdateSchema);
}

const ids = { name: 'settings-name', timezone: 'settings-timezone', currency: 'settings-currency', currencyHelp: 'settings-currency-help', timezoneHelp: 'settings-timezone-help' } as const;

function dayEndId(day: Weekday): string {
  return `settings-hours-${day}-end`;
}

// WSP-S09: business name, fixed currency, timezone (changing it asks first, WSP-021) and working hours per weekday (WSP-020).
// Holidays are left out of this release on purpose: working hours only (founder brief 2026-12-18; WSP-020 holiday dates follow with the calendar).
export function GeneralForm({ settings }: { readonly settings: OrgSettings }) {
  const t = useT();
  const save = useAction('org.settings.update');
  const gate = useCommandGate(save.handle, 'org.settings.manage');
  const initial = useMemo(() => defaultsOf(settings), [settings]);
  const schema = useMemo(() => schemaFor(initial), [initial]);
  const form = useContractForm(schema, initial, initial);
  const zones = useMemo(() => timezoneOptions(settings.timezone), [settings.timezone]);
  const [summary, setSummary] = useState<readonly SummaryItem[]>([]);
  const [saved, setSaved] = useState(false);
  const [pendingZone, setPendingZone] = useState<{ readonly tz: string; readonly payload: unknown } | undefined>(undefined);
  const summaryRef = useRef<HTMLDivElement>(null);
  useFocusErrorSummary(summary, summaryRef);
  const dirty = form.formState.isDirty;
  const errors = form.formState.errors;
  const hours = form.watch('hours');
  const dayName = (day: Weekday): string => t('wsp.settings.day', { day });

  async function send(payload: unknown): Promise<void> {
    const outcome = await save.run(payload);
    if (outcome.kind !== 'committed') return;
    form.reset(form.getValues());
    setSaved(true);
  }

  const submit = form.handleSubmit(
    async (payload) => {
      setSummary([]);
      setSaved(false);
      if (!gate.allowed) return;
      const zone = payload.timezone;
      if (zone !== undefined && zone !== initial.timezone) {
        setPendingZone({ tz: zone, payload });
        return;
      }
      await send(payload);
    },
    (invalid) => {
      const items: SummaryItem[] = [];
      if (invalid.name) items.push({ id: ids.name, label: t('wsp.settings.name'), messageKey: fieldErrorKey(invalid.name.type) });
      if (invalid.timezone) items.push({ id: ids.timezone, label: t('wsp.settings.timezone'), messageKey: fieldErrorKey(invalid.timezone.type) });
      for (const day of weekdays) {
        if (invalid.hours?.[day]) items.push({ id: dayEndId(day), label: dayName(day), messageKey: orderKey });
      }
      setSummary(items);
    },
  );

  const reasonKey = gate.reasonKey ?? (dirty ? undefined : 'wsp.settings.noChanges');
  const nameError = errors.name;
  const synced = saved && save.handle.state?.status === 'synced';

  return (
    <form
      className="flex max-w-[45rem] flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <LeaveGuard dirty={dirty && !save.saving} />
      <ErrorSummary items={summary} summaryRef={summaryRef} />
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-title-section">{t('wsp.settings.business')}</legend>
        <FieldBlock>
          <Label htmlFor={ids.name} requirement="required">
            {t('wsp.settings.name')}
          </Label>
          <Input id={ids.name} invalid={nameError !== undefined} {...(nameError === undefined ? {} : { describedBy: errorIdOf(ids.name) })} {...form.register('name')} />
          <FieldError fieldId={ids.name} messageKey={nameError === undefined ? undefined : fieldErrorKey(nameError.type)} />
        </FieldBlock>
        <FieldBlock>
          <Label htmlFor={ids.currency}>{t('wsp.settings.currency')}</Label>
          <Input id={ids.currency} readOnly aria-describedby={ids.currencyHelp} value={t('wsp.settings.currencyValue', { code: settings.currency })} />
          <p id={ids.currencyHelp} className="text-caption text-muted-foreground">
            {t('wsp.settings.currencyFixed')}
          </p>
        </FieldBlock>
        <FieldBlock>
          <Label htmlFor={ids.timezone}>{t('wsp.settings.timezone')}</Label>
          <Controller
            control={form.control}
            name="timezone"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id={ids.timezone} aria-describedby={ids.timezoneHelp}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {zones.map((zone) => (
                    <SelectItem key={zone} value={zone}>
                      {zone}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <p id={ids.timezoneHelp} className="text-caption text-muted-foreground">
            {t('wsp.settings.timezoneHelp')}
          </p>
        </FieldBlock>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-title-section">{t('wsp.settings.hours')}</legend>
        <p className="text-caption text-muted-foreground">{t('wsp.settings.hoursHelp')}</p>
        {weekdays.map((day) => {
          const open = hours[day].open;
          const endError = errors.hours?.[day]?.end;
          return (
            <div key={day} className="flex flex-wrap items-center gap-4" data-weekday={day}>
              <Controller
                control={form.control}
                name={`hours.${day}.open`}
                render={({ field }) => (
                  <Checkbox
                    id={`settings-hours-${day}-open`}
                    checked={field.value}
                    aria-label={t('wsp.settings.openOn', { day: dayName(day) })}
                    onCheckedChange={(next) => {
                      field.onChange(next === true);
                    }}
                  />
                )}
              />
              <span className="w-24 text-body">{dayName(day)}</span>
              {open ? (
                <>
                  <Input
                    type="time"
                    className="w-32"
                    aria-label={t('wsp.settings.opensAt', { day: dayName(day) })}
                    {...form.register(`hours.${day}.start`)}
                  />
                  <Input
                    id={dayEndId(day)}
                    type="time"
                    className="w-32"
                    aria-label={t('wsp.settings.closesAt', { day: dayName(day) })}
                    invalid={endError !== undefined}
                    {...(endError === undefined ? {} : { describedBy: errorIdOf(dayEndId(day)) })}
                    {...form.register(`hours.${day}.end`)}
                  />
                  <FieldError fieldId={dayEndId(day)} messageKey={endError === undefined ? undefined : orderKey} />
                </>
              ) : (
                <span className="text-body text-muted-foreground">{t('wsp.settings.closed')}</span>
              )}
            </div>
          );
        })}
      </fieldset>
      {save.failure === undefined ? null : (
        <p role="alert" className="text-caption text-danger-subtle-foreground">
          {t(save.failure.copyKey)}
        </p>
      )}
      <div role="status" aria-live="polite" className="text-body">
        {synced ? t('wsp.settings.saved') : ''}
      </div>
      <GatedPrimary type="submit" reasonKey={reasonKey} pendingLabel={save.saving ? t('cmd.status.pending.saving') : undefined}>
        {t('wsp.settings.save')}
      </GatedPrimary>
      <ConfirmDangerous
        open={pendingZone !== undefined}
        onOpenChange={(open) => {
          if (!open) setPendingZone(undefined);
        }}
        onConfirm={() => {
          const next = pendingZone;
          setPendingZone(undefined);
          if (next !== undefined) void send(next.payload);
        }}
        needsConnection={gate.reason === 'needs-connection'}
      >
        <ConfirmDangerous.Title>{t('wsp.settings.timezoneConfirmTitle')}</ConfirmDangerous.Title>
        <ConfirmDangerous.Consequence>{t('wsp.settings.timezoneConfirm', { tz: pendingZone?.tz ?? '' })}</ConfirmDangerous.Consequence>
        <ConfirmDangerous.Cancel />
        <ConfirmDangerous.Confirm>{t('wsp.settings.timezoneConfirmAction')}</ConfirmDangerous.Confirm>
      </ConfirmDangerous>
    </form>
  );
}
