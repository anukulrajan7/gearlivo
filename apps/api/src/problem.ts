import type { ErrorHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { Logger } from './logger.ts';

export interface Problem {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: string;
  request_id: string;
}

const safeRequestId = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[A-Za-z0-9._-]{1,64})$/i;

const problemType = 'https://gearlivo.com/problems';

const knownStatuses: Readonly<Record<number, { code: string; title: string }>> = {
  400: { code: 'BAD_REQUEST', title: 'Bad request' },
  401: { code: 'UNAUTHENTICATED', title: 'Authentication required' },
  403: { code: 'FORBIDDEN', title: 'Forbidden' },
  404: { code: 'NOT_FOUND', title: 'Not found' },
  413: { code: 'PAYLOAD_TOO_LARGE', title: 'Payload too large' },
  429: { code: 'RATE_LIMITED', title: 'Too many requests' },
};

export function problemResponse(problem: Problem, headers?: Headers): Response {
  const merged = new Headers(headers);
  merged.set('content-type', 'application/problem+json');
  return new Response(JSON.stringify(problem), { status: problem.status, headers: merged });
}

export function resolveRequestId(incoming: string | undefined): string {
  return incoming !== undefined && safeRequestId.test(incoming) ? incoming : crypto.randomUUID();
}

export function createOnError(logger: Logger): ErrorHandler {
  return (error, c) => {
    const requestId = resolveRequestId(c.req.header('x-request-id'));
    const instance = new URL(c.req.url).pathname;

    if (error instanceof HTTPException && error.status in knownStatuses) {
      const known = knownStatuses[error.status];
      if (known) {
        const status = error.status;
        return problemResponse(
          { type: `${problemType}/${known.code.toLowerCase()}`, title: known.title, status, detail: known.title, instance, code: known.code, request_id: requestId },
          error.getResponse().headers,
        );
      }
    }

    logger.error({ request_id: requestId, instance, error });
    return problemResponse({
      type: `${problemType}/internal`,
      title: 'Internal error',
      status: 500,
      detail: 'Something went wrong on our side.',
      instance,
      code: 'INTERNAL',
      request_id: requestId,
    });
  };
}
