// DS-018, DST-022: a bad input is reported in development and never thrown. STD-RN-03: no console.log, error only.
export function reportDevError(message: string): void {
  if (!__DEV__) return;
  // eslint-disable-next-line no-console -- the one place a development error reaches the console
  console.error(message);
}
