# Changelog

All notable changes to DiceLabs. Dates are UTC.

## 1.6.1 (web page) - 2026-12-23

### Fixed
- Side-by-side rows no longer say "Running" when nothing is running. They say "Ready for the next bet".
- While the page opens, the History says it is opening the saved bets, not that the browser can't store them.

## 1.6.0 (web page) - 2026-12-23

### Added
- Describe a strategy, an optional and experimental tab. Type a strategy in plain words and a small AI model
  on your own device writes the settings and conditions. DiceLabs checks every line and rolls the results.
- The model (48 MB) is only downloaded when you press the button, from this same site. It is kept in your
  browser until you remove it, and its SHA-256 is shown so you can check the file.

### Security
- The page may now make one request, for that one file from its own site. Everything else stays blocked.
- A model file that does not match the SHA-256 is refused.

### Tests
- New: tests/describe_test.js. tests/security_test.js allows only this one request.

## 1.5.0 (web page) - 2026-12-23

### Added
- "Remember my session", a switch in Session, also in Settings > Play & launch. When it is on, the page
  reopens where you left off: balance, stats, chart, strategy, side-by-side rows, seeds and nonce.
  - It is off by default, and the page never places a bet by itself after reopening.
  - It is kept in the browser's own storage, not in a cookie. The hidden server seed has to be kept with it
    so the rolls carry on, and the page says so beside the switch.
  - With bet tracking off, the balance, stats and seeds still come back. If bets were not saved, the
    chart starts again from the balance you had.
  - With several tabs open, the first one owns the session. The others start fresh and say why.
  - Turning the switch off, or "Start fresh instead", deletes the remembered session. The bet history stays.
  - A damaged save is refused and the page starts as usual.

### Tests
- New: tests/remember_session_test.js.

## 1.4.0 (web page) - 2026-12-23

### Added
- Side-by-side runs have the same chart as the session: it zooms, moves along, pops out and fills the
  page. Both charts can be popped out at once.
- Pressing a point on it opens that exact bet of that row in the History.
- Every bet of every side-by-side row is kept in the History, named by its row. Earlier runs can be
  picked from a list and brought back on the chart. Pressing a row's name opens its bets.
- A "Bet tracking" switch, in Session, Side-by-side runs and History. It is on by default and covers both
  kinds of run. While it is off, bets, balances and stats work as before, but bets are not saved and can't
  be opened or found later. Bets saved before are not touched, and the balance line still goes on.

### Changed
- Turbo for side-by-side rows keeps the page responsive on long runs and can be stopped.
- Large balances are no longer cut off beside the chart.
- Of two points at almost the same place, the chart now opens the one nearest to the pointer.
- Rolls, payouts and conditions are unchanged.

### Fixed
- Import opens a file of saved strategies (what Settings > Strategies > Copy out writes). It said "not valid
  JSON" before. It shows the names first and saves nothing until you confirm. Strategies that can't be used
  are listed with the reason, and a full backup is recognised and opened in Backup & storage.
- Bets played just before the page was reloaded could be missing from the History. They are now stored as
  the page closes.

### Tests
- New: tests/rows_and_tracking_test.js and tests/import_saved_test.js.

## 1.3.0 (web page) - 2026-12-23

### Added
- Every window can be moved and resized with the mouse, a finger or the keyboard. They are locked until
  "Unlock layout" is pressed. The layout is remembered, and "Default layout" puts it back.
- The balance chart can pop out into its own window or fill the page, and it zooms and moves along while
  bets run.
- Pressing a point on the chart opens that exact bet in the History, for earlier sessions too. "Show on
  chart" goes the other way.
- The History keeps every bet of every session, also after the page is closed, and finds any bet by its
  number. Before, only the newest rows stayed and older bets were lost.
- Settings > Backup & storage shows how much the history uses and can delete earlier sessions. If the
  browser runs out of storage the page says so. Bets are never dropped to make room.
- Settings > Appearance: use the whole width of the browser window.

### Changed
- New starting layout. Left: Game, Dice roll, Bet sizing, Stop conditions, Seeds. Right: Strategy,
  Session, Tools, Side-by-side runs.
- Long turbo runs keep the page responsive and can be stopped.
- The CSV button copies the session shown, up to 200,000 bets at a time.
- Rolls, payouts and conditions are unchanged.

### Tests
- New: tests/windows_and_chart_test.js and tests/bet_history_test.js.

## 1.2.5 (web page) - 2026-12-23

### Added
- Multiplier and Roll Under / Roll Over boxes beside the win chance. Changing one updates the others.
  The multiplier goes from 1.0102x (98%) to 9900x (0.01%).

### Changed
- A win chance, multiplier, roll target or Set win chance value outside the limits is kept as typed,
  with "Minimum is" or "Maximum is" under the box. Betting, saving, exporting, the strategy comparison
  and side by side runs of the setup on screen wait until it is changed. Before, the value was moved
  to the limit.
- Import refuses a win chance of 0 or below, and text. Before, it used the one on screen.
- The starting win chance in Settings can go down to 0.01%.

### Tests
- New: tests/limit_boxes_test.js.

## 1.2.4 (web page) - 2026-12-23

### Changed
- Win chance now goes from 0.01% (9900x) to 98% (1.0102x), the provider's own limits. It was 2% to 98%.
- A condition that would take the win chance past either limit now ends the session with "New win
  chance not allowed" and keeps the last allowed win chance. Before, the win chance was held at the
  limit and the session went on. Going below 0.01% was checked against real bets; going above 98% is
  treated the same way but has not been checked.
- Payouts, profit and balance keep every decimal and are rounded only when shown. Bet sizes still
  round to 8 decimals at each change. This replaces the 1.2.1 rule that payouts round first, and the
  warning about bets under 0.000001 is gone.
- Older saved strategies open as before.

### Known difference
- The provider ends a run when the next bet is under the minimum bet for your currency. DiceLabs has
  no currency and no minimum bet, so it plays on.

### Tests
- New: tests/win_chance_limits_test.js, tests/win_chance_stop_test.js, tests/exact_money_test.js.

## 1.2.3 (web page) - 2026-12-23

### Fixed
- The first bet of a seed pair is now nonce 1, not nonce 0, matching real bets checked against a
  revealed server seed. This applies to the live seed pair, the bet counter, automatic seed changes,
  the Strategy lab, side-by-side rows and the builder's check with real rolls.
- Because of this, the same seeds with the First nonce box left at its default now give different
  Strategy lab results than in 1.2.2. Type 0 in First nonce to see the old results.
- Verify a roll still looks up nonce 0 if you type 0; a blank box means nonce 1.
- tests/first_nonce_test.js checks all of this.

## 1.2.2 (web page) - 2026-12-23

### Changed
- The dice site's name no longer appears anywhere in DiceLabs: the page, the AI guide (llms.txt),
  the README, this changelog, the code and the tests. The page now says "the provider". The
  conditions, their wording and their layout are unchanged.
- The conditions test file has a new name: tests/provider_conditions_test.js.

### Removed
- The "Max bet cap" field in Stop conditions. It limited only DiceLabs' own runs, since the
  provider has no such limit. Saved strategies, saved settings and imports that still hold a cap
  open as before, and the cap in them is ignored.

## 1.2.1 (web page) - 2026-12-23

Fixes from a check of the math engine. Rolls and win odds were already right and are unchanged.
Some of the provider's rules are not published (mostly rounding in the last decimal), so DiceLabs follows
them as closely as can be checked, but not every detail is confirmed yet.

### Fixed
- Payouts now round exact halves up. At 70.4% win chance the payout was shown and paid as
  1.4062x and is now 1.4063x; this was the only win chance affected. About 4 in 10,000 winning
  bets were also off by 0.00000001; the payout is now rounded first and the bet taken off after.
- The suggested stop on loss was too high for strategies that raise the bet after losses. With
  Martingale, a balance of 100 and a bet of 1, it suggested about 18 to stay under 20%, but a run
  of losses goes 1, 3, 7, 15 and then 31 lost. The suggestion now follows a run of straight losses
  bet by bet (15 in that example), shows the bets in that run, and points to a provider condition such
  as "On Streak greater than 3 Losses > Reset bet amount" for keeping the bets smaller.
- The strategy builder no longer calls a single bet "proven to be the most reliable". Splitting
  the stop into a few smaller bets can do slightly better; every option still loses money on
  average.
- A percentage with more than 2 decimals, such as 33.333%, is now shown and exported as it is
  played instead of rounded to 33.33%.

### Added
- The Strategy lab warns when the bet is below 0.000001, because at that size every payout is
  rounded to a whole 0.00000001 and the results are skewed.
- tests/engine_accuracy_test.js: checks every payout, 200,000 winning bets and 1,800 rolls against
  separate whole-number and HMAC-SHA256 calculations, and checks the stop on loss advice.

## 1.2.0 (web page) - 2026-12-23

### Changed
- The Strategy lab now plays every bet with real provably fair rolls from a seed pair, the same
  way as a live session: HMAC-SHA256 of the server seed, client seed and nonce. Leave the server
  seed blank for a new random one, or type your own. After a run the lab shows the server seed,
  its hash, the client seed and the nonces each strategy used. The same seeds and settings give
  the same results, and "Use these seeds next time" fills them in. Before, the lab used a fixed
  internal random number generator, so its results did not come from seeds.
- The lab runs in steps with a Stop button, and says how many real bets it rolled. If the
  settings are too large for one run it says so and runs fewer sessions, instead of quietly
  changing anything.
- "Check with real rolls" in the Strategy builder also uses seed pairs now and shows them.
- Conditions now use the provider's own condition editor layout and words. Each condition is a block
  titled "Condition N" with "Bet Condition" or "Profit Condition", an On row and a Do row, and
  Minimize and Delete. A minimized block shows one line such as
  "On Every 1 Losses > Increase bet amount 100.00%", with move up, move down, edit and delete.
  Profit Conditions read On [Balance, Loss or Profit] [Greater than, Greater than or equal to,
  Lower than, Lower than or equal to] [amount]. "Add Condition Block" adds a new one.
  Saved and imported strategies keep working.
- Export to Provider and the AI guide use the same words as the editor.
- The Tools card now sits above the side-by-side runs.
- Plainer wording throughout. The note about realised and expected edge now explains in
  everyday words why a result can land above or below the expected edge, and strategy names
  say what they do ("Raise after losses (Martingale style)").

### Added
- Every column heading in the Strategy lab results (except Strategy, Wagered and Bets) has a
  short description. It opens on hover, on keyboard focus or with a tap.
- tests/provider_conditions_test.js: checks every condition menu against the provider's own options and
  order, the minimized wording of the provider's four strategies, the editor's buttons, and that each
  lab bet matches an independent HMAC-SHA256 roll.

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
