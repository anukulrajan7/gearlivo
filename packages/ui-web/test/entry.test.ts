import { describe, expect, it } from 'vitest';
import * as entry from '../src/index.ts';

describe('@gearlivo/ui-web', () => {
  it('T0: the entry point loads', () => {
    expect(entry).toBeDefined();
  });
});
