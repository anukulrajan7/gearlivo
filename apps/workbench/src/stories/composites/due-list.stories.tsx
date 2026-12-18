import type { Meta, StoryObj } from '@storybook/react-vite';
import { DueList } from '@gearlivo/ui-web';
const meta = { title: 'Composites/DueList' } satisfies Meta;
export default meta;
type Story = StoryObj;

const OVERDUE = [{ id: 'r1', rental: 'R-1093', unit: 'GL-000412', customer: 'Acme Pvt Ltd', dueDate: '2026-12-10', daysLate: 8 }];
const SOON = [
  { id: 'r2', rental: 'R-1101', unit: 'GL-000388', customer: 'Beta Co', dueDate: '2026-12-20' },
  { id: 'r3', rental: 'R-1102', unit: 'GL-000389', customer: 'Beta Co', dueDate: '2026-12-21', hasOpenCollect: true },
];
const none = () => undefined;

export const Ready: Story = { parameters: { covers: ['state:ready'] }, render: () => <DueList overdue={OVERDUE} soon={SOON} canAct onSchedulePickup={none} onExtend={none} /> };
export const ReadOnly: Story = { render: () => <DueList overdue={OVERDUE} soon={SOON} /> };
export const Offline: Story = { render: () => <DueList overdue={OVERDUE} soon={SOON} canAct offline onSchedulePickup={none} /> };
export const AllClear: Story = { render: () => <DueList overdue={[]} soon={[]} /> };
export const Filtered: Story = { render: () => <DueList overdue={[]} soon={[]} filtered onClearFilters={none} /> };
export const Loading: Story = { parameters: { covers: ['state:loading'] }, render: () => <DueList overdue={OVERDUE} soon={SOON} state="loading" /> };
export const Error: Story = { parameters: { covers: ['state:error'] }, render: () => <DueList overdue={OVERDUE} soon={SOON} state="error" onRetry={none} /> };
