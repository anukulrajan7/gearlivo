import { startPostgres } from '@gearlivo/db/testing';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    adminUrl: string;
    appPassword: string;
  }
}

export default async function setup(project: TestProject) {
  const postgres = await startPostgres();
  project.provide('adminUrl', postgres.adminUrl);
  project.provide('appPassword', postgres.appPassword);
  return async () => {
    await postgres.stop();
  };
}
