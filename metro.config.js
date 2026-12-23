const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

config.resolver.assetExts.push('wasm');
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === 'tslib') {
    return { type: 'sourceFile', filePath: require.resolve('tslib/tslib.es6.mjs') };
  }
  if (platform === 'web' && moduleName === 'zustand/middleware') {
    return { type: 'sourceFile', filePath: require.resolve('zustand/middleware') };
  }
  // Project code gets a Text/TextInput with a default body font; node_modules keeps
  // the real react-native so library internals are untouched.
  if (moduleName === 'react-native' && !context.originModulePath.includes('node_modules')) {
    return { type: 'sourceFile', filePath: path.join(__dirname, 'shims', 'react-native.js') };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = withNativeWind(config, { input: './global.css' });
