#!/usr/bin/env bash
# Build the iOS app, sign it with your own .p12 certificate + .mobileprovision,
# and install it on a connected iPhone. No Apple developer account or Xcode
# signing setup needed: the app is built unsigned, then re-signed here.
#
# ios/ is committed (Xcode Cloud), so this builds it as-is and never runs
# expo prebuild: a custom bundle id is written into the signed copy only.
#
#   bun run ios:sideload -- --p12 cert.p12 --profile app.mobileprovision --bundle-id com.you.echoes
#
# Defaults can live in .signing.env (gitignored), see .signing.env.example.
set -euo pipefail

usage() {
  cat <<'EOF'
Usage: bun run ios:sideload -- [options]

  --p12 PATH          signing certificate + private key (.p12)
  --profile PATH      provisioning profile (.mobileprovision)
  --bundle-id ID      bundle identifier to sign with. Required when the
                      profile is a wildcard (TEAMID.* or TEAMID.com.foo.*).
                      With an explicit profile it defaults to the profile's id;
                      any other id also works (signed with the profile's id).
  --device ID         UDID, CoreDevice id or name of the iPhone
                      (default: the first connected, paired iPhone)
  --debug             Debug build (dev client, needs `bun start`).
                      Default is Release, which bundles the JS and runs standalone.
  --no-build          skip xcodebuild: sign and install the last
                      build of this configuration (Release, or Debug with --debug)
  --no-install        build and sign only; prints the .app path
  --no-launch         install but don't launch
  -h, --help          this help

Environment / .signing.env: SIDELOAD_P12, SIDELOAD_PROFILE, SIDELOAD_BUNDLE_ID,
SIDELOAD_DEVICE, P12_PASSWORD (prompted for when unset).
EOF
}

die() { echo "error: $*" >&2; exit 1; }
step() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
info() { echo "    $*"; }

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# CocoaPods crashes (Encoding::CompatibilityError) without a UTF-8 locale.
if [[ "${LC_ALL:-${LANG:-}}" != *UTF-8* ]]; then
  export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
fi
# shellcheck disable=SC1091
[[ -f .signing.env ]] && source .signing.env
# No sentry-cli auth locally: skip the source map / dSYM upload in Release.
export SENTRY_DISABLE_AUTO_UPLOAD=true

P12="${SIDELOAD_P12:-}"
PROFILE="${SIDELOAD_PROFILE:-}"
BUNDLE_ID="${SIDELOAD_BUNDLE_ID:-}"
DEVICE="${SIDELOAD_DEVICE:-}"
CONFIG=Release
BUILD=1
INSTALL=1
LAUNCH=1

while [[ $# -gt 0 ]]; do
  case "$1" in
    --p12) P12="${2:?--p12 needs a path}"; shift 2 ;;
    --profile) PROFILE="${2:?--profile needs a path}"; shift 2 ;;
    --bundle-id) BUNDLE_ID="${2:?--bundle-id needs a value}"; shift 2 ;;
    --device) DEVICE="${2:?--device needs a value}"; shift 2 ;;
    --debug) CONFIG=Debug; shift ;;
    --release) CONFIG=Release; shift ;;
    --no-build) BUILD=0; shift ;;
    --no-install) INSTALL=0; LAUNCH=0; shift ;;
    --no-launch) LAUNCH=0; shift ;;
    -h|--help) usage; exit 0 ;;
    --) shift ;;
    *) usage >&2; die "unknown option: $1" ;;
  esac
done

[[ -n "$P12" ]] || { usage >&2; die "--p12 is required"; }
[[ -n "$PROFILE" ]] || { usage >&2; die "--profile is required"; }
P12="${P12/#\~/$HOME}"
PROFILE="${PROFILE/#\~/$HOME}"
[[ -f "$P12" ]] || die "no such file: $P12"
[[ -f "$PROFILE" ]] || die "no such file: $PROFILE"
command -v xcodebuild >/dev/null || die "xcodebuild not found (install Xcode)"

WORK="$(mktemp -d -t ios-sideload)"
KC="$WORK/sideload.keychain-db"
ORIG_KEYCHAINS=()

cleanup() {
  if [[ ${#ORIG_KEYCHAINS[@]} -gt 0 ]]; then
    security list-keychains -d user -s "${ORIG_KEYCHAINS[@]}" 2>/dev/null || true
  fi
  [[ -f "$KC" ]] && security delete-keychain "$KC" 2>/dev/null || true
  rm -rf "$WORK"
}
trap cleanup EXIT

# ---------------------------------------------------------------- profile ---
step "Reading provisioning profile"
security cms -D -i "$PROFILE" -o "$WORK/profile.plist" 2>/dev/null \
  || die "could not decode $PROFILE (not a .mobileprovision?)"
pget() { plutil -extract "$1" raw -o - "$WORK/profile.plist" 2>/dev/null; }

PROFILE_NAME="$(pget Name)"
PROFILE_UUID="$(pget UUID)"
TEAM_ID="$(pget TeamIdentifier.0)"
APPID_PREFIX="$(pget ApplicationIdentifierPrefix.0 || true)"
APPID_PREFIX="${APPID_PREFIX:-$TEAM_ID}"
PROFILE_APPID="$(pget Entitlements.application-identifier)"
EXPIRES="$(pget ExpirationDate)"
ALL_DEVICES="$(pget ProvisionsAllDevices || echo false)"
GET_TASK_ALLOW="$(pget Entitlements.get-task-allow || echo false)"

info "name:     $PROFILE_NAME ($PROFILE_UUID)"
info "team:     $TEAM_ID"
info "app id:   $PROFILE_APPID"
info "expires:  $EXPIRES"
if [[ "$ALL_DEVICES" == true ]]; then
  info "type:     enterprise / in-house (any device)"
elif [[ "$GET_TASK_ALLOW" == true ]]; then
  info "type:     development"
else
  info "type:     ad hoc"
fi

[[ "$EXPIRES" > "$(date -u +%Y-%m-%dT%H:%M:%SZ)" ]] || die "profile expired on $EXPIRES"

# Bundle id to build with, and the application-identifier entitlement to sign with.
#  - wildcard profile (TEAM.* / TEAM.com.foo.*): any matching id; the entitlement
#    is the concrete TEAM.<bundle id>.
#  - explicit profile: defaults to the profile's id. A different --bundle-id is
#    allowed (like Feather/ESign): Info.plist gets the custom id, the entitlement
#    stays the profile's id. iOS installs that fine; entitlement-scoped features
#    (keychain groups, app groups, push) stay tied to the profile's id.
PATTERN="${PROFILE_APPID#"$APPID_PREFIX".}"
if [[ "$PATTERN" == *'*' ]]; then
  BASE="${PATTERN%\*}"
  [[ -n "$BUNDLE_ID" ]] || die "profile is a wildcard ($PROFILE_APPID): pass --bundle-id ${BASE}yourapp"
  [[ "$BUNDLE_ID" == "$BASE"* ]] || die "bundle id $BUNDLE_ID is not allowed by $PROFILE_APPID"
  ENT_APPID="$APPID_PREFIX.$BUNDLE_ID"
else
  ENT_APPID="$PROFILE_APPID"
  if [[ -z "$BUNDLE_ID" ]]; then
    BUNDLE_ID="$PATTERN"
  elif [[ "$BUNDLE_ID" != "$PATTERN" ]]; then
    info "note:     custom bundle id on an explicit profile; signing keeps $PROFILE_APPID"
  fi
fi
info "building: $BUNDLE_ID"

# ------------------------------------------------------------- certificate ---
step "Importing certificate into a temporary keychain"
if [[ -z "${P12_PASSWORD+set}" ]]; then
  read -rsp "    password for $(basename "$P12") (empty if none): " P12_PASSWORD
  echo
fi
export P12_PASSWORD
KC_PASS="$(uuidgen)"
security create-keychain -p "$KC_PASS" "$KC"
security set-keychain-settings -lut 3600 "$KC"
security unlock-keychain -p "$KC_PASS" "$KC"

import_p12() {
  security import "$1" -k "$KC" -P "$P12_PASSWORD" -T /usr/bin/codesign -T /usr/bin/security \
    >/dev/null 2>"$WORK/import.err"
}

# OpenSSL 3+ (Homebrew), which reads the AES-encrypted .p12 files macOS can't.
find_openssl3() {
  local o
  for o in "$(command -v openssl || true)" /opt/homebrew/bin/openssl /usr/local/bin/openssl; do
    if [[ -x "$o" ]] && "$o" version 2>/dev/null | grep -qE '^OpenSSL ([3-9]|[1-9][0-9])\.'; then
      echo "$o"
      return
    fi
  done
}

if ! import_p12 "$P12"; then
  # .p12 files written by OpenSSL 3+ use AES-256 + a SHA-256 MAC, which
  # `security import` rejects as "MAC verification failed". If OpenSSL accepts
  # the password, re-encode with 3DES + SHA-1 (temp copy, deleted on exit).
  OPENSSL="$(find_openssl3)"
  [[ -n "$OPENSSL" ]] || {
    cat "$WORK/import.err" >&2
    die "could not import $P12: wrong password, or an AES-encrypted .p12 (install OpenSSL 3+ with
       \`brew install openssl\` and rerun; the script converts it automatically)"
  }
  "$OPENSSL" pkcs12 -in "$P12" -noout -passin env:P12_PASSWORD 2>/dev/null \
    || die "wrong password for $P12"
  info "macOS can't read this .p12's AES encryption; converting a temporary copy to 3DES"
  # `pkcs12 -export` reads its input twice, so it needs a file, not a pipe. The
  # PEM holds the unencrypted key: it lives in the private (0700) temp dir and
  # is removed right after the conversion.
  chmod 700 "$WORK"
  ( umask 077
    "$OPENSSL" pkcs12 -in "$P12" -nodes -passin env:P12_PASSWORD -out "$WORK/p12.pem" 2>"$WORK/convert.err" \
      && "$OPENSSL" pkcs12 -export -in "$WORK/p12.pem" -out "$WORK/converted.p12" -passout env:P12_PASSWORD \
           -certpbe PBE-SHA1-3DES -keypbe PBE-SHA1-3DES -macalg sha1 2>>"$WORK/convert.err" ) \
    && CONVERT_STATUS=0 || CONVERT_STATUS=$?
  rm -f "$WORK/p12.pem"
  [[ $CONVERT_STATUS == 0 ]] || { cat "$WORK/convert.err" >&2; die "could not convert $P12"; }
  import_p12 "$WORK/converted.p12" || { cat "$WORK/import.err" >&2; die "could not import the converted $P12"; }
fi
security set-key-partition-list -S apple-tool:,apple: -s -k "$KC_PASS" "$KC" >/dev/null

# Put the temp keychain on the search list (restored on exit) so codesign can
# build the certificate chain.
while IFS= read -r line; do
  line="${line#"${line%%[![:space:]]*}"}"
  line="${line%\"}"
  line="${line#\"}"
  [[ -n "$line" ]] && ORIG_KEYCHAINS+=("$line")
done < <(security list-keychains -d user)
security list-keychains -d user -s "$KC" "${ORIG_KEYCHAINS[@]}"

IDENTITY_LINE="$(security find-identity -v -p codesigning "$KC" | grep -E '^ *[0-9]+\)' | head -1 || true)"
if [[ -z "$IDENTITY_LINE" ]]; then
  security find-identity -p codesigning "$KC" >&2 || true
  die "no valid signing identity in $P12. If it is listed above as invalid: the certificate may be
       expired or revoked, or the Apple WWDR intermediate certificate is missing
       (install it from https://www.apple.com/certificateauthority/)."
fi
IDENTITY="$(awk '{print $2}' <<<"$IDENTITY_LINE")"
IDENTITY_NAME="$(sed -E 's/^[^"]*"(.*)".*$/\1/' <<<"$IDENTITY_LINE")"
info "identity: $IDENTITY_NAME"

# The certificate must be one the profile was issued for.
MATCH=0
i=0
while CERT_B64="$(pget "DeveloperCertificates.$i")"; do
  SHA="$(base64 -d <<<"$CERT_B64" | shasum -a 1 | awk '{print toupper($1)}')"
  [[ "$SHA" == "$IDENTITY" ]] && MATCH=1
  i=$((i + 1))
done
[[ $MATCH == 1 ]] || die "the certificate in $(basename "$P12") is not one of the $i certificate(s) in this profile"

# ------------------------------------------------------------------ device ---
DEVICE_ID=""
if [[ $INSTALL == 1 ]]; then
  step "Finding iPhone"
  xcrun devicectl list devices --json-output "$WORK/devices.json" >/dev/null 2>&1 \
    || die "xcrun devicectl failed (needs Xcode 15+)"
  DEVICE_INFO="$(node -e '
    const [file, want] = process.argv.slice(1);
    const devs = (JSON.parse(require("fs").readFileSync(file, "utf8")).result?.devices ?? [])
      .filter(d => d.hardwareProperties?.platform === "iOS" && d.hardwareProperties?.reality !== "simulated");
    const match = want
      ? devs.filter(d => [d.identifier, d.hardwareProperties?.udid, d.deviceProperties?.name]
          .some(v => v && v.toLowerCase() === want.toLowerCase()))
      : devs.filter(d => d.connectionProperties?.pairingState === "paired"
          && d.connectionProperties?.tunnelState !== "unavailable")
          .sort((a, b) => (b.hardwareProperties?.deviceType === "iPhone") - (a.hardwareProperties?.deviceType === "iPhone"));
    const d = match[0];
    if (d) console.log([d.identifier, d.hardwareProperties.udid, d.deviceProperties?.name ?? "iPhone"].join("\t"));
  ' "$WORK/devices.json" "$DEVICE")"
  if [[ -z "$DEVICE_INFO" ]]; then
    xcrun devicectl list devices >&2 || true
    if [[ -n "$DEVICE" ]]; then die "no iPhone matching \"$DEVICE\""; fi
    die "no connected, paired iPhone found. Plug it in, unlock it and tap Trust, then retry."
  fi
  IFS=$'\t' read -r DEVICE_ID DEVICE_UDID DEVICE_NAME <<<"$DEVICE_INFO"
  info "device:   $DEVICE_NAME ($DEVICE_UDID)"

  if [[ "$ALL_DEVICES" != true ]]; then
    plutil -extract ProvisionedDevices json -o - "$WORK/profile.plist" 2>/dev/null \
      | grep -qi "\"$DEVICE_UDID\"" \
      || die "$DEVICE_NAME ($DEVICE_UDID) is not in this profile's device list"
  fi
fi

# ------------------------------------------------------------------- build ---
if [[ $BUILD == 1 ]]; then
WORKSPACE="$(find ios -maxdepth 1 -name '*.xcworkspace' | head -1)"
[[ -n "$WORKSPACE" ]] || die "no .xcworkspace in ios/"
SCHEME="$(basename "$WORKSPACE" .xcworkspace)"

if [[ ! -f ios/Pods/Manifest.lock ]] || ! cmp -s ios/Podfile.lock ios/Pods/Manifest.lock; then
  step "Installing pods"
  (cd ios && pod install)
fi

step "Building $SCHEME ($CONFIG, unsigned)"
xcodebuild \
  -workspace "$WORKSPACE" \
  -scheme "$SCHEME" \
  -configuration "$CONFIG" \
  -sdk iphoneos \
  -destination 'generic/platform=iOS' \
  -derivedDataPath build/ios \
  -quiet \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY="" \
  build

fi

BUILT_APP="$(find "build/ios/Build/Products/$CONFIG-iphoneos" -maxdepth 1 -name '*.app' 2>/dev/null | head -1)"
if [[ -z "$BUILT_APP" ]]; then
  [[ $BUILD == 1 ]] && die "build produced no .app"
  die "no $CONFIG build yet in build/ios; run once without --no-build"
fi
if [[ $BUILD == 0 ]]; then
  step "Using existing $CONFIG build (--no-build)"
  info "app:      $ROOT/$BUILT_APP"
  info "built:    $(stat -f '%Sm' "$BUILT_APP/Info.plist")"
fi

APP_BUNDLE_ID="$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$BUILT_APP/Info.plist")"
if [[ "$APP_BUNDLE_ID" != "$BUNDLE_ID" ]]; then
  info "note:     build has bundle id $APP_BUNDLE_ID; the signed copy gets $BUNDLE_ID"
fi

# -------------------------------------------------------------------- sign ---
step "Signing"
OUT="build/ios/signed/$(basename "$BUILT_APP")"
rm -rf "$(dirname "$OUT")"
mkdir -p "$(dirname "$OUT")"
ditto "$BUILT_APP" "$OUT"
xattr -cr "$OUT"
cp "$PROFILE" "$OUT/embedded.mobileprovision"
if [[ "$APP_BUNDLE_ID" != "$BUNDLE_ID" ]]; then
  /usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier $BUNDLE_ID" "$OUT/Info.plist"
fi

if [[ -n "$(find "$OUT" -name '*.appex' -print -quit)" ]]; then
  echo "warning: app extensions found; they are signed with the app's entitlements and may need their own profile" >&2
fi

# Entitlements come from the profile, with a concrete app id filled in.
plutil -extract Entitlements xml1 -o "$WORK/entitlements.plist" "$WORK/profile.plist"
plutil -replace application-identifier -string "$ENT_APPID" "$WORK/entitlements.plist"

# Nested code first (deepest paths first), then the app itself.
find "$OUT" -depth \( -name '*.framework' -o -name '*.dylib' -o -name '*.appex' \) -print0 \
  | while IFS= read -r -d '' item; do
      codesign --force --sign "$IDENTITY" --keychain "$KC" --timestamp=none "$item" >/dev/null
    done
codesign --force --sign "$IDENTITY" --keychain "$KC" --timestamp=none \
  --entitlements "$WORK/entitlements.plist" --generate-entitlement-der "$OUT"
codesign --verify --deep --strict "$OUT"
info "signed:   $ROOT/$OUT"

if [[ $INSTALL == 0 ]]; then
  echo
  echo "Built and signed. Not installed (--no-install)."
  exit 0
fi

# ----------------------------------------------------------------- install ---
step "Installing on $DEVICE_NAME"
xcrun devicectl device install app --device "$DEVICE_ID" "$OUT"

if [[ $LAUNCH == 1 ]]; then
  step "Launching"
  if ! xcrun devicectl device process launch --device "$DEVICE_ID" --terminate-existing "$BUNDLE_ID"; then
    echo
    echo "Installed, but it didn't launch. Usually one of:"
    echo "  - the phone is locked"
    echo "  - Settings > General > VPN & Device Management: trust the developer certificate"
    echo "  - Settings > Privacy & Security > Developer Mode is off (needed for development profiles)"
  fi
fi

echo
if [[ "$CONFIG" == Debug ]]; then
  echo "Debug build: run \`bun start\` on this Mac and open the app on the same Wi-Fi."
else
  echo "Done."
fi
