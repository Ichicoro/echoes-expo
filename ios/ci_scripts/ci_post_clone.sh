#!/bin/sh
set -eo pipefail

# $CI_WORKSPACE isn't reliably the repo root in this stage, so locate it
# relative to this script: it lives at <repo>/ios/ci_scripts/.
cd "$(dirname "$0")/../.."

# Xcode Cloud images ship Homebrew but not Node or bun.
brew install node

# Node above resolves to the Intel Homebrew build (/usr/local), which runs
# under Rosetta and reports process.arch "x64" - even on Apple Silicon
# hardware. Force bun to install as x64 too, so it fetches x64 native
# modules (e.g. lightningcss) matching what Node will actually load,
# instead of the arm64 build matching the true hardware.
arch -x86_64 bash -c "$(curl -fsSL https://bun.sh/install)"
export PATH="$HOME/.bun/bin:$PATH"

echo "node arch: $(node -p process.arch), path: $(command -v node)"
echo "bun version: $(bun --version)"

set +e
arch -x86_64 bun install --verbose
BUN_INSTALL_EXIT=$?
set -e
echo "bun install exited with code $BUN_INSTALL_EXIT"
if [ "$BUN_INSTALL_EXIT" -ne 0 ]; then
  exit "$BUN_INSTALL_EXIT"
fi

echo "lightningcss native binaries present:"
ls node_modules/ | grep lightningcss || echo "(none found)"
ls node_modules/lightningcss-darwin-x64 2>&1 || echo "lightningcss-darwin-x64 dir missing"

# The "Bundle React Native code and images" build phase runs in a separate
# shell later and resolves node via ios/.xcode.env(.local). Point it at the
# node we just installed since PATH changes above don't carry over.
echo "export NODE_BINARY=$(command -v node)" > ios/.xcode.env.local

cd ios
pod install
