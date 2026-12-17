import * as DialogPrimitive from '@rn-primitives/dialog';
import { View } from 'react-native';
import type { ViewProps } from 'react-native';
import { cn } from '../lib/cn.ts';
import { usePortalHostProps } from '../portal/portal-host.tsx';
import { Text } from './text.tsx';
import type { TextProps } from './text.tsx';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({ className, children, ...props }: DialogPrimitive.ContentProps & React.RefAttributes<DialogPrimitive.ContentRef>) {
  const hostProps = usePortalHostProps();
  return (
    <DialogPrimitive.Portal {...hostProps}>
      <DialogPrimitive.Overlay className="absolute inset-0 items-center justify-center bg-scrim p-4">
        <DialogPrimitive.Content className={cn('w-full max-w-form gap-4 rounded-lg border border-border bg-popover p-4', className)} {...props}>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Overlay>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({ className, ...props }: ViewProps) {
  return <View className={cn('gap-2', className)} {...props} />;
}

export function DialogFooter({ className, ...props }: ViewProps) {
  return <View className={cn('gap-2', className)} {...props} />;
}

export function DialogTitle({ className, ...props }: TextProps) {
  return (
    <DialogPrimitive.Title asChild>
      <Text variant="titleCard" accessibilityRole="header" className={cn(className)} {...props} />
    </DialogPrimitive.Title>
  );
}

export function DialogDescription({ className, ...props }: TextProps) {
  return (
    <DialogPrimitive.Description asChild>
      <Text className={cn('text-muted-foreground', className)} {...props} />
    </DialogPrimitive.Description>
  );
}
