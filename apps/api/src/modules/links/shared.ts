import type { ErrorCode } from '@gearlivo/contracts';
import { err } from '@gearlivo/domain';
import type { Err } from '@gearlivo/domain';
import type { DomainError } from '../../pipeline/define-command.ts';

export function fail(code: ErrorCode, detail?: string): Err<DomainError> {
  return err(detail === undefined ? { code } : { code, detail });
}

export function linkUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/${token}`;
}
