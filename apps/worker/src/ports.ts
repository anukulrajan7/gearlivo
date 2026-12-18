export interface OutboxMessage {
  orgId: string;
  id: string;
  topic: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
}

export type DeliveryResult = 'delivered' | 'ignored';

// The relay knows only this port. A topic with no consumer yet returns 'ignored' and the row is left pending (CMD-009, ADR-0010). The worker polls only RELAY_TOPICS, so this is a safety net.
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
