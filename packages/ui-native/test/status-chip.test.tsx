import { screen } from '@testing-library/react-native';
import '@testing-library/react-native/matchers';
import { AccessibilityInfo } from 'react-native';
import { StatusChip, statusGlyphs } from '../src/composites/status-chip/status-chip.tsx';
import { renderWithCopy } from './helpers.tsx';

describe('StatusChip', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('DST-020: the four command statuses read Reserving…/Saving…, Saved on this phone, Synced and Not accepted: {reason}', async () => {
    const reserving = await renderWithCopy(<StatusChip status="pending" pendingVerb="reserve" />);
    expect(reserving.getByText('Reserving…')).toBeOnTheScreen();
    await reserving.unmount();

    const saving = await renderWithCopy(<StatusChip status="pending" pendingVerb="save" />);
    expect(saving.getByText('Saving…')).toBeOnTheScreen();
    await saving.unmount();

    const queued = await renderWithCopy(<StatusChip status="queued" />);
    expect(queued.getByText('Saved on this phone')).toBeOnTheScreen();
    await queued.unmount();

    const synced = await renderWithCopy(<StatusChip status="synced" />);
    expect(synced.getByText('Synced')).toBeOnTheScreen();
    await synced.unmount();

    await renderWithCopy(<StatusChip status="rejected" reason="Item no longer available" />);
    expect(screen.getByText('Not accepted: Item no longer available')).toBeOnTheScreen();
  });

  it('DST-019: when the status changes one polite announcement is made and focus does not move', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    const focus = jest.spyOn(AccessibilityInfo, 'setAccessibilityFocus').mockImplementation(() => undefined);
    const { rerenderWithCopy } = await renderWithCopy(<StatusChip status="queued" />);
    expect(announce).not.toHaveBeenCalled();

    await rerenderWithCopy(<StatusChip status="synced" />);
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith('Synced');
    expect(focus).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Synced')).toHaveProp('accessibilityLiveRegion', 'polite');
  });

  it('CMT-034: each status has an icon and its cmd.status text, the accessible name equals the label, and no two statuses share an icon', async () => {
    const expected = {
      pending: 'Saving…',
      queued: 'Saved on this phone',
      synced: 'Synced',
      rejected: 'Not accepted: Item no longer available',
    } as const;
    for (const status of ['pending', 'queued', 'synced', 'rejected'] as const) {
      const view = await renderWithCopy(<StatusChip status={status} reason="Item no longer available" />);
      expect(view.getByText(expected[status])).toBeOnTheScreen();
      expect(view.getByLabelText(expected[status])).toBeOnTheScreen();
      expect(view.getByTestId('status-chip-icon', { includeHiddenElements: true })).toBeOnTheScreen();
      await view.unmount();
    }
    expect(new Set(Object.values(statusGlyphs)).size).toBe(4);
  });

  it('DS-016: the summary variant shows a device-wide state with a count, icon and text', async () => {
    await renderWithCopy(<StatusChip variant="summary" summary="waiting" count={3} />);
    expect(screen.getByText('3 waiting')).toBeOnTheScreen();
    expect(screen.getByTestId('status-chip-icon', { includeHiddenElements: true })).toBeOnTheScreen();
  });
});
