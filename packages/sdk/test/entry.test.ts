import { describe, expect, it } from 'vitest';
import * as core from '../src/index.ts';
import * as native from '../src/native/index.ts';
import * as react from '../src/react/index.ts';
import * as web from '../src/web/index.ts';

describe('@gearlivo/sdk', () => {
  it('T0: the four entry points load', () => {
    expect([core, react, web, native]).toHaveLength(4);
  });
});
