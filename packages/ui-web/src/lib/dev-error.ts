export function reportDevError(message: string): void {
  if (process.env['NODE_ENV'] === 'production') return;
  // eslint-disable-next-line no-console -- DS-018, DS-027, DS-067: a misused composite reports itself and keeps rendering
  console.error(`[@gearlivo/ui-web] ${message}`);
}
