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

// Polls until `seen + 1` messages exist for the address, then returns the newest sign-in email's code and link.
export async function nextSignInEmail(address: string, seen = 0, timeoutMs = 20_000): Promise<{ code: string; link: string }> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const texts = await textsFor(address);
    const newest = texts[0];
    const code = newest === undefined ? undefined : extractCode(newest);
    const link = newest === undefined ? undefined : extractLink(newest);
    if (texts.length > seen && code !== undefined && link !== undefined) return { code, link };
    if (Date.now() > deadline) throw new Error(`No sign-in email for ${address} within ${String(timeoutMs)} ms`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

export async function countEmails(address: string): Promise<number> {
  return (await textsFor(address)).length;
}
