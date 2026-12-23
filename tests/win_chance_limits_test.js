#!/usr/bin/env node
// Checks the lowest and highest win chance everywhere they matter: payouts, both directions, conditions,
// import, the page's fields, the builder and the AI guide. The limits are read from the engine, so this test
// stays right when they are changed. The provider accepts 0.5% (198x, over 99.50), so that must be allowed.
// Usage: NODE_PATH=<folder with jsdom installed>/node_modules node tests/win_chance_limits_test.js [repo root]
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const read = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');
const html = read('index.html'), eng = read('engine.js'), guide = read('llms.txt'), E = require(path.join(root, 'src', 'engine.js'));
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) pass++; else failN++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const MIN = E.CHANCE_MIN, MAX = E.CHANCE_MAX, lo = Math.round(MIN * 100), hi = Math.round(MAX * 100);
const cfg = (chance, dir, conditions) => ({ base: 1, chance, dir, balance: 1000, conditions: conditions || [], stopProfit: 0, stopLoss: 0, maxBets: 0 });

ok(MIN <= 0.5 && MAX >= 98, 'win chances of 0.5% and 98% are allowed (limits ' + MIN + '% to ' + MAX + '%)');
ok(E.multiplierFor(0.5) === 198 && E.newSession(cfg(0.5, 'over')).chance === 0.5, '0.5% stays 0.5% and pays 198x');
let bad = 0;
for (let c = lo; c <= hi; c++) if (E.multiplierFor(c / 100) !== Number((2n * 99000000n + BigInt(c)) / (2n * BigInt(c))) / 1e4) bad++;
ok(!bad, 'every payout from ' + MIN + '% to ' + MAX + '% is 99 / win chance rounded half up (' + bad + ' wrong)');
bad = 0;
for (const c of [lo, lo + 1, 50, 199, 200, hi - 1, hi].filter(x => x >= lo && x <= hi)) for (const dir of ['under', 'over']) {
  let wins = 0; for (let r = 0; r <= 10000; r++) if (E.isWin(r / 100, E.targetFor(c / 100, dir), dir)) wins++;
  if (wins !== c) bad++;
}
ok(!bad, 'each win chance wins exactly its share of the 10,001 rolls, under and over (' + bad + ' wrong)');
const step = (start, action, value) => { const s = E.newSession(cfg(start, 'under', [{ trigger: 'every', n: 1, on: 'bets', action, value }])); E.settle(s, false, null); return s.chance; };
ok(step(MIN, 'subChance', 1) === MIN && step(MAX, 'addChance', 5) === MAX && step(2.5, 'subChance', 2) === 0.5, 'conditions can go down to 0.5% and are held at the limits');

const example = (guide.match(/^```json\s*([\s\S]*?)```/m) || [])[1];
const w = new JSDOM(html.replace('<script src="engine.js"></script>', '<script>' + eng.replace(/<\/script/g, '<\\/script') + '</script>'), {
  runScripts: 'dangerously', url: 'https://example.test/', pretendToBeVisual: true,
  beforeParse(win) { win.TextEncoder = TextEncoder; win.TextDecoder = TextDecoder; Object.defineProperty(win, 'crypto', { value: crypto.webcrypto }); win.matchMedia = win.matchMedia || (() => ({ matches: false, addEventListener() {}, addListener() {} })); win.HTMLElement.prototype.scrollIntoView = () => {}; }
}).window;
const $ = id => w.document.getElementById(id);
ok(+$('chance').min === MIN && +$('chance').max === MAX && +$('chSlider').min === lo && +$('chSlider').max === hi, 'the page\'s win chance field and slider use the same limits');
const set = (n, v) => { n.value = v; for (const t of ['input', 'change']) n.dispatchEvent(new w.Event(t, { bubbles: true })); };
set($('chance'), '0.5');
ok(/198(\.0+)?/.test(w.document.body.textContent) && +$('chance').value === 0.5 && +$('chSlider').value === 50, 'typing 0.5 is kept, moves the slider and shows 198x');
const rows = (guide.match(/^\| (winChance|`setChance`).*$/gm) || []);
ok(rows.length === 2 && rows.every(r => r.includes('| ' + MIN + ' to ' + MAX)) && guide.includes('stays from ' + MIN + ' to ' + MAX + ' '), 'the AI guide gives the same limits');
ok(!/between 2 and 98|2% to 98%|win chance 2 to 98/.test(html) || MIN === 2, 'no message on the page still gives the old lower limit');
if (example && E.parseImport) {
  const v = JSON.parse(example), put = c => JSON.stringify(Object.assign({}, v, { winChance: c }));
  const good = c => { try { const r = E.parseImport(put(c)); return !!r && r.ok !== false && !(r.errors && r.errors.length); } catch (e) { return false; } };
  ok(good(MIN) && good(0.5) && good(MAX) && !good(0) && !good(+(MAX + 0.01).toFixed(2)), 'import accepts the limits and 0.5%, and refuses 0% and above the highest');
} else ok(false, 'no example strategy found in the AI guide');
console.log('\n' + pass + ' passed, ' + failN + ' failed');
w.close(); process.exit(failN ? 1 : 0);
