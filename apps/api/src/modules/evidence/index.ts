import type { AnyCommand } from '../../pipeline/define-command.ts';
import { createEvidenceCompleteUpload } from './commands/complete-upload.ts';
import { createEvidenceCreateUpload } from './commands/create-upload.ts';
import type { StoragePort } from './ports.ts';

export type { StoragePort } from './ports.ts';
export { registerEvidenceReadRoute } from './download-route.ts';
export type { EvidenceRouteDeps } from './download-route.ts';
export { createS3Storage, prepareBucket } from './s3-storage.ts';
export type { S3Config } from './s3-storage.ts';

export function createEvidenceCommands(storage: StoragePort): AnyCommand[] {
  return [createEvidenceCreateUpload(storage), createEvidenceCompleteUpload(storage)];
}
