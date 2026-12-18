import type { ContactHistory, ContactVersionView } from '@gearlivo/sdk';
import { Button, DataTable, EmptyState, OrgDate, useT } from '@gearlivo/ui-web';
import type { DataTableColumn } from '@gearlivo/ui-web';
import { ContactBadge } from './contact-badge.tsx';

interface ContactHistoryTableProps {
  readonly history: ContactHistory;
  readonly loading: boolean;
  readonly canChange: boolean;
  readonly onEnterCode: () => void;
}

// CUR-023: every version, newest first. A pending proposal is the top row with the masked address and a way back to the code step.
export function ContactHistoryTable({ history, loading, canChange, onEnterCode }: ContactHistoryTableProps) {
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
              <Button variant="outline" size="sm" onClick={onEnterCode}>
                {t('cur.history.enterCode')}
              </Button>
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
