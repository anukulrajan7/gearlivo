import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { SignaturePad } from '@gearlivo/ui-web';
import type { SignatureMethod } from '@gearlivo/ui-web';
const meta = { title: 'Composites/SignaturePad' } satisfies Meta;
export default meta;
type Story = StoryObj;

function Pad({ initial }: { initial: SignatureMethod }) {
  const [method, setMethod] = useState<SignatureMethod>(initial);
  const [name, setName] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [drawn, setDrawn] = useState(false);
  return (
    <SignaturePad
      method={method}
      onMethodChange={setMethod}
      name={name}
      onNameChange={setName}
      confirmed={confirmed}
      onConfirmedChange={setConfirmed}
      drawn={drawn}
      onDrawnChange={(url) => { setDrawn(url !== undefined); }}
    />
  );
}

export const Draw: Story = { parameters: { covers: ['method:draw'] }, render: () => <Pad initial="draw" /> };
export const Typed: Story = { parameters: { covers: ['method:typed'] }, render: () => <Pad initial="typed" /> };
