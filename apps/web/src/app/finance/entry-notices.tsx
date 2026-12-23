import { useT } from '@gearlivo/ui-web';
import type { Ref } from 'react';
import type { Notices } from './late-answer.ts';

const order = ['payment', 'charge', 'reversal'] as const;

export function EntryNotices({ notices, ref }: { readonly notices: Notices; readonly ref: Ref<HTMLDivElement> }) {
  const t = useT();
  const lines = order.flatMap((type) => (notices[type] ?? []).map((notice) => ({ type, notice: typeof notice === 'string' ? { key: notice } : notice })));
  if (lines.length === 0) return null;
  return (
    <div ref={ref} role="status" tabIndex={-1} className="flex flex-col gap-2">
      {lines.map(({ type, notice }) => (
        <p key={`${type}.${notice.key}`} className="text-body">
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
