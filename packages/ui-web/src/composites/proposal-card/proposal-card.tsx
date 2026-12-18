import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { StateGate } from '../../lib/state-gate.tsx';
import type { ViewState } from '../../lib/state-gate.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';
import { Card, CardHeader, CardTitle } from '../../primitives/card.tsx';
import { Label } from '../../primitives/label.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../primitives/select.tsx';
import { ConfirmDangerous } from '../confirm-dangerous/confirm-dangerous.tsx';
import { DisabledReason } from '../disabled-reason/disabled-reason.tsx';

export const proposalRejectReasons = ['wrong_amount', 'not_justified', 'duplicate', 'withdrawn'] as const;
export type ProposalRejectReason = (typeof proposalRejectReasons)[number];

export interface ProposalCardProps {
  title: string;
  proposedBy: string;
  proposedAt?: string;
  children: ReactNode;
  reasonCodes: readonly ProposalRejectReason[];
  canDecide: boolean;
  isProposer?: boolean;
  onApprove: () => void;
  onReject: (reasonCode: ProposalRejectReason) => void;
  approveLabel?: string;
  pending?: boolean;
  offline?: boolean;
  state?: ViewState;
  onRetry?: () => void;
}

// SA-S04, GP-S11: approve is one tap, reject asks for a typed reason inside a confirm. The proposer sees the reason they cannot approve, and nobody without permission sees the buttons.
export function ProposalCard({
  title,
  proposedBy,
  proposedAt,
  children,
  reasonCodes,
  canDecide,
  isProposer = false,
  onApprove,
  onReject,
  approveLabel,
  pending = false,
  offline = false,
  state = 'ready',
  onRetry,
}: ProposalCardProps) {
  const t = useT();
  const base = useId();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState<ProposalRejectReason | undefined>(undefined);
  const [reasonMissing, setReasonMissing] = useState(false);
  const blockedReason = offline ? t('common.offline.needsConnection') : isProposer ? t('sa.approval.proposerReason') : undefined;
  return (
    <StateGate state={state} shape="card" rows={1} onRetry={onRetry}>
      <Card data-proposal-card="" role="group" aria-labelledby={`${base}-title`}>
        <CardHeader>
          <CardTitle id={`${base}-title`}>{title}</CardTitle>
          <p className="text-caption text-muted-foreground">
            {proposedAt === undefined ? t('sa.proposal.by', { name: proposedBy }) : t('gp.deposit.proposedBy', { name: proposedBy, time: proposedAt })}
          </p>
        </CardHeader>
        <div className="text-body">{children}</div>
        {canDecide ? (
          <div className="flex flex-wrap items-start gap-2">
            <DisabledReason variant="inline" disabled={blockedReason !== undefined}>
              <DisabledReason.Target>
                <Button disabled={pending} onClick={onApprove}>
                  {approveLabel ?? t('sa.approval.approve')}
                </Button>
              </DisabledReason.Target>
              <DisabledReason.Text>{blockedReason}</DisabledReason.Text>
            </DisabledReason>
            <Button
              variant="outline"
              disabled={pending}
              onClick={() => {
                setReason(undefined);
                setReasonMissing(false);
                setRejecting(true);
              }}
            >
              {t('sa.approval.reject')}
            </Button>
          </div>
        ) : (
          <p className="text-caption text-muted-foreground">{t('common.disabled.noPermission')}</p>
        )}
        <ConfirmDangerous
          open={rejecting}
          onOpenChange={setRejecting}
          needsConnection={offline}
          onConfirm={() => {
            if (reason === undefined) {
              setReasonMissing(true);
              return;
            }
            onReject(reason);
            setRejecting(false);
          }}
        >
          <ConfirmDangerous.Title>{t('sa.approval.rejectTitle')}</ConfirmDangerous.Title>
          <ConfirmDangerous.Consequence>{t('sa.approval.rejectConsequence')}</ConfirmDangerous.Consequence>
          <div className="flex w-full flex-col gap-2 text-left">
            <Label htmlFor={`${base}-reason`} requirement="required">
              {t('sa.approval.rejectReason')}
            </Label>
            <Select
              value={reason ?? ''}
              onValueChange={(next) => {
                setReason(proposalRejectReasons.find((code) => code === next));
                setReasonMissing(false);
              }}
            >
              <SelectTrigger id={`${base}-reason`} aria-invalid={reasonMissing ? true : undefined} aria-describedby={reasonMissing ? `${base}-reason-error` : undefined}>
                <SelectValue placeholder={t('sa.approval.rejectReasonPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {reasonCodes.map((code) => (
                  <SelectItem key={code} value={code}>
                    {t(`sa.reject.reason.${code}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {reasonMissing ? (
              <p id={`${base}-reason-error`} role="alert" className="text-caption text-danger-subtle-foreground">
                {t('sa.approval.rejectReasonRequired')}
              </p>
            ) : null}
          </div>
          <ConfirmDangerous.Cancel />
          <ConfirmDangerous.Confirm>{t('sa.approval.reject')}</ConfirmDangerous.Confirm>
        </ConfirmDangerous>
      </Card>
    </StateGate>
  );
}
