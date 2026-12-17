import { describe, expect, it } from 'vitest';
import * as entry from '../src/index.ts';

describe('@gearlivo/client-sync-tests', () => {
  it('T0: the package loads', () => {
    expect(entry).toBeDefined();
  });
});
