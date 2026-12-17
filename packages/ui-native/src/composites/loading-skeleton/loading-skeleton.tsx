import { View } from 'react-native';
import { useCopy } from '../../copy/copy-provider.tsx';
import { Skeleton } from '../../primitives/skeleton.tsx';

interface LoadingSkeletonProps {
  shape: 'line' | 'card' | 'row' | 'badge';
}

// DS-011: static tone blocks always (the amended spec drops "only under reduced motion"). One busy
// "Loading" label per region, not one per bar.
export function LoadingSkeleton({ shape }: LoadingSkeletonProps) {
  const { t } = useCopy();
  return (
    <View accessible accessibilityLabel={t('common.loading.label')} accessibilityState={{ busy: true }} importantForAccessibility="yes">
      {shape === 'line' ? <Skeleton className="h-4 w-full" /> : null}
      {shape === 'badge' ? <Skeleton className="h-6 w-16 rounded-full" /> : null}
      {shape === 'row' ? (
        <View className="min-h-lg flex-row items-center gap-4">
          <Skeleton className="h-6 w-6" />
          <View className="flex-1 gap-2">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-48" />
          </View>
        </View>
      ) : null}
      {shape === 'card' ? <Skeleton className="h-32 w-full rounded-lg" /> : null}
    </View>
  );
}
