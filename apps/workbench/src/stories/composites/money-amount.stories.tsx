import type { Meta, StoryObj } from '@storybook/react-vite';
import { MoneyAmount } from '@gearlivo/ui-web';

const meta = { title: 'Composites/MoneyAmount' } satisfies Meta;
export default meta;
type Story = StoryObj;

export const Compact: Story = { parameters: { covers: ['variant:compact'] }, render: () => <MoneyAmount paise={1250000} variant="compact" /> };
export const Exact: Story = { parameters: { covers: ['variant:exact'] }, render: () => <MoneyAmount paise={1250050} variant="exact" /> };
export const Emphasis: Story = { parameters: { covers: ['variant:emphasis'] }, render: () => <MoneyAmount paise={4599900} variant="emphasis" qualifier="Estimated" /> };
export const Negative: Story = { render: () => <MoneyAmount paise={-50000} /> };
export const Large: Story = { render: () => <MoneyAmount paise={123456789012345678n} variant="exact" /> };
