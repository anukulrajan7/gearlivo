import type { Meta, StoryObj } from '@storybook/react-vite';
import { ErrorState } from '@gearlivo/ui-web';

const meta = { title: 'Composites/ErrorState' } satisfies Meta;
export default meta;
type Story = StoryObj;

export const Page: Story = { parameters: { covers: ['variant:page'] }, render: () => <ErrorState variant="page" code="ERR_SYNC_503" onRetry={() => undefined} /> };
export const Inline: Story = { parameters: { covers: ['variant:inline'] }, render: () => <ErrorState variant="inline" onRetry={() => undefined} /> };
export const WithoutRetry: Story = { render: () => <ErrorState variant="inline" code="ERR_FORBIDDEN" /> };
