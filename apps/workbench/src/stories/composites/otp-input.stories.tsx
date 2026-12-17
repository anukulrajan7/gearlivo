import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { OtpInput, useT } from '@gearlivo/ui-web';

const meta = { title: 'Composites/OtpInput' } satisfies Meta;
export default meta;
type Story = StoryObj;

function Otp({ initial = '', error, disabled }: { initial?: string; error?: boolean; disabled?: boolean }) {
  const t = useT();
  const [value, setValue] = useState(initial);
  return <OtpInput length={6} value={value} onChange={setValue} {...(error === true ? { error: t('common.otp.invalid') } : {})} {...(disabled === undefined ? {} : { disabled })} />;
}

export const Empty: Story = { render: () => <Otp /> };
export const PartiallyFilled: Story = { render: () => <Otp initial="482" /> };
export const WithError: Story = { render: () => <Otp initial="482915" error /> };
export const Disabled: Story = { render: () => <Otp initial="48" disabled /> };
