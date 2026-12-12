import { createContext, use } from 'react';
import type { ReactNode } from 'react';
import { lookupState } from '@gearlivo/tokens';
import type { FeedbackRole } from '@gearlivo/tokens';
import type { TranslationValues } from '@gearlivo/i18n';
import { cn } from '../../lib/cn.ts';
import { reportDevError } from '../../lib/dev-error.ts';
import { Icon } from '../../lib/icon.tsx';
import { stateIcons } from '../../lib/state-icons.ts';
import { useT } from '../../lib/ui-context.tsx';
import { CircleHelp } from 'lucide-react';

export type BadgeContextName = 'row' | 'header';
export type Appearance = 'quiet' | 'subtle' | 'solid' | 'outline';

export const BadgeContext = createContext<BadgeContextName>('row');

// Tailwind needs whole class names in the source, so each role is spelled out.
const SUBTLE: Record<FeedbackRole, string> = {
  success: 'bg-success-subtle text-success-subtle-foreground',
  warning: 'bg-warning-subtle text-warning-subtle-foreground',
  danger: 'bg-danger-subtle text-danger-subtle-foreground',
  info: 'bg-info-subtle text-info-subtle-foreground',
  neutral: 'bg-neutral-subtle text-neutral-subtle-foreground',
  ai: 'bg-ai-subtle text-ai-subtle-foreground',
};
const SOLID: Record<FeedbackRole, string> = {
  success: 'bg-success text-success-foreground',
  warning: 'bg-warning text-warning-foreground',
  danger: 'bg-danger text-danger-foreground',
  info: 'bg-info text-info-foreground',
  neutral: 'bg-neutral text-neutral-foreground',
  ai: 'bg-ai text-ai-foreground',
};
const ICON: Record<FeedbackRole, string> = {
  success: 'text-success-icon',
  warning: 'text-warning-icon',
  danger: 'text-danger-icon',
  info: 'text-info-icon',
  neutral: 'text-neutral-icon',
  ai: 'text-ai-icon',
};

// DS-067: the context, not the screen, decides how loud a badge is.
export function resolveAppearance(role: FeedbackRole, context: BadgeContextName): Appearance {
  if (role === 'neutral') return 'outline';
  if (context === 'header') return 'subtle';
  return role === 'success' || role === 'info' ? 'quiet' : 'subtle';
}

interface BadgeState {
  role: FeedbackRole;
  appearance: Appearance;
  iconName: string;
  label: string;
}

const StateBadgeContext = createContext<BadgeState | undefined>(undefined);

function useBadgeState(): BadgeState {
  const value = use(StateBadgeContext);
  if (value === undefined) throw new Error('StateBadge.Icon and StateBadge.Label live inside <StateBadge>.');
  return value;
}

export interface StateBadgeProps {
  group: string;
  value: string;
  context?: BadgeContextName;
  size?: 'sm' | 'md';
  appearance?: Appearance;
  values?: TranslationValues;
  children?: ReactNode;
}

function StateBadgeRoot({ group, value, context, size = 'md', appearance: requested, values, children }: StateBadgeProps) {
  const t = useT();
  const inherited = use(BadgeContext);
  const where = context ?? inherited;
  const entry = lookupState(group, value);
  const mapped = 'group' in entry;
  if (!mapped) reportDevError(`StateBadge: no state-map entry for ${group}.${value}; showing "Unknown status" (DS-018).`);
  const resolved = resolveAppearance(entry.role, where);
  let appearance = resolved;
  if (requested !== undefined && requested !== resolved) {
    if (requested === 'solid' && where === 'header') appearance = 'solid';
    else reportDevError(`StateBadge: ${requested} is not allowed for ${group}.${value} in ${where} context; the screen cannot choose (DS-067).`);
  }
  const state: BadgeState = { role: entry.role, appearance, iconName: entry.icon, label: t(entry.copyKey, values) };
  return (
    <StateBadgeContext value={state}>
      <span
        data-state-badge=""
        data-appearance={appearance}
        data-role={entry.role}
        className={cn(
          'inline-flex w-fit items-center gap-2 rounded-xs whitespace-nowrap',
          size === 'sm' ? 'min-h-6 px-2 text-caption' : 'min-h-8 px-2 text-label',
          appearance === 'quiet' && 'text-foreground',
          appearance === 'subtle' && SUBTLE[entry.role],
          appearance === 'solid' && SOLID[entry.role],
          appearance === 'outline' && 'border border-border bg-card text-foreground',
        )}
      >
        {children ?? (
          <>
            <StateBadgeIcon />
            <StateBadgeLabel />
          </>
        )}
      </span>
    </StateBadgeContext>
  );
}

function StateBadgeIcon() {
  const { role, appearance, iconName } = useBadgeState();
  const glyph = stateIcons[iconName] ?? CircleHelp;
  const tone = appearance === 'quiet' ? 'text-muted-foreground' : appearance === 'solid' ? '' : ICON[role];
  return <Icon as={glyph} size={16} name={iconName} className={cn('shrink-0', tone)} />;
}

function StateBadgeLabel() {
  return <span>{useBadgeState().label}</span>;
}

export const StateBadge = Object.assign(StateBadgeRoot, { Icon: StateBadgeIcon, Label: StateBadgeLabel });
