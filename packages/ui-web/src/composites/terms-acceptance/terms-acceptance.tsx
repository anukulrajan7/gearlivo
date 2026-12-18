import { CircleCheck } from 'lucide-react';
import { useId } from 'react';
import { Icon } from '../../lib/icon.tsx';
import { StateGate } from '../../lib/state-gate.tsx';
import type { ViewState } from '../../lib/state-gate.tsx';
import { useUi } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';
import { Card } from '../../primitives/card.tsx';
import { Checkbox } from '../../primitives/checkbox.tsx';
import { Input } from '../../primitives/input.tsx';
import { Label } from '../../primitives/label.tsx';
import { DisabledReason } from '../disabled-reason/disabled-reason.tsx';

export interface TermsUnit {
  id: string;
  model: string;
  serial: string;
  accessories?: readonly string[];
}

export interface TermsAcceptanceProps {
  version: string;
  termsHref?: string;
  accepted?: boolean;
  onAcceptedChange?: (accepted: boolean) => void;
  units: readonly TermsUnit[];
  name: string;
  onNameChange: (name: string) => void;
  nameError?: boolean;
  onConfirm: () => void;
  status?: 'ready' | 'pending' | 'done' | 'invalid';
  offline?: boolean;
  viewState?: ViewState;
  onRetry?: () => void;
}

// GP-S10: one card per link page. The terms version is always on screen. Confirm stays focusable while it is disabled, and says why in text (DS-028).
export function TermsAcceptance({ version, termsHref, accepted = false, onAcceptedChange, units, name, onNameChange, nameError = false, onConfirm, status = 'ready', offline = false, viewState = 'ready', onRetry }: TermsAcceptanceProps) {
  const { t, locale } = useUi();
  const base = useId();
  const list = new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' });
  if (status === 'invalid') {
    return (
      <Card data-terms-acceptance="" data-status="invalid">
        <p role="alert" className="text-body">
          {t('gp.ack.invalid')}
        </p>
      </Card>
    );
  }
  if (status === 'done') {
    return (
      <Card data-terms-acceptance="" data-status="done">
        <p role="status" className="flex items-center gap-2 text-body">
          <Icon as={CircleCheck} size={20} className="text-success-icon" />
          {t('gp.ack.done')}
        </p>
      </Card>
    );
  }
  const reason = offline ? t('common.offline.needsConnection') : name.trim() === '' ? t('gp.ack.nameRequired') : onAcceptedChange !== undefined && !accepted ? t('gp.ack.acceptRequired') : undefined;
  return (
    <StateGate state={viewState} shape="card" rows={1} onRetry={onRetry}>
      <Card data-terms-acceptance="" data-status={status}>
        <h2 className="text-title-card">{t('gp.ack.title')}</h2>
        <ul className="flex flex-col gap-2">
          {units.map((unit) => (
            <li key={unit.id} className="flex flex-col gap-2 rounded-sm border border-border p-2">
              <p className="text-label">{t('gp.ack.device', { model: unit.model })}</p>
              <p data-latin-only className="font-mono text-mono-sm text-muted-foreground">
                {t('gp.ack.serial', { serial: unit.serial })}
              </p>
              {unit.accessories === undefined || unit.accessories.length === 0 ? null : <p className="text-body">{t('gp.ack.accessories', { items: list.format(unit.accessories) })}</p>}
            </li>
          ))}
        </ul>
        <p className="flex flex-wrap items-center gap-2 text-body">
          <span>{t('gp.ack.terms', { version })}</span>
          {termsHref === undefined ? null : (
            <a href={termsHref} target="_blank" rel="noreferrer" className="text-link underline">
              {t('gp.ack.readTerms')}
            </a>
          )}
        </p>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${base}-name`}>{t('gp.ack.name')}</Label>
          <Input
            id={`${base}-name`}
            value={name}
            autoComplete="name"
            invalid={nameError}
            {...(nameError ? { describedBy: `${base}-error` } : {})}
            onChange={(event) => { onNameChange(event.target.value); }}
          />
          {nameError ? (
            <p id={`${base}-error`} role="alert" className="text-caption text-danger-subtle-foreground">
              {t('gp.ack.nameRequired')}
            </p>
          ) : null}
        </div>
        {onAcceptedChange === undefined ? null : (
          <div className="flex items-start gap-2">
            <Checkbox id={`${base}-accept`} checked={accepted} onCheckedChange={(next) => { onAcceptedChange(next === true); }} />
            <Label htmlFor={`${base}-accept`}>{t('gp.ack.acceptTerms', { version })}</Label>
          </div>
        )}
        <p className="text-body text-muted-foreground">{t('gp.ack.statement')}</p>
        <DisabledReason disabled={reason !== undefined || status === 'pending'}>
          <DisabledReason.Target>
            <Button size="lg" onClick={onConfirm}>
              {t(status === 'pending' ? 'gp.ack.pending' : 'gp.ack.confirm')}
            </Button>
          </DisabledReason.Target>
          <DisabledReason.Text>{reason ?? t('gp.ack.pending')}</DisabledReason.Text>
        </DisabledReason>
      </Card>
    </StateGate>
  );
}
