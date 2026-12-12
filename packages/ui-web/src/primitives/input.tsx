// shadcn/ui new-york-v4 Input. DS-044: invalid and describedBy set aria-invalid and aria-describedby.
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export type InputProps = ComponentProps<'input'> & { invalid?: boolean; describedBy?: string };

export function Input({ className, type = 'text', invalid, describedBy, ...props }: InputProps) {
  return (
    <input
      type={type}
      data-slot="input"
      aria-invalid={invalid === true ? true : props['aria-invalid']}
      aria-describedby={describedBy ?? props['aria-describedby']}
      className={cn(
        'h-10 w-full min-w-0 rounded-sm border border-input bg-card px-2 text-body text-foreground outline-none placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground aria-invalid:border-danger-border',
        className,
      )}
      {...props}
    />
  );
}
