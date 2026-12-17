import type { Meta, StoryObj } from '@storybook/react-vite';
import { StateBadge } from '@gearlivo/ui-web';

const meta = { title: 'Composites/StateBadge' } satisfies Meta;
export default meta;
type Story = StoryObj;

export const Quiet: Story = { parameters: { covers: ['appearance:quiet'] }, render: () => <StateBadge group="asset" value="available" context="row" /> };
export const Subtle: Story = { parameters: { covers: ['appearance:subtle'] }, render: () => <StateBadge group="asset" value="inspection" context="row" /> };
export const Solid: Story = { parameters: { covers: ['appearance:solid'] }, render: () => <StateBadge group="assetDerived" value="overdue" context="header" appearance="solid" /> };
export const Outline: Story = { parameters: { covers: ['appearance:outline'] }, render: () => <StateBadge group="asset" value="retired" context="row" /> };
export const RowContext: Story = { parameters: { covers: ['context:row'] }, render: () => <StateBadge group="asset" value="out" context="row" /> };
export const HeaderContext: Story = { parameters: { covers: ['context:header'] }, render: () => <StateBadge group="asset" value="out" context="header" /> };
export const SizeSmall: Story = { parameters: { covers: ['size:sm'] }, render: () => <StateBadge group="asset" value="repair" size="sm" /> };
export const SizeMedium: Story = { parameters: { covers: ['size:md'] }, render: () => <StateBadge group="asset" value="repair" size="md" /> };
export const Danger: Story = { render: () => <StateBadge group="asset" value="lost" context="row" /> };
export const Unmapped: Story = { render: () => <StateBadge group="asset" value="not-in-the-map" /> };
