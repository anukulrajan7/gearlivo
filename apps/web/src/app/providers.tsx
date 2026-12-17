import { SdkProvider } from '@gearlivo/sdk/react';
import type { Sdk } from '@gearlivo/sdk/react';
import type { I18n } from '@gearlivo/i18n';
import { TooltipProvider, UiProvider } from '@gearlivo/ui-web';
import type { ReactNode } from 'react';

// Organization time zone arrives from the org_basics row with the first screen that formats a date (T11); until then Indian office hours.
const defaultOrgTimeZone = 'Asia/Kolkata';

export function AppProviders({ sdk, i18n, children }: { readonly sdk: Sdk; readonly i18n: I18n; readonly children: ReactNode }) {
  return (
    <SdkProvider sdk={sdk}>
      <UiProvider i18n={i18n} orgTimeZone={defaultOrgTimeZone}>
        <TooltipProvider>{children}</TooltipProvider>
      </UiProvider>
    </SdkProvider>
  );
}
