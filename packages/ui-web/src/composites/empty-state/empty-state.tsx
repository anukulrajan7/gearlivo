import { CircleCheck, Inbox, SearchX, Lock } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import { Icon } from '../../lib/icon.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';

export type EmptyStateVariant = 'first-run' | 'filtered' | 'all-clear' | 'blocked';

export interface EmptyStateProps {
  variant?: EmptyStateVariant;
  prerequisite?: { label: string; href: string };
  onClearFilters?: () => void;
  children?: ReactNode;
}

const ICONS: Record<EmptyStateVariant, { glyph: LucideIcon; tone: string }> = {
  'first-run': { glyph: Inbox, tone: 'text-muted-foreground' },
  filtered: { glyph: SearchX, tone: 'text-muted-foreground' },
  'all-clear': { glyph: CircleCheck, tone: 'text-success-icon' },
  blocked: { glyph: Lock, tone: 'text-muted-foreground' },
};

// Heading level comes from the page (Appendix E.1), so the title is a styled paragraph and the page adds its own heading if needed.
function EmptyStateRoot({ variant = 'first-run', prerequisite, onClearFilters, children }: EmptyStateProps) {
  const t = useT();
  return (
    <div data-empty-state="" data-variant={variant} className="flex flex-col items-center gap-2 rounded-md border border-border bg-card p-8 text-center">
      <EmptyStateIcon variant={variant} />
      {variant === 'all-clear' ? <EmptyStateTitle>{t('common.empty.allClear.title')}</EmptyStateTitle> : null}
      {variant === 'filtered' ? (
        <>
          <EmptyStateTitle>{t('common.empty.filtered.title')}</EmptyStateTitle>
          <EmptyStateBody>{t('common.empty.filtered.body')}</EmptyStateBody>
          {onClearFilters === undefined ? null : (
            <EmptyStateAction>
              <Button variant="outline" onClick={onClearFilters}>
                {t('common.empty.filtered.clear')}
              </Button>
            </EmptyStateAction>
          )}
        </>
      ) : null}
      {variant === 'blocked' && prerequisite !== undefined ? (
        <EmptyStateBody>
          <a href={prerequisite.href} className="text-link underline">
            {t('common.empty.blocked.body', { prerequisite: prerequisite.label })}
          </a>
        </EmptyStateBody>
      ) : null}
      {children}
    </div>
  );
}

function EmptyStateIcon({ variant = 'first-run' }: { variant?: EmptyStateVariant }) {
  const { glyph, tone } = ICONS[variant];
  return <Icon as={glyph} size={32} className={tone} />;
}

function EmptyStateTitle({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-title-card', className)} {...props} />;
}

function EmptyStateBody({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('max-w-read text-body text-muted-foreground', className)} {...props} />;
}

function EmptyStateAction({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('mt-2', className)} {...props} />;
}

export const EmptyState = Object.assign(EmptyStateRoot, {
  Icon: EmptyStateIcon,
  Title: EmptyStateTitle,
  Body: EmptyStateBody,
  Action: EmptyStateAction,
});
