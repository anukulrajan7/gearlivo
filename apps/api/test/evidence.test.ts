import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { evidenceLimits } from '@gearlivo/contracts';
import { createEvidenceHarness, fixedNow, newAsset, newAssignedAction, orgA, orgB, userOps, userWarehouse } from './support/evidence-harness.ts';
import type { EvidenceHarness, Outcome } from './support/evidence-harness.ts';
import { startRustfs } from './support/rustfs.ts';
import type { TestStore } from './support/rustfs.ts';

let store: TestStore;
let h: EvidenceHarness;
let admin: S3Client;

beforeAll(async () => {
  store = await startRustfs();
  h = await createEvidenceHarness(store.config);
  admin = new S3Client({
    endpoint: store.config.endpoint,
    region: store.config.region,
    forcePathStyle: true,
    credentials: { accessKeyId: store.config.accessKeyId, secretAccessKey: store.config.secretAccessKey },
  });
}, 240_000);

afterAll(async () => {
  await h.close();
  await store.stop();
});

const jpeg = (size: number): Buffer => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(size - 4)]);
const sha = (bytes: Buffer): string => createHash('sha256').update(bytes).digest('hex');

function synced(outcome: Outcome): Record<string, unknown> {
  if (outcome.status !== 'synced') throw new Error(`expected synced, got ${outcome.code}: ${outcome.detail}`);
  return outcome.result;
}

const codeOf = (outcome: Outcome): string => (outcome.status === 'rejected' ? outcome.code : 'synced');

interface Upload {
  url: string;
  headers: Record<string, string>;
  expires_at: string;
}

function uploadOf(result: Record<string, unknown>): Upload {
  return result['upload'] as Upload;
}

function payload(assetId: string, bytes: Buffer, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const body: Record<string, unknown> = {
    evidence_id: randomUUID(),
    kind: 'photo',
    step: 'catalog',
    asset_id: assetId,
    content_type: 'image/jpeg',
    size_bytes: bytes.length,
    sha256: sha(bytes),
    captured_at: fixedNow.toISOString(),
    ...overrides,
  };
  return Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined));
}

async function put(upload: Upload, body: Buffer, headerOverrides: Record<string, string> = {}): Promise<Response> {
  const headers: Record<string, string> = { ...upload.headers, ...headerOverrides };
  delete headers['content-length'];
  return fetch(upload.url, { method: 'PUT', headers, body });
}

async function status(evidenceId: string): Promise<string | undefined> {
  const { rows } = await h.db.admin.query<{ status: string }>('SELECT status FROM evidence.evidence_item WHERE id = $1', [evidenceId]);
  return rows[0]?.status;
}

async function markStored(evidenceId: string): Promise<void> {
  await h.db.admin.query(`UPDATE evidence.evidence_item SET status = 'stored', sha256_computed = sha256_declared, size_bytes_stored = size_bytes_declared WHERE id = $1`, [evidenceId]);
}

async function created(bytes = jpeg(2000), org = orgA, token = 'owner-a'): Promise<{ id: string; upload: Upload; bytes: Buffer; assetId: string }> {
  const assetId = await newAsset(h.db, org);
  const body = payload(assetId, bytes);
  const result = synced(await h.send('evidence.createUpload', body, { token }));
  return { id: String(body['evidence_id']), upload: uploadOf(result), bytes, assetId };
}

describe('evidence.createUpload', () => {
  it('EVD-004: a photo over 10 MB is rejected MEDIA_LIMIT_EXCEEDED before anything is signed', async () => {
    const assetId = await newAsset(h.db, orgA);
    const before = h.presignCalls.count;
    const big = payload(assetId, jpeg(100), { size_bytes: evidenceLimits.maxPhotoBytes + 1 });
    const outcome = await h.send('evidence.createUpload', big);
    expect(codeOf(outcome)).toBe('MEDIA_LIMIT_EXCEEDED');
    expect(h.presignCalls.count).toBe(before);
    const { rowCount } = await h.db.admin.query('SELECT 1 FROM evidence.evidence_item WHERE id = $1', [big['evidence_id']]);
    expect(rowCount).toBe(0);
  });

  it('EVD-004: exactly 10 MB is accepted', async () => {
    const assetId = await newAsset(h.db, orgA);
    synced(await h.send('evidence.createUpload', payload(assetId, jpeg(100), { size_bytes: evidenceLimits.maxPhotoBytes })));
  });

  it('EVD-004: a type that is not an allowed image type is VALIDATION_FAILED and signs nothing', async () => {
    const assetId = await newAsset(h.db, orgA);
    const before = h.presignCalls.count;
    const outcome = await h.send('evidence.createUpload', payload(assetId, jpeg(100), { content_type: 'application/pdf' }));
    expect(codeOf(outcome)).toBe('VALIDATION_FAILED');
    expect(h.presignCalls.count).toBe(before);
  });

  it('EVD-004: the 13th photo of one step is rejected, the 12th is accepted, another step is separate', async () => {
    const assetId = await newAsset(h.db, orgA);
    for (let i = 0; i < evidenceLimits.maxPhotosPerStep; i += 1) synced(await h.send('evidence.createUpload', payload(assetId, jpeg(100))));
    expect(codeOf(await h.send('evidence.createUpload', payload(assetId, jpeg(100))))).toBe('MEDIA_LIMIT_EXCEEDED');
    synced(await h.send('evidence.createUpload', payload(assetId, jpeg(100), { step: 'inspection' })));
  });

  it('EVD-004: an abandoned upload stops counting once its PUT URL has expired; a stored one always counts', async () => {
    const assetId = await newAsset(h.db, orgA);
    const ids: string[] = [];
    for (let i = 0; i < evidenceLimits.maxPhotosPerStep; i += 1) {
      const body = payload(assetId, jpeg(100));
      synced(await h.send('evidence.createUpload', body));
      ids.push(String(body['evidence_id']));
    }
    expect(codeOf(await h.send('evidence.createUpload', payload(assetId, jpeg(100))))).toBe('MEDIA_LIMIT_EXCEEDED');
    await h.db.admin.query(`UPDATE evidence.evidence_item SET created_at = $2::timestamptz - interval '1 second' * ($3 + 1) WHERE id = $1`, [ids[0], fixedNow.toISOString(), evidenceLimits.putUrlSeconds]);
    synced(await h.send('evidence.createUpload', payload(assetId, jpeg(100))));
    expect(codeOf(await h.send('evidence.createUpload', payload(assetId, jpeg(100))))).toBe('MEDIA_LIMIT_EXCEEDED');
    await markStored(String(ids[0]));
    expect(codeOf(await h.send('evidence.createUpload', payload(assetId, jpeg(100))))).toBe('MEDIA_LIMIT_EXCEEDED');
  });

  it('EVD-004: twelve parallel createUpload commands for one step cannot exceed the cap', async () => {
    const assetId = await newAsset(h.db, orgA);
    const outcomes = await Promise.all(Array.from({ length: 16 }, () => h.send('evidence.createUpload', payload(assetId, jpeg(100)))));
    expect(outcomes.filter((o) => o.status === 'synced')).toHaveLength(evidenceLimits.maxPhotosPerStep);
    expect(outcomes.filter((o) => codeOf(o) === 'MEDIA_LIMIT_EXCEEDED')).toHaveLength(4);
  });

  it('EVD-005: the PUT URL signs content-type, content-length and if-none-match, lives 15 minutes and carries no secret', async () => {
    const { id, upload } = await created();
    const url = new URL(upload.url);
    expect(url.searchParams.get('X-Amz-Expires')).toBe(String(evidenceLimits.putUrlSeconds));
    const signed = (url.searchParams.get('X-Amz-SignedHeaders') ?? '').split(';');
    expect(signed).toEqual(expect.arrayContaining(['content-length', 'content-type', 'host', 'if-none-match']));
    expect(decodeURIComponent(url.pathname)).toBe(`/${store.config.bucket}/org/${orgA}/evidence/${id}/original`);
    expect(upload.headers).toEqual({ 'content-type': 'image/jpeg', 'content-length': '2000', 'if-none-match': '*' });
    expect(JSON.stringify(upload)).not.toContain(store.config.secretAccessKey);
    expect(Date.parse(upload.expires_at)).toBe(fixedNow.getTime() + evidenceLimits.putUrlSeconds * 1000);
  });

  it('EVD-005: a PUT with the signed headers succeeds; a wrong size or a wrong type fails and leaves no object', async () => {
    const good = await created();
    const wrongSize = await created();
    const wrongType = await created();
    expect((await put(wrongSize.upload, jpeg(2001))).status).toBe(403);
    expect((await put(wrongType.upload, wrongType.bytes, { 'content-type': 'image/png' })).status).toBe(403);
    expect((await put(good.upload, good.bytes)).status).toBe(200);
    expect((await h.storage.head(`org/${orgA}/evidence/${wrongSize.id}/original`))).toBeUndefined();
    expect((await h.storage.head(`org/${orgA}/evidence/${wrongType.id}/original`))).toBeUndefined();
    expect(await h.storage.head(`org/${orgA}/evidence/${good.id}/original`)).toEqual({ sizeBytes: 2000, contentType: 'image/jpeg' });
  });

  it('EVD-012: a second PUT to the same key fails (write-once, If-None-Match)', async () => {
    const { upload, bytes, id } = await created();
    expect((await put(upload, bytes)).status).toBe(200);
    expect((await put(upload, bytes)).status).toBe(412);
    const chunks: Buffer[] = [];
    for await (const chunk of (await h.storage.stream(`org/${orgA}/evidence/${id}/original`)) ?? []) chunks.push(Buffer.from(chunk));
    expect(Buffer.concat(chunks).equals(bytes)).toBe(true);
  });

  it('CMD-010: a replay with the same command id returns the stored result; CMD-011: a different payload is IDEMPOTENCY_KEY_REUSED', async () => {
    const assetId = await newAsset(h.db, orgA);
    const body = payload(assetId, jpeg(500));
    const commandId = randomUUID();
    const first = synced(await h.send('evidence.createUpload', body, { commandId }));
    const again = synced(await h.send('evidence.createUpload', body, { commandId }));
    expect(again).toEqual(first);
    const other = await h.send('evidence.createUpload', { ...body, size_bytes: 501 }, { commandId });
    expect(codeOf(other)).toBe('IDEMPOTENCY_KEY_REUSED');
  });

  it('EVD-013: the object key always comes from the caller organization; another organization cannot presign for a record or key of this one', async () => {
    const assetA = await newAsset(h.db, orgA);
    const assetB = await newAsset(h.db, orgB);
    const bytes = jpeg(300);
    expect(codeOf(await h.send('evidence.createUpload', payload(assetA, bytes), { token: 'owner-b' }))).toBe('NOT_FOUND');
    const body = payload(assetB, bytes);
    const result = synced(await h.send('evidence.createUpload', body, { token: 'owner-b' }));
    expect(decodeURIComponent(new URL(uploadOf(result).url).pathname)).toContain(`/org/${orgB}/evidence/${String(body['evidence_id'])}/original`);
    expect(decodeURIComponent(new URL(uploadOf(result).url).pathname)).not.toContain(orgA);
    const { rows } = await h.db.admin.query<{ org_id: string }>('SELECT org_id FROM evidence.evidence_item WHERE id = $1', [body['evidence_id']]);
    expect(rows.map((r) => r.org_id)).toEqual([orgB]);
  });

  it('STD-TEST-26: a warehouse user is FORBIDDEN, the denial is in the audit log, and a request with no token is 401', async () => {
    const assetId = await newAsset(h.db, orgA);
    const body = payload(assetId, jpeg(300));
    const commandId = randomUUID();
    expect(codeOf(await h.send('evidence.createUpload', body, { token: 'wh-a', commandId }))).toBe('FORBIDDEN');
    const audit = await h.db.admin.query(`SELECT 1 FROM platform.audit_log WHERE command_id = $1 AND action = 'command.denied'`, [commandId]);
    expect(audit.rowCount).toBe(1);
    const res = await h.app.request('/v1/commands/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ commands: [] }) });
    expect(res.status).toBe(401);
  });
});

describe('evidence capture, assigned scope', () => {
  it('EVD-013: a warehouse user can create and complete an upload on an action assigned to them', async () => {
    const { actionId, assetId } = await newAssignedAction(h.db, orgA, userWarehouse);
    const bytes = jpeg(1500);
    const body = payload(assetId, bytes, { step: 'handover', action_id: actionId, asset_id: undefined });
    const result = synced(await h.send('evidence.createUpload', body, { token: 'wh-a' }));
    expect((await put(uploadOf(result), bytes)).status).toBe(200);
    expect(synced(await h.send('evidence.completeUpload', { evidence_id: body['evidence_id'] }, { token: 'wh-a' }))).toEqual({ evidence_id: body['evidence_id'], status: 'uploading' });
  });

  it('STD-TEST-26: a warehouse user on another person\'s action is FORBIDDEN on create and complete, with a scope_denied audit row', async () => {
    const { actionId } = await newAssignedAction(h.db, orgA, userOps);
    const bytes = jpeg(600);
    const commandId = randomUUID();
    const denied = await h.send('evidence.createUpload', payload('', bytes, { step: 'handover', action_id: actionId, asset_id: undefined }), { token: 'wh-a', commandId });
    expect(codeOf(denied)).toBe('FORBIDDEN');
    const audit = await h.db.admin.query<{ reason: string; permission: string }>(`SELECT reason, permission FROM platform.audit_log WHERE command_id = $1 AND action = 'command.denied'`, [commandId]);
    expect(audit.rows).toEqual([{ reason: 'scope_denied', permission: 'evidence.capture' }]);

    const owned = payload('', bytes, { step: 'handover', action_id: actionId, asset_id: undefined });
    synced(await h.send('evidence.createUpload', owned, { token: 'ops-a' }));
    const completeId = randomUUID();
    expect(codeOf(await h.send('evidence.completeUpload', { evidence_id: owned['evidence_id'] }, { token: 'wh-a', commandId: completeId }))).toBe('FORBIDDEN');
    const completeAudit = await h.db.admin.query(`SELECT 1 FROM platform.audit_log WHERE command_id = $1 AND reason = 'scope_denied'`, [completeId]);
    expect(completeAudit.rowCount).toBe(1);
  });

  it('EVD-013: an item linked only to an asset cannot satisfy the assigned scope, so a warehouse user is FORBIDDEN', async () => {
    const assetId = await newAsset(h.db, orgA);
    expect(codeOf(await h.send('evidence.createUpload', payload(assetId, jpeg(300)), { token: 'wh-a' }))).toBe('FORBIDDEN');
  });

  it('EVD-013: owner and operations are unaffected by the assignee, with or without an action link', async () => {
    const { actionId } = await newAssignedAction(h.db, orgA, userWarehouse);
    synced(await h.send('evidence.createUpload', payload('', jpeg(300), { step: 'handover', action_id: actionId, asset_id: undefined }), { token: 'owner-a' }));
    synced(await h.send('evidence.createUpload', payload('', jpeg(300), { step: 'handover', action_id: actionId, asset_id: undefined }), { token: 'ops-a' }));
    synced(await h.send('evidence.createUpload', payload(await newAsset(h.db, orgA), jpeg(300)), { token: 'ops-a' }));
  });
});

describe('evidence.completeUpload', () => {
  it('EVD-009: complete before the object is there is UPLOAD_INCOMPLETE object_missing; after the PUT it is accepted and queues the verify job', async () => {
    const { id, upload, bytes } = await created();
    const early = await h.send('evidence.completeUpload', { evidence_id: id });
    expect(early).toMatchObject({ status: 'rejected', code: 'UPLOAD_INCOMPLETE', detail: 'object_missing' });
    expect((await put(upload, bytes)).status).toBe(200);
    expect(synced(await h.send('evidence.completeUpload', { evidence_id: id }))).toEqual({ evidence_id: id, status: 'uploading' });
    const outbox = await h.db.admin.query(`SELECT 1 FROM platform.outbox WHERE topic = 'evidence.upload_completed' AND payload->>'evidenceId' = $1`, [id]);
    expect(outbox.rowCount).toBe(1);
    expect(await status(id)).toBe('uploading');
  });

  it('EVD-009: an object of another size is UPLOAD_INCOMPLETE size_mismatch', async () => {
    const { id } = await created();
    await admin.send(new PutObjectCommand({ Bucket: store.config.bucket, Key: `org/${orgA}/evidence/${id}/original`, Body: jpeg(100), ContentType: 'image/jpeg' }));
    expect(await h.send('evidence.completeUpload', { evidence_id: id })).toMatchObject({ code: 'UPLOAD_INCOMPLETE', detail: 'size_mismatch' });
  });

  it('EVD-009: only the uploader can complete; another organization sees the item as missing', async () => {
    const { id, upload, bytes } = await created();
    await put(upload, bytes);
    expect(codeOf(await h.send('evidence.completeUpload', { evidence_id: id }, { token: 'ops-a2' }))).toBe('FORBIDDEN');
    expect(codeOf(await h.send('evidence.completeUpload', { evidence_id: id }, { token: 'owner-b' }))).toBe('NOT_FOUND');
  });

  it('EVD-011: complete after the upload expired is UPLOAD_EXPIRED', async () => {
    const { id } = await created();
    await h.db.admin.query(`UPDATE evidence.evidence_item SET upload_expires_at = '2020-01-01T00:00:00Z' WHERE id = $1`, [id]);
    expect(codeOf(await h.send('evidence.completeUpload', { evidence_id: id }))).toBe('UPLOAD_EXPIRED');
  });

  it('EVD-009: a repeated complete on a stored item returns its status and queues nothing new', async () => {
    const { id } = await created();
    await markStored(id);
    expect(synced(await h.send('evidence.completeUpload', { evidence_id: id }))).toEqual({ evidence_id: id, status: 'stored' });
    const outbox = await h.db.admin.query(`SELECT 1 FROM platform.outbox WHERE topic = 'evidence.upload_completed' AND payload->>'evidenceId' = $1`, [id]);
    expect(outbox.rowCount).toBe(0);
  });
});

describe('evidence download (presigned GET)', () => {
  const path = (id: string) => `/v1/evidence/${id}/download`;

  it('EVD-016: only a stored item is served; a pending one is 404', async () => {
    const { id } = await created();
    expect((await h.get(path(id), 'owner-a')).status).toBe(404);
    await markStored(id);
    expect((await h.get(path(id), 'owner-a')).status).toBe(200);
  });

  it('EVD-013: the GET URL is short-lived, returns the stored bytes, and the response is not cacheable', async () => {
    const { id, upload, bytes } = await created();
    await put(upload, bytes);
    await markStored(id);
    const res = await h.get(path(id), 'owner-a');
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = (await res.json()) as { url: string; expires_at: string; content_type: string };
    expect(new URL(body.url).searchParams.get('X-Amz-Expires')).toBe(String(evidenceLimits.getUrlSeconds));
    expect(body.content_type).toBe('image/jpeg');
    expect(JSON.stringify(body)).not.toContain(store.config.secretAccessKey);
    const object = await fetch(body.url);
    expect(object.headers.get('content-disposition')).toBe('inline');
    expect(Buffer.from(await object.arrayBuffer()).equals(bytes)).toBe(true);
    expect((await fetch(body.url.replace(`/${id}/`, `/${randomUUID()}/`))).status).toBeGreaterThanOrEqual(400);
  });

  it('EVD-013: another organization gets 404 for the same id; the same role in the right organization gets 200', async () => {
    const { id } = await created();
    await markStored(id);
    expect((await h.get(path(id), 'owner-b')).status).toBe(404);
    expect((await h.get(path(id), 'ops-a2')).status).toBe(200);
  });

  it('STD-TEST-26: no token is 401, a warehouse user without the assignment is 403', async () => {
    const { id } = await created();
    await markStored(id);
    expect((await h.get(path(id))).status).toBe(401);
    expect((await h.get(path(id), 'wh-a')).status).toBe(403);
  });
});

describe('evidence download, assigned scope', () => {
  const path = (id: string) => `/v1/evidence/${id}/download`;

  async function storedOn(link: { action?: string; asset?: string }): Promise<string> {
    const body = payload(link.asset ?? '', jpeg(300), { step: 'handover', ...(link.action === undefined ? {} : { action_id: link.action, asset_id: undefined }) });
    synced(await h.send('evidence.createUpload', body, { token: 'owner-a' }));
    await markStored(String(body['evidence_id']));
    return String(body['evidence_id']);
  }

  it('EVD-013: an assigned warehouse user gets 200 on an item linked to their action', async () => {
    const { actionId } = await newAssignedAction(h.db, orgA, userWarehouse);
    expect((await h.get(path(await storedOn({ action: actionId })), 'wh-a')).status).toBe(200);
  });

  it('STD-TEST-26: a warehouse user gets 403 on an item linked to someone else\'s action, and on one with only an asset link', async () => {
    const { actionId } = await newAssignedAction(h.db, orgA, userOps);
    expect((await h.get(path(await storedOn({ action: actionId })), 'wh-a')).status).toBe(403);
    expect((await h.get(path(await storedOn({ asset: await newAsset(h.db, orgA) })), 'wh-a')).status).toBe(403);
  });
});

describe('evidence routes under load limits', () => {
  it('STD-TEST-26: a rate-limited caller gets 429 on the download route', async () => {
    const limited = await createEvidenceHarness(store.config, { hit: () => Promise.resolve({ allowed: false, retryAfterSeconds: 7 }) });
    try {
      const res = await limited.get(`/v1/evidence/${randomUUID()}/download`, 'owner-a');
      expect(res.status).toBe(429);
    } finally {
      await limited.close();
    }
  });
});
