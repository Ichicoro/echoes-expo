#!/bin/sh
set -eo pipefail

# $CI_WORKSPACE isn't reliably the repo root in this stage, so locate it
# relative to this script: it lives at <repo>/ios/ci_scripts/.
cd "$(dirname "$0")/../.."

# Force the native ARM Homebrew/toolchain. Xcode Cloud runners are Apple
# Silicon, but an Intel /usr/local/bin/brew earlier on PATH can install an
# x64 Node that runs under Rosetta - it then reports process.arch "x64" at
# runtime while bun (native arm64) only installed arm64 native modules,
# breaking anything with platform-specific binaries (e.g. lightningcss).
export PATH="/opt/homebrew/bin:$PATH"
/opt/homebrew/bin/brew install node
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

# The "Bundle React Native code and images" build phase runs in a separate
# shell later and resolves node via ios/.xcode.env(.local). Point it at the
# node we just installed since PATH changes above don't carry over.
echo "export NODE_BINARY=$(command -v node)" > ios/.xcode.env.local

cd ios
pod install
