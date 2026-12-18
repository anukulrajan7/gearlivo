import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { AvailabilityCalendar } from '@gearlivo/ui-web';
import type { AvailabilityCalendarProps, PickedRange } from '@gearlivo/ui-web';
const meta = { title: 'Composites/AvailabilityCalendar' } satisfies Meta;
export default meta;
type Story = StoryObj;

const BLOCKED = [
  { start: '2026-12-10', end: '2026-12-12', reason: 'reserved for R-1001' },
  { start: '2026-12-24', end: '2026-12-26' },
];

function Calendar({ initial = {}, state }: { initial?: PickedRange; state?: AvailabilityCalendarProps['state'] }) {
  const [month, setMonth] = useState('2026-12');
  const [value, setValue] = useState<PickedRange>(initial);
  return <AvailabilityCalendar month={month} onMonthChange={setMonth} value={value} onChange={setValue} blocked={BLOCKED} minDate="2026-12-02" {...(state === undefined ? {} : { state })} />;
}

export const Ready: Story = { parameters: { covers: ['state:ready'] }, render: () => <Calendar /> };
export const RangePicked: Story = { render: () => <Calendar initial={{ start: '2026-12-03', end: '2026-12-08' }} /> };
export const Loading: Story = { parameters: { covers: ['state:loading'] }, render: () => <Calendar state="loading" /> };
export const Error: Story = { parameters: { covers: ['state:error'] }, render: () => <Calendar state="error" /> };
