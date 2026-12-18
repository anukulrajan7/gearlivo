import { useSyncStatus } from '@gearlivo/sdk/react';
import type { Slice2Outcome } from '@gearlivo/sdk';
import type { Problem } from '@gearlivo/contracts';
import { Button, Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, Input, useT } from '@gearlivo/ui-web';
import { useState } from 'react';
import { copyKeyForProblem } from '../errors.ts';

// GP-064: the counter never queues. Every command answers with what the server said.
export type Sent =
  | { readonly kind: 'ok'; readonly result: Readonly<Record<string, unknown>> }
  | { readonly kind: 'rejected'; readonly problem: Problem }
  | { readonly kind: 'offline' }
  // `commandId` is the id of an attempt that may have reached the server; a retry sends it again (CMD-010).
  | { readonly kind: 'failed'; readonly commandId: string | undefined };

export function toSent(outcome: Slice2Outcome): Sent {
  switch (outcome.kind) {
    case 'committed':
      return { kind: 'ok', result: outcome.result ?? {} };
    case 'rejected':
      return { kind: 'rejected', problem: outcome.problem };
    case 'OFFLINE_REQUIRED':
      return { kind: 'offline' };
    case 'network-error':
    case 'reauth':
    case 'transient':
    case 'update-required':
      return { kind: 'failed', commandId: outcome.commandId };
    case 'invalid':
    case 'not-signed-in':
    case 'queued':
    case 'unknown-type':
      return { kind: 'failed', commandId: undefined };
  }
}

export const online = { online: true } as const;

export function retryOptions(commandId: string | undefined): { readonly online: true; readonly commandId?: string } {
  return commandId === undefined ? online : { online: true, commandId };
}

export function useConnected(): boolean {
  return useSyncStatus().input.connected;
}

export function problemText(t: ReturnType<typeof useT>, problem: Problem): string {
  return t(copyKeyForProblem(problem));
}

export function textOf(result: Readonly<Record<string, unknown>>, key: string): string | undefined {
  const value = result[key];
  return typeof value === 'string' ? value : undefined;
}

// GP-065: "Use my phone". The link carries no token and no data (SHL-055); the QR image is not drawn here, the link is copied.
export function UseMyPhone({ actionId }: { readonly actionId: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/open/action/${actionId}`;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">{t('gp.counter.usePhone')}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('gp.counter.phoneTitle')}</DialogTitle>
          <DialogDescription>{t('gp.counter.phoneBody')}</DialogDescription>
        </DialogHeader>
        <Input readOnly value={link} aria-label={t('gp.counter.phoneTitle')} />
        <Button
          onClick={() => {
            void window.navigator.clipboard.writeText(link).then(() => {
              setCopied(true);
            });
          }}
        >
          {copied ? t('gp.counter.phoneCopied') : t('gp.counter.phoneCopy')}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
