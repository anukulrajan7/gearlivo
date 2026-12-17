import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button, ConfirmDangerous, useT } from '@gearlivo/ui-web';

const meta = { title: 'Composites/ConfirmDangerous' } satisfies Meta;
export default meta;
type Story = StoryObj;

function Confirm({ initiallyOpen, needsConnection = false }: { initiallyOpen: boolean; needsConnection?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <>
      <Button variant="destructive" onClick={() => { setOpen(true); }}>
        {t('common.action.remove')}
      </Button>
      <ConfirmDangerous open={open} onOpenChange={setOpen} onConfirm={() => { setOpen(false); }} needsConnection={needsConnection}>
        <ConfirmDangerous.Title>Remove this member?</ConfirmDangerous.Title>
        <ConfirmDangerous.Consequence>Their rows leave the phone at the next sync.</ConfirmDangerous.Consequence>
        <ConfirmDangerous.Cancel />
        <ConfirmDangerous.Confirm>{t('common.action.remove')}</ConfirmDangerous.Confirm>
      </ConfirmDangerous>
    </>
  );
}

export const Standard: Story = { parameters: { covers: ['variant:standard'] }, render: () => <Confirm initiallyOpen /> };
export const NeedsConnection: Story = { render: () => <Confirm initiallyOpen needsConnection /> };
export const Closed: Story = { render: () => <Confirm initiallyOpen={false} /> };
