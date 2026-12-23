import { CreateBucketCommand, GetObjectCommand, HeadObjectCommand, PutBucketCorsCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { GetRequest, ObjectInfo, PresignedPut, PutRequest, StoragePort } from './ports.ts';

export interface S3Config {
  endpoint: string;
  /** Host the browser or phone reaches, when it differs from the one the API uses (a signature covers the host). */
  publicEndpoint?: string | undefined;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}

function makeClient(config: S3Config, endpoint: string): S3Client {
  return new S3Client({
    endpoint,
    region: config.region,
    forcePathStyle: config.forcePathStyle,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    // Without this the SDK adds CRC32 headers to the signed request, which a browser PUT would not send (spikes/storage-put/RESULT.md).
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

// The name goes into a response header, so anything that could end the quoted value or the line is replaced.
function disposition(fileName: string | undefined): string {
  return fileName === undefined ? 'inline' : `attachment; filename="${fileName.replace(/[^A-Za-z0-9._-]/g, '_')}"`;
}

function isNotFound(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const named = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return named.name === 'NotFound' || named.name === 'NoSuchKey' || named.$metadata?.httpStatusCode === 404;
}

export function createS3Storage(config: S3Config): StoragePort {
  const internal = makeClient(config, config.endpoint);
  const signer = config.publicEndpoint === undefined ? internal : makeClient(config, config.publicEndpoint);
  const { bucket } = config;

  return {
    async presignPut(request: PutRequest): Promise<PresignedPut> {
      const command = new PutObjectCommand({ Bucket: bucket, Key: request.key, ContentLength: request.sizeBytes, ContentType: request.contentType, IfNoneMatch: '*' });
      const url = await getSignedUrl(signer, command, {
        expiresIn: request.expiresInSeconds,
        signableHeaders: new Set(['content-type', 'content-length']),
        unhoistableHeaders: new Set(['if-none-match']),
      });
      return { url, headers: { 'content-type': request.contentType, 'content-length': String(request.sizeBytes), 'if-none-match': '*' } };
    },

    presignGet(request: GetRequest): Promise<string> {
      const command = new GetObjectCommand({ Bucket: bucket, Key: request.key, ResponseContentType: request.contentType, ResponseContentDisposition: disposition(request.fileName) });
      return getSignedUrl(signer, command, { expiresIn: request.expiresInSeconds });
    },

    async head(key: string): Promise<ObjectInfo | undefined> {
      try {
        const head = await internal.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return { sizeBytes: head.ContentLength ?? 0, contentType: head.ContentType ?? '' };
      } catch (error) {
        if (isNotFound(error)) return undefined;
        throw error;
      }
    },

    async stream(key: string): Promise<AsyncIterable<Uint8Array> | undefined> {
      try {
        const object = await internal.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        const body = object.Body;
        if (body === undefined) return undefined;
        return body as unknown as AsyncIterable<Uint8Array>;
      } catch (error) {
        if (isNotFound(error)) return undefined;
        throw error;
      }
    },
  };
}

// Dev and test only: creates the bucket if it is missing and sets CORS so a browser can PUT and GET (RESULT.md of the storage-put spike).
// In production the bucket and its CORS policy are set once in the R2 dashboard, so this is not called there.
export async function prepareBucket(config: S3Config, allowedOrigins: readonly string[]): Promise<void> {
  const client = makeClient(config, config.endpoint);
  try {
    await client.send(new CreateBucketCommand({ Bucket: config.bucket }));
  } catch (error) {
    const name = (error as { name?: string }).name ?? '';
    if (!name.includes('BucketAlready')) throw error;
  }
  if (allowedOrigins.length === 0) return;
  await client.send(
    new PutBucketCorsCommand({
      Bucket: config.bucket,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: [...allowedOrigins],
            AllowedMethods: ['PUT', 'GET', 'HEAD'],
            AllowedHeaders: ['content-type', 'if-none-match'],
            ExposeHeaders: ['ETag'],
            MaxAgeSeconds: 3600,
          },
        ],
      },
    }),
  );
}
