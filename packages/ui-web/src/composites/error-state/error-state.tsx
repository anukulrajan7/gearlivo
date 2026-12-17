import { TriangleAlert } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import { Icon } from '../../lib/icon.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';

export interface ErrorStateProps {
  variant?: 'page' | 'inline';
  code?: string;
  onRetry?: () => void;
  children?: ReactNode;
}

// Appendix E.1: role="alert" and focus on Retry only for a page-level failure. Never a stack trace.
function ErrorStateRoot({ variant = 'page', code, onRetry, children }: ErrorStateProps) {
  const t = useT();
  const page = variant === 'page';
  return (
    <div
      role={page ? 'alert' : undefined}
      data-error-state=""
      data-variant={variant}
      className={cn('flex flex-col items-center gap-2 rounded-md border border-danger-border bg-danger-subtle p-8 text-center text-danger-subtle-foreground', !page && 'items-start p-4 text-left')}
    >
      <ErrorStateIcon />
      {children ?? (
        <>
          <ErrorStateTitle>{t('common.error.title')}</ErrorStateTitle>
          <ErrorStateBody>{t('common.error.body')}</ErrorStateBody>
        </>
      )}
      {code === undefined ? null : <ErrorStateCode>{code}</ErrorStateCode>}
      {onRetry === undefined ? null : (
        <ErrorStateAction>
          <Button variant="outline" onClick={onRetry} autoFocus={page}>
            {t('common.action.retry')}
          </Button>
        </ErrorStateAction>
      )}
    </div>
  );
}

function ErrorStateIcon() {
  return <Icon as={TriangleAlert} size={32} className="text-danger-icon" />;
}

function ErrorStateTitle({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-title-card', className)} {...props} />;
}

function ErrorStateBody({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('max-w-read text-body', className)} {...props} />;
}

function ErrorStateAction({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('mt-2', className)} {...props} />;
}

function ErrorStateCode({ className, ...props }: ComponentProps<'code'>) {
  return <code data-latin-only className={cn('font-mono text-mono-sm', className)} {...props} />;
}

export const ErrorState = Object.assign(ErrorStateRoot, {
  Icon: ErrorStateIcon,
  Title: ErrorStateTitle,
  Body: ErrorStateBody,
  Action: ErrorStateAction,
  Code: ErrorStateCode,
});
