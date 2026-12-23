# DiceLabs for Windows

Ready-made app: `dist/DiceLabs-windows-x64.zip` (most PCs) and `dist/DiceLabs-windows-arm64.zip`
(Windows on ARM). Each holds one program, `DiceLabs.exe`, plus `README.txt` (how to open it,
SmartScreen, updates) and `SHA256SUMS.txt`. Nothing to install; it needs the Microsoft Edge WebView2
Runtime that comes with Windows 10 and 11.

## How it is built

- Plain Win32 window + Microsoft Edge WebView2 (Core API only), C# on .NET 8, published as one
  self-contained file. No WinForms or WPF, so it cross-compiles from Linux or macOS.
- The built-in Lab is the Mac app's built-in Lab, byte for byte: `tools/package_windows.js` reads
  `macos/DiceLab/Sources/WebAssets.swift` and `UpdateKey.swift` and writes
  `src/Shared/Generated/*.g.cs`. Same three files, same page rules (CSP), same update key.
- `src/Shared/` (Ed25519 check, update checker, saved-update store) has no Windows code and is
  tested on any system by `tests/DiceLab.Tests` against vectors made with Node/OpenSSL
  (`tests/make_vectors.js`).
- Security design is described at the top of `src/DiceLab.Windows/Program.cs`.

## Rebuild

    bash windows/tools/build.sh        # needs Node.js and the .NET 8 SDK

It re-packages the Lab, runs the tests and writes both zips plus `dist/SHA256SUMS`.

## Lab updates

Same `.dicelab` files as the Mac app (made with `macos/tools/make_update.js`; format and key
unchanged). Nothing to rebuild for a Lab change. To check a new update file with the Windows checker:

    bash windows/tools/check_update.sh macos/updates/DiceLab-update-N.dicelab

Saved updates live in `%LOCALAPPDATA%\DiceLab\installed-update.dicelab`, with the no-going-back floor
in `highest-installed-update.txt`. Both are checked again at every launch.

## Tested here, and not

- Tested: the update checker (868 checks: 805 Ed25519 vectors agree with OpenSSL; the Mac's
  update #2 is accepted; tampered, re-keyed, older and odd files refused; save, relaunch, go back,
  no-going-back rules). The exe started under Wine (Linux) and showed its window, menus and the
  "WebView2 Runtime missing" safety stop.
- Not tested: on a real Windows PC with WebView2 (the Lab page itself, update install dialogs,
  keyboard shortcuts, high-DPI screens, ARM). An independent code review found no crash risks;
  its fixes are applied.
- Unsigned: SmartScreen warns once; Smart App Control (if on) may block it.
