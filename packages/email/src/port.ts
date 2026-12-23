// Outbound only (NTF-021): there is no way to read or receive mail through this port.
export interface OutgoingEmail {
  readonly idempotencyKey: string;
  readonly from: string;
  readonly replyTo: string;
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
  readonly headers: Readonly<Record<string, string>>;
}

/** Holds codes and status only. No address, subject, body, link or key ever goes in, so it is safe to log. */
export type SendResult =
  | { readonly kind: 'accepted'; readonly providerMessageId: string }
  | {
      readonly kind: 'retryable';
      readonly reason: 'timeout' | 'network' | 'rate_limited' | 'provider_error';
      readonly status?: number;
      readonly code?: string;
      readonly retryAfterMs?: number;
    }
  | { readonly kind: 'permanent'; readonly reason: 'rejected' | 'invalid_message'; readonly status?: number; readonly code?: string };

export interface EmailSender {
  send(email: OutgoingEmail): Promise<SendResult>;
}
