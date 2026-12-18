import { connect } from 'node:net';
import type { EmailPort, Mail } from '../ports.ts';

export interface SmtpEmailOptions {
  host: string;
  port: number;
  from: string;
  timeoutMs?: number;
}

const crlf = '\r\n';
const unsafeAddress = /[\s<>]/;

function oneLine(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function compose(options: SmtpEmailOptions, mail: Mail): string {
  const headers = [
    `From: ${oneLine(options.from)}`,
    `To: ${oneLine(mail.to)}`,
    `Subject: ${oneLine(mail.subject)}`,
    `Message-ID: <${oneLine(mail.messageId)}@gearlivo.local>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
  ].join(crlf);
  const body = mail.text.replace(/\r?\n/g, crlf);
  const stuffed = `${headers}${crlf}${crlf}${body}`.replace(/(^|\r\n)\./g, '$1..');
  return `${stuffed}${crlf}.${crlf}`;
}

// Plain SMTP, no TLS, no auth, to a local Mailpit only (dev and e2e). env.ts refuses MAIL_SINK=mailpit in production.
// A real provider adapter (Resend, ADR-0010) replaces this behind the same EmailPort.
export function createSmtpEmail(options: SmtpEmailOptions): EmailPort {
  return {
    send: (mail) =>
      new Promise<void>((resolve, reject) => {
        if (mail.to === '' || unsafeAddress.test(mail.to)) {
          reject(new Error('SMTP refused an unsafe recipient address'));
          return;
        }
        const socket = connect({ host: options.host, port: options.port });
        socket.setTimeout(options.timeoutMs ?? 5000, () => {
          socket.destroy(new Error('SMTP timed out'));
        });
        const steps = [
          { expect: 220, send: 'EHLO gearlivo.local', raw: false },
          { expect: 250, send: `MAIL FROM:<${oneLine(options.from)}>`, raw: false },
          { expect: 250, send: `RCPT TO:<${oneLine(mail.to)}>`, raw: false },
          { expect: 250, send: 'DATA', raw: false },
          { expect: 354, send: compose(options, mail), raw: true },
          { expect: 250, send: 'QUIT', raw: false },
        ];
        let step = 0;
        let buffer = '';
        socket.setEncoding('utf8');
        socket.on('error', reject);
        socket.on('close', () => {
          if (step >= steps.length) resolve();
          else reject(new Error('SMTP closed early'));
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
              socket.destroy(new Error(`SMTP replied ${line.slice(0, 3)}`));
              return;
            }
            step += 1;
            socket.write(current.raw ? current.send : `${current.send}${crlf}`);
          }
        });
      }),
  };
}
