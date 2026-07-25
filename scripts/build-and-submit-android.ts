#!/usr/bin/env bun
// Builds an Android app-bundle locally, submits it to the Play Store,
// then deletes the local .aab. Usage: bun scripts/build-and-submit-android.ts

import { unlink } from "node:fs/promises";
import { join } from "node:path";

const PROFILE = process.env.EAS_PROFILE ?? "preview";
const projectRoot = join(import.meta.dir, "..");
const aabPath = join(projectRoot, "build-android.aab");

if (!process.env.SENTRY_AUTH_TOKEN) {
  console.error(
    "SENTRY_AUTH_TOKEN is not set. It's required for the local build's " +
      "sourcemap upload step (it's an EAS secret, so it can't be read " +
      "automatically for local builds) - export it and re-run.",
  );
  process.exit(1);
}

async function run(cmd: string[]) {
  const proc = Bun.spawn(cmd, { cwd: projectRoot, stdio: ["inherit", "inherit", "inherit"] });
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    throw new Error(`Command failed (${exitCode}): ${cmd.join(" ")}`);
  }
}

await run([
  "bunx",
  "eas-cli",
  "build",
  "--platform",
  "android",
  "--profile",
  PROFILE,
  "--local",
  "--non-interactive",
  "--output",
  aabPath,
]);

await run([
  "bunx",
  "eas-cli",
  "submit",
  "--platform",
  "android",
  "--profile",
  PROFILE,
  "--path",
  aabPath,
  "--non-interactive",
]);

await unlink(aabPath);
console.log(`Submitted and removed ${aabPath}`);
