import { useT } from '@gearlivo/ui-web';
import { useEffect } from 'react';
import type { ReactNode, Ref, RefObject } from 'react';

export interface SummaryItem {
  readonly id: string;
  readonly label: string;
  readonly messageKey: string;
}

export function errorIdOf(fieldId: string): string {
  return `${fieldId}-error`;
}

// DS-044 and STD-WEB-23: the message is linked to its field by id; the field carries aria-invalid and aria-describedby.
export function FieldError({ fieldId, messageKey }: { readonly fieldId: string; readonly messageKey: string | undefined }) {
  const t = useT();
  if (messageKey === undefined) return null;
  return (
    <p id={errorIdOf(fieldId)} className="text-caption text-danger-subtle-foreground">
      {t(messageKey)}
    </p>
  );
}

export function FieldBlock({ children }: { readonly children: ReactNode }) {
  return <div className="flex flex-col gap-2">{children}</div>;
}

// DST-058: focus moves to the summary once it is on the page. An effect runs after the commit; a frame callback can fire before React renders it.
export function useFocusErrorSummary(items: readonly SummaryItem[], summaryRef: RefObject<HTMLDivElement | null>): void {
  useEffect(() => {
    if (items.length > 0) summaryRef.current?.focus();
  }, [items, summaryRef]);
}

// DST-058: after a failed submit, focus moves here; each line jumps to its field.
export function ErrorSummary({ items, summaryRef }: { readonly items: readonly SummaryItem[]; readonly summaryRef: Ref<HTMLDivElement> }) {
  const t = useT();
  if (items.length === 0) return null;
  return (
    <div ref={summaryRef} tabIndex={-1} role="alert" className="flex flex-col gap-2 rounded-md border border-danger-border bg-danger-subtle p-4 text-danger-subtle-foreground outline-none">
      <p className="text-label">{t('common.form.errorSummary', { count: items.length })}</p>
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className="underline"
              onClick={(event) => {
                event.preventDefault();
                document.getElementById(item.id)?.focus();
              }}
            >
              {item.label}: {t(item.messageKey)}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
