import { Ban, Circle, CircleCheck, CircleDot } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/cn.ts';
import { Icon } from '../../lib/icon.tsx';
import { StateGate } from '../../lib/state-gate.tsx';
import type { ViewState } from '../../lib/state-gate.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';
import { EmptyState } from '../empty-state/empty-state.tsx';

export type StepStatus = 'done' | 'current' | 'blocked' | 'todo';

export interface ActionStep {
  id: string;
  label: string;
  status: StepStatus;
  blockedReason?: string;
  evidence?: { count: number; required: number };
}

export interface ActionStepListProps {
  steps: readonly ActionStep[];
  onOpenStep?: (id: string) => void;
  state?: ViewState;
  onRetry?: () => void;
}

const GLYPH: Record<StepStatus, { icon: LucideIcon; tone: string }> = {
  done: { icon: CircleCheck, tone: 'text-success-icon' },
  current: { icon: CircleDot, tone: 'text-info-icon' },
  blocked: { icon: Ban, tone: 'text-danger-icon' },
  todo: { icon: Circle, tone: 'text-muted-foreground' },
};

// SA §6: the list says where the job is. Each step is an icon and a word, the current one carries aria-current="step".
// A step's evidence reads "x of y photos taken" and only stored photos are counted by the caller.
export function ActionStepList({ steps, onOpenStep, state = 'ready', onRetry }: ActionStepListProps) {
  const t = useT();
  return (
    <StateGate state={state} onRetry={onRetry}>
      {steps.length === 0 ? (
        <EmptyState>
          <EmptyState.Body>{t('sa.step.empty')}</EmptyState.Body>
        </EmptyState>
      ) : (
        <ol data-action-step-list="" className="flex flex-col gap-2">
          {steps.map((step) => {
            const glyph = GLYPH[step.status];
            return (
              <li
                key={step.id}
                aria-current={step.status === 'current' ? 'step' : undefined}
                className={cn('flex flex-wrap items-center gap-2 rounded-sm border border-border bg-card p-2', step.status === 'current' && 'border-primary')}
              >
                <Icon as={glyph.icon} size={20} className={cn('shrink-0', glyph.tone)} />
                <span className="text-body">{step.label}</span>
                <span className="text-caption text-muted-foreground">{t(`sa.step.status.${step.status}`)}</span>
                {step.evidence === undefined ? null : (
                  <span className="text-caption">{t('gp.handover.condEvidence', { count: step.evidence.count, required: step.evidence.required })}</span>
                )}
                {step.status === 'blocked' && step.blockedReason !== undefined ? <span className="text-caption">{step.blockedReason}</span> : null}
                {step.status === 'current' && onOpenStep !== undefined ? (
                  <Button size="sm" variant="outline" className="ml-auto" onClick={() => { onOpenStep(step.id); }}>
                    {t('sa.step.open')}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ol>
      )}
    </StateGate>
  );
}
