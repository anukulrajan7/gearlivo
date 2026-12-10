export interface Logger {
  error(entry: Record<string, unknown>): void;
}

export const stderrLogger: Logger = {
  error(entry) {
    process.stderr.write(`${JSON.stringify({ level: 'error', ...entry, error: String(entry['error']) })}\n`);
  },
};
