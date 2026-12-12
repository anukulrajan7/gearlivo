import type { AuthState } from '../auth/session.ts';

export interface IndicatorInput {
  readonly connected: boolean;
  readonly syncing: boolean;
  readonly uploading: boolean;
  readonly queued: number;
  readonly rejected: number;
  readonly held: number;
  readonly authState: AuthState;
}

export type WebIndicatorState = 'synced' | 'syncing' | 'offline' | 'unsynced' | 'sync-paused';

export interface WebIndicator {
  readonly state: WebIndicatorState;
  readonly icon: string;
  readonly labelKey: string;
  readonly count?: number;
}

const web: Record<WebIndicatorState, { icon: string; labelKey: string }> = {
  synced: { icon: 'check', labelKey: 'shl.sync.synced' },
  syncing: { icon: 'refresh-cw', labelKey: 'shl.sync.syncing' },
  offline: { icon: 'cloud-off', labelKey: 'shl.sync.offline' },
  unsynced: { icon: 'upload', labelKey: 'shl.sync.unsynced' },
  'sync-paused': { icon: 'lock', labelKey: 'shl.sync.paused' },
};

// SHL-026 (web): exactly one state. Re-auth wins, then unsynced items, then offline, then syncing.
export function selectWebIndicator(input: IndicatorInput): WebIndicator {
  const count = input.queued + input.rejected + input.held;
  if (input.authState === 'reauth-required') return { state: 'sync-paused', ...web['sync-paused'] };
  if (count > 0) return { state: 'unsynced', ...web.unsynced, count };
  if (!input.connected) return { state: 'offline', ...web.offline };
  if (input.syncing || input.uploading) return { state: 'syncing', ...web.syncing };
  return { state: 'synced', ...web.synced };
}

export type MobilePillState = 'all-synced' | 'sending' | 'waiting' | 'not-accepted' | 'sign-in' | 'offline';

export interface MobilePill {
  readonly state: MobilePillState;
  readonly icon: string;
  readonly labelKey: string;
  readonly count?: number;
  readonly opens: 'waiting-to-send';
}

const mobile: Record<MobilePillState, { icon: string; labelKey: string }> = {
  'all-synced': { icon: 'check', labelKey: 'shl.pill.allSynced' },
  sending: { icon: 'upload', labelKey: 'shl.pill.sending' },
  waiting: { icon: 'clock', labelKey: 'shl.pill.waiting' },
  'not-accepted': { icon: 'circle-alert', labelKey: 'shl.pill.notAccepted' },
  'sign-in': { icon: 'lock', labelKey: 'shl.pill.signIn' },
  offline: { icon: 'cloud-off', labelKey: 'shl.pill.offline' },
};

// SHL-026 (mobile): "N not accepted" wins, then Sign in to send, then Sending or N waiting, then Offline with nothing waiting.
export function selectMobilePill(input: IndicatorInput): MobilePill {
  const waiting = input.queued + input.held;
  const opens = 'waiting-to-send' as const;
  if (input.rejected > 0) return { state: 'not-accepted', ...mobile['not-accepted'], count: input.rejected, opens };
  if (input.authState === 'reauth-required') return { state: 'sign-in', ...mobile['sign-in'], opens };
  if (waiting > 0) {
    const state = input.connected && input.uploading ? 'sending' : 'waiting';
    return { state, ...mobile[state], count: waiting, opens };
  }
  if (!input.connected) return { state: 'offline', ...mobile.offline, opens };
  return { state: 'all-synced', ...mobile['all-synced'], opens };
}
