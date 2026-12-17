import type { Meta, StoryObj } from '@storybook/react-vite';
import { LoadingSkeleton } from '@gearlivo/ui-web';

const meta = { title: 'Composites/LoadingSkeleton' } satisfies Meta;
export default meta;
type Story = StoryObj;

export const Line: Story = { parameters: { covers: ['shape:line'] }, render: () => <LoadingSkeleton shape="line" count={3} /> };
export const Card: Story = { parameters: { covers: ['shape:card'] }, render: () => <LoadingSkeleton shape="card" count={2} /> };
export const Row: Story = { parameters: { covers: ['shape:row'] }, render: () => <LoadingSkeleton shape="row" count={3} /> };
export const Badge: Story = { parameters: { covers: ['shape:badge'] }, render: () => <LoadingSkeleton shape="badge" /> };
