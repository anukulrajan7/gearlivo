import { connect } from 'node:net';
import type { EmailPort, SignInEmail } from '../ports.ts';

export interface MailpitEmailOptions {
  host: string;
  port: number;
  from: string;
  timeoutMs?: number;
}

const crlf = '\r\n';

function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

const unsafeRecipient = /[\s<>]/;

function assertSafeRecipient(address: string): void {
  if (address === '' || unsafeRecipient.test(address)) throw new Error('Mailpit refused an unsafe recipient address');
}

function compose(options: MailpitEmailOptions, email: SignInEmail): string {
  const body = [
    `Your Gearlivo sign-in code is ${email.code}.`,
    '',
    `Or open this link: ${email.link}`,
    '',
    `Both stop working at ${email.expiresAt.toISOString()}.`,
  ].join(crlf);
  const headers = [
    `From: ${oneLine(options.from)}`,
    `To: ${oneLine(email.to)}`,
    'Subject: Your Gearlivo sign-in code',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
  ].join(crlf);
  const stuffed = `${headers}${crlf}${crlf}${body}`.replace(/(^|\r\n)\./g, '$1..');
  return `${stuffed}${crlf}.${crlf}`;
}

// Plain SMTP with no TLS and no auth, to a local Mailpit only. Dev and e2e: env.ts refuses MAIL_SINK=mailpit in production, and a real sender replaces this.
export function createMailpitEmail(options: MailpitEmailOptions): EmailPort {
  return {
    sendSignInEmail: (email) =>
      new Promise<void>((resolve, reject) => {
        try {
          assertSafeRecipient(email.to);
        } catch (error) {
          reject(error instanceof Error ? error : new Error('Mailpit refused an unsafe recipient address'));
          return;
        }
        const socket = connect({ host: options.host, port: options.port });
        socket.setTimeout(options.timeoutMs ?? 5000, () => {
          socket.destroy(new Error('Mailpit SMTP timed out'));
        });
        const steps = [
          { expect: 220, send: 'EHLO gearlivo.local', raw: false },
          { expect: 250, send: `MAIL FROM:<${oneLine(options.from)}>`, raw: false },
          { expect: 250, send: `RCPT TO:<${oneLine(email.to)}>`, raw: false },
          { expect: 250, send: 'DATA', raw: false },
          { expect: 354, send: compose(options, email), raw: true },
          { expect: 250, send: 'QUIT', raw: false },
        ];
        let step = 0;
        let buffer = '';
        socket.setEncoding('utf8');
        socket.on('error', reject);
        socket.on('close', () => {
          if (step >= steps.length) resolve();
          else reject(new Error('Mailpit SMTP closed early'));
        });
        socket.on('data', (chunk: string) => {
          buffer += chunk;
          let end = buffer.indexOf(crlf);
          while (end !== -1) {
            const line = buffer.slice(0, end);
            buffer = buffer.slice(end + 2);
            end = buffer.indexOf(crlf);
            if (/^\d{3}-/.test(line)) continue;
            const current = steps[step];
            if (!current) {
              socket.end();
              return;
            }
            if (Number(line.slice(0, 3)) !== current.expect) {
              socket.destroy(new Error(`Mailpit SMTP replied ${line.slice(0, 3)}`));
              return;
            }
            step += 1;
            socket.write(current.raw ? current.send : `${current.send}${crlf}`);
          }
        });
      }),
  };
}
