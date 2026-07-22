import type { ConfigContext, ExpoConfig } from 'expo/config';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const withAndroidIconBadge = require('./plugins/with-android-icon-badge');

// Dev is the default so `expo run:*` and local prebuilds work with no env var set.
// Production builds must opt in explicitly via APP_VARIANT=production (set in eas.json).
const IS_DEV = process.env.APP_VARIANT !== 'production';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  ios: {
    ...config.ios,
    // Hand-edited copy of app-icon.icon with a "DEV" ribbon layer added in Icon Composer.
    icon: IS_DEV ? './assets/app-icon-dev.icon' : config.ios?.icon,
    bundleIdentifier: IS_DEV ? 'sh.zelda.echoes.dev' : 'sh.zelda.echoes',
  },
  android: {
    ...config.android,
    package: IS_DEV ? 'sh.zelda.echoes.dev' : 'sh.zelda.echoes',
  },
  plugins: [
    ...(config.plugins ?? []),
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
