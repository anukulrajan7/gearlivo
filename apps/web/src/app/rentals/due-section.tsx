import { useRentalDue } from '@gearlivo/sdk/react';
import type { DueLine } from '@gearlivo/sdk';
import { DueList } from '@gearlivo/ui-web';
import type { DueRow } from '@gearlivo/ui-web';
import { useSyncStatus } from '@gearlivo/sdk/react';
import { useT } from '@gearlivo/ui-web';
import { rentalLabel } from './labels.ts';

function rowOf(line: DueLine): DueRow {
  return {
    id: line.id,
    rental: rentalLabel(line.rentalId),
    unit: line.businessId ?? line.serial ?? line.assetId,
    customer: line.customerName ?? '',
    dueDate: line.endOn,
    ...(line.dueState === 'overdue' ? { daysLate: Math.abs(line.daysLeft) } : {}),
  };
}

// GP-S06, GP-020, GP-051: the groups are derived on this device from the synced lines and the organization calendar. No row action is wired here: "Schedule pickup" belongs to the actions screens (S2-T17) and "Extend" to the extensions spec (GP-050), so DueList gets neither handler.
export function DueSection() {
  const t = useT();
  const due = useRentalDue();
  const status = useSyncStatus();
  return (
    <section aria-label={t('gp.due.title')} className="flex flex-col gap-2">
      <DueList
        overdue={due.data.overdue.map(rowOf)}
        soon={due.data.dueSoon.map(rowOf)}
        offline={!status.input.connected}
        state={due.loading ? 'loading' : 'ready'}
      />
    </section>
  );
}
