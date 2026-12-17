const codePattern = /sign-in code is (\S+?)\./;

interface SearchResult {
  messages?: { ID: string }[];
}

// The sign-in code is read the way a person would: from the Mailpit inbox of the recipient.
export async function readSignInCode(mailpitUrl: string, email: string, timeoutMs = 15_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const search = (await (await fetch(`${mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json()) as SearchResult;
    const id = search.messages?.[0]?.ID;
    if (id) {
      const message = (await (await fetch(`${mailpitUrl}/api/v1/message/${id}`)).json()) as { Text?: string };
      const code = codePattern.exec(message.Text ?? '')?.[1];
      if (code) return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`No sign-in email arrived for ${email}`);
}
