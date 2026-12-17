import type { Clock, IdGenerator, RandomSource } from '@gearlivo/domain';

const hex = (byte: number): string => byte.toString(16).padStart(2, '0');

// CMD-OQ-03: command ids are UUIDv7 (48-bit millisecond timestamp, then random bits).
export function createUuidV7Generator(clock: Clock, random: RandomSource): IdGenerator {
  return {
    next() {
      const time = BigInt(clock.now().getTime());
      const bytes = new Uint8Array(16);
      const entropy = random.bytes(10);
      for (let i = 0; i < 6; i += 1) bytes[i] = Number((time >> BigInt(8 * (5 - i))) & 0xffn);
      for (let i = 0; i < 10; i += 1) bytes[6 + i] = entropy[i] ?? 0;
      bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
      bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
      const h = Array.from(bytes, hex).join('');
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    },
  };
}
