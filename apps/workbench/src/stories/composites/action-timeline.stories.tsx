import type { Meta, StoryObj } from '@storybook/react-vite';
import { ActionTimeline } from '@gearlivo/ui-web';
import type { TimelineEvent } from '@gearlivo/ui-web';

const meta = { title: 'Composites/ActionTimeline' } satisfies Meta;
export default meta;
type Story = StoryObj;

const EVENTS: TimelineEvent[] = [
  { id: 'e1', happenedAt: '2026-12-10T09:30:00Z', actor: 'Asha', kind: 'asset.inspected', summary: 'Inspected, grade A' },
  { id: 'e2', happenedAt: '2026-12-08T14:05:00Z', actor: 'Ravi', kind: 'custody.handed', summary: 'Handed to Acme Pvt Ltd', custody: true, link: { href: '#rental', label: 'View rental' } },
  { id: 'e3', happenedAt: '2026-12-08T14:20:00Z', actor: 'Ravi', kind: 'custody.correction', summary: 'Handover corrected', custody: true, reverses: 'e2', reason: 'Wrong recipient' },
  { id: 'e4', happenedAt: '2026-12-01T08:00:00Z', kind: 'asset.created', summary: 'Added to stock', recordedLater: { delay: '2 hours' } },
  { id: 'e5', happenedAt: '2026-11-28T11:00:00Z', actor: 'Asha', kind: 'asset.repaired', summary: 'Repair closed' },
];

export const Full: Story = { parameters: { covers: ['variant:full'] }, render: () => <ActionTimeline variant="full" events={EVENTS} /> };
export const Compact: Story = { parameters: { covers: ['variant:compact'] }, render: () => <ActionTimeline variant="compact" events={EVENTS} viewAllHref="#history" /> };
export const Custody: Story = { parameters: { covers: ['variant:custody'] }, render: () => <ActionTimeline variant="custody" events={EVENTS} /> };
export const Empty: Story = { render: () => <ActionTimeline events={[]} /> };
export const LoadMore: Story = { render: () => <ActionTimeline events={EVENTS.slice(0, 2)} hasMore onLoadMore={() => undefined} /> };
