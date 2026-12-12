import { createContext, use, useId } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import { useT } from '../../lib/ui-context.tsx';

export interface DetailLayoutProps {
  variant?: 'two-pane' | 'stacked';
  children: ReactNode;
}

interface LayoutState {
  variant: 'two-pane' | 'stacked';
  historyId: string;
}

const LayoutContext = createContext<LayoutState | undefined>(undefined);

function useLayout(): LayoutState {
  const value = use(LayoutContext);
  if (value === undefined) throw new Error('DetailLayout parts live inside <DetailLayout>.');
  return value;
}

// DST-014: centred at the 1440 px list width; two columns from lg. Order: header, main, side, history (PRD 3.4).
function DetailLayoutRoot({ variant = 'two-pane', children }: DetailLayoutProps) {
  const historyId = useId();
  return (
    <LayoutContext value={{ variant, historyId }}>
      <div data-detail-layout="" data-variant={variant} className={cn('mx-auto grid w-full max-w-list gap-4 px-4 md:px-6', variant === 'two-pane' && 'lg:grid-cols-[minmax(0,1fr)_24rem]')}>
        {children}
      </div>
    </LayoutContext>
  );
}

function DetailLayoutHeader({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('col-span-full', className)} {...props} />;
}

// The app shell owns the page's one main landmark, so Main is a div unless a screen opts in with as="main".
function DetailLayoutMain({ as = 'div', className, ...props }: ComponentProps<'div'> & { as?: 'main' | 'div' }) {
  const Tag = as;
  return (
    <Tag className={cn('flex min-w-0 flex-col gap-4', className)} {...props} />
  );
}

function DetailLayoutSide({ className, ...props }: ComponentProps<'aside'>) {
  return <aside className={cn('flex min-w-0 flex-col gap-4', className)} {...props} />;
}

function DetailLayoutHistory({ className, ...props }: ComponentProps<'section'>) {
  const t = useT();
  const { historyId } = useLayout();
  return (
    <>
      <a href={`#${historyId}`} className="sr-only focus:not-sr-only">
        {t('common.timeline.title')}
      </a>
      <section id={historyId} aria-label={t('common.timeline.title')} className={cn('col-span-full', className)} {...props} />
    </>
  );
}

function DetailLayoutFooter({ className, ...props }: ComponentProps<'footer'>) {
  return <footer className={cn('col-span-full', className)} {...props} />;
}

export const DetailLayout = Object.assign(DetailLayoutRoot, {
  Header: DetailLayoutHeader,
  Main: DetailLayoutMain,
  Side: DetailLayoutSide,
  History: DetailLayoutHistory,
  Footer: DetailLayoutFooter,
});
