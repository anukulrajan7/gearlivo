import { TriangleAlert } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import type { TranslationValues } from '@gearlivo/i18n';
import { useCopy } from '../../copy/copy-provider.tsx';
import { CopyText } from '../../copy/copy-text.tsx';
import { Icon } from '../../lib/theme.tsx';
import { Button } from '../../primitives/button.tsx';
import { Text } from '../../primitives/text.tsx';

const RETRY_KEY = 'common.action.retry';

function ErrorIcon() {
  return <Icon glyph={TriangleAlert} color="danger-icon" size={32} />;
}

function ErrorTitle({ copyKey, values, alert = false }: { copyKey: string; values?: TranslationValues | undefined; alert?: boolean }) {
  return <CopyText copyKey={copyKey} values={values} variant="titleCard" accessibilityRole={alert ? 'alert' : 'header'} />;
}

function ErrorBody({ copyKey, values }: { copyKey: string; values?: TranslationValues | undefined }) {
  return <CopyText copyKey={copyKey} values={values} className="text-muted-foreground" />;
}

function ErrorAction({ copyKey, onPress }: { copyKey: string; onPress: () => void }) {
  const { t } = useCopy();
  return <Button label={t(copyKey)} onPress={onPress} />;
}

function ErrorCode({ children }: { children: string }) {
  return <Text variant="monoSm">{children}</Text>;
}

interface ErrorStateProps {
  variant: 'page' | 'inline';
  titleKey: string;
  bodyKey?: string;
  code?: string;
  onRetry?: () => void;
  values?: TranslationValues | undefined;
  children?: ReactNode;
}

// Only a page-level failure is an alert, and the role sits on the title so the Retry button stays a separate focus stop. A stack trace never reaches this view.
function ErrorStateRoot({ variant, titleKey, bodyKey, code, onRetry, values, children }: ErrorStateProps) {
  return (
    <View className="items-center gap-2 p-4">
      {children ?? (
        <>
          <ErrorIcon />
          <ErrorTitle copyKey={titleKey} values={values} alert={variant === 'page'} />
          {bodyKey !== undefined ? <ErrorBody copyKey={bodyKey} values={values} /> : null}
          {onRetry !== undefined ? <ErrorAction copyKey={RETRY_KEY} onPress={onRetry} /> : null}
          {code !== undefined ? <ErrorCode>{code}</ErrorCode> : null}
        </>
      )}
    </View>
  );
}

export const ErrorState = Object.assign(ErrorStateRoot, {
  Icon: ErrorIcon,
  Title: ErrorTitle,
  Body: ErrorBody,
  Action: ErrorAction,
  Code: ErrorCode,
});
