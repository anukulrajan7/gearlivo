import { StateGate } from '../../lib/state-gate.tsx';
import type { ViewState } from '../../lib/state-gate.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { StateBadge } from '../state-badge/state-badge.tsx';

export const discrepancyTypes = ['accessory_missing', 'custody_fact_rejected', 'wrong_unit_returned', 'serial_mismatch_override'] as const;
export const discrepancyResolutions = ['found', 'charged_via_deposit', 'written_off', 'data_corrected'] as const;
export type DiscrepancyType = (typeof discrepancyTypes)[number];
export type DiscrepancyResolution = (typeof discrepancyResolutions)[number];

const GROUP = { type: 'discrepancyType', status: 'discrepancy', resolution: 'resolution' } as const;

export interface DiscrepancyItem {
  id: string;
  type: DiscrepancyType;
  status: string;
  unit: string;
  item?: string;
  resolution?: DiscrepancyResolution;
}

export interface DiscrepancyListProps {
  items: readonly DiscrepancyItem[];
  state?: ViewState;
  onRetry?: () => void;
}

// GP-023, GP-076: "Problems to check". A missing accessory is a record for review, never a charge, and each row says so.
export function DiscrepancyList({ items, state = 'ready', onRetry }: DiscrepancyListProps) {
  const t = useT();
  return (
    <StateGate state={state} onRetry={onRetry}>
      <section data-discrepancy-list="" aria-label={t('gp.return.problems')} className="flex flex-col gap-2">
        <h3 className="text-label">{t('gp.return.problems')}</h3>
        {items.length === 0 ? (
          <p className="text-body text-muted-foreground">{t('gp.discrepancy.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center gap-2 rounded-sm border border-border bg-card p-2">
                <span data-latin-only className="font-mono text-mono-sm">
                  {item.unit}
                </span>
                <StateBadge group={GROUP.type} value={item.type} size="sm" />
                {item.item === undefined ? null : <span className="text-body">{item.item}</span>}
                <StateBadge group={GROUP.status} value={item.status} size="sm" />
                {item.resolution === undefined ? null : <StateBadge group={GROUP.resolution} value={item.resolution} size="sm" />}
                {item.type === 'accessory_missing' ? <span className="text-caption text-muted-foreground">{t('gp.return.noCharge')}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </StateGate>
  );
}
