import { createContext, useContext, useMemo } from 'react';
import type { ReactNode } from 'react';
import { isShippedLocale } from '@gearlivo/i18n';
import type { I18n, ShippedLocale } from '@gearlivo/i18n';

export interface CopyValue {
  t: I18n['t'];
  locale: ShippedLocale;
  orgTimeZone: string;
}

const CopyContext = createContext<CopyValue | undefined>(undefined);

interface CopyProviderProps {
  i18n: Pick<I18n, 't' | 'locale'>;
  orgTimeZone: string;
  children: ReactNode;
}

// SHL-042: the organization zone comes from session context, never from the device. The en-XA
// pseudo-locale formats money and dates like en-IN.
export function CopyProvider({ i18n, orgTimeZone, children }: CopyProviderProps) {
  const locale = i18n.locale;
  const t = i18n.t;
  const value = useMemo<CopyValue>(
    () => ({ t, locale: isShippedLocale(locale) ? locale : 'en-IN', orgTimeZone }),
    [t, locale, orgTimeZone],
  );
  return <CopyContext.Provider value={value}>{children}</CopyContext.Provider>;
}

export function useCopy(): CopyValue {
  const value = useContext(CopyContext);
  if (value === undefined) throw new Error('ui-native: wrap the app in CopyProvider');
  return value;
}
