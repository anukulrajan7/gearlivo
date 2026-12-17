// The replica stores JSON columns as text. A malformed value reads as absent instead of throwing inside a selector.
export function parseJson(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return undefined;
  }
}
