# Building locally (iOS, IPA, no signing)

`bun run prebuild:prod:ios` is the command to prebuild the iOS project for production. It will generate the `ios/` folder with the correct bundle ID, app name, and icon.

Once the prebuild is complete, you can build the iOS project using Xcode or the command line.

For the command line:

```sh
cd ios
xcodebuild \
        -workspace Echoes.xcworkspace \
        -scheme Echoes \
        -configuration Release \
        -sdk iphoneos \
        -destination 'generic/platform=iOS' \
        -derivedDataPath build \
        CODE_SIGNING_ALLOWED=NO \
        CODE_SIGNING_REQUIRED=NO \
        CODE_SIGN_IDENTITY="" \
        SENTRY_DISABLE_AUTO_UPLOAD=true
mkdir Payload
cp -r build/Build/Products/Release-iphoneos/EchoesDEV.app Payload/
zip -qr Echoes.ipa Payload
rm -rf Payload
```

You'll end up with `Echoes.ipa` in the `ios/` folder. You can then distribute it to testers (or upload it to App Store Connect?).
