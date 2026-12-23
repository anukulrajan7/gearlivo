import { chargeApproveSchema, chargeRejectReasons, chargeRejectSchema } from '@gearlivo/contracts';
import type { ChargeDetail, ChargeReject } from '@gearlivo/contracts';
import { memberListQuery, selectTeam } from '@gearlivo/sdk';
import { useAction, useCharge, useMoneyAbilities, useMoneyCommands, useQuery, useRental, useSession, useSyncStatus } from '@gearlivo/sdk/react';
import {
  Button,
  ConfirmDangerous,
  DisabledReason,
  ErrorState,
  EvidenceGrid,
  Label,
  LoadingSkeleton,
  MoneyAmount,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StateBadge,
  useT,
} from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useOrgDateText } from '../org-date.ts';
import { rentalLabel } from '../rentals/labels.ts';
import { badges, unitById, useMoneyText } from '../rentals/money-text.ts';
import { SoloApprovalDialog } from '../rentals/solo-approval-dialog.tsx';
import type { SoloApproval } from '../rentals/solo-approval-dialog.tsx';
import { useOnlineGate } from '../use-command-gate.ts';
import type { CommandGate } from '../use-command-gate.ts';
import { useMoneyAction } from '../use-money-action.ts';
import type { MoneyOutcome } from '../use-money-action.ts';
import type { Failure } from '../errors.ts';

const reasonId = 'charge-reject-reason';
// `withdrawn` is what a proposer sends; an approver who rejects picks one of the others.
const withdrawal: ChargeReject['reason_code'] = 'withdrawn';
const rejectReasons = chargeRejectReasons.filter((reason) => reason !== withdrawal);

// The money copy speaks of recording an entry; a decision gets its own words.
const decisionKeys: Readonly<Record<string, string>> = {
  'rf.money.noAnswer': 'rf.review.noAnswer',
  'rf.money.earlierAttempt': 'rf.review.earlierAttempt',
  'rf.money.refusedRepeat': 'rf.review.refusedRepeat',
};

// No answer, or a repeat refused as a whole request: the decision may be saved.
function unconfirmed(outcome: MoneyOutcome): boolean {
  return outcome.kind === 'network-error' || outcome.kind === 'transient' || outcome.kind === 'refused-repeat';
}

function copyKeyOf(failure: Failure): string {
  if (failure.problem?.extensions?.['solo_eligible'] === true) return 'wsp.error.soloEligible';
  return failure.problem?.extensions?.['reason'] === 'separation_of_duties' ? 'sa.error.selfApproval' : (decisionKeys[failure.copyKey] ?? failure.copyKey);
}

function reasonOf(gate: CommandGate): string | undefined {
  return gate.reason === 'needs-connection' ? 'common.offline.needsConnection' : gate.reasonKey;
}

type SectionHeading = 'h2' | 'h3';

function Section({ title, heading: Heading, children }: { readonly title: string; readonly heading: SectionHeading; readonly children: ReactNode }) {
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <Heading className="text-label">{title}</Heading>
      {children}
    </section>
  );
}

function Fact({ term, children }: { readonly term: string; readonly children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline gap-2 text-body">
      <dt className="text-muted-foreground">{term}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function DecisionButton({ label, reasonKey, variant, pending, onClick }: { readonly label: string; readonly reasonKey: string | undefined; readonly variant: 'default' | 'outline'; readonly pending?: boolean; readonly onClick: () => void }) {
  const t = useT();
  return (
    <DisabledReason variant="inline" disabled={reasonKey !== undefined}>
      <DisabledReason.Target>
        <Button variant={variant} disabled={pending === true} onClick={() => { if (reasonKey === undefined) onClick(); }}>
          {label}
        </Button>
      </DisabledReason.Target>
      <DisabledReason.Text>{reasonKey === undefined ? '' : t(reasonKey)}</DisabledReason.Text>
    </DisabledReason>
  );
}

function ActionEvidenceGrid({ actionId }: { readonly actionId: string }) {
  const t = useT();
  const action = useAction(actionId);
  const evidence = action.data?.evidence ?? [];
  return <EvidenceGrid items={evidence.map((item, index) => ({ id: item.id, alt: t('rf.review.photo', { n: index + 1 }), status: item.status }))} state={action.loading ? 'loading' : 'ready'} />;
}

// No read lists a discrepancy or a finding, so only the reference can be shown for those (slice 3 plan, section 6).
function LinkedEvidence({ charge, heading }: { readonly charge: ChargeDetail; readonly heading: SectionHeading }) {
  const t = useT();
  const unreadable = [
    charge.discrepancy_id === null ? undefined : t('rf.review.discrepancy', { id: charge.discrepancy_id }),
    charge.finding_id === null ? undefined : t('rf.review.finding', { id: charge.finding_id }),
  ].filter((line) => line !== undefined);
  return (
    <Section heading={heading} title={t('rf.review.evidence')}>
      {unreadable.map((line) => (
        <p key={line} className="text-body break-all">
          {line}
        </p>
      ))}
      {unreadable.length === 0 ? null : <p className="text-caption text-muted-foreground">{t('rf.review.linkNotShown')}</p>}
      {charge.action_id === null ? null : <ActionEvidenceGrid actionId={charge.action_id} />}
      {unreadable.length === 0 && charge.action_id === null ? <p className="text-body text-muted-foreground">{t('rf.review.noLink')}</p> : null}
    </Section>
  );
}

function Decided({ charge, nameOf }: { readonly charge: ChargeDetail; readonly nameOf: (id: string | null) => string }) {
  const t = useT();
  const dateText = useOrgDateText();
  const withdrawn = charge.decision_reason === withdrawal;
  const state =
    charge.state === 'reversed' ? 'reversed' : charge.state === 'rejected' ? (withdrawn ? 'withdrawn' : 'rejected') : charge.approver_type === 'system' ? 'auto' : 'approved';
  return (
    <div data-decided="" className="flex flex-col gap-2 rounded-md border border-border p-4">
      <p className="text-label">{t('rf.review.state', { state })}</p>
      {charge.decided_at === null || charge.approver_type === 'system' ? null : (
        <p className="text-caption text-muted-foreground">{t('rf.review.decidedBy', { name: nameOf(charge.decided_by), date: dateText(charge.decided_at) })}</p>
      )}
      {state === 'rejected' && charge.decision_reason !== null ? <p className="text-body">{t('rf.review.rejectedReason', { reason: t('rf.review.rejectReason', { reason: charge.decision_reason }) })}</p> : null}
      {charge.self_approved ? <StateBadge {...badges.selfApproved} /> : null}
    </div>
  );
}

interface ChargeReviewProps {
  readonly chargeId: string;
  /** One level under the title of the page or sheet it sits in. */
  readonly heading: SectionHeading;
  /** Called once the server has committed the decision, with the copy key that says what happened and the rental it belongs to. */
  readonly onDecided: (noticeKey: string, rentalId: string) => void;
  /** Called instead of `onDecided` when the answer arrives after this review was closed: the page may read again, but must not move or speak for another review. */
  readonly onLateDecision?: () => void;
}

// RF-S08: what changed and who decides. The read is online only, every command is online only, and the server decides again on each one (RF-026, RF-027, RF-054).
export function ChargeReview({ chargeId, heading, onDecided, onLateDecision }: ChargeReviewProps) {
  const t = useT();
  const money = useMoneyText();
  const dateText = useOrgDateText();
  const { userId } = useSession();
  const abilities = useMoneyAbilities();
  const commands = useMoneyCommands();
  const connected = useSyncStatus().input.connected;
  const read = useCharge(chargeId);
  const charge = read.result?.kind === 'ok' ? read.result.data : undefined;
  const rental = useRental(charge?.rental_id ?? '');
  const team = useQuery(memberListQuery(), selectTeam);
  const approve = useMoneyAction(commands.charge.approve);
  const reject = useMoneyAction(commands.charge.reject);
  const approveScope = `charge.approve:${chargeId}`;
  const rejectScope = `charge.reject:${chargeId}`;
  const approving = approve.pendingFor(approveScope);
  const rejectPending = reject.pendingFor(rejectScope);
  const approveFailure = approve.failureFor(approveScope);
  const rejectFailure = reject.failureFor(rejectScope);
  const gate = useOnlineGate(true);
  const [soloOpen, setSoloOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState<ChargeReject['reason_code'] | undefined>(undefined);
  const [reasonMissing, setReasonMissing] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const failure = approveFailure ?? rejectFailure;
  // Also shown when the charge cannot be read again, which is likely right after no answer.
  const failureLine =
    failure === undefined ? null : (
      <p role="alert" className="text-caption text-danger-subtle-foreground">
        {t(copyKeyOf(failure))}
      </p>
    );
  const offline = !connected || read.result?.kind === 'offline';
  if (offline) {
    const needs = 'common.offline.needsConnection';
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="text-body">{t('rf.offline.unavailable')}</p>
        {connected ? <ErrorState variant="inline" onRetry={read.refresh} /> : null}
        {failureLine}
        <div className="flex flex-wrap items-start gap-2">
          {abilities.approveChargePossible ? <DecisionButton label={t('rf.review.approve')} variant="default" reasonKey={needs} onClick={() => undefined} /> : null}
          {abilities.rejectAnyCharge || abilities.withdrawOwnCharge ? <DecisionButton label={t('rf.review.reject')} variant="outline" reasonKey={needs} onClick={() => undefined} /> : null}
        </div>
      </div>
    );
  }
  if (read.result === undefined) return <LoadingSkeleton shape="line" count={4} />;
  if (read.result.kind === 'forbidden') return <p role="status" className="text-body">{t('shl.notAvailable.403')}</p>;
  if (read.result.kind === 'missing') return <p role="status" className="text-body">{t('shl.notAvailable.404')}</p>;
  if (charge === undefined) {
    return (
      <div className="flex flex-col gap-4">
        <ErrorState variant="inline" onRetry={read.refresh} />
        {failureLine}
      </div>
    );
  }

  const rentalId = charge.rental_id;
  const names = new Map(team.data.map((member) => [member.userId, member.displayName]));
  const nameOf = (id: string | null): string => (id === null ? t('rf.review.teammate') : id === userId ? t('rf.review.you') : (names.get(id) ?? t('rf.review.teammate')));
  const unit = unitById(rental.data?.lines ?? [], charge.rental_line_id);
  const customer = rental.data?.customerName ?? undefined;
  const own = charge.proposed_by !== null && charge.proposed_by === userId;
  const cancelled = rental.data?.status === 'cancelled';
  const open = charge.state === 'proposed';
  const mayApprove = open && abilities.approveChargePossible;
  const mayReject = open && (own ? abilities.withdrawOwnCharge : abilities.rejectAnyCharge);
  const approveReason = cancelled ? 'rf.charge.cancelledProposal' : own && !charge.solo_eligible ? 'sa.approval.proposerReason' : reasonOf(gate);

  function finish(noticeKey: string): void {
    if (!mounted.current) {
      onLateDecision?.();
      return;
    }
    read.refresh();
    onDecided(noticeKey, rentalId);
  }

  async function sendApproval(approval: SoloApproval | undefined): Promise<void> {
    const payload = chargeApproveSchema.parse({ charge_id: chargeId, ...(approval === undefined ? {} : { soloApproval: approval }) });
    const outcome = await approve.run(approveScope, payload);
    if (outcome === undefined) return;
    if (outcome.kind === 'committed') {
      setSoloOpen(false);
      finish('rf.charge.approved');
      return;
    }
    if (unconfirmed(outcome)) read.refresh();
    if (outcome.kind !== 'rejected') return;
    // The list said a second person was needed, or the reverse: the server is the authority, so ask for the reason or read the charge again.
    const soloAsked = approval === undefined && outcome.problem.extensions?.['solo_eligible'] === true;
    setSoloOpen(soloAsked);
    if (!soloAsked) read.refresh();
  }

  async function sendRejection(code: ChargeReject['reason_code']): Promise<void> {
    const outcome = await reject.run(rejectScope, chargeRejectSchema.parse({ charge_id: chargeId, reason_code: code }));
    if (outcome === undefined) return;
    if (outcome.kind === 'committed') {
      setRejecting(false);
      finish(own ? 'rf.review.withdrawn' : 'rf.review.rejected');
      return;
    }
    if (outcome.kind === 'rejected') setRejecting(false);
    if (outcome.kind === 'rejected' || unconfirmed(outcome)) read.refresh();
  }

  const evaluation = charge.approval;

  return (
    <div className="flex flex-col gap-6" data-charge-review="">
      <Section heading={heading} title={t('rf.review.what')}>
        <p className="text-title-card">{unit === undefined ? t('rf.charge.kind', { kind: charge.kind }) : `${t('rf.charge.kind', { kind: charge.kind })} · ${unit}`}</p>
        <dl className="flex flex-col gap-2">
          <Fact term={t('rf.review.rental')}>
            <Link to="/rentals/$rentalId" params={{ rentalId: charge.rental_id }} className="text-link underline">
              {rentalLabel(charge.rental_id)}
            </Link>
          </Fact>
          {unit === undefined ? null : <Fact term={t('rf.charge.line')}>{unit}</Fact>}
          {customer === undefined ? null : <Fact term={t('rf.review.customer')}>{customer}</Fact>}
          <Fact term={t('rf.review.proposedBy')}>{nameOf(charge.proposed_by)}</Fact>
          <Fact term={t('rf.review.proposedOn')}>{dateText(charge.proposed_at)}</Fact>
          {charge.note === null ? null : <Fact term={t('rf.review.note')}>{charge.note}</Fact>}
        </dl>
      </Section>
      <Section heading={heading} title={t('rf.payment.amount')}>
        <dl className="flex flex-col gap-2">
          <Fact term={t('rf.review.estimate')}>{charge.estimate_paise === null ? t('rf.review.noEstimate') : <MoneyAmount paise={charge.estimate_paise} />}</Fact>
          <Fact term={t('rf.review.proposedAmount')}>
            <MoneyAmount paise={charge.amount_paise} />
            {charge.kind === 'tax' ? null : <span className="text-caption text-muted-foreground"> {t('rf.gst.excl')}</span>}
          </Fact>
          {charge.amount_reason === null ? null : <Fact term={t('rf.charge.reason')}>{t(`rf.charge.reason.${charge.amount_reason}`)}</Fact>}
        </dl>
      </Section>
      <LinkedEvidence charge={charge} heading={heading} />
      {evaluation === null ? null : (
        <Section heading={heading} title={t('rf.review.policy')}>
          <p className="text-body">{t('rf.review.policyReason', { reason: evaluation.reason, threshold: evaluation.threshold_paise === null ? '' : money(evaluation.threshold_paise) })}</p>
          {evaluation.policy_version === null ? null : <p className="text-caption text-muted-foreground">{t('rf.review.policyVersion', { n: evaluation.policy_version })}</p>}
        </Section>
      )}
      {open ? null : <Decided charge={charge} nameOf={nameOf} />}
      {open && cancelled ? <p role="status" className="text-body">{t('rf.charge.cancelledProposal')}</p> : null}
      {mayApprove || mayReject ? (
        <div className="flex flex-wrap items-start gap-2">
          {mayApprove ? (
            <DecisionButton
              label={approving ? t('rf.review.approving') : t('rf.review.approve')}
              variant="default"
              pending={approving}
              reasonKey={approveReason}
              onClick={() => {
                approve.clear();
                reject.clear();
                if (own) setSoloOpen(true);
                else void sendApproval(undefined);
              }}
            />
          ) : null}
          {mayReject ? (
            <DecisionButton
              label={t(own ? 'rf.review.withdraw' : 'rf.review.reject')}
              variant="outline"
              pending={rejectPending}
              reasonKey={reasonOf(gate)}
              onClick={() => {
                approve.clear();
                reject.clear();
                setReason(undefined);
                setReasonMissing(false);
                setRejecting(true);
              }}
            />
          ) : null}
        </div>
      ) : null}
      {soloOpen || rejecting ? null : failureLine}
      <ConfirmDangerous
        open={rejecting}
        onOpenChange={setRejecting}
        onConfirm={() => {
          const code = own ? withdrawal : reason;
          if (code === undefined) {
            setReasonMissing(true);
            return;
          }
          void sendRejection(code);
        }}
      >
        <ConfirmDangerous.Title>{t(own ? 'rf.review.withdrawTitle' : 'rf.review.rejectTitle')}</ConfirmDangerous.Title>
        <ConfirmDangerous.Consequence>{t('rf.review.rejectConsequence')}</ConfirmDangerous.Consequence>
        {own ? null : (
          <div className="flex w-full flex-col gap-2 text-left">
            <Label htmlFor={reasonId} requirement="required">
              {t('rf.reverse.reason')}
            </Label>
            <Select
              value={reason ?? ''}
              onValueChange={(next) => {
                setReason(rejectReasons.find((code) => code === next));
                setReasonMissing(false);
              }}
            >
              <SelectTrigger id={reasonId} aria-invalid={reasonMissing ? true : undefined} aria-describedby={reasonMissing ? `${reasonId}-error` : undefined}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {rejectReasons.map((code) => (
                  <SelectItem key={code} value={code}>
                    {t('rf.review.rejectReason', { reason: code })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {reasonMissing ? (
              <p id={`${reasonId}-error`} role="alert" className="text-caption text-danger-subtle-foreground">
                {t('rf.reverse.pickReason')}
              </p>
            ) : null}
          </div>
        )}
        {rejectFailure === undefined ? null : (
          <p role="alert" className="w-full text-caption text-danger-subtle-foreground">
            {t(copyKeyOf(rejectFailure))}
          </p>
        )}
        <ConfirmDangerous.Cancel />
        <ConfirmDangerous.Confirm disabled={rejectPending}>{t(own ? 'rf.review.withdraw' : 'rf.review.reject')}</ConfirmDangerous.Confirm>
      </ConfirmDangerous>
      <SoloApprovalDialog
        open={soloOpen}
        onOpenChange={setSoloOpen}
        title={t('rf.review.soloTitle')}
        body={t('rf.review.soloBody')}
        pending={approving}
        failureKey={approveFailure === undefined ? undefined : copyKeyOf(approveFailure)}
        onSubmit={(approval) => {
          void sendApproval(approval);
        }}
      />
    </div>
  );
}
