import { View } from 'react-native';
import type { ViewProps } from 'react-native';
import { cn } from '../lib/cn.ts';

export function Card({ className, ...props }: ViewProps) {
  return <View className={cn('rounded-lg border border-border bg-card p-4', className)} {...props} />;
}
