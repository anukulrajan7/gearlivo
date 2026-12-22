import { z } from 'zod';
import { contractRenderTopic } from './contract/render.ts';
import { invoiceRenderTopic } from './invoice/render.ts';
import { isNoticeTopic, noticeTopics, renderNotice } from './notices/templates.ts';
import { openSecret } from './sealed-secret.ts';
import type { DeliveryResult, EmailPort, NotificationPort, OutboxMessage } from './ports.ts';

const memberInviteSchema = z.object({
  to: z.email(),
  orgName: z.string().min(1).optional(),
  inviterName: z.string().min(1).nullish(),
  role: z.string().min(1),
  inviteUrl: z.url(),
});

// --- customers (S2-T1) ---
const contactVerificationSchema = z.object({
  to: z.email(),
  code: z.string().regex(/^\d{6}$/),
  purpose: z.enum(['first', 'change']),
  orgName: z.string().min(1).nullish(),
});

const contactChangedSchema = z.object({
  to: z.email(),
  customerName: z.string().min(1),
  changedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});
const linkIssuedSchema = z.object({
  to: z.email(),
  orgName: z.string().min(1),
  purpose: z.string().min(1),
  timezone: z.string().min(1),
  expiresAt: z.iso.datetime(),
  sealedUrl: z.string().min(1),
});

const linkOtpSchema = z.object({
  to: z.email(),
  orgName: z.string().min(1),
  sealedCode: z.string().min(1),
});

// Fixed wording for the purposes a link can have (LNK-009: a fixed template, no free-text field).
const linkPurposeTitles: Readonly<Record<string, string>> = {
  handover_ack: 'your device handover',
  recipient_device_page: 'your devices',
  issue_report: 'your problem report',
  extension_request: 'your extension request',
  vendor_assignment: 'your assignment',
  vendor_upload: 'your upload',
  preference_opt_out: 'your email preferences',
};

// Payload keys that carry a secret. The relay removes them from the row once the mail is handed over (LNK-009 style), so an
// outbox row never keeps a live token longer than it has to. The row itself stays for the audit trail.
export const secretPayloadKeys: Readonly<Record<string, readonly string[]>> = {
  'member.invite.email': ['inviteUrl'],
  // --- customers (S2-T1) ---
  'contact.verification.email': ['code'],
  'link.issued.email': ['sealedUrl'],
  'link.otp.email': ['sealedCode'],
};

// The only topics the relay polls (CMD-009, ADR-0010). A topic with no consumer is never polled, so it stays pending until its consumer ships.
// Add a topic here in the same change as its template below.
export const LINK_TOPICS: readonly string[] = ['link.issued.email', 'link.otp.email'];

export const RELAY_TOPICS: readonly string[] = [
  'member.invite.email',
  // --- customers (S2-T1) ---
  'contact.verification.email',
  'contact.changed.email',
  // --- secure-links (S2-T3) ---
  ...LINK_TOPICS,
  // --- notices (S2-T11) ---
  ...noticeTopics,
  // --- contract PDF (S2-T10): consumed by the contract-render queue; only polled while the worker has storage and a renderer (see startWorker) ---
  contractRenderTopic,
  // --- draft invoice PDF (S3-T2): same conditions as the contract PDF ---
  invoiceRenderTopic,
];

export function isEmailTopic(topic: string): boolean {
  return topic.endsWith('.email');
}

export interface NotificationOptions {
  /** LINK_SEAL_KEY, decoded. Without it the link topics are not polled (see startWorker) and a link row that arrives anyway fails loudly. */
  linkSealKey?: Buffer | undefined;
}

function expiryText(expiresAt: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone }).format(new Date(expiresAt));
}

export function createNotificationPort(email: EmailPort, options: NotificationOptions = {}): NotificationPort {
  const sealKey = (): Buffer => {
    if (!options.linkSealKey) throw new Error('LINK_SEAL_KEY is not configured: cannot open a sealed link payload');
    return options.linkSealKey;
  };
  return {
    deliver: async (message: OutboxMessage): Promise<DeliveryResult> => {
      if (!isEmailTopic(message.topic)) return 'ignored';
      if (isNoticeTopic(message.topic)) {
        await email.send(renderNotice(message.topic, message.payload, message.id));
        return 'delivered';
      }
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
        // --- customers (S2-T1) ---
        case 'contact.verification.email': {
          const verification = contactVerificationSchema.parse(message.payload);
          const org = verification.orgName ?? 'your organization';
          const reason = verification.purpose === 'first' ? `${org} added this email as a contact on Gearlivo.` : `${org} asked to change a contact to this email on Gearlivo.`;
          await email.send({
            to: verification.to,
            subject: 'Your Gearlivo verification code',
            text: [reason, '', `Your code is ${verification.code}. It works for 10 minutes and only once.`, 'If you did not expect this, ignore this email.'].join('\n'),
            messageId: `outbox-${message.id}`,
          });
          return 'delivered';
        }
        case 'contact.changed.email': {
          const changed = contactChangedSchema.parse(message.payload);
          await email.send({
            to: changed.to,
            subject: 'A contact was changed on Gearlivo',
            text: [`The contact for ${changed.customerName} was changed on ${changed.changedOn}.`, '', 'This notice is sent to the previous address and cannot be turned off.'].join('\n'),
            messageId: `outbox-${message.id}`,
          });
          return 'delivered';
        }
        case 'link.issued.email': {
          const issued = linkIssuedSchema.parse(message.payload);
          const purpose = linkPurposeTitles[issued.purpose] ?? 'your request';
          const url = openSecret(sealKey(), 'url', issued.sealedUrl);
          await email.send({
            to: issued.to,
            subject: `${issued.orgName}: your link for ${purpose}`,
            text: [`${issued.orgName} sent you a secure link for ${purpose}.`, '', `Open it here: ${url}`, '', `The link works until ${expiryText(issued.expiresAt, issued.timezone)}.`, 'If you did not expect this email, ignore it.'].join('\n'),
            messageId: `outbox-${message.id}`,
          });
          return 'delivered';
        }
        case 'link.otp.email': {
          const otp = linkOtpSchema.parse(message.payload);
          const code = openSecret(sealKey(), 'code', otp.sealedCode);
          await email.send({
            to: otp.to,
            subject: `Your code for ${otp.orgName}`,
            text: `Your code is ${code}. It works for 10 minutes. If you did not ask for it, ignore this email.`,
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
