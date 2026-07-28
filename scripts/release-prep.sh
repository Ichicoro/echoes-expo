#!/bin/sh
set -e

cd "$(dirname "$0")/.."

bun run version:bump

BUILD_NUMBER=$(node -p "require('./app.json').expo.ios.buildNumber")

git add app.json
git commit -m "chore: bump build to $BUILD_NUMBER"
git tag "beta-$BUILD_NUMBER"

echo "Committed and tagged beta-$BUILD_NUMBER. Push with: git push origin main --tags"
