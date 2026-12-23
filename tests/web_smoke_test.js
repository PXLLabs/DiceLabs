#!/usr/bin/env node
// Headless smoke test of the DiceLabs page (src/index.html + src/engine.js) in jsdom.
// Usage: NODE_PATH=<folder with jsdom installed>/node_modules node tests/web_smoke_test.js [repo root]
// Checks: the page loads without errors, ships only the four standard strategies, rolls match an
// independent HMAC-SHA256 computation, the stop-loss percentage field works, bets run, and the
// builder, Import button and AI guide link are present while the old Builders panel is gone.
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
const eng = fs.readFileSync(path.join(root, 'src', 'engine.js'), 'utf8');
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) pass++; else failN++; console.log((c ? 'ok   ' : 'FAIL ') + m); };

const dom = new JSDOM(html.replace('<script src="engine.js"></script>', '<script>' + eng + '</script>'), {
  url: 'https://example.test/DiceLabs/', runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder;
    Object.defineProperty(w, 'crypto', { value: crypto.webcrypto }); } });
const w = dom.window, $ = id => w.document.getElementById(id);
const errs = []; w.addEventListener('error', e => errs.push(e.message));
const set = (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event('change')); };

// Independent roll: Standard floor(float * 10001) / 100 from HMAC-SHA256(server, "client:nonce:0").
function roll(ss, cs, n) {
  const b = crypto.createHmac('sha256', ss).update(cs + ':' + n + ':0').digest();
  let f = 0; for (let i = 0; i < 4; i++) f += b[i] / Math.pow(256, i + 1);
  return Math.floor(f * 10001) / 100;
}

setTimeout(() => {
  ok(w.document.title === 'DiceLabs', 'page title is DiceLabs');
  const names = Object.keys(w.DiceEngine.PRESETS).sort();
  ok(JSON.stringify(names) === JSON.stringify(["D'Alembert", 'Delayed Martingale', 'Martingale', 'Paroli'].sort()),
     'built-in strategies are exactly the four standard ones: ' + names.join(', '));
  const opts = [...$('preset').options].map(o => o.textContent).filter(t => !/Choose/.test(t));
  ok(opts.length === 4, 'strategy list shows 4 strategies on a fresh start');
  const text = w.document.body.textContent;
  ok(!$('edgeNote') && !/% per bet/.test(text), 'no house-edge note or return-per-bet line on the page');

  ok(!$('buildLadder') && !$('parityBtn') && !/Risk-parity|proportional ladder/i.test(text), 'the old Builders panel is gone');
  ok(!!$('builderRoot') && !!w.DiceBuilder, 'the strategy builder and optimizer are on the page');
  ok(!!$('stratImport') && $('stratImport').parentNode === $('preset').parentNode.parentNode, 'Import button sits in the strategy list bar');
  ok(!!w.document.querySelector('a[href="llms.txt"]'), 'the page links to the AI guide');
  ok(!/download|releases/i.test(text), 'no download or release links on the page');
  ok(w.localStorage.getItem('diceLab.strategies.v1') === null, 'a fresh browser has no saved strategies');
  // Export to Provider sheet for Martingale
  const sheet = w.DiceEngine.providerSheet({ base: 1, chance: 49.5, dir: 'under', balance: 100, conditions: w.DiceEngine.PRESETS.Martingale.conditions }, {});
  ok(sheet.rows.length === 2 && /^Increase bet amount 100\.00%$/.test(sheet.rows[0].act) && sheet.rows[0].on === "On Every 1 Losses", 'Export to Provider writes the provider\'s entry sheet');

  // Provably fair rolls match an independent computation.
  let same = 0;
  for (let n = 0; n < 50; n++) {
    set('vSS', 'server-seed-test'); set('vCS', 'client-seed-test'); set('vN', String(n)); $('vBtn').click();
    const want = roll('server-seed-test', 'client-seed-test', n).toFixed(2);
    if ($('vOut').textContent.indexOf(want) >= 0) same++;
  }
  ok(same === 50, 'Verify a roll matches independent HMAC-SHA256 for 50 nonces (' + same + '/50)');

  // Stop-loss percentage field.
  set('bal', '1000'); set('base', '1'); set('sizeMode', 'fixed');
  const sl = () => +$('sl').value;
  set('riskPct', '50'); $('risk20').click();
  ok(sl() > 0 && sl() <= 500, 'stop-loss at 50% of 1000 is set (' + sl() + ', minus the largest bet)');
  set('riskPct', '99999'); ok(+$('riskPct').value === 9999, 'percentage above 9999 is held at 9999');
  set('riskPct', '-99999'); ok(+$('riskPct').value === -9999, 'percentage below -9999 is held at -9999');
  set('riskPct', '-50'); $('risk20').click(); ok(sl() === 0, 'negative percentage sets stop-loss to 0 (off)');
  set('riskPct', '9999'); $('risk20').click(); ok(sl() > 99000, 'stop-loss at 9999% of 1000 is set (' + sl() + ')');
  set('sl', '0');

  // Run Martingale.
  const mk = [...$('preset').options].find(o => o.textContent.trim() === 'Martingale');
  ok(!!mk, 'Martingale is in the list');
  if (mk) { set('preset', mk.value); }
  $('reset').click(); $('turbo').click();
  ok(/[1-9]/.test($('sBets').textContent), 'turbo ran bets with Martingale (' + $('sBets').textContent + ')');
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${failN} failed`);
  process.exit(failN ? 1 : 0);
}, 300);
