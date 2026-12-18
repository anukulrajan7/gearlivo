import { z } from 'zod';
import type { Mail } from '../ports.ts';

// GP-034, GP-OQ-14: fixed English wording, no free text, no money, no token. The i18n catalogue is not used.
export const noticeTopics = ['notice.reservation_confirmed.email', 'notice.handover_done.email', 'notice.return_received.email'] as const;
export type NoticeTopic = (typeof noticeTopics)[number];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const noticeSchema = z.object({
  to: z.email(),
  orgName: z.string().min(1),
  customerName: z.string().min(1),
  rentalRef: z.string().min(1),
  startOn: isoDate,
  endOn: isoDate,
  lineCount: z.number().int().min(1),
});

type Notice = z.infer<typeof noticeSchema>;

const devices = (count: number): string => (count === 1 ? '1 device' : `${String(count)} devices`);
const period = (n: Notice): string => `${n.startOn} to ${n.endOn}`;

const bodies: Readonly<Record<NoticeTopic, { subject: (n: Notice) => string; lines: (n: Notice) => string[] }>> = {
  'notice.reservation_confirmed.email': {
    subject: (n) => `${n.orgName}: rental ${n.rentalRef} is reserved`,
    lines: (n) => [`${n.orgName} reserved ${devices(n.lineCount)} for ${n.customerName}.`, `Rental: ${n.rentalRef}`, `Period: ${period(n)}`],
  },
  'notice.handover_done.email': {
    subject: (n) => `${n.orgName}: handover recorded for rental ${n.rentalRef}`,
    lines: (n) => [`${n.orgName} recorded the handover of ${devices(n.lineCount)} to ${n.customerName}.`, `Rental: ${n.rentalRef}`, `Period: ${period(n)}`],
  },
  'notice.return_received.email': {
    subject: (n) => `${n.orgName}: return recorded for rental ${n.rentalRef}`,
    lines: (n) => [`${n.orgName} recorded the return of ${devices(n.lineCount)} from ${n.customerName}.`, `Rental: ${n.rentalRef}`, `Period: ${period(n)}`],
  },
};

export function isNoticeTopic(topic: string): topic is NoticeTopic {
  return (noticeTopics as readonly string[]).includes(topic);
}

export function renderNotice(topic: NoticeTopic, payload: unknown, outboxId: string): Mail {
  const notice = noticeSchema.parse(payload);
  const body = bodies[topic];
  return {
    to: notice.to,
    subject: body.subject(notice),
    text: [...body.lines(notice), '', 'This is a notice about your rental. Please do not reply to this email.'].join('\n'),
    messageId: `outbox-${outboxId}`,
  };
}
