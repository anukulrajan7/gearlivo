import { canonicalJson } from './canonical-json.ts';
import { sha256Hex } from './sha256.ts';

// CMD-001: payload_hash is the SHA-256 (lowercase hex) of the canonical JSON payload.
export function payloadHash(payload: unknown): string {
  return sha256Hex(canonicalJson(payload));
}
