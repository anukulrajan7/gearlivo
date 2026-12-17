// Integer paise only (DS-030): the form takes rupees as text and never goes through floating point.
const rupeesPattern = /^(\d{1,10})(?:\.(\d{1,2}))?$/;

// '' is "not given" (undefined); text that is not rupees is NaN, which the contract schema rejects.
export function rupeesToPaise(input: string): number | undefined {
  const text = input.trim().replace(/,/g, '');
  if (text === '') return undefined;
  const match = rupeesPattern.exec(text);
  if (match === null) return Number.NaN;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export function paiseToRupees(paise: number): string {
  const whole = Math.trunc(paise / 100);
  const rest = paise % 100;
  return rest === 0 ? String(whole) : `${String(whole)}.${String(rest).padStart(2, '0')}`;
}
