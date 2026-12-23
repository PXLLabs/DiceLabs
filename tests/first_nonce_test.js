#!/usr/bin/env node
// The first bet of a seed pair is nonce 1. Checks every place that numbers bets, against Node's own
// HMAC-SHA256, and that a typed 0 still looks up nonce 0.
// Usage: NODE_PATH=<folder with jsdom installed>/node_modules node tests/first_nonce_test.js [repo root]
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const read = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');
const html = read('index.html'), eng = read('engine.js'), E = require(path.join(root, 'src', 'engine.js'));
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) pass++; else failN++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const roll = (s, c, n) => Number(BigInt(crypto.createHmac('sha256', s).update(c + ':' + n + ':0').digest().readUInt32BE(0)) * 10001n >> 32n) / 100;
const wait = ms => new Promise(r => setTimeout(r, ms));

const cfg = { base: 1, chance: 50, dir: 'under', balance: 1000, conditions: [], stopProfit: 0, stopLoss: 0, maxBets: 0 };
if (E.seededJob) {
  const at = n => { const p = { serverSeed: 'abc', clientSeed: 'xyz' }; if (n !== undefined) p.nonce = n; return E.simulate(cfg, 5, 10, p); };
  const a = at(), z = at(0), five = at(5);
  ok(a.firstNonce === 1 && a.lastNonce === 50, 'a batch run with no nonce given plays bets 1 to 50 (' + a.firstNonce + ' to ' + a.lastNonce + ')');
  ok(z.firstNonce === 0 && z.lastNonce === 49 && five.firstNonce === 5, 'a nonce given on purpose is kept, 0 included');
}
const w = new JSDOM(html.replace('<script src="engine.js"></script>', () => '<script>' + eng.replace(/<\/script/g, '<\\/script') + '</script>'), {
  runScripts: 'dangerously', url: 'https://example.test/', pretendToBeVisual: true,
  beforeParse(win) { win.TextEncoder = TextEncoder; win.TextDecoder = TextDecoder; Object.defineProperty(win, 'crypto', { value: crypto.webcrypto }); win.matchMedia = win.matchMedia || (() => ({ matches: false, addEventListener() {}, addListener() {} })); win.HTMLElement.prototype.scrollIntoView = () => {}; }
}).window;
const $ = id => w.document.getElementById(id);
const set = (n, v) => { $(n).value = v; for (const t of ['input', 'change']) $(n).dispatchEvent(new w.Event(t, { bubbles: true })); };
(async () => {
  await wait(300);
  ok($('nonceView').value === '0', 'a new pair shows 0 bets made');
  $('vFill').click(); ok($('vN').value === '1', 'before any bet, "fill" gives nonce 1');
  const client = $('cs').value;
  set('bal', '1000'); set('base', '1'); set('chance', '50');
  for (let i = 0; i < 7; i++) $('bet1').click();
  await wait(400);
  const n = +$('nonceView').value;
  const rows = [...w.document.querySelectorAll('#hist tr')].map(r => [...r.children].map(c => c.textContent));
  $('rotate').click(); await wait(50);
  $('vFill').click();
  ok(n === 7 && $('vCS').value === client && +$('vN').value === n, 'after ' + n + ' bets the counter reads ' + n + ' and the last bet is nonce ' + $('vN').value);
  ok($('nonceView').value === '0' && new RegExp('\\b' + n + ' bets').test($('pairLog').textContent), 'changing the pair restarts the count and logs ' + n + ' bets');
  const ss = $('vSS').value, first = rows.filter(r => /^\d+$/.test(r[1])).sort((a, b) => a[1] - b[1]);
  ok(first.length && first[0][1] === '1' && first.every(r => +r[5] === roll(ss, client, +r[1])), 'the bet list starts at nonce 1 and every roll matches Node (' + first.length + ' bets)');
  const look = v => { set('vSS', 'server'); set('vCS', 'client'); set('vN', v); $('vBtn').click(); return +$('vOut').querySelector('strong').textContent; };
  ok(look('0') === roll('server', 'client', 0) && look('1') === roll('server', 'client', 1) && look('') === roll('server', 'client', 1), 'Verify a roll keeps a typed 0, and a blank box means the first bet');
  $('laneAdd').click(); $('laneAdd').click(); $('cmpBet').click(); $('cmpBet').click(); await wait(300);
  const lanes = w.DiceLabDebug.lanes();
  ok(lanes.length > 1 && lanes.every(l => l.recs.length === 2 && l.recs[0].nonce === 1 && l.recs[1].nonce === 2), 'side-by-side rows start at nonce 1 (' + JSON.stringify(lanes.map(l => l.recs.map(r => r.nonce))) + ')');
  ok(!$('labNonce') || $('labNonce').value === '1', 'the Strategy lab starts at nonce 1');
  ok(/^1,/.test($('rBets').placeholder) && !/<code>0,\d/.test(html), 'the examples for pasted bets start at 1');
  console.log('\n' + pass + ' passed, ' + failN + ' failed');
  w.close(); process.exit(failN ? 1 : 0);
})();
