import { urls } from './config.ts';

interface MessageSummary {
  readonly ID: string;
  readonly Created: string;
}

interface MessageDetail {
  readonly Text: string;
}

export function extractCode(text: string): string | undefined {
  return /sign-in code is (\d{6})\b/.exec(text)?.[1];
}

export function extractVerificationCode(text: string): string | undefined {
  return /Your code is (\d{6})\b/.exec(text)?.[1];
}

export function extractLink(text: string): string | undefined {
  return /open this link: (\S+)/.exec(text)?.[1];
}

async function json<T>(path: string): Promise<T> {
  const response = await fetch(`${urls.mailpit}${path}`);
  if (!response.ok) throw new Error(`Mailpit answered ${String(response.status)} for ${path}`);
  return (await response.json()) as T;
}

async function textsFor(address: string): Promise<string[]> {
  const found = await json<{ messages: MessageSummary[] }>(`/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}&limit=50`);
  const ordered = [...found.messages].sort((a, b) => Date.parse(b.Created) - Date.parse(a.Created));
  const details = await Promise.all(ordered.map((message) => json<MessageDetail>(`/api/v1/message/${message.ID}`)));
  return details.map((detail) => detail.Text);
}

// Other mail to the same address (an invite relayed by the worker) may arrive before or after the code, so only sign-in emails are looked at.
async function signInTextsFor(address: string): Promise<string[]> {
  return (await textsFor(address)).filter((text) => extractCode(text) !== undefined);
}

// Polls until `seen + 1` sign-in emails exist for the address, then returns the newest one's code and link.
export async function nextSignInEmail(address: string, seen = 0, timeoutMs = 20_000): Promise<{ code: string; link: string }> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const texts = await signInTextsFor(address);
    const newest = texts[0];
    const code = newest === undefined ? undefined : extractCode(newest);
    const link = newest === undefined ? undefined : extractLink(newest);
    if (texts.length > seen && code !== undefined && link !== undefined) return { code, link };
    if (Date.now() > deadline) throw new Error(`No sign-in email for ${address} within ${String(timeoutMs)} ms`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

export async function countSignInEmails(address: string): Promise<number> {
  return (await signInTextsFor(address)).length;
}

// --- link (S2-T19) ---
// Polls until an email to the address has a text the matcher accepts, and returns what the matcher found. `skip` ignores that many matching emails (the oldest ones).
export async function waitForEmailMatch<T>(address: string, match: (text: string) => T | undefined, options: { readonly skip?: number; readonly timeoutMs?: number } = {}): Promise<T> {
  const deadline = Date.now() + (options.timeoutMs ?? 30_000);
  for (;;) {
    const found = (await textsFor(address)).flatMap((text) => {
      const value = match(text);
      return value === undefined ? [] : [value];
    });
    const newest = found[0];
    if (found.length > (options.skip ?? 0) && newest !== undefined) return newest;
    if (Date.now() > deadline) throw new Error(`No matching email for ${address} within ${String(options.timeoutMs ?? 30_000)} ms`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

export const linkCodeIn = (text: string): string | undefined => /Your code is (\d{6})\b/.exec(text)?.[1];
export const linkUrlIn = (text: string): string | undefined => /Open it here: (\S+)/.exec(text)?.[1];

// CUR-016: the worker relays `contact.verification.email` to Mailpit and then strips the code from the outbox row, so the code is read from the mail, never from the table.
export async function verificationCodeFor(address: string, seen = 0, timeoutMs = 30_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const texts = (await textsFor(address)).filter((text) => extractVerificationCode(text) !== undefined);
    const code = texts.length > seen && texts[0] !== undefined ? extractVerificationCode(texts[0]) : undefined;
    if (code !== undefined) return code;
    if (Date.now() > deadline) throw new Error(`No verification email for ${address} within ${String(timeoutMs)} ms`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

// S2-T20: a recipient whose contact was verified by email has a code mail already when the link's code mail arrives, so the proof counts first and waits for one more.
export async function countEmailsMatching(address: string, match: (text: string) => unknown): Promise<number> {
  return (await textsFor(address)).filter((text) => match(text) !== undefined).length;
}

export const inviteUrlIn = (text: string): string | undefined => /Open this link to accept: (\S+)/.exec(text)?.[1];

// The worker relays the invite email and then strips the link from the outbox row, so the link is read from the mail, as the invited person does.
export async function inviteUrlFor(address: string): Promise<string> {
  return waitForEmailMatch(address, inviteUrlIn);
}
