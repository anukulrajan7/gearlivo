// The notice sender (notifications part D). Two short transactions with the provider call between them, so nothing is locked while it runs:
// claim (lease the job, check, record the attempt) and record (the outcome, then finish or reschedule).
//
// comms.send_job.tries counts sends started and fences a worker whose lease was taken over. What each try came to is kept as an append-only
// event whose provider_event_type starts with `send.`; `send.started` also carries a keyed fingerprint of the email, so a retry can tell
// whether the address or content changed. A started try with no refusal may have been accepted by the provider.
import { createHmac, hkdfSync } from 'node:crypto';
import type pg from 'pg';
import { orgNoticeCatalogue } from '@gearlivo/contracts';
import type { OrgNoticeType } from '@gearlivo/contracts';
import { MAX_SEND_RETRIES, isPastSendBy, noticeFactHolds, planResend, planSendRetry, preferenceSuppression } from '@gearlivo/domain';
import type { Clock } from '@gearlivo/domain';
import { composeNoticeEmail, renderNotice, secretFieldsOf } from '@gearlivo/email';
import type { EmailSender, OutgoingEmail, SendResult, SendingAddresses } from '@gearlivo/email';
import type { Logger } from '../logger.ts';
import { openSecret, sealSecret } from '../sealed-secret.ts';
import { readCurrentState, readOrganization, readPreferences, readPreviousAddress, readSenderIdentity, readVerifiedAddress } from './send-facts.ts';
import type { ContactRef } from './send-facts.ts';

export interface NoticeRef {
  readonly orgId: string;
  readonly noticeId: string;
}

export interface StopLinkInput {
  readonly orgId: string;
  readonly noticeId: string;
  readonly noticeType: OrgNoticeType;
  readonly contact: ContactRef;
}

export interface SenderDeps {
  readonly pool: pg.Pool;
  readonly logger: Logger;
  readonly clock: Clock;
  /** In [0, 1), for jitter. */
  readonly random: () => number;
  readonly email: EmailSender;
  readonly addresses: SendingAddresses;
  /** LINK_SEAL_KEY. */
  readonly sealKey: Buffer;
  /**
   * Part J. Called once per optional notice, inside the claim transaction and under the notice's organization, so what it writes commits with
   * the job. The URL is kept sealed on the job and reused by every retry. Absent: optional notices are not sent and stay due.
   */
  readonly stopLink?: ((client: pg.PoolClient, input: StopLinkInput) => Promise<string>) | undefined;
  /** How long a claimed job is hidden from other workers. Must be well above the provider timeout. */
  readonly leaseMs?: number;
  readonly backoffBaseMs?: number;
  readonly allowLocalhostLinks?: boolean;
}

export type SuppressReason = 'fact_changed' | 'recipient_inactive' | 'no_verified_contact' | 'opted_out' | 'email_disabled';
export type FailReason = 'expired_unsent' | 'provider_unavailable' | 'provider_rejected' | 'invalid_recipient';
export type RetryReason = Extract<SendResult, { kind: 'retryable' }>['reason'] | 'setup_rejected';
export type BlockedReason = 'no_reply_to' | 'no_display_name' | 'sender_setup' | 'template_not_ready' | 'secret_unreadable' | 'no_fact_check' | 'unsupported_recipient';

export type SendNoticeResult =
  | { readonly outcome: 'sent'; readonly attemptNo: number }
  | { readonly outcome: 'suppressed'; readonly reason: SuppressReason }
  | { readonly outcome: 'failed'; readonly reason: FailReason }
  | { readonly outcome: 'retry'; readonly reason: RetryReason; readonly nextTryAt: Date }
  /** Something of ours is not set up. Nothing was sent or recorded, and the notice is kept until its send-by time. */
  | { readonly outcome: 'blocked'; readonly reason: BlockedReason; readonly nextTryAt: Date }
  /** Nothing was changed: the job is still due. */
  | { readonly outcome: 'waiting'; readonly reason: 'no_stop_link' }
  /** `not_claimed`: finished, not due, or held by another worker. `lease_lost`: another worker took over while this one was sending. */
  | { readonly outcome: 'skipped'; readonly reason: 'not_claimed' | 'lease_lost' };

/** Carries ids and an error class only: a database or provider error can quote an address. */
export class NoticeSendError extends Error {
  override readonly name = 'NoticeSendError';
  readonly orgId: string;
  readonly noticeId: string;
  constructor(ref: NoticeRef, error: unknown) {
    super(`notice not processed: ${errorClass(error)}`);
    this.orgId = ref.orgId;
    this.noticeId = ref.noticeId;
  }
}

function errorClass(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown';
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' && /^[0-9A-Z_]{1,40}$/.test(code) ? `${error.name} ${code}` : error.name;
}

const DEFAULT_LEASE_MS = 2 * 60_000;
// Five retries at the shortest jitter then span 31 minutes, so a 30 minute outage loses nothing (NTT-020).
const DEFAULT_BACKOFF_BASE_MS = 2 * 60_000;
const BLOCKED_RETRY_MS = 15 * 60_000;
// The audit log needs an actor; NTF-043 names it `system`.
const SYSTEM_ACTOR = '00000000-0000-0000-0000-000000000000';
const LOCALE = 'en-IN';

interface JobRow {
  type: OrgNoticeType;
  event_id: string | null;
  recipient_kind: string;
  recipient_id: string;
  subject_id: string | null;
  rental_line_id: string | null;
  fields: Record<string, unknown>;
  send_by: Date;
  tries: number;
  sealed_secret: string | null;
}

interface Attempt {
  readonly id: string;
  readonly attemptNo: number;
  readonly createdAt: Date;
  readonly statuses: string[];
  readonly markers: string[];
}

interface Claimed {
  readonly email: OutgoingEmail;
  readonly type: OrgNoticeType;
  readonly attemptId: string;
  readonly attemptNo: number;
  readonly tries: number;
  readonly setupTries: number;
  readonly sendBy: Date;
}

async function inOrg<T>(pool: pg.Pool, orgId: string, work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.org_id', $1, true)`, [orgId]);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

async function readAttempts(client: pg.PoolClient, ref: NoticeRef): Promise<Attempt[]> {
  const { rows } = await client.query<{ id: string; attempt_no: number; created_at: Date; status: string | null; marker: string | null }>(
    `SELECT a.id, a.attempt_no, a.created_at, e.status, e.provider_event_type AS marker
       FROM comms.delivery_attempt a
       LEFT JOIN comms.delivery_event e ON e.org_id = a.org_id AND e.attempt_id = a.id
      WHERE a.org_id = $1 AND a.notice_id = $2
      ORDER BY a.attempt_no`,
    [ref.orgId, ref.noticeId],
  );
  const attempts = new Map<string, Attempt>();
  for (const row of rows) {
    const attempt = attempts.get(row.id) ?? { id: row.id, attemptNo: row.attempt_no, createdAt: row.created_at, statuses: [], markers: [] };
    if (row.status !== null) attempt.statuses.push(row.status);
    if (row.marker !== null) attempt.markers.push(row.marker);
    attempts.set(row.id, attempt);
  }
  return [...attempts.values()];
}

interface NewAttempt {
  readonly attemptNo: number;
  readonly now: Date;
  readonly address?: string;
  readonly templateVersion?: string;
  readonly replyTo?: string;
}

async function addAttempt(client: pg.PoolClient, ref: NoticeRef, attempt: NewAttempt): Promise<string> {
  const { rows } = await client.query<{ id: string }>(
    `INSERT INTO comms.delivery_attempt (org_id, notice_id, attempt_no, address, locale, template_version, reply_to, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [ref.orgId, ref.noticeId, attempt.attemptNo, attempt.address ?? null, LOCALE, attempt.templateVersion ?? null, attempt.replyTo ?? null, attempt.now],
  );
  return rows[0]?.id ?? '';
}

interface NewEvent {
  readonly status: 'queued' | 'sent' | 'failed' | 'suppressed';
  readonly reason?: SuppressReason | FailReason;
  readonly marker?: string;
  readonly providerMessageId?: string;
}

async function addEvent(client: pg.PoolClient, orgId: string, attemptId: string, now: Date, event: NewEvent): Promise<void> {
  await client.query(
    `INSERT INTO comms.delivery_event (org_id, attempt_id, status, reason, provider_event_type, provider_message_id, occurred_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [orgId, attemptId, event.status, event.reason ?? null, event.marker ?? null, event.providerMessageId ?? null, now],
  );
}

// NTF-020: a finished job holds no secret.
async function finishJob(client: pg.PoolClient, ref: NoticeRef, now: Date): Promise<void> {
  await client.query('UPDATE comms.send_job SET done_at = $3, sealed_secret = NULL WHERE org_id = $1 AND notice_id = $2 AND done_at IS NULL', [ref.orgId, ref.noticeId, now]);
}

async function reschedule(client: pg.PoolClient, ref: NoticeRef, nextTryAt: Date): Promise<void> {
  await client.query('UPDATE comms.send_job SET next_try_at = $3 WHERE org_id = $1 AND notice_id = $2', [ref.orgId, ref.noticeId, nextTryAt]);
}

type End = { readonly outcome: 'suppressed'; readonly reason: SuppressReason } | { readonly outcome: 'failed'; readonly reason: FailReason };

const isClosed = (attempt: Attempt): boolean => attempt.statuses.some((status) => status === 'failed' || status === 'suppressed' || status === 'bounced');

// NTF-036: a notice is never dropped silently. The result goes on the open attempt, or on a new one that holds no address.
async function endNotice(client: pg.PoolClient, ref: NoticeRef, now: Date, latest: Attempt | undefined, type: string, end: End): Promise<End> {
  const open = latest && !isClosed(latest) ? latest.id : await addAttempt(client, ref, { attemptNo: (latest?.attemptNo ?? 0) + 1, now });
  await addEvent(client, ref.orgId, open, now, { status: end.outcome, reason: end.reason });
  await finishJob(client, ref, now);
  if (end.outcome === 'suppressed') {
    // NTF-043
    await client.query(
      `INSERT INTO platform.audit_log (org_id, actor_id, action, reason, request_id, detail, occurred_at) VALUES ($1, $2, 'notice.suppressed', $3, $4, $5::jsonb, $6)`,
      [ref.orgId, SYSTEM_ACTOR, end.reason, ref.noticeId, JSON.stringify({ notice_id: ref.noticeId, notice_type: type }), now],
    );
  }
  return end;
}

function contentFingerprint(sealKey: Buffer, email: OutgoingEmail): string {
  const key = Buffer.from(hkdfSync('sha256', sealKey, Buffer.alloc(0), 'gearlivo:notice:content:v1', 32));
  const content = [email.to, email.from, email.replyTo, email.subject, email.html, email.text, email.headers];
  return createHmac('sha256', key).update(JSON.stringify(content)).digest('hex');
}

type Claim = { readonly result: SendNoticeResult; readonly type?: OrgNoticeType } | { readonly claimed: Claimed };

async function claim(deps: SenderDeps, client: pg.PoolClient, ref: NoticeRef): Promise<Claim> {
  const now = deps.clock.now();
  // The row lock makes two claims take turns, and the lease set below keeps the job hidden after COMMIT.
  const found = await client.query<JobRow>(
    `SELECT n.type, n.event_id, n.recipient_kind, n.recipient_id, n.subject_id, n.rental_line_id, n.fields, n.send_by, j.tries, j.sealed_secret
       FROM comms.send_job j JOIN comms.notice n ON n.org_id = j.org_id AND n.id = j.notice_id
      WHERE j.org_id = $1 AND j.notice_id = $2 AND j.done_at IS NULL AND j.next_try_at <= $3
        FOR UPDATE OF j SKIP LOCKED`,
    [ref.orgId, ref.noticeId, now],
  );
  const job = found.rows[0];
  if (!job) return { result: { outcome: 'skipped', reason: 'not_claimed' } };
  const { type } = job;
  const attempts = await readAttempts(client, ref);
  const latest = attempts.at(-1);

  const accepted = attempts.find((attempt) => attempt.statuses.includes('sent') || attempt.statuses.includes('delivered'));
  if (accepted) {
    await finishJob(client, ref, now);
    return { type, result: { outcome: 'sent', attemptNo: accepted.attemptNo } };
  }
  const end = async (outcome: End): Promise<Claim> => ({ type, result: await endNotice(client, ref, now, latest, type, outcome) });
  // The job's sealed value: a secret of the notice, or the stop link made for it.
  let sealed = job.sealed_secret;
  const blocked = async (reason: BlockedReason): Promise<Claim> => {
    const nextTryAt = new Date(Math.min(now.getTime() + BLOCKED_RETRY_MS, job.send_by.getTime()));
    // A link made on this pass is kept, so that a blocked notice does not ask for a new one every time.
    await client.query('UPDATE comms.send_job SET next_try_at = $3, sealed_secret = $4 WHERE org_id = $1 AND notice_id = $2', [ref.orgId, ref.noticeId, nextTryAt, sealed]);
    return { type, result: { outcome: 'blocked', reason, nextTryAt } };
  };

  if (isPastSendBy(now, job.send_by)) return end({ outcome: 'failed', reason: 'expired_unsent' });
  const organization = await readOrganization(client, ref.orgId);
  if (!organization) return blocked('sender_setup');

  const holds = noticeFactHolds(type, await readCurrentState(client, ref.orgId, { rentalId: job.subject_id, lineId: job.rental_line_id, claimedEndOn: job.fields['endDate'] }));
  if (holds === undefined) return blocked('no_fact_check');
  if (!holds) return end({ outcome: 'suppressed', reason: 'fact_changed' });

  if (job.recipient_kind !== 'billing_contact' && job.recipient_kind !== 'recipient') return blocked('unsupported_recipient');
  const contact: ContactRef = { kind: job.recipient_kind === 'recipient' ? 'recipient' : 'customer', id: job.recipient_id };
  const preferences = await readPreferences(client, ref.orgId, contact);
  if (!preferences?.active) return end({ outcome: 'suppressed', reason: 'recipient_inactive' });

  const previous = type === 'contact_changed';
  const to = previous ? await readPreviousAddress(client, ref.orgId, job.event_id) : await readVerifiedAddress(client, ref.orgId, contact, now);
  if (to === undefined) return end(previous ? { outcome: 'failed', reason: 'invalid_recipient' } : { outcome: 'suppressed', reason: 'no_verified_contact' });

  const { optOut } = orgNoticeCatalogue[type];
  const refused = preferenceSuppression({ type, optOutAllowed: optOut, emailEnabled: preferences.emailEnabled, optedOutTypes: preferences.optedOutTypes });
  if (refused !== undefined) return end({ outcome: 'suppressed', reason: refused });

  const setupTries = attempts.flatMap((attempt) => attempt.markers).filter((marker) => marker === 'send.setup').length;
  if (job.tries - setupTries > MAX_SEND_RETRIES) return end({ outcome: 'failed', reason: 'provider_unavailable' });

  const identity = await readSenderIdentity(client, ref.orgId, organization);
  if ('unusable' in identity) return blocked(identity.unusable);
  if (identity.dropped.length > 0) deps.logger.error({ orgId: ref.orgId, noticeId: ref.noticeId, fields: identity.dropped }, 'sender identity has invalid values: left out of the notice');

  const fields: Record<string, unknown> = { ...job.fields };
  let optOutUrl: string | undefined;
  try {
    for (const name of secretFieldsOf(type)) {
      if (sealed !== null) fields[name] = openSecret(deps.sealKey, name === 'link' ? 'url' : 'code', sealed);
    }
    if (optOut && sealed !== null) optOutUrl = openSecret(deps.sealKey, 'url', sealed);
  } catch {
    return blocked('secret_unreadable');
  }
  if (optOut && optOutUrl === undefined) {
    if (!deps.stopLink) return { type, result: { outcome: 'waiting', reason: 'no_stop_link' } };
    optOutUrl = await deps.stopLink(client, { orgId: ref.orgId, noticeId: ref.noticeId, noticeType: type, contact });
    sealed = sealSecret(deps.sealKey, 'url', optOutUrl);
  }

  const rendered = renderNotice({ type, locale: LOCALE, fields, sender: identity.sender, timeZone: organization.timezone, optOutUrl, allowLocalhostLinks: deps.allowLocalhostLinks });
  if (!rendered.ok) {
    const { code } = rendered.error;
    if (code === 'TEMPLATE_MISSING' || code === 'TEMPLATE_NOT_APPROVED') return blocked('template_not_ready');
    if (rendered.error.code === 'INVALID_FIELDS') {
      deps.logger.error({ orgId: ref.orgId, noticeId: ref.noticeId, fields: rendered.error.fields }, 'stored notice fields do not fit their type');
      return end({ outcome: 'failed', reason: 'provider_rejected' });
    }
    if (code === 'OPT_OUT_URL_INVALID') sealed = job.sealed_secret;
    return blocked('sender_setup');
  }

  const compose = (attemptNo: number) => composeNoticeEmail({ noticeId: ref.noticeId, attemptNo, to, sender: identity.sender, addresses: deps.addresses, notice: rendered.value });
  const open = latest && !isClosed(latest) ? latest : undefined;
  let attemptNo = open?.attemptNo ?? (latest?.attemptNo ?? 0) + 1;
  let composed = compose(attemptNo);
  if (!composed.ok) return composed.error.field === 'to' ? end({ outcome: 'failed', reason: 'invalid_recipient' }) : blocked('sender_setup');
  const fingerprint = contentFingerprint(deps.sealKey, composed.value);

  let attemptId = open?.id;
  if (open) {
    const started = open.markers.filter((marker) => marker.startsWith('send.started:'));
    const answered = open.markers.filter((marker) => marker === 'send.refused' || marker === 'send.setup');
    const plan = planResend({
      sameContent: started.every((marker) => marker === `send.started:${fingerprint}`),
      mayHaveBeenAccepted: started.length > answered.length,
      ageMs: now.getTime() - open.createdAt.getTime(),
    });
    if (plan === 'give_up') return end({ outcome: 'failed', reason: 'provider_unavailable' });
    if (plan === 'next_attempt') {
      await addEvent(client, ref.orgId, open.id, now, { status: 'failed', reason: 'provider_unavailable' });
      attemptId = undefined;
      attemptNo += 1;
      composed = compose(attemptNo);
      if (!composed.ok) return blocked('sender_setup');
    }
  }
  attemptId ??= await addAttempt(client, ref, { attemptNo, now, address: to, templateVersion: String(rendered.value.version), replyTo: identity.sender.replyTo });
  await addEvent(client, ref.orgId, attemptId, now, { status: 'queued', marker: `send.started:${fingerprint}` });
  const tries = job.tries + 1;
  await client.query('UPDATE comms.send_job SET tries = $3, next_try_at = $4, sealed_secret = $5 WHERE org_id = $1 AND notice_id = $2', [
    ref.orgId,
    ref.noticeId,
    tries,
    new Date(now.getTime() + (deps.leaseMs ?? DEFAULT_LEASE_MS)),
    sealed,
  ]);
  return { claimed: { email: composed.value, type, attemptId, attemptNo, tries, setupTries, sendBy: job.send_by } };
}

async function record(deps: SenderDeps, client: pg.PoolClient, ref: NoticeRef, claimed: Claimed, answer: SendResult): Promise<SendNoticeResult> {
  const now = deps.clock.now();
  const { attemptId, attemptNo, sendBy } = claimed;
  const { rows } = await client.query<{ tries: number; done_at: Date | null }>('SELECT tries, done_at FROM comms.send_job WHERE org_id = $1 AND notice_id = $2 FOR UPDATE', [ref.orgId, ref.noticeId]);
  const owned = rows[0]?.done_at === null && rows[0].tries === claimed.tries;
  const event = (fields: NewEvent) => addEvent(client, ref.orgId, attemptId, now, fields);

  // Acceptance is true whoever holds the lease now, so it is always recorded.
  if (answer.kind === 'accepted') {
    await event({ status: 'sent', providerMessageId: answer.providerMessageId });
    await finishJob(client, ref, now);
    return { outcome: 'sent', attemptNo };
  }

  // NTF-017: 401 and 403 are our own key or domain. Nothing is wrong with the address.
  const setup = answer.kind === 'permanent' && (answer.status === 401 || answer.status === 403);
  const refused = answer.kind === 'permanent' || answer.reason === 'rate_limited' || answer.reason === 'quota_exceeded';
  const marker = setup ? 'send.setup' : refused ? 'send.refused' : 'send.unknown';
  if (!owned) {
    await event({ status: 'queued', marker });
    return { outcome: 'skipped', reason: 'lease_lost' };
  }
  if (answer.kind === 'permanent' && !setup) {
    await event({ status: 'failed', reason: 'provider_rejected', marker });
    await finishJob(client, ref, now);
    return { outcome: 'failed', reason: 'provider_rejected' };
  }
  await event({ status: 'queued', marker });

  const setupTries = claimed.setupTries + (setup ? 1 : 0);
  const plan = planSendRetry({
    failedTries: setup ? Math.min(setupTries, MAX_SEND_RETRIES) : claimed.tries - setupTries,
    now,
    sendBy,
    baseMs: deps.backoffBaseMs ?? DEFAULT_BACKOFF_BASE_MS,
    random: deps.random(),
  });
  if (setup) {
    // Not burned before send-by: past it, the next claim records expired_unsent.
    const nextTryAt = plan.kind === 'retry' ? plan.at : sendBy;
    await reschedule(client, ref, nextTryAt);
    return { outcome: 'retry', reason: 'setup_rejected', nextTryAt };
  }
  const asked = answer.kind === 'retryable' && 'retryAfterMs' in answer ? (answer.retryAfterMs ?? 0) : 0;
  const nextTryAt = plan.kind === 'retry' ? new Date(Math.max(plan.at.getTime(), now.getTime() + asked)) : undefined;
  if (nextTryAt === undefined || isPastSendBy(nextTryAt, sendBy)) {
    const reason = plan.kind === 'give_up' ? plan.reason : 'expired_unsent';
    await event({ status: 'failed', reason });
    await finishJob(client, ref, now);
    return { outcome: 'failed', reason };
  }
  await reschedule(client, ref, nextTryAt);
  return { outcome: 'retry', reason: answer.kind === 'retryable' ? answer.reason : 'setup_rejected', nextTryAt };
}

function log(deps: SenderDeps, ref: NoticeRef, type: OrgNoticeType | undefined, result: SendNoticeResult, answer?: SendResult): void {
  if (result.outcome === 'skipped' && result.reason === 'not_claimed') return;
  const provider = answer && answer.kind !== 'accepted' ? { status: 'status' in answer ? answer.status : undefined, code: 'code' in answer ? answer.code : undefined } : {};
  const entry = { orgId: ref.orgId, noticeId: ref.noticeId, noticeType: type, ...result, ...provider };
  const alert = result.outcome === 'failed' || result.outcome === 'blocked' || (result.outcome === 'retry' && result.reason === 'setup_rejected');
  if (alert) deps.logger.error(entry, 'notice send');
  else deps.logger.info(entry, 'notice send');
}

/** Takes one due send job through its checks, the send and the recorded outcome. Safe to call again after any failure. */
export async function sendNotice(deps: SenderDeps, ref: NoticeRef): Promise<SendNoticeResult> {
  try {
    const first = await inOrg(deps.pool, ref.orgId, (client) => claim(deps, client, ref));
    if ('result' in first) {
      log(deps, ref, first.type, first.result);
      return first.result;
    }
    const { claimed } = first;
    // A sender that throws says nothing about what the provider did. The thrown value is dropped: it can carry the email.
    const answer = await deps.email.send(claimed.email).catch((): SendResult => ({ kind: 'retryable', reason: 'network' }));
    const result = await inOrg(deps.pool, ref.orgId, (client) => record(deps, client, ref, claimed, answer));
    log(deps, ref, claimed.type, result, answer);
    return result;
  } catch (error) {
    throw new NoticeSendError(ref, error);
  }
}

/** Due jobs of every organization, ids only: priority lane first, then in creation order (NTF-019, NTF-018). At most 500. */
export async function listDueSendJobs(pool: pg.Pool, limit = 500): Promise<NoticeRef[]> {
  const { rows } = await pool.query<{ ref_org_id: string; ref_id: string }>('SELECT ref_org_id, ref_id FROM comms.due_send_jobs($1)', [limit]);
  return rows.map((row) => ({ orgId: row.ref_org_id, noticeId: row.ref_id }));
}

/** One pass over the due jobs, one at a time and in order. A notice that throws is logged and passed over; `result` is undefined for it. */
export async function sendDueNotices(deps: SenderDeps, limit?: number): Promise<(NoticeRef & { readonly result: SendNoticeResult | undefined })[]> {
  const done: (NoticeRef & { readonly result: SendNoticeResult | undefined })[] = [];
  for (const ref of await listDueSendJobs(deps.pool, limit)) {
    const result = await sendNotice(deps, ref).catch((error: unknown) => {
      deps.logger.error({ orgId: ref.orgId, noticeId: ref.noticeId, failure: error instanceof Error ? error.message : 'unknown' }, 'notice send threw');
      return undefined;
    });
    done.push({ ...ref, result });
  }
  return done;
}
