export interface PutRequest {
  key: string;
  contentType: string;
  sizeBytes: number;
  expiresInSeconds: number;
}

export interface PresignedPut {
  url: string;
  headers: Readonly<Record<string, string>>;
}

export interface GetRequest {
  key: string;
  contentType: string;
  expiresInSeconds: number;
  /** Set to have the browser save the object under this name; without it the object opens in the browser. */
  fileName?: string;
}

export interface ObjectInfo {
  sizeBytes: number;
  contentType: string;
}

// The only door to object storage (ADR-0009). Nothing here returns credentials; the S3 adapter works for RustFS and R2 by environment.
export interface StoragePort {
  presignPut(request: PutRequest): Promise<PresignedPut>;
  presignGet(request: GetRequest): Promise<string>;
  head(key: string): Promise<ObjectInfo | undefined>;
  stream(key: string): Promise<AsyncIterable<Uint8Array> | undefined>;
}
