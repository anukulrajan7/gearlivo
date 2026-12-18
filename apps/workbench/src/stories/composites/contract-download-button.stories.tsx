import type { Meta, StoryObj } from '@storybook/react-vite';
import { ContractDownloadButton } from '@gearlivo/ui-web';
const meta = { title: 'Composites/ContractDownloadButton' } satisfies Meta;
export default meta;
type Story = StoryObj;

const none = () => undefined;

export const NotRendered: Story = { parameters: { covers: ['status:notRendered'] }, render: () => <ContractDownloadButton status="notRendered" onRender={none} /> };
export const Rendering: Story = { parameters: { covers: ['status:rendering'] }, render: () => <ContractDownloadButton status="rendering" onRender={none} /> };
export const Ready: Story = { parameters: { covers: ['status:ready'] }, render: () => <ContractDownloadButton status="ready" onRender={none} href="#contract.pdf" /> };
export const Offline: Story = { render: () => <ContractDownloadButton status="notRendered" onRender={none} offline /> };
export const Failed: Story = { render: () => <ContractDownloadButton status="notRendered" onRender={none} failed /> };
