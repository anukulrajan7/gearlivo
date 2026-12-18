import type { ReactNode } from 'react';
import { StateGate } from '../../lib/state-gate.tsx';
import type { ViewState } from '../../lib/state-gate.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { Card } from '../../primitives/card.tsx';
import { OrgDate } from '../org-date/org-date.tsx';
import { StateBadge } from '../state-badge/state-badge.tsx';

const GROUP = { type: 'actionType', state: 'action', blocked: 'blockedReason' } as const;

export interface ActionCardProps {
  type: string;
  state: string;
  blockedReason?: string;
  target: string;
  href?: string;
  onOpen?: () => void;
  dueAt?: string;
  overdueDays?: number;
  assignee?: string;
  evidence?: { count: number; required: number };
  actions?: ReactNode;
  denied?: boolean;
  viewState?: ViewState;
  onRetry?: () => void;
}

// SA-S02, SA-S05: a card summarises one Smart Action. Type, state and the blocked reason are StateBadges (icon and word).
// Only stored photos count towards the evidence line (SA §6.3, EVD).
export function ActionCard({
  type,
  state,
  blockedReason,
  target,
  href,
  onOpen,
  dueAt,
  overdueDays,
  assignee,
  evidence,
  actions,
  denied = false,
  viewState = 'ready',
  onRetry,
}: ActionCardProps) {
  const t = useT();
  const title =
    href !== undefined ? (
      <a href={href} className="text-link underline">
        {target}
      </a>
    ) : onOpen !== undefined ? (
      <button type="button" onClick={onOpen} className="min-h-8 text-left text-link underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
        {target}
      </button>
    ) : (
      target
    );
  return (
    <StateGate state={viewState} shape="card" rows={1} onRetry={onRetry}>
      <Card data-action-card="" role="group" aria-label={target}>
        <div className="flex flex-wrap items-center gap-2">
          <StateBadge group={GROUP.type} value={type} />
          <StateBadge group={GROUP.state} value={state} />
          {blockedReason === undefined ? null : <StateBadge group={GROUP.blocked} value={blockedReason} />}
        </div>
        <h3 className="text-title-card">{title}</h3>
        <dl className="flex flex-col gap-2 text-body">
          <div className="flex flex-wrap items-baseline gap-2">
            <dt className="sr-only">{t('sa.card.assignee')}</dt>
            <dd>{assignee === undefined ? t('sa.detail.unassigned') : t('sa.detail.assignee', { name: assignee })}</dd>
          </div>
          {dueAt === undefined ? null : (
            <div className="flex flex-wrap items-baseline gap-2">
              <dt className="text-muted-foreground">{t('sa.card.due')}</dt>
              <dd className="flex flex-wrap items-baseline gap-2">
                <OrgDate value={dueAt} kind="datetime" />
                {overdueDays === undefined || overdueDays <= 0 ? null : <span className="text-label">{t('common.date.daysOverdue', { count: overdueDays })}</span>}
              </dd>
            </div>
          )}
          {evidence === undefined ? null : (
            <div>
              <dt className="sr-only">{t('sa.card.evidence')}</dt>
              <dd>{t('gp.handover.condEvidence', { count: evidence.count, required: evidence.required })}</dd>
            </div>
          )}
        </dl>
        {denied ? (
          <p className="text-caption text-muted-foreground">{t('common.disabled.noPermission')}</p>
        ) : actions === undefined ? null : (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </Card>
    </StateGate>
  );
}
