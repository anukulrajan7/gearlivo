import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, useT } from '@gearlivo/ui-web';
import { useRef } from 'react';
import type { RefObject } from 'react';
import { ChargeReview } from './charge-review.tsx';

interface ChargeReviewSheetProps {
  readonly chargeId: string;
  readonly onClose: () => void;
  readonly onDecided: (noticeKey: string) => void;
  readonly onLateDecision: () => void;
  /** Takes the focus after a decision, because the row that opened the review is about to go. */
  readonly noticeRef: RefObject<HTMLElement | null>;
}

// RF-061: the review opens over the page the viewer is on; closing returns there with the focus and position kept; after a decision the focus goes to the notice.
export function ChargeReviewSheet({ chargeId, onClose, onDecided, onLateDecision, noticeRef }: ChargeReviewSheetProps) {
  const t = useT();
  const opener = useRef<HTMLElement | null>(null);
  const decided = useRef(false);
  return (
    <Sheet open onOpenChange={(next) => { if (!next) onClose(); }}>
      <SheetContent
        className="overflow-y-auto"
        onOpenAutoFocus={() => {
          opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          const target = decided.current ? noticeRef.current : opener.current;
          if (!target?.isConnected) return;
          event.preventDefault();
          target.focus();
        }}
      >
        <SheetHeader>
          <SheetTitle>{t('rf.review.title')}</SheetTitle>
          <SheetDescription>{t('rf.review.description')}</SheetDescription>
        </SheetHeader>
        <ChargeReview
          chargeId={chargeId}
          heading="h3"
          onLateDecision={onLateDecision}
          onDecided={(noticeKey) => {
            decided.current = true;
            onDecided(noticeKey);
            onClose();
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
