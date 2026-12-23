# Changelog

All notable changes to DiceLabs. Dates are UTC. Each Lab release that changes the page also has
a signed update file (`DiceLabs-update-N.dicelab`) that the Mac and Windows apps install without
a rebuild.

## 1.0.0 (update #5) - 2026-12-23

First public release: web page on GitHub Pages, Mac app source, Windows app (x64 and Arm64)
and a signed update file.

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
