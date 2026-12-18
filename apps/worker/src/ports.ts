export interface OutboxMessage {
  orgId: string;
  id: string;
  topic: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
}

export type DeliveryResult = 'delivered' | 'ignored';

// The relay knows only this port. A topic with no consumer yet returns 'ignored' and is still marked published (nothing is waiting for it).
export interface NotificationPort {
  deliver(message: OutboxMessage): Promise<DeliveryResult>;
}

export interface Mail {
  to: string;
  subject: string;
  text: string;
  // Stable per outbox row, sent as the Message-ID so a duplicate after a crash between send and commit can be spotted and dropped by the provider or the inbox.
  messageId: string;
}

export interface EmailPort {
  send(mail: Mail): Promise<void>;
}
