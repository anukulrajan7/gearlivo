import { WifiOff } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '../../lib/cn.ts';
import { Icon } from '../../lib/icon.tsx';
import { useT } from '../../lib/ui-context.tsx';

export interface OfflineBannerProps {
  variant?: 'app' | 'inline';
  offline: boolean;
  syncing?: boolean;
  children?: ReactNode;
}

// Not danger red: offline is expected (Appendix E.1). The status region always exists so a change is announced once, politely.
function OfflineBannerRoot({ variant = 'app', offline, syncing = false, children }: OfflineBannerProps) {
  const t = useT();
  return (
    <div role="status" aria-live="polite" data-offline-banner="" data-variant={variant} className={variant === 'app' ? 'sticky top-0 z-40' : undefined}>
      {offline || syncing ? (
        <div className="flex items-center gap-2 border-b border-border bg-neutral-subtle p-4 text-body text-neutral-subtle-foreground">
          <Icon as={WifiOff} size={20} className="shrink-0 text-neutral-icon" />
          {children ?? <OfflineBannerMessage>{syncing && !offline ? t('cmd.indicator.syncing') : t('common.offline.banner')}</OfflineBannerMessage>}
        </div>
      ) : null}
    </div>
  );
}

function OfflineBannerMessage({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('flex-1', className)} {...props} />;
}

function OfflineBannerAction({ className, ...props }: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      className={cn('min-h-8 rounded-sm px-2 text-label underline outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring', className)}
      {...props}
    />
  );
}

export const OfflineBanner = Object.assign(OfflineBannerRoot, { Message: OfflineBannerMessage, Action: OfflineBannerAction });
