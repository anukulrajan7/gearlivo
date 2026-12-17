import type { Meta, StoryObj } from '@storybook/react-vite';

function Placeholder() {
  return <div data-testid="placeholder" />;
}

const meta = { title: 'Workbench/Placeholder', component: Placeholder } satisfies Meta<typeof Placeholder>;

export default meta;

export const Empty: StoryObj<typeof meta> = {};
