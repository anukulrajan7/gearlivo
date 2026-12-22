import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, useT } from '@gearlivo/ui-web';
import type { Failure } from '../errors.ts';
import { useMoneyText } from './money-text.ts';

interface EarlierAttemptDialogProps {
  readonly type: 'payment' | 'charge';
  readonly amountPaise: number;
  readonly pending: boolean;
  readonly failure: Failure | undefined;
  readonly onClose: () => void;
  readonly onRepeat: () => void;
  readonly onNew: () => void;
}

// RF-052: only the user knows whether the next entry is the one that got no answer or another one like it (two equal cash payments look the same).
export function EarlierAttemptDialog({ type, amountPaise, pending, failure, onClose, onRepeat, onNew }: EarlierAttemptDialogProps) {
  const t = useT();
  const money = useMoneyText();
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('rf.money.earlier.title')}</DialogTitle>
          <DialogDescription>{t('rf.money.earlier.body', { type, amount: money(amountPaise) })}</DialogDescription>
        </DialogHeader>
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
