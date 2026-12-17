import { Button, EmptyState, useT } from '@gearlivo/ui-web';
import { Link, createFileRoute } from '@tanstack/react-router';
import { PageHeader } from '../../app/page-header.tsx';

export const Route = createFileRoute('/_app/')({ component: HomePage });

// SHL-021: the Home slot belongs to home-and-reports. Until it is approved, WSP-058 (default, plan section 7 point 4) lands here.
function HomePage() {
  const t = useT();
  return (
    <>
      <PageHeader crumbs={[]} title={t('shl.nav.home')} />
      <EmptyState>
        <EmptyState.Title>{t('shl.home.empty.title')}</EmptyState.Title>
        <EmptyState.Body>{t('shl.home.empty.body')}</EmptyState.Body>
        <EmptyState.Action>
          <div className="flex flex-wrap justify-center gap-2">
            <Button asChild>
              <Link to="/assets/models">{t('shl.home.empty.models')}</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/assets/new">{t('shl.home.empty.addAsset')}</Link>
            </Button>
          </div>
        </EmptyState.Action>
      </EmptyState>
    </>
  );
}
