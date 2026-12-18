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

// Payloads and addresses are never logged (STD-API-40): the relay logs ids, topics and counts only. Redaction is a second line of defence.
export const redactPaths = ['password', 'token', 'payload', 'to', 'inviteUrl', '*.password', '*.token', '*.payload', '*.to', '*.inviteUrl'];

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
