import { CreateBucketCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { GenericContainer, Wait } from 'testcontainers';
import type { StartedTestContainer } from 'testcontainers';
import { createS3EvidenceStorage } from '../src/evidence/storage.ts';
import type { EvidenceStorage, S3Config } from '../src/evidence/storage.ts';

export interface TestStore {
  storage: EvidenceStorage;
  config: S3Config;
  put(key: string, body: Buffer, contentType?: string): Promise<void>;
  get(key: string): Promise<Uint8Array | undefined>;
  exists(key: string): Promise<boolean>;
  stop(): Promise<void>;
}

// RustFS 1.0.7: the dev and CI S3 store (spikes/storage-put/RESULT.md).
export async function startRustfs(): Promise<TestStore> {
  const container: StartedTestContainer = await new GenericContainer('rustfs/rustfs:1.0.7')
    .withEnvironment({ RUSTFS_ACCESS_KEY: 'gearlivo-test', RUSTFS_SECRET_KEY: 'gearlivo-test-secret-key' })
    .withExposedPorts(9000)
    .withWaitStrategy(Wait.forHttp('/health', 9000))
    .start();
  const config: S3Config = {
    endpoint: `http://${container.getHost()}:${String(container.getMappedPort(9000))}`,
    region: 'us-east-1',
    bucket: 'gearlivo-evidence-test',
    accessKeyId: 'gearlivo-test',
    secretAccessKey: 'gearlivo-test-secret-key',
    forcePathStyle: true,
  };
  const client = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    forcePathStyle: true,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    requestChecksumCalculation: 'WHEN_REQUIRED',
  });
  await client.send(new CreateBucketCommand({ Bucket: config.bucket }));
  return {
    storage: createS3EvidenceStorage(config),
    config,
    put: async (key, body, contentType = 'image/jpeg') => {
      await client.send(new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: body, ContentType: contentType }));
    },
    get: async (key) => {
      try {
        const object = await client.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
        return await object.Body?.transformToByteArray();
      } catch {
        return undefined;
      }
    },
    exists: async (key) => {
      try {
        await client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }));
        return true;
      } catch {
        return false;
      }
    },
    stop: () => container.stop().then(() => undefined),
  };
}

