import { useMemo } from 'react';
import type { Clock } from '@gearlivo/domain';
import { createEvidenceUploader } from '../core/evidence/upload.ts';
import type { EvidenceFile, EvidenceTarget, EvidenceUploadOutcome } from '../core/evidence/upload.ts';
import { actionAccessoriesQuery, assetEvidenceQuery } from '../core/queries/counter.sql.ts';
import { toActionEvidence } from '../core/selectors/action.selector.ts';
import type { ActionEvidence } from '../core/selectors/action.selector.ts';
import { selectLineAccessories } from '../core/selectors/counter.selector.ts';
import type { LineAccessories } from '../core/selectors/counter.selector.ts';
import { createUuidV7Generator } from '../core/uuid7.ts';
import { useQuery } from './hooks.ts';
import { useSdk } from './provider.ts';
import type { Loaded } from './slice2-hooks.ts';

// GP-012, GP-072: the accessories to answer for each line of a counter handover or return.
export function useActionAccessories(actionId: string): Loaded<LineAccessories> {
  return useQuery(useMemo(() => actionAccessoriesQuery(actionId), [actionId]), selectLineAccessories);
}

export function useAssetEvidence(assetId: string, step: string): Loaded<readonly ActionEvidence[]> {
  const { data, loading } = useQuery(useMemo(() => assetEvidenceQuery(assetId, step), [assetId, step]));
  return { data: useMemo(() => data.map(toActionEvidence), [data]), loading };
}

export interface EvidenceUpload {
  upload(file: EvidenceFile, target: EvidenceTarget, capturedAt?: Date): Promise<EvidenceUploadOutcome>;
}

// EVD-031: web photo upload. The store is reached with the platform fetch, here and not in a screen (STD-SDK-06).
export function useEvidenceUpload(): EvidenceUpload {
  const { commands, now } = useSdk();
  return useMemo(() => {
    const clock: Clock = { now: () => new Date(now()) };
    const ids = createUuidV7Generator(clock, { bytes: (length) => globalThis.crypto.getRandomValues(new Uint8Array(length)) });
    return createEvidenceUploader({
      commands,
      ids,
      now: () => clock.now(),
      putObject: (url, init) => globalThis.fetch(url, init),
    });
  }, [commands, now]);
}
