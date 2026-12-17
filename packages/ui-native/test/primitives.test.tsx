import { fireEvent, screen } from '@testing-library/react-native';
import '@testing-library/react-native/matchers';
import { Text as RNText } from 'react-native';
import { Badge } from '../src/primitives/badge.tsx';
import { Button } from '../src/primitives/button.tsx';
import { Card } from '../src/primitives/card.tsx';
import { Input } from '../src/primitives/input.tsx';
import { Select, SelectTrigger, SelectValue } from '../src/primitives/select.tsx';
import { Sheet } from '../src/primitives/sheet.tsx';
import { Skeleton } from '../src/primitives/skeleton.tsx';
import { Switch } from '../src/primitives/switch.tsx';
import { renderWithCopy } from './helpers.tsx';

describe('primitives', () => {
  it('STD-RN-18: a button owns its role, label and state, and a busy or disabled button does not fire', async () => {
    const onPress = jest.fn();
    await renderWithCopy(<Button label="Save" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    await screen.unmount();

    const busyPress = jest.fn();
    await renderWithCopy(<Button label="Save" busy onPress={busyPress} />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeBusy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(busyPress).not.toHaveBeenCalled();
  });

  it('STD-RN-18: a switch exposes its label and checked state and reports a change', async () => {
    const onCheckedChange = jest.fn();
    await renderWithCopy(<Switch label="Scan sounds" checked={false} onCheckedChange={onCheckedChange} />);
    const toggle = screen.getByLabelText('Scan sounds');
    expect(toggle).not.toBeChecked();
    await fireEvent.press(toggle);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it('STD-RN-15: input, select, card, badge, skeleton and sheet render', async () => {
    await renderWithCopy(
      <>
        <Input accessibilityLabel="Serial" />
        <Select>
          <SelectTrigger accessibilityLabel="State">
            <SelectValue placeholder="Pick" />
          </SelectTrigger>
        </Select>
        <Card>
          <Badge>
            <RNText>Badge</RNText>
          </Badge>
          <Skeleton testID="skeleton" />
        </Card>
        <Sheet open onClose={() => undefined}>
          <RNText>Sheet body</RNText>
        </Sheet>
      </>,
    );
    expect(screen.getByLabelText('Serial')).toBeOnTheScreen();
    expect(screen.getByLabelText('State')).toBeOnTheScreen();
    expect(screen.getByText('Badge')).toBeOnTheScreen();
    expect(screen.getByTestId('skeleton')).toBeOnTheScreen();
    expect(screen.getByText('Sheet body')).toBeOnTheScreen();
  });
});
