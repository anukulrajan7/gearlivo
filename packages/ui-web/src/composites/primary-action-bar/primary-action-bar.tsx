import { Ellipsis } from 'lucide-react';
import { Children, cloneElement, isValidElement } from 'react';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import { reportDevError } from '../../lib/dev-error.ts';
import { Icon } from '../../lib/icon.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '../../primitives/dropdown-menu.tsx';
import { DisabledReason } from '../disabled-reason/disabled-reason.tsx';
import type { DisabledReasonProps } from '../disabled-reason/disabled-reason.tsx';
import { StatusChip } from '../status-chip/status-chip.tsx';

export interface PrimaryActionBarProps {
  variant?: 'sticky-bottom' | 'inline-top';
  children?: ReactNode;
}

type PrimaryProps = ComponentProps<typeof Button> & { pending?: string; demoted?: boolean };

// DS-027: one primary per bar. A second one is demoted to a secondary look and reported.
function PrimaryActionBarRoot({ variant, children }: PrimaryActionBarProps) {
  let seenPrimary = false;
  const items = Children.map(children, (child) => {
    if (!isValidElement(child) || child.type !== PrimaryActionBarPrimary) return child;
    if (!seenPrimary) {
      seenPrimary = true;
      return child;
    }
    reportDevError('PrimaryActionBar: more than one Primary; the extra one is shown as secondary (DS-027).');
    return cloneElement(child as ReactElement<PrimaryProps>, { demoted: true });
  });
  return (
    <div
      data-primary-action-bar=""
      data-variant={variant ?? 'responsive'}
      className={cn(
        'flex flex-wrap items-center gap-2',
        variant === 'sticky-bottom' && 'fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card p-4',
        variant === 'inline-top' && 'static',
        variant === undefined && 'fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card p-4 md:static md:border-t-0 md:bg-transparent md:p-0',
      )}
    >
      {items}
    </div>
  );
}

function PrimaryActionBarPrimary({ pending, demoted = false, children, className, onClick, ...props }: PrimaryProps) {
  const busy = pending !== undefined;
  return (
    <Button
      size={demoted ? 'md' : 'lg'}
      variant={demoted ? 'outline' : 'default'}
      data-primary={demoted ? undefined : 'true'}
      aria-busy={busy ? true : undefined}
      aria-disabled={busy ? true : props['aria-disabled']}
      className={className}
      onClick={(event) => {
        if (!busy) onClick?.(event);
      }}
      {...props}
    >
      {busy ? pending : children}
    </Button>
  );
}

function PrimaryActionBarSecondary(props: ComponentProps<typeof Button>) {
  return <Button variant="outline" {...props} />;
}

function PrimaryActionBarOverflow({ label, children }: { label?: string; children: ReactNode }) {
  const t = useT();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label ?? t('common.action.moreActions')}>
          <Icon as={Ellipsis} size={20} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

function PrimaryActionBarReason(props: Omit<DisabledReasonProps, 'variant'>) {
  return <DisabledReason variant="summary" {...props} />;
}

function PrimaryActionBarStatus(props: Extract<ComponentProps<typeof StatusChip>, { status: unknown }>) {
  return <StatusChip announce {...props} />;
}

export const PrimaryActionBar = Object.assign(PrimaryActionBarRoot, {
  Primary: PrimaryActionBarPrimary,
  Secondary: PrimaryActionBarSecondary,
  Overflow: PrimaryActionBarOverflow,
  Reason: PrimaryActionBarReason,
  Status: PrimaryActionBarStatus,
});
