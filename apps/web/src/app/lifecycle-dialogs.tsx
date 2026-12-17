import type { AssetDetail } from '@gearlivo/sdk';
import { Button, ConfirmDangerous, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, cn, useT } from '@gearlivo/ui-web';
import { useState } from 'react';
import type { ComponentProps } from 'react';
import { custodyNounKey } from './custody.ts';
import type { Action } from './use-action.ts';
import type { CommandGate } from './use-command-gate.ts';
import { GatedPrimary } from './gated-primary.tsx';

const reasonKeys: Readonly<Record<string, string>> = {
  end_of_life: 'cat.retire.reasonEndOfLife',
  sold: 'cat.retire.reasonSold',
  written_off: 'cat.retire.reasonWrittenOff',
  unrepairable: 'cat.retire.reasonUnrepairable',
};

export function retireReasonKey(reason: string | null): string {
  return (reason === null ? undefined : reasonKeys[reason]) ?? 'common.state.unknown';
}

const noteHelpId = 'lost-note-help';
export const minLostNote = 10;
export const maxLostNote = 500;

function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      className={cn(
        'min-h-24 w-full rounded-sm border border-input bg-card px-2 py-2 text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:border-danger-border',
        className,
      )}
      {...props}
    />
  );
}

interface DialogProps {
  readonly asset: AssetDetail;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly action: Action;
  readonly gate: CommandGate;
  readonly onCommitted: () => void;
}

function Failure({ action }: { readonly action: Action }) {
  const t = useT();
  return action.failure === undefined ? null : (
    <p role="alert" className="w-full text-caption text-danger-subtle-foreground">
      {t(action.failure.copyKey)}
    </p>
  );
}

// CAT-044, CAT-S08: initial focus is Cancel (Radix AlertDialog), the confirm is named for the action, and offline the confirm says "Needs connection".
export function RetireDialog({ asset, open, onOpenChange, action, gate, onCommitted, reasons }: DialogProps & { readonly reasons: readonly string[] }) {
  const t = useT();
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const reason = chosen !== undefined && reasons.includes(chosen) ? chosen : reasons[0];

  function change(next: boolean): void {
    if (!next) action.clear();
    onOpenChange(next);
  }

  async function confirm(): Promise<void> {
    if (!gate.allowed || reason === undefined) return;
    const outcome = await action.run({ asset_id: asset.id, row_version: asset.rowVersion, reason });
    if (outcome.kind === 'committed') {
      onCommitted();
      change(false);
    }
  }

  return (
    <ConfirmDangerous open={open} onOpenChange={change} onConfirm={() => void confirm()} needsConnection={gate.reason === 'needs-connection'}>
      <ConfirmDangerous.Title>{t('cat.retire.action')}</ConfirmDangerous.Title>
      <ConfirmDangerous.Consequence>{t('cat.retire.confirm', { assetId: asset.businessId })}</ConfirmDangerous.Consequence>
      <div className="flex w-full flex-col gap-2">
        <Label htmlFor="retire-reason">{t('cat.retire.reason')}</Label>
        <Select value={reason ?? ''} onValueChange={setChosen}>
          <SelectTrigger id="retire-reason">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {reasons.map((value) => (
              <SelectItem key={value} value={value}>
                {t(retireReasonKey(value))}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Failure action={action} />
      <ConfirmDangerous.Cancel>{t('common.action.cancel')}</ConfirmDangerous.Cancel>
      <ConfirmDangerous.Confirm aria-busy={action.saving ? true : undefined} {...(gate.allowed ? {} : { 'aria-disabled': true })}>
        {action.saving ? t('cmd.status.pending.saving') : t('cat.retire.action')}
      </ConfirmDangerous.Confirm>
    </ConfirmDangerous>
  );
}

// CAT-022: a note is required whenever the unit is not at a stock location; when one is given it must be 10 to 500 characters.
export function LostDialog({ asset, open, onOpenChange, action, gate, onCommitted }: DialogProps) {
  const t = useT();
  const [note, setNote] = useState('');
  const atStock = asset.custodian.type === 'stock_location';
  const trimmed = note.trim();
  const length = Array.from(trimmed).length;
  const noteInvalid = (!atStock || length > 0) && (length < minLostNote || length > maxLostNote);
  const whoKey = custodyNounKey(asset.custodian.type);

  function change(next: boolean): void {
    if (!next) {
      action.clear();
      setNote('');
    }
    onOpenChange(next);
  }

  async function confirm(): Promise<void> {
    if (!gate.allowed || noteInvalid) return;
    const outcome = await action.run({ asset_id: asset.id, row_version: asset.rowVersion, ...(length > 0 ? { note: trimmed } : {}) });
    if (outcome.kind === 'committed') {
      onCommitted();
      change(false);
    }
  }

  return (
    <ConfirmDangerous open={open} onOpenChange={change} onConfirm={() => void confirm()} needsConnection={gate.reason === 'needs-connection'}>
      <ConfirmDangerous.Title>{t('cat.lost.action')}</ConfirmDangerous.Title>
      <ConfirmDangerous.Consequence>
        {atStock ? t('cat.lost.confirmStock', { assetId: asset.businessId }) : t('cat.lost.confirmOut', { assetId: asset.businessId, who: whoKey === undefined ? '' : t(whoKey) })}
      </ConfirmDangerous.Consequence>
      <div className="flex w-full flex-col gap-2">
        <Label htmlFor="lost-note" {...(atStock ? { requirement: 'optional' as const } : { requirement: 'required' as const })}>
          {t('cat.lost.note')}
        </Label>
        <Textarea
          id="lost-note"
          value={note}
          maxLength={maxLostNote}
          aria-invalid={length > 0 && noteInvalid ? true : undefined}
          aria-describedby={noteHelpId}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
        <p id={noteHelpId} className="text-caption text-muted-foreground">
          {length > 0 && length < minLostNote ? t('cat.lost.noteShort') : t('cat.lost.noteHelp')}
        </p>
      </div>
      <Failure action={action} />
      <ConfirmDangerous.Cancel>{t('common.action.cancel')}</ConfirmDangerous.Cancel>
      <ConfirmDangerous.Confirm aria-busy={action.saving ? true : undefined} {...(noteInvalid || !gate.allowed ? { 'aria-disabled': true } : {})}>
        {action.saving ? t('cmd.status.pending.saving') : t('cat.lost.action')}
      </ConfirmDangerous.Confirm>
    </ConfirmDangerous>
  );
}

// CAT-S08: marking found is a plain confirm. It names where the unit goes, so nobody is surprised by "In inspection".
export function FoundDialog({ asset, open, onOpenChange, action, gate, onCommitted }: DialogProps) {
  const t = useT();
  const whoKey = custodyNounKey(asset.custodian.type);

  function change(next: boolean): void {
    if (!next) action.clear();
    onOpenChange(next);
  }

  async function confirm(): Promise<void> {
    if (!gate.allowed) return;
    const outcome = await action.run({ asset_id: asset.id, row_version: asset.rowVersion });
    if (outcome.kind === 'committed') {
      onCommitted();
      change(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cat.found.action')}</DialogTitle>
          <DialogDescription>
            {asset.foundTarget === 'out' ? t('cat.found.toOut', { assetId: asset.businessId, who: whoKey === undefined ? '' : t(whoKey) }) : t('cat.found.toInspection', { assetId: asset.businessId })}
          </DialogDescription>
        </DialogHeader>
        <Failure action={action} />
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => {
              change(false);
            }}
          >
            {t('common.action.cancel')}
          </Button>
          <GatedPrimaryButton gate={gate} saving={action.saving} onConfirm={() => void confirm()}>
            {t('cat.found.action')}
          </GatedPrimaryButton>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function GatedPrimaryButton({ gate, saving, onConfirm, children }: { readonly gate: CommandGate; readonly saving: boolean; readonly onConfirm: () => void; readonly children: string }) {
  const t = useT();
  return (
    <GatedPrimary reasonKey={gate.reasonKey} pendingLabel={saving ? t('cmd.status.pending.saving') : undefined} onClick={onConfirm}>
      {children}
    </GatedPrimary>
  );
}
