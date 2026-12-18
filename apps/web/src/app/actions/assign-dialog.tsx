import { actionAssignSchema } from '@gearlivo/contracts';
import { useAssignableMembers } from '@gearlivo/sdk/react';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, useT, useUi } from '@gearlivo/ui-web';
import { useState } from 'react';
import { FieldError, errorIdOf } from '../form-field.tsx';
import { useAction } from '../use-action.ts';
import { zonedLocalToIso } from './zoned-time.ts';
import { useActionGate } from './use-action-gate.ts';

const assigneeId = 'assign-assignee';
const dueId = 'assign-due';
const pickKey = 'sa.assign.pick';
const pastKey = 'sa.assign.dueInPast';

export interface AssignDialogProps {
  readonly actionId: string;
  readonly type: string;
  readonly rowVersion: number;
  readonly reassign: boolean;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onDone: () => void;
}

// SA-S06, SA-033..036: only members whose role can run the type are offered, each with their open count. Online-only (CMD-004).
export function AssignDialog({ actionId, type, rowVersion, reassign, open, onOpenChange, onDone }: AssignDialogProps) {
  const t = useT();
  const { orgTimeZone } = useUi();
  const assign = useAction('action.assign');
  const gate = useActionGate(assign.handle, 'action.assign');
  const members = useAssignableMembers(type);
  const [assignee, setAssignee] = useState<string | undefined>(undefined);
  const [due, setDue] = useState('');
  const [missing, setMissing] = useState<'assignee' | 'past' | undefined>(undefined);

  function change(next: boolean): void {
    if (!next) {
      assign.clear();
      setMissing(undefined);
    }
    onOpenChange(next);
  }

  async function submit(): Promise<void> {
    if (!gate.allowed) return;
    const dueAt = zonedLocalToIso(due, orgTimeZone);
    const problem = assignee === undefined ? 'assignee' : dueAt === undefined || Date.parse(dueAt) <= Date.now() ? 'past' : undefined;
    const parsed = actionAssignSchema.safeParse({ action_id: actionId, expected_version: rowVersion, assignee_id: assignee, due_at: dueAt });
    if (problem !== undefined || !parsed.success) {
      setMissing(problem ?? 'past');
      return;
    }
    setMissing(undefined);
    const outcome = await assign.run(parsed.data);
    if (outcome.kind === 'committed') {
      onDone();
      change(false);
    }
  }

  const title = reassign ? t('sa.assign.titleReassign') : t('sa.assign.title');
  const failure = assign.failure;
  const failureKey = failure?.problem?.code === 'ASSIGNEE_INELIGIBLE' ? 'sa.error.assigneeIneligible' : failure?.copyKey;
  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('sa.assign.due')}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor={assigneeId} requirement="required">
              {t('sa.assign.assignee')}
            </Label>
            {members.data.length === 0 && !members.loading ? (
              <p className="text-body text-muted-foreground">{t('sa.assign.noMembers')}</p>
            ) : (
              <Select value={assignee ?? ''} onValueChange={setAssignee}>
                <SelectTrigger id={assigneeId} aria-invalid={missing === 'assignee' ? true : undefined} aria-describedby={missing === 'assignee' ? errorIdOf(assigneeId) : undefined}>
                  <SelectValue placeholder={t('sa.assign.pick')} />
                </SelectTrigger>
                <SelectContent>
                  {members.data.map((member) => (
                    <SelectItem key={member.userId} value={member.userId}>
                      {member.name} · {t('sa.assign.openCount', { count: member.openCount })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <FieldError fieldId={assigneeId} messageKey={missing === 'assignee' ? pickKey : undefined} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={dueId} requirement="required">
              {t('sa.assign.due')}
            </Label>
            <Input
              id={dueId}
              type="datetime-local"
              value={due}
              aria-invalid={missing === 'past' ? true : undefined}
              aria-describedby={missing === 'past' ? errorIdOf(dueId) : undefined}
              onChange={(event) => {
                setDue(event.target.value);
              }}
            />
            <FieldError fieldId={dueId} messageKey={missing === 'past' ? pastKey : undefined} />
          </div>
          {failureKey === undefined ? null : (
            <p role="alert" className="text-caption text-danger-subtle-foreground">
              {t(failureKey, { name: '' })}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                change(false);
              }}
            >
              {t('common.action.cancel')}
            </Button>
            <Button type="submit" aria-disabled={gate.allowed ? undefined : true} aria-busy={assign.saving ? true : undefined}>
              {assign.saving ? t('cmd.status.pending.saving') : title}
            </Button>
          </div>
          {gate.reasonKey === undefined ? null : <p className="text-caption text-muted-foreground">{t(gate.reasonKey)}</p>}
        </form>
      </DialogContent>
    </Dialog>
  );
}
