# Changelog

All notable changes to DiceLabs. Dates are UTC.

## 1.1.0 (web page) - 2026-12-23

### Added
- Strategy builder and optimizer (the Strategy builder tab): set a goal such as "+10% before
  -20%" and it suggests strategies, works out their chances exactly and can confirm them by
  simulation.
- Import button in the strategy list. Paste a strategy written in the DiceLabs import format,
  or open a .json or .txt file, check the preview, then add it. A name that is already taken
  asks whether to keep both or replace the old one.
- AI guide at llms.txt, linked from the page. Give it to an AI model with your goal and paste
  its reply into Import. The guide covers the format, every condition, how a session runs and
  five tested examples.
- Export to Provider (Export strategy tab): an entry sheet that lists every setting and condition in the provider's own
  wording and order, so a strategy can be entered in the provider's autobet editor by hand.

### Changed
- Only the conditions and limits that the provider's autobet editor offers are available: win chance
  2% to 98%, Loss as a subject, "or equal" comparisons, fixed add or subtract bet amounts, and
  streaks of Bets. Strategies that use anything else are refused.
- Removed the Builders panel (proportional ladder, press and risk-parity divisor).
- Removed the return-per-bet line from the pay line and the entry sheet.
- Removed download links and app download steps from the page and README. Ready-made Mac and
  Windows downloads are not offered for now; the app sources stay in the repository and still
  carry the 1.0.0 page.

### Security
- Imported strategies are read as data only, never run. Every field is checked against a fixed
  list with ranges and decimal limits; unknown keys (including `__proto__`), control and
  direction-changing characters in names, and conditions the provider does not have are refused.
  Names and all stored text are shown as plain text.
- Size limits so a bad file cannot hang the page: imports up to 65,536 characters and 50
  conditions, strategy and backup files up to 1,000,000 characters, at most 500 saved
  strategies.
- The strategy lab limits a run to a few seconds of work and says when it ran fewer sessions.
- The page refuses to run inside another site's frame.
- Fixed a spot where a seed pair log entry was not escaped.
- The page still makes no network requests (content security policy `connect-src 'none'`, no
  inline scripts, no eval).

## 1.0.0 (update #5) - 2026-12-23

First public release: web page on GitHub Pages, Mac app source and Windows app source. Each
Lab release for the apps has a signed update file (`DiceLabs-update-N.dicelab`) that the Mac
and Windows apps install without a rebuild.

### Lab
- Play-money dice with the published HMAC-SHA256 provably fair method: server seed, client
  seed and nonce, 10,001 outcomes (rolls 0.00 to 100.00).
- Seed panel in the usual order: the next server seed is committed (its hash is shown) before
  you choose a client seed; changing the pair reveals the old server seed and every finished
  pair is checked automatically. Includes a "cheating casino" demo that the check catches.
- Built-in strategies: Martingale, Delayed Martingale, Paroli and D'Alembert.
- Conditions editor (checked top to bottom after each bet), save, delete, restore, export and
  import of strategies.
- Bet sizing from a fixed amount, balance divided by a divisor, or a percent of balance, with
  stops that follow the balance and an optional re-base after each profit stop.
- Builders: proportional ladder and risk-parity divisor.
- Stop conditions, plus a "Set stop-loss to N% of balance" button where N can be any value
  from -9999 to 9999 (a result below 0 turns the stop off).
- Side-by-side runs: several strategies at once, on a shared seed pair or each on its own, with
  a results table, chart and seed reveal.
- Balance trend chart with full styling options, earlier sessions in grey, tap or hover to
  read any bet.
- Strategy lab, history with CSV copy, roll verifier, check against real bets, and an entry
  sheet for re-creating a strategy in a site's own autobet editor.
- Settings menu: appearance, chart, play and launch, strategies, backup and restore.
- Launches with every value at 0 unless you choose to bring back the last setup.

### Apps
- Mac: native Swift/AppKit app with App Sandbox and hardened runtime, Lab files built in and
  checked at launch, every web address blocked, no page-to-macOS bridge. Built on your Mac
  with `bash build.sh`.
- Windows: single DiceLabs.exe (x64 and Arm64) using WebView2 in a locked-down mode: content
  served from memory only, every web address, download, pop-up and permission refused.
- Both install signed `.dicelab` updates from File > Install Lab Update (Ed25519 signature,
  exact file set and fingerprints, update number must be higher than any installed before).
