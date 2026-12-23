export interface HttpRequest {
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly body?: unknown;
  readonly bearer?: string | undefined;
  // Only the sync uploader sets this: nobody waits on a screen for it, and it retries under the same command ids.
  readonly noTimeout?: boolean;
}

export interface HttpHeaders {
  readonly retryAfter?: string | undefined;
  readonly date?: string | undefined;
}

export type HttpResult =
  | { readonly kind: 'response'; readonly status: number; readonly headers: HttpHeaders; readonly body: unknown }
  | { readonly kind: 'network-error' };

export interface HttpTransport {
  send(request: HttpRequest): Promise<HttpResult>;
}

export interface FetchTransportOptions {
  readonly baseUrl: string;
  readonly appVersion?: string;
  // Web sends the HttpOnly session cookie; native sends a bearer instead.
  readonly includeCredentials?: boolean;
  // The platform entry point passes its own fetch: core never reads the global.
  readonly fetchFn: typeof fetch;
}

// Long enough for a slow mobile network. It ends as network-error, never as a refusal: the server may have carried the request out (CMD-010).
export const requestTimeoutMs = 60_000;

export function createFetchTransport(options: FetchTransportOptions): HttpTransport {
  const doFetch = options.fetchFn;
  return {
    async send(request) {
      const headers: Record<string, string> = { accept: 'application/json, application/problem+json' };
      if (request.body !== undefined) headers['content-type'] = 'application/json';
      if (request.bearer) headers['authorization'] = `Bearer ${request.bearer}`;
      if (options.appVersion) headers['x-app-version'] = options.appVersion;
      // Not AbortSignal.timeout: this package also runs in React Native, and a controller with a timer works on every engine.
      const controller = request.noTimeout === true ? undefined : new AbortController();
      const timer = controller === undefined ? undefined : setTimeout(() => { controller.abort(); }, requestTimeoutMs);
      try {
        const response = await doFetch(`${options.baseUrl}${request.path}`, {
          method: request.method,
          headers,
          ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
          ...(options.includeCredentials ? { credentials: 'include' as const } : {}),
          ...(controller === undefined ? {} : { signal: controller.signal }),
        });
        const text = await response.text();
        let body: unknown;
        try {
          body = text ? JSON.parse(text) : undefined;
        } catch {
          body = undefined;
        }
        return {
          kind: 'response',
          status: response.status,
          headers: { retryAfter: response.headers.get('retry-after') ?? undefined, date: response.headers.get('date') ?? undefined },
          body,
        };
      } catch {
        return { kind: 'network-error' };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
