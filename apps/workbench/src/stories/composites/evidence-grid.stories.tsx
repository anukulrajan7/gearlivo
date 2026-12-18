import type { Meta, StoryObj } from '@storybook/react-vite';
import { EvidenceGrid } from '@gearlivo/ui-web';
import type { EvidenceItem } from '@gearlivo/ui-web';
const meta = { title: 'Composites/EvidenceGrid' } satisfies Meta;
export default meta;
type Story = StoryObj;

const ITEMS: EvidenceItem[] = [
  { id: 'e1', alt: 'Front', status: 'stored' },
  { id: 'e2', alt: 'Serial label', status: 'uploading', fromFile: true },
  { id: 'e3', alt: 'Left side', status: 'integrity_failed' },
  { id: 'e4', alt: 'Keyboard', status: 'captured' },
];

export const Ready: Story = { parameters: { covers: ['state:ready'] }, render: () => <EvidenceGrid items={ITEMS} required={4} onRetake={() => undefined} /> };
export const Empty: Story = { render: () => <EvidenceGrid items={[]} required={4} /> };
export const Loading: Story = { parameters: { covers: ['state:loading'] }, render: () => <EvidenceGrid items={ITEMS} state="loading" /> };
export const Error: Story = { parameters: { covers: ['state:error'] }, render: () => <EvidenceGrid items={ITEMS} state="error" onRetry={() => undefined} /> };
