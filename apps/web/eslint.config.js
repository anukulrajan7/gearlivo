import { createConfig } from '@gearlivo/config/eslint';

// TanStack Router signals a redirect by throwing a Redirect object, which is not an Error.
const redirectIsThrowable = {
  files: ['src/routes/**/*.{ts,tsx}'],
  rules: { '@typescript-eslint/only-throw-error': ['error', { allow: [{ from: 'package', package: '@tanstack/router-core', name: 'Redirect' }] }] },
};

export default [...createConfig(import.meta.dirname, { layer: 'app' }), redirectIsThrowable];
