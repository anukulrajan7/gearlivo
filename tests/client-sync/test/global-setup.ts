import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { TestProject } from 'vitest/node';
import { dockerIsUp, startStack } from '../src/stack.ts';
import type { StackInfo } from '../src/stack.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    stack: StackInfo | null;
  }
}

const syncConfigPath = path.resolve(import.meta.dirname, '../../../packages/db/sync/sync-config.yaml');

export default async function setup(project: TestProject) {
  if (!dockerIsUp()) {
    process.stderr.write('client-sync tests: Docker is not running, so every test here is skipped. Start Docker and run again.\n');
    project.provide('stack', null);
    return undefined;
  }
  const stack = await startStack(readFileSync(syncConfigPath, 'utf8'));
  project.provide('stack', { adminUrl: stack.adminUrl, apiUrl: stack.apiUrl, powersyncUrl: stack.powersyncUrl, mailpitUrl: stack.mailpitUrl });
  return async () => {
    await stack.stop();
  };
}
