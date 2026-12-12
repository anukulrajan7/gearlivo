import { View } from 'react-native';
import type { ViewProps } from 'react-native';
import { cn } from '../lib/cn.ts';

// DS-011: a skeleton is a static tone block on every device. Nothing here animates.
export function Skeleton({ className, ...props }: ViewProps) {
  return <View className={cn('rounded-md bg-muted', className)} {...props} />;
}
