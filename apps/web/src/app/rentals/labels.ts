// A rental has no business number yet, so screens show the first block of its id in capitals (R-1A2B3C4D), the same everywhere.
export function rentalLabel(rentalId: string): string {
  return `R-${rentalId.replace(/-/g, '').slice(0, 8).toUpperCase()}`;
}

export const rentalGroup = 'rental';

export function isRateBasis(value: string | null): value is 'daily' | 'weekly' | 'monthly' {
  return value === 'daily' || value === 'weekly' || value === 'monthly';
}
