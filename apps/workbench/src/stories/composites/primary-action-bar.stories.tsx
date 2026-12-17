import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { DisabledReason, DropdownMenuItem, PrimaryActionBar, useT } from '@gearlivo/ui-web';

const meta = { title: 'Composites/PrimaryActionBar', parameters: { layout: 'fullscreen' } } satisfies Meta;
export default meta;
type Story = StoryObj;

function Bar({ variant, children }: { variant?: 'sticky-bottom' | 'inline-top'; children?: ReactNode }) {
  const t = useT();
  return (
    <PrimaryActionBar {...(variant === undefined ? {} : { variant })}>
      <PrimaryActionBar.Primary>{t('common.action.save')}</PrimaryActionBar.Primary>
      <PrimaryActionBar.Secondary>{t('common.action.cancel')}</PrimaryActionBar.Secondary>
      {children}
    </PrimaryActionBar>
  );
}

export const StickyBottom: Story = { parameters: { covers: ['variant:sticky-bottom'] }, render: () => <Bar variant="sticky-bottom" /> };
export const InlineTop: Story = { parameters: { covers: ['variant:inline-top'] }, render: () => <Bar variant="inline-top" /> };
export const Responsive: Story = { render: () => <Bar /> };
export const Pending: Story = {
  render: () => (
    <PrimaryActionBar variant="inline-top">
      <PrimaryActionBar.Primary pending="Saving…">Save</PrimaryActionBar.Primary>
    </PrimaryActionBar>
  ),
};
export const WithOverflow: Story = {
  render: () => (
    <Bar variant="inline-top">
      <PrimaryActionBar.Overflow>
        <DropdownMenuItem>Duplicate</DropdownMenuItem>
        <DropdownMenuItem>Archive</DropdownMenuItem>
      </PrimaryActionBar.Overflow>
    </Bar>
  ),
};
export const WithReason: Story = {
  render: () => (
    <PrimaryActionBar variant="inline-top">
      <PrimaryActionBar.Reason>
        <DisabledReason.Target>
          <PrimaryActionBar.Primary>Hand over</PrimaryActionBar.Primary>
        </DisabledReason.Target>
        <DisabledReason.Text>Needs connection</DisabledReason.Text>
      </PrimaryActionBar.Reason>
    </PrimaryActionBar>
  ),
};
export const NotAccepted: Story = {
  render: () => (
    <Bar variant="inline-top">
      <PrimaryActionBar.Status status="rejected" reason="Already collected" />
    </Bar>
  ),
};
