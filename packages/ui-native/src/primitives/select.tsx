import * as SelectPrimitive from '@rn-primitives/select';
import { ChevronDown } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn.ts';
import { Icon } from '../lib/theme.tsx';
import { usePortalHostProps } from '../portal/portal-host.tsx';
import { Text } from './text.tsx';

export const Select = SelectPrimitive.Root;
export const SelectValue = SelectPrimitive.Value;

export type SelectOption = SelectPrimitive.Option;

type SelectTriggerProps = Omit<SelectPrimitive.TriggerProps, 'children'> & React.RefAttributes<SelectPrimitive.TriggerRef> & { children?: ReactNode };

export function SelectTrigger({ className, children, ...props }: SelectTriggerProps) {
  return (
    <SelectPrimitive.Trigger
      accessibilityRole="combobox"
      className={cn('min-h-lg flex-row items-center justify-between rounded-md border border-input bg-background px-2', className)}
      {...props}
    >
      {children}
      <Icon glyph={ChevronDown} color="muted-foreground" size={16} />
    </SelectPrimitive.Trigger>
  );
}

export function SelectContent({ className, children, ...props }: SelectPrimitive.ContentProps & React.RefAttributes<SelectPrimitive.ContentRef>) {
  const hostProps = usePortalHostProps();
  return (
    <SelectPrimitive.Portal {...hostProps}>
      <SelectPrimitive.Overlay className="absolute inset-0">
        <SelectPrimitive.Content className={cn('min-w-48 rounded-md border border-border bg-popover p-2', className)} {...props}>
          {children}
        </SelectPrimitive.Content>
      </SelectPrimitive.Overlay>
    </SelectPrimitive.Portal>
  );
}

export function SelectItem({ className, label, ...props }: SelectPrimitive.ItemProps & React.RefAttributes<SelectPrimitive.ItemRef>) {
  return (
    <SelectPrimitive.Item
      label={label}
      accessibilityRole="menuitem"
      className={cn('min-h-lg flex-row items-center rounded-md px-2 active:bg-accent', className)}
      {...props}
    >
      <Text>{label}</Text>
    </SelectPrimitive.Item>
  );
}
