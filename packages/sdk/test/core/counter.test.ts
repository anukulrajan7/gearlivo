import { describe, expect, it } from 'vitest';
import { createCommandClient } from '../../src/core/commands/client.ts';
import { createSlice2Commands } from '../../src/core/commands/slice2-commands.ts';
import { createEvidenceUploader } from '../../src/core/evidence/upload.ts';
import type { EvidenceFile } from '../../src/core/evidence/upload.ts';
import { selectLineAccessories } from '../../src/core/selectors/counter.selector.ts';
import { selectRentalDetail } from '../../src/core/selectors/rental.selector.ts';
import { selectInspection } from '../../src/core/selectors/return-line.selector.ts';
import { batchSynced, createHarness } from '../support/harness.ts';

const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function realClient(h: ReturnType<typeof createHarness>) {
  return createCommandClient({
    adapter: h.adapter,
    http: h.http,
    session: h.session,
    flags: h.flags,
    statusBook: h.statusBook,
    clock: h.clock,
    ids: h.ids,
    clockOffset: h.clockOffset,
    deviceId: 'device-1',
    uploader: h.uploader,
  });
}

const scanOut = { action_id: id(1), rental_line_id: id(2), serial: 'SER-1', method: 'scan' } as const;

describe('GP-064: the web counter sends offline-capable commands now', () => {
  it('GP-064: online:true sends handover.scanOut at once, returns the server result and queues nothing', async () => {
    const h = createHarness({ script: [batchSynced({ scan_id: id(9), already_scanned: false })] });
    const outcome = await createSlice2Commands(realClient(h)).handover.scanOut(scanOut, { online: true });
    expect(outcome.kind).toBe('committed');
    expect(outcome.kind === 'committed' && outcome.result).toMatchObject({ scan_id: id(9) });
    expect(await h.adapter.queue.list()).toEqual([]);
    expect(h.http.requests).toHaveLength(1);
  });

  it('GP-064: online:true while offline answers OFFLINE_REQUIRED and does not queue', async () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    const outcome = await createSlice2Commands(realClient(h)).handover.scanOut(scanOut, { online: true });
    expect(outcome.kind).toBe('OFFLINE_REQUIRED');
    expect(await h.adapter.queue.list()).toEqual([]);
    expect(h.http.requests).toEqual([]);
  });
});

describe('GP-012: required accessories per line', () => {
  it('reads the names of the model list for each line and reads a malformed value as none', () => {
    const lines = selectLineAccessories([
      { rental_line_id: id(1), required_accessories: JSON.stringify([{ name: 'Charger 65W', quantity: 1 }, { name: 'Bag', quantity: 1 }]) },
      { rental_line_id: id(2), required_accessories: 'not json' },
    ]);
    expect(lines.get(id(1))?.map((item) => item.name)).toEqual(['Charger 65W', 'Bag']);
    expect(lines.get(id(2))).toEqual([]);
  });
});

function pngFile(size = 8): EvidenceFile {
  return { name: 'front.png', type: 'image/png', size, arrayBuffer: () => Promise.resolve(new ArrayBuffer(size)) };
}

function uploaderWith(h: ReturnType<typeof createHarness>, put: (url: string) => boolean) {
  const puts: { url: string; headers: Record<string, string> }[] = [];
  const uploader = createEvidenceUploader({
    commands: realClient(h),
    ids: { next: () => id(50) },
    now: () => new Date('2026-12-18T10:00:00.000Z'),
    digest: () => Promise.resolve('a'.repeat(64)),
    putObject: (url, init) => {
      puts.push({ url, headers: { ...init.headers } });
      return Promise.resolve({ ok: put(url) });
    },
  });
  return { uploader, puts };
}

const target = { step: 'handover', rentalId: id(3), rentalLineId: id(2), actionId: id(1) } as const;
const slip = { evidence_id: id(50), status: 'uploading', upload: { method: 'PUT', url: 'https://store.test/o', headers: { 'content-type': 'image/png', 'content-length': '8', 'if-none-match': '*' }, expires_at: '2026-12-18T10:15:00.000Z' } };

describe('EVD-031: the web photo upload', () => {
  it('EVD-031: createUpload, one PUT with the signed headers (never content-length), then completeUpload', async () => {
    const h = createHarness({ script: [batchSynced(slip), batchSynced({ evidence_id: id(50) })] });
    const { uploader, puts } = uploaderWith(h, () => true);
    expect(await uploader.upload(pngFile(), target)).toEqual({ kind: 'uploaded', evidenceId: id(50) });
    expect(puts).toEqual([{ url: 'https://store.test/o', headers: { 'content-type': 'image/png', 'if-none-match': '*' } }]);
    const sent = h.http.requests.map((request) => (request.body as { commands: { type: string; payload: Record<string, unknown> }[] }).commands[0]);
    expect(sent.map((command) => command?.type)).toEqual(['evidence.createUpload', 'evidence.completeUpload']);
    expect(sent[0]?.payload).toMatchObject({ kind: 'photo', step: 'handover', rental_line_id: id(2), size_bytes: 8, sha256: 'a'.repeat(64), content_type: 'image/png' });
  });

  it('EVD-004: a type that is not a photo and a file over 10 MB are refused before anything is sent', async () => {
    const h = createHarness();
    const { uploader } = uploaderWith(h, () => true);
    expect(await uploader.upload({ ...pngFile(), type: 'video/mp4' }, target)).toEqual({ kind: 'unsupported-type' });
    expect(await uploader.upload(pngFile(10 * 1024 * 1024 + 1), target)).toEqual({ kind: 'too-large' });
    expect(h.http.requests).toEqual([]);
  });

  it('EVD-031: a failed PUT never tells the server the upload is complete', async () => {
    const h = createHarness({ script: [batchSynced(slip)] });
    const { uploader } = uploaderWith(h, () => false);
    expect(await uploader.upload(pngFile(), target)).toEqual({ kind: 'failed' });
    expect(h.http.requests).toHaveLength(1);
  });

  it('GP-064: offline the upload answers needs-connection and sends nothing', async () => {
    const h = createHarness();
    h.adapter.setStatus({ connected: false });
    const { uploader } = uploaderWith(h, () => true);
    expect(await uploader.upload(pngFile(), target)).toEqual({ kind: 'needs-connection' });
    expect(h.http.requests).toEqual([]);
  });
});

describe('counter reads (GP-016, SA-019)', () => {
  it('GP-016, RNT-09: the rental detail carries the pinned terms version, or null on a draft', () => {
    expect(selectRentalDetail([{ id: 'r', status: 'reserved', terms_version: 'terms-2026-12' }], [])?.termsVersion).toBe('terms-2026-12');
    expect(selectRentalDetail([{ id: 'r', status: 'draft', terms_version: null }], [])?.termsVersion).toBeNull();
  });

  it('SA-019: the inspection view carries the row version of the newest INSPECT for action.start', () => {
    const view = selectInspection([{ id: 'u1', state: 'inspection' }], [{ id: 'act', state: 'assigned', row_version: 4 }], [], 'u1');
    expect(view).toMatchObject({ actionId: 'act', actionState: 'assigned', actionRowVersion: 4 });
  });
});
