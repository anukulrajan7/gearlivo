import { screen } from '@testing-library/react-native';
import '@testing-library/react-native/matchers';
import { stateMap, unknownState } from '@gearlivo/tokens';
import { StateBadge } from '../src/composites/state-badge/state-badge.tsx';
import { stateIcons } from '../src/lib/state-icons.ts';
import { renderWithCopy } from './helpers.tsx';

describe('StateBadge', () => {
  it('DST-022: an unmapped value shows "Unknown status", logs a development error and does not throw', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await renderWithCopy(<StateBadge group="asset" value="teleported" />);
    expect(screen.getByText('Unknown status')).toBeOnTheScreen();
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('DST-017: a mapped value shows its icon and its text label together', async () => {
    await renderWithCopy(<StateBadge group="asset" value="available" />);
    expect(screen.getByText('Available')).toBeOnTheScreen();
    expect(screen.getByTestId('state-badge-icon', { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it('DST-016: every state-map entry has a drawn icon on mobile', () => {
    const icons = new Set([unknownState.icon, ...stateMap.map((entry) => entry.icon)]);
    for (const icon of icons) expect(stateIcons[icon]).toBeDefined();
  });

  it('DST-088: row context drops the tint for success and header context keeps it', async () => {
    const row = await renderWithCopy(<StateBadge group="asset" value="available" context="row" />);
    expect(row.getByTestId('state-badge')).toHaveProp('data-appearance', 'quiet');
    await row.unmount();
    const header = await renderWithCopy(<StateBadge group="asset" value="available" context="header" />);
    expect(header.getByTestId('state-badge')).toHaveProp('data-appearance', 'subtle');
  });
});
