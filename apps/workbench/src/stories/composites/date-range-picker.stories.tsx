import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { DateRangePicker } from '@gearlivo/ui-web';
import type { DateRangePickerProps, PickedRange } from '@gearlivo/ui-web';
const meta = { title: 'Composites/DateRangePicker' } satisfies Meta;
export default meta;
type Story = StoryObj;

const BLOCKED = [{ start: '2026-12-10', end: '2026-12-12', reason: 'reserved for R-1001' }];

function Picker({ initial = {}, state }: { initial?: PickedRange; state?: DateRangePickerProps['state'] }) {
  const [value, setValue] = useState<PickedRange>(initial);
  return <DateRangePicker value={value} onChange={setValue} blocked={BLOCKED} initialMonth="2026-12" {...(state === undefined ? {} : { state })} />;
}

export const Ready: Story = { parameters: { covers: ['state:ready'] }, render: () => <Picker initial={{ start: '2026-12-01', end: '2026-12-05' }} /> };
export const EndBeforeStart: Story = { render: () => <Picker initial={{ start: '2026-12-05', end: '2026-12-05' }} /> };
export const CrossesBlocked: Story = { render: () => <Picker initial={{ start: '2026-12-08', end: '2026-12-14' }} /> };
export const Loading: Story = { parameters: { covers: ['state:loading'] }, render: () => <Picker state="loading" /> };
export const Error: Story = { parameters: { covers: ['state:error'] }, render: () => <Picker state="error" /> };
