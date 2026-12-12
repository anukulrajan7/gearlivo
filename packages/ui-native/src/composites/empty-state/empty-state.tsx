import { CircleCheck, Inbox, Lock, SearchX } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { TranslationValues } from '@gearlivo/i18n';
import { useCopy } from '../../copy/copy-provider.tsx';
import { CopyText } from '../../copy/copy-text.tsx';
import { Icon } from '../../lib/theme.tsx';
import type { ThemeColorName } from '../../lib/theme.tsx';
import { Button } from '../../primitives/button.tsx';

export type EmptyVariant = 'first-run' | 'filtered' | 'all-clear' | 'blocked';

const variantIcon: Record<EmptyVariant, { glyph: LucideIcon; color: ThemeColorName }> = {
  'first-run': { glyph: Inbox, color: 'muted-foreground' },
  filtered: { glyph: SearchX, color: 'muted-foreground' },
  'all-clear': { glyph: CircleCheck, color: 'success-icon' },
  blocked: { glyph: Lock, color: 'muted-foreground' },
};

const VariantContext = createContext<EmptyVariant>('first-run');

// DS-066: the empty-state icon is 32.
function EmptyIcon() {
  const variant = useContext(VariantContext);
  const { glyph, color } = variantIcon[variant];
  return <Icon glyph={glyph} color={color} size={32} />;
}

function EmptyTitle({ copyKey, values }: { copyKey: string; values?: TranslationValues | undefined }) {
  return <CopyText copyKey={copyKey} values={values} variant="titleCard" accessibilityRole="header" />;
}

function EmptyBody({ copyKey, values }: { copyKey: string; values?: TranslationValues | undefined }) {
  return <CopyText copyKey={copyKey} values={values} className="text-muted-foreground" />;
}

function EmptyAction({ copyKey, onPress }: { copyKey: string; onPress: () => void }) {
  const { t } = useCopy();
  return <Button label={t(copyKey)} onPress={onPress} />;
}

interface EmptyStateProps {
  variant: EmptyVariant;
  titleKey?: string;
  bodyKey?: string;
  actionKey?: string;
  onAction?: () => void;
  values?: TranslationValues | undefined;
  children?: ReactNode;
}

// DS-070: all-clear has a calm success icon and no action. One action at most, on every variant.
function EmptyStateRoot({ variant, titleKey, bodyKey, actionKey, onAction, values, children }: EmptyStateProps) {
  const showAction = variant !== 'all-clear' && actionKey !== undefined && onAction !== undefined;
  return (
    <VariantContext.Provider value={variant}>
      <View className="items-center gap-2 p-4">
        {children ?? (
          <>
            <EmptyIcon />
            {titleKey !== undefined ? <EmptyTitle copyKey={titleKey} values={values} /> : null}
            {bodyKey !== undefined ? <EmptyBody copyKey={bodyKey} values={values} /> : null}
            {showAction ? <EmptyAction copyKey={actionKey} onPress={onAction} /> : null}
          </>
        )}
      </View>
    </VariantContext.Provider>
  );
}

export const EmptyState = Object.assign(EmptyStateRoot, { Icon: EmptyIcon, Title: EmptyTitle, Body: EmptyBody, Action: EmptyAction });
