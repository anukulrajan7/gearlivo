import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, EmptyState, useT } from '@gearlivo/ui-web';

const meta = { title: 'Composites/EmptyState' } satisfies Meta;
export default meta;
type Story = StoryObj;

function FirstRun() {
  const t = useT();
  return (
    <EmptyState variant="first-run">
      <EmptyState.Title>{t('shl.nav.assets')}</EmptyState.Title>
      <EmptyState.Body>{t('common.timeline.empty')}</EmptyState.Body>
      <EmptyState.Action>
        <Button>{t('common.action.next')}</Button>
      </EmptyState.Action>
    </EmptyState>
  );
}

export const FirstRunVariant: Story = { name: 'First run', parameters: { covers: ['variant:first-run'] }, render: () => <FirstRun /> };
export const Filtered: Story = { parameters: { covers: ['variant:filtered'] }, render: () => <EmptyState variant="filtered" onClearFilters={() => undefined} /> };
export const AllClear: Story = { parameters: { covers: ['variant:all-clear'] }, render: () => <EmptyState variant="all-clear" /> };
export const Blocked: Story = {
  parameters: { covers: ['variant:blocked'] },
  render: () => <EmptyState variant="blocked" prerequisite={{ label: 'Add a model', href: '#new-model' }} />,
};
