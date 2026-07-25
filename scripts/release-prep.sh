#!/bin/sh
set -e

cd "$(dirname "$0")/.."

bun run version:bump

BUILD_NUMBER=$(node -p "require('./app.json').expo.ios.buildNumber")

bun run prebuild:prod
git add app.json ios
git commit -m "chore: bump build to $BUILD_NUMBER"
git tag "beta-$BUILD_NUMBER"

# Switch ios/ back to the dev variant so `expo run:ios` etc. keep working
# locally. This leaves ios/ modified relative to the commit above on
# purpose - don't commit it. The next release-prep run resets to prod.
bun run prebuild

echo "Committed and tagged beta-$BUILD_NUMBER. Push with: git push origin main --tags"
echo "Local ios/ is back on the dev variant."
