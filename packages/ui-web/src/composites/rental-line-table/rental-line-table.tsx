import { Clock } from 'lucide-react';
import type { ReactNode } from 'react';
import { Icon } from '../../lib/icon.tsx';
import { StateGate } from '../../lib/state-gate.tsx';
import type { ViewState } from '../../lib/state-gate.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../primitives/table.tsx';
import { EmptyState } from '../empty-state/empty-state.tsx';
import { OrgDate } from '../org-date/org-date.tsx';
import { StateBadge } from '../state-badge/state-badge.tsx';

const GROUP = { line: 'rentalLine', derived: 'assetDerived' } as const;
const OVERDUE = 'overdue';

export type LineDue = { kind: 'onTime'; date: string } | { kind: 'overdue'; date: string; daysLate: number };

export interface RentalLine {
  id: string;
  unit: string;
  serial: string;
  status: string;
  due?: LineDue;
  queued?: boolean;
}

export interface RentalLineTableProps {
  lines: readonly RentalLine[];
  caption?: string;
  renderActions?: (line: RentalLine) => ReactNode;
  state?: ViewState;
  onRetry?: () => void;
}

// GP-S05: one row per line. The due state is a word and an icon (overdue badge), never a colour alone; the per-line actions are a slot.
export function RentalLineTable({ lines, caption, renderActions, state = 'ready', onRetry }: RentalLineTableProps) {
  const t = useT();
  return (
    <StateGate state={state} onRetry={onRetry}>
      {lines.length === 0 ? (
        <EmptyState>
          <EmptyState.Body>{t('gp.detail.unitsEmpty')}</EmptyState.Body>
        </EmptyState>
      ) : (
        <Table data-rental-line-table="">
          <caption className="sr-only">{caption ?? t('gp.detail.units')}</caption>
          <TableHeader>
            <TableRow>
              <TableHead>{t('gp.line.unit')}</TableHead>
              <TableHead>{t('gp.line.serial')}</TableHead>
              <TableHead>{t('gp.line.status')}</TableHead>
              <TableHead>{t('gp.line.due')}</TableHead>
              {renderActions === undefined ? null : (
                <TableHead>
                  <span className="sr-only">{t('gp.line.actions')}</span>
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {lines.map((line) => (
              <TableRow key={line.id}>
                <TableCell data-latin-only className="font-mono text-mono-sm whitespace-nowrap">
                  {line.unit}
                </TableCell>
                <TableCell data-latin-only className="font-mono text-mono-sm whitespace-nowrap">
                  {line.serial}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-2">
                    <StateBadge group={GROUP.line} value={line.status} size="sm" />
                    {line.queued === true ? (
                      <span className="inline-flex items-center gap-2 text-caption text-muted-foreground">
                        <Icon as={Clock} size={16} />
                        {t('gp.queued.handover')}
                      </span>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell>
                  {line.due === undefined ? null : (
                    <div className="flex flex-wrap items-center gap-2">
                      <OrgDate value={line.due.date} kind="date" />
                      {line.due.kind === 'overdue' ? (
                        <>
                          <StateBadge group={GROUP.derived} value={OVERDUE} size="sm" />
                          <span className="text-caption text-foreground">{t('common.date.daysOverdue', { count: line.due.daysLate })}</span>
                        </>
                      ) : null}
                    </div>
                  )}
                </TableCell>
                {renderActions === undefined ? null : <TableCell>{renderActions(line)}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </StateGate>
  );
}
