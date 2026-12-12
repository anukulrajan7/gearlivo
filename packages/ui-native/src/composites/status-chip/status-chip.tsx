import { CircleAlert, CircleCheck, Clock, LoaderCircle, LogIn, RefreshCw, Smartphone, WifiOff } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { createContext, useContext, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import type { FeedbackRole } from '@gearlivo/tokens';
import { useCopy } from '../../copy/copy-provider.tsx';
import { boxClass, iconColorFor, textClass } from '../../lib/role-style.ts';
import { Icon } from '../../lib/theme.tsx';
import { cn } from '../../lib/cn.ts';
import { Button } from '../../primitives/button.tsx';
import { Text } from '../../primitives/text.tsx';

export type CommandStatus = 'pending' | 'queued' | 'synced' | 'rejected';
export type SummaryState = 'synced' | 'sending' | 'waiting' | 'notAccepted' | 'signIn' | 'offline';

// DS-014: the four statuses differ in icon and in word, so they stay apart in greyscale (CMT-034).
export const statusGlyphs: Record<CommandStatus, LucideIcon> = {
  pending: LoaderCircle,
  queued: Smartphone,
  synced: CircleCheck,
  rejected: CircleAlert,
};

const statusRole: Record<CommandStatus, FeedbackRole> = {
  pending: 'info',
  queued: 'warning',
  synced: 'success',
  rejected: 'danger',
};

const summaryGlyphs: Record<SummaryState, LucideIcon> = {
  synced: CircleCheck,
  sending: RefreshCw,
  waiting: Clock,
  notAccepted: CircleAlert,
  signIn: LogIn,
  offline: WifiOff,
};

const summaryRole: Record<SummaryState, FeedbackRole> = {
  synced: 'success',
  sending: 'info',
  waiting: 'warning',
  notAccepted: 'danger',
  signIn: 'warning',
  offline: 'neutral',
};

const summaryKey: Record<SummaryState, string> = {
  synced: 'shl.pill.synced',
  sending: 'shl.pill.sending',
  waiting: 'shl.pill.waiting',
  notAccepted: 'shl.pill.notAccepted',
  signIn: 'shl.pill.signIn',
  offline: 'shl.sync.offline',
};

interface ChipState {
  label: string;
  glyph: LucideIcon;
  role: FeedbackRole;
}

const ChipContext = createContext<ChipState | undefined>(undefined);

function useChip(): ChipState {
  const value = useContext(ChipContext);
  if (value === undefined) throw new Error('ui-native: StatusChip parts live inside StatusChip');
  return value;
}

function ChipIcon() {
  const { glyph, role } = useChip();
  return <Icon glyph={glyph} color={iconColorFor(role, 'subtle')} size={16} testID="status-chip-icon" />;
}

function ChipLabel() {
  const { label, role } = useChip();
  return (
    <Text variant="label" className={textClass(role, 'subtle')}>
      {label}
    </Text>
  );
}

function ChipDetail({ children }: { children: ReactNode }) {
  return <Text variant="caption">{children}</Text>;
}

interface ChipActionProps {
  copyKey: string;
  onPress: () => void;
}

function ChipAction({ copyKey, onPress }: ChipActionProps) {
  const { t } = useCopy();
  return <Button variant="outline" label={t(copyKey)} onPress={onPress} />;
}

type StatusChipProps = { children?: ReactNode } & (
  | { variant?: 'inline' | 'row'; status: CommandStatus; pendingVerb?: 'reserve' | 'save'; reason?: string; code?: string }
  | { variant: 'summary'; summary: SummaryState; count?: number }
);

function useChipState(props: StatusChipProps): ChipState {
  const { t } = useCopy();
  if (props.variant === 'summary') {
    return { label: t(summaryKey[props.summary], { count: props.count ?? 0 }), glyph: summaryGlyphs[props.summary], role: summaryRole[props.summary] };
  }
  const { status } = props;
  const keys: Record<CommandStatus, string> = {
    pending: props.pendingVerb === 'reserve' ? 'cmd.status.pending.reserving' : 'cmd.status.pending.saving',
    queued: 'cmd.status.queued',
    synced: 'cmd.status.synced',
    rejected: 'cmd.status.rejected',
  };
  return { label: t(keys[status], { reason: props.reason ?? '' }), glyph: statusGlyphs[status], role: statusRole[status] };
}

// DS-015: a change of label is announced politely, without moving focus. The first render is silent.
function StatusChipRoot(props: StatusChipProps) {
  const state = useChipState(props);
  const previous = useRef(state.label);
  useEffect(() => {
    if (previous.current === state.label) return;
    previous.current = state.label;
    AccessibilityInfo.announceForAccessibility(state.label);
  }, [state.label]);
  return (
    <ChipContext.Provider value={state}>
      <View className="flex-row flex-wrap items-center gap-2">
        <View
          accessible
          accessibilityLabel={state.label}
          accessibilityLiveRegion="polite"
          className={cn('min-h-8 flex-row items-center gap-2 self-start rounded-md px-2', boxClass(state.role, 'subtle'))}
        >
          <ChipIcon />
          <ChipLabel />
        </View>
        {props.children}
      </View>
    </ChipContext.Provider>
  );
}

export const StatusChip = Object.assign(StatusChipRoot, { Icon: ChipIcon, Label: ChipLabel, Detail: ChipDetail, Action: ChipAction });
