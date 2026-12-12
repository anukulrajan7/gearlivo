import { REGEXP_ONLY_DIGITS } from 'input-otp';
import { useId } from 'react';
import type { ComponentProps } from 'react';
import { cn } from '../../lib/cn.ts';
import { useT } from '../../lib/ui-context.tsx';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '../../primitives/input-otp.tsx';

export interface OtpInputProps {
  length: number;
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  error?: string;
  disabled?: boolean;
}

// DS-044: a fixed-length code validates when the last digit lands (onComplete). DS-049: one-time-code autofill, numeric keyboard, paste fills every cell.
function OtpInputRoot({ length, value, onChange, onComplete, error, disabled }: OtpInputProps) {
  const t = useT();
  const errorId = useId();
  return (
    <div className="flex flex-col gap-2">
      <InputOTP
        maxLength={length}
        value={value}
        onChange={onChange}
        {...(onComplete === undefined ? {} : { onComplete })}
        {...(disabled === undefined ? {} : { disabled })}
        pattern={REGEXP_ONLY_DIGITS}
        inputMode="numeric"
        autoComplete="one-time-code"
        aria-label={t('common.otp.title')}
        aria-invalid={error === undefined ? undefined : true}
        aria-describedby={error === undefined ? undefined : errorId}
      >
        <InputOTPGroup>
          {Array.from({ length }, (_, index) => (
            <OtpInputCell key={index} index={index} />
          ))}
        </InputOTPGroup>
      </InputOTP>
      {error === undefined ? null : <OtpInputError id={errorId}>{error}</OtpInputError>}
    </div>
  );
}

function OtpInputCell(props: ComponentProps<typeof InputOTPSlot>) {
  return <InputOTPSlot {...props} />;
}

function OtpInputError({ className, ...props }: ComponentProps<'p'>) {
  return <p role="alert" className={cn('text-caption text-danger-subtle-foreground', className)} {...props} />;
}

export const OtpInput = Object.assign(OtpInputRoot, { Cell: OtpInputCell, Error: OtpInputError });
