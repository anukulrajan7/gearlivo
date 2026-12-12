import * as AlertDialogPrimitive from '@rn-primitives/alert-dialog';
import { View } from 'react-native';
import type { ViewProps } from 'react-native';
import { cn } from '../lib/cn.ts';
import { usePortalHostProps } from '../portal/portal-host.tsx';
import { buttonVariants } from './button.tsx';
import { Text } from './text.tsx';
import type { TextProps } from './text.tsx';

export const AlertDialog = AlertDialogPrimitive.Root;
export const AlertDialogTrigger = AlertDialogPrimitive.Trigger;

export function AlertDialogContent({
  className,
  children,
  ...props
}: AlertDialogPrimitive.ContentProps & React.RefAttributes<AlertDialogPrimitive.ContentRef>) {
  const hostProps = usePortalHostProps();
  return (
    <AlertDialogPrimitive.Portal {...hostProps}>
      <AlertDialogPrimitive.Overlay className="absolute inset-0 items-center justify-center bg-scrim p-4">
        <AlertDialogPrimitive.Content className={cn('w-full max-w-form gap-4 rounded-lg border border-border bg-popover p-4', className)} {...props}>
          {children}
        </AlertDialogPrimitive.Content>
      </AlertDialogPrimitive.Overlay>
    </AlertDialogPrimitive.Portal>
  );
}

export function AlertDialogHeader({ className, ...props }: ViewProps) {
  return <View className={cn('gap-2', className)} {...props} />;
}

export function AlertDialogFooter({ className, ...props }: ViewProps) {
  return <View className={cn('gap-2', className)} {...props} />;
}

export function AlertDialogTitle({ className, ...props }: TextProps) {
  return (
    <AlertDialogPrimitive.Title asChild>
      <Text variant="titleCard" accessibilityRole="header" className={cn(className)} {...props} />
    </AlertDialogPrimitive.Title>
  );
}

export function AlertDialogDescription({ className, ...props }: TextProps) {
  return (
    <AlertDialogPrimitive.Description asChild>
      <Text className={cn('text-muted-foreground', className)} {...props} />
    </AlertDialogPrimitive.Description>
  );
}

type ActionProps = AlertDialogPrimitive.ActionProps &
  React.RefAttributes<AlertDialogPrimitive.ActionRef> & { label: string; destructive?: boolean };

export function AlertDialogAction({ label, destructive = false, className, ...props }: ActionProps) {
  return (
    <AlertDialogPrimitive.Action
      accessibilityRole="button"
      accessibilityLabel={label}
      className={cn(buttonVariants({ variant: destructive ? 'destructive' : 'default', size: 'primary' }), className)}
      {...props}
    >
      <Text variant="label" className={destructive ? 'text-destructive-foreground' : 'text-primary-foreground'}>
        {label}
      </Text>
    </AlertDialogPrimitive.Action>
  );
}

type CancelProps = AlertDialogPrimitive.CancelProps & React.RefAttributes<AlertDialogPrimitive.CancelRef> & { label: string };

export function AlertDialogCancel({ label, className, ...props }: CancelProps) {
  return (
    <AlertDialogPrimitive.Cancel
      accessibilityRole="button"
      accessibilityLabel={label}
      className={cn(buttonVariants({ variant: 'outline', size: 'primary' }), className)}
      {...props}
    >
      <Text variant="label">{label}</Text>
    </AlertDialogPrimitive.Cancel>
  );
}
