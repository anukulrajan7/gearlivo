import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { classifyCommands } from '@gearlivo/contracts';
import { err, ok } from '@gearlivo/domain';
import type { PermissionKey } from '@gearlivo/domain';
import { createApp } from '../src/app.ts';
import { createLogger } from '../src/logger.ts';
import { createCommandBook } from '../src/pipeline/command-book.ts';
import { defineCommand } from '../src/pipeline/define-command.ts';
import { allowAllLimiter, captureLogs, fakeAuthenticator, fixtureRegistry, testCan, testPayloadHash } from './support/harness.ts';
import { fixtureCommands } from './support/fixture-commands.ts';

const noop = defineCommand({ type: 'a.create', permission: 'rental.createDraft', schemaVersion: 1, schema: z.object({}), rules: () => Promise.resolve(ok({})) });

describe('registry and defineCommand', () => {
  it('CMT-004: a command whose type is not in the registry is refused when the book is built', () => {
    const registry = classifyCommands(['other.type'], { 'other.type': 'online-only' });
    expect(() => createCommandBook(registry, [noop])).toThrow(/a\.create/);
  });

  it('CMD-051: a command registered with a kind that does not run through the staff pipeline is refused', () => {
    const registry = classifyCommands(['a.create'], { 'a.create': 'link-api' });
    expect(() => createCommandBook(registry, [noop])).toThrow(/link-api/);
  });

  it('CMD-004: two commands with one type are refused', () => {
    const registry = classifyCommands(['a.create'], { 'a.create': 'online-only' });
    expect(() => createCommandBook(registry, [noop, noop])).toThrow(/twice/);
  });

  it('STD-SEC-03: a command without a permission key cannot be defined', () => {
    expect(() => defineCommand({ type: 'a.create', permission: '' as PermissionKey, schemaVersion: 1, schema: z.object({}), rules: () => Promise.resolve(err({ code: 'FORBIDDEN' })) })).toThrow(/permission/);
  });

  it('CMD-004: the fixture registry matches the fixture commands', () => {
    expect(() => createCommandBook(fixtureRegistry, fixtureCommands)).not.toThrow();
  });
});

describe('STD-API-24 middleware order', () => {
  it('STD-API-24: createApp registers request id, logger, secure headers, cors, body limit, rate limit, auth, then org resolution', () => {
    const app = createApp({
      pipeline: {
        pool: undefined as never,
        authenticator: fakeAuthenticator({}),
        book: createCommandBook(fixtureRegistry, fixtureCommands),
        can: testCan,
        orgSettings: () => Promise.resolve({ operationsCanSetRates: false }),
        payloadHash: testPayloadHash,
        clock: { now: () => new Date() },
        rateLimiter: allowAllLimiter,
      },
    });
    const names = (path: string) => app.routes.filter((r) => r.method === 'ALL' && (r.path === '/*' || r.path === path)).map((r) => r.handler.name);
    expect(names('/v1/*')).toEqual(['request-id', 'logger', 'secure-headers', 'cors', 'body-limit', 'rate-limit', 'auth', 'org']);
  });

  it('STD-API-24: the user-scope route gets the body limit and the credential limit before its handler authenticates', () => {
    const app = createApp({
      pipeline: {
        pool: undefined as never,
        authenticator: fakeAuthenticator({}),
        book: createCommandBook(fixtureRegistry, fixtureCommands),
        can: testCan,
        orgSettings: () => Promise.resolve({ operationsCanSetRates: false }),
        payloadHash: testPayloadHash,
        clock: { now: () => new Date() },
        rateLimiter: allowAllLimiter,
      },
    });
    const names = app.routes.filter((r) => r.method === 'ALL' && (r.path === '/*' || r.path === '/account/*')).map((r) => r.handler.name);
    expect(names).toEqual(['request-id', 'logger', 'secure-headers', 'cors', 'body-limit', 'rate-limit']);
  });
});

describe('STD-API-40 logger', () => {
  it('STD-API-40: password, token, authorization and cookie are redacted by explicit path', () => {
    const logs = captureLogs();
    const logger = createLogger({ level: 'info', destination: logs.destination });
    logger.info({ password: 'pw-secret', token: 'tok-secret', authorization: 'Bearer abc-secret', nested: { token: 'n-secret', cookie: 'c-secret' }, headers: { authorization: 'h-secret' }, org_id: 'keep-me' }, 'x');
    const text = JSON.stringify(logs.lines);
    for (const secret of ['pw-secret', 'tok-secret', 'abc-secret', 'n-secret', 'c-secret', 'h-secret']) expect(text).not.toContain(secret);
    expect(text).toContain('[Redacted]');
    expect(logs.lines[0]).toMatchObject({ org_id: 'keep-me' });
  });
});
