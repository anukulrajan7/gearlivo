// WSP-S09: the zone list comes from the browser. Chrome names India "Asia/Calcutta"; the server stores "Asia/Kolkata", so the current zone is always offered under its stored name.
export function timezoneOptions(current: string): readonly string[] {
  const names = Intl.supportedValuesOf('timeZone');
  const withoutAlias = current === 'Asia/Kolkata' ? names.filter((name) => name !== 'Asia/Calcutta') : names;
  return withoutAlias.includes(current) || current === '' ? withoutAlias : [current, ...withoutAlias];
}
