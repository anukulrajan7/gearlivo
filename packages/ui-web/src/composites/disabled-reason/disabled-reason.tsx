import { Slot } from 'radix-ui';
import { createContext, use, useId } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';

interface ReasonState {
  textId: string;
  disabled: boolean;
}

const ReasonContext = createContext<ReasonState | undefined>(undefined);

function useReason(): ReasonState {
  const value = use(ReasonContext);
  if (value === undefined) throw new Error('DisabledReason.Target and .Text live inside <DisabledReason>.');
  return value;
}

export interface DisabledReasonProps {
  variant?: 'inline' | 'summary';
  disabled?: boolean;
  children: ReactNode;
}

function DisabledReasonRoot({ variant = 'inline', disabled = true, children }: DisabledReasonProps) {
  const textId = useId();
  return (
    <ReasonContext value={{ textId, disabled }}>
      <div data-disabled-reason="" data-variant={variant} className={cn('flex gap-2', variant === 'inline' ? 'flex-col items-start' : 'flex-wrap items-center')}>
        {children}
      </div>
    </ReasonContext>
  );
}

// DS-028: the control stays focusable (aria-disabled, not disabled) so keyboard users reach the reason.
function DisabledReasonTarget({ children }: { children: ReactNode }) {
  const { textId, disabled } = useReason();
  if (!disabled) return children;
  return (
    <Slot.Root
      aria-disabled="true"
      aria-describedby={textId}
      onClickCapture={(event: { preventDefault: () => void; stopPropagation: () => void }) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {children}
    </Slot.Root>
  );
}

function DisabledReasonText({ className, ...props }: ComponentProps<'p'>) {
  const { textId, disabled } = useReason();
  if (!disabled) return null;
  return <p id={textId} className={cn('text-caption text-muted-foreground', className)} {...props} />;
}

export const DisabledReason = Object.assign(DisabledReasonRoot, { Target: DisabledReasonTarget, Text: DisabledReasonText });
