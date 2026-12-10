import { createLocalJWKSet, errors, jwtVerify } from 'jose';
import type { JSONWebKeySet, JWTPayload } from 'jose';
import type { Clock } from '@gearlivo/domain';
import type { AuthConfig } from './config.ts';

export interface TokenVerifier {
  verify(token: string): Promise<JWTPayload | undefined>;
}

const minReloadMilliseconds = 5000;

/**
 * Verifies our own ES256 tokens against the public keys the JWKS route serves. Only ES256 is allowed,
 * issuer and audience are pinned, and time comes from the injected clock (CMD-028).
 */
export function createTokenVerifier(loadKeys: () => Promise<JSONWebKeySet>, config: AuthConfig, clock: Clock): TokenVerifier {
  let keySet: ReturnType<typeof createLocalJWKSet> | undefined;
  let loadedAt = 0;

  async function reload(): Promise<ReturnType<typeof createLocalJWKSet>> {
    keySet = createLocalJWKSet(await loadKeys());
    loadedAt = Date.now();
    return keySet;
  }

  async function verifyOnce(token: string) {
    const keys = keySet !== undefined && Date.now() - loadedAt <= config.jwksCacheSeconds * 1000 ? keySet : await reload();
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ['ES256'],
      issuer: config.baseUrl,
      audience: config.baseUrl,
      currentDate: clock.now(),
    });
    return payload;
  }

  return {
    async verify(token) {
      try {
        try {
          return await verifyOnce(token);
        } catch (error) {
          if (!(error instanceof errors.JWKSNoMatchingKey) || Date.now() - loadedAt < minReloadMilliseconds) throw error;
          await reload();
          return await verifyOnce(token);
        }
      } catch (error) {
        if (error instanceof errors.JOSEError) return undefined;
        throw error;
      }
    },
  };
}
