import { describe, expect, it } from 'vitest';
import { RELAY_TOPICS, createNotificationPort, secretPayloadKeys } from '../src/notifications.ts';
import type { Mail } from '../src/ports.ts';

const orgId = '00000000-0000-4000-8000-0000000000a1';

function capture() {
  const sent: Mail[] = [];
  return { sent, port: createNotificationPort({ send: (mail) => Promise.resolve(void sent.push(mail)) }) };
}

describe('CUR-016 contact verification email', () => {
  it('CUT-017: the code mail goes to the one address with the code and ten-minute rule, and the code is a secret payload key the relay strips', async () => {
    const { sent, port } = capture();
    const result = await port.deliver({
      orgId,
      id: 'row-1',
      topic: 'contact.verification.email',
      payload: { to: 'rohan@acme.test', code: '042917', purpose: 'change', orgName: 'Lapto Rentals' },
      idempotencyKey: 'k',
    });
    expect(result).toBe('delivered');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: 'rohan@acme.test', messageId: 'outbox-row-1', subject: 'Your Gearlivo verification code' });
    expect(sent[0]?.text).toContain('042917');
    expect(sent[0]?.text).toContain('10 minutes');
    expect(sent[0]?.text).toContain('Lapto Rentals');
    expect(secretPayloadKeys['contact.verification.email']).toEqual(['code']);
    expect(RELAY_TOPICS).toEqual(expect.arrayContaining(['contact.verification.email', 'contact.changed.email']));
  });

  it('CUT-017: a payload with a malformed code or address throws, so the relay counts a failed attempt and sends nothing', async () => {
    const { sent, port } = capture();
    await expect(port.deliver({ orgId, id: 'r', topic: 'contact.verification.email', payload: { to: 'rohan@acme.test', code: '12', purpose: 'first' }, idempotencyKey: 'k' })).rejects.toThrow();
    await expect(port.deliver({ orgId, id: 'r', topic: 'contact.verification.email', payload: { to: 'nope', code: '123456', purpose: 'first' }, idempotencyKey: 'k' })).rejects.toThrow();
    expect(sent).toHaveLength(0);
  });
});

describe('CUR-022 contact changed email', () => {
  it('CUT-024: the notice names the customer and the date and holds nothing else', async () => {
    const { sent, port } = capture();
    await port.deliver({ orgId, id: 'row-2', topic: 'contact.changed.email', payload: { to: 'meera@acme.test', customerName: 'Acme Infra Pvt Ltd', changedOn: '2026-12-10' }, idempotencyKey: 'k' });
    expect(sent[0]).toMatchObject({ to: 'meera@acme.test', subject: 'A contact was changed on Gearlivo' });
    expect(sent[0]?.text).toContain('Acme Infra Pvt Ltd');
    expect(sent[0]?.text).toContain('2026-12-10');
    expect(sent[0]?.text).not.toMatch(/@|\d{6}/);
  });
});
