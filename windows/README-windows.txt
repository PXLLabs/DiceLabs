DiceLabs for Windows
============================

A standalone Windows app of the Lab. It runs fully offline and is locked down.

OPEN IT
1. Unzip the zip (right-click > Extract All). Keep the "DiceLabs" folder anywhere you like,
   for example in Documents.
2. Double-click "DiceLabs.exe".
3. The first time, Windows SmartScreen may say "Windows protected your PC". This is because the
   app is not signed with a paid code-signing certificate, not because anything was found in it.
   Click "More info", check the name is "DiceLabs.exe", then click "Run anyway".
   Windows remembers this, so it asks only once.
   If Smart App Control is turned on (Windows 11), it may block the app with no "Run anyway" button.
   Only signing would fix that.

Nothing to install. It needs the Microsoft Edge WebView2 Runtime, which is already part of
Windows 10 and 11. If it is missing, the app says so instead of loading.

Use the x64 zip on most PCs (Intel or AMD). Use the arm64 zip on Windows on ARM PCs
(for example Snapdragon laptops).

INSTALLING A LAB UPDATE (no new download of the app)
1. Save the .dicelab file you were sent.
2. In the app choose File > Install Lab Update... (Ctrl+O) and pick the file.
3. If the signature checks out, the app shows the update number and Lab version. Click OK.
   The Lab reloads with the new version, and the window title shows it.
The same .dicelab update files work in the Mac app and the Windows app.
File > Use Built-in Lab goes back to the Lab built into the app.

GOOD TO KNOW
- View > Reload Lab (Ctrl+R or F5) starts a fresh session.
- Installed updates are kept in %LOCALAPPDATA%\DiceLab and checked again at every launch.
- To remove the app: delete the folder, and %LOCALAPPDATA%\DiceLab if you want to remove the
  installed update too.
- SHA256SUMS.txt catches a damaged download. It is not proof of who made the files.

HOW IT IS LOCKED DOWN
- The Lab's files are built into the program and checked against their SHA-256 fingerprints at
  every launch. If anything differs, it loads nothing.
- Every request the page makes goes through the app first. Only the Lab's own built-in files are
  answered; anything on the internet or on disk is refused, so it never reaches the network.
  The page's network settings also point at a dead address, as a second barrier.
- Strict content rules for the page (the same as the Mac app): no network requests, frames,
  plugins or forms. Other addresses, pop-ups, downloads, links to other apps, dropped files and
  every permission (camera, microphone, location, notifications) are refused.
- Page code has no way to talk to Windows. Developer tools are off. The right-click menu offers
  only Cut, Copy, Paste, Select All, Undo and Redo.
- Private browsing mode: no cookies, storage, history or cache are saved to disk.
- It runs with your normal user rights and never asks for administrator rights.
- Signed Lab updates: an update file is used only if its signature matches the key built into the
  app, it holds exactly the Lab's three files with matching fingerprints, and its update number is
  newer than anything installed before. An update can change only the Lab page itself.

Differences from the Mac app: Windows has no App Sandbox like the Mac's around the program itself
(the page runs inside Microsoft Edge's own sandbox), and the program is not code-signed, which is
why SmartScreen asks the first time.
