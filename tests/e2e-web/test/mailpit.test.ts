import { describe, expect, it } from 'vitest';
import { extractCode, extractLink } from '../src/mailpit.ts';

const body = ['Your Gearlivo sign-in code is 482913.', '', 'Or open this link: http://localhost:5173/auth/link?token=abc_DEF-123', '', 'Both stop working at 2026-12-17T10:10:00.000Z.'].join('\r\n');

describe('Mailpit parsing for the e2e suite', () => {
  it('WST-074: the six-digit code is read from the sign-in email', () => {
    expect(extractCode(body)).toBe('482913');
  });

  it('WST-074: the magic link is read from the sign-in email', () => {
    expect(extractLink(body)).toBe('http://localhost:5173/auth/link?token=abc_DEF-123');
  });

  it('WST-074: an email without a code gives nothing', () => {
    expect(extractCode('Hello')).toBeUndefined();
    expect(extractLink('Hello')).toBeUndefined();
  });
});
