#!/usr/bin/env node

/**
 * `expo prebuild --clean` wipes the whole ios/ directory, which would
 * delete ios/ci_scripts too. This restores it from the canonical copy
 * kept outside ios/. Runs automatically as a postprebuild hook.
 */

const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const src = path.join(root, "scripts", "xcode-cloud", "ci_post_clone.sh");
const destDir = path.join(root, "ios", "ci_scripts");
const dest = path.join(destDir, "ci_post_clone.sh");

fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(src, dest);
fs.chmodSync(dest, 0o755);

console.log("Restored ios/ci_scripts/ci_post_clone.sh");
