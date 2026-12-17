import { afterEach, describe, expect, it, vi } from 'vitest';
import { reportDevError } from '../src/lib/dev-error.ts';

describe('reportDevError', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('DS-018: it logs outside production', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubEnv('NODE_ENV', 'development');
    reportDevError('bad use');
    expect(spy).toHaveBeenCalledWith('[@gearlivo/ui-web] bad use');
  });

  it('DS-018: it stays silent in production', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.stubEnv('NODE_ENV', 'production');
    reportDevError('bad use');
    expect(spy).not.toHaveBeenCalled();
  });
});
