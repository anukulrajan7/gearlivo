import { TriangleAlert } from 'lucide-react';
import { formatDay } from '../../lib/format-day.ts';
import { useUi } from '../../lib/ui-context.tsx';
import { Icon } from '../../lib/icon.tsx';
import { Button } from '../../primitives/button.tsx';

export interface ConflictAlternative {
  id: string;
  unit: string;
}

export interface ReservationConflict {
  id: string;
  unit: string;
  model: string;
  rental: string;
  from: string;
  to: string;
  alternatives: readonly ConflictAlternative[];
  freeFrom?: string;
}

export interface ReservationConflictPanelProps {
  conflicts: readonly ReservationConflict[];
  onUseAlternative: (conflictId: string, alternativeId: string) => void;
  onChangeDates?: () => void;
  onChangeModel?: (conflictId: string) => void;
  pending?: boolean;
}

// GP-S03, GP-041: nothing was reserved. The alert comes first, then each conflicting line with up to three alternatives.
export function ReservationConflictPanel({ conflicts, onUseAlternative, onChangeDates, onChangeModel, pending = false }: ReservationConflictPanelProps) {
  const { t, locale, orgTimeZone } = useUi();
  const day = (value: string): string => formatDay(value, locale, orgTimeZone);
  return (
    <div role="alert" data-reservation-conflict="" className="flex flex-col gap-4 rounded-md border border-danger-border bg-danger-subtle p-4 text-danger-subtle-foreground">
      <p className="flex items-center gap-2 text-title-card">
        <Icon as={TriangleAlert} size={20} className="shrink-0 text-danger-icon" />
        {t('gp.conflict.title')}
      </p>
      <ul className="flex flex-col gap-4">
        {conflicts.map((conflict) => {
          const shown = conflict.alternatives.slice(0, 3);
          return (
            <li key={conflict.id} className="flex flex-col gap-2">
              <p className="text-body">{t('gp.conflict.line', { unit: conflict.unit, rental: conflict.rental, from: day(conflict.from), to: day(conflict.to) })}</p>
              {shown.length > 0 ? (
                <div className="flex flex-col gap-2">
                  <p className="text-label">{t('gp.conflict.altTitle', { from: day(conflict.from), to: day(conflict.to) })}</p>
                  <ul className="flex flex-wrap gap-2">
                    {shown.map((alternative) => (
                      <li key={alternative.id}>
                        <Button
                          variant="outline"
                          disabled={pending}
                          aria-label={t('gp.conflict.useAltFor', { alternative: alternative.unit, unit: conflict.unit })}
                          onClick={() => { onUseAlternative(conflict.id, alternative.id); }}
                        >
                          <span data-latin-only className="font-mono text-mono-sm">
                            {alternative.unit}
                          </span>
                          {t('gp.conflict.useAlt')}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <p className="text-body">{t('gp.conflict.noAlt', { model: conflict.model })}</p>
                  {conflict.freeFrom === undefined ? null : <p className="text-caption">{t('gp.conflict.freeFrom', { date: day(conflict.freeFrom) })}</p>}
                  <div className="flex flex-wrap gap-2">
                    {onChangeDates === undefined ? null : (
                      <Button variant="outline" onClick={onChangeDates}>
                        {t('gp.conflict.changeDates')}
                      </Button>
                    )}
                    {onChangeModel === undefined ? null : (
                      <Button variant="outline" onClick={() => { onChangeModel(conflict.id); }}>
                        {t('gp.conflict.changeModel')}
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
