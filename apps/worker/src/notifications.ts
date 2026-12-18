import { z } from 'zod';
import type { DeliveryResult, EmailPort, NotificationPort, OutboxMessage } from './ports.ts';

const memberInviteSchema = z.object({
  to: z.email(),
  orgName: z.string().min(1).optional(),
  inviterName: z.string().min(1).nullish(),
  role: z.string().min(1),
  inviteUrl: z.url(),
});

// Payload keys that carry a secret. The relay removes them from the row once the mail is handed over (LNK-009 style), so an
// outbox row never keeps a live token longer than it has to. The row itself stays for the audit trail.
export const secretPayloadKeys: Readonly<Record<string, readonly string[]>> = {
  'member.invite.email': ['inviteUrl'],
};

// The only topics the relay polls (CMD-009, ADR-0010). A topic with no consumer is never polled, so it stays pending until its consumer ships.
// Add a topic here in the same change as its template below.
export const RELAY_TOPICS: readonly string[] = ['member.invite.email'];

export function isEmailTopic(topic: string): boolean {
  return topic.endsWith('.email');
}

export function createNotificationPort(email: EmailPort): NotificationPort {
  return {
    deliver: async (message: OutboxMessage): Promise<DeliveryResult> => {
      if (!isEmailTopic(message.topic)) return 'ignored';
      switch (message.topic) {
        case 'member.invite.email': {
          const invite = memberInviteSchema.parse(message.payload);
          const org = invite.orgName ?? 'your organization';
          const who = invite.inviterName ? `${invite.inviterName} invited you` : 'You were invited';
          await email.send({
            to: invite.to,
            subject: `You are invited to ${org} on Gearlivo`,
            text: [`${who} to join ${org} as ${invite.role}.`, '', `Open this link to accept: ${invite.inviteUrl}`].join('\n'),
            messageId: `outbox-${message.id}`,
          });
          return 'delivered';
        }
        default:
          throw new Error(`No email template for topic ${message.topic}`);
      }
    },
  };
}
