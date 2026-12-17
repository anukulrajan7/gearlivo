import { cn } from '../../lib/cn.ts';
import { useT } from '../../lib/ui-context.tsx';
import { Skeleton } from '../../primitives/skeleton.tsx';

export type SkeletonShape = 'line' | 'card' | 'row' | 'badge';

export interface LoadingSkeletonProps {
  shape: SkeletonShape;
  count?: number;
}

const SHAPES: Record<SkeletonShape, string> = {
  line: 'h-4 w-full',
  card: 'h-24 w-full rounded-md',
  row: 'h-10 w-full',
  badge: 'h-6 w-16 rounded-xs',
};

// Appendix E.1: one busy region named "Loading" per region, not one per bar. The bars are hidden from assistive technology.
export function LoadingSkeleton({ shape, count = 1 }: LoadingSkeletonProps) {
  const t = useT();
  return (
    <div role="status" aria-busy="true" aria-label={t('common.loading.label')} data-loading-skeleton="" className="flex flex-col gap-2">
      {Array.from({ length: count }, (_, index) => (
        <Skeleton key={index} className={cn(SHAPES[shape])} />
      ))}
    </div>
  );
}
