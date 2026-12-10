import type { TestProject } from 'vitest/node';
import { startPostgres } from '../src/testing/index.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    adminUrl: string;
  }
}

export default async function setup(project: TestProject) {
  const postgres = await startPostgres();
  project.provide('adminUrl', postgres.adminUrl);
  return async () => {
    await postgres.stop();
  };
}
