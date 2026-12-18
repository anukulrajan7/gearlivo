import type { HandoverAckView, LinkClient } from '@gearlivo/sdk/link';
import { TermsAcceptance, useT } from '@gearlivo/ui-web';
import { useRef, useState } from 'react';
import { minutesFor } from './-link-states.tsx';

export interface LinkAckProps {
  readonly client: LinkClient;
  readonly token: string;
  readonly grant: string | undefined;
  readonly view: HandoverAckView;
  readonly onDone: (outcome: 'done' | 'already') => void;
  readonly onInvalid: () => void;
  readonly onCodeRequired: () => void;
}

type Problem = { readonly kind: 'name' | 'forbidden' | 'failed' | 'offline' } | { readonly kind: 'limited'; readonly seconds: number } | undefined;

// GP-S10: device, accessories, pinned terms version, full name, one confirm. The command id is made once per page, so a retry after a lost answer replays the stored result (LNK-026).
export function LinkAck({ client, token, grant, view, onDone, onInvalid, onCodeRequired }: LinkAckProps) {
  const t = useT();
  const [name, setName] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const commandId = useRef(globalThis.crypto.randomUUID());

  async function confirm(): Promise<void> {
    if (pending || !accepted) return;
    if (name.trim() === '') {
      setProblem({ kind: 'name' });
      return;
    }
    setPending(true);
    setProblem(undefined);
    const result = await client.acknowledge(token, { commandId: commandId.current, rentalLineId: view.rentalLineId, signerName: name.trim(), acceptTerms: accepted, grant });
    setPending(false);
    switch (result.kind) {
      case 'done':
        onDone('done');
        return;
      case 'already-acknowledged':
        onDone('already');
        return;
      case 'invalid':
        onInvalid();
        return;
      case 'code-required':
        onCodeRequired();
        return;
      case 'validation-failed':
        setProblem({ kind: 'name' });
        return;
      case 'rate-limited':
        setProblem({ kind: 'limited', seconds: result.retryAfterSeconds });
        return;
      case 'forbidden':
        setProblem({ kind: 'forbidden' });
        return;
      case 'offline':
        setProblem({ kind: 'offline' });
        return;
      case 'failed':
        setProblem({ kind: 'failed' });
    }
  }

  const accessories = view.accessories.map((item) => (item.quantity > 1 ? `${item.name} × ${String(item.quantity)}` : item.name));
  const alert =
    problem === undefined || problem.kind === 'name'
      ? undefined
      : problem.kind === 'limited'
        ? t('lnk.error.tooMany', { minutes: minutesFor(problem.seconds) })
        : problem.kind === 'forbidden'
          ? t('gp.ack.forbidden')
          : problem.kind === 'offline'
            ? t('shl.link.offline.body')
            : t('gp.ack.failed');

  return (
    <div className="flex flex-col gap-4">
      <TermsAcceptance
        version={view.termsVersion ?? '-'}
        {...(view.termsVersion === null ? {} : { termsHref: `/l/terms/${encodeURIComponent(view.termsVersion)}` })}
        accepted={accepted}
        onAcceptedChange={setAccepted}
        units={[{ id: view.rentalLineId, model: view.model, serial: `…${view.serialLast4}`, accessories }]}
        name={name}
        onNameChange={(next) => {
          setName(next);
          if (problem?.kind === 'name') setProblem(undefined);
        }}
        nameError={problem?.kind === 'name'}
        status={pending ? 'pending' : 'ready'}
        onConfirm={() => {
          void confirm();
        }}
      />
      {alert === undefined ? null : (
        <p role="alert" className="text-body text-danger-subtle-foreground">
          {alert}
        </p>
      )}
    </div>
  );
}
