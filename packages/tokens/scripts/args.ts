export function parseArgs<T extends Record<string, string>>(argv: readonly string[], defaults: T): T {
  const out: Record<string, string> = { ...defaults };
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (flag?.startsWith('--') !== true || value === undefined) throw new Error(`Bad arguments near ${flag ?? ''}`);
    const key = flag.slice(2);
    if (!(key in defaults)) throw new Error(`Unknown option ${flag}`);
    out[key] = value;
  }
  return out as T;
}
