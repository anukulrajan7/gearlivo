// Native modules have no JS implementation under Jest. Each one is replaced by the mock its own docs name.
require('react-native-gesture-handler/jestSetup');
require('@shopify/flash-list/jestSetup');

jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
// The official mock has no __esModule flag, so its default export is the whole object without this.
jest.mock('@gorhom/bottom-sheet', () => ({ __esModule: true, ...require('@gorhom/bottom-sheet/mock') }));

// Vision Camera is a Nitro module with no JS fallback. The default is "no camera"; scan-sheet.test.tsx
// replaces these with a controllable camera.
jest.mock('react-native-vision-camera', () => ({
  useCameraDevice: () => undefined,
  useCameraPermission: () => ({ hasPermission: false, status: 'denied', canRequestPermission: false, requestPermission: () => Promise.resolve(false) }),
}));
jest.mock('react-native-vision-camera-barcode-scanner', () => ({ CodeScanner: () => null }));
