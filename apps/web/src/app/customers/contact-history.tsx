import { OTP_MAX_RESENDS } from '@gearlivo/sdk';
import type { ContactHistory, ContactVersionView } from '@gearlivo/sdk';
import { Button, DataTable, EmptyState, OrgDate, useT } from '@gearlivo/ui-web';
import type { DataTableColumn } from '@gearlivo/ui-web';
import { useEffect, useState } from 'react';
import { useAction } from '../use-action.ts';
import { useCommandGate } from '../use-command-gate.ts';
import { ContactBadge } from './contact-badge.tsx';
import type { OwnerKind } from './contact-change-dialog.tsx';

const resendWaitSeconds = 30;

// CUR-017: a fresh code at most OTP_MAX_RESENDS times, 30 seconds apart. The server counts too; this only stops the clicks it would refuse.
function ResendCode({ ownerKind, ownerId }: { readonly ownerKind: OwnerKind; readonly ownerId: string }) {
  const t = useT();
  const resend = useAction('contact.resendVerification');
  const gate = useCommandGate(resend.handle, 'contact.change');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [resends, setResends] = useState(0);
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (secondsLeft === 0) return undefined;
    const timer = globalThis.setTimeout(() => {
      setSecondsLeft((current) => current - 1);
    }, 1000);
    return () => {
      globalThis.clearTimeout(timer);
    };
  }, [secondsLeft]);

  async function sendAgain(): Promise<void> {
    const outcome = await resend.run({ owner_kind: ownerKind, owner_id: ownerId });
    if (outcome.kind !== 'committed') return;
    setResends((count) => count + 1);
    setSecondsLeft(resendWaitSeconds);
    setSent(true);
  }

  const capped = resends >= OTP_MAX_RESENDS;
  return (
    <span className="flex flex-col items-start gap-2">
      {secondsLeft > 0 ? (
        <span className="text-caption text-muted-foreground">{t('common.otp.resendWait', { seconds: secondsLeft })}</span>
      ) : capped ? (
        <span className="text-caption text-muted-foreground">{t('cmd.error.rateLimited')}</span>
      ) : (
        <Button
          variant="outline"
          size="sm"
          disabled={!gate.allowed || resend.saving}
          onClick={() => {
            void sendAgain();
          }}
        >
          {t('cur.history.resend')}
        </Button>
      )}
      {sent ? (
        <span role="status" aria-live="polite" className="text-caption">
          {t('cur.history.resent')}
        </span>
      ) : null}
      {resend.failure === undefined ? null : (
        <span role="alert" className="text-caption text-danger-subtle-foreground">
          {t(resend.failure.copyKey)}
        </span>
      )}
    </span>
  );
}

interface ContactHistoryTableProps {
  readonly ownerKind: OwnerKind;
  readonly ownerId: string;
  readonly history: ContactHistory;
  readonly loading: boolean;
  readonly canChange: boolean;
  readonly onEnterCode: () => void;
}

// CUR-023: every version, newest first. A pending proposal is the top row with the masked address and a way back to the code step.
export function ContactHistoryTable({ ownerKind, ownerId, history, loading, canChange, onEnterCode }: ContactHistoryTableProps) {
  const t = useT();
  const columns: readonly DataTableColumn<ContactVersionView>[] = [
    {
      id: 'contact',
      label: t('cur.col.contact'),
      cell: (version) => (
        <span className="flex flex-col">
          <span>{version.name}</span>
          {version.maskedEmail === null ? null : (
            <span data-latin-only className="text-caption text-muted-foreground">
              {version.maskedEmail}
            </span>
          )}
          {version.maskedPhone === null ? null : (
            <span data-latin-only className="text-caption text-muted-foreground">
              {version.maskedPhone}
            </span>
          )}
        </span>
      ),
    },
    {
      id: 'status',
      label: t('cur.col.status'),
      cell: (version) =>
        version.status === 'pending_verification' ? (
          <span className="flex flex-col items-start gap-2">
            <ContactBadge labelKey={version.statusLabelKey} />
            <span className="text-caption">{t('cur.history.pending', { maskedEmail: version.maskedEmail ?? '' })}</span>
            {canChange ? (
              <span className="flex flex-wrap items-start gap-2">
                <Button variant="outline" size="sm" onClick={onEnterCode}>
                  {t('cur.history.enterCode')}
                </Button>
                <ResendCode ownerKind={ownerKind} ownerId={ownerId} />
              </span>
            ) : null}
          </span>
        ) : (
          <ContactBadge labelKey={version.statusLabelKey} />
        ),
    },
    {
      id: 'method',
      label: t('cur.col.method'),
      cell: (version) => (version.method === null ? '' : t(`cur.history.method.${version.method}`)),
    },
    {
      id: 'when',
      label: t('cur.col.when'),
      cell: (version) => (
        <span className="flex flex-col text-caption">
          <span>
            {t('cur.history.proposedOn')} <OrgDate value={version.proposedAt} kind="date" />
            {version.proposedByName === null ? '' : ` ${t('cur.history.byName', { name: version.proposedByName })}`}
          </span>
          {version.verifiedAt === null ? null : (
            <span>
              {t('cur.history.verifiedOnLabel')} <OrgDate value={version.verifiedAt} kind="date" />
            </span>
          )}
        </span>
      ),
    },
  ];
  return (
    <DataTable
      columns={columns}
      rows={history.versions}
      getRowId={(version) => version.id}
      query={{ page: 1 }}
      onQueryChange={() => undefined}
      totalCount={history.versions.length}
      pageSize={Math.max(history.versions.length, 1)}
      caption={t('cur.tab.history')}
      state={loading ? 'loading' : 'ready'}
    >
      <DataTable.Empty>
        <EmptyState>
          <EmptyState.Title>{t('cur.history.empty')}</EmptyState.Title>
        </EmptyState>
      </DataTable.Empty>
    </DataTable>
  );
}
