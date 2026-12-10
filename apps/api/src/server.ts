import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { parseEnv } from './env.ts';

const env = parseEnv(process.env);
const app = createApp();

serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  process.stdout.write(`api listening on ${String(info.port)}\n`);
});
