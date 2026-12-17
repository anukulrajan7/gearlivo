import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import type { TranslationValues } from '@gearlivo/i18n';
import { useCopy } from '../../copy/copy-provider.tsx';
import { useBackClose } from '../../portal/use-back-close.ts';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '../../primitives/alert-dialog.tsx';

interface ConfirmDangerousProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

// DS-029, ADR-0015 build rule 4: Back closes the confirm first. The dialog opens as a portal layer, so
// the app's Back handling never sees it unless this registers.
function ConfirmDangerousRoot({ open, onOpenChange, children }: ConfirmDangerousProps) {
  useBackClose(open, () => {
    onOpenChange(false);
  });
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>{children}</AlertDialogContent>
    </AlertDialog>
  );
}

interface CopyPartProps {
  copyKey: string;
  values?: TranslationValues | undefined;
}

function ConfirmTitle({ copyKey, values }: CopyPartProps) {
  const { t } = useCopy();
  return <AlertDialogTitle>{t(copyKey, values)}</AlertDialogTitle>;
}

function ConfirmConsequence({ copyKey, values }: CopyPartProps) {
  const { t } = useCopy();
  return <AlertDialogDescription>{t(copyKey, values)}</AlertDialogDescription>;
}

// DS-029: the confirm button names the action ("Remove from phone"), never "OK".
function ConfirmConfirm({ copyKey, values, onPress }: CopyPartProps & { onPress: () => void }) {
  const { t } = useCopy();
  return <AlertDialogAction destructive label={t(copyKey, values)} onPress={onPress} />;
}

// DS-029: initial focus lands on Cancel.
function ConfirmCancel({ copyKey = 'common.action.cancel' }: { copyKey?: string }) {
  const { t } = useCopy();
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    if (ref.current !== null) AccessibilityInfo.sendAccessibilityEvent(ref.current, 'focus');
  }, []);
  return (
    <View ref={ref} collapsable={false}>
      <AlertDialogCancel label={t(copyKey)} />
    </View>
  );
}

export const ConfirmDangerous = Object.assign(ConfirmDangerousRoot, {
  Title: ConfirmTitle,
  Consequence: ConfirmConsequence,
  Confirm: ConfirmConfirm,
  Cancel: ConfirmCancel,
});
