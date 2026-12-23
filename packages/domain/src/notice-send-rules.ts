// Pure decisions of the notice sender (docs/specs/notifications). The caller reads the current state; nothing here reads a clock or a database.

/** What the database says now about the thing a notice is about, and what the notice claims. */
export interface NoticeCurrentState {
  readonly rentalStatus?: string | undefined;
  readonly lineStatus?: string | undefined;
  readonly lineEndOn?: string | undefined;
  readonly claimedEndOn?: string | undefined;
}

/** NTF-006, the "Still true if" column of Appendix A. Undefined: there is no check for this type yet, so it must not be sent. */
export function noticeFactHolds(type: string, current: NoticeCurrentState): boolean | undefined {
  const { rentalStatus, lineStatus, lineEndOn, claimedEndOn } = current;
  switch (type) {
    case 'rental_reserved':
      return rentalStatus !== undefined && rentalStatus !== 'cancelled';
    case 'handover_acknowledged':
      return lineStatus === 'out' || lineStatus === 'returned';
    case 'line_returned':
      return lineStatus === 'returned';
    case 'return_due_soon':
      return lineStatus === 'out' && lineEndOn !== undefined && lineEndOn === claimedEndOn;
    case 'return_overdue':
      return lineStatus === 'out';
    // A code is valid until its send-by time (NTF-019), and one that never arrived cannot have been used.
    case 'otp':
    case 'contact_changed':
      return true;
    default:
      return undefined;
  }
}

// The provider forgets an idempotency key after 24 hours. The hour is slack for clock differences and a slow request.
export const IDEMPOTENCY_SAFE_MS = 23 * 60 * 60 * 1000;

export interface ResendInput {
  /** Address and content are exactly what the open attempt first sent. */
  readonly sameContent: boolean;
  /** Some try of the open attempt got no clear refusal: a timeout, a 5xx, or a worker that died. */
  readonly mayHaveBeenAccepted: boolean;
  /** Since the attempt was made. */
  readonly ageMs: number;
}

export type ResendPlan = 'same_attempt' | 'next_attempt' | 'give_up';

/** At most once: when the earlier try may have been accepted, only the same key with the same content is safe, and only while the key is remembered. */
export function planResend({ sameContent, mayHaveBeenAccepted, ageMs }: ResendInput): ResendPlan {
  if (!mayHaveBeenAccepted) return sameContent ? 'same_attempt' : 'next_attempt';
  return sameContent && ageMs < IDEMPOTENCY_SAFE_MS ? 'same_attempt' : 'give_up';
}
