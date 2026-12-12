import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stateMap } from '@gearlivo/tokens';

const enCommon = JSON.parse(readFileSync(resolve(__dirname, '../../i18n/locales/en-IN/common.json'), 'utf8')) as Record<string, string>;

describe('amount qualifier copy', () => {
  it('DS-039: every qualifier key MoneyAmount or StateBadge can build exists in en-IN', () => {
    const fromMoneyAmount = ['estimated', 'billed', 'collected'].map((value) => `common.state.qualifier.${value}`);
    const fromStateMap = stateMap.filter((entry) => entry.group === 'qualifier').map((entry) => entry.copyKey);
    expect(fromStateMap.sort()).toEqual([...fromMoneyAmount].sort());
    for (const key of [...fromMoneyAmount, ...fromStateMap]) expect(enCommon[key]).toBeDefined();
  });
});
