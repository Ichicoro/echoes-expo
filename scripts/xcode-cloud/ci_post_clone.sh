#!/bin/sh
set -eo pipefail

cd "$CI_WORKSPACE"

# Xcode Cloud images ship Homebrew but not Node or bun.
brew install node
curl -fsSL https://bun.sh/install | bash
export PATH="$HOME/.bun/bin:$PATH"

bun install

# The "Bundle React Native code and images" build phase runs in a separate
# shell later and resolves node via ios/.xcode.env(.local). Point it at the
# node we just installed since PATH changes above don't carry over.
echo "export NODE_BINARY=$(command -v node)" > ios/.xcode.env.local

cd ios
pod install
