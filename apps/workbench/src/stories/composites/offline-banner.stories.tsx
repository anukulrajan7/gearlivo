import type { Meta, StoryObj } from '@storybook/react-vite';
import { OfflineBanner } from '@gearlivo/ui-web';

const meta = { title: 'Composites/OfflineBanner' } satisfies Meta;
export default meta;
type Story = StoryObj;

export const App: Story = { parameters: { covers: ['variant:app'] }, render: () => <OfflineBanner variant="app" offline /> };
export const Inline: Story = { parameters: { covers: ['variant:inline'] }, render: () => <OfflineBanner variant="inline" offline /> };
export const Syncing: Story = { render: () => <OfflineBanner variant="inline" offline={false} syncing /> };
export const Online: Story = { render: () => <OfflineBanner variant="inline" offline={false} /> };
export const WithAction: Story = {
  render: () => (
    <OfflineBanner variant="inline" offline>
      <OfflineBanner.Message>Offline. Scans and handovers save on this phone.</OfflineBanner.Message>
      <OfflineBanner.Action>What works?</OfflineBanner.Action>
    </OfflineBanner>
  ),
};
