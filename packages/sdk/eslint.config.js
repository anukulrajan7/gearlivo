import { createConfig } from '@gearlivo/config/eslint';

const browserGlobals = ['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'indexedDB', 'fetch', 'location'];

export default [
  ...createConfig(import.meta.dirname),
  {
    files: ['src/core/**/*.{ts,tsx}', 'src/react/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...browserGlobals.map((name) => ({
          name,
          message: 'STD-SDK-01: core and react code is platform neutral. Browser APIs belong in src/web, native APIs in src/native; the network comes in through the injected transport.',
        })),
      ],
    },
  },
];
