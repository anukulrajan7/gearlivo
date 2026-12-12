import { fireEvent, screen } from '@testing-library/react-native';
import '@testing-library/react-native/matchers';
import { Text } from 'react-native';
import { AssetCard } from '../src/composites/asset-card/asset-card.tsx';
import { LocaleSwitcher } from '../src/composites/locale-switcher/locale-switcher.tsx';
import { OtpInput } from '../src/composites/otp-input/otp-input.tsx';
import { RecordList } from '../src/composites/record-list/record-list.tsx';
import type { RecordListRow } from '../src/composites/record-list/record-list.tsx';
import { renderWithCopy } from './helpers.tsx';

describe('OtpInput', () => {
  it('DS-049: it offers one-time-code autofill and a number pad, and a paste fills every cell', async () => {
    const onChange = jest.fn();
    const onComplete = jest.fn();
    await renderWithCopy(<OtpInput length={6} value="" onChange={onChange} onComplete={onComplete} />);
    const field = screen.getByLabelText('Enter your code');
    expect(field).toHaveProp('textContentType', 'oneTimeCode');
    expect(field).toHaveProp('autoComplete', 'sms-otp');
    expect(field).toHaveProp('keyboardType', 'number-pad');
    await fireEvent.changeText(field, '12 34-56');
    expect(onChange).toHaveBeenLastCalledWith('123456');
    expect(onComplete).toHaveBeenCalledWith('123456');
  });

  it('DS-044: the error is a polite live region tied to the input', async () => {
    await renderWithCopy(<OtpInput length={6} value="123" onChange={() => undefined} errorKey="common.otp.invalid" />);
    expect(screen.getByText("That code didn't work. Check it and try again.")).toHaveProp('accessibilityLiveRegion', 'polite');
    expect(screen.getByLabelText('Enter your code')).toHaveProp('accessibilityHint', "That code didn't work. Check it and try again.");
  });

  it('DS-049: digits appear in cells', async () => {
    await renderWithCopy(<OtpInput length={6} value="42" onChange={() => undefined} />);
    expect(screen.getByText('4', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText('2', { includeHiddenElements: true })).toBeOnTheScreen();
  });
});

describe('LocaleSwitcher', () => {
  it('DS-051: each language shows in its own script, the current one is checked, and a press changes it', async () => {
    const onChange = jest.fn();
    await renderWithCopy(<LocaleSwitcher options={['en-IN', 'hi-IN']} value="en-IN" onChange={onChange} />);
    expect(screen.getByRole('radio', { name: 'English' })).toBeChecked();
    const hindi = screen.getByRole('radio', { name: 'हिन्दी' });
    expect(hindi).not.toBeChecked();
    await fireEvent.press(hindi);
    expect(onChange).toHaveBeenCalledWith('hi-IN');
  });
});

describe('AssetCard', () => {
  it('DS-075: the unit card shows the last four serial characters in mono-xl and one accessible name', async () => {
    const onPress = jest.fn();
    await renderWithCopy(
      <AssetCard variant="unit" title="Dell Latitude 5440" serial="GL-LT-00231" state={{ group: 'asset', value: 'available' }} onPress={onPress} />,
    );
    expect(screen.getByText('0231')).toHaveProp('data-variant', 'monoXl');
    const card = screen.getByRole('button', { name: 'Dell Latitude 5440, GL-LT-00231, Available' });
    await fireEvent.press(card);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('RecordList', () => {
  const rows: RecordListRow<{ name: string }>[] = [
    { kind: 'header', id: 'h-available', copyKey: 'common.state.asset.available' },
    { kind: 'item', id: 'a', item: { name: 'Laptop A' } },
    { kind: 'item', id: 'b', item: { name: 'Laptop B' } },
  ];

  it('STD-RN-12: it renders FlashList rows in the order given, section headers as labels, and announces the item count', async () => {
    await renderWithCopy(<RecordList rows={rows} renderItem={(item) => <Text>{item.name}</Text>} />);
    expect(screen.getByText('Available')).toBeOnTheScreen();
    expect(screen.getByText('Laptop A')).toBeOnTheScreen();
    expect(screen.getByText('Laptop B')).toBeOnTheScreen();
    expect(screen.getByLabelText('2 rows')).toBeOnTheScreen();
  });

  it('STD-RN-09: an empty list shows its Empty slot', async () => {
    await renderWithCopy(<RecordList rows={[]} renderItem={() => null} empty={<Text>Nothing here</Text>} />);
    expect(screen.getByText('Nothing here')).toBeOnTheScreen();
  });
});
