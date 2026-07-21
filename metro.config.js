const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativewind } = require('nativewind/metro');

// getSentryExpoConfig wraps getDefaultConfig and enables the debug-id
// annotations Sentry needs to match a crash's minified stack trace back
// to the source map uploaded for that build.
/** @type {import('expo/metro-config').MetroConfig} */
const config = getSentryExpoConfig(__dirname);

module.exports = withNativewind(config, {
  inlineVariables: false,
  globalClassNamePolyfill: false,
});
