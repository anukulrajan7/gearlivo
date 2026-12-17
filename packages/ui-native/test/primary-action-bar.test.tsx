import { screen } from '@testing-library/react-native';
import '@testing-library/react-native/matchers';
import { PrimaryActionBar } from '../src/composites/primary-action-bar/primary-action-bar.tsx';
import { renderWithCopy } from './helpers.tsx';

describe('PrimaryActionBar', () => {
  it('DST-035: two actions marked primary render one primary, demote the other and log a development error', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await renderWithCopy(
      <PrimaryActionBar>
        <PrimaryActionBar.Primary copyKey="common.action.save" onPress={() => undefined} />
        <PrimaryActionBar.Primary copyKey="common.action.confirm" onPress={() => undefined} />
      </PrimaryActionBar>,
    );
    expect(screen.getByLabelText('Save')).toHaveProp('data-emphasis', 'primary');
    expect(screen.getByLabelText('Confirm')).toHaveProp('data-emphasis', 'secondary');
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('DST-090: a failed command shows "Not accepted: {reason}" in .Status next to the primary', async () => {
    await renderWithCopy(
      <PrimaryActionBar>
        <PrimaryActionBar.Primary copyKey="common.action.retry" onPress={() => undefined} />
        <PrimaryActionBar.Status status="rejected" reason="Item no longer available" />
      </PrimaryActionBar>,
    );
    expect(screen.getByText('Not accepted: Item no longer available')).toBeOnTheScreen();
  });

  it('DS-035: the primary action is 56dp, at least', async () => {
    await renderWithCopy(
      <PrimaryActionBar>
        <PrimaryActionBar.Primary copyKey="common.action.save" onPress={() => undefined} />
      </PrimaryActionBar>,
    );
    expect(screen.getByLabelText('Save')).toHaveProp('data-size', 'primary');
  });
});
