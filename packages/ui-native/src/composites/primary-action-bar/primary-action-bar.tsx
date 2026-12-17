import { Children, cloneElement, isValidElement, useEffect } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { KeyboardAvoidingView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TranslationValues } from '@gearlivo/i18n';
import { useCopy } from '../../copy/copy-provider.tsx';
import { reportDevError } from '../../lib/dev-error.ts';
import { Button } from '../../primitives/button.tsx';
import { DisabledReason } from '../disabled-reason/disabled-reason.tsx';
import { StatusChip } from '../status-chip/status-chip.tsx';

interface PrimaryProps {
  copyKey: string;
  onPress: () => void;
  disabled?: boolean;
  pending?: 'reserve' | 'save';
  demoted?: boolean;
}

// DS-027, DS-035: one primary, 56dp. When the label has a pending verb it replaces the action word.
function BarPrimary({ copyKey, onPress, disabled, pending, demoted = false }: PrimaryProps) {
  const { t } = useCopy();
  const pendingKey = pending === 'reserve' ? 'cmd.status.pending.reserving' : 'cmd.status.pending.saving';
  const label = t(pending === undefined ? copyKey : pendingKey);
  return (
    <Button
      label={label}
      onPress={onPress}
      disabled={disabled === true}
      busy={pending !== undefined}
      variant={demoted ? 'outline' : 'default'}
      size={demoted ? 'default' : 'primary'}
      data-emphasis={demoted ? 'secondary' : 'primary'}
      data-size={demoted ? 'default' : 'primary'}
    />
  );
}

function BarSecondary({ copyKey, onPress, disabled }: Omit<PrimaryProps, 'pending' | 'demoted'>) {
  const { t } = useCopy();
  return <Button variant="outline" label={t(copyKey)} onPress={onPress} disabled={disabled === true} />;
}

function BarOverflow({ onPress }: { onPress: () => void }) {
  const { t } = useCopy();
  return <Button variant="ghost" label={t('shl.tab.more')} onPress={onPress} />;
}

function BarReason({ reasonKey, values }: { reasonKey: string; values?: TranslationValues | undefined }) {
  return <DisabledReason reasonKey={reasonKey} values={values} variant="summary" />;
}

function isPrimary(child: ReactNode): child is ReactElement<PrimaryProps> {
  return isValidElement(child) && child.type === BarPrimary;
}

function PrimaryActionBarRoot({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const parts = Children.toArray(children);
  const primaries = parts.filter(isPrimary);
  const extra = primaries.length - 1;
  useEffect(() => {
    if (extra > 0) reportDevError('PrimaryActionBar: only one primary action renders; the others are demoted (DS-027)');
  }, [extra]);
  let primaryPlaced = false;
  const placed = parts.map((part) => {
    if (!isPrimary(part)) return part;
    if (!primaryPlaced) {
      primaryPlaced = true;
      return part;
    }
    return cloneElement(part, { demoted: true });
  });
  // DS-076: the bar rides above the keyboard and clears the system gesture bar. A dangerous action is
  // never placed here; it sits in the content behind ConfirmDangerous.
  return (
    <KeyboardAvoidingView behavior="padding">
      <View className="gap-2 border-t border-border bg-background p-4" style={{ paddingBottom: insets.bottom }}>
        {placed}
      </View>
    </KeyboardAvoidingView>
  );
}

export const PrimaryActionBar = Object.assign(PrimaryActionBarRoot, {
  Primary: BarPrimary,
  Secondary: BarSecondary,
  Overflow: BarOverflow,
  Reason: BarReason,
  Status: StatusChip,
});
