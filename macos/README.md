# DiceLabs for Mac

A standalone Mac app of the Lab. It runs fully offline and is locked down:

- **App Sandbox on.** Its one extra permission is outgoing connections, which Apple's web view
  needs just to start its page inside the sandbox. The page is still kept offline: WebKit's own
  content blocker refuses every web address (http, https, ws, wss, ftp), on top of the page rules
  below. It can read only a Lab update file that you pick yourself (read-only, that one file),
  and has no camera, microphone, location or contacts access.
- **Everything is built into the app.** The Lab's three files are compiled into the program and
  checked against their SHA-256 fingerprints at every launch. If anything differs, it loads nothing.
- **Strict content rules for the page.** Scripts can only come from the built-in files; network
  requests, frames, plugins and forms are blocked. The window can only show the Lab: other
  addresses and pop-up windows are refused, and page code has no way to talk to macOS.
- **Nothing is saved to disk** by the page (no cookies or storage). Reload starts a fresh session.
- **Hardened runtime and a code signature**, checked by the build script before it finishes.
- **Signed Lab updates, no rebuild.** New Lab versions arrive as a small `.dicelab` file. The app
  uses one only if its signature matches the key built into the app, it holds exactly the Lab's
  three files with matching fingerprints, and its update number is newer than anything installed
  before. Otherwise it is refused and nothing changes. An update can change only the Lab page
  itself; the sandbox, page rules, web-address block and navigation lock stay fixed in the app.

## Install (about 5 minutes the first time)

1. Unzip the zip (double-click it in Finder). You get a folder with `build.sh` inside.
2. Open **Terminal** (Applications > Utilities).
3. If you have never installed Apple's Command Line Tools, run this and click Install
   (free, from Apple, a few minutes):

       xcode-select --install

4. Build the app: in Terminal type `bash ` (with a space), drag `build.sh` from Finder into the
   Terminal window, and press Return. It checks every file, compiles, signs, then checks the sandbox and signature settings.
   It ends with `Built: .../build/DiceLabs.app`.
5. Open it: double-click `DiceLabs` in the `build` folder next to `build.sh`.

6. To keep it, drag `DiceLabs.app` from the `build` folder into **Applications**.

No Apple ID, password or developer account is needed. The signature is a local one, made on your
Mac, so macOS opens it without the "unidentified developer" warning on this Mac. If you copy the
app to another Mac, that Mac will warn, because it was not notarized by Apple.

## Coming from Dice Autobet Lab

This is the same app with a new name. It keeps the same internal ID, so an update you already
installed and your saved window position carry over. After building, drag `DiceLabs.app` into
Applications and move the old `Dice Autobet Lab.app` to the Bin.

## Installing a Lab update (no rebuild)

1. Save the `.dicelab` file you were sent (Downloads is fine).
2. In the app choose **File > Install Lab Update…** (Cmd+O) and pick the file.
3. If the signature checks out, the app shows the update number and Lab version. Click Install.
   The Lab reloads with the new version, and the window title shows it.

The accepted update is kept inside the app's own sandbox folder and checked again at every launch.
**File > Use Built-in Lab** goes back to the Lab that was built into the app. A changed, fake or
older update file is refused with a message saying why.

## Good to know

- **View > Reload Lab** (Cmd+R) starts a fresh session, like reloading the web page.
- After a rebuild, macOS may ask whether the app can "access data from other apps". You can say
  Don't Allow; it only affects the saved window position.
- `SHA256SUMS` catches a damaged or changed download. It is not proof of who made the files,
  because it travels in the same folder.

## How updates are made (for reference)

Update files are made in the project with `tools/make_update.js` (Node.js). It packages the Lab
exactly like the app build, signs it with a private key that stays in the project and never ships
in this folder, and checks the result against the public key built into the app. The web files for
a rebuild are packaged with `tools/package_web.js`, which only moves the Lab's text into place and
proves the result rebuilds the original page byte for byte.
