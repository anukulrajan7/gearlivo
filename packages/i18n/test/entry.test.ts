import { describe, expect, it } from 'vitest';
import * as entry from '../src/index.ts';

describe('@gearlivo/i18n', () => {
  it('T0: the entry point loads', () => {
    expect(entry).toBeDefined();
  });
});
