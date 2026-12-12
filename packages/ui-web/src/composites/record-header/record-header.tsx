import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import { useT } from '../../lib/ui-context.tsx';
import { BadgeContext } from '../state-badge/state-badge.tsx';
import { StatusChip } from '../status-chip/status-chip.tsx';
import { LoadingSkeleton } from '../loading-skeleton/loading-skeleton.tsx';

export interface RecordHeaderProps {
  variant?: 'asset' | 'rental' | 'action' | 'customer';
  loading?: boolean;
  children?: ReactNode;
}

// SHL-066 order is the caller's: breadcrumb, mono id and title, one stamp, meta, proof, actions.
function RecordHeaderRoot({ variant = 'asset', loading = false, children }: RecordHeaderProps) {
  return (
    <div data-record-header="" data-variant={variant} className="flex flex-col gap-2 border-b border-border pb-4">
      {loading ? <LoadingSkeleton shape="line" count={3} /> : children}
    </div>
  );
}

function RecordHeaderTitle({ className, ...props }: ComponentProps<'h1'>) {
  return <h1 className={cn('text-title-page', className)} {...props} />;
}

function RecordHeaderIdentifier({ className, ...props }: ComponentProps<'p'>) {
  return <p data-latin-only className={cn('font-mono text-mono-sm whitespace-nowrap text-muted-foreground', className)} {...props} />;
}

function RecordHeaderState({ className, ...props }: ComponentProps<'div'>) {
  return (
    <BadgeContext value="header">
      <div className={cn('flex items-center gap-2', className)} {...props} />
    </BadgeContext>
  );
}

function RecordHeaderCustodian({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-body', className)} {...props} />;
}

function RecordHeaderMeta({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-body text-muted-foreground', className)} {...props} />;
}

function RecordHeaderQueued(props: Extract<ComponentProps<typeof StatusChip>, { status: unknown }>) {
  return <StatusChip {...props} />;
}

function RecordHeaderActions({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('mt-2 flex flex-wrap items-center gap-2', className)} {...props} />;
}

function RecordHeaderProof({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-body', className)} {...props} />;
}

function RecordHeaderPresence({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-caption text-muted-foreground', className)} {...props} />;
}

export interface Crumb {
  label: string;
  href?: string;
}

export interface BreadcrumbProps {
  items: readonly Crumb[];
  renderLink?: (crumb: Crumb & { href: string }) => ReactNode;
}

// DST-090: a nav named "Breadcrumb"; the last crumb is the current page and not a link.
function RecordHeaderBreadcrumb({ items, renderLink }: BreadcrumbProps) {
  const t = useT();
  return (
    <nav aria-label={t('shl.nav.breadcrumb')}>
      <ol className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
        {items.map((crumb, index) => {
          const last = index === items.length - 1;
          return (
            <li key={`${String(index)}-${crumb.label}`} className="flex items-center gap-2">
              {last || crumb.href === undefined ? (
                <span aria-current={last ? 'page' : undefined}>{crumb.label}</span>
              ) : (
                (renderLink?.({ ...crumb, href: crumb.href }) ?? (
                  <a href={crumb.href} className="text-link underline">
                    {crumb.label}
                  </a>
                ))
              )}
              {last ? null : <span aria-hidden="true">/</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export const RecordHeader = Object.assign(RecordHeaderRoot, {
  Title: RecordHeaderTitle,
  Identifier: RecordHeaderIdentifier,
  State: RecordHeaderState,
  Custodian: RecordHeaderCustodian,
  Meta: RecordHeaderMeta,
  Queued: RecordHeaderQueued,
  Actions: RecordHeaderActions,
  Breadcrumb: RecordHeaderBreadcrumb,
  Proof: RecordHeaderProof,
  Presence: RecordHeaderPresence,
});
