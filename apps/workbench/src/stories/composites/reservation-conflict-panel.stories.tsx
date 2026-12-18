import type { Meta, StoryObj } from '@storybook/react-vite';
import { ReservationConflictPanel } from '@gearlivo/ui-web';
const meta = { title: 'Composites/ReservationConflictPanel' } satisfies Meta;
export default meta;
type Story = StoryObj;

const CONFLICTS = [
  { id: 'c1', unit: 'GL-000233', model: 'Dell Latitude 5440', rental: 'R-1001', from: '2026-12-10', to: '2026-12-15', alternatives: [{ id: 'a1', unit: 'GL-000240' }, { id: 'a2', unit: 'GL-000241' }] },
  { id: 'c2', unit: 'GL-000250', model: 'HP EliteBook 840', rental: 'R-1002', from: '2026-12-10', to: '2026-12-15', alternatives: [], freeFrom: '2026-12-20' },
];

export const WithAlternatives: Story = { render: () => <ReservationConflictPanel conflicts={CONFLICTS.slice(0, 1)} onUseAlternative={() => undefined} /> };
export const NoAlternatives: Story = { render: () => <ReservationConflictPanel conflicts={CONFLICTS.slice(1)} onUseAlternative={() => undefined} onChangeDates={() => undefined} onChangeModel={() => undefined} /> };
export const Pending: Story = { render: () => <ReservationConflictPanel conflicts={CONFLICTS} onUseAlternative={() => undefined} onChangeDates={() => undefined} onChangeModel={() => undefined} pending /> };
