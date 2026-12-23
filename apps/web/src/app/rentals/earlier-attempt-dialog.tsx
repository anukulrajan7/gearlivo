import type { ChargePropose, PaymentRecord } from '@gearlivo/contracts';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, useT } from '@gearlivo/ui-web';
import type { Failure } from '../errors.ts';
import { useOrgDateText } from '../org-date.ts';
import { focusOnClose } from '../return-focus.ts';
import type { MoneyAttempt } from '../use-money-action.ts';
import { rentalLabel } from './labels.ts';
import { useMoneyText } from './money-text.ts';

export type EarlierAttempt = { readonly type: 'payment'; readonly attempt: MoneyAttempt<PaymentRecord> } | { readonly type: 'charge'; readonly attempt: MoneyAttempt<ChargePropose> };

interface EarlierAttemptDialogProps {
  readonly earlier: EarlierAttempt;
  readonly pending: boolean;
  readonly failure: Failure | undefined;
  readonly onClose: () => void;
  readonly onRepeat: () => void;
  readonly onNew: () => void;
  readonly returnFocus: () => HTMLElement | null;
}

// RF-052: only the user knows whether the next entry is the one that got no answer or another one like it (two equal cash payments look the same).
export function EarlierAttemptDialog({ earlier, pending, failure, onClose, onRepeat, onNew, returnFocus }: EarlierAttemptDialogProps) {
  const t = useT();
  const money = useMoneyText();
  const dateText = useOrgDateText();
  const { type } = earlier;
  const { rental_id: rentalId, amount_paise: amountPaise } = earlier.attempt.payload;

  // The attempt may have been made on another rental of this customer, so say what it was and where it goes.
  function details(): string {
    const where = rentalId === undefined ? t('rf.money.earlier.onAccount') : rentalLabel(rentalId);
    if (earlier.type === 'charge') return [where, t('rf.charge.kind', { kind: earlier.attempt.payload.kind })].join(' · ');
    const { method, reference, received_on: receivedOn } = earlier.attempt.payload;
    const name = t('rf.payment.method', { method });
    return [where, reference === undefined ? name : `${name} ${reference}`, dateText(receivedOn)].join(' · ');
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent onCloseAutoFocus={focusOnClose(returnFocus)}>
        <DialogHeader>
          <DialogTitle>{t('rf.money.earlier.title')}</DialogTitle>
          <DialogDescription>{t('rf.money.earlier.body', { type, amount: money(amountPaise) })}</DialogDescription>
        </DialogHeader>
        <p className="text-label">{details()}</p>
        {failure === undefined ? null : (
          <p role="alert" className="text-caption text-danger-subtle-foreground">
            {t(failure.copyKey)}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.action.cancel')}
          </Button>
          <Button type="button" variant="outline" disabled={pending} onClick={onNew}>
            {t('rf.money.earlier.new', { type })}
          </Button>
          <Button type="button" disabled={pending} onClick={onRepeat}>
            {t('rf.money.earlier.repeat')}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
