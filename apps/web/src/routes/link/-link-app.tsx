import type { I18n } from '@gearlivo/i18n';
import { formatOrgDate } from '@gearlivo/i18n';
import type { ShippedLocale } from '@gearlivo/i18n';
import type { HandoverAckView, LinkClient } from '@gearlivo/sdk/link';
import { Card, UiProvider, useT } from '@gearlivo/ui-web';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LinkAck } from './-link-ack.tsx';
import { LinkOtp } from './-link-otp.tsx';
import { LinkShell } from './-link-shell.tsx';
import { InvalidState, LoadingState, OfflineState, RateLimitedState } from './-link-states.tsx';

export interface LinkAppProps {
  readonly client: LinkClient;
  readonly i18n: I18n;
  readonly token: string;
  readonly onLocaleChange?: (locale: ShippedLocale) => void;
}

type Phase =
  | { readonly kind: 'loading' }
  | { readonly kind: 'otp'; readonly orgName: string; readonly maskedContact: string | null }
  | { readonly kind: 'ack'; readonly orgName: string; readonly expiresAt: string; readonly view: HandoverAckView }
  | { readonly kind: 'done'; readonly orgName: string; readonly already: boolean }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'limited'; readonly seconds: number }
  | { readonly kind: 'offline' };

// The organization's zone comes with the handover_ack view (time_zone). Before the view is open (code step, errors) nothing is formatted, so the default is only a fallback.
const defaultTimeZone = 'Asia/Kolkata';

// SHL-038: valid, OTP step-up, invalid, done. The offline and rate-limited cases are notices inside the same frame, not extra states of the link itself.
export function LinkApp({ client, i18n, token, onLocaleChange }: LinkAppProps) {
  const [locale, setLocale] = useState<ShippedLocale>(i18n.locale === 'hi-IN' ? 'hi-IN' : 'en-IN');
  const switchLocale = useCallback(
    (next: ShippedLocale) => {
      void i18n.setLocale(next).then(() => {
        setLocale(next);
        onLocaleChange?.(next);
      });
    },
    [i18n, onLocaleChange],
  );
  return (
    <UiProvider i18n={i18n} orgTimeZone={defaultTimeZone}>
      <LinkPage client={client} token={token} locale={locale} onLocale={switchLocale} />
    </UiProvider>
  );
}

interface LinkPageProps {
  readonly client: LinkClient;
  readonly token: string;
  readonly locale: ShippedLocale;
  readonly onLocale: (locale: ShippedLocale) => void;
}

function LinkPage({ client, token, locale, onLocale }: LinkPageProps) {
  const t = useT();
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const grant = useRef<string | undefined>(undefined);
  const started = useRef(false);

  const load = useCallback(async (): Promise<void> => {
    setPhase({ kind: 'loading' });
    const result = await client.resolve(token, grant.current);
    switch (result.kind) {
      case 'valid':
        setPhase({ kind: 'ack', orgName: result.orgName, expiresAt: result.expiresAt, view: result.view });
        return;
      case 'otp-required':
        grant.current = undefined;
        setPhase({ kind: 'otp', orgName: result.orgName, maskedContact: result.maskedContact });
        return;
      case 'rate-limited':
        setPhase({ kind: 'limited', seconds: result.retryAfterSeconds });
        return;
      case 'offline':
      case 'failed':
        setPhase({ kind: 'offline' });
        return;
      case 'invalid':
        grant.current = undefined;
        setPhase({ kind: 'invalid' });
    }
  }, [client, token]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void load();
  }, [load]);

  const orgName = 'orgName' in phase ? phase.orgName : undefined;
  const title =
    phase.kind === 'invalid'
      ? t('shl.link.invalid.title')
      : phase.kind === 'done'
        ? t('shl.link.done.title')
        : phase.kind === 'offline'
          ? t('shl.link.offline.title')
          : phase.kind === 'limited'
            ? t('lnk.page.tooManyTitle')
            : phase.kind === 'loading'
              ? t('shl.link.loading')
              : t('lnk.purpose.handover_ack');

  return (
    <LinkShell orgName={orgName} title={title} locale={locale} onLocale={onLocale}>
      {phase.kind === 'loading' ? <LoadingState /> : null}
      {phase.kind === 'invalid' ? <InvalidState /> : null}
      {phase.kind === 'offline' ? <OfflineState onRetry={() => void load()} /> : null}
      {phase.kind === 'limited' ? <RateLimitedState retryAfterSeconds={phase.seconds} /> : null}
      {phase.kind === 'otp' ? (
        <LinkOtp
          client={client}
          token={token}
          orgName={phase.orgName}
          maskedContact={phase.maskedContact}
          onGranted={(value) => {
            grant.current = value;
            void load();
          }}
          onInvalid={() => {
            grant.current = undefined;
            setPhase({ kind: 'invalid' });
          }}
          onOffline={() => {
            setPhase({ kind: 'offline' });
          }}
        />
      ) : null}
      {phase.kind === 'ack' ? (
        <>
          <LinkAck
            client={client}
            token={token}
            grant={grant.current}
            view={phase.view}
            onDone={(outcome) => {
              grant.current = undefined;
              setPhase({ kind: 'done', orgName: phase.orgName, already: outcome === 'already' });
            }}
            onInvalid={() => {
              grant.current = undefined;
              setPhase({ kind: 'invalid' });
            }}
            onCodeRequired={() => {
              void load();
            }}
          />
          <p className="text-caption text-muted-foreground">{t('lnk.page.validUntil', { datetime: formatOrgDate(phase.expiresAt, phase.view.timeZone ?? defaultTimeZone, 'dateTime', locale) })}</p>
          <p className="text-caption text-muted-foreground">{t('lnk.page.contact', { org: phase.orgName })}</p>
        </>
      ) : null}
      {phase.kind === 'done' ? (
        <Card data-link-state="done">
          <p role="status" className="text-body">
            {t(phase.already ? 'gp.ack.already' : 'gp.ack.done')}
          </p>
        </Card>
      ) : null}
    </LinkShell>
  );
}
