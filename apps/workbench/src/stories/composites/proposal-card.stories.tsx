import type { Meta, StoryObj } from '@storybook/react-vite';
import { MoneyAmount, ProposalCard } from '@gearlivo/ui-web';
const meta = { title: 'Composites/ProposalCard' } satisfies Meta;
export default meta;
type Story = StoryObj;

const REASONS = ['wrong_amount', 'not_justified', 'duplicate', 'withdrawn'] as const;
const none = () => undefined;

export const Ready: Story = { parameters: { covers: ['state:ready'] }, render: () => <ProposalCard title="Deposit deduction" proposedBy="Asha" proposedAt="18 Dec, 4:10 pm" reasonCodes={REASONS} canDecide onApprove={none} onReject={none}><MoneyAmount paise={50000} qualifier="for a missing charger" /></ProposalCard> };
export const Proposer: Story = { render: () => <ProposalCard title="Deposit deduction" proposedBy="You" reasonCodes={REASONS} canDecide isProposer onApprove={none} onReject={none}>Missing charger</ProposalCard> };
export const Offline: Story = { render: () => <ProposalCard title="Deposit deduction" proposedBy="Asha" reasonCodes={REASONS} canDecide offline onApprove={none} onReject={none}>Missing charger</ProposalCard> };
export const NoPermission: Story = { render: () => <ProposalCard title="Deposit deduction" proposedBy="Asha" reasonCodes={REASONS} canDecide={false} onApprove={none} onReject={none}>Missing charger</ProposalCard> };
export const Loading: Story = { parameters: { covers: ['state:loading'] }, render: () => <ProposalCard title="Deposit deduction" proposedBy="Asha" reasonCodes={REASONS} canDecide onApprove={none} onReject={none} state="loading">x</ProposalCard> };
export const Error: Story = { parameters: { covers: ['state:error'] }, render: () => <ProposalCard title="Deposit deduction" proposedBy="Asha" reasonCodes={REASONS} canDecide onApprove={none} onReject={none} state="error">x</ProposalCard> };
