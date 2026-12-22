import { Alert, Icon, useT } from '@gearlivo/ui-web';
import { TriangleAlert } from 'lucide-react';

// RF-055: every invoice screen says in words and with an icon that this is not a tax invoice.
export function DraftMarker() {
  const t = useT();
  return (
    <Alert variant="warning" data-draft-marker="">
      <Icon as={TriangleAlert} size={16} />
      <p className="text-label">{t('rf.invoice.marker')}</p>
    </Alert>
  );
}
