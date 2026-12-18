import type { Meta, StoryObj } from '@storybook/react-vite';
import type { DiscrepancyItem } from '@gearlivo/ui-web';
import { DiscrepancyList } from '@gearlivo/ui-web';
const meta = { title: 'Composites/DiscrepancyList' } satisfies Meta;
export default meta;
type Story = StoryObj;

const ITEMS: DiscrepancyItem[] = [
  { id: 'd1', type: 'accessory_missing', status: 'open', unit: 'GL-000124', item: 'Charger' },
  { id: 'd2', type: 'wrong_unit_returned', status: 'resolved', unit: 'GL-000125', resolution: 'found' },
];

export const Ready: Story = { parameters: { covers: ['state:ready'] }, render: () => <DiscrepancyList items={ITEMS} /> };
export const Empty: Story = { render: () => <DiscrepancyList items={[]} /> };
export const Loading: Story = { parameters: { covers: ['state:loading'] }, render: () => <DiscrepancyList items={ITEMS} state="loading" /> };
export const Error: Story = { parameters: { covers: ['state:error'] }, render: () => <DiscrepancyList items={ITEMS} state="error" /> };
