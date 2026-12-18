import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';
import type { I18n } from '@gearlivo/i18n';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../src/index.ts';
import { expectAxeClean, loadI18n, renderUi } from './helpers.tsx';

let i18n: I18n;
beforeAll(async () => {
  i18n = await loadI18n();
});

describe('Tabs (CUR-S02 keyboard path)', () => {
  it('CUR-S02: arrow keys move between tabs and show their panel; the markup is axe clean', async () => {
    const user = userEvent.setup();
    const { container } = renderUi(
      <Tabs defaultValue="one">
        <TabsList aria-label="Sections">
          <TabsTrigger value="one">One</TabsTrigger>
          <TabsTrigger value="two">Two</TabsTrigger>
        </TabsList>
        <TabsContent value="one">First panel</TabsContent>
        <TabsContent value="two">Second panel</TabsContent>
      </Tabs>,
      i18n,
    );
    await expectAxeClean(container);
    screen.getByRole('tab', { name: 'One' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Two' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Second panel');
  });
});
