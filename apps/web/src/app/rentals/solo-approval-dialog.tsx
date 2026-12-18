import { Button, Checkbox, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Label, useT } from '@gearlivo/ui-web';
import { useState } from 'react';
import { FieldBlock, FieldError, errorIdOf } from '../form-field.tsx';

const ids = { reason: 'solo-reason', confirm: 'solo-confirm' } as const;

export interface SoloApproval {
  readonly reason: string;
  readonly confirmed: true;
}

interface SoloApprovalDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly title: string;
  readonly body: string;
  readonly pending: boolean;
  readonly failureKey: string | undefined;
  readonly onSubmit: (approval: SoloApproval) => void;
}

// WSP-053, WSP-055: the only person who can approve their own proposal gives a reason of 10 to 200 characters and confirms. The server still decides.
export function SoloApprovalDialog({ open, onOpenChange, title, body, pending, failureKey, onSubmit }: SoloApprovalDialogProps) {
  const t = useT();
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [tried, setTried] = useState(false);
  const trimmed = reason.trim();
  const reasonKey = trimmed.length < 10 || trimmed.length > 200 ? 'gp.solo.reasonShort' : undefined;
  const confirmKey = confirmed ? undefined : 'gp.solo.confirmNeeded';

  function submit(): void {
    setTried(true);
    if (reasonKey !== undefined || !confirmed) return;
    onSubmit({ reason: trimmed, confirmed: true });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{body}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <FieldBlock>
            <Label htmlFor="solo-reason" requirement="required">
              {t('gp.solo.reason')}
            </Label>
            <Input id="solo-reason" value={reason} invalid={tried && reasonKey !== undefined} {...(tried && reasonKey !== undefined ? { describedBy: errorIdOf(ids.reason) } : {})} onChange={(event) => { setReason(event.target.value); }} />
            <FieldError fieldId={ids.reason} messageKey={tried ? reasonKey : undefined} />
          </FieldBlock>
          <FieldBlock>
            <div className="flex items-center gap-2">
              <Checkbox id="solo-confirm" checked={confirmed} onCheckedChange={(checked) => { setConfirmed(checked === true); }} />
              <Label htmlFor="solo-confirm">{t('gp.solo.confirm')}</Label>
            </div>
            <FieldError fieldId={ids.confirm} messageKey={tried ? confirmKey : undefined} />
          </FieldBlock>
          {failureKey === undefined ? null : (
            <p role="alert" className="text-caption text-danger-subtle-foreground">
              {t(failureKey)}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => { onOpenChange(false); }}>
              {t('common.action.cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              {t('gp.solo.submit')}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
