import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import { useT } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';
import { OrgDate } from '../org-date/org-date.tsx';

export interface TimelineEvent {
  id: string;
  happenedAt: string;
  actor?: string;
  kind: string;
  summary: ReactNode;
  link?: { href: string; label: string };
  recordedLater?: { delay: string };
  custody?: boolean;
  reverses?: string;
  reason?: string;
}

export interface ActionTimelineProps {
  events: readonly TimelineEvent[];
  variant?: 'full' | 'compact' | 'custody';
  hasMore?: boolean;
  onLoadMore?: () => void;
  loadMoreLabel?: string;
  viewAllHref?: string;
}

const COMPACT_COUNT = 3;

// DS-020: read-only. There is no input, composer or reply, and none may be added (DST-024).
// DS-071: newest first by when it happened (not when it was received); a reversal sits under the entry it reverses.
function ActionTimelineRoot({ events, variant = 'full', hasMore = false, onLoadMore, loadMoreLabel, viewAllHref }: ActionTimelineProps) {
  const t = useT();
  const scoped = variant === 'custody' ? events.filter((event) => event.custody === true) : events;
  const ids = new Set(scoped.map((event) => event.id));
  const isReversal = (event: TimelineEvent) => event.reverses !== undefined && ids.has(event.reverses);
  const ordered = scoped.filter((event) => !isReversal(event)).toSorted((a, b) => Date.parse(b.happenedAt) - Date.parse(a.happenedAt));
  const shown = variant === 'compact' ? ordered.slice(0, COMPACT_COUNT) : ordered;
  return (
    <section aria-label={t('common.timeline.title')} data-action-timeline="" data-variant={variant} className="flex flex-col gap-2">
      {shown.length === 0 ? (
        <ActionTimelineEmpty>{t('common.timeline.empty')}</ActionTimelineEmpty>
      ) : (
        <ol className={cn('flex flex-col gap-2', variant === 'custody' && 'border-l-2 border-border pl-4')}>
          {shown.map((event) => (
            <ActionTimelineEntry key={event.id} event={event} reversals={scoped.filter((other) => other.reverses === event.id && isReversal(other))} />
          ))}
        </ol>
      )}
      {variant === 'compact' && viewAllHref !== undefined ? (
        <a href={viewAllHref} className="text-body text-link underline">
          {t('common.action.viewAll')}
        </a>
      ) : null}
      {hasMore && onLoadMore !== undefined ? <ActionTimelineLoadMore onClick={onLoadMore}>{loadMoreLabel ?? t('common.action.loadMore')}</ActionTimelineLoadMore> : null}
    </section>
  );
}

function ActionTimelineEntry({ event, reversals }: { event: TimelineEvent; reversals: readonly TimelineEvent[] }) {
  return (
    <>
      <ActionTimelineEvent event={event} />
      {reversals.map((reversal) => (
        <ActionTimelineEvent key={reversal.id} event={reversal} reversal />
      ))}
    </>
  );
}

function ActionTimelineEvent({ event, reversal = false }: { event: TimelineEvent; reversal?: boolean }) {
  const t = useT();
  const actor = event.actor ?? t('common.timeline.bySystem');
  return (
    <li data-event-id={event.id} data-kind={event.kind} data-reversal={reversal ? 'true' : undefined} className={cn('flex flex-col gap-2 rounded-md border border-border bg-card p-4', reversal && 'ml-4')}>
      <p className="flex flex-wrap items-baseline gap-2 text-caption text-muted-foreground">
        <OrgDate value={event.happenedAt} kind="datetime" showZone={false} />
        <span>{actor}</span>
      </p>
      <p className="text-body">{event.summary}</p>
      {reversal && event.reason !== undefined ? <p className="text-body text-muted-foreground">{event.reason}</p> : null}
      {event.recordedLater === undefined ? null : (
        <p className="text-caption text-muted-foreground">{t('common.timeline.recordedLater', { delay: event.recordedLater.delay, actor })}</p>
      )}
      {event.link === undefined ? null : (
        <a href={event.link.href} className="text-body text-link underline">
          {event.link.label}
        </a>
      )}
    </li>
  );
}

function ActionTimelineEmpty({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('text-body text-muted-foreground', className)} {...props} />;
}

function ActionTimelineLoadMore(props: ComponentProps<typeof Button>) {
  return <Button variant="outline" size="sm" className="self-start" {...props} />;
}

export const ActionTimeline = Object.assign(ActionTimelineRoot, {
  Event: ActionTimelineEvent,
  Empty: ActionTimelineEmpty,
  LoadMore: ActionTimelineLoadMore,
});
