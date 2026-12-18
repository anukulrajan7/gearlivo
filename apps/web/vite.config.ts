import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import pkg from './package.json' with { type: 'json' };

// --- link (S2-T19) ---
// SHL-035: the recipient pages are their own entry (link.html), so the staff app, the SDK sync and the local database never load for a recipient.
// A host serves link.html for /l and /l/*; the dev server does the same here.
const linkEntry: Plugin = {
  name: 'gearlivo-link-entry',
  configureServer(server) {
    server.middlewares.use((request, _response, next) => {
      if (request.url !== undefined && /^\/l(\/|\?|$)/.test(request.url)) request.url = '/link.html';
      next();
    });
  },
};

// optimizeDeps and worker format follow the PowerSync web docs: wa-sqlite and the SDK stay out of pre-bundling, workers are ES modules.
export default defineConfig({
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: true }), tailwindcss(), react(), linkEntry],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { host: 'localhost', port: 5173, strictPort: true },
  optimizeDeps: { exclude: ['@journeyapps/wa-sqlite', '@powersync/web'], include: ['@powersync/web > js-logger'] },
  worker: { format: 'es' },
  build: { rolldownOptions: { input: { main: 'index.html', recipient: 'link.html' } } },
});
