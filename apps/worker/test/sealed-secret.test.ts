import { describe, expect, it } from 'vitest';
import { openSecret } from '../src/sealed-secret.ts';

const master = Buffer.alloc(32, 7);

// Produced by apps/api/src/modules/links/crypto.ts sealSecret with key bytes 0x07 x32 and iv bytes 0x03 x12. If either half changes, this breaks first.
const sealedUrl = 'v1.AwMDAwMDAwMDAwMD.O17Ul8ckPCphOPMg2va9_1pm77EYk3rk9t7CDHYC8Pj8U9EPqvOEWFIHIi8yh3k';
const sealedCode = 'v1.AwMDAwMDAwMDAwMD.YhiT04Eo3ZBKMMfm9v4wRJOfuXfCgw';

describe('sealed link secrets', () => {
  it('LNK-009: the worker opens what the API sealed, for the url and the code', () => {
    expect(openSecret(master, 'url', sealedUrl)).toBe('https://app.example.com/l/TOKEN');
    expect(openSecret(master, 'code', sealedCode)).toBe('123456');
  });

  it('LNK-009: a sealed code cannot be opened as a url, under another key, or after a byte changed', () => {
    expect(() => openSecret(master, 'url', sealedCode)).toThrow();
    expect(() => openSecret(Buffer.alloc(32, 8), 'code', sealedCode)).toThrow();
    const tampered = `${sealedCode.slice(0, -2)}AA`;
    expect(() => openSecret(master, 'code', tampered)).toThrow();
    expect(() => openSecret(master, 'code', 'v2.x.y')).toThrow('Unsupported sealed value');
  });
});
