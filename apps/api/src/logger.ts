import pino from 'pino';
import type { DestinationStream } from 'pino';

export type LogEntry = Record<string, unknown>;

export interface Logger {
  info(entry: LogEntry, message?: string): void;
  warn(entry: LogEntry, message?: string): void;
  error(entry: LogEntry, message?: string): void;
}

export interface LoggerOptions {
  level?: string;
  destination?: DestinationStream;
}

// Explicit paths, fixed at init and never taken from user input (STD-API-40, STD-SEC-07).
export const redactPaths = [
  'password',
  'token',
  'authorization',
  'cookie',
  '*.password',
  '*.token',
  '*.authorization',
  '*.cookie',
  'headers.authorization',
  'headers.cookie',
  'req.headers.authorization',
  'req.headers.cookie',
  'headers["x-link-grant"]',
  'req.headers["x-link-grant"]',
  '*.grant',
  // OTP codes travel only inside a payload; a bare `code` is an error code and must stay readable (STD-API-20).
  'payload.code',
  '*.payload.code',
  'body.code',
  '*.body.code',
  '*.sealedUrl',
  '*.sealedCode',
  'grant',
  'sealedUrl',
  'sealedCode',
  'error.grant',
  'error.sealedUrl',
  'error.sealedCode',
  'err.grant',
  'err.sealedUrl',
  'err.sealedCode',
];

export function createLogger(options: LoggerOptions = {}): Logger {
  const base = pino(
    {
      level: options.level ?? process.env['LOG_LEVEL'] ?? (process.env['VITEST'] ? 'silent' : 'info'),
      redact: { paths: redactPaths, censor: '[Redacted]' },
      serializers: { error: pino.stdSerializers.err },
    },
    options.destination ?? pino.destination(2),
  );
  return {
    info: (entry, message) => {
      base.info(entry, message);
    },
    warn: (entry, message) => {
      base.warn(entry, message);
    },
    error: (entry, message) => {
      base.error(entry, message);
    },
  };
}
