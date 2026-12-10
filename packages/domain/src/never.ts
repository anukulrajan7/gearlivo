/* eslint-disable no-restricted-syntax -- STD-TS-05: assertNever is the one allowed throw in domain */
export function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${JSON.stringify(value)}`);
}

export function notImplemented(name: string): never {
  throw new Error(`${name}: not implemented`);
}
