import { Button, ConfirmDangerous, useT } from '@gearlivo/ui-web';
import { useSdk, useSyncStatus } from '@gearlivo/sdk/react';
import { useState } from 'react';

// SHL-S11, CMD-029, CMD-050: with unsynced changes the dialog shows the count, offers "Sync now" (needs connection), and asks a
// second time before it deletes them. With none, one confirmation signs out and deletes the local database.
export function SignOutDialog({ open, onOpenChange }: { readonly open: boolean; readonly onOpenChange: (open: boolean) => void }) {
  const t = useT();
  const sdk = useSdk();
  const { input } = useSyncStatus();
  const [step, setStep] = useState<'first' | 'second'>('first');
  const online = input.connected;
  const count = input.queued + input.rejected + input.held;
  const unsynced = count > 0;

  function close(next: boolean): void {
    if (!next) setStep('first');
    onOpenChange(next);
  }

  function confirm(): void {
    if (unsynced && step === 'first') {
      setStep('second');
      return;
    }
    void sdk.signOut();
  }

  return (
    <ConfirmDangerous open={open} onOpenChange={close} onConfirm={confirm}>
      {unsynced ? (
        <>
          <ConfirmDangerous.Title>{t('cmd.signout.title')}</ConfirmDangerous.Title>
          <ConfirmDangerous.Consequence>{t('cmd.signout.body', { count })}</ConfirmDangerous.Consequence>
          <ConfirmDangerous.Cancel />
          {step === 'first' ? (
            <>
              <Button
                variant="outline"
                aria-disabled={online ? undefined : true}
                onClick={() => {
                  if (online) sdk.uploader.kick();
                }}
              >
                {t('cmd.signout.syncNow')}
              </Button>
              {online ? null : <p className="text-caption text-muted-foreground">{t('common.offline.needsConnection')}</p>}
              <ConfirmDangerous.Confirm>{t('cmd.signout.discard')}</ConfirmDangerous.Confirm>
            </>
          ) : (
            <ConfirmDangerous.Confirm>{t('cmd.signout.confirm', { count })}</ConfirmDangerous.Confirm>
          )}
        </>
      ) : (
        <>
          <ConfirmDangerous.Title>{t('shl.more.signOut')}</ConfirmDangerous.Title>
          <ConfirmDangerous.Consequence>{t('shl.signOut.confirm')}</ConfirmDangerous.Consequence>
          <ConfirmDangerous.Cancel />
          <ConfirmDangerous.Confirm>{t('shl.more.signOut')}</ConfirmDangerous.Confirm>
        </>
      )}
    </ConfirmDangerous>
  );
}
