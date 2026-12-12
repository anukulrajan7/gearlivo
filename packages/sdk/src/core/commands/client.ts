import { batchResponseSchema, commandRegistry, problemFor, problemSchema } from '@gearlivo/contracts';
import type { ErrorCode, PathKind, Problem } from '@gearlivo/contracts';
import type { Clock, IdGenerator } from '@gearlivo/domain';
import type { AppFlags } from '../app-flags.ts';
import type { SessionPort } from '../auth/session.ts';
import type { ClockOffset } from '../clock-offset.ts';
import type { HttpTransport } from '../http.ts';
import { resultProbeFor } from '../probes.ts';
import type { ProbeFor } from '../probes.ts';
import type { MutableStore } from '../store.ts';
import type { SyncAdapter } from '../sync-adapter.ts';
import { buildEnvelope, routeFor } from './envelope.ts';
import { awaitRows } from './queue.ts';
import type { StatusBook } from './status.ts';
import type { Uploader, } from './uploader.ts';
import { parseRetryAfter } from './uploader.ts';

export type SubmitOutcome =
  | { readonly kind: 'queued'; readonly commandId: string }
  | { readonly kind: 'committed'; readonly commandId: string }
  | { readonly kind: 'rejected'; readonly commandId: string; readonly problem: Problem }
  | { readonly kind: 'needs-connection' }
  | { readonly kind: 'not-signed-in' }
  | { readonly kind: 'unknown-type' }
  | { readonly kind: 'network-error'; readonly commandId: string }
  | { readonly kind: 'transient'; readonly commandId: string; readonly retryAfterMs: number | undefined }
  | { readonly kind: 'reauth'; readonly commandId: string }
  | { readonly kind: 'update-required'; readonly commandId: string };

export interface SubmitOptions {
  // Pass the id of the first attempt to retry the same user action (CMD-010).
  readonly commandId?: string;
}

export interface CommandClientDeps {
  readonly adapter: SyncAdapter;
  readonly http: HttpTransport;
  readonly session: SessionPort;
  readonly flags: MutableStore<AppFlags>;
  readonly statusBook: StatusBook;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly clockOffset: ClockOffset;
  readonly deviceId: string;
  readonly registry?: Readonly<Record<string, PathKind>>;
  readonly schemaVersions?: Readonly<Record<string, number>>;
  readonly uploader?: Pick<Uploader, 'kick'>;
  readonly probeFor?: ProbeFor;
}

export interface CommandClient {
  submit(type: string, payload: unknown, options?: SubmitOptions): Promise<SubmitOutcome>;
  canSubmit(type: string): { readonly ok: true } | { readonly ok: false; readonly reason: 'needs-connection' | 'unknown-type' };
  resume(): Promise<void>;
  idle(): Promise<void>;
}

function rejectionProblem(status: number, body: unknown): Problem {
  const parsed = problemSchema.safeParse(body);
  if (parsed.success) return parsed.data;
  const code: ErrorCode = status === 403 ? 'FORBIDDEN' : status === 413 ? 'PAYLOAD_TOO_LARGE' : status === 422 ? 'VALIDATION_FAILED' : 'BAD_REQUEST';
  return problemFor(code, { instance: '/v1/commands/batch', requestId: 'client' });
}

export function createCommandClient(deps: CommandClientDeps): CommandClient {
  const registry: Readonly<Record<string, PathKind>> = deps.registry ?? commandRegistry;
  const probeFor = deps.probeFor ?? resultProbeFor;
  const pending = new Set<Promise<void>>();

  function track(task: Promise<void>): void {
    const wrapped = task.finally(() => {
      pending.delete(wrapped);
    });
    pending.add(wrapped);
  }

  function waitForRows(commandId: string, type: string, result: Readonly<Record<string, unknown>>): void {
    const probe = probeFor(type, result);
    track(
      (probe ? awaitRows(deps.adapter, probe) : Promise.resolve()).then(() => {
        deps.statusBook.apply(commandId, { kind: 'rows-arrived' });
      }),
    );
  }

  async function sendOnline(path: string, envelope: unknown, commandId: string, type: string): Promise<SubmitOutcome> {
    let refreshed = false;
    for (;;) {
      const token = await deps.session.getAccessToken();
      if (token === undefined) {
        deps.statusBook.forget(commandId);
        return { kind: 'reauth', commandId };
      }
      const result = await deps.http.send({ method: 'POST', path, body: { commands: [envelope] }, bearer: token });
      if (result.kind === 'network-error') {
        deps.statusBook.forget(commandId);
        return { kind: 'network-error', commandId };
      }
      deps.clockOffset.observe(result.headers.date);
      const { status } = result;
      if (status === 401) {
        if (refreshed || !(await deps.session.refresh())) {
          deps.session.markReauthRequired();
          deps.statusBook.forget(commandId);
          return { kind: 'reauth', commandId };
        }
        refreshed = true;
        continue;
      }
      if (status === 426) {
        deps.flags.set({ ...deps.flags.getSnapshot(), updateRequired: true });
        deps.statusBook.forget(commandId);
        return { kind: 'update-required', commandId };
      }
      if (status === 429 || status >= 500) {
        deps.statusBook.forget(commandId);
        return { kind: 'transient', commandId, retryAfterMs: parseRetryAfter(result.headers.retryAfter, deps.clock.now()) };
      }
      let item: { status: 'synced'; result: Record<string, unknown> } | { status: 'rejected'; problem: Problem } | undefined;
      if (status === 200) {
        const parsed = batchResponseSchema.safeParse(result.body);
        const first = parsed.success ? parsed.data.results[0] : undefined;
        if (first) item = first.status === 'synced' ? { status: 'synced', result: first.result } : { status: 'rejected', problem: first.problem };
        else {
          deps.statusBook.forget(commandId);
          return { kind: 'transient', commandId, retryAfterMs: undefined };
        }
      } else {
        item = { status: 'rejected', problem: rejectionProblem(status, result.body) };
      }
      if (item.status === 'rejected') {
        if (item.problem.code === 'UNSUPPORTED_VERSION') {
          deps.flags.set({ ...deps.flags.getSnapshot(), updateRequired: true });
          deps.statusBook.forget(commandId);
          return { kind: 'update-required', commandId };
        }
        deps.statusBook.apply(commandId, { kind: 'rejected', problem: item.problem });
        return { kind: 'rejected', commandId, problem: item.problem };
      }
      deps.statusBook.apply(commandId, { kind: 'committed' });
      waitForRows(commandId, type, item.result);
      return { kind: 'committed', commandId };
    }
  }

  return {
    canSubmit(type) {
      const kind = registry[type];
      if (kind !== 'online-only' && kind !== 'offline-capable') return { ok: false, reason: 'unknown-type' };
      // CMD-005: an online-only command is disabled while offline; it is never queued.
      if (kind === 'online-only' && !deps.adapter.status().getSnapshot().connected) return { ok: false, reason: 'needs-connection' };
      return { ok: true };
    },
    async submit(type, payload, options = {}) {
      const allowed = this.canSubmit(type);
      if (!allowed.ok) return { kind: allowed.reason };
      const session = deps.session.store.getSnapshot();
      if (session.state === 'signed-out' || session.userId === undefined) return { kind: 'not-signed-in' };
      const kind = registry[type];
      // CMD-010: a new user action gets a new command_id; a retry passes the first one back.
      const commandId = options.commandId ?? deps.ids.next();
      const input = {
        commandId,
        orgId: session.orgId,
        actorId: session.userId,
        deviceId: deps.deviceId,
        type,
        schemaVersion: deps.schemaVersions?.[type] ?? 1,
        payload,
        createdAt: deps.clock.now(),
      };
      const envelope = buildEnvelope(input);
      if (kind === 'offline-capable') {
        await deps.adapter.enqueueCommand({
          commandId,
          orgId: session.orgId,
          actorId: session.userId,
          deviceId: deps.deviceId,
          type,
          schemaVersion: input.schemaVersion,
          payload,
          payloadHash: envelope.payload_hash,
          clientCreatedAt: envelope.client_created_at,
          createdOffsetMs: deps.clockOffset.offsetMs() ?? null,
        });
        deps.statusBook.begin(commandId, type, 'queued');
        deps.uploader?.kick();
        return { kind: 'queued', commandId };
      }
      deps.statusBook.begin(commandId, type, 'online');
      return sendOnline(routeFor(type), envelope, commandId, type);
    },
    async resume() {
      deps.statusBook.hydrate(await deps.adapter.queue.list());
    },
    async idle() {
      while (pending.size > 0) await Promise.all([...pending]);
    },
  };
}
