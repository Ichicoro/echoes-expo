import type { ConfigContext, ExpoConfig } from 'expo/config';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const withAndroidGradleProps = require('./plugins/with-android-gradle-props');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const withIosCustomSymbols = require('./plugins/with-ios-custom-symbols');

// Dev is the default so `expo run:*` and local prebuilds work with no env var set.
// Production builds must opt in explicitly via APP_VARIANT=production (set in eas.json).
const IS_DEV = process.env.APP_VARIANT !== 'production';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  name: IS_DEV && config.name ? `${config.name} (DEV)` : config.name || "Echoes",
  ios: {
    ...config.ios,
    // Hand-edited copy of app-icon.icon with a "DEV" ribbon layer added in Icon Composer.
    icon: IS_DEV ? './assets/app-icon-dev.icon' : config.ios?.icon,
    bundleIdentifier: IS_DEV ? 'sh.zelda.echoes.dev' : 'sh.zelda.echoes',
  },
  android: {
    ...config.android,
    package: IS_DEV ? 'sh.zelda.echoes.dev' : 'sh.zelda.echoes',
    // google-services.json is gitignored (contains Firebase project config) and
    // therefore isn't in the tree EAS Build snapshots. Locally it's just read
    // straight off disk; on EAS it's supplied via an uploaded secret file, whose
    // path EAS injects into this env var at build time.
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
  },
  plugins: [
    ...(config.plugins ?? []),
    withAndroidGradleProps,
    withIosCustomSymbols,
    ...(IS_DEV ? [
      ["expo-dev-client", {}]
    ] : []),
    // ...(IS_DEV
    //   ? [
    //       [
    //         withAndroidIconBadge,
    //         { badges: [{ text: 'DEV', type: 'ribbon', color: 'black' }] },
    //       ] as unknown as [string, Record<string, unknown>],
    //     ]
    //   : []),
  ],
});
