import { TextInput, View } from 'react-native';
import { useCopy } from '../../copy/copy-provider.tsx';
import { cn } from '../../lib/cn.ts';
import { Text } from '../../primitives/text.tsx';

interface OtpInputProps {
  length: number;
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  errorKey?: string;
}

function OtpCell({ digit, active, invalid }: { digit: string; active: boolean; invalid: boolean }) {
  return (
    <View
      className={cn(
        'min-h-xl w-6 items-center justify-center rounded-md border border-input bg-background',
        active && 'border-ring',
        invalid && 'border-destructive',
      )}
    >
      <Text variant="titleSection">{digit}</Text>
    </View>
  );
}

function OtpError({ copyKey }: { copyKey: string }) {
  const { t } = useCopy();
  return (
    <Text accessibilityLiveRegion="polite" className="text-danger-subtle-foreground">
      {t(copyKey)}
    </Text>
  );
}

// DS-044, DS-049: one real input holds the code, so autofill, paste and the number pad all work; the
// cells only draw it. A fixed-length code validates when its last digit arrives.
function OtpInputRoot({ length, value, onChange, onComplete, errorKey }: OtpInputProps) {
  const { t } = useCopy();
  const error = errorKey === undefined ? undefined : t(errorKey);
  const change = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, length);
    onChange(digits);
    if (digits.length === length) onComplete?.(digits);
  };
  return (
    <View className="gap-2">
      <View className="min-h-xl">
        <View className="flex-row gap-2" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {Array.from({ length }, (_, index) => (
            <OtpCell key={index} digit={value[index] ?? ''} active={index === value.length} invalid={error !== undefined} />
          ))}
        </View>
        <TextInput
          accessibilityLabel={t('common.otp.title')}
          accessibilityHint={error}
          value={value}
          onChangeText={change}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          className="absolute inset-0 opacity-0"
        />
      </View>
      {errorKey === undefined ? null : <OtpError copyKey={errorKey} />}
    </View>
  );
}

export const OtpInput = Object.assign(OtpInputRoot, { Cell: OtpCell, Error: OtpError });
