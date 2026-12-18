import type { LinkClient } from '@gearlivo/sdk/link';
import { Button, Card, OtpInput, useT } from '@gearlivo/ui-web';
import { useCallback, useEffect, useRef, useState } from 'react';
import { minutesFor } from './-link-states.tsx';

export interface LinkOtpProps {
  readonly client: LinkClient;
  readonly token: string;
  readonly orgName: string;
  readonly maskedContact: string | null;
  readonly onGranted: (grant: string) => void;
  readonly onInvalid: () => void;
  readonly onOffline: () => void;
}

type Problem = 'wrong' | 'locked' | 'unavailable' | 'failed' | undefined;

const codeLength = 6;

// LNK-S02: the page shows nothing of the handover behind the code. The code goes out by itself on first show (LNK-018), then by "Send a new code" after the cooldown.
export function LinkOtp({ client, token, orgName, maskedContact, onGranted, onInvalid, onOffline }: LinkOtpProps) {
  const t = useT();
  const [masked, setMasked] = useState(maskedContact);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'sending' | 'verifying' | undefined>();
  const [problem, setProblem] = useState<Problem>();
  const [lockedSeconds, setLockedSeconds] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const requested = useRef(false);

  const send = useCallback(async (): Promise<void> => {
    setBusy('sending');
    const result = await client.requestOtp(token);
    setBusy(undefined);
    if (result.kind === 'sent') {
      setMasked(result.maskedContact);
      setSecondsLeft(result.resendInSeconds);
      setProblem(undefined);
    } else if (result.kind === 'invalid') onInvalid();
    else if (result.kind === 'offline') onOffline();
    else if (result.kind === 'rate-limited') {
      setLockedSeconds(result.retryAfterSeconds);
      setProblem('locked');
    } else setProblem(result.kind === 'contact-unavailable' ? 'unavailable' : 'failed');
  }, [client, token, onInvalid, onOffline]);

  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    void send();
  }, [send]);

  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = globalThis.setTimeout(() => {
      setSecondsLeft((current) => Math.max(0, current - 1));
    }, 1000);
    return () => {
      globalThis.clearTimeout(timer);
    };
  }, [secondsLeft]);

  async function verify(value: string): Promise<void> {
    if (value.length !== codeLength || busy !== undefined) return;
    setBusy('verifying');
    const result = await client.verifyOtp(token, value);
    setBusy(undefined);
    if (result.kind === 'granted') onGranted(result.grant);
    else if (result.kind === 'invalid') onInvalid();
    else if (result.kind === 'offline') onOffline();
    else if (result.kind === 'rate-limited') {
      setLockedSeconds(result.retryAfterSeconds);
      setProblem('locked');
      setCode('');
    } else {
      setProblem(result.kind === 'wrong-code' ? 'wrong' : 'failed');
      setCode('');
    }
  }

  const locked = problem === 'locked';
  return (
    <Card data-link-state="otp">
      <h2 className="text-title-card">{t('lnk.otp.title')}</h2>
      {masked === null ? null : <p className="text-body">{t('lnk.otp.instruction', { maskedEmail: masked })}</p>}
      {problem === 'unavailable' ? (
        <p role="alert" className="text-body">
          {t('lnk.error.contactUnavailable', { org: orgName })}
        </p>
      ) : (
        <>
          <OtpInput
            length={codeLength}
            value={code}
            onChange={(next) => {
              setCode(next);
              if (problem === 'wrong') setProblem(undefined);
            }}
            onComplete={(value) => {
              void verify(value);
            }}
            disabled={busy !== undefined || locked}
            {...(problem === 'wrong' ? { error: t('lnk.error.otpInvalid') } : {})}
          />
          {locked ? (
            <p role="alert" className="text-caption text-danger-subtle-foreground">
              {t('lnk.error.tooMany', { minutes: minutesFor(lockedSeconds) })}
            </p>
          ) : null}
          {problem === 'failed' ? (
            <p role="alert" className="text-caption text-danger-subtle-foreground">
              {t('gp.ack.failed')}
            </p>
          ) : null}
          <p role="status" aria-live="polite" className="sr-only">
            {busy === 'verifying' ? t('lnk.otp.verifying') : busy === 'sending' ? t('lnk.otp.sending') : ''}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="lg"
              aria-disabled={code.length !== codeLength || busy !== undefined || locked ? true : undefined}
              onClick={() => {
                void verify(code);
              }}
            >
              {t('lnk.otp.continue')}
            </Button>
            {secondsLeft > 0 ? (
              <span className="text-caption text-muted-foreground">{t('lnk.otp.resendIn', { seconds: secondsLeft })}</span>
            ) : (
              <Button
                variant="outline"
                aria-disabled={busy !== undefined || locked ? true : undefined}
                onClick={() => {
                  if (busy === undefined && !locked) void send();
                }}
              >
                {t(masked === null ? 'lnk.otp.send' : 'lnk.otp.resend')}
              </Button>
            )}
          </div>
        </>
      )}
    </Card>
  );
}
