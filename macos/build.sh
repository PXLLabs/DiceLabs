#!/bin/bash
# Builds "DiceLabs.app" on your Mac. Run:  bash build.sh
# Needs only Apple's free Command Line Tools (swiftc + codesign).
# It makes no network connections and changes nothing outside this folder.
set -euo pipefail
cd "$(dirname "$0")"

APP_NAME="DiceLabs"
APP="build/${APP_NAME}.app"
say() { printf '\n==> %s\n' "$1"; }
die() { printf '\nSTOPPED: %s\n' "$1" >&2; exit 1; }

say "1/6 Checking every file matches what was tested"
[ -f SHA256SUMS ] || die "SHA256SUMS is missing."
shasum -a 256 -c SHA256SUMS || die "A file differs from the tested version. Download the folder again."
echo "All files match."

say "2/6 Checking for Apple's Command Line Tools"
if ! xcrun --find swiftc >/dev/null 2>&1; then
  die "Command Line Tools not found. Run:  xcode-select --install   then run  bash build.sh  again."
fi
xcrun swiftc --version 2>&1 | sed -n 1p || true

say "3/6 Compiling"
ARCH="$(uname -m)"
rm -rf build
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
LOG="build/compile.log"
if ! xcrun swiftc -O -swift-version 5 \
  -target "${ARCH}-apple-macos12.0" \
  -framework Cocoa -framework WebKit -framework CryptoKit -framework UniformTypeIdentifiers \
  DiceLab/Sources/main.swift DiceLab/Sources/WebAssets.swift DiceLab/Sources/UpdateKey.swift \
  -o "$APP/Contents/MacOS/DiceLab" > "$LOG" 2>&1; then
  cat "$LOG"; die "Compiling failed (details above, also in $LOG)."
fi
# A "nearly matches" warning means a security callback might not be wired up: refuse.
if grep -q "nearly matches" "$LOG"; then cat "$LOG"; die "A web view safety callback did not match the system's API."; fi
cp -X DiceLab/Info.plist "$APP/Contents/Info.plist"
cp -X DiceLab/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
printf 'APPL????' > "$APP/Contents/PkgInfo"
plutil -lint "$APP/Contents/Info.plist" >/dev/null || die "Info.plist is not valid."

say "4/6 Signing with App Sandbox and hardened runtime (local signature, no Apple ID)"
xattr -cr "$APP"   # drop download/quarantine attributes copied from the folder
codesign --force --options runtime --timestamp=none \
  --entitlements DiceLab/DiceLab.entitlements --sign - "$APP"

say "5/6 Checking the security settings in the finished app"
codesign --verify --deep --strict "$APP" || die "Signature check failed."
ENT="$(codesign -d --entitlements - --xml "$APP" 2>/dev/null || true)"
[ -n "$ENT" ] || ENT="$(codesign -d --entitlements :- "$APP" 2>/dev/null || true)"
SANDBOX_ON="$(printf '%s' "$ENT" | tr -d ' \t\n' | grep -c '<key>com.apple.security.app-sandbox</key><true/>' || true)"
[ "$SANDBOX_ON" = "1" ] || die "App Sandbox is not on."
KEYS="$(printf '%s' "$ENT" | grep -o '<key>[^<]*</key>' | sed 's/<[^>]*>//g' | LC_ALL=C sort -u | tr '\n' ' ' || true)"
[ "$KEYS" = "com.apple.security.app-sandbox com.apple.security.files.user-selected.read-only com.apple.security.network.client " ] || die "Unexpected permissions in the app: $KEYS"
SIGINFO="$(codesign -d --verbose=2 "$APP" 2>&1 || true)"
FLAGS="$(printf '%s\n' "$SIGINFO" | grep -o 'flags=0x[0-9a-f]*([^)]*)' || true)"
[[ "$FLAGS" == *"runtime"* ]] || die "Hardened runtime is not on."
LIBS="$(otool -L "$APP/Contents/MacOS/DiceLab" | tail -n +2 || true)"
OTHER="$(printf '%s\n' "$LIBS" | grep -v -e '/System/Library/' -e '/usr/lib/' || true)"
if [ -n "$OTHER" ]; then printf 'Note: libraries outside macOS system folders:\n%s\n' "$OTHER"; fi
echo "Sandbox: on.  Permissions: sandbox + outgoing connections for the web view (page kept offline by a content blocker) + read-only access to an update file you pick.  Hardened runtime: on."

say "6/6 Done"
echo "Built: $(pwd)/$APP"
echo "Open it with:   open \"$APP\""
echo "To keep it, drag it from the build folder into Applications."
