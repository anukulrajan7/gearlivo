import { render } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';
import axe from 'axe-core';
import type { ReactElement, ReactNode } from 'react';
import { expect } from 'vitest';
import { createI18n } from '@gearlivo/i18n';
import type { I18n } from '@gearlivo/i18n';
import { UiProvider } from '../src/lib/ui-context.tsx';

// Radix focus guards are span[data-radix-focus-guard][tabindex=0] with aria-hidden. They are meant to be focusable so
// focus can be trapped. Only the aria-hidden-focus rule skips them; every other rule still covers them.
axe.configure({ rules: [{ id: 'aria-hidden-focus', selector: '[aria-hidden="true"]:not([data-radix-focus-guard])' }] });

let shared: I18n | undefined;

export async function loadI18n(): Promise<I18n> {
  shared ??= await createI18n({ locale: 'en-IN', hindiEnabled: false });
  await shared.enterRoute(['common', 'shl', 'cmd', 'gp', 'sa', 'evd']);
  return shared;
}

export function Wrap({ i18n, children }: { i18n: I18n; children: ReactNode }) {
  return (
    <UiProvider i18n={i18n} orgTimeZone="Asia/Kolkata">
      {children}
    </UiProvider>
  );
}

export function renderUi(ui: ReactElement, i18n: I18n): RenderResult {
  return render(<Wrap i18n={i18n}>{ui}</Wrap>);
}

export type Theme = 'light' | 'dark';
export const themes: readonly Theme[] = ['light', 'dark'];

// jsdom has no layout or CSS variables, so colour-contrast is off here. Contrast is proven by the
// tokens pair script (DST-006) and again by Playwright axe in the workbench (T14).
export async function axeViolations(container: Element, theme: Theme): Promise<string[]> {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  const result = await axe.run({ include: [container] }, {
    rules: {
      'color-contrast': { enabled: false },
      region: { enabled: false },
    },
  });
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(' | ')}`);
}

export async function expectAxeClean(container: Element): Promise<void> {
  for (const theme of themes) {
    expect(await axeViolations(container, theme), theme).toEqual([]);
  }
}

export function nth<T>(list: readonly T[], index: number): T {
  const item = list[index];
  if (item === undefined) throw new Error(`No item at index ${String(index)}`);
  return item;
}

export function rowOf(container: Element, row: string): HTMLElement {
  const found = container.querySelector<HTMLElement>(`[data-row="${row}"]`);
  if (found === null) throw new Error(`No [data-row="${row}"]`);
  return found;
}
