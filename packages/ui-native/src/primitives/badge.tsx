import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import { View } from 'react-native';
import type { ViewProps } from 'react-native';
import { cn } from '../lib/cn.ts';

export const badgeVariants = cva('min-h-6 flex-row items-center rounded-full px-2', {
  variants: {
    variant: {
      default: 'bg-primary',
      secondary: 'bg-secondary',
      destructive: 'bg-destructive',
      outline: 'border border-border bg-card',
    },
  },
  defaultVariants: { variant: 'default' },
});

export type BadgeProps = ViewProps & VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <View className={cn(badgeVariants({ variant }), className)} {...props} />;
}
