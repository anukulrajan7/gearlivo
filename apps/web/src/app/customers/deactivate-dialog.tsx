import type { RecipientDetail, RecipientDevice } from '@gearlivo/sdk';
import { Button, ConfirmDangerous, DisabledReason, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, LoadingSkeleton, OrgDate, useT } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { useAction } from '../use-action.ts';
import { useCommandGate } from '../use-command-gate.ts';

export interface DeactivateDialogProps {
  readonly recipient: RecipientDetail;
  readonly devices: readonly RecipientDevice[];
  readonly devicesLoading: boolean;
  readonly onClose: () => void;
  readonly onDeactivated: (name: string) => void;
}

// CUR-S08: a person who holds nothing is confirmed away. One who holds devices gets the list and a disabled button with its reason; there is never a "deactivate anyway" (CUR-010).
export function DeactivateDialog({ recipient, devices, devicesLoading, onClose, onDeactivated }: DeactivateDialogProps) {
  const t = useT();
  const action = useAction('recipient.deactivate');
  const gate = useCommandGate(action.handle, 'recipient.manage');
  const name = recipient.displayName ?? '';
  const blocked = devices.length > 0 || recipient.devicesOut > 0;

  async function confirm(): Promise<void> {
    if (recipient.rowVersion === null) return;
    const outcome = await action.run({ recipient_id: recipient.id, expected_version: recipient.rowVersion });
    if (outcome.kind === 'committed') {
      onDeactivated(name);
      onClose();
    }
  }

  if (devicesLoading) {
    return (
      <Dialog
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('cur.deactivate.action')}</DialogTitle>
            <DialogDescription>{name}</DialogDescription>
          </DialogHeader>
          <LoadingSkeleton shape="line" count={3} />
        </DialogContent>
      </Dialog>
    );
  }

  if (!blocked) {
    return (
      <ConfirmDangerous
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        needsConnection={!gate.allowed}
        onConfirm={() => {
          void confirm();
        }}
      >
        <ConfirmDangerous.Title>{t('cur.deactivate.action')}</ConfirmDangerous.Title>
        <ConfirmDangerous.Consequence>{t('cur.deactivate.confirm', { name })}</ConfirmDangerous.Consequence>
        {action.failure === undefined ? null : (
          <p role="alert" className="w-full text-caption text-danger-subtle-foreground">
            {t(action.failure.copyKey)}
          </p>
        )}
        <ConfirmDangerous.Cancel />
        <ConfirmDangerous.Confirm>{action.saving ? t('cur.deactivate.pending') : t('cur.deactivate.action')}</ConfirmDangerous.Confirm>
      </ConfirmDangerous>
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cur.deactivate.blockedTitle', { name, count: devices.length > 0 ? devices.length : recipient.devicesOut })}</DialogTitle>
          <DialogDescription>{t('cur.error.recipientHoldsDevices')}</DialogDescription>
        </DialogHeader>
        <ul aria-label={t('cur.tab.devices')} className="flex flex-col gap-2">
          {devices.map((device) => (
            <li key={device.id} className="flex flex-wrap items-center justify-between gap-2 text-body">
              <span>
                <span data-latin-only className="font-mono text-mono-sm">
                  {device.businessId ?? device.serial ?? ''}
                </span>{' '}
                {device.modelName ?? ''}
              </span>
              <span className="flex flex-wrap items-center gap-4 text-caption text-muted-foreground">
                <OrgDate value={device.endOn} kind="date" />
                {device.status === 'out' ? (
                  <Link to="/actions/propose" search={{ rentalId: device.rentalId, type: 'COLLECT' }} className="text-link underline">
                    {t('cur.deactivate.proposeCollect')}
                  </Link>
                ) : (
                  <Link to="/rentals/$rentalId" params={{ rentalId: device.rentalId }} className="text-link underline">
                    {t('cur.deactivate.reservedOpenRental')}
                  </Link>
                )}
              </span>
            </li>
          ))}
        </ul>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common.action.close')}
          </Button>
          <DisabledReason disabled>
            <DisabledReason.Target>
              <Button type="button" variant="destructive">
                {t('cur.deactivate.action')}
              </Button>
            </DisabledReason.Target>
            <DisabledReason.Text>{t('cur.deactivate.blockedReason')}</DisabledReason.Text>
          </DisabledReason>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
