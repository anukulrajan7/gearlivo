import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (relative: string): string => readFileSync(path.resolve(here, relative), 'utf8');

describe('worker image', () => {
  it('DS-060: the Dockerfile PLAYWRIGHT_VERSION equals the playwright-core version in package.json', () => {
    const pinned = /^ARG PLAYWRIGHT_VERSION=(\S+)$/m.exec(read('../Dockerfile'))?.[1];
    const declared = (JSON.parse(read('../package.json')) as { dependencies: Record<string, string> }).dependencies['playwright-core'];
    expect(pinned).toBeDefined();
    expect(pinned).toBe(declared);
  });
});
