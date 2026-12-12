import * as SwitchPrimitive from '@rn-primitives/switch';
import { cn } from '../lib/cn.ts';

export type SwitchProps = SwitchPrimitive.RootProps & { label: string };

export function Switch({ className, label, ...props }: SwitchProps) {
  return (
    <SwitchPrimitive.Root
      accessibilityLabel={label}
      className={cn(
        'min-h-lg w-6 justify-center rounded-full border border-input',
        props.checked ? 'bg-primary' : 'bg-muted',
        props.disabled === true && 'opacity-50',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className={cn('h-3 w-3 rounded-full bg-background', props.checked ? 'self-end' : 'self-start')} />
    </SwitchPrimitive.Root>
  );
}
