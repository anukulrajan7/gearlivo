import type { Meta, StoryObj } from '@storybook/react-vite';
import { OrgDate, UiProvider, useUi } from '@gearlivo/ui-web';

const meta = { title: 'Composites/OrgDate' } satisfies Meta;
export default meta;
type Story = StoryObj;

function OtherOrgZone() {
  const { t, locale } = useUi();
  return (
    <UiProvider i18n={{ t, locale }} orgTimeZone="America/New_York">
      <OrgDate value="2026-12-10T09:30:00Z" kind="datetime" />
    </UiProvider>
  );
}

export const DateOnly: Story = { parameters: { covers: ['kind:date'] }, render: () => <OrgDate value="2026-12-10T09:30:00Z" kind="date" /> };
export const DateTime: Story = { parameters: { covers: ['kind:datetime'] }, render: () => <OrgDate value="2026-12-10T09:30:00Z" kind="datetime" relative="3 days ago" /> };
export const PlainCalendarDate: Story = { render: () => <OrgDate value="2026-11-03" kind="date" /> };
export const OrgZoneNote: Story = { render: () => <OtherOrgZone /> };
