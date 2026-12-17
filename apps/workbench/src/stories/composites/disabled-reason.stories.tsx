import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, DisabledReason, useT } from '@gearlivo/ui-web';

const meta = { title: 'Composites/DisabledReason' } satisfies Meta;
export default meta;
type Story = StoryObj;

function Reason({ variant, disabled = true }: { variant: 'inline' | 'summary'; disabled?: boolean }) {
  const t = useT();
  return (
    <DisabledReason variant={variant} disabled={disabled}>
      <DisabledReason.Target>
        <Button>{t('common.action.save')}</Button>
      </DisabledReason.Target>
      <DisabledReason.Text>{t('common.disabled.noPermission')}</DisabledReason.Text>
    </DisabledReason>
  );
}

export const Inline: Story = { parameters: { covers: ['variant:inline'] }, render: () => <Reason variant="inline" /> };
export const Summary: Story = { parameters: { covers: ['variant:summary'] }, render: () => <Reason variant="summary" /> };
export const Enabled: Story = { render: () => <Reason variant="inline" disabled={false} /> };
