import type { ReactNode } from 'react';
import { ErrorState } from '../composites/error-state/error-state.tsx';
import { LoadingSkeleton } from '../composites/loading-skeleton/loading-skeleton.tsx';
import type { SkeletonShape } from '../composites/loading-skeleton/loading-skeleton.tsx';

export type ViewState = 'ready' | 'loading' | 'error';

export interface StateGateProps {
  state: ViewState;
  onRetry?: (() => void) | undefined;
  shape?: SkeletonShape;
  rows?: number;
  children: ReactNode;
}

export function StateGate({ state, onRetry, shape = 'row', rows = 3, children }: StateGateProps) {
  if (state === 'loading') return <LoadingSkeleton shape={shape} count={rows} />;
  if (state === 'error') return <ErrorState variant="inline" {...(onRetry === undefined ? {} : { onRetry })} />;
  return children;
}
