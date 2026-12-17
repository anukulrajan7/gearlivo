import type { Meta, StoryObj } from '@storybook/react-vite';
import { StatusChip } from '@gearlivo/ui-web';

const meta = { title: 'Composites/StatusChip' } satisfies Meta;
export default meta;
type Story = StoryObj;

export const Inline: Story = { parameters: { covers: ['variant:inline'] }, render: () => <StatusChip variant="inline" status="synced" /> };
export const Row: Story = {
  parameters: { covers: ['variant:row'] },
  render: () => (
    <StatusChip variant="row" status="queued">
      <StatusChip.Detail>2 min</StatusChip.Detail>
    </StatusChip>
  ),
};
export const Summary: Story = { parameters: { covers: ['variant:summary'] }, render: () => <StatusChip variant="summary" state="synced" /> };
export const Pending: Story = { parameters: { covers: ['status:pending'] }, render: () => <StatusChip status="pending" /> };
export const PendingReserve: Story = { render: () => <StatusChip status="pending" pendingVerb="reserve" /> };
export const Queued: Story = { parameters: { covers: ['status:queued'] }, render: () => <StatusChip status="queued" /> };
export const Synced: Story = { parameters: { covers: ['status:synced'] }, render: () => <StatusChip status="synced" /> };
export const Rejected: Story = {
  parameters: { covers: ['status:rejected'] },
  render: () => (
    <StatusChip variant="row" status="rejected" reason="Already collected">
      <StatusChip.Action>Review</StatusChip.Action>
    </StatusChip>
  ),
};
export const SummarySynced: Story = { parameters: { covers: ['summaryState:synced'] }, render: () => <StatusChip variant="summary" state="synced" /> };
export const SummarySending: Story = { parameters: { covers: ['summaryState:sending'] }, render: () => <StatusChip variant="summary" state="sending" count={3} /> };
export const SummaryWaiting: Story = { parameters: { covers: ['summaryState:waiting'] }, render: () => <StatusChip variant="summary" state="waiting" count={4} /> };
export const SummaryNotAccepted: Story = { parameters: { covers: ['summaryState:notAccepted'] }, render: () => <StatusChip variant="summary" state="notAccepted" count={1} /> };
export const SummarySignIn: Story = { parameters: { covers: ['summaryState:signIn'] }, render: () => <StatusChip variant="summary" state="signIn" /> };
export const SummaryOffline: Story = { parameters: { covers: ['summaryState:offline'] }, render: () => <StatusChip variant="summary" state="offline" /> };
