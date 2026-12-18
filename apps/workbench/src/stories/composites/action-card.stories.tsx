import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, ActionCard } from '@gearlivo/ui-web';
const meta = { title: 'Composites/ActionCard' } satisfies Meta;
export default meta;
type Story = StoryObj;

const base = { type: 'DELIVER', state: 'assigned', target: 'R-1101 · 3 laptops', href: '#action', assignee: 'Riya Sharma', dueAt: '2026-12-18T11:30:00Z', evidence: { count: 2, required: 4 } } as const;

export const Ready: Story = { parameters: { covers: ['viewState:ready', 'denied:false'] }, render: () => <ActionCard {...base} actions={<Button>Start</Button>} /> };
export const Blocked: Story = { render: () => <ActionCard {...base} state="blocked" blockedReason="awaiting_stock" overdueDays={2} /> };
export const Denied: Story = { parameters: { covers: ['denied:true'] }, render: () => <ActionCard {...base} denied actions={<Button>Start</Button>} /> };
export const Loading: Story = { parameters: { covers: ['viewState:loading'] }, render: () => <ActionCard {...base} viewState="loading" /> };
export const Error: Story = { parameters: { covers: ['viewState:error'] }, render: () => <ActionCard {...base} viewState="error" onRetry={() => undefined} /> };
