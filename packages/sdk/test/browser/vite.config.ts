import { defineConfig } from 'vite';

// Test page only. Same Vite settings the PowerSync web docs ask for: keep wa-sqlite and the SDK out of dependency pre-bundling, ES-format workers.
export default defineConfig({
  root: import.meta.dirname,
  server: { port: 4173, strictPort: true, host: 'localhost' },
  optimizeDeps: { exclude: ['@journeyapps/wa-sqlite', '@powersync/web'], include: ['@powersync/web > js-logger'] },
  worker: { format: 'es' },
});
