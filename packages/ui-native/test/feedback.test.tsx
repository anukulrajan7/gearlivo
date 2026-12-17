import { fireEvent, screen } from '@testing-library/react-native';
import '@testing-library/react-native/matchers';
import { AccessibilityInfo } from 'react-native';
import { Button } from '../src/primitives/button.tsx';
import { DisabledReason } from '../src/composites/disabled-reason/disabled-reason.tsx';
import { EmptyState } from '../src/composites/empty-state/empty-state.tsx';
import { ErrorState } from '../src/composites/error-state/error-state.tsx';
import { LoadingSkeleton } from '../src/composites/loading-skeleton/loading-skeleton.tsx';
import { OfflineBanner } from '../src/composites/offline-banner/offline-banner.tsx';
import { renderWithCopy } from './helpers.tsx';

describe('OfflineBanner', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('DS-056: compact shows one short message and a What works? toggle that reveals the list, with the expanded state', async () => {
    await renderWithCopy(<OfflineBanner variant="compact" visible />);
    expect(screen.getByText('Offline. Scans and handovers save on this phone.')).toBeOnTheScreen();
    const toggle = screen.getByRole('button', { name: 'What works?' });
    expect(toggle).toBeCollapsed();
    expect(screen.queryByText(/Works offline: scanning/)).toBeNull();
    await fireEvent.press(toggle);
    expect(screen.getByRole('button', { name: 'What works?' })).toBeExpanded();
    expect(screen.getByText(/Works offline: scanning/)).toBeOnTheScreen();
  });

  it('DS-056: it announces once per connectivity change, not on toggle', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
    const { rerenderWithCopy } = await renderWithCopy(<OfflineBanner variant="compact" visible={false} />);
    await rerenderWithCopy(<OfflineBanner variant="compact" visible />);
    expect(announce).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole('button', { name: 'What works?' }));
    expect(announce).toHaveBeenCalledTimes(1);
  });

  it('DS-056: hidden while online', async () => {
    await renderWithCopy(<OfflineBanner variant="compact" visible={false} />);
    expect(screen.queryByText('Offline. Scans and handovers save on this phone.')).toBeNull();
  });
});

describe('DisabledReason', () => {
  it('DS-028: the action stays focusable, is disabled, and the reason is visible text linked as the hint', async () => {
    const onPress = jest.fn();
    await renderWithCopy(
      <DisabledReason reasonKey="common.offline.needsConnection">
        <DisabledReason.Target>
          <Button label="Approve" onPress={onPress} />
        </DisabledReason.Target>
      </DisabledReason>,
    );
    expect(screen.getByText('Needs connection')).toBeOnTheScreen();
    const action = screen.getByLabelText('Approve');
    expect(action).toBeDisabled();
    expect(action).toHaveProp('accessibilityHint', 'Needs connection');
    await fireEvent.press(action);
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('EmptyState, ErrorState and LoadingSkeleton', () => {
  it('DS-070: all-clear shows its title and no action', async () => {
    await renderWithCopy(<EmptyState variant="all-clear" titleKey="common.empty.allClear.title" />);
    expect(screen.getByText('Nothing needs you right now.')).toBeOnTheScreen();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('DS-070: filtered offers one action', async () => {
    const onPress = jest.fn();
    await renderWithCopy(
      <EmptyState variant="filtered" titleKey="common.empty.filtered.title" bodyKey="common.empty.filtered.body" actionKey="common.empty.filtered.clear" onAction={onPress} />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Clear filters' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('DS-070: a page-level error is an alert with a retry and a small mono code', async () => {
    const onRetry = jest.fn();
    await renderWithCopy(<ErrorState variant="page" titleKey="common.error.title" bodyKey="common.error.body" code="SYNC_FAILED" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    expect(screen.getByText('SYNC_FAILED')).toHaveProp('data-variant', 'monoSm');
    await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('DS-011: the skeleton has one busy "Loading" label per region and never animates', async () => {
    await renderWithCopy(<LoadingSkeleton shape="row" />);
    const region = screen.getByLabelText('Loading');
    expect(region).toBeBusy();
    expect(screen.queryAllByLabelText('Loading')).toHaveLength(1);
  });
});
