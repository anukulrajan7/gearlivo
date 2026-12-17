import { createContext, use } from 'react';
import type { ReactNode } from 'react';
import { isShippedLocale } from '@gearlivo/i18n';
import type { I18n, ShippedLocale } from '@gearlivo/i18n';

export type Translate = I18n['t'];

export interface UiContextValue {
  t: Translate;
  locale: ShippedLocale;
  orgTimeZone: string;
}

const UiContext = createContext<UiContextValue | undefined>(undefined);

export interface UiProviderProps {
  i18n: Pick<I18n, 't' | 'locale'>;
  orgTimeZone: string;
  children: ReactNode;
}

export function UiProvider({ i18n, orgTimeZone, children }: UiProviderProps) {
  const locale = isShippedLocale(i18n.locale) ? i18n.locale : 'en-IN';
  return <UiContext value={{ t: i18n.t, locale, orgTimeZone }}>{children}</UiContext>;
}

export function useUi(): UiContextValue {
  const value = use(UiContext);
  if (value === undefined) throw new Error('UiProvider is missing: wrap the app (or the test) in <UiProvider i18n orgTimeZone>.');
  return value;
}

export function useT(): Translate {
  return useUi().t;
}
