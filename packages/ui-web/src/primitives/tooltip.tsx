// shadcn/ui new-york-v4 Tooltip, radix-ui 1.8.4. Never the only carrier of a reason (DS-028): use DisabledReason.
import { Tooltip as TooltipPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;
export const TooltipTrigger = TooltipPrimitive.Trigger;

export function TooltipContent({ className, sideOffset = 4, ...props }: ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn('z-50 rounded-sm bg-primary px-2 text-caption text-primary-foreground', className)}
        {...props}
      />
    </TooltipPrimitive.Portal>
  );
}
