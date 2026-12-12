import { createServer } from 'node:net';
import type { Server } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { createMailpitEmail } from '../src/modules/identity/auth/adapters/mailpit-email.ts';

let server: Server | undefined;

afterEach(() => {
  server?.close();
  server = undefined;
});

// A minimal SMTP server that records what the adapter says.
function fakeSmtp(rejectRecipient = false): Promise<{ port: number; received: string[] }> {
  const received: string[] = [];
  return new Promise((resolve) => {
    server = createServer((socket) => {
      socket.setEncoding('utf8');
      socket.write('220 fake ready\r\n');
      let inData = false;
      let buffer = '';
      socket.on('data', (chunk: string) => {
        buffer += chunk;
        if (inData) {
          if (!buffer.endsWith('\r\n.\r\n')) return;
          received.push(buffer);
          buffer = '';
          inData = false;
          socket.write('250 queued\r\n');
          return;
        }
        for (const line of buffer.split('\r\n').filter((entry) => entry !== '')) {
          received.push(line);
          if (line.startsWith('EHLO')) socket.write('250-fake\r\n250 8BITMIME\r\n');
          else if (line.startsWith('RCPT') && rejectRecipient) socket.write('550 no\r\n');
          else if (line === 'DATA') {
            inData = true;
            socket.write('354 go\r\n');
          } else if (line === 'QUIT') socket.end('221 bye\r\n');
          else socket.write('250 ok\r\n');
        }
        buffer = '';
      });
    }).listen(0, '127.0.0.1', () => {
      const address = server?.address();
      resolve({ port: typeof address === 'object' && address ? address.port : 0, received });
    });
  });
}

const email = { to: 'user@example.com', code: '123456', link: 'https://app.example.test/auth/link?token=abc', expiresAt: new Date('2026-12-12T10:10:00.000Z') };

describe('WSP-001 Mailpit EmailPort (dev and e2e only)', () => {
  it('WSP-001: it sends the code and the link to the recipient over SMTP', async () => {
    const { port, received } = await fakeSmtp();
    await createMailpitEmail({ host: '127.0.0.1', port, from: 'no-reply@gearlivo.test' }).sendSignInEmail(email);
    const text = received.join('\n');
    expect(text).toContain('MAIL FROM:<no-reply@gearlivo.test>');
    expect(text).toContain('RCPT TO:<user@example.com>');
    expect(text).toContain('123456');
    expect(text).toContain('https://app.example.test/auth/link?token=abc');
  });

  it('WSP-001: a recipient with whitespace, angle brackets or a line break is rejected before any SMTP traffic', async () => {
    const { port, received } = await fakeSmtp();
    const adapter = createMailpitEmail({ host: '127.0.0.1', port, from: 'no-reply@gearlivo.test' });
    for (const to of ['a b@example.com', 'a@example.com>', '<a@example.com', 'a@example.com\r\nRCPT TO:<x@evil.test>', 'a@example.com\n', '']) {
      await expect(adapter.sendSignInEmail({ ...email, to })).rejects.toThrow(/recipient/i);
    }
    expect(received).toEqual([]);
  });

  it('WSP-001: a refused recipient rejects, so the caller sees the failure', async () => {
    const { port } = await fakeSmtp(true);
    await expect(createMailpitEmail({ host: '127.0.0.1', port, from: 'no-reply@gearlivo.test' }).sendSignInEmail(email)).rejects.toThrow(/550/);
  });

  it('WSP-001: a closed port rejects and does not hang', async () => {
    await expect(createMailpitEmail({ host: '127.0.0.1', port: 1, from: 'no-reply@gearlivo.test', timeoutMs: 500 }).sendSignInEmail(email)).rejects.toThrow();
  });
});
