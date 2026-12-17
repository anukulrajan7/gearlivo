import { orgBasicsQuery } from '@gearlivo/sdk';
import { SdkProvider, useQuery } from '@gearlivo/sdk/react';
import type { Sdk } from '@gearlivo/sdk/react';
import type { I18n } from '@gearlivo/i18n';
import { TooltipProvider, UiProvider } from '@gearlivo/ui-web';
import type { ReactNode } from 'react';

// Indian office hours until the org_basics row has synced (or when it names a zone this browser does not know).
const defaultOrgTimeZone = 'Asia/Kolkata';

function isKnownZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || zone === '') return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

// DS-031: every date and time on a screen is shown in the organization's zone, which every role syncs in org_basics.
function OrgUi({ i18n, children }: { readonly i18n: I18n; readonly children: ReactNode }) {
  const basics = useQuery(orgBasicsQuery());
  const zone = basics.data[0]?.['timezone'];
  return (
    <UiProvider i18n={i18n} orgTimeZone={isKnownZone(zone) ? zone : defaultOrgTimeZone}>
      <TooltipProvider>{children}</TooltipProvider>
    </UiProvider>
  );
}

export function AppProviders({ sdk, i18n, children }: { readonly sdk: Sdk; readonly i18n: I18n; readonly children: ReactNode }) {
  return (
    <SdkProvider sdk={sdk}>
      <OrgUi i18n={i18n}>{children}</OrgUi>
    </SdkProvider>
  );
}
