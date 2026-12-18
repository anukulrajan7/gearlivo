import { Button, Card, EmptyState, ErrorState, LoadingSkeleton, useT } from '@gearlivo/ui-web';

// LNK-S03, SHL-038: the one neutral page. Exactly these two strings; no organization, no reason, no way to ask for a new link.
export function InvalidState() {
  const t = useT();
  return (
    <EmptyState>
      <EmptyState.Body>{t('shl.link.invalid.body')}</EmptyState.Body>
    </EmptyState>
  );
}

export function LoadingState() {
  const t = useT();
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-2">
      <span className="sr-only">{t('shl.link.loading')}</span>
      <LoadingSkeleton shape="card" />
    </div>
  );
}

// SHL-040: "No connection" with a retry control. The shell never queues or retries on its own.
export function OfflineState({ onRetry }: { readonly onRetry: () => void }) {
  const t = useT();
  return (
    <ErrorState>
      <ErrorState.Body>{t('shl.link.offline.body')}</ErrorState.Body>
      <ErrorState.Action>
        <Button onClick={onRetry}>{t('shl.error.retry')}</Button>
      </ErrorState.Action>
    </ErrorState>
  );
}

export function minutesFor(seconds: number): number {
  return Math.max(1, Math.ceil(seconds / 60));
}

export function RateLimitedState({ retryAfterSeconds }: { readonly retryAfterSeconds: number }) {
  const t = useT();
  return (
    <Card data-link-state="rate-limited">
      <p role="alert" className="text-body">
        {t('lnk.error.tooMany', { minutes: minutesFor(retryAfterSeconds) })}
      </p>
    </Card>
  );
}
