import { CircleAlert, CircleCheck, CircleHelp } from 'lucide-react';
import { useId } from 'react';
import { Icon } from '../../lib/icon.tsx';
import { StateGate } from '../../lib/state-gate.tsx';
import type { ViewState } from '../../lib/state-gate.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { Label } from '../../primitives/label.tsx';
import { RadioGroup, RadioGroupItem } from '../../primitives/radio-group.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../primitives/select.tsx';

const PASS: CheckResult = 'pass';
const FAIL: CheckResult = 'fail';

export const inspectionCheckKeys = ['powers_on', 'display', 'keyboard_trackpad', 'ports', 'battery', 'body'] as const;
export const inspectionFindingTypes = ['screen_damage', 'keyboard_trackpad_fault', 'port_damage', 'battery_fault', 'body_damage', 'wont_power_on', 'liquid_damage'] as const;
export const inspectionGrades = ['A', 'B', 'C', 'D'] as const;

export type InspectionCheckKey = (typeof inspectionCheckKeys)[number];
export type InspectionFindingType = (typeof inspectionFindingTypes)[number];
export type InspectionGrade = (typeof inspectionGrades)[number];
export type CheckResult = 'pass' | 'fail';

export interface InspectionChecklistProps {
  results: Partial<Record<InspectionCheckKey, CheckResult>>;
  onResultChange: (key: InspectionCheckKey, result: CheckResult) => void;
  findings: Partial<Record<InspectionCheckKey, InspectionFindingType>>;
  onFindingChange: (key: InspectionCheckKey, finding: InspectionFindingType) => void;
  grade?: InspectionGrade;
  onGradeChange: (grade: InspectionGrade) => void;
  state?: ViewState;
  onRetry?: () => void;
}

function isCheckResult(value: string): value is CheckResult {
  return value === 'pass' || value === 'fail';
}

function isFinding(value: string): value is InspectionFindingType {
  return (inspectionFindingTypes as readonly string[]).includes(value);
}

function isGrade(value: string): value is InspectionGrade {
  return (inspectionGrades as readonly string[]).includes(value);
}

// GP-026, GP-S09: nothing is pre-filled. A failed check asks for a finding from a closed list (no free text), and each finding then awaits a human decision.
// The outcome is derived from the answers and shown as an icon and words.
export function InspectionChecklist({ results, onResultChange, findings, onFindingChange, grade, onGradeChange, state = 'ready', onRetry }: InspectionChecklistProps) {
  const t = useT();
  const base = useId();
  const answered = inspectionCheckKeys.filter((key) => results[key] !== undefined).length;
  const failed = inspectionCheckKeys.some((key) => results[key] === 'fail');
  const outcome = failed ? 'failed' : answered === inspectionCheckKeys.length ? 'passed' : 'pending';
  const outcomeIcon = outcome === 'passed' ? CircleCheck : outcome === 'failed' ? CircleAlert : CircleHelp;
  const outcomeTone = outcome === 'passed' ? 'text-success-icon' : outcome === 'failed' ? 'text-danger-icon' : 'text-muted-foreground';
  return (
    <StateGate state={state} onRetry={onRetry}>
      <div data-inspection-checklist="" className="flex flex-col gap-4">
        <ul className="flex flex-col gap-2">
          {inspectionCheckKeys.map((key) => {
            const result = results[key];
            return (
              <li key={key} className="flex flex-col gap-2 rounded-sm border border-border bg-card p-2">
                <span id={`${base}-${key}`} className="text-body">
                  {t(`gp.inspect.check.${key}`)}
                </span>
                <RadioGroup
                  aria-labelledby={`${base}-${key}`}
                  orientation="horizontal"
                  className="flex flex-wrap gap-4"
                  value={result ?? ''}
                  onValueChange={(next) => {
                    if (isCheckResult(next)) onResultChange(key, next);
                  }}
                >
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value={PASS} id={`${base}-${key}-pass`} />
                    <Label htmlFor={`${base}-${key}-pass`}>{t('gp.inspect.pass')}</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value={FAIL} id={`${base}-${key}-fail`} />
                    <Label htmlFor={`${base}-${key}-fail`}>{t('gp.inspect.fail')}</Label>
                  </div>
                </RadioGroup>
                {result === 'fail' ? (
                  <div className="flex flex-col gap-2">
                    <Label htmlFor={`${base}-${key}-finding`} requirement="required">
                      {t('gp.inspect.finding')}
                    </Label>
                    <Select
                      value={findings[key] ?? ''}
                      onValueChange={(next) => {
                        if (isFinding(next)) onFindingChange(key, next);
                      }}
                    >
                      <SelectTrigger id={`${base}-${key}-finding`}>
                        <SelectValue placeholder={t('gp.inspect.findingPlaceholder')} />
                      </SelectTrigger>
                      <SelectContent>
                        {inspectionFindingTypes.map((type) => (
                          <SelectItem key={type} value={type}>
                            {t(`gp.inspect.findingType.${type}`)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div className="flex flex-col gap-2">
          <span id={`${base}-grade`} className="text-label">
            {t('gp.inspect.grade')}
          </span>
          <RadioGroup
            aria-labelledby={`${base}-grade`}
            className="flex flex-wrap gap-4"
            value={grade ?? ''}
            onValueChange={(next) => {
              if (isGrade(next)) onGradeChange(next);
            }}
          >
            {inspectionGrades.map((value) => (
              <div key={value} className="flex items-center gap-2">
                <RadioGroupItem value={value} id={`${base}-grade-${value}`} />
                <Label htmlFor={`${base}-grade-${value}`}>{t(`common.state.grade.${value}`)}</Label>
              </div>
            ))}
          </RadioGroup>
        </div>
        <p role="status" aria-live="polite" data-outcome={outcome} className="flex items-center gap-2 text-label">
          <Icon as={outcomeIcon} size={20} className={outcomeTone} />
          {t(`gp.inspect.outcome.${outcome}`)}
        </p>
      </div>
    </StateGate>
  );
}
