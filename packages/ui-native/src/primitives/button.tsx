import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import { Pressable } from 'react-native';
import type { PressableProps } from 'react-native';
import { cn } from '../lib/cn.ts';
import { Text } from './text.tsx';

export const buttonVariants = cva('flex-row items-center justify-center rounded-md px-2 active:opacity-80', {
  variants: {
    variant: {
      default: 'bg-primary',
      secondary: 'bg-secondary',
      outline: 'border border-input bg-background',
      destructive: 'bg-destructive',
      ghost: '',
    },
    size: {
      // DS-035: 48dp for any target, 56dp for the mobile primary action.
      default: 'min-h-lg',
      primary: 'min-h-xl px-4',
    },
    disabled: { true: 'opacity-50', false: '' },
  },
  defaultVariants: { variant: 'default', size: 'default', disabled: false },
});

const labelClass = {
  default: 'text-primary-foreground',
  secondary: 'text-secondary-foreground',
  outline: 'text-foreground',
  destructive: 'text-destructive-foreground',
  ghost: 'text-foreground',
} as const;

export type ButtonProps = Omit<PressableProps, 'children'> &
  Omit<VariantProps<typeof buttonVariants>, 'disabled'> & {
    label: string;
    busy?: boolean;
    labelClassName?: string;
  };

// STD-RN-18: role, label and state belong to the primitive, so a screen cannot forget them.
export function Button({
  className,
  variant = 'default',
  size,
  label,
  busy = false,
  disabled,
  labelClassName,
  accessibilityState,
  ...props
}: ButtonProps) {
  const isDisabled = disabled === true;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ ...accessibilityState, disabled: isDisabled, busy }}
      disabled={isDisabled || busy}
      className={cn(buttonVariants({ variant, size, disabled: isDisabled }), className)}
      {...props}
    >
      <Text variant="label" className={cn(labelClass[variant ?? 'default'], labelClassName)}>
        {label}
      </Text>
    </Pressable>
  );
}
