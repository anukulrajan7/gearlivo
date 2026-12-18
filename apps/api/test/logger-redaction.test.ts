import { describe, expect, it } from 'vitest';
import { createLogger } from '../src/logger.ts';
import { captureLogs } from './support/harness.ts';

describe('STD-SEC-07 and LNK-033: link secrets never reach the log', () => {
  it('LNK-033: grant, code, sealed values and the grant header are redacted at the top, one level down and inside error', () => {
    const logs = captureLogs();
    const logger = createLogger({ level: 'debug', destination: logs.destination });
    logger.info({
      grant: 'g1',
      code: 'SCOPE_CHECK_MISSING',
      payload: { code: '123456' },
      body: { code: '123457' },
      sealedUrl: 'v1.u',
      sealedCode: 'v1.c',
      headers: { 'x-link-grant': 'g2' },
      req: { headers: { 'x-link-grant': 'g3' } },
      row: { grant: 'g4', payload: { code: '654321' }, sealedUrl: 'v1.x', sealedCode: 'v1.y' },
      error: { grant: 'g5', code: 'LINK_INVALID', sealedUrl: 'v1.z', sealedCode: 'v1.w' },
      err: { grant: 'g6', code: 'LINK_INVALID', sealedUrl: 'v1.a', sealedCode: 'v1.b' },
    });
    const line = logs.lines[0] as Record<string, Record<string, unknown>>;
    expect(line['headers']?.['x-link-grant']).toBe('[Redacted]');
    expect((line['req']?.['headers'] as Record<string, unknown>)['x-link-grant']).toBe('[Redacted]');
    expect(line['row']).toEqual({ grant: '[Redacted]', payload: { code: '[Redacted]' }, sealedUrl: '[Redacted]', sealedCode: '[Redacted]' });
    for (const key of ['error', 'err'] as const) {
      // Error codes stay readable (STD-API-20); only OTP codes inside a payload are secret.
      expect(line[key]).toEqual({ grant: '[Redacted]', code: 'LINK_INVALID', sealedUrl: '[Redacted]', sealedCode: '[Redacted]' });
    }
    expect([line['grant'], line['sealedUrl'], line['sealedCode']]).toEqual(['[Redacted]', '[Redacted]', '[Redacted]']);
    expect(line['code']).toBe('SCOPE_CHECK_MISSING');
    expect(line['payload']).toEqual({ code: '[Redacted]' });
    expect(line['body']).toEqual({ code: '[Redacted]' });
  });
});
