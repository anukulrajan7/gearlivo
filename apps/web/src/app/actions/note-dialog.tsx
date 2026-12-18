import { actionAddObservationSchema } from '@gearlivo/contracts';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, Label, cn, useT } from '@gearlivo/ui-web';
import { useState } from 'react';
import { useAction } from '../use-action.ts';
import { useActionGate } from './use-action-gate.ts';

const maxNote = 500;

export interface NoteDialogProps {
  readonly actionId: string;
  readonly eventId: string | undefined;
  readonly assigned: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onDone: () => void;
}

// SA-S08, SA-043, SA-044, SA-073: the one allowed free text. One note on one of your own events; no reply, no edit. Online-only in v1.
export function NoteDialog({ actionId, eventId, assigned, onOpenChange, onDone }: NoteDialogProps) {
  const t = useT();
  const note = useAction('action.addObservation');
  const gate = useActionGate(note.handle, 'action.addObservation', assigned);
  const [body, setBody] = useState('');
  const length = Array.from(body).length;
  const tooLong = length > maxNote;

  function change(next: boolean): void {
    if (!next) {
      note.clear();
      setBody('');
    }
    onOpenChange(next);
  }

  async function submit(): Promise<void> {
    if (!gate.allowed || eventId === undefined || tooLong) return;
    const parsed = actionAddObservationSchema.safeParse({ action_id: actionId, event_id: eventId, body });
    if (!parsed.success) return;
    const outcome = await note.run(parsed.data);
    if (outcome.kind === 'committed') {
      onDone();
      change(false);
    }
  }

  const failureKey = note.failure?.problem?.code === 'OBSERVATION_EXISTS' ? 'sa.error.observationExists' : note.failure?.copyKey;
  return (
    <Dialog open={eventId !== undefined} onOpenChange={change}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('sa.note.title')}</DialogTitle>
          <DialogDescription>{t('sa.timeline.noteHint')}</DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-2"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Label htmlFor="note-body">{t('sa.note.label')}</Label>
          <textarea
            id="note-body"
            value={body}
            aria-invalid={tooLong ? true : undefined}
            aria-describedby="note-counter"
            className={cn(
              'min-h-24 w-full rounded-sm border border-input bg-card px-2 py-2 text-body text-foreground outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:border-danger-border',
            )}
            onChange={(event) => {
              setBody(event.target.value);
            }}
          />
          <p id="note-counter" role="status" aria-live="polite" className={tooLong ? 'text-caption text-danger-subtle-foreground' : 'text-caption text-muted-foreground'}>
            {tooLong ? t('sa.note.tooLong') : t('sa.note.counter', { count: length })}
          </p>
          {failureKey === undefined ? null : (
            <p role="alert" className="text-caption text-danger-subtle-foreground">
              {t(failureKey)}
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
            <Button type="submit" aria-disabled={gate.allowed && length > 0 && !tooLong ? undefined : true} aria-busy={note.saving ? true : undefined}>
              {note.saving ? t('cmd.status.pending.saving') : t('sa.note.save')}
            </Button>
          </div>
          {gate.reasonKey === undefined ? null : <p className="text-caption text-muted-foreground">{t(gate.reasonKey)}</p>}
        </form>
      </DialogContent>
    </Dialog>
  );
}
