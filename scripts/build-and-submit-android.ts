#!/usr/bin/env bun
// Builds an Android app-bundle locally, submits it to the Play Store,
// then deletes the local .aab. Usage: bun scripts/build-and-submit-android.ts

import { existsSync } from "node:fs";
import { unlink } from "node:fs/promises";
import { join } from "node:path";
import { config } from "dotenv";

const projectRoot = join(import.meta.dir, "..");
const aabPath = join(projectRoot, "build-android.aab");
const googleServicesPath = join(projectRoot, "google-services.json");

config({ path: join(projectRoot, ".env.production") });

const PROFILE = process.env.EAS_PROFILE ?? "preview";

if (!process.env.SENTRY_AUTH_TOKEN) {
  console.error(
    "SENTRY_AUTH_TOKEN is not set. It's required for the local build's " +
      "sourcemap upload step (it's an EAS secret, so it can't be read " +
      "automatically for local builds) - export it and re-run.",
  );
  process.exit(1);
}

if (!existsSync(googleServicesPath)) {
  console.error(
    `${googleServicesPath} is missing. It's required for the Android build ` +
      "(also an EAS secret that local builds can't fetch automatically) - " +
      "download it from the Firebase console and place it there.",
  );
  process.exit(1);
}

async function run(cmd: string[], env: Record<string, string | undefined> = process.env) {
  const proc = Bun.spawn(cmd, { cwd: projectRoot, env, stdio: ["inherit", "inherit", "inherit"] });
  const exitCode = await proc.exited;
  if (exitCode !== 0) {
    throw new Error(`Command failed (${exitCode}): ${cmd.join(" ")}`);
  }
}

await run(
  [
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
  ],
  // eas-cli's local build shells out to npm to install eas-cli-local-build-plugin,
  // which trips ~/.npmrc's min-release-age guard on freshly published eas-cli releases.
  // GOOGLE_SERVICES_JSON: same story as SENTRY_AUTH_TOKEN above - it's an EAS
  // secret, but local builds don't fetch those, so point it at the real file.
  {
    ...process.env,
    NPM_CONFIG_MIN_RELEASE_AGE: "0",
    GOOGLE_SERVICES_JSON: googleServicesPath,
  },
);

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

// CI converts the .aab into a sideloadable universal .apk after this script
// exits, so it sets KEEP_AAB=1 to hold onto the artifact. Locally there is
// nothing downstream of the submit, so the default is still to clean up.
if (process.env.KEEP_AAB === "1") {
  console.log(`Submitted; kept ${aabPath}`);
} else {
  await unlink(aabPath);
  console.log(`Submitted and removed ${aabPath}`);
}
