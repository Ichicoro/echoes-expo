# Echoes

A shared-expense tracker for iOS, Android and web. Create a board for a
household, trip or group, invite people to it, log expenses together, and see
who owes what.

Built with Expo (React Router / expo-router), React Native, NativeWind and
TypeScript. This repo is the client; it talks to a separate backend over
`EXPO_PUBLIC_API_URL`.

## Requirements

- [Bun](https://bun.sh) — this project uses `bun.lock`. **Do not use npm or
  yarn**; they will produce a different dependency tree and a lockfile that
  conflicts with CI's `bun install --frozen-lockfile`.
- Node 26 (matching CI) for the tools Expo shells out to.
- Xcode for iOS, Android Studio for Android.

## Getting started

```bash
bun install
cp .env.example .env    # then point EXPO_PUBLIC_API_URL at your backend
bun start
```

From there, `i` opens the iOS simulator and `a` an Android emulator, or run
them directly:

```bash
bun run ios
bun run android
bun run web
```

Note that `bun start` uses a development build, not Expo Go — this app has
custom native modules (see [`modules/`](modules/)), so Expo Go cannot run it.
The first `bun run ios` / `bun run android` will build that dev client.

## Dev and production variants

The app builds in two configurations, selected by the `APP_VARIANT`
environment variable and resolved in [`app.config.ts`](app.config.ts):

| | Bundle ID | Name | When |
|---|---|---|---|
| dev (default) | `sh.zelda.echoes.dev` | Echoes (DEV) | any local run or prebuild |
| production | `sh.zelda.echoes` | Echoes | `APP_VARIANT=production`, set by `eas.json` |

Dev is the default deliberately, so `expo run:*` and local prebuilds never
produce a build that collides with a store install on the same device.

### A note on the committed `ios/` directory

Unlike most Expo projects, `ios/` **is** committed here, so that Xcode Cloud can
build it. It is committed **in dev configuration** so that a local
`bun run prebuild` never dirties the tree.

This means: after changing `app.json`, `app.config.ts` or any native plugin,
regenerate with `bun run prebuild:prod` — *not* plain `bun run prebuild`, which
writes the dev bundle ID and icon — and commit the diff. `android/` is not
committed and is generated on demand.

## Project layout

```
src/app/          screens and routing (expo-router, file-based)
src/components/   UI components
src/lib/          API client, helpers
src/store/        client state
src/i18n/         translations
modules/          local Expo native modules (Kotlin/Swift)
plugins/          local Expo config plugins
ios/              committed native project (dev configuration, see above)
```

## Credentials

Nothing secret is committed to this repository, and `.gitignore` is written to
keep it that way — with patterns rather than exact filenames, so a rotated key
is still caught. The build inputs that are *not* in the tree:

| File / variable | Used by | Supplied via |
|---|---|---|
| `.env` | local dev | copy from `.env.example` |
| `google-services.json` | Android Firebase / push | EAS secret file → `GOOGLE_SERVICES_JSON` |
| Play service-account JSON | `eas submit` (Android) | CI secret, written at build time |
| `SENTRY_AUTH_TOKEN` | source-map upload | EAS / GitHub Actions secret |
| `EXPO_PUBLIC_SENTRY_DSN` | crash reporting | `.env` / `.env.production`, EAS secret, repo secret |
| Android upload keystore | `bundletool` APK signing in CI | GitHub Actions secret |

The Sentry DSN has no hardcoded fallback. A build without
`EXPO_PUBLIC_SENTRY_DSN` set starts Sentry with no transport and reports
nothing — deliberate, so that a fork never posts its crashes into this
project, and so the DSN isn't handed out with the source.

If you are building your own fork, you will need to replace the Expo project
(`extra.eas.projectId` and `owner` in `app.json`), the bundle identifiers, the
Apple team ID, and the Sentry organization/project — all of which point at this
project's accounts and will not work for you.

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) for setup,
scope, and the contribution terms (opening a PR grants the rights needed to
keep a future commercial version possible).

`bun run lint` before opening a PR. Because CI uses
`bun install --frozen-lockfile`, commit `bun.lock` alongside any dependency
change.

## License

Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE).

You may read, run, modify, and share Echoes for any **noncommercial** purpose,
including personal use and use by nonprofits and charities. Selling it,
shipping it commercially, or using it to compete with Echoes requires a
separate license — ask at ze@zelda.sh.

The name "Echoes", the app icon, and the project's branding are **not**
covered by that license and are reserved — a fork must use its own name and
icon. See [NOTICE](NOTICE) for details and for third-party components, which
keep their own licenses.
