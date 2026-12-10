import { createConfig, domainForbiddenImports, domainRules } from '@gearlivo/config/eslint';

const frameworkOnly = domainForbiddenImports.filter((entry) => !entry.group.includes('node:*'));

export default [
  ...createConfig(import.meta.dirname, { domain: true }),
  {
    // Only the hash test may use node:crypto, to compare the pure-JS SHA-256 with the reference.
    files: ['test/payload-hash.test.ts'],
    rules: { 'no-restricted-imports': [domainRules['no-restricted-imports'][0], { patterns: frameworkOnly }] },
  },
];
