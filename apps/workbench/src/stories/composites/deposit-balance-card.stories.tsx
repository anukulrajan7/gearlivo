import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, DepositBalanceCard } from '@gearlivo/ui-web';
const meta = { title: 'Composites/DepositBalanceCard' } satisfies Meta;
export default meta;
type Story = StoryObj;

const amounts = { heldPaise: 1000000n, adjustedPaise: 250000n, releasedPaise: 100000n, remainingPaise: 650000n } as const;

export const Ready: Story = { parameters: { covers: ['state:ready'] }, render: () => <DepositBalanceCard showMoney {...amounts} actions={<Button variant="outline">Release</Button>} /> };
export const PendingDeduction: Story = { render: () => <DepositBalanceCard showMoney {...amounts} pendingAdjustmentPaise={50000} /> };
export const Empty: Story = { render: () => <DepositBalanceCard showMoney heldPaise={0} adjustedPaise={0} releasedPaise={0} remainingPaise={0} /> };
export const Hidden: Story = { render: () => <DepositBalanceCard showMoney={false} {...amounts} /> };
export const Loading: Story = { parameters: { covers: ['state:loading'] }, render: () => <DepositBalanceCard showMoney {...amounts} state="loading" /> };
export const Error: Story = { parameters: { covers: ['state:error'] }, render: () => <DepositBalanceCard showMoney {...amounts} state="error" /> };
