import type { ErrorCode } from '@gearlivo/contracts';
import { err } from '@gearlivo/domain';
import type { Err } from '@gearlivo/domain';
import type { DomainError } from '../../pipeline/define-command.ts';

export function fail(code: ErrorCode, detail?: string): Err<DomainError> {
  return err(detail === undefined ? { code } : { code, detail });
}

export function storageKey(orgId: string, evidenceId: string): string {
  return `org/${orgId}/evidence/${evidenceId}/original`;
}

export interface EvidenceRow {
  id: string;
  status: string;
  step: string;
  storage_key: string;
  content_type: string;
  size_bytes_declared: string;
  captured_by: string;
  upload_expires_at: Date;
  action_id: string | null;
}
