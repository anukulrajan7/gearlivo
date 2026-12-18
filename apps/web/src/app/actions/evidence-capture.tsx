import { evidenceStepOf } from '@gearlivo/sdk';
import type { ActionDetail } from '@gearlivo/sdk';
import { useCan, useEvidenceUpload, useSyncStatus } from '@gearlivo/sdk/react';
import { Button, EvidenceGrid, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT } from '@gearlivo/ui-web';
import type { EvidenceItem } from '@gearlivo/ui-web';
import { useRef, useState } from 'react';

const whole = '__whole';
const accept = 'image/jpeg,image/png,image/webp,image/heic';

const outcomeKeys: Readonly<Record<string, string>> = {
  uploaded: 'sa.evidence.uploaded',
  'unsupported-type': 'sa.evidence.wrongType',
  'too-large': 'sa.evidence.tooLarge',
  'needs-connection': 'cmd.disabled.needsConnection',
  failed: 'sa.evidence.failed',
};

// SA-S08: photos for the action's step by file upload (EVD-004, EVD-005, EVD-009). Online-only; only `stored` photos count (EVD-016).
export function EvidenceCapture({ action, assigned }: { readonly action: ActionDetail; readonly assigned: boolean }) {
  const t = useT();
  const uploader = useEvidenceUpload();
  const canCapture = useCan('evidence.capture', assigned ? { satisfied: ['assigned'] } : undefined);
  const online = useSyncStatus().input.connected;
  const input = useRef<HTMLInputElement>(null);
  const [line, setLine] = useState(whole);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | undefined>(undefined);
  const step = evidenceStepOf[action.type];
  const lines = action.lines.filter((entry) => !entry.removed);
  const items: EvidenceItem[] = action.evidence.map((item, index) => ({ id: item.id, alt: t('sa.evidence.photo', { n: index + 1 }), status: item.status }));
  const required = action.type === 'DELIVER' ? lines.length : undefined;
  const open = action.state === 'executing' || action.state === 'blocked' || action.state === 'assigned';

  async function send(file: File | undefined): Promise<void> {
    if (file === undefined || step === undefined) return;
    setBusy(true);
    setMessage(undefined);
    const chosen = line === whole ? undefined : lines.find((entry) => entry.id === line);
    try {
      // The type check is on the declared MIME type only; the server sniffs the stored bytes (EVD-009).
      const outcome = await uploader.upload(file, { step, actionId: action.id, rentalId: chosen === undefined ? undefined : (action.rentalId ?? undefined), rentalLineId: chosen?.rentalLineId });
      setMessage(outcome.kind === 'rejected' ? 'cmd.error.unknown' : (outcomeKeys[outcome.kind] ?? 'sa.evidence.failed'));
    } catch {
      setMessage('sa.evidence.failed');
    } finally {
      setBusy(false);
      if (input.current !== null) input.current.value = '';
    }
  }

  const reason = !canCapture ? t('common.disabled.noPermission') : !online ? t('cmd.disabled.needsConnection') : undefined;
  return (
    <div className="flex flex-col gap-4">
      <EvidenceGrid items={items} {...(required === undefined ? {} : { required })} />
      {open && canCapture ? (
        <div className="flex flex-wrap items-end gap-4">
          {lines.length > 0 && action.type !== 'INSPECT' ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="evidence-line">{t('sa.evidence.line')}</Label>
              <Select value={line} onValueChange={setLine}>
                <SelectTrigger id="evidence-line" className="w-64">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={whole}>{t('sa.evidence.wholeAction')}</SelectItem>
                  {lines.map((entry) => (
                    <SelectItem key={entry.id} value={entry.id}>
                      {[entry.businessId, entry.modelName].filter((part) => part !== null).join(' ') || entry.rentalLineId}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
          <input
            ref={input}
            id="evidence-file"
            type="file"
            accept={accept}
            className="sr-only"
            tabIndex={-1}
            aria-label={t('sa.evidence.add')}
            onChange={(event) => {
              void send(event.target.files?.[0]);
            }}
          />
          <Button
            type="button"
            variant="outline"
            aria-disabled={reason !== undefined || busy ? true : undefined}
            onClick={() => {
              if (reason === undefined && !busy) input.current?.click();
            }}
          >
            {busy ? t('sa.evidence.uploading') : t('sa.evidence.add')}
          </Button>
          {reason === undefined ? null : <p className="text-caption text-muted-foreground">{reason}</p>}
        </div>
      ) : null}
      <p role="status" aria-live="polite" className="text-caption text-muted-foreground">
        {message === undefined ? '' : t(message)}
      </p>
    </div>
  );
}
