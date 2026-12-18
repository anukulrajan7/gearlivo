import type { Meta, StoryObj } from '@storybook/react-vite';
import { ScanInput } from '@gearlivo/ui-web';
const meta = { title: 'Composites/ScanInput' } satisfies Meta;
export default meta;
type Story = StoryObj;

const onScan = () => undefined;

export const CameraOff: Story = { parameters: { covers: ['camera:off'] }, render: () => <ScanInput onScan={onScan} progress={{ scanned: 1, total: 3 }} /> };
export const CameraOn: Story = { parameters: { covers: ['camera:on'] }, render: () => <ScanInput onScan={onScan} camera="on" cameraSlot={<div className="flex h-40 items-center justify-center rounded-sm border border-border bg-muted">Camera preview</div>} /> };
export const CameraDenied: Story = { parameters: { covers: ['camera:denied'] }, render: () => <ScanInput onScan={onScan} camera="denied" /> };
export const NoCamera: Story = { parameters: { covers: ['camera:none'] }, render: () => <ScanInput onScan={onScan} camera="none" /> };
export const ResultOk: Story = { parameters: { covers: ['result:ok'] }, render: () => <ScanInput onScan={onScan} result={{ kind: 'ok', serial: 'GL-000233' }} progress={{ scanned: 2, total: 3 }} /> };
export const SerialMismatch: Story = { parameters: { covers: ['result:mismatch'] }, render: () => <ScanInput onScan={onScan} result={{ kind: 'mismatch', scanned: 'GL-000999', expected: 'GL-000233' }} /> };
export const NotFound: Story = { parameters: { covers: ['result:notFound'] }, render: () => <ScanInput onScan={onScan} result={{ kind: 'notFound' }} /> };
export const Duplicate: Story = { parameters: { covers: ['result:duplicate'] }, render: () => <ScanInput onScan={onScan} result={{ kind: 'duplicate', serial: 'GL-000233' }} /> };
export const Disabled: Story = { render: () => <ScanInput onScan={onScan} disabled disabledReason="Needs connection" /> };
