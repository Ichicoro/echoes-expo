const path = require('path');

const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativewind } = require('nativewind/metro');

// getSentryExpoConfig wraps getDefaultConfig and enables the debug-id
// annotations Sentry needs to match a crash's minified stack trace back
// to the source map uploaded for that build.
/** @type {import('expo/metro-config').MetroConfig} */
const config = getSentryExpoConfig(__dirname);

// Local Expo modules under modules/ are autolinked natively, but Metro still
// resolves JS by path — alias the bare specifier so app code can import it the
// same way it imports any other Expo module.
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  'expo-grammatical-gender': path.resolve(__dirname, 'modules/expo-grammatical-gender'),
  'expo-system-accent': path.resolve(__dirname, 'modules/expo-system-accent'),
  'expo-m3-refresh': path.resolve(__dirname, 'modules/expo-m3-refresh'),
  'expo-vertical-bar': path.resolve(__dirname, 'modules/expo-vertical-bar'),
};
config.watchFolders = [
  ...(config.watchFolders ?? []),
  path.resolve(__dirname, 'modules'),
];

module.exports = withNativewind(config, {
  inlineVariables: false,
  globalClassNamePolyfill: false,
});
