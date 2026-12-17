// pnpm keeps packages under node_modules/.pnpm/<name>/node_modules/<name>, so the allow-list below
// matches both the flat and the pnpm layout. @rn-primitives ships JSX in dist, so it must be transformed.
const transformed = [
  '(jest-)?react-native',
  '@react-native(-community)?',
  '@rn-primitives',
  // @gearlivo/i18n is source TypeScript; its i18next and ICU dependencies ship ES modules.
  'i18next',
  'i18next-icu',
  'intl-messageformat',
  '@formatjs',
  '@gorhom',
  '@shopify/flash-list',
  'lucide-react-native',
  'react-native-reanimated',
  'react-native-worklets',
  'react-native-gesture-handler',
  'react-native-safe-area-context',
  'react-native-svg',
  'react-native-nitro-modules',
  'nitro-core',
  'react-native-nitro-image',
  'react-native-vision-camera',
  'react-native-vision-camera-barcode-scanner',
].join('|');

module.exports = {
  preset: '@react-native/jest-preset',
  setupFiles: ['<rootDir>/jest.setup.cjs'],
  // lucide-react-native resolves to its .mjs build, which the preset does not transform; its CommonJS build runs as is.
  moduleNameMapper: { '^lucide-react-native$': '<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js' },
  testMatch: ['<rootDir>/test/**/*.test.{ts,tsx}'],
  transformIgnorePatterns: [`/node_modules/(?!(\\.pnpm/[^/]+/node_modules/)?(${transformed})/)`],
};
