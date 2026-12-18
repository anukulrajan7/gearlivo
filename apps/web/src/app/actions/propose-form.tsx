import { actionProposeSchema } from '@gearlivo/contracts';
import { assetDetailQuery, selectAssetDetail } from '@gearlivo/sdk';
import { useAction as useActionDetail, useAssignableMembers, useQuery, useRental } from '@gearlivo/sdk/react';
import { Button, Input, Label, LoadingSkeleton, RadioGroup, RadioGroupItem, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT, useUi } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { FieldError, errorIdOf } from '../form-field.tsx';
import { useAction } from '../use-action.ts';
import { useActionGate } from './use-action-gate.ts';
import { typeWord } from './labels.ts';
import { zonedLocalToIso } from './zoned-time.ts';

const inspectReasons = ['post_return', 'post_repair', 'fault_check', 'periodic'] as const;
const noOne = '__none';
const formId = 'propose';
const syncWaitMs = 8000;
const unitlessStates = new Set(['retired', 'lost', 'out']);

export interface ProposeFormProps {
  readonly assetId?: string | undefined;
  readonly rentalId?: string | undefined;
  readonly initialType?: string | undefined;
  readonly onCreated: (actionId: string) => void;
  readonly onCancel?: (() => void) | undefined;
}

function useTargets(assetId: string | undefined, rentalId: string | undefined) {
  const asset = useQuery(assetDetailQuery(assetId ?? ''), selectAssetDetail);
  const rental = useRental(rentalId ?? '');
  return { asset: assetId === undefined ? undefined : asset, rental: rentalId === undefined ? undefined : rental };
}

// SA-S03: the target is preset and read-only; the type picker lists only types the target can take (SA-017); the server decides (SA-023), so the preview is the sure one for the four enabled types.
export function ProposeForm({ assetId, rentalId, initialType, onCreated, onCancel }: ProposeFormProps) {
  const t = useT();
  const { orgTimeZone } = useUi();
  const propose = useAction('action.propose');
  const gate = useActionGate(propose.handle, 'action.propose');
  const targets = useTargets(assetId, rentalId);
  const rentalLines = targets.rental?.data?.lines ?? [];
  const unit = targets.asset?.data;
  const types = useMemo(() => {
    if (unit !== undefined) return unitlessStates.has(unit.state) ? [] : ['INSPECT'];
    const wanted: Readonly<Record<string, string>> = { DELIVER: 'reserved', COLLECT: 'out', RETURN: 'out' };
    return Object.entries(wanted)
      .filter(([, status]) => rentalLines.some((line) => line.status === status))
      .map(([type]) => type);
  }, [unit, rentalLines]);
  const [chosenType, setChosenType] = useState<string | undefined>(initialType);
  const type = chosenType !== undefined && types.includes(chosenType) ? chosenType : types[0];
  const lineStatus = type === 'DELIVER' ? 'reserved' : 'out';
  const eligibleLines = type === undefined || type === 'INSPECT' ? [] : rentalLines.filter((line) => line.status === lineStatus);
  const [picked, setPicked] = useState<readonly string[] | undefined>(undefined);
  const selectedLines = (picked ?? eligibleLines.map((line) => line.id)).filter((id) => eligibleLines.some((line) => line.id === id));
  const [reason, setReason] = useState<string | undefined>(undefined);
  const [assignee, setAssignee] = useState(noOne);
  const [due, setDue] = useState('');
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const members = useAssignableMembers(type ?? '');
  const [created, setCreated] = useState<string | undefined>(undefined);
  const arrived = useActionDetail(created ?? '').data !== undefined;
  // The row reaches the replica before the detail opens, so the detail never reads "not available" for a record that was just made (CMD-014).
  useEffect(() => {
    if (created !== undefined && arrived) onCreated(created);
  }, [created, arrived, onCreated]);
  const [syncing, setSyncing] = useState(false);
  useEffect(() => {
    if (created === undefined || arrived) return undefined;
    const timer = setTimeout(() => {
      setSyncing(true);
    }, syncWaitMs);
    return () => {
      clearTimeout(timer);
    };
  }, [created, arrived]);

  if ((targets.asset?.loading ?? false) || (targets.rental?.loading ?? false)) return <LoadingSkeleton shape="line" count={3} />;
  if (assetId === undefined && rentalId === undefined) return <p className="text-body text-muted-foreground">{t('sa.propose.noTarget')}</p>;

  async function submit(): Promise<void> {
    if (!gate.allowed || type === undefined) return;
    const dueAt = due === '' ? undefined : zonedLocalToIso(due, orgTimeZone);
    const hasAssignee = assignee !== noOne;
    const missing =
      hasAssignee && dueAt === undefined
        ? 'sa.propose.dueNeeded'
        : !hasAssignee && dueAt !== undefined
          ? 'sa.propose.assigneeNeeded'
          : type === 'INSPECT' && reason === undefined
            ? 'sa.propose.reasonNeeded'
            : type !== 'INSPECT' && selectedLines.length === 0
              ? 'sa.eligibility.noLines'
              : undefined;
    if (missing !== undefined) {
      setProblem(missing);
      return;
    }
    const parsed = actionProposeSchema.safeParse({
      type,
      ...(type === 'INSPECT' ? { asset_id: assetId, reason_code: reason } : { rental_id: rentalId, rental_line_ids: selectedLines }),
      ...(hasAssignee && dueAt !== undefined ? { assignee_id: assignee, due_at: dueAt } : {}),
    });
    if (!parsed.success) {
      setProblem('sa.error.targetIneligible');
      return;
    }
    setProblem(undefined);
    const outcome = await propose.run(parsed.data);
    if (outcome.kind === 'committed') {
      const id = outcome.result?.['action_id'];
      if (typeof id === 'string') setCreated(id);
    }
  }

  const failure = propose.failure;
  const code = failure?.problem?.code;
  const existing = code === 'DUPLICATE_OPEN_ACTION' && /^[0-9a-f-]{36}$/.test(failure?.problem?.detail ?? '') ? failure?.problem?.detail : undefined;
  const failureKey = code === 'DUPLICATE_OPEN_ACTION' ? 'sa.error.duplicateOpen' : code === 'ACTION_TARGET_INELIGIBLE' ? 'sa.error.targetIneligible' : code === 'ACTION_TYPE_DISABLED' ? 'sa.error.typeDisabled' : failure?.copyKey;
  const targetLabel = unit === undefined ? t('sa.target.rental', { count: rentalLines.length }) : t('sa.target.asset', { id: unit.businessId });

  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <p className="text-body">
        <span className="text-muted-foreground">{t('sa.propose.target')}</span> <strong>{targetLabel}</strong>
      </p>
      {type === undefined ? (
        <p role="status" className="text-body text-muted-foreground">
          {t('sa.propose.noTypes')}
        </p>
      ) : (
        <>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-label">{t('sa.propose.type')}</legend>
            <RadioGroup value={type} onValueChange={setChosenType}>
              {types.map((entry) => (
                <div key={entry} className="flex items-start gap-2">
                  <RadioGroupItem id={`propose-type-${entry}`} value={entry} />
                  <Label htmlFor={`propose-type-${entry}`} className="flex flex-col">
                    <span>{typeWord(t, entry)}</span>
                    <span className="text-caption text-muted-foreground">{t(`sa.propose.desc.${entry}`)}</span>
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </fieldset>
          {type === 'INSPECT' ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="propose-reason" requirement="required">
                {t('sa.propose.reason')}
              </Label>
              <Select value={reason ?? ''} onValueChange={setReason}>
                <SelectTrigger id="propose-reason" className="w-64">
                  <SelectValue placeholder={t('sa.propose.reasonPick')} />
                </SelectTrigger>
                <SelectContent>
                  {inspectReasons.map((entry) => (
                    <SelectItem key={entry} value={entry}>
                      {t(`sa.propose.reason.${entry}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-label">{t('sa.propose.lines')}</legend>
              {eligibleLines.map((line) => (
                <label key={line.id} className="flex items-center gap-2 text-body">
                  <input
                    type="checkbox"
                    checked={selectedLines.includes(line.id)}
                    onChange={(event) => {
                      setPicked(event.target.checked ? [...selectedLines, line.id] : selectedLines.filter((id) => id !== line.id));
                    }}
                  />
                  {t('sa.propose.unitLine', { id: line.businessId ?? '', model: line.modelName ?? '' })}
                </label>
              ))}
            </fieldset>
          )}
          <div className="flex flex-col gap-2">
            <Label htmlFor="propose-assignee">{t('sa.propose.assigneeLabel')}</Label>
            <Select value={assignee} onValueChange={setAssignee}>
              <SelectTrigger id="propose-assignee" className="w-64">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={noOne}>{t('sa.propose.assigneeNone')}</SelectItem>
                {members.data.map((member) => (
                  <SelectItem key={member.userId} value={member.userId}>
                    {member.name} · {t('sa.assign.openCount', { count: member.openCount })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="propose-due">{t('sa.propose.due')}</Label>
            <Input
              id="propose-due"
              type="datetime-local"
              value={due}
              className="w-64"
              onChange={(event) => {
                setDue(event.target.value);
              }}
            />
          </div>
          <p className="text-caption text-muted-foreground">{t('sa.propose.preview.approved')}</p>
        </>
      )}
      <FieldError fieldId={formId} messageKey={problem} />
      {failureKey === undefined ? null : (
        <p id={errorIdOf('propose-failure')} role="alert" className="text-caption text-danger-subtle-foreground">
          {t(failureKey, { type: type === undefined ? '' : typeWord(t, type), reason: '' })}{' '}
          {existing === undefined ? null : (
            <Link to="/actions/$actionId" params={{ actionId: existing }} className="underline">
              {t('sa.propose.openExisting')}
            </Link>
          )}
        </p>
      )}
      {syncing ? (
        <p role="status" className="text-caption text-muted-foreground">
          {t('sa.propose.syncing')}{' '}
          <Link to="/actions" className="underline">
            {t('sa.propose.openList')}
          </Link>
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" aria-disabled={gate.allowed && type !== undefined ? undefined : true} aria-busy={propose.saving && !syncing ? true : undefined}>
          {propose.saving && !syncing ? t('cmd.status.pending.saving') : t('sa.propose.create')}
        </Button>
        {onCancel === undefined ? null : (
          <Button type="button" variant="outline" onClick={onCancel}>
            {t('common.action.cancel')}
          </Button>
        )}
        {gate.reasonKey === undefined ? null : <span className="text-caption text-muted-foreground">{t(gate.reasonKey)}</span>}
      </div>
    </form>
  );
}
