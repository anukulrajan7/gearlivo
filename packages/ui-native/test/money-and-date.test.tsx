import { screen } from '@testing-library/react-native';
import '@testing-library/react-native/matchers';
import { formatPaise } from '@gearlivo/i18n';
import { MoneyAmount } from '../src/composites/money-amount/money-amount.tsx';
import { OrgDate } from '../src/composites/org-date/org-date.tsx';
import { renderWithCopy } from './helpers.tsx';

describe('MoneyAmount', () => {
  it('DST-039: 15000000, 5, -50000 and 9007199254740993n paise render in en-IN with a spoken label and a no-wrap amount', async () => {
    const cases: [number | bigint, string, string][] = [
      [15000000, '₹1,50,000.00', '1,50,000 rupees'],
      [5, '₹0.05', '0 rupees and 5 paise'],
      [-50000, '−₹500.00', 'minus 500 rupees'],
      [9007199254740993n, '₹9,00,71,99,25,47,409.93', 'rupees and 93 paise'],
    ];
    for (const [paise, text, spoken] of cases) {
      const view = await renderWithCopy(<MoneyAmount paise={paise} />);
      const amount = view.getByText(text);
      expect(amount).toBeOnTheScreen();
      expect(amount).toHaveProp('numberOfLines', 1);
      expect(view.getByLabelText(new RegExp(spoken.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeOnTheScreen();
      await view.unmount();
    }
  });

  it('DST-039: the qualifier text shows when given', async () => {
    await renderWithCopy(<MoneyAmount paise={150000} qualifier="estimated" />);
    expect(screen.getByText('Estimated')).toBeOnTheScreen();
  });

  it('DS-030: a number that is not a whole number of paise logs a development error and renders no amount', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    for (const paise of [1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const view = await renderWithCopy(<MoneyAmount paise={paise} />);
      expect(view.queryByText(/₹/)).toBeNull();
      await view.unmount();
    }
    expect(spy).toHaveBeenCalledTimes(3);
    spy.mockRestore();
  });

  it('DST-039: above 2^53 rupees the spoken label keeps every digit', async () => {
    const paise = 9007199254740993n * 1000n + 7n;
    const view = await renderWithCopy(<MoneyAmount paise={paise} />);
    const written = formatPaise(paise, 'en-IN');
    expect(view.getByText(written)).toBeOnTheScreen();
    expect(view.getByLabelText(written)).toBeOnTheScreen();
  });

  it('DS-030: compact hides the .00 in lists', async () => {
    await renderWithCopy(<MoneyAmount paise={50000} variant="compact" />);
    expect(screen.getByText('₹500')).toBeOnTheScreen();
  });
});

describe('OrgDate', () => {
  it('DS-031: an instant renders in the organization zone, not the device zone', async () => {
    await renderWithCopy(<OrgDate value="2026-10-28T20:30:00Z" kind="datetime" />, { orgTimeZone: 'Asia/Kolkata' });
    expect(screen.getByText('29 Oct 2026, 2:00 am')).toBeOnTheScreen();
  });

  it('DS-031: a calendar date never shifts', async () => {
    await renderWithCopy(<OrgDate value="2026-10-28" kind="date" />, { orgTimeZone: 'Pacific/Kiritimati' });
    expect(screen.getByText('28 Oct 2026')).toBeOnTheScreen();
  });
});
