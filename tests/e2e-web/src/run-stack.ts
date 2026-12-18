import { createServer } from 'node:http';
import { ports } from './config.ts';
import { startApi, startDataServices, startPowerSync, startWorker, stopStack } from './stack.ts';

// Started by Playwright's webServer (or by hand with `pnpm --filter @gearlivo/e2e-web-tests stack`). It answers on the ready port only
// when Postgres, Valkey, Mailpit, the API and PowerSync are all up, and tears down what it started when it is asked to stop.
const data = await startDataServices();
const api = await startApi();
const worker = await startWorker();
await startPowerSync();
const ready = createServer((_request, response) => {
  response.end('ready');
}).listen(ports.ready);

let closing = false;
function shutdown(): void {
  if (closing) return;
  closing = true;
  ready.close();
  api?.kill('SIGTERM');
  worker?.kill('SIGTERM');
  if (data.startedHere) stopStack();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
process.stdout.write('e2e stack ready\n');
