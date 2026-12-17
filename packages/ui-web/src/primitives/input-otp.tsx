// shadcn/ui new-york-v4 InputOTP on input-otp 1.5.0. One real input; cells are drawn from its context.
import { OTPInput, OTPInputContext } from 'input-otp';
import { use } from 'react';
import type { ComponentProps } from 'react';
import { cn } from '../lib/cn.ts';

export function InputOTP({ className, containerClassName, ...props }: ComponentProps<typeof OTPInput>) {
  const container = cn('flex items-center gap-2', containerClassName);
  const input = cn('disabled:cursor-not-allowed', className);
  return <OTPInput data-slot="input-otp" containerClassName={container} className={input} {...props} />;
}

export function InputOTPGroup({ className, ...props }: ComponentProps<'div'>) {
  return <div data-slot="input-otp-group" className={cn('flex items-center gap-2', className)} {...props} />;
}

export function InputOTPSlot({ index, className, ...props }: ComponentProps<'div'> & { index: number }) {
  const context = use(OTPInputContext);
  const slot = context.slots[index];
  return (
    <div
      data-slot="input-otp-slot"
      data-active={slot?.isActive === true}
      className={cn(
        'relative flex size-12 items-center justify-center rounded-sm border border-input bg-card font-mono text-mono-lg tabular-nums data-[active=true]:outline-2 data-[active=true]:outline-offset-2 data-[active=true]:outline-ring',
        className,
      )}
      {...props}
    >
      {slot?.char}
    </div>
  );
}
