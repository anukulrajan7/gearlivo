// shadcn/ui new-york-v4 Label. DS-044: Required or Optional is written in words after the label.
import { Label as LabelPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';
import { useT } from '../lib/ui-context.tsx';

export type LabelProps = ComponentProps<typeof LabelPrimitive.Root> & { requirement?: 'required' | 'optional' };

export function Label({ className, children, requirement, ...props }: LabelProps) {
  const t = useT();
  return (
    <LabelPrimitive.Root data-slot="label" className={cn('flex items-center gap-2 text-label text-foreground select-none', className)} {...props}>
      {children}
      {requirement === undefined ? null : (
        <span className="text-caption text-muted-foreground">{t(requirement === 'required' ? 'common.form.required' : 'common.form.optional')}</span>
      )}
    </LabelPrimitive.Root>
  );
}
