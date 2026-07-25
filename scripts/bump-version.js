#!/usr/bin/env node

/**
 * Bumps ios.buildNumber and android.versionCode in app.json by 1.
 * Run before cutting a release build, then `bun run prebuild:prod`
 * to sync the new numbers into ios/ and android/, and commit both.
 */

const fs = require("fs");
const path = require("path");

const appJsonPath = path.join(__dirname, "..", "app.json");
const appJson = JSON.parse(fs.readFileSync(appJsonPath, "utf8"));

const nextBuildNumber = String(Number(appJson.expo.ios.buildNumber) + 1);
const nextVersionCode = appJson.expo.android.versionCode + 1;

appJson.expo.ios.buildNumber = nextBuildNumber;
appJson.expo.android.versionCode = nextVersionCode;

fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + "\n");

console.log(`ios.buildNumber -> ${nextBuildNumber}`);
console.log(`android.versionCode -> ${nextVersionCode}`);
