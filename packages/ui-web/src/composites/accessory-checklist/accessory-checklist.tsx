import { CircleAlert, CircleCheck } from 'lucide-react';
import { useId } from 'react';
import { Icon } from '../../lib/icon.tsx';
import { StateGate } from '../../lib/state-gate.tsx';
import type { ViewState } from '../../lib/state-gate.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';
import { Label } from '../../primitives/label.tsx';
import { RadioGroup, RadioGroupItem } from '../../primitives/radio-group.tsx';
import { EmptyState } from '../empty-state/empty-state.tsx';

const PRESENT: AccessoryAnswer = 'present';
const MISSING: AccessoryAnswer = 'missing';

export type AccessoryAnswer = 'present' | 'missing';

export interface AccessoryItem {
  id: string;
  name: string;
  required: boolean;
  answer?: AccessoryAnswer;
  waived?: boolean;
  waiveReason?: string;
}

export interface AccessoryChecklistProps {
  context: 'handover' | 'return';
  items: readonly AccessoryItem[];
  onAnswer: (id: string, answer: AccessoryAnswer) => void;
  canWaive?: boolean;
  onWaive?: (id: string) => void;
  offline?: boolean;
  state?: ViewState;
  onRetry?: () => void;
}

// GP-072: nothing is pre-selected. Element ids carry a per-checklist prefix, because a return lists one checklist per unit and every unit asks about the same Charger. Handover asks Packed or Missing, return asks Came back or Missing.
// A required item that is missing at handover needs operations to waive it (GP-S12), and the row says so in words.
export function AccessoryChecklist({ context, items, onAnswer, canWaive = false, onWaive, offline = false, state = 'ready', onRetry }: AccessoryChecklistProps) {
  const t = useT();
  const uid = useId();
  const answered = items.filter((item) => item.answer !== undefined || item.waived === true).length;
  const presentLabel = t(context === 'handover' ? 'gp.acc.packed' : 'gp.acc.cameBack');
  return (
    <StateGate state={state} onRetry={onRetry}>
      {items.length === 0 ? (
        <EmptyState>
          <EmptyState.Body>{t('gp.acc.empty')}</EmptyState.Body>
        </EmptyState>
      ) : (
        <section data-accessory-checklist="" data-context={context} aria-label={t(context === 'handover' ? 'gp.handover.accessoriesTitle' : 'gp.return.accessoriesTitle')} className="flex flex-col gap-2">
          <p role="status" aria-live="polite" className="text-caption text-muted-foreground">
            {t('gp.acc.progress', { n: answered, total: items.length })}
          </p>
          <ul className="flex flex-col gap-2">
            {items.map((item) => {
              const waived = item.waived === true;
              const missingRequired = item.answer === 'missing' && item.required && context === 'handover' && !waived;
              const missingReturn = item.answer === 'missing' && context === 'return';
              return (
                <li key={item.id} className="flex flex-col gap-2 rounded-sm border border-border bg-card p-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span id={`acc-${uid}-${item.id}`} className="text-body">
                      {item.name}
                    </span>
                    {item.required ? <span className="text-caption text-muted-foreground">{t('gp.acc.required')}</span> : null}
                    {waived ? (
                      <span className="inline-flex items-center gap-2 text-caption">
                        <Icon as={CircleCheck} size={16} className="text-success-icon" />
                        {item.waiveReason === undefined ? t('gp.acc.waived') : t('gp.acc.waivedFor', { reason: item.waiveReason })}
                      </span>
                    ) : null}
                  </div>
                  <RadioGroup
                    aria-labelledby={`acc-${uid}-${item.id}`}
                    orientation="horizontal"
                    className="flex flex-wrap gap-4"
                    value={waived ? '' : (item.answer ?? '')}
                    disabled={waived}
                    onValueChange={(next) => {
                      if (next === 'present' || next === 'missing') onAnswer(item.id, next);
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <RadioGroupItem value={PRESENT} id={`acc-${uid}-${item.id}-present`} />
                      <Label htmlFor={`acc-${uid}-${item.id}-present`}>{presentLabel}</Label>
                    </div>
                    <div className="flex items-center gap-2">
                      <RadioGroupItem value={MISSING} id={`acc-${uid}-${item.id}-missing`} />
                      <Label htmlFor={`acc-${uid}-${item.id}-missing`}>{t('gp.acc.missing')}</Label>
                    </div>
                  </RadioGroup>
                  {missingRequired ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="flex items-center gap-2 text-caption text-danger-subtle-foreground">
                        <Icon as={CircleAlert} size={16} className="shrink-0 text-danger-icon" />
                        {t('gp.handover.accMissing', { item: item.name })}
                      </p>
                      {canWaive && onWaive !== undefined ? (
                        <Button
                          size="sm"
                          variant="outline"
                          aria-disabled={offline ? true : undefined}
                          aria-label={t('gp.handover.accWaiveFor', { item: item.name })}
                          onClick={() => {
                            if (!offline) onWaive(item.id);
                          }}
                        >
                          {t('gp.handover.accWaive')}
                        </Button>
                      ) : (
                        <p className="text-caption text-muted-foreground">{t('gp.handover.accWaiveNeeds')}</p>
                      )}
                      {offline && canWaive ? <p className="text-caption text-muted-foreground">{t('common.offline.needsConnection')}</p> : null}
                    </div>
                  ) : null}
                  {missingReturn ? (
                    <p className="flex items-center gap-2 text-caption">
                      <Icon as={CircleAlert} size={16} className="shrink-0 text-warning-icon" />
                      {t('gp.return.accMissing', { item: item.name })}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </StateGate>
  );
}
