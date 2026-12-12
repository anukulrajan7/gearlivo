import { Pressable, View } from 'react-native';
import { LOCALE_LABELS } from '@gearlivo/i18n';
import type { ShippedLocale } from '@gearlivo/i18n';
import { useCopy } from '../../copy/copy-provider.tsx';
import { cn } from '../../lib/cn.ts';
import { Text } from '../../primitives/text.tsx';

interface LocaleSwitcherProps {
  options: readonly ShippedLocale[];
  value: ShippedLocale;
  onChange: (locale: ShippedLocale) => void;
}

interface ItemProps {
  locale: ShippedLocale;
  selected: boolean;
  onPress: (locale: ShippedLocale) => void;
}

// DS-051: each language is written in its own script (WCAG 3.1.2), and the item carries its language.
function LocaleItem({ locale, selected, onPress }: ItemProps) {
  const label = LOCALE_LABELS[locale];
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityLanguage={locale}
      accessibilityState={{ checked: selected }}
      className={cn('min-h-lg justify-center rounded-md border border-border px-4', selected && 'border-ring bg-accent')}
      onPress={() => {
        onPress(locale);
      }}
    >
      <Text variant="label">{label}</Text>
    </Pressable>
  );
}

function LocaleSwitcherRoot({ options, value, onChange }: LocaleSwitcherProps) {
  const { t } = useCopy();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('common.locale.switcher')} className="gap-2">
      {options.map((locale) => (
        <LocaleItem key={locale} locale={locale} selected={locale === value} onPress={onChange} />
      ))}
    </View>
  );
}

export const LocaleSwitcher = Object.assign(LocaleSwitcherRoot, { Item: LocaleItem });
