import { useT } from '@gearlivo/ui-web';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useCallback } from 'react';
import { requireCan } from '../../../../app/guards.ts';
import { ModelForm } from '../../../../app/model-form.tsx';
import { PageHeader, useHomeCrumb } from '../../../../app/page-header.tsx';

export const Route = createFileRoute('/_app/assets/models/new')({
  beforeLoad: ({ context }) => {
    requireCan(context, 'model.manage');
  },
  loader: async ({ context }) => {
    await context.i18n.enterRoute(['cat', 'cmd']);
  },
  component: NewModelPage,
});

function NewModelPage() {
  const t = useT();
  const home = useHomeCrumb();
  const navigate = useNavigate();
  const created = useCallback(
    (modelId: string) => {
      void navigate({ to: '/assets/models/$modelId', params: { modelId } });
    },
    [navigate],
  );
  return (
    <>
      <PageHeader
        crumbs={[home, { label: t('cat.list.title'), to: '/assets' }, { label: t('cat.model.title'), to: '/assets/models' }, { label: t('cat.model.add') }]}
        title={t('cat.model.add')}
      />
      <ModelForm model={undefined} readOnly={false} onCreated={created} />
    </>
  );
}
