const path = require('node:path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

const repoRoot = path.resolve(__dirname, '../..');

/**
 * Metro configuration
 * https://reactnative.dev/docs/metro
 *
 * pnpm workspaces: node_modules holds symlinks into the root .pnpm store, and workspace
 * packages (packages/*) live outside this app folder. Metro has to watch them and resolve
 * from both node_modules folders.
 *
 * @type {import('@react-native/metro-config').MetroConfig}
 */
const config = {
  watchFolders: [repoRoot],
  resolver: {
    nodeModulesPaths: [path.resolve(__dirname, 'node_modules'), path.resolve(repoRoot, 'node_modules')],
    unstable_enableSymlinks: true,
    // One copy of react and react-native: shared packages must not bundle their own.
    extraNodeModules: {
      react: path.dirname(require.resolve('react/package.json')),
      'react-native': path.dirname(require.resolve('react-native/package.json')),
    },
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
