import { S3Client, PutBucketCorsCommand, CreateBucketCommand, GetBucketCorsCommand } from '@aws-sdk/client-s3'

export const ORIGIN = 'http://localhost:5173'

export const CORS_RULES = [
  {
    AllowedOrigins: [ORIGIN],
    AllowedMethods: ['PUT', 'POST', 'GET', 'HEAD'],
    AllowedHeaders: ['content-type', 'content-length', 'x-amz-checksum-sha256'],
    ExposeHeaders: ['ETag'],
    MaxAgeSeconds: 3600
  }
]

export function configuredStores() {
  const stores = [
    {
      name: 'rustfs',
      endpoint: 'http://127.0.0.1:19000',
      region: 'us-east-1',
      bucket: 'evidence',
      credentials: { accessKeyId: 'spikeaccess', secretAccessKey: 'spikesecret-change-me' },
      forcePathStyle: true,
      createBucket: true
    },
    {
      name: 'garage',
      endpoint: 'http://127.0.0.1:19001',
      region: 'us-east-1',
      bucket: 'evidence',
      credentials: {
        accessKeyId: 'GK000000000000000000000001',
        secretAccessKey: '0000000000000000000000000000000000000000000000000000000000000002'
      },
      forcePathStyle: true,
      createBucket: false
    }
  ]
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env
  if (R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET) {
    stores.push({
      name: 'r2',
      endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      region: 'auto',
      bucket: R2_BUCKET,
      credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
      forcePathStyle: false,
      createBucket: false
    })
  }
  const only = process.env.STORES?.split(',')
  return only ? stores.filter((s) => only.includes(s.name)) : stores
}

export function makeClient(store) {
  return new S3Client({
    endpoint: store.endpoint,
    region: store.region,
    credentials: store.credentials,
    forcePathStyle: store.forcePathStyle,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED'
  })
}

export async function prepareBucket(client, store) {
  if (store.createBucket) {
    try {
      await client.send(new CreateBucketCommand({ Bucket: store.bucket }))
    } catch (e) {
      if (!/BucketAlready/.test(e.name)) throw e
    }
  }
  await client.send(
    new PutBucketCorsCommand({ Bucket: store.bucket, CORSConfiguration: { CORSRules: CORS_RULES } })
  )
  const got = await client.send(new GetBucketCorsCommand({ Bucket: store.bucket }))
  return got.CORSRules
}
