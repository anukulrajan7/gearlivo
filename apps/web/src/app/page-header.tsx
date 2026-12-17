import { RecordHeader, useT } from '@gearlivo/ui-web';
import { Link } from '@tanstack/react-router';

export type CrumbTarget = '/' | '/assets' | '/settings/team';

export interface PageCrumb {
  readonly label: string;
  readonly to?: CrumbTarget;
}

function CrumbLink({ href, label }: { readonly href: string; readonly label: string }) {
  return (
    <Link to={href === '/assets' ? '/assets' : href === '/settings/team' ? '/settings/team' : '/'} className="text-link underline">
      {label}
    </Link>
  );
}

// SHL-014 and SHL-066: the breadcrumb is the first line of the page header, never in the top bar; the last crumb is the page and not a link.
export function PageHeader({ crumbs, title }: { readonly crumbs: readonly PageCrumb[]; readonly title: string }) {
  return (
    <RecordHeader>
      {crumbs.length === 0 ? null : (
        <RecordHeader.Breadcrumb
          items={crumbs.map((crumb) => (crumb.to === undefined ? { label: crumb.label } : { label: crumb.label, href: crumb.to }))}
          renderLink={(crumb) => <CrumbLink href={crumb.href} label={crumb.label} />}
        />
      )}
      <RecordHeader.Title>{title}</RecordHeader.Title>
    </RecordHeader>
  );
}

export function useHomeCrumb(): PageCrumb {
  return { label: useT()('shl.nav.home'), to: '/' };
}
