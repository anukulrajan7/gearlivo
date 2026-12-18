import { GenericContainer, Wait } from 'testcontainers';
import type { StartedTestContainer } from 'testcontainers';
import { prepareBucket } from '../../src/modules/evidence/s3-storage.ts';
import type { S3Config } from '../../src/modules/evidence/s3-storage.ts';

export interface TestStore {
  config: S3Config;
  stop(): Promise<void>;
}

// RustFS 1.0.7 is the dev and CI store chosen by spikes/storage-put/RESULT.md. One container per test file, so files never share objects.
export async function startRustfs(): Promise<TestStore> {
  const accessKey = 'gearlivo-test';
  const secretKey = 'gearlivo-test-secret-key';
  const container: StartedTestContainer = await new GenericContainer('rustfs/rustfs:1.0.7')
    .withEnvironment({ RUSTFS_ACCESS_KEY: accessKey, RUSTFS_SECRET_KEY: secretKey })
    .withExposedPorts(9000)
    .withWaitStrategy(Wait.forHttp('/health', 9000))
    .start();
  const config: S3Config = {
    endpoint: `http://${container.getHost()}:${String(container.getMappedPort(9000))}`,
    region: 'us-east-1',
    bucket: 'gearlivo-evidence-test',
    accessKeyId: accessKey,
    secretAccessKey: secretKey,
    forcePathStyle: true,
  };
  await prepareBucket(config, ['http://localhost:5173']);
  return { config, stop: () => container.stop().then(() => undefined) };
}
