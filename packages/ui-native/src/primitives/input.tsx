import { TextInput } from 'react-native';
import type { TextInputProps } from 'react-native';
import { cn } from '../lib/cn.ts';

export type InputProps = TextInputProps & { invalid?: boolean };

export function Input({ className, invalid = false, accessibilityState, ...props }: InputProps) {
  return (
    <TextInput
      className={cn(
        'min-h-lg rounded-md border border-input bg-background px-2 text-body text-foreground',
        invalid && 'border-destructive',
        className,
      )}
      accessibilityState={{ ...accessibilityState, disabled: props.editable === false }}
      {...props}
    />
  );
}
