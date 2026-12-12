import type { TranslationValues } from '@gearlivo/i18n';
import { Text } from '../primitives/text.tsx';
import type { TextProps } from '../primitives/text.tsx';
import { useCopy } from './copy-provider.tsx';

export type CopyTextProps = Omit<TextProps, 'children'> & {
  copyKey: string;
  values?: TranslationValues | undefined;
};

// DS-039: composites hold no string literals. Text comes from a copy key, or from a caller-supplied
// value that is data (a serial, a model name), never from a literal here.
export function CopyText({ copyKey, values, ...props }: CopyTextProps) {
  const { t } = useCopy();
  return <Text {...props}>{t(copyKey, values)}</Text>;
}
