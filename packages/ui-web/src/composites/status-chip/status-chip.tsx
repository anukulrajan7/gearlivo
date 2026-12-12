import { CircleAlert, CircleCheck, CloudCheck, CloudOff, Loader, LogIn, Send, Clock } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { createContext, use, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import { Icon } from '../../lib/icon.tsx';
import { useT } from '../../lib/ui-context.tsx';

export type CommandStatus = 'pending' | 'queued' | 'synced' | 'rejected';
export type SummaryState = 'synced' | 'sending' | 'waiting' | 'notAccepted' | 'signIn' | 'offline';

interface ChipView {
  label: string;
  icon: LucideIcon;
  tone: string;
  iconTone: string;
}

const ChipContext = createContext<ChipView | undefined>(undefined);

function useChip(): ChipView {
  const value = use(ChipContext);
  if (value === undefined) throw new Error('StatusChip parts live inside <StatusChip>.');
  return value;
}

const NEUTRAL = { tone: 'bg-neutral-subtle text-neutral-subtle-foreground', iconTone: 'text-neutral-icon' };
const INFO = { tone: 'bg-info-subtle text-info-subtle-foreground', iconTone: 'text-info-icon' };
const SUCCESS = { tone: 'bg-success-subtle text-success-subtle-foreground', iconTone: 'text-success-icon' };
const WARNING = { tone: 'bg-warning-subtle text-warning-subtle-foreground', iconTone: 'text-warning-icon' };
const DANGER = { tone: 'bg-danger-subtle text-danger-subtle-foreground', iconTone: 'text-danger-icon' };

export type StatusChipProps =
  | {
      variant?: 'inline' | 'row';
      status: CommandStatus;
      pendingVerb?: 'reserve' | 'save';
      announce?: boolean;
      reason?: string;
      code?: string;
      children?: ReactNode;
    }
  | {
      variant: 'summary';
      state: SummaryState;
      count?: number;
      announce?: boolean;
      children?: ReactNode;
    };

function CommandView(props: Extract<StatusChipProps, { status: CommandStatus }>, t: ReturnType<typeof useT>): ChipView {
  switch (props.status) {
    case 'pending':
      return {
        label: t(props.pendingVerb === 'reserve' ? 'cmd.status.pending.reserving' : 'cmd.status.pending.saving'),
        icon: Loader,
        ...INFO,
      };
    case 'queued':
      return { label: t('cmd.status.queued'), icon: Clock, ...WARNING };
    case 'synced':
      return { label: t('cmd.status.synced'), icon: CloudCheck, ...SUCCESS };
    case 'rejected':
      return { label: t('cmd.status.rejected', { reason: props.reason ?? '' }), icon: CircleAlert, ...DANGER };
  }
}

function SummaryView(state: SummaryState, count: number, t: ReturnType<typeof useT>): ChipView {
  switch (state) {
    case 'synced':
      return { label: t('shl.pill.synced'), icon: CircleCheck, ...SUCCESS };
    case 'sending':
      return { label: t('shl.pill.sending', { count }), icon: Send, ...INFO };
    case 'waiting':
      return { label: t('shl.pill.waiting', { count }), icon: Clock, ...WARNING };
    case 'notAccepted':
      return { label: t('shl.pill.notAccepted', { count }), icon: CircleAlert, ...DANGER };
    case 'signIn':
      return { label: t('shl.pill.signIn'), icon: LogIn, ...WARNING };
    case 'offline':
      return { label: t('shl.sync.offline'), icon: CloudOff, ...NEUTRAL };
  }
}

// DS-015: only a chip with `announce` owns a live region (default: the summary variant, the one device-wide indicator).
// The region is empty on mount, so only later changes are spoken. DS-014: icon and word together.
export function StatusChip(props: StatusChipProps) {
  const t = useT();
  const view = 'state' in props ? SummaryView(props.state, props.count ?? 0, t) : CommandView(props, t);
  const variant = 'state' in props ? 'summary' : (props.variant ?? 'inline');
  const announce = props.announce ?? variant === 'summary';
  return (
    <ChipContext value={view}>
      <span
        data-status-chip=""
        data-variant={variant}
        className={cn('inline-flex w-fit items-center gap-2 rounded-xs px-2 min-h-8 text-label whitespace-nowrap', view.tone)}
      >
        <StatusChipIcon />
        <StatusChipLabel />
        {props.children}
        {announce ? <StatusChipAnnouncer label={view.label} /> : null}
      </span>
    </ChipContext>
  );
}

function StatusChipAnnouncer({ label }: { label: string }) {
  const [seen, setSeen] = useState(label);
  const [spoken, setSpoken] = useState('');
  if (seen !== label) {
    setSeen(label);
    setSpoken(label);
  }
  return (
    <span role="status" aria-live="polite" className="sr-only">
      {spoken}
    </span>
  );
}

function StatusChipIcon() {
  const view = useChip();
  return <Icon as={view.icon} size={16} className={cn('shrink-0', view.iconTone)} />;
}

function StatusChipLabel() {
  return <span>{useChip().label}</span>;
}

function StatusChipDetail({ className, ...props }: ComponentProps<'span'>) {
  return <span className={cn('text-caption', className)} {...props} />;
}

function StatusChipAction({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn('min-h-8 rounded-xs px-2 text-label underline outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring', className)}
      {...props}
    />
  );
}

StatusChip.Icon = StatusChipIcon;
StatusChip.Label = StatusChipLabel;
StatusChip.Detail = StatusChipDetail;
StatusChip.Action = StatusChipAction;
