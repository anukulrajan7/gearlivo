import { useT } from '@gearlivo/ui-web';
import type { Ref } from 'react';
import type { Notices } from './late-answer.ts';

export function EntryNotices({ notices, ref }: { readonly notices: Notices; readonly ref: Ref<HTMLDivElement> }) {
  const t = useT();
  const reversals = Object.keys(notices).filter((slot): slot is `reversal:${string}` => slot.startsWith('reversal:'));
  const lines = (['payment', 'charge', ...reversals] as const).flatMap((slot) => (notices[slot] ?? []).map((notice) => ({ slot, notice: typeof notice === 'string' ? { key: notice } : notice })));
  if (lines.length === 0) return null;
  return (
    <div ref={ref} role="status" tabIndex={-1} className="flex flex-col gap-2">
      {lines.map(({ slot, notice }) => (
        <p key={`${slot}.${notice.key}`} className="text-body">
          {notice.reasonKey === undefined ? (
            t(notice.key, notice.values)
          ) : (
            <>
              <span>{t(notice.key, notice.values)}</span> <span>{t(notice.reasonKey)}</span>
            </>
          )}
        </p>
      ))}
    </div>
  );
}
