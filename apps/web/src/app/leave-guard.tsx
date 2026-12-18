import { ConfirmDangerous, useT } from '@gearlivo/ui-web';
import { useBlocker } from '@tanstack/react-router';

// WSP-S09: unsaved changes block navigation inside the app (a dialog) and closing the tab (the browser prompt).
export function LeaveGuard({ dirty }: { readonly dirty: boolean }) {
  const t = useT();
  const blocker = useBlocker({ shouldBlockFn: () => dirty, enableBeforeUnload: () => dirty, withResolver: true });
  return (
    <ConfirmDangerous
      open={blocker.status === 'blocked'}
      onOpenChange={(open) => {
        if (!open) blocker.reset?.();
      }}
      onConfirm={() => {
        blocker.proceed?.();
      }}
    >
      <ConfirmDangerous.Title>{t('wsp.settings.leaveTitle')}</ConfirmDangerous.Title>
      <ConfirmDangerous.Consequence>{t('wsp.settings.leaveBody')}</ConfirmDangerous.Consequence>
      <ConfirmDangerous.Cancel>{t('wsp.settings.leaveStay')}</ConfirmDangerous.Cancel>
      <ConfirmDangerous.Confirm>{t('wsp.settings.leaveAction')}</ConfirmDangerous.Confirm>
    </ConfirmDangerous>
  );
}
