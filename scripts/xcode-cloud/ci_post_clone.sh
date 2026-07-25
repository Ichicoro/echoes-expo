#!/bin/sh
set -eo pipefail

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

# The "Bundle React Native code and images" build phase runs in a separate
# shell later and resolves node via ios/.xcode.env(.local). Point it at the
# node we just installed since PATH changes above don't carry over.
echo "export NODE_BINARY=$(command -v node)" > ios/.xcode.env.local

cd ios
pod install
