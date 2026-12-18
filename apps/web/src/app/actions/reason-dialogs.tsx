import { actionBlockSchema, actionCancelSchema, actionUnblockSchema } from '@gearlivo/contracts';
import { ConfirmDangerous, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from '@gearlivo/ui-web';
import { useState } from 'react';
import { useAction } from '../use-action.ts';
import { useActionGate } from './use-action-gate.ts';
import { blockedBadgeValue } from './labels.ts';

interface ReasonProps {
  readonly actionId: string;
  readonly rowVersion: number;
  readonly assigned: boolean;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onDone: () => void;
}

const blockConfirm = 'sa.reason.blockConfirm';
const unblockConfirm = 'sa.reason.unblockConfirm';
const cancelConfirm = 'sa.reason.cancelConfirm';
const blockReasons = ['awaiting_stock', 'awaiting_vendor', 'awaiting_customer', 'awaiting_parts'] as const;
const cancelReasons = ['withdrawn', 'no_longer_needed', 'customer_changed_mind'] as const;

function camel(value: string): string {
  return blockedBadgeValue(value);
}

// SA-S07: one dialog shape for block, unblock and cancel. Online-only (SA-S02 offline column); the confirm says "Needs connection" while offline.
function ReasonDialog<T extends string>({
  props,
  type,
  permission,
  reasons,
  reasonKey,
  titleKey,
  bodyKey,
  confirmKey,
  withReason,
}: {
  readonly props: ReasonProps;
  readonly type: 'action.block' | 'action.cancel' | 'action.unblock';
  readonly permission: 'action.block' | 'action.cancel' | 'action.unblock';
  readonly reasons: readonly T[];
  readonly reasonKey: (reason: T) => string;
  readonly titleKey: string;
  readonly bodyKey: string;
  readonly confirmKey: string;
  readonly withReason: boolean;
}) {
  const t = useT();
  const command = useAction(type);
  const gate = useActionGate(command.handle, permission, props.assigned);
  const [reason, setReason] = useState<T | undefined>(undefined);
  const [missing, setMissing] = useState(false);

  function change(next: boolean): void {
    if (!next) {
      command.clear();
      setMissing(false);
      setReason(undefined);
    }
    props.onOpenChange(next);
  }

  async function confirm(): Promise<void> {
    if (!gate.allowed) return;
    if (withReason && reason === undefined) {
      setMissing(true);
      return;
    }
    const base = { action_id: props.actionId, expected_version: props.rowVersion };
    const parsed =
      type === 'action.block' ? actionBlockSchema.safeParse({ ...base, reason }) : type === 'action.cancel' ? actionCancelSchema.safeParse({ ...base, reason }) : actionUnblockSchema.safeParse(base);
    if (!parsed.success) {
      setMissing(true);
      return;
    }
    const outcome = await command.run(parsed.data);
    if (outcome.kind === 'committed') {
      props.onDone();
      change(false);
    }
  }

  return (
    <ConfirmDangerous open={props.open} onOpenChange={change} onConfirm={() => void confirm()} needsConnection={gate.reason === 'needs-connection'}>
      <ConfirmDangerous.Title>{t(titleKey)}</ConfirmDangerous.Title>
      <ConfirmDangerous.Consequence>{t(bodyKey)}</ConfirmDangerous.Consequence>
      {withReason ? (
        <div className="flex w-full flex-col gap-2 text-left">
          <Label htmlFor={`${type}-reason`} requirement="required">
            {t('sa.reason.blockReason')}
          </Label>
          <Select
            value={reason ?? ''}
            onValueChange={(next) => {
              setReason(reasons.find((entry) => entry === next));
              setMissing(false);
            }}
          >
            <SelectTrigger id={`${type}-reason`} aria-invalid={missing ? true : undefined}>
              <SelectValue placeholder={t('sa.reason.pick')} />
            </SelectTrigger>
            <SelectContent>
              {reasons.map((entry) => (
                <SelectItem key={entry} value={entry}>
                  {t(reasonKey(entry))}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {missing ? (
            <p role="alert" className="text-caption text-danger-subtle-foreground">
              {t('sa.reason.required')}
            </p>
          ) : null}
        </div>
      ) : null}
      {command.failure === undefined ? null : (
        <p role="alert" className="w-full text-caption text-danger-subtle-foreground">
          {t(command.failure.copyKey)}
        </p>
      )}
      <ConfirmDangerous.Cancel>{t('common.action.cancel')}</ConfirmDangerous.Cancel>
      <ConfirmDangerous.Confirm aria-busy={command.saving ? true : undefined}>{command.saving ? t('cmd.status.pending.saving') : t(confirmKey)}</ConfirmDangerous.Confirm>
    </ConfirmDangerous>
  );
}

export function BlockDialog(props: ReasonProps) {
  return (
    <ReasonDialog
      props={props}
      type="action.block"
      permission="action.block"
      reasons={blockReasons}
      reasonKey={(reason) => `sa.blocked.${camel(reason)}`}
      titleKey="sa.reason.blockTitle"
      bodyKey="sa.reason.blockConsequence"
      confirmKey={blockConfirm}
      withReason
    />
  );
}

export function UnblockDialog(props: ReasonProps) {
  return (
    <ReasonDialog props={props} type="action.unblock" permission="action.unblock" reasons={[] as readonly string[]} reasonKey={(reason) => reason} titleKey="sa.reason.unblockTitle" bodyKey="sa.reason.unblockBody" confirmKey={unblockConfirm} withReason={false} />
  );
}

export function CancelDialog(props: ReasonProps) {
  return (
    <ReasonDialog
      props={props}
      type="action.cancel"
      permission="action.cancel"
      reasons={cancelReasons}
      reasonKey={(reason) => `sa.cancel.${camel(reason)}`}
      titleKey="sa.reason.cancelTitle"
      bodyKey="sa.reason.cancelBody"
      confirmKey={cancelConfirm}
      withReason
    />
  );
}
