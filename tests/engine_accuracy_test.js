#!/usr/bin/env node
// Checks the engine's arithmetic and the page's stop-loss advice against calculations that do not use
// the engine: whole-number (BigInt) arithmetic, Node's own HMAC-SHA256, and sums worked by hand.
// Usage: NODE_PATH=<folder with jsdom installed>/node_modules node tests/engine_accuracy_test.js [repo root]
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
const eng = fs.readFileSync(path.join(root, 'src', 'engine.js'), 'utf8');
const E = require(path.join(root, 'src', 'engine.js'));
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) pass++; else failN++; console.log((c ? 'ok   ' : 'FAIL ') + m); };

// 1. Every payout: 99 / win chance to 4 decimals, exact halves up.
let bad = [];
for (let c = Math.round(E.CHANCE_MIN * 100); c <= Math.round(E.CHANCE_MAX * 100); c++) {
  const want = Number((2n * 99000000n + BigInt(c)) / (2n * BigInt(c))) / 1e4;   // c is the win chance x 100
  if (E.multiplierFor(c / 100) !== want) bad.push((c / 100) + '% gives ' + E.multiplierFor(c / 100) + ', not ' + want);
}
ok(!bad.length, 'all payouts are 99 / win chance rounded half up' + (bad.length ? ': ' + bad.slice(0, 3).join('; ') : ''));

// 2. One published example: the provider's method, checked by a third party against the provider's own calculator.
ok(E.diceRoll('e8df2cc3b9ccb583ce5ea92336842387', '83e27f682128eb1852b048203dfd6931', 1).roll === 71.5, 'a published roll (71.50) comes out the same');

// 3. Rolls against Node's HMAC-SHA256, both ways the engine makes them.
const roll = (s, c, n) => Number(BigInt(crypto.createHmac('sha256', s).update(c + ':' + n + ':0').digest().readUInt32BE(0)) * 10001n >> 32n);
bad = 0;
for (let i = 0; i < 300; i++) {
  const s = crypto.randomBytes(1 + i % 90).toString('hex'), c = 'c'.repeat(i % 130), r = E.makeRoller(s, c);
  for (const n of [0, 1, 99, 100, i * 7919, 4294967296 + i]) { const w = roll(s, c, n); if (r(n) !== w || E.diceRoll(s, c, n).rollInt !== w) bad++; }
}
ok(bad === 0, '1,800 rolls with seeds of many lengths match Node (' + bad + ' wrong)');

// 4. Money keeps every decimal: payout = bet x multiplier, not rounded, in whole 0.000000000001s.
bad = 0;
const E12 = 1000000000000;
for (let i = 0; i < 200000; i++) {
  const units = 1 + crypto.randomInt(5000000), c = Math.round(E.CHANCE_MIN * 100) + crypto.randomInt(Math.round((E.CHANCE_MAX - E.CHANCE_MIN) * 100) + 1);
  const m = (2n * 99000000n + BigInt(c)) / (2n * BigInt(c)), want = Number(BigInt(units) * (m - 10000n));
  const s = E.newSession({ base: units / 1e8, chance: c / 100, dir: 'under', balance: 1000, conditions: [], stopProfit: 0, stopLoss: 0, maxBets: 0 });
  E.settle(s, true, null);
  if (Math.round(s.net * E12) !== want || Math.round(s.balance * E12) !== 1000 * E12 + want) bad++;
}
ok(bad === 0, '200,000 winning bets pay the exact amount, with no rounding (' + bad + ' wrong)');

// 5. A condition is shown with the number it plays with.
ok(/33\.333%$/.test(E.condText({ trigger: 'every', n: 1, on: 'losses', action: 'increaseBet', value: 33.333 }).act), '33.333% is written as 33.333%, not 33.33%');
ok(/100\.00%$/.test(E.condText({ trigger: 'every', n: 1, on: 'losses', action: 'increaseBet', value: 100 }).act), '100% is still written as 100.00%');

// 6. The page's advice on stops.
const dom = new JSDOM(html.replace(/<script[^>]*src="[^"]*engine\.js[^"]*"[^>]*><\/script>/, () => '<script>' + eng + '</script>'),
  { runScripts: 'dangerously', url: 'https://localhost/', beforeParse(w) { w.TextEncoder = TextEncoder; Object.defineProperty(w, 'crypto', { value: crypto.webcrypto }); w.matchMedia = w.matchMedia || (() => ({ matches: false, addEventListener() {}, addListener() {} })); } });
setTimeout(() => {
  const d = dom.window.document, $ = id => d.getElementById(id);
  const set = (id, v) => { const e = $(id); e.value = v; ['input', 'change'].forEach(t => e.dispatchEvent(new dom.window.Event(t, { bubbles: true }))); };
  const hint = () => $('slhint').textContent;
  set('bal', '100'); set('base', '1'); set('riskPct', '20');
  ok(/your bet stays at 1\.00\./.test(hint()) && /set stop on loss to about 20\.00\./.test(hint()), 'flat betting: bets stay at 1 and the stop is about 20');
  const mk = [...$('preset').options].find(o => o.textContent.trim() === 'Martingale'); set('preset', mk.value);
  set('bal', '100'); set('base', '1');
  // By hand: doubling after each loss loses 1, 3, 7, 15, then 31. The largest of those totals at or under 20 is 15.
  ok(/your bets go 1\.00, 2\.00, 4\.00, 8\.00, 16\.00\./.test(hint()) && /set stop on loss to about 15\.00\./.test(hint()), 'Martingale: bets 1, 2, 4, 8, 16 and a stop of about 15 (not 18, which a losing run passes at 31)');
  ok(!/cap/i.test(hint()) && /On Streak greater than 3 Losses > Reset bet amount/.test(hint()), 'the advice names a provider condition, not a bet cap the provider does not have');
  $('risk20').click();
  ok(+$('sl').value === 15, 'Set stop-loss to 20% gives 15 for Martingale (' + $('sl').value + ')');
  // Check by playing it: Martingale with stop on loss 15 ends a run of straight losses at exactly 15.
  { const c = { base: 1, chance: 49.5, dir: 'under', balance: 100, conditions: E.PRESETS.Martingale.conditions, stopProfit: 0, stopLoss: 15, maxBets: 0 };
    const s = E.newSession(c); while (!s.stopped) E.settle(s, false, null);
    ok(-s.net === 15, 'played out: Martingale stops at a loss of exactly 15 (' + (-s.net) + ')'); }
  // 7. Stopping after splitting the stop into 10 bets does better than one bet, so one bet is not "the most reliable".
  ok(!/Proven to be the most reliable/.test(html), 'the page does not call one single bet the most reliable way');
  // By hand: +20 / -20, one bet at 2x wins 4950 of 10001 = 49.495%. Two bets of 10: win 20 at 3x (33%), or lose and
  // then win 30 at 4x (24.75%): 0.32997 + 0.67003 x 0.24748 = 49.578%.
  const p3 = E.winOutcomes(33) / 10001, p4 = E.winOutcomes(24.75) / 10001;
  ok(p3 + (1 - p3) * p4 > E.winOutcomes(49.5) / 10001, 'worked example: two bets reach +20 before -20 more often than one');
  console.log(`\n${pass} passed, ${failN} failed`); process.exit(failN ? 1 : 0);
}, 300);
