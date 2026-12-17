import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import pkg from './package.json' with { type: 'json' };

// optimizeDeps and worker format follow the PowerSync web docs: wa-sqlite and the SDK stay out of pre-bundling, workers are ES modules.
export default defineConfig({
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: true }), tailwindcss(), react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  server: { host: 'localhost', port: 5173, strictPort: true },
  optimizeDeps: { exclude: ['@journeyapps/wa-sqlite', '@powersync/web'], include: ['@powersync/web > js-logger'] },
  worker: { format: 'es' },
});
