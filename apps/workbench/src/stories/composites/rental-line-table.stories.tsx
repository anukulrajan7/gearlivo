import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, RentalLineTable } from '@gearlivo/ui-web';
import type { RentalLine } from '@gearlivo/ui-web';
const meta = { title: 'Composites/RentalLineTable' } satisfies Meta;
export default meta;
type Story = StoryObj;

const LINES: RentalLine[] = [
  { id: 'l1', unit: 'GL-000233', serial: 'SN-5CG312', status: 'out', due: { kind: 'overdue', date: '2026-12-01', daysLate: 3 } },
  { id: 'l2', unit: 'GL-000234', serial: 'SN-5CG313', status: 'out', due: { kind: 'onTime', date: '2026-12-20' } },
  { id: 'l3', unit: 'GL-000235', serial: 'SN-5CG314', status: 'reserved', queued: true },
];

export const Ready: Story = { parameters: { covers: ['state:ready'] }, render: () => <RentalLineTable lines={LINES} renderActions={(line) => <Button size="sm" variant="outline">{`Open ${line.unit}`}</Button>} /> };
export const Empty: Story = { render: () => <RentalLineTable lines={[]} /> };
export const Loading: Story = { parameters: { covers: ['state:loading'] }, render: () => <RentalLineTable lines={LINES} state="loading" /> };
export const Error: Story = { parameters: { covers: ['state:error'] }, render: () => <RentalLineTable lines={LINES} state="error" onRetry={() => undefined} /> };
