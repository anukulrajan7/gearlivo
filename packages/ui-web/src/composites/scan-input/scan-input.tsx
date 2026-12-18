import { CameraOff, CircleAlert, CircleCheck } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import type { ReactNode, SyntheticEvent } from 'react';
import { Icon } from '../../lib/icon.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';
import { Input } from '../../primitives/input.tsx';
import { Label } from '../../primitives/label.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../primitives/select.tsx';

const LABEL_UNREADABLE: ManualReason = 'label_unreadable';

export type ScanResult =
  | { kind: 'ok'; serial: string }
  | { kind: 'mismatch'; scanned: string; expected: string }
  | { kind: 'notFound' }
  | { kind: 'duplicate'; serial: string };

export type ManualReason = 'label_unreadable';

export interface ScanInputProps {
  onScan: (serial: string, manualReason?: ManualReason) => void;
  result?: ScanResult;
  camera?: 'on' | 'off' | 'denied' | 'none';
  cameraSlot?: ReactNode;
  progress?: { scanned: number; total: number };
  pending?: boolean;
  disabled?: boolean;
  disabledReason?: string;
}

// GP-S12, GP-S14: a USB scanner types into this field like a keyboard, so typing and scanning are one path.
// Entering a serial by hand needs the one reason GP-011 allows. A mismatch is an inline error tied to the field, with the expected serial in words.
export function ScanInput({ onScan, result, camera = 'off', cameraSlot, progress, pending = false, disabled = false, disabledReason }: ScanInputProps) {
  const t = useT();
  const base = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [serial, setSerial] = useState('');
  const [manual, setManual] = useState(false);
  const [reason, setReason] = useState<ManualReason | undefined>(undefined);
  const [reasonMissing, setReasonMissing] = useState(false);
  const blocked = disabled || pending;
  const failed = result !== undefined && result.kind !== 'ok';
  const resultId = `${base}-result`;
  const reasonErrorId = `${base}-reason-error`;
  const disabledId = `${base}-disabled`;

  function submit(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const value = serial.trim();
    if (value === '' || blocked) return;
    if (manual && reason === undefined) {
      setReasonMissing(true);
      return;
    }
    setReasonMissing(false);
    if (manual && reason !== undefined) onScan(value, reason);
    else onScan(value);
    setSerial('');
    inputRef.current?.focus();
  }

  const describedBy = [failed ? resultId : undefined, disabled && disabledReason !== undefined ? disabledId : undefined].filter((id) => id !== undefined).join(' ');
  let message: string | undefined;
  if (result?.kind === 'ok') message = t('gp.handover.scanOk', { unit: result.serial });
  else if (result?.kind === 'mismatch') message = t('gp.handover.scanMismatch', { scanned: result.scanned, expected: result.expected });
  else if (result?.kind === 'notFound') message = t('gp.handover.scanNotFound');
  else if (result?.kind === 'duplicate') message = t('gp.handover.scanDuplicate', { unit: result.serial });

  return (
    <form data-scan-input="" onSubmit={submit} className="flex flex-col gap-2" noValidate>
      {camera === 'on' ? cameraSlot : null}
      {camera === 'denied' || camera === 'none' ? (
        <p className="flex items-center gap-2 text-caption text-muted-foreground">
          <Icon as={CameraOff} size={16} />
          {t(camera === 'denied' ? 'common.scan.cameraDenied' : 'common.scan.noCamera')}
        </p>
      ) : null}
      <Label htmlFor={`${base}-serial`}>{t('gp.counter.scanLabel')}</Label>
      <div className="flex gap-2">
        <Input
          id={`${base}-serial`}
          ref={inputRef}
          value={serial}
          autoComplete="off"
          spellCheck={false}
          data-latin-only
          placeholder={t('gp.counter.scanPlaceholder')}
          disabled={blocked}
          invalid={failed}
          {...(describedBy === '' ? {} : { describedBy })}
          onChange={(event) => { setSerial(event.target.value); }}
        />
        <Button type="submit" disabled={blocked}>
          {t('gp.counter.add')}
        </Button>
      </div>
      {disabled && disabledReason !== undefined ? (
        <p id={disabledId} className="text-caption text-muted-foreground">
          {disabledReason}
        </p>
      ) : null}
      <div role="status" aria-live="polite" className="flex flex-col gap-2 empty:hidden">
        {result?.kind === 'ok' && message !== undefined ? (
          <p className="flex items-center gap-2 text-body">
            <Icon as={CircleCheck} size={16} className="text-success-icon" />
            {message}
          </p>
        ) : null}
        {progress === undefined ? null : <p className="text-caption text-muted-foreground">{t('gp.handover.scanProgress', progress)}</p>}
      </div>
      {failed && message !== undefined ? (
        <p id={resultId} role="alert" className="flex items-center gap-2 text-body text-danger-subtle-foreground">
          <Icon as={CircleAlert} size={16} className="shrink-0 text-danger-icon" />
          {message}
        </p>
      ) : null}
      {manual ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${base}-reason`} requirement="required">
            {t('common.scan.manualReason')}
          </Label>
          <Select
            value={reason ?? ''}
            onValueChange={(next) => {
              if (next === LABEL_UNREADABLE) {
                setReason(next);
                setReasonMissing(false);
              }
            }}
          >
            <SelectTrigger id={`${base}-reason`} aria-invalid={reasonMissing ? true : undefined} aria-describedby={reasonMissing ? reasonErrorId : undefined}>
              <SelectValue placeholder={t('gp.scan.pickReason')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={LABEL_UNREADABLE}>{t('gp.handover.manualReason')}</SelectItem>
            </SelectContent>
          </Select>
          {reasonMissing ? (
            <p id={reasonErrorId} role="alert" className="text-caption text-danger-subtle-foreground">
              {t('common.scan.manualReasonRequired')}
            </p>
          ) : null}
        </div>
      ) : null}
      <div>
        <Button
          type="button"
          variant="link"
          size="sm"
          aria-pressed={manual}
          onClick={() => {
            setManual(!manual);
            setReasonMissing(false);
          }}
        >
          {t('gp.handover.manual')}
        </Button>
      </div>
    </form>
  );
}
