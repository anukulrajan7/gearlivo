import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { Button, RecordHeader, StateBadge, useT } from '@gearlivo/ui-web';

const meta = { title: 'Composites/RecordHeader' } satisfies Meta;
export default meta;
type Story = StoryObj;

function Header({ variant, children }: { variant: 'asset' | 'rental' | 'action' | 'customer'; children?: ReactNode }) {
  const t = useT();
  return (
    <RecordHeader variant={variant}>
      <RecordHeader.Breadcrumb
        items={[
          { label: t('shl.nav.assets'), href: '#assets' },
          { label: 'Dell Latitude 5440' },
        ]}
      />
      <RecordHeader.Title>Dell Latitude 5440</RecordHeader.Title>
      <RecordHeader.Identifier>GL-LT-00231</RecordHeader.Identifier>
      <RecordHeader.State>
        <StateBadge group="asset" value="out" />
      </RecordHeader.State>
      <RecordHeader.Custodian>Acme Pvt Ltd</RecordHeader.Custodian>
      <RecordHeader.Meta>Due 3 Nov 2026</RecordHeader.Meta>
      {children}
      <RecordHeader.Actions>
        <Button>{t('common.action.edit')}</Button>
      </RecordHeader.Actions>
    </RecordHeader>
  );
}

export const Asset: Story = { parameters: { covers: ['variant:asset'] }, render: () => <Header variant="asset" /> };
export const Rental: Story = { parameters: { covers: ['variant:rental'] }, render: () => <Header variant="rental" /> };
export const Action: Story = { parameters: { covers: ['variant:action'] }, render: () => <Header variant="action" /> };
export const Customer: Story = { parameters: { covers: ['variant:customer'] }, render: () => <Header variant="customer" /> };
export const Queued: Story = {
  render: () => (
    <Header variant="asset">
      <RecordHeader.Queued status="queued" />
    </Header>
  ),
};
export const ProofAndPresence: Story = {
  render: () => (
    <Header variant="asset">
      <RecordHeader.Proof>Proof attached</RecordHeader.Proof>
      <RecordHeader.Presence>Viewing now: Asha</RecordHeader.Presence>
    </Header>
  ),
};
export const Loading: Story = { render: () => <RecordHeader loading /> };
