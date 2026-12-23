#!/usr/bin/env bash
# Builds the Windows app from this folder (works on Linux, macOS or Windows with Git Bash),
# after re-packaging the Lab from the Mac app's built-in Lab and running the checker tests.
#   bash windows/tools/build.sh            (needs Node.js and the .NET 8 SDK)
# Output: windows/dist/DiceLabs-windows-x64.zip and DiceLabs-windows-arm64.zip
set -euo pipefail
WIN="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="$(cd "$WIN/.." && pwd)"
WORK="$(mktemp -d)"
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1

node "$WIN/tools/package_windows.js" "$ROOT"
node "$WIN/tests/make_vectors.js" "$ROOT" "$WORK/vectors"
cp -r "$WIN/src" "$WIN/tests" "$WORK/"
( cd "$WORK/tests/DiceLab.Tests" && dotnet run -c Release -- "$ROOT" "$WORK/vectors" | tail -1 )

for rid in win-x64 win-arm64; do
  ( cd "$WORK/src/DiceLab.Windows" && dotnet publish -c Release -r "$rid" -o "$WORK/out-$rid" -nologo -v q )
  arch="${rid#win-}"
  pkg="$WORK/pkg-$arch/DiceLabs"
  mkdir -p "$pkg"
  cp "$WORK/out-$rid/DiceLabs.exe" "$pkg/DiceLabs.exe"
  cp "$WIN/README-windows.txt" "$pkg/README.txt"
  ( cd "$pkg" && sha256sum "DiceLabs.exe" README.txt > SHA256SUMS.txt )
  rm -f "$WIN/dist/DiceLabs-windows-$arch.zip"
  ( cd "$WORK/pkg-$arch" && zip -qrX "$WIN/dist/DiceLabs-windows-$arch.zip" "DiceLabs" )
  echo "Built $WIN/dist/DiceLabs-windows-$arch.zip"
done
( cd "$WIN/dist" && sha256sum DiceLabs-windows-*.zip > SHA256SUMS )
rm -rf "$WORK"
