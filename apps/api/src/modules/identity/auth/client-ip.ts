import { isIP } from 'node:net';
import type { Context } from 'hono';

interface NodeBindings {
  incoming?: { socket?: { remoteAddress?: string } };
}

function socketAddress(c: Context): string | undefined {
  const address = (c.env as NodeBindings | undefined)?.incoming?.socket?.remoteAddress;
  return address !== undefined && isIP(address) !== 0 ? address : undefined;
}

/**
 * The address of the caller, for the rate limiter and the session row. `x-forwarded-for` is client-supplied, so it is read only
 * when `trustProxyHops` (the number of proxies we run in front of the API) is above 0, and then only the entry our own outermost
 * proxy appended: the right-most untrusted hop. With no trusted proxy the socket address is used, or nothing.
 */
export function resolveClientIp(c: Context, trustProxyHops: number): string | undefined {
  if (trustProxyHops <= 0) return socketAddress(c);
  const hops = (c.req.header('x-forwarded-for') ?? '').split(',').map((hop) => hop.trim());
  const candidate = hops.length >= trustProxyHops ? hops[hops.length - trustProxyHops] : undefined;
  return candidate !== undefined && isIP(candidate) !== 0 ? candidate : undefined;
}
