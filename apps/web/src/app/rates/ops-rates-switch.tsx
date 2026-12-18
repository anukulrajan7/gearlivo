import { Checkbox, Label, useT } from '@gearlivo/ui-web';
import { useEffect, useState } from 'react';
import { useAction } from '../use-action.ts';
import { useCommandGate } from '../use-command-gate.ts';

const ids = { hint: 'ops-rates-hint', status: 'ops-rates-status' } as const;

// RF-065, WSP-064: the owner's "Operations can set rates" switch. It sends org.settings.update and applies at the next permission check (WSP-065).
export function OpsRatesSwitch({ on }: { readonly on: boolean }) {
  const t = useT();
  const save = useAction('org.settings.update');
  const gate = useCommandGate(save.handle, 'org.settings.manage');
  const [override, setOverride] = useState<boolean | undefined>(undefined);
  const [saved, setSaved] = useState(false);
  const shown = override ?? on;

  useEffect(() => {
    if (override === on) setOverride(undefined);
  }, [on, override]);

  async function change(next: boolean): Promise<void> {
    if (!gate.allowed) return;
    setSaved(false);
    const outcome = await save.run({ operationsCanSetRates: next });
    if (outcome.kind !== 'committed') return;
    setOverride(next);
    setSaved(true);
  }

  return (
    <div className="flex max-w-read flex-col gap-2" data-ops-rates="">
      <div className="flex items-center gap-2">
        <Checkbox
          id="ops-rates"
          role="switch"
          checked={shown}
          disabled={!gate.allowed || save.pending}
          aria-describedby={`${ids.hint} ${ids.status}`}
          onCheckedChange={(checked) => {
            void change(checked === true);
          }}
        />
        <Label htmlFor="ops-rates">{t('wsp.settings.opsRates.label')}</Label>
      </div>
      <p id={ids.hint} className="text-caption text-muted-foreground">
        {t('wsp.settings.opsRates.hint')}
      </p>
      <p id={ids.status} role="status" aria-live="polite" className="text-body">
        {t('wsp.settings.opsRates.status', { on: String(shown) })}
        {saved ? ` ${t('wsp.settings.saved')}` : ''}
      </p>
      {gate.reasonKey === undefined || gate.reason === 'permission' ? null : <p className="text-caption text-muted-foreground">{t(gate.reasonKey)}</p>}
      {save.failure === undefined ? null : (
        <p role="alert" className="text-caption text-danger-subtle-foreground">
          {t(save.failure.copyKey)}
        </p>
      )}
    </div>
  );
}
