import pg from 'pg';
import { urls } from './config.ts';

async function withAdmin<T>(run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: urls.adminDatabase });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

// No sender relays invite emails yet (platform.outbox topic member.invite.email, NTF-016), so the "emailed link" is read from the row the command wrote.
export async function inviteUrlFor(email: string, timeoutMs = 10_000): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const found = await withAdmin((client) =>
      client.query<{ url: string }>(`SELECT payload->>'inviteUrl' AS url FROM platform.outbox WHERE topic = 'member.invite.email' AND payload->>'to' = $1 ORDER BY created_at DESC LIMIT 1`, [email]),
    );
    const url = found.rows[0]?.url;
    if (url !== undefined) return url;
    if (Date.now() > deadline) throw new Error(`No invite email row for ${email}`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

export async function expireInvite(email: string): Promise<void> {
  await withAdmin((client) => client.query(`UPDATE identity.invite SET expires_at = now() - interval '1 day' WHERE email = $1 AND accepted_at IS NULL AND revoked_at IS NULL`, [email]));
}
