#!/usr/bin/env bash
# Checks a .dicelab update file with the Windows app's own checker and real key.
#   bash windows/tools/check_update.sh <file.dicelab>     (needs the .NET 8 SDK)
set -euo pipefail
WIN="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
export DOTNET_CLI_TELEMETRY_OPTOUT=1 DOTNET_NOLOGO=1
cp -r "$WIN/src" "$WIN/tests" "$WORK/"
FILE="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
cd "$WORK/tests/DiceLab.Tests" && dotnet run -c Release -- --check "$FILE"
