import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { TermsAcceptance } from '@gearlivo/ui-web';
import type { TermsAcceptanceProps } from '@gearlivo/ui-web';
const meta = { title: 'Composites/TermsAcceptance' } satisfies Meta;
export default meta;
type Story = StoryObj;

const UNITS = [{ id: 'u1', model: 'Dell Latitude 5440', serial: 'SN-5CG312', accessories: ['Charger', 'Laptop bag'] }];

function Terms({ status, viewState, offline, nameError, initialName = '' }: Partial<Pick<TermsAcceptanceProps, 'status' | 'viewState' | 'offline' | 'nameError'>> & { initialName?: string }) {
  const [name, setName] = useState(initialName);
  return (
    <div className="max-w-md">
      <TermsAcceptance
        version="3"
        termsHref="#terms"
        units={UNITS}
        name={name}
        onNameChange={setName}
        onConfirm={() => undefined}
        {...(status === undefined ? {} : { status })}
        {...(viewState === undefined ? {} : { viewState })}
        {...(offline === undefined ? {} : { offline })}
        {...(nameError === undefined ? {} : { nameError })}
      />
    </div>
  );
}

export const Ready: Story = { parameters: { covers: ['status:ready', 'viewState:ready'] }, render: () => <Terms /> };
export const ReadyWithName: Story = { render: () => <Terms initialName="Riya Sharma" /> };
export const NameError: Story = { render: () => <Terms nameError /> };
export const Offline: Story = { render: () => <Terms initialName="Riya Sharma" offline /> };
export const Pending: Story = { parameters: { covers: ['status:pending'] }, render: () => <Terms initialName="Riya Sharma" status="pending" /> };
export const Done: Story = { parameters: { covers: ['status:done'] }, render: () => <Terms status="done" /> };
export const Invalid: Story = { parameters: { covers: ['status:invalid'] }, render: () => <Terms status="invalid" /> };
export const Loading: Story = { parameters: { covers: ['viewState:loading'] }, render: () => <Terms viewState="loading" /> };
export const Error: Story = { parameters: { covers: ['viewState:error'] }, render: () => <Terms viewState="error" /> };
