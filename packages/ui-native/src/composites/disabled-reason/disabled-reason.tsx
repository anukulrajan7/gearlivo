import { createContext, cloneElement, useContext } from 'react';
import type { ReactElement } from 'react';
import { View } from 'react-native';
import type { TranslationValues } from '@gearlivo/i18n';
import { useCopy } from '../../copy/copy-provider.tsx';
import { cn } from '../../lib/cn.ts';
import { Text } from '../../primitives/text.tsx';

const ReasonContext = createContext<string | undefined>(undefined);

function useReason(): string {
  const value = useContext(ReasonContext);
  if (value === undefined) throw new Error('ui-native: DisabledReason parts live inside DisabledReason');
  return value;
}

function ReasonText({ summary = false }: { summary?: boolean }) {
  const reason = useReason();
  return (
    <Text variant="caption" className={cn(summary && 'text-foreground')}>
      {reason}
    </Text>
  );
}

type TargetChild = ReactElement<{ disabled?: boolean; accessibilityHint?: string }>;

// DS-028: the control stays on screen and focusable, is marked disabled, and its hint is the visible reason.
function ReasonTarget({ children }: { children: TargetChild }) {
  const reason = useReason();
  return cloneElement(children, { disabled: true, accessibilityHint: reason });
}

interface DisabledReasonProps {
  reasonKey: string;
  values?: TranslationValues | undefined;
  variant?: 'inline' | 'summary';
  children?: TargetChild;
}

function DisabledReasonRoot({ reasonKey, values, variant = 'inline', children }: DisabledReasonProps) {
  const { t } = useCopy();
  return (
    <ReasonContext.Provider value={t(reasonKey, values)}>
      <View className="gap-2">
        {children}
        <ReasonText summary={variant === 'summary'} />
      </View>
    </ReasonContext.Provider>
  );
}

export const DisabledReason = Object.assign(DisabledReasonRoot, { Text: ReasonText, Target: ReasonTarget });
