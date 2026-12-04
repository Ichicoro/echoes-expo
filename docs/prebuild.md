# Prebuilding for production

## Commands

```sh
bun run prebuild:prod        # both platforms
bun run prebuild:prod:ios    # iOS only
```

Both run `expo prebuild --clean` with `APP_VARIANT=production`. That variable is
what [app.config.ts](../app.config.ts) checks to switch from the dev variant to
production. With it set you get:

- bundle ID / package `sh.zelda.echoes` (not `sh.zelda.echoes.dev`)
- the normal app name and icon (no "(DEV)" suffix or dev ribbon)
- no `expo-dev-client` plugin

The `postprebuild:prod` / `postprebuild:prod:ios` hooks then run
[scripts/restore-ci-scripts.js](../scripts/restore-ci-scripts.js), which puts
back the Xcode Cloud CI scripts that `--clean` deletes.

## Things to watch

- **Plain `bun run prebuild` or `npx expo prebuild` gives you dev output.** Dev
  is the default, so you'll get the `.dev` bundle ID and the dev icon.
- **`ios/` is committed.** Check `git diff ios/` after prebuilding before you
  commit anything.
- **Android:** `android/` is gitignored, and `google-services.json` must be on
  disk locally. On EAS it comes from the `GOOGLE_SERVICES_JSON` secret file.

## EAS builds

The `production` profile in [eas.json](../eas.json) already sets
`APP_VARIANT=production`, so `eas build --profile production` picks up the
right config without a manual prebuild.

The exception is iOS: because `ios/` is committed, EAS builds that folder as it
is and doesn't regenerate it. Run `bun run prebuild:prod:ios` first whenever the
native config (app.json, app.config.ts, config plugins) has changed.