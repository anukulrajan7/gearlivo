import { describe, expect, it } from 'vitest';
import { RELAY_TOPICS, createNotificationPort, secretPayloadKeys } from '../src/notifications.ts';
import { noticeTopics } from '../src/notices/templates.ts';
import type { Mail } from '../src/ports.ts';

const orgId = '00000000-0000-4000-8000-0000000000a1';
const payload = { to: 'billing@acme.test', orgName: 'Lapto Rentals', customerName: 'Acme Infra Pvt Ltd', rentalRefInterim: 'R-1A2B3C4D', startOn: '2027-03-01', endOn: '2027-03-03', lineCount: 2 };

function capture() {
  const sent: Mail[] = [];
  return { sent, port: createNotificationPort({ send: (mail) => Promise.resolve(void sent.push(mail)) }) };
}

describe('GP-034 notice templates', () => {
  it('GP-034: the three notice topics are relayed and carry no secret payload key', () => {
    expect(RELAY_TOPICS).toEqual(expect.arrayContaining([...noticeTopics]));
    for (const topic of noticeTopics) expect(secretPayloadKeys[topic]).toBeUndefined();
  });

  it('GP-034: the three templates render fixed English text', async () => {
    const { sent, port } = capture();
    for (const [i, topic] of noticeTopics.entries()) {
      expect(await port.deliver({ orgId, id: `row-${String(i)}`, topic, payload, idempotencyKey: 'k' })).toBe('delivered');
    }
    expect(sent.map((m) => ({ ...m }))).toMatchInlineSnapshot(`
      [
        {
          "messageId": "outbox-row-0",
          "subject": "Lapto Rentals: rental R-1A2B3C4D is reserved",
          "text": "Lapto Rentals reserved 2 devices for Acme Infra Pvt Ltd.
      Rental: R-1A2B3C4D
      Period: 2027-03-01 to 2027-03-03

      This is a notice about your rental. Please do not reply to this email.",
          "to": "billing@acme.test",
        },
        {
          "messageId": "outbox-row-1",
          "subject": "Lapto Rentals: handover recorded for rental R-1A2B3C4D",
          "text": "Lapto Rentals recorded the handover of 2 devices to Acme Infra Pvt Ltd.
      Rental: R-1A2B3C4D
      Period: 2027-03-01 to 2027-03-03

      This is a notice about your rental. Please do not reply to this email.",
          "to": "billing@acme.test",
        },
        {
          "messageId": "outbox-row-2",
          "subject": "Lapto Rentals: return recorded for rental R-1A2B3C4D",
          "text": "Lapto Rentals recorded the return of 2 devices from Acme Infra Pvt Ltd.
      Rental: R-1A2B3C4D
      Period: 2027-03-01 to 2027-03-03

      This is a notice about your rental. Please do not reply to this email.",
          "to": "billing@acme.test",
        },
      ]
    `);
  });

  it('GP-034: a payload with a bad address or no line count throws and sends nothing', async () => {
    const { sent, port } = capture();
    await expect(port.deliver({ orgId, id: 'r', topic: noticeTopics[0], payload: { ...payload, to: 'nope' }, idempotencyKey: 'k' })).rejects.toThrow();
    await expect(port.deliver({ orgId, id: 'r', topic: noticeTopics[1], payload: { ...payload, lineCount: 0 }, idempotencyKey: 'k' })).rejects.toThrow();
    expect(sent).toHaveLength(0);
  });

  it('GP-034: a line break in orgName or customerName throws and sends nothing', async () => {
    const { sent, port } = capture();
    await expect(port.deliver({ orgId, id: 'r', topic: noticeTopics[0], payload: { ...payload, orgName: 'Lapto\r\nBcc: evil@x.test' }, idempotencyKey: 'k' })).rejects.toThrow();
    await expect(port.deliver({ orgId, id: 'r', topic: noticeTopics[0], payload: { ...payload, customerName: 'Acme\nInfra' }, idempotencyKey: 'k' })).rejects.toThrow();
    expect(sent).toHaveLength(0);
  });
});
