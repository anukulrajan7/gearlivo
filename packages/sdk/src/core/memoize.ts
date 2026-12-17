// STD-SDK-04/05: selectors keep the last result so a React snapshot stays referentially stable.
export function memoizeLast<A extends readonly unknown[], R>(compute: (...args: A) => R): (...args: A) => R {
  let lastArgs: A | undefined;
  let lastResult: R;
  return (...args: A): R => {
    if (lastArgs && lastArgs.length === args.length && lastArgs.every((arg, index) => Object.is(arg, args[index]))) return lastResult;
    lastResult = compute(...args);
    lastArgs = args;
    return lastResult;
  };
}

export function memoizeByKey<A extends readonly unknown[], R>(keyOf: (...args: A) => string, compute: (...args: A) => R): (...args: A) => R {
  let lastKey: string | undefined;
  let lastResult: R;
  return (...args: A): R => {
    const key = keyOf(...args);
    if (key === lastKey) return lastResult;
    lastResult = compute(...args);
    lastKey = key;
    return lastResult;
  };
}
