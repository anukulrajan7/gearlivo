import { createHash } from 'node:crypto';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { canonicalJson, payloadHash, sha256Hex } from '../src/index.ts';

function nodeHex(data: string | Uint8Array): string {
  return createHash('sha256').update(data).digest('hex');
}

describe('canonical JSON', () => {
  it('CMT-001: keys are sorted at every depth and no whitespace is written', () => {
    expect(canonicalJson({ b: 1, a: { d: [3, { z: 1, y: 2 }], c: null } })).toBe('{"a":{"c":null,"d":[3,{"y":2,"z":1}]},"b":1}');
  });

  it('CMD-010: key order does not change the hash', () => {
    expect(payloadHash({ a: 1, b: [1, 2], c: { x: 'y', w: true } })).toBe(payloadHash({ c: { w: true, x: 'y' }, b: [1, 2], a: 1 }));
  });

  it('CMD-011: a different payload gives a different hash; array order matters', () => {
    expect(payloadHash({ a: [1, 2] })).not.toBe(payloadHash({ a: [2, 1] }));
    expect(payloadHash({ a: 1 })).not.toBe(payloadHash({ a: 2 }));
  });

  it('CMT-001: strings escape like JSON, numbers print as shortest decimal, undefined properties are dropped', () => {
    expect(canonicalJson({ s: 'a"b\n é', n: 1e21, m: -0, u: undefined })).toBe('{"m":0,"n":1e+21,"s":"a\\"b\\n é"}');
  });

  it('CMT-001: payload_hash is the SHA-256 of the canonical payload as lowercase hex', () => {
    expect(payloadHash({ b: 1, a: 2 })).toBe(nodeHex('{"a":2,"b":1}'));
  });
});

describe('pure-JS SHA-256', () => {
  it('CMT-001: matches the published test vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  it('CMT-001: handles every padding boundary from 0 to 130 bytes', () => {
    for (let length = 0; length <= 130; length += 1) {
      const bytes = Uint8Array.from({ length }, (_, index) => (index * 7 + 3) & 255);
      expect(sha256Hex(bytes), `length ${String(length)}`).toBe(nodeHex(bytes));
    }
  });

  it('STD-API-13: equals node:crypto over random canonical JSON payloads', () => {
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        expect(payloadHash(value)).toBe(nodeHex(canonicalJson(value)));
      }),
      { numRuns: 500 },
    );
  });

  it('STD-API-13: equals node:crypto over arbitrary strings and bytes, including lone surrogates', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary', maxLength: 300 }), (text) => {
        expect(sha256Hex(text)).toBe(nodeHex(text));
      }),
      { numRuns: 500 },
    );
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 400 }), (bytes) => {
        expect(sha256Hex(bytes)).toBe(nodeHex(bytes));
      }),
      { numRuns: 500 },
    );
  });

  it('STD-API-13: key order never changes the hash (property)', () => {
    fc.assert(
      fc.property(fc.dictionary(fc.string({ maxLength: 8 }), fc.jsonValue(), { maxKeys: 8 }), (record) => {
        const reversed = Object.fromEntries(Object.entries(record).reverse());
        expect(payloadHash(reversed)).toBe(payloadHash(record));
      }),
      { numRuns: 300 },
    );
  });
});
