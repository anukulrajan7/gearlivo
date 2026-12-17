// shadcn/ui new-york-v4 Alert. Also the base of the shell's global banner (DS-OQ-18).
import { cva } from 'class-variance-authority';
import type { VariantProps } from 'class-variance-authority';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export const alertVariants = cva('relative flex w-full items-start gap-2 rounded-md border p-4 text-body', {
  variants: {
    variant: {
      default: 'border-border bg-card text-card-foreground',
      info: 'border-info-border bg-info-subtle text-info-subtle-foreground',
      warning: 'border-warning-border bg-warning-subtle text-warning-subtle-foreground',
      danger: 'border-danger-border bg-danger-subtle text-danger-subtle-foreground',
      success: 'border-success-border bg-success-subtle text-success-subtle-foreground',
    },
  },
  defaultVariants: { variant: 'default' },
});

export function Alert({ className, variant, ...props }: ComponentProps<'div'> & VariantProps<typeof alertVariants>) {
  return <div data-slot="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}

export function AlertTitle({ className, ...props }: ComponentProps<'p'>) {
  return <p data-slot="alert-title" className={cn('text-label', className)} {...props} />;
}

export function AlertDescription({ className, ...props }: ComponentProps<'p'>) {
  return <p data-slot="alert-description" className={cn('text-body', className)} {...props} />;
}
