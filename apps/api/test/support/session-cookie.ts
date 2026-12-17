export const sessionCookieName = 'gearlivo_session';
export const webOrigin = 'https://app.example.test';

export function setCookieLine(res: Response): string | undefined {
  return res.headers.getSetCookie().find((line) => line.startsWith(`${sessionCookieName}=`));
}

export function cookieValue(res: Response): string | undefined {
  const line = setCookieLine(res);
  return line?.slice(sessionCookieName.length + 1).split(';')[0];
}

export async function sessionTokenFrom(res: Response): Promise<string> {
  const body = (await res.clone().json()) as { sessionToken?: string };
  if (body.sessionToken !== undefined) return body.sessionToken;
  const raw = cookieValue(res);
  if (raw === undefined) throw new Error('the response carries no session credential');
  return decodeURIComponent(raw);
}
