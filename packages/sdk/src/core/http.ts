export interface HttpRequest {
  readonly method: 'GET' | 'POST';
  readonly path: string;
  readonly body?: unknown;
  readonly bearer?: string | undefined;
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

export function createFetchTransport(options: FetchTransportOptions): HttpTransport {
  const doFetch = options.fetchFn;
  return {
    async send(request) {
      const headers: Record<string, string> = { accept: 'application/json, application/problem+json' };
      if (request.body !== undefined) headers['content-type'] = 'application/json';
      if (request.bearer) headers['authorization'] = `Bearer ${request.bearer}`;
      if (options.appVersion) headers['x-app-version'] = options.appVersion;
      try {
        const response = await doFetch(`${options.baseUrl}${request.path}`, {
          method: request.method,
          headers,
          ...(request.body === undefined ? {} : { body: JSON.stringify(request.body) }),
          ...(options.includeCredentials ? { credentials: 'include' as const } : {}),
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
      }
    },
  };
}
