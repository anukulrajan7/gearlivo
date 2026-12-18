const grouped = new Intl.NumberFormat('en-IN');

/** Integer paise as rupees with Indian digit grouping: 12345678 becomes "₹ 1,23,456.78". bigint keeps every digit exact. */
export function formatPaise(paise: bigint): string {
  const sign = paise < 0n ? '-' : '';
  const abs = paise < 0n ? -paise : paise;
  const whole = grouped.format(abs / 100n);
  const fraction = String(abs % 100n).padStart(2, '0');
  return `${sign}₹ ${whole}.${fraction}`;
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** ISO calendar date (YYYY-MM-DD, organization timezone) as "1 Jan 2029". No timezone maths: a date is not an instant (STD-DB-23). */
export function formatDate(iso: string): string {
  const [year, month, day] = iso.split('-');
  const name = months[Number(month) - 1];
  return name === undefined || day === undefined ? iso : `${String(Number(day))} ${name} ${year ?? ''}`;
}
