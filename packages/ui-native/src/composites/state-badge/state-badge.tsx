import { createContext, useContext, useEffect } from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { lookupState } from '@gearlivo/tokens';
import type { FeedbackRole } from '@gearlivo/tokens';
import type { TranslationValues } from '@gearlivo/i18n';
import { CopyText } from '../../copy/copy-text.tsx';
import { reportDevError } from '../../lib/dev-error.ts';
import { appearanceFor, boxClass, iconColorFor, textClass } from '../../lib/role-style.ts';
import type { Appearance, BadgeContext } from '../../lib/role-style.ts';
import { stateIcons } from '../../lib/state-icons.ts';
import { Icon } from '../../lib/theme.tsx';
import { cn } from '../../lib/cn.ts';

interface BadgeState {
  role: FeedbackRole;
  icon: string;
  copyKey: string;
  appearance: Appearance;
  values: TranslationValues | undefined;
}

const BadgeStateContext = createContext<BadgeState | undefined>(undefined);

function useBadgeState(): BadgeState {
  const value = useContext(BadgeStateContext);
  if (value === undefined) throw new Error('ui-native: StateBadge parts live inside StateBadge');
  return value;
}

function BadgeIcon() {
  const { icon, role, appearance } = useBadgeState();
  const glyph = stateIcons[icon];
  if (glyph === undefined) return null;
  return <Icon glyph={glyph} color={iconColorFor(role, appearance)} size={16} testID="state-badge-icon" />;
}

function BadgeLabel() {
  const { copyKey, values, role, appearance } = useBadgeState();
  return <CopyText copyKey={copyKey} values={values} variant="label" className={textClass(role, appearance)} />;
}

interface StateBadgeProps {
  group: string;
  value: string;
  context?: BadgeContext;
  size?: 'sm' | 'md';
  values?: TranslationValues | undefined;
  children?: ReactNode;
}

// DS-014: icon and word always together. DS-018: an unmapped value shows "Unknown status", never throws.
function StateBadgeRoot({ group, value, context = 'row', size = 'md', values, children }: StateBadgeProps) {
  const entry = lookupState(group, value);
  const mapped = 'group' in entry;
  useEffect(() => {
    if (!mapped) reportDevError(`StateBadge: no state-map entry for ${group}.${value}`);
  }, [mapped, group, value]);
  const appearance = appearanceFor(entry.role, context);
  const state: BadgeState = { role: entry.role, icon: entry.icon, copyKey: entry.copyKey, appearance, values };
  return (
    <BadgeStateContext.Provider value={state}>
      <View
        testID="state-badge"
        data-appearance={appearance}
        className={cn(
          'flex-row items-center gap-2 self-start rounded-full px-2',
          size === 'sm' ? 'min-h-6' : 'min-h-8',
          boxClass(entry.role, appearance),
        )}
      >
        {children ?? (
          <>
            <BadgeIcon />
            <BadgeLabel />
          </>
        )}
      </View>
    </BadgeStateContext.Provider>
  );
}

export const StateBadge = Object.assign(StateBadgeRoot, { Icon: BadgeIcon, Label: BadgeLabel });
