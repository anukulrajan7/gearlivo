import { PutObjectCommand } from '@aws-sdk/client-s3';
import { createS3Client } from '../evidence/storage.ts';
import type { S3Config } from '../evidence/storage.ts';

// What the contract job needs from object storage (ADR-0009): write one finished object. Reads and signed URLs belong to the API.
export interface ContractStorage {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
}

export function createS3ContractStorage(config: S3Config): ContractStorage {
  const client = createS3Client(config);
  return {
    async put(key, body, contentType) {
      await client.send(new PutObjectCommand({ Bucket: config.bucket, Key: key, Body: body, ContentType: contentType }));
    },
  };
}
