#!/bin/sh
set -eo pipefail

# Xcode Cloud can launch this script under Rosetta even on Apple Silicon
# runners, which makes the system ruby/CocoaPods run as x86_64 too. That's
# what "Do not use pod install from inside Rosetta2" is warning about, and
# it's a plausible cause of `pod install` failing to fetch arch-specific
# pods like hermes-engine. Re-exec natively under arm64 before anything else
# runs, rather than just letting Node/bun be the only things forced native.
if [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = "1" ] && [ "$(uname -m)" != "arm64" ]; then
  echo "Re-executing under native arm64 (was $(uname -m) via Rosetta)"
  exec arch -arm64 /bin/sh "$0" "$@"
fi

# $CI_WORKSPACE isn't reliably the repo root in this stage, so locate it
# relative to this script: it lives at <repo>/ios/ci_scripts/.
cd "$(dirname "$0")/../.."

# Xcode Cloud's Homebrew here only has the Intel (x64) build of Node -
# there's no /opt/homebrew, so `brew install node` gives a Rosetta-
# translated binary even on Apple Silicon hardware. bun's own installer
# correctly detects the true arch and installs native arm64, so the two
# ended up mismatched (bun fetching arm64 native modules like lightningcss
# while Node loads as x64). Skip Homebrew for Node entirely and install
# the official arm64 build directly so everything matches natively,
# instead of relying on Rosetta staying around.
echo "hardware arch (uname -m): $(uname -m)"

NODE_VERSION=26.5.0
curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-darwin-arm64.tar.gz" -o /tmp/node.tar.gz
mkdir -p /tmp/node
tar -xzf /tmp/node.tar.gz -C /tmp/node --strip-components=1
export PATH="/tmp/node/bin:$PATH"

curl -fsSL https://bun.sh/install | bash
export PATH="$HOME/.bun/bin:$PATH"

echo "node arch: $(node -p process.arch), path: $(command -v node)"
echo "bun version: $(bun --version)"

set +e
bun install --verbose
BUN_INSTALL_EXIT=$?
set -e
echo "bun install exited with code $BUN_INSTALL_EXIT"
if [ "$BUN_INSTALL_EXIT" -ne 0 ]; then
  exit "$BUN_INSTALL_EXIT"
fi

echo "lightningcss native binaries present:"
ls node_modules/ | grep lightningcss || echo "(none found)"
ls node_modules/lightningcss-darwin-arm64 2>&1 || echo "lightningcss-darwin-arm64 dir missing"

# ios/ is committed in dev config (bundle id sh.zelda.echoes.dev, dev icon)
# so local `bun run prebuild` never dirties the tree. Xcode Cloud always
# ships prod, so regenerate ios/ into prod config here before pod install.
# This also restores ios/ci_scripts/ci_post_clone.sh via the postprebuild:prod:ios
# hook, so it's safe to keep running from this same script mid-flight.
#
# --platform ios only: a full prebuild also regenerates android/ and runs
# the withAndroidDangerousBaseMod plugin, which tries to copy
# google-services.json. That file is gitignored and only supplied via EAS's
# secret-file env var injection (see app.config.ts) - Xcode Cloud has no
# such mechanism, so a full prebuild fails here. android/ isn't committed
# and isn't needed for an iOS build anyway.
bun run prebuild:prod:ios

# The "Bundle React Native code and images" build phase runs in a separate
# shell later and resolves node via ios/.xcode.env(.local). Point it at the
# node we just installed since PATH changes above don't carry over.
echo "export NODE_BINARY=$(command -v node)" > ios/.xcode.env.local

cd ios
pod install
