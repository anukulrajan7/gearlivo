import { Check, CloudOff, Lock, RefreshCw, Upload } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Icon, cn, useT } from '@gearlivo/ui-web';
import { useSyncStatus } from '@gearlivo/sdk/react';

const icons: Readonly<Record<string, LucideIcon>> = { check: Check, 'refresh-cw': RefreshCw, 'cloud-off': CloudOff, upload: Upload, lock: Lock };

const tones: Readonly<Record<string, string>> = {
  synced: 'bg-success-subtle text-success-subtle-foreground',
  syncing: 'bg-info-subtle text-info-subtle-foreground',
  offline: 'bg-neutral-subtle text-neutral-subtle-foreground',
  unsynced: 'bg-warning-subtle text-warning-subtle-foreground',
  'sync-paused': 'bg-warning-subtle text-warning-subtle-foreground',
};

// SHL-026 and CMD-044: exactly one state, icon and word together. Below md the word moves to screen-reader text only (CMD-S09).
// It does not open "Unsynced changes": that screen is not in this slice (plan section 7, point 8).
export function SyncIndicator() {
  const t = useT();
  const { web } = useSyncStatus();
  const label = t(web.labelKey, { count: web.count ?? 0 });
  return (
    <span role="status" aria-live="polite" data-sync-indicator="" data-state={web.state} className={cn('inline-flex min-h-8 items-center gap-2 rounded-xs px-2 text-label whitespace-nowrap', tones[web.state])}>
      <Icon as={icons[web.icon] ?? Check} size={16} />
      <span className="sr-only md:not-sr-only">{label}</span>
    </span>
  );
}
