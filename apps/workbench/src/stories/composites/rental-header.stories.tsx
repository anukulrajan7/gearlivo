import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, MoneyAmount, RentalHeader } from '@gearlivo/ui-web';
const meta = { title: 'Composites/RentalHeader' } satisfies Meta;
export default meta;
type Story = StoryObj;

const base = { rentalId: 'R-1093', customerName: 'Acme Pvt Ltd', start: '2026-12-01', end: '2026-12-15', basis: 'daily', unitCount: 2, status: 'active' } as const;

export const Ready: Story = { parameters: { covers: ['state:ready'] }, render: () => <RentalHeader {...base} showMoney money={<MoneyAmount paise={4250000} qualifier="excl. GST" />} actions={<Button>Receive return</Button>} /> };
export const MoneyHidden: Story = { render: () => <RentalHeader {...base} money={<MoneyAmount paise={4250000} />} /> };
export const Stale: Story = { render: () => <RentalHeader {...base} staleState="stale" updatedAt="2026-12-10T09:30:00Z" /> };
export const Loading: Story = { parameters: { covers: ['state:loading'] }, render: () => <RentalHeader {...base} state="loading" /> };
export const Error: Story = { parameters: { covers: ['state:error'] }, render: () => <RentalHeader {...base} state="error" onRetry={() => undefined} /> };
