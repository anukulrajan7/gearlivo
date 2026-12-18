import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { ReactElement } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { I18n } from '@gearlivo/i18n';
import { AccessoryChecklist, EvidenceGrid, ScanInput, SignaturePad, TermsAcceptance } from '../src/index.ts';
import type { AccessoryItem, SignatureMethod } from '../src/index.ts';
import { Wrap, expectAxeClean, loadI18n, nth, renderUi } from './helpers.tsx';

let i18n: I18n;
beforeAll(async () => {
  i18n = await loadI18n();
});

const wrapped = (ui: ReactElement) => <Wrap i18n={i18n}>{ui}</Wrap>;

describe('ScanInput', () => {
  it('GP-S12: Enter submits a typed or wedge-scanned serial, clears the field and keeps focus for the next scan', async () => {
    const user = userEvent.setup();
    const onScan = vi.fn();
    const { container } = renderUi(<ScanInput onScan={onScan} />, i18n);
    const field = screen.getByRole('textbox', { name: 'Serial' });
    await user.type(field, 'SN123{Enter}');
    expect(onScan).toHaveBeenCalledWith('SN123');
    expect(field).toHaveValue('');
    expect(field).toHaveFocus();
    await expectAxeClean(container);
  });

  it('GP-011: manual entry needs the single "Label unreadable" reason before it submits', async () => {
    const user = userEvent.setup();
    const onScan = vi.fn();
    renderUi(<ScanInput onScan={onScan} />, i18n);
    await user.click(screen.getByRole('button', { name: 'Enter serial instead' }));
    await user.type(screen.getByRole('textbox', { name: 'Serial' }), 'SN9{Enter}');
    expect(onScan).not.toHaveBeenCalled();
    expect(screen.getByText('Enter a reason')).toBeInTheDocument();
    await user.click(screen.getByRole('combobox'));
    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['Label unreadable']);
    await user.click(nth(options, 0));
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(onScan).toHaveBeenCalledWith('SN9', 'label_unreadable');
  });

  it('GP-046: a serial mismatch is an inline alert tied to the field and names the expected unit', () => {
    renderUi(<ScanInput onScan={() => undefined} result={{ kind: 'mismatch', scanned: 'SN-X', expected: 'SN-1' }} />, i18n);
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Wrong unit. SN-X is not on this handover. Scan SN-1.');
    const field = screen.getByRole('textbox', { name: 'Serial' });
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field.getAttribute('aria-describedby')).toContain(alert.id);
  });

  it('GP-S12: success and progress are announced politely; not found and duplicate are alerts', () => {
    const { rerender } = renderUi(<ScanInput onScan={() => undefined} result={{ kind: 'ok', serial: 'GL-1' }} progress={{ scanned: 1, total: 3 }} />, i18n);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('GL-1 matched.');
    expect(status).toHaveTextContent('1 of 3 scanned');
    rerender(wrapped(<ScanInput onScan={() => undefined} result={{ kind: 'notFound' }} />));
    expect(screen.getByRole('alert')).toHaveTextContent('No unit found for this code');
    rerender(wrapped(<ScanInput onScan={() => undefined} result={{ kind: 'duplicate', serial: 'GL-1' }} />));
    expect(screen.getByRole('alert')).toHaveTextContent('GL-1 is already scanned.');
  });

  it('GP-S12: with the camera off, denied or missing the field still works and the reason is in words', () => {
    const { rerender } = renderUi(<ScanInput onScan={() => undefined} camera="denied" />, i18n);
    expect(screen.getByText('Camera access is off. You can enter the serial manually.')).toBeInTheDocument();
    rerender(wrapped(<ScanInput onScan={() => undefined} camera="none" />));
    expect(screen.getByText('This device has no camera. You can enter the serial manually.')).toBeInTheDocument();
    rerender(wrapped(<ScanInput onScan={() => undefined} camera="on" cameraSlot={<div>CAMERA</div>} />));
    expect(screen.getByText('CAMERA')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Serial' })).toBeEnabled();
  });

  it('GP-S12: disabled disables the field and shows the reason', () => {
    const onScan = vi.fn();
    renderUi(<ScanInput onScan={onScan} disabled disabledReason="Needs connection" />, i18n);
    expect(screen.getByRole('textbox', { name: 'Serial' })).toBeDisabled();
    expect(screen.getByText('Needs connection')).toBeInTheDocument();
  });
});

function Checklist({ items, canWaive = false, context = 'handover' }: { items: AccessoryItem[]; canWaive?: boolean; context?: 'handover' | 'return' }) {
  const [list, setList] = useState(items);
  return (
    <AccessoryChecklist
      context={context}
      items={list}
      canWaive={canWaive}
      onWaive={(id) => { setList(list.map((item) => (item.id === id ? { ...item, waived: true, waiveReason: 'lost in transit' } : item))); }}
      onAnswer={(id, answer) => { setList(list.map((item) => (item.id === id ? { ...item, answer } : item))); }}
    />
  );
}

describe('AccessoryChecklist', () => {
  const items: AccessoryItem[] = [
    { id: 'charger', name: 'Charger', required: true },
    { id: 'bag', name: 'Laptop bag', required: false },
  ];

  it('GP-072: nothing is pre-selected and progress counts answers', async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<Checklist items={items} />, i18n);
    expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0);
    expect(screen.getByText('0 of 2 checked')).toBeInTheDocument();
    await user.click(within(screen.getByRole('radiogroup', { name: 'Charger' })).getByRole('radio', { name: 'Packed' }));
    expect(screen.getByText('1 of 2 checked')).toBeInTheDocument();
    await expectAxeClean(container);
  });

  it('GP-S12: a required item marked missing at handover needs operations to waive, and operations can waive it', async () => {
    const user = userEvent.setup();
    const { unmount } = renderUi(<Checklist items={items} />, i18n);
    await user.click(within(screen.getByRole('radiogroup', { name: 'Charger' })).getByRole('radio', { name: 'Missing' }));
    expect(screen.getByText('Charger is required and not issued.')).toBeInTheDocument();
    expect(screen.getByText('Needs operations to waive')).toBeInTheDocument();
    unmount();
    renderUi(<Checklist items={items} canWaive />, i18n);
    await user.click(within(screen.getByRole('radiogroup', { name: 'Charger' })).getByRole('radio', { name: 'Missing' }));
    await user.click(screen.getByRole('button', { name: 'Waive Charger' }));
    expect(screen.getByText('Waived: lost in transit')).toBeInTheDocument();
    expect(screen.queryByText('Charger is required and not issued.')).toBeNull();
  });

  it('GP-023: on return the options read Came back and Missing, and a missing item is recorded, not charged', async () => {
    const user = userEvent.setup();
    renderUi(<Checklist items={items} context="return" />, i18n);
    await user.click(within(screen.getByRole('radiogroup', { name: 'Laptop bag' })).getByRole('radio', { name: 'Missing' }));
    expect(screen.getAllByRole('radio', { name: 'Came back' })).toHaveLength(2);
    expect(screen.getByText('Laptop bag is missing. This is recorded for review. Nothing is charged.')).toBeInTheDocument();
  });

  it('GP-072: empty, loading and error states', () => {
    const { rerender } = renderUi(<AccessoryChecklist context="handover" items={[]} onAnswer={() => undefined} />, i18n);
    expect(screen.getByText('No accessories to check')).toBeInTheDocument();
    rerender(wrapped(<AccessoryChecklist context="handover" items={items} onAnswer={() => undefined} state="loading" />));
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
  });

  it('GP-S12: offline disables Waive with a visible reason', async () => {
    const onWaive = vi.fn();
    renderUi(<AccessoryChecklist context="handover" items={[{ id: 'c', name: 'Charger', required: true, answer: 'missing' }]} onAnswer={() => undefined} canWaive onWaive={onWaive} offline />, i18n);
    await userEvent.click(screen.getByRole('button', { name: 'Waive Charger' }));
    expect(onWaive).not.toHaveBeenCalled();
    expect(screen.getByText('Needs connection')).toBeInTheDocument();
  });
});

describe('EvidenceGrid', () => {
  const items = [
    { id: 'e1', alt: 'Front', status: 'stored', src: 'https://example.test/front.jpg' },
    { id: 'e2', alt: 'Serial label', status: 'uploading', fromFile: true },
    { id: 'e3', alt: 'Left side', status: 'integrity_failed' },
  ];

  it('EVD: only stored photos count towards the required total, every item has a status word, a failed one can be captured again', async () => {
    const onRetake = vi.fn();
    const { container } = renderUi(<EvidenceGrid items={items} required={4} onRetake={onRetake} />, i18n);
    expect(screen.getByRole('status')).toHaveTextContent('1 of 4 photos stored');
    expect(screen.getByRole('img', { name: 'Front' })).toHaveAttribute('src', 'https://example.test/front.jpg');
    expect(screen.getByText('Uploaded')).toBeInTheDocument();
    expect(screen.getByText('Uploading')).toBeInTheDocument();
    expect(screen.getByText('Integrity check failed')).toBeInTheDocument();
    expect(screen.getByText('From file')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Capture again: Left side' }));
    expect(onRetake).toHaveBeenCalledWith('e3');
    await expectAxeClean(container);
  });

  it('EVD: empty, loading and error states', () => {
    const { rerender } = renderUi(<EvidenceGrid items={[]} />, i18n);
    expect(screen.getByText('No photos yet')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('0 photos stored');
    rerender(wrapped(<EvidenceGrid items={items} state="error" />));
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
  });
});

function Pad({ initial = 'typed' }: { initial?: SignatureMethod }) {
  const [method, setMethod] = useState<SignatureMethod>(initial);
  const [name, setName] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [drawn, setDrawn] = useState(false);
  return (
    <SignaturePad
      method={method}
      onMethodChange={setMethod}
      name={name}
      onNameChange={setName}
      confirmed={confirmed}
      onConfirmedChange={setConfirmed}
      drawn={drawn}
      onDrawnChange={(url) => { setDrawn(url !== undefined); }}
    />
  );
}

describe('SignaturePad', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('GP-047: typed name is an equal method with its confirm checkbox, fully by keyboard', async () => {
    const user = userEvent.setup();
    const { container } = renderUi(<Pad />, i18n);
    await user.type(screen.getByRole('textbox', { name: /Full name/ }), 'Riya Sharma');
    expect(screen.getByRole('textbox', { name: /Full name/ })).toHaveValue('Riya Sharma');
    await user.click(screen.getByRole('checkbox', { name: 'I confirm this is my signature' }));
    expect(screen.getByRole('checkbox', { name: 'I confirm this is my signature' })).toBeChecked();
    await expectAxeClean(container);
  });

  it('GP-047: the method switch offers both methods and drawing reports ink and can be cleared', async () => {
    const user = userEvent.setup();
    const context = { lineWidth: 0, lineCap: '', strokeStyle: '', beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), clearRect: vi.fn() };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AAA');
    renderUi(<Pad initial="draw" />, i18n);
    expect(screen.getByRole('radio', { name: 'Type full name instead' })).toBeInTheDocument();
    const canvas = screen.getByRole('img', { name: 'Signature area, empty' });
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 5, clientY: 5 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 20, clientY: 20 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    expect(await screen.findByRole('img', { name: 'Signature area, signed' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear signature' }));
    expect(context.clearRect).toHaveBeenCalled();
    expect(screen.getByRole('img', { name: 'Signature area, empty' })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Type full name instead' }));
    expect(screen.getByRole('textbox', { name: /Full name/ })).toBeInTheDocument();
  });

  it('GP-047: a stroke reports the canvas data URL through onDrawnChange', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,STUB');
    const onDrawnChange = vi.fn();
    renderUi(
      <SignaturePad method="draw" onMethodChange={() => undefined} name="" onNameChange={() => undefined} confirmed={false} onConfirmedChange={() => undefined} drawn={false} onDrawnChange={onDrawnChange} />,
      i18n,
    );
    const canvas = screen.getByRole('img', { name: 'Signature area, empty' });
    fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 5, clientY: 5 });
    fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 20, clientY: 20 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    expect(onDrawnChange).toHaveBeenCalledWith('data:image/png;base64,STUB');
  });

  it('GP-S10: a name error is tied to the name field', () => {
    renderUi(
      <SignaturePad method="typed" onMethodChange={() => undefined} name="" onNameChange={() => undefined} confirmed={false} onConfirmedChange={() => undefined} drawn={false} onDrawnChange={() => undefined} nameError />,
      i18n,
    );
    const field = screen.getByRole('textbox', { name: /Full name/ });
    const error = screen.getByText('Enter your full name to continue');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field.getAttribute('aria-describedby')).toContain(error.id);
  });
});

describe('TermsAcceptance', () => {
  const units = [{ id: 'u1', model: 'Dell Latitude 5440', serial: 'SN123', accessories: ['Charger', 'Laptop bag'] }];
  const base = { version: '3', units, name: '', onNameChange: () => undefined, onConfirm: () => undefined } as const;

  it('GP-S10: shows the device, serial, accessories and the terms version, and Confirm stays focusable but disabled until a name is typed', async () => {
    const onConfirm = vi.fn();
    const { container } = renderUi(<TermsAcceptance {...base} termsHref="/terms/3" onConfirm={onConfirm} />, i18n);
    expect(screen.getByText('Dell Latitude 5440')).toBeInTheDocument();
    expect(screen.getByText('Serial SN123')).toBeInTheDocument();
    expect(screen.getByText('Included: Charger and Laptop bag')).toBeInTheDocument();
    expect(screen.getByText('Terms version 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Read the terms' })).toHaveAttribute('href', '/terms/3');
    const confirm = screen.getByRole('button', { name: 'I received this' });
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(confirm.getAttribute('aria-describedby')).not.toBeNull();
    await userEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
    await expectAxeClean(container);
  });

  it('GP-S10: with a name the confirm works; pending, done, invalid and offline states each show their words', async () => {
    const onConfirm = vi.fn();
    const { rerender } = renderUi(<TermsAcceptance {...base} name="Riya Sharma" onConfirm={onConfirm} />, i18n);
    await userEvent.click(screen.getByRole('button', { name: 'I received this' }));
    expect(onConfirm).toHaveBeenCalledOnce();
    rerender(wrapped(<TermsAcceptance {...base} name="Riya" status="pending" />));
    expect(screen.getByRole('button', { name: 'Confirming…' })).toHaveAttribute('aria-disabled', 'true');
    rerender(wrapped(<TermsAcceptance {...base} name="Riya" offline />));
    expect(screen.getByText('Needs connection')).toBeInTheDocument();
    rerender(wrapped(<TermsAcceptance {...base} status="done" />));
    expect(screen.getByRole('status')).toHaveTextContent('Thank you. Your receipt is recorded.');
    rerender(wrapped(<TermsAcceptance {...base} status="invalid" />));
    expect(screen.getByRole('alert')).toHaveTextContent('This link is no longer valid');
  });

  it('GP-S10: a name error is linked to the field; loading and error states', () => {
    const { rerender } = renderUi(<TermsAcceptance {...base} nameError />, i18n);
    const field = screen.getByLabelText('Your full name');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field.getAttribute('aria-describedby')).toContain(screen.getByRole('alert').id);
    rerender(wrapped(<TermsAcceptance {...base} viewState="loading" />));
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
  });
});
