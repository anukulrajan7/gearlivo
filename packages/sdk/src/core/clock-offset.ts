import type { Clock } from '@gearlivo/domain';

export interface Age {
  readonly ageMs: number;
  readonly justNow: boolean;
}

export interface ClockOffset {
  observe(serverDateHeader: string | undefined): void;
  offsetMs(): number | undefined;
  ageOf(createdAt: string, offsetAtCreationMs: number | undefined): Age;
}

// CMD-038: offset = server time minus device time, measured from the `Date` header of any API response.
export function createClockOffset(clock: Clock): ClockOffset {
  let offset: number | undefined;
  return {
    observe(header) {
      if (!header) return;
      const server = Date.parse(header);
      if (Number.isNaN(server)) return;
      offset = server - clock.now().getTime();
    },
    offsetMs: () => offset,
    ageOf: (createdAt, offsetAtCreationMs) => ageFrom(createdAt, clock.now().getTime(), offset, offsetAtCreationMs),
  };
}

// Pure form, used by selectors. Never negative; an item from the future shows "Just now".
export function ageFrom(createdAt: string, nowMs: number, offsetNowMs: number | undefined, offsetAtCreationMs: number | undefined): Age {
  const created = Date.parse(createdAt);
  if (Number.isNaN(created)) return { ageMs: 0, justNow: true };
  const age = nowMs + (offsetNowMs ?? 0) - (created + (offsetAtCreationMs ?? offsetNowMs ?? 0));
  return age > 0 ? { ageMs: age, justNow: false } : { ageMs: 0, justNow: true };
}
