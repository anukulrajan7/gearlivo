import { evidenceLimits, photoContentTypes } from '@gearlivo/contracts';
import type { EvidenceCreateUpload, Problem } from '@gearlivo/contracts';
import type { CommandClient } from '../commands/client.ts';

export type EvidenceStep = EvidenceCreateUpload['step'];

export interface EvidenceTarget {
  readonly step: EvidenceStep;
  readonly rentalId?: string | undefined;
  readonly rentalLineId?: string | undefined;
  readonly actionId?: string | undefined;
  readonly assetId?: string | undefined;
  readonly checklistItem?: string | undefined;
}

export interface EvidenceFile {
  readonly name: string;
  readonly type: string;
  readonly size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

// EVD-016: `uploaded` means the bytes are in the store and the server was told. The item is proof only once the worker has verified it and the replica shows it `stored`.
export type EvidenceUploadOutcome =
  | { readonly kind: 'uploaded'; readonly evidenceId: string }
  | { readonly kind: 'rejected'; readonly problem: Problem }
  | { readonly kind: 'needs-connection' }
  | { readonly kind: 'unsupported-type' }
  | { readonly kind: 'too-large' }
  | { readonly kind: 'failed' };

export interface EvidenceUploadDeps {
  readonly commands: Pick<CommandClient, 'submit'>;
  readonly ids: { next(): string };
  readonly now: () => Date;
  readonly putObject: (url: string, init: { readonly method: 'PUT'; readonly headers: Readonly<Record<string, string>>; readonly body: ArrayBuffer }) => Promise<{ readonly ok: boolean }>;
  readonly digest?: (bytes: ArrayBuffer) => Promise<string>;
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function isPhotoType(type: string): type is (typeof photoContentTypes)[number] {
  return (photoContentTypes as readonly string[]).includes(type);
}

function uploadTarget(result: Readonly<Record<string, unknown>> | undefined): { url: string; headers: Record<string, string> } | undefined {
  const upload = result?.['upload'];
  if (typeof upload !== 'object' || upload === null) return undefined;
  const { url, headers } = upload as Record<string, unknown>;
  if (typeof url !== 'string' || typeof headers !== 'object' || headers === null) return undefined;
  // A browser sets content-length from the body itself and refuses a script that tries to.
  const entries = Object.entries(headers).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[0].toLowerCase() !== 'content-length');
  return { url, headers: Object.fromEntries(entries) };
}

// EVD-031, GP-064: the web counter uploads a photo straight to the store, then tells the server; nothing is queued. Steps: createUpload (online-only) -> PUT -> completeUpload (online-only).
export function createEvidenceUploader(deps: EvidenceUploadDeps): { upload(file: EvidenceFile, target: EvidenceTarget, capturedAt?: Date): Promise<EvidenceUploadOutcome> } {
  const digest = deps.digest ?? sha256Hex;
  return {
    async upload(file, target, capturedAt = deps.now()) {
      if (!isPhotoType(file.type)) return { kind: 'unsupported-type' };
      if (file.size > evidenceLimits.maxPhotoBytes) return { kind: 'too-large' };
      let bytes: ArrayBuffer;
      let sha256: string;
      try {
        bytes = await file.arrayBuffer();
        sha256 = await digest(bytes);
      } catch {
        return { kind: 'failed' };
      }
      const evidenceId = deps.ids.next();
      const created = await deps.commands.submit('evidence.createUpload', {
        evidence_id: evidenceId,
        kind: 'photo',
        step: target.step,
        ...(target.checklistItem === undefined ? {} : { checklist_item: target.checklistItem }),
        ...(target.rentalId === undefined ? {} : { rental_id: target.rentalId }),
        ...(target.rentalLineId === undefined ? {} : { rental_line_id: target.rentalLineId }),
        ...(target.actionId === undefined ? {} : { action_id: target.actionId }),
        ...(target.assetId === undefined ? {} : { asset_id: target.assetId }),
        content_type: file.type,
        size_bytes: file.size,
        sha256,
        captured_at: capturedAt.toISOString(),
      });
      if (created.kind === 'needs-connection') return { kind: 'needs-connection' };
      if (created.kind === 'rejected') return { kind: 'rejected', problem: created.problem };
      if (created.kind !== 'committed') return { kind: 'failed' };
      const slip = uploadTarget(created.result);
      if (slip === undefined) return { kind: 'failed' };
      try {
        const put = await deps.putObject(slip.url, { method: 'PUT', headers: slip.headers, body: bytes });
        if (!put.ok) return { kind: 'failed' };
      } catch {
        return { kind: 'failed' };
      }
      const completed = await deps.commands.submit('evidence.completeUpload', { evidence_id: evidenceId });
      if (completed.kind === 'rejected') return { kind: 'rejected', problem: completed.problem };
      return completed.kind === 'committed' ? { kind: 'uploaded', evidenceId } : { kind: 'failed' };
    },
  };
}
