const suffixes: Readonly<Record<string, string>> = { stock_location: 'stockLocation', staff: 'staff', recipient: 'recipient', vendor: 'vendor' };

// CAT-035 and CTT-036: the replica carries the custodian type, never a name. The type is the whole answer on this slice.
export function custodyKey(type: string | null): string | undefined {
  const suffix = type === null ? undefined : suffixes[type];
  return suffix === undefined ? undefined : `common.state.custodian.${suffix}`;
}

// "Moved to {to}" and "It is with {who}": the type as a noun phrase.
export function custodyNounKey(type: string | null): string | undefined {
  const suffix = type === null ? undefined : suffixes[type];
  return suffix === undefined ? undefined : `cat.history.to.${suffix}`;
}
