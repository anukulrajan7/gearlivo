import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { AccessoryChecklist } from '@gearlivo/ui-web';
import type { AccessoryChecklistProps, AccessoryItem } from '@gearlivo/ui-web';
const meta = { title: 'Composites/AccessoryChecklist' } satisfies Meta;
export default meta;
type Story = StoryObj;

const ITEMS: AccessoryItem[] = [
  { id: 'charger', name: 'Charger', required: true, answer: 'missing' },
  { id: 'bag', name: 'Laptop bag', required: false, answer: 'present' },
  { id: 'mouse', name: 'Mouse', required: false },
  { id: 'dock', name: 'Dock', required: true, waived: true, waiveReason: 'sent separately' },
];

function Checklist({ context, canWaive = false, state }: { context: 'handover' | 'return'; canWaive?: boolean; state?: AccessoryChecklistProps['state'] }) {
  const [items, setItems] = useState(ITEMS);
  return (
    <AccessoryChecklist
      context={context}
      items={items}
      canWaive={canWaive}
      onWaive={() => undefined}
      onAnswer={(id, answer) => { setItems(items.map((item) => (item.id === id ? { ...item, answer } : item))); }}
      {...(state === undefined ? {} : { state })}
    />
  );
}

export const Handover: Story = { parameters: { covers: ['context:handover', 'state:ready'] }, render: () => <Checklist context="handover" /> };
export const HandoverCanWaive: Story = { render: () => <Checklist context="handover" canWaive /> };
export const Return: Story = { parameters: { covers: ['context:return'] }, render: () => <Checklist context="return" /> };
export const Loading: Story = { parameters: { covers: ['state:loading'] }, render: () => <Checklist context="handover" state="loading" /> };
export const Error: Story = { parameters: { covers: ['state:error'] }, render: () => <Checklist context="handover" state="error" /> };
