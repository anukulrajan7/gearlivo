import { Download, FileText } from 'lucide-react';
import { Icon } from '../../lib/icon.tsx';
import { useT } from '../../lib/ui-context.tsx';
import { Button } from '../../primitives/button.tsx';
import { DisabledReason } from '../disabled-reason/disabled-reason.tsx';

export interface ContractDownloadButtonProps {
  status: 'notRendered' | 'rendering' | 'ready';
  onRender: () => void;
  href?: string;
  offline?: boolean;
  canRender?: boolean;
  failed?: boolean;
}

// GP-S05: the PDF is rendered on demand and needs a connection. Before it exists the button renders it; once it is ready the same place downloads it.
export function ContractDownloadButton({ status, onRender, href, offline = false, canRender = true, failed = false }: ContractDownloadButtonProps) {
  const t = useT();
  if (status === 'ready' && href !== undefined) {
    return (
      <Button asChild variant="outline" data-contract-download="" data-status="ready">
        <a href={href} download>
          <Icon as={Download} size={16} />
          {t('gp.contract.download')}
        </a>
      </Button>
    );
  }
  if (!canRender) return null;
  const reason = offline ? t('common.offline.needsConnection') : undefined;
  return (
    <div data-contract-download="" data-status={status} className="flex flex-col gap-2">
      <DisabledReason variant="inline" disabled={reason !== undefined}>
        <DisabledReason.Target>
          <Button variant="outline" aria-busy={status === 'rendering' ? true : undefined} disabled={status === 'rendering'} onClick={onRender}>
            <Icon as={FileText} size={16} />
            {t(status === 'rendering' ? 'gp.contract.rendering' : 'gp.contract.render')}
          </Button>
        </DisabledReason.Target>
        <DisabledReason.Text>{reason}</DisabledReason.Text>
      </DisabledReason>
      {failed ? (
        <p role="alert" className="text-caption text-danger-subtle-foreground">
          {t('gp.contract.failed')}
        </p>
      ) : null}
    </div>
  );
}
