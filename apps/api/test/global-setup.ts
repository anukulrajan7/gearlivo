import { GenericContainer, Wait } from 'testcontainers';
import type { StartedTestContainer } from 'testcontainers';
import { startPostgres } from '@gearlivo/db/testing';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    adminUrl: string;
    appPassword: string;
    valkeyUrl: string;
  }
}

export default async function setup(project: TestProject) {
  const postgres = await startPostgres();
  const valkey: StartedTestContainer = await new GenericContainer('valkey/valkey:8')
    .withExposedPorts(6379)
    .withWaitStrategy(Wait.forLogMessage(/Ready to accept connections/))
    .start();
  project.provide('adminUrl', postgres.adminUrl);
  project.provide('appPassword', postgres.appPassword);
  project.provide('valkeyUrl', `redis://${valkey.getHost()}:${String(valkey.getMappedPort(6379))}`);
  return async () => {
    await valkey.stop();
    await postgres.stop();
  };
}
