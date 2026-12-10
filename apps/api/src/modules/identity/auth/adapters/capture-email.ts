import type { EmailPort, SignInEmail } from '../ports.ts';

export interface CaptureEmail extends EmailPort {
  readonly sent: readonly SignInEmail[];
  lastTo(address: string): SignInEmail;
}

export function createCaptureEmail(): CaptureEmail {
  const sent: SignInEmail[] = [];
  return {
    sent,
    sendSignInEmail(email) {
      sent.push(email);
      return Promise.resolve();
    },
    lastTo(address) {
      const found = sent.findLast((email) => email.to === address.toLowerCase());
      if (!found) throw new Error(`no email captured for ${address}`);
      return found;
    },
  };
}
