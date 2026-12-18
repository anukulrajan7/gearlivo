import { orgSettingsQuery, selectOrgSettings } from '@gearlivo/sdk';
import { useQuery } from '@gearlivo/sdk/react';
import { LoadingSkeleton, useT } from '@gearlivo/ui-web';
import { createFileRoute } from '@tanstack/react-router';
import { Freshness } from '../../../app/freshness.tsx';
import { GeneralForm } from '../../../app/general-form.tsx';
import { requireCan } from '../../../app/guards.ts';
import { PageHeader, useHomeCrumb } from '../../../app/page-header.tsx';

export const Route = createFileRoute('/_app/settings/general')({
  beforeLoad: ({ context }) => {
    // WSP-S09 is owner only; the matrix gives every other role no read of these settings.
    requireCan(context, 'org.settings.manage');
  },
  component: GeneralPage,
});

function GeneralPage() {
  const t = useT();
  const home = useHomeCrumb();
  const settings = useQuery(orgSettingsQuery(), selectOrgSettings);

  return (
    <>
      <PageHeader crumbs={[home, { label: t('shl.nav.settings') }, { label: t('shl.nav.settingsGeneral') }]} title={t('wsp.settings.title')} />
      <Freshness />
      {settings.data === undefined ? (
        <>
          <LoadingSkeleton shape="line" count={3} />
          {settings.loading ? null : (
            <p role="status" className="text-body text-muted-foreground">
              {t('wsp.settings.loadFailed')}
            </p>
          )}
        </>
      ) : (
        <GeneralForm settings={settings.data} />
      )}
    </>
  );
}
