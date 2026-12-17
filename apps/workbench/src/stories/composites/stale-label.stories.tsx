import type { Meta, StoryObj } from '@storybook/react-vite';
import { StaleLabel } from '@gearlivo/ui-web';

const meta = { title: 'Composites/StaleLabel' } satisfies Meta;
export default meta;
type Story = StoryObj;

export const Fresh: Story = { parameters: { covers: ['state:fresh'] }, render: () => <StaleLabel state="fresh" /> };
export const Stale: Story = { parameters: { covers: ['state:stale'] }, render: () => <StaleLabel state="stale" updatedAt="2026-12-10T09:30:00Z" /> };
export const Unknown: Story = { parameters: { covers: ['state:unknown'] }, render: () => <StaleLabel state="unknown" /> };
export const SubtleTone: Story = { parameters: { covers: ['tone:subtle'] }, render: () => <StaleLabel state="stale" tone="subtle" updatedAt="2026-12-10T09:30:00Z" /> };
export const WarningTone: Story = { parameters: { covers: ['tone:warning'] }, render: () => <StaleLabel state="stale" tone="warning" updatedAt="2026-12-10T09:30:00Z" /> };
