import { useCan, useTargetActions } from '@gearlivo/sdk/react';
import { Card, CardContent, CardHeader, CardTitle, LoadingSkeleton, OrgDate, StateBadge, useT } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { actionGroup } from '../state-groups.ts';
import { typeWord } from './labels.ts';

// SA-S09: open actions on this record, linking to their detail, and a Propose link. Nothing at all when there is nothing to show (SA-046).
export function ActionsPanel({ assetId, rentalId }: { readonly assetId?: string | undefined; readonly rentalId?: string | undefined }) {
  const t = useT();
  const open = useTargetActions({ assetId, rentalId });
  const canRead = useCan('action.read');
  const canPropose = useCan('action.propose');
  if (!canRead && !canPropose) return null;
  if (open.loading) return <LoadingSkeleton shape="card" />;
  if (open.data.length === 0 && !canPropose) return null;
  return (
    <Card data-actions-panel="" role="region" aria-label={t('sa.suggest.open')}>
      <CardHeader>
        <CardTitle>{t('sa.suggest.open')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {open.data.length === 0 ? <p className="text-body text-muted-foreground">{t('sa.suggest.none')}</p> : null}
        <ul className="flex flex-col gap-2">
          {open.data.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center gap-2">
              <Link to="/actions/$actionId" params={{ actionId: row.id }} className="text-link underline">
                {typeWord(t, row.type)}
              </Link>
              <StateBadge group={actionGroup} value={row.state} size="sm" />
              {row.dueAt === null ? null : <OrgDate value={row.dueAt} kind="datetime" />}
            </li>
          ))}
        </ul>
        {canPropose ? (
          <Link to="/actions/propose" search={assetId === undefined ? { rentalId } : { assetId }} className="text-link underline">
            {t(assetId === undefined ? 'sa.list.propose' : 'sa.suggest.propose')}
          </Link>
        ) : null}
      </CardContent>
    </Card>
  );
}
