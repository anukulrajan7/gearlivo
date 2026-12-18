import { Image as ImageIcon } from 'lucide-react';
import { StateGate } from '../../lib/state-gate.tsx';
import type { ViewState } from '../../lib/state-gate.tsx';
import { Icon } from '../../lib/icon.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';
import { StateBadge } from '../state-badge/state-badge.tsx';

const EVIDENCE_GROUP = 'evidence';

export interface EvidenceItem {
  id: string;
  alt: string;
  status: string;
  src?: string;
  fromFile?: boolean;
}

export interface EvidenceGridProps {
  items: readonly EvidenceItem[];
  // Names the landmark when a screen shows more than one grid (axe landmark-unique); defaults to "Photos".
  label?: string;
  required?: number;
  onRetake?: (id: string) => void;
  state?: ViewState;
  onRetry?: () => void;
}

const FAILED = new Set(['integrity_failed', 'invalid_media', 'upload_expired']);

// EVD, GP-013: only a `stored` item is proof, so only stored items are counted. Every other status shows its own badge and, when failed, a way to capture again.
export function EvidenceGrid({ items, label, required, onRetake, state = 'ready', onRetry }: EvidenceGridProps) {
  const t = useT();
  const stored = items.filter((item) => item.status === 'stored').length;
  return (
    <StateGate state={state} shape="card" rows={2} onRetry={onRetry}>
      <section data-evidence-grid="" aria-label={label ?? t('gp.evidence.title')} className="flex flex-col gap-2">
        <p role="status" aria-live="polite" className="text-label">
          {required === undefined ? t('gp.receipt.photos', { count: stored }) : t('gp.counter.photoCount', { count: stored, required })}
        </p>
        {items.length === 0 ? (
          <p className="text-body text-muted-foreground">{t('gp.evidence.empty')}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {items.map((item) => (
              <li key={item.id} className="flex flex-col gap-2 rounded-sm border border-border bg-card p-2">
                {item.src === undefined ? (
                  <div role="img" aria-label={item.alt} className="flex h-24 items-center justify-center rounded-xs bg-muted">
                    <Icon as={ImageIcon} size={32} className="text-muted-foreground" />
                  </div>
                ) : (
                  <img src={item.src} alt={item.alt} className="h-24 w-full rounded-xs object-cover" />
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <StateBadge group={EVIDENCE_GROUP} value={item.status} size="sm" />
                  {item.fromFile === true ? <span className="text-caption text-muted-foreground">{t('gp.counter.fromFile')}</span> : null}
                </div>
                {FAILED.has(item.status) && onRetake !== undefined ? (
                  <Button size="sm" variant="outline" aria-label={t('gp.evidence.retakeFor', { name: item.alt })} onClick={() => { onRetake(item.id); }}>
                    {t('gp.evidence.retake')}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </StateGate>
  );
}
