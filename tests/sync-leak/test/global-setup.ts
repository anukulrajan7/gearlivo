import type { TestProject } from 'vitest/node';
import { startStack } from '../src/stack.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    adminUrl: string;
    powersyncUrl: string;
    privateJwk: string;
  }
}

export default async function setup(project: TestProject) {
  const stack = await startStack();
  project.provide('adminUrl', stack.adminUrl);
  project.provide('powersyncUrl', stack.powersyncUrl);
  project.provide('privateJwk', stack.privateJwk);
  return async () => {
    await stack.stop();
  };
}
