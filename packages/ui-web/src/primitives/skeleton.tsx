// shadcn/ui new-york-v4 Skeleton. Static under reduced motion (DS-011).
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export function Skeleton({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="skeleton" aria-hidden="true" className={cn('animate-pulse rounded-sm bg-muted motion-reduce:animate-none', className)} {...props} />;
}
