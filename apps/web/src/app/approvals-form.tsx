import { approvalPoints, approvalPolicyUpdateSchema } from '@gearlivo/contracts';
import type { ApprovalPointId, ApprovalPolicy } from '@gearlivo/sdk';
import { Checkbox, ConfirmDangerous, Icon, Input, Label, useT } from '@gearlivo/ui-web';
import { Lock } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';
import { Controller } from 'react-hook-form';
import { z } from 'zod';
import { ErrorSummary, FieldError, errorIdOf, useFocusErrorSummary } from './form-field.tsx';
import type { SummaryItem } from './form-field.tsx';
import { GatedPrimary } from './gated-primary.tsx';
import { LeaveGuard } from './leave-guard.tsx';
import { paiseToRupees, rupeesToPaise } from './money.ts';
import { useAction } from './use-action.ts';
import { useCommandGate } from './use-command-gate.ts';
import { useContractForm } from './use-contract-form.ts';

// WSP-S10 and the spec sketch: only these two points carry an amount; the others keep whatever threshold they have.
const thresholdPoints: readonly ApprovalPointId[] = ['chargeFee', 'vendorCostOverEstimate'];
const switchPoints = approvalPoints.filter((point) => point !== 'depositAdjustment');

interface PointValue {
  enabled: boolean;
  threshold: string;
}

interface FormValues {
  points: Record<ApprovalPointId, PointValue>;
}

const thresholdKey = 'wsp.approvals.thresholdInvalid';
const inputShape = z.object({ points: z.record(z.enum(approvalPoints), z.object({ enabled: z.boolean(), threshold: z.string() })) });

function defaultsOf(policy: ApprovalPolicy): FormValues {
  const points = Object.fromEntries(
    approvalPoints.map((id) => [id, { enabled: policy.points[id].enabled, threshold: policy.points[id].thresholdPaise === null ? '' : paiseToRupees(policy.points[id].thresholdPaise) }]),
  ) as Record<ApprovalPointId, PointValue>;
  return { points };
}

function schemaFor(policy: ApprovalPolicy) {
  return inputShape
    .superRefine((values, context) => {
      for (const id of thresholdPoints) {
        const paise = rupeesToPaise(values.points[id].threshold);
        if (paise !== undefined && !Number.isSafeInteger(paise)) context.addIssue({ code: 'custom', path: ['points', id, 'threshold'], message: thresholdKey });
      }
    })
    .transform((values): z.input<typeof approvalPolicyUpdateSchema> => ({
      points: Object.fromEntries(
        approvalPoints.map((id) => {
          const thresholdPaise = thresholdPoints.includes(id) ? (rupeesToPaise(values.points[id].threshold) ?? null) : policy.points[id].thresholdPaise;
          return [id, { enabled: id === 'depositAdjustment' ? true : values.points[id].enabled, thresholdPaise }];
        }),
      ) as z.input<typeof approvalPolicyUpdateSchema>['points'],
    }))
    .pipe(approvalPolicyUpdateSchema);
}

function thresholdId(id: ApprovalPointId): string {
  return `approvals-${id}-threshold`;
}

function LockedRow({ name, help, reason }: { readonly name: string; readonly help?: string; readonly reason: string }) {
  const t = useT();
  const reasonId = useId();
  return (
    <li className="flex flex-wrap items-center gap-4" data-locked-row="">
      <Checkbox checked disabled aria-label={t('wsp.approvals.alwaysOnLabel', { point: name })} aria-describedby={reasonId} />
      <div className="flex min-w-48 flex-1 flex-col">
        <span className="text-label">{name}</span>
        {help === undefined ? null : <span className="text-caption text-muted-foreground">{help}</span>}
        <span id={reasonId} className="text-caption text-muted-foreground">
          {reason}
        </span>
      </div>
      <span className="flex items-center gap-2 text-body">
        <Icon as={Lock} size={16} />
        {t('wsp.approvals.alwaysOn')}
      </span>
    </li>
  );
}

export interface ApprovalsFormProps {
  readonly policy: ApprovalPolicy;
  readonly ownerCount: number;
}

// WSP-S10: one switch per approval point (WSP-023), two locked rows (WSP-024, WSP-037), the solo-owner note (WSP-053..055).
// Every save is a new policy version (WSP-025), and switching a point off asks first.
export function ApprovalsForm({ policy, ownerCount }: ApprovalsFormProps) {
  const t = useT();
  const save = useAction('approvalPolicy.update');
  const gate = useCommandGate(save.handle, 'approvalPolicy.manage');
  const initial = useMemo(() => defaultsOf(policy), [policy]);
  const schema = useMemo(() => schemaFor(policy), [policy]);
  const form = useContractForm(schema, initial, initial);
  const [summary, setSummary] = useState<readonly SummaryItem[]>([]);
  const [savedVersion, setSavedVersion] = useState<number | undefined | null>(null);
  const [pendingOff, setPendingOff] = useState<{ readonly points: readonly ApprovalPointId[]; readonly payload: unknown } | undefined>(undefined);
  const summaryRef = useRef<HTMLDivElement>(null);
  useFocusErrorSummary(summary, summaryRef);
  const dirty = form.formState.isDirty;
  const errors = form.formState.errors;
  const pointName = (id: ApprovalPointId): string => t('wsp.approvals.pointName', { point: id });

  async function send(payload: unknown): Promise<void> {
    const outcome = await save.run(payload);
    if (outcome.kind !== 'committed') return;
    form.reset(form.getValues());
    const version = outcome.result?.['version'];
    setSavedVersion(typeof version === 'number' ? version : undefined);
  }

  const submit = form.handleSubmit(
    async (payload) => {
      setSummary([]);
      setSavedVersion(null);
      if (!gate.allowed) return;
      const switchedOff = switchPoints.filter((id) => policy.points[id].enabled && !payload.points[id].enabled);
      if (switchedOff.length > 0) {
        setPendingOff({ points: switchedOff, payload });
        return;
      }
      await send(payload);
    },
    (invalid) => {
      const items: SummaryItem[] = [];
      for (const id of thresholdPoints) {
        if (invalid.points?.[id]?.threshold) items.push({ id: thresholdId(id), label: pointName(id), messageKey: thresholdKey });
      }
      setSummary(items);
    },
  );

  const reasonKey = gate.reasonKey ?? (dirty ? undefined : 'wsp.approvals.noChanges');
  const synced = savedVersion !== null && save.handle.state?.status === 'synced';
  const savedText = savedVersion === undefined ? t('wsp.approvals.savedNoVersion') : t('wsp.approvals.saved', { n: savedVersion ?? 0 });

  return (
    <form
      className="flex max-w-[55rem] flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        void submit(event);
      }}
    >
      <LeaveGuard dirty={dirty && !save.saving} />
      <ErrorSummary items={summary} summaryRef={summaryRef} />
      <ul className="flex flex-col gap-4">
        <LockedRow name={t('wsp.approvals.sodName')} reason={t('wsp.approvals.sodReason')} />
        <LockedRow name={pointName('depositAdjustment')} help={t('wsp.approvals.pointHelp', { point: 'depositAdjustment' })} reason={t('wsp.approvals.alwaysOn')} />
        {switchPoints.map((id) => {
          const thresholdError = errors.points?.[id]?.threshold;
          return (
            <li key={id} className="flex flex-wrap items-center gap-4" data-approval-point={id}>
              <Controller
                control={form.control}
                name={`points.${id}.enabled`}
                render={({ field }) => (
                  <Checkbox
                    checked={field.value}
                    aria-label={t('wsp.approvals.requireLabel', { point: pointName(id) })}
                    onCheckedChange={(next) => {
                      field.onChange(next === true);
                    }}
                  />
                )}
              />
              <div className="flex min-w-48 flex-1 flex-col">
                <span className="text-label">{pointName(id)}</span>
                <span className="text-caption text-muted-foreground">{t('wsp.approvals.pointHelp', { point: id })}</span>
              </div>
              {thresholdPoints.includes(id) ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2">
                    <Label htmlFor={thresholdId(id)} className="sr-only">
                      {t('wsp.approvals.thresholdLabel', { point: pointName(id) })}
                    </Label>
                    <span aria-hidden="true" className="text-body">
                      {t('wsp.approvals.thresholdPrefix')}
                    </span>
                    <Input
                      id={thresholdId(id)}
                      inputMode="decimal"
                      className="w-32"
                      invalid={thresholdError !== undefined}
                      {...(thresholdError === undefined ? {} : { describedBy: errorIdOf(thresholdId(id)) })}
                      {...form.register(`points.${id}.threshold`)}
                    />
                  </div>
                  <FieldError fieldId={thresholdId(id)} messageKey={thresholdError === undefined ? undefined : thresholdKey} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-col gap-2">
        <p className="text-body">{t('wsp.approvals.soloLine')}</p>
        <p className="text-body">{t('wsp.approvals.soloCount', { count: policy.selfApprovedThisMonth })}</p>
        {ownerCount > 1 ? <p className="text-caption text-muted-foreground">{t('wsp.approvals.soloInactive')}</p> : null}
      </div>
      {save.failure === undefined ? null : (
        <p role="alert" className="text-caption text-danger-subtle-foreground">
          {t(save.failure.copyKey)}
        </p>
      )}
      <div role="status" aria-live="polite" className="text-body">
        {synced ? savedText : ''}
      </div>
      <GatedPrimary type="submit" reasonKey={reasonKey} pendingLabel={save.saving ? t('cmd.status.pending.saving') : undefined}>
        {t('wsp.approvals.save')}
      </GatedPrimary>
      <ConfirmDangerous
        open={pendingOff !== undefined}
        onOpenChange={(open) => {
          if (!open) setPendingOff(undefined);
        }}
        onConfirm={() => {
          const next = pendingOff;
          setPendingOff(undefined);
          if (next !== undefined) void send(next.payload);
        }}
        needsConnection={gate.reason === 'needs-connection'}
      >
        <ConfirmDangerous.Title>{t('wsp.approvals.offTitle')}</ConfirmDangerous.Title>
        <ConfirmDangerous.Consequence>{t('wsp.approvals.offConfirm', { point: (pendingOff?.points ?? []).map(pointName).join(', ') })}</ConfirmDangerous.Consequence>
        <ConfirmDangerous.Cancel />
        <ConfirmDangerous.Confirm>{t('wsp.approvals.offConfirmAction')}</ConfirmDangerous.Confirm>
      </ConfirmDangerous>
    </form>
  );
}
