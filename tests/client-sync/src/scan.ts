export function findStrings(bytes: Buffer, needles: readonly string[]): string[] {
  return needles.filter((needle) => bytes.includes(Buffer.from(needle, 'utf8')));
}
