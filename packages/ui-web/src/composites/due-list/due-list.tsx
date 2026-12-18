import { useId } from 'react';
import { formatDay } from '../../lib/format-day.ts';
import { StateGate } from '../../lib/state-gate.tsx';
import type { ViewState } from '../../lib/state-gate.tsx';
import { useUi } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';
import { DisabledReason } from '../disabled-reason/disabled-reason.tsx';
import { EmptyState } from '../empty-state/empty-state.tsx';
import { StateBadge } from '../state-badge/state-badge.tsx';

const GROUP = { overdue: 'overdue', soon: 'soon' } as const;
const OVERDUE = { group: 'assetDerived', value: 'overdue' } as const;

export interface DueRow {
  id: string;
  rental: string;
  unit: string;
  customer: string;
  dueDate: string;
  daysLate?: number;
  hasOpenCollect?: boolean;
}

export interface DueListProps {
  overdue: readonly DueRow[];
  soon: readonly DueRow[];
  canAct?: boolean;
  offline?: boolean;
  onSchedulePickup?: (id: string) => void;
  onExtend?: (id: string) => void;
  filtered?: boolean;
  onClearFilters?: () => void;
  state?: ViewState;
  onRetry?: () => void;
}

// GP-S06: two groups, overdue first. The group heading carries the count; an overdue row also has the word "Overdue" and the days late.
// Row actions are hidden without permission (warehouse) and disabled with a visible reason offline or while a pickup is already open.
export function DueList({ overdue, soon, canAct = false, offline = false, onSchedulePickup, onExtend, filtered = false, onClearFilters, state = 'ready', onRetry }: DueListProps) {
  const { t, locale, orgTimeZone } = useUi();
  const base = useId();
  const empty = overdue.length === 0 && soon.length === 0;
  return (
    <StateGate state={state} onRetry={onRetry}>
      {empty ? (
        filtered ? (
          <EmptyState variant="filtered" {...(onClearFilters === undefined ? {} : { onClearFilters })} />
        ) : (
          <EmptyState variant="all-clear">
            <EmptyState.Body>{t('gp.due.empty')}</EmptyState.Body>
          </EmptyState>
        )
      ) : (
        <div data-due-list="" className="flex flex-col gap-4">
          {([
            { id: GROUP.overdue, rows: overdue, heading: t('gp.due.overdue', { count: overdue.length }), late: true },
            { id: GROUP.soon, rows: soon, heading: t('gp.due.soon', { count: soon.length }), late: false },
          ] as const).map((group) =>
            group.rows.length === 0 ? null : (
              <section key={group.id} aria-labelledby={`${base}-${group.id}`} data-group={group.id} className="flex flex-col gap-2">
                <h2 id={`${base}-${group.id}`} className="text-title-card">
                  {group.heading}
                </h2>
                <ul className="flex flex-col gap-2">
                  {group.rows.map((row) => {
                    const pickupReason = offline ? t('common.offline.needsConnection') : row.hasOpenCollect === true ? t('gp.due.pickupOpen') : undefined;
                    return (
                      <li key={row.id} className="flex flex-wrap items-center gap-4 rounded-sm border border-border bg-card p-2">
                        <span data-latin-only className="font-mono text-mono-sm">
                          {row.unit}
                        </span>
                        <span className="text-body">{t('gp.due.rowContext', { rental: row.rental, customer: row.customer })}</span>
                        <span className="text-body tabular-nums">{t('gp.due.dueOn', { date: formatDay(row.dueDate, locale, orgTimeZone) })}</span>
                        {group.late ? (
                          <>
                            <StateBadge group={OVERDUE.group} value={OVERDUE.value} size="sm" />
                            {row.daysLate === undefined ? null : <span className="text-caption">{t('gp.due.daysLate', { days: row.daysLate })}</span>}
                          </>
                        ) : null}
                        {canAct ? (
                          <div className="ml-auto flex flex-wrap items-start gap-2">
                            {onSchedulePickup === undefined ? null : (
                              <DisabledReason variant="inline" disabled={pickupReason !== undefined}>
                                <DisabledReason.Target>
                                  <Button size="sm" variant="outline" aria-label={t('gp.due.createCollectFor', { unit: row.unit })} onClick={() => { onSchedulePickup(row.id); }}>
                                    {t('gp.due.createCollect')}
                                  </Button>
                                </DisabledReason.Target>
                                <DisabledReason.Text>{pickupReason}</DisabledReason.Text>
                              </DisabledReason>
                            )}
                            {onExtend === undefined ? null : (
                              <Button size="sm" variant="ghost" aria-label={t('gp.due.extendFor', { unit: row.unit })} onClick={() => { onExtend(row.id); }}>
                                {t('gp.due.extend')}
                              </Button>
                            )}
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ),
          )}
        </div>
      )}
    </StateGate>
  );
}
