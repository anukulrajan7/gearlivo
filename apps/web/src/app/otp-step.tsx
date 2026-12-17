import { Button, OtpInput, useT } from '@gearlivo/ui-web';
import { useEffect, useRef, useState } from 'react';

export interface OtpStepProps {
  readonly email: string;
  readonly verify: (code: string) => Promise<boolean>;
  readonly resend: () => Promise<boolean>;
}

const resendWaitSeconds = 30;
const codeLength = 6;

// WSP-061 and WSP-034: the sixth digit submits, "Verifying" is spoken in a polite region, focus starts on the first cell.
export function OtpStep({ email, verify, resend }: OtpStepProps) {
  const t = useT();
  const [code, setCode] = useState('');
  const [state, setState] = useState<'idle' | 'verifying' | 'wrong'>('idle');
  const [secondsLeft, setSecondsLeft] = useState(resendWaitSeconds);
  const holder = useRef<HTMLDivElement>(null);

  useEffect(() => {
    holder.current?.querySelector('input')?.focus();
  }, []);

  useEffect(() => {
    const timer = globalThis.setInterval(() => {
      setSecondsLeft((current) => Math.max(0, current - 1));
    }, 1000);
    return () => {
      globalThis.clearInterval(timer);
    };
  }, []);

  async function submit(value: string): Promise<void> {
    if (value.length !== codeLength || state === 'verifying') return;
    setState('verifying');
    const accepted = await verify(value);
    if (!accepted) {
      setState('wrong');
      setCode('');
    }
  }

  async function sendAgain(): Promise<void> {
    await resend();
    setSecondsLeft(resendWaitSeconds);
    setState('idle');
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-body">{t('wsp.code.webPrompt')}</p>
      <p className="text-body text-muted-foreground">{t('wsp.code.sentTo', { email })}</p>
      <div ref={holder}>
        <OtpInput
          length={codeLength}
          value={code}
          onChange={(next) => {
            setCode(next);
            if (state === 'wrong') setState('idle');
          }}
          onComplete={(value) => {
            void submit(value);
          }}
          disabled={state === 'verifying'}
          {...(state === 'wrong' ? { error: t('wsp.error.codeInvalid') } : {})}
        />
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {state === 'verifying' ? t('wsp.code.verifying') : ''}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="lg"
          aria-disabled={code.length !== codeLength || state === 'verifying' ? true : undefined}
          onClick={() => {
            void submit(code);
          }}
        >
          {t('wsp.code.verify')}
        </Button>
        {secondsLeft > 0 ? (
          <span className="text-caption text-muted-foreground">{t('wsp.code.resendIn', { seconds: secondsLeft })}</span>
        ) : (
          <Button
            variant="outline"
            onClick={() => {
              void sendAgain();
            }}
          >
            {t('wsp.code.resend')}
          </Button>
        )}
      </div>
    </div>
  );
}
