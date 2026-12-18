import { canDo, canSeeEntry } from '@gearlivo/sdk';
import type { CanContext, PermissionKey } from '@gearlivo/sdk';
import type { AppContext } from './app-context.ts';
import { ForbiddenError } from './errors.ts';

// An open-redirect guard: only a path on this site may be the sign-in destination.
export function safeRedirect(target: string | undefined): string | undefined {
  return target !== undefined && target.startsWith('/') && !target.startsWith('//') ? target : undefined;
}

// SHL-018: the guard is UX only (ADR-0006); the server stays the authority. It reads the same can() as useCan().
export function requireCan(context: AppContext, permission: PermissionKey, canContext?: CanContext): void {
  if (!canDo(context.sdk.session.store.getSnapshot().role, permission, canContext)) throw new ForbiddenError();
}

// For a screen a scoped role also opens: the technician's `asset.read` is "assigned", so the replica holds only their assets and the screen is scoped by sync.
export function requireCanSee(context: AppContext, permission: PermissionKey): void {
  if (!canSeeEntry(context.sdk.session.store.getSnapshot().role, permission)) throw new ForbiddenError();
}
