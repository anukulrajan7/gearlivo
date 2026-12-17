import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  OfflineBanner,
  useT,
} from '@gearlivo/ui-web';
import { useSdk, useSession, useSyncStatus } from '@gearlivo/sdk/react';
import { useState } from 'react';
import { OtpStep } from './otp-step.tsx';

// SHL-S06 and CMD-S06: the email is locked to the signed-in user, so a different account cannot take over the queue (CMD-019, CMD-020).
function ReauthDialog({ email, count, onNotNow }: { readonly email: string; readonly count: number; readonly onNotNow: () => void }) {
  const t = useT();
  const { session } = useSdk();
  const [codeSent, setCodeSent] = useState(false);
  const [failed, setFailed] = useState(false);

  async function send(): Promise<boolean> {
    const sent = await session.requestCode(email);
    setFailed(!sent);
    if (sent) setCodeSent(true);
    return sent;
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onNotNow();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('cmd.reauth.title')}</DialogTitle>
          <DialogDescription>{t('cmd.reauth.body', { count, email })}</DialogDescription>
        </DialogHeader>
        <p className="text-body" data-locked-email="">
          {email}
        </p>
        {codeSent ? (
          <OtpStep
            email={email}
            verify={(code) => session.verifyCode(email, code)}
            resend={() => session.requestCode(email)}
          />
        ) : (
          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              onClick={() => {
                void send();
              }}
            >
              {t('wsp.signin.send')}
            </Button>
            {failed ? <p className="text-caption text-danger-subtle-foreground">{t('wsp.signin.sendFailed')}</p> : null}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onNotNow}>
            {t('shl.reauth.notNow')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// SHL-S07 and SHL-OQ-03: blocking. There is no way to close it but Reload; the queue stays on the device (CMD-024).
export function UpdateRequiredDialog() {
  const t = useT();
  const { updateRequired, input } = useSyncStatus();
  const count = input.queued + input.rejected + input.held;
  if (!updateRequired) return null;
  return (
    <AlertDialog open>
      <AlertDialogContent>
        <AlertDialogTitle>{t('shl.update.webTitle')}</AlertDialogTitle>
        <AlertDialogDescription>{count > 0 ? t('shl.update.keptChanges', { count }) : t('shl.update.webBody')}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault();
              window.location.reload();
            }}
          >
            {t('shl.update.reload')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// SHL-025: one global banner slot, one message by priority. The re-auth dialog hangs off the same slot (SHL-027).
export function StatusBanner({ email }: { readonly email: string }) {
  const t = useT();
  const snapshot = useSession();
  const { banner, input } = useSyncStatus();
  const [dismissedFor, setDismissedFor] = useState<unknown>(undefined);
  const count = input.queued + input.rejected + input.held;
  const reauth = input.authState === 'reauth-required';
  return (
    <>
      <OfflineBanner offline={banner !== undefined}>
        {banner === undefined ? null : (
          <>
            <OfflineBanner.Message>{t(banner.labelKey, banner.labelParams)}</OfflineBanner.Message>
            {banner.kind === 'reauth' ? (
              <OfflineBanner.Action
                onClick={() => {
                  setDismissedFor(undefined);
                }}
              >
                {t('cmd.reauth.action')}
              </OfflineBanner.Action>
            ) : null}
          </>
        )}
      </OfflineBanner>
      {reauth && dismissedFor !== snapshot ? (
        <ReauthDialog
          email={email}
          count={count}
          onNotNow={() => {
            setDismissedFor(snapshot);
          }}
        />
      ) : null}
    </>
  );
}
