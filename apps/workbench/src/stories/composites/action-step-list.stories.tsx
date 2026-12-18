import type { Meta, StoryObj } from '@storybook/react-vite';
import { ActionStepList } from '@gearlivo/ui-web';
import type { ActionStep } from '@gearlivo/ui-web';
const meta = { title: 'Composites/ActionStepList' } satisfies Meta;
export default meta;
type Story = StoryObj;

const STEPS: ActionStep[] = [
  { id: 's1', label: 'Scan laptops', status: 'done' },
  { id: 's2', label: 'Take photos', status: 'current', evidence: { count: 1, required: 4 } },
  { id: 's3', label: 'Customer signs', status: 'blocked', blockedReason: 'Waiting for the customer' },
  { id: 's4', label: 'Receipt', status: 'todo' },
];

export const Ready: Story = { parameters: { covers: ['state:ready'] }, render: () => <ActionStepList steps={STEPS} onOpenStep={() => undefined} /> };
export const Empty: Story = { render: () => <ActionStepList steps={[]} /> };
export const Loading: Story = { parameters: { covers: ['state:loading'] }, render: () => <ActionStepList steps={STEPS} state="loading" /> };
export const Error: Story = { parameters: { covers: ['state:error'] }, render: () => <ActionStepList steps={STEPS} state="error" onRetry={() => undefined} /> };
