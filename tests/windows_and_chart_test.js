#!/usr/bin/env node
// Windows, the balance chart and the History table of src/index.html, in jsdom (which has no real layout:
// dragging and flush edges were checked in a real browser).
// Usage: NODE_PATH=<folder with jsdom installed>/node_modules node tests/windows_and_chart_test.js
'use strict';
const { JSDOM } = require('jsdom'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8'), eng = fs.readFileSync(path.join(root, 'src', 'engine.js'), 'utf8');
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) pass++; else failN++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function open(store) {
  const errs = [], dom = new JSDOM(html.replace('<script src="engine.js"></script>', '<script>' + eng + '</script>'), { url: 'https://example.test/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.scrollTo = w.scrollBy = () => {}; w.Element.prototype.scrollIntoView = function () {}; Object.defineProperty(w, 'crypto', { value: crypto.webcrypto });
      Object.keys(store || {}).forEach(k => w.localStorage.setItem(k, store[k])); w.addEventListener('error', e => errs.push(e.message)); } });
  await wait(150); const w = dom.window, $ = id => w.document.getElementById(id);
  return { w, $, errs, set: (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event('input')); $(id).dispatchEvent(new w.Event('change')); },
    card: id => w.document.querySelector('.card[data-card=' + id + ']'), left: id => Math.round(parseFloat(w.document.querySelector('.card[data-card=' + id + ']').style.left)),
    saved: () => JSON.parse(w.localStorage.getItem('diceLab.settings.v1') || '{}') };
}
(async () => {
  let p = await open(), { w, $ } = p;
  const key = (id, k, shift) => p.card(id).querySelector('h2').dispatchEvent(new w.KeyboardEvent('keydown', { key: k, shiftKey: !!shift, bubbles: true, cancelable: true }));
  ok(['game', 'roll', 'sizing', 'stops', 'seeds'].every(c => p.left(c) === 0), 'left side: Game, Dice roll, Bet sizing, Stop conditions, Seeds');
  ok(['conds', 'run', 'tools', 'compare'].every(c => p.left(c) === p.left('conds') && p.left(c) > 0), 'right side: Strategy, Session, Tools, Side-by-side');
  ok(!$('board').classList.contains('open') && /Unlock/.test($('layLock').textContent), 'windows start locked');
  key('roll', 'ArrowRight'); ok(p.left('roll') === 0, 'a locked window does not move');
  $('layLock').click(); key('roll', 'ArrowRight'); key('roll', 'ArrowRight'); const moved = p.left('roll'); ok(moved > 0, 'an unlocked one does');
  const w0 = parseFloat(p.card('roll').style.width); key('roll', 'ArrowRight', true); key('roll', 'ArrowDown', true); ok(parseFloat(p.card('roll').style.width) > w0 && p.card('roll').classList.contains('sized'), 'and it resizes');
  $('layLock').click(); await wait(50); const kept = JSON.stringify(p.saved()), q = await open({ 'diceLab.settings.v1': kept });
  ok(q.left('roll') === moved && !q.$('board').classList.contains('open'), 'the arrangement is back on the next visit, locked');
  q.$('layReset').click(); q.$('layReset').click(); ok(q.left('roll') === 0, 'Default layout puts every window back');
  const bad = JSON.parse(kept); (bad.v || bad).layout = { wide: { game: { x: -5, w: 1e9, h: 'x', r: 0 }, nope: { x: 1, w: 9, r: 1 }, roll: 'x', __proto__: { w: 1 } }, narrow: 7, pop: { x: 1 } };
  const z = await open({ 'diceLab.settings.v1': JSON.stringify(bad) }); ok(!z.errs.length && z.left('game') === 0 && z.left('roll') === 0, 'a damaged arrangement is repaired, not fatal');

  p.set('bal', '100000'); p.set('base', '1'); $('reset').click();
  for (let i = 0; i < 3; i++) $('turbo').click();
  await wait(120); let c = w.DiceLabDebug.chart();
  ok(c.x0 === 0 && c.x1 === 3000, 'the chart shows all 3,000 bets');
  const bets = w.DiceLabDebug.history(); ok(bets.length === 3000 && bets[0].seq === 1, 'the history holds all 3,000, none dropped');
  const live = c.series.find(s => s.live).pts; ok(live.every(q => q.n === 0 || bets[q.n - 1].balance === q.b), 'every point on the chart is a real bet with its own balance');
  $('trendIn').click(); await wait(60); c = w.DiceLabDebug.chart(); ok(c.zoomed && c.x1 === 3000 && c.x0 === 1500, '+ zooms in on the newest bets');
  $('bet1').click(); await wait(60); c = w.DiceLabDebug.chart(); ok(c.x1 === 3001, 'and keeps following new ones');
  $('trendPos').value = '100'; $('trendPos').dispatchEvent(new w.Event('input')); await wait(60); c = w.DiceLabDebug.chart(); ok(c.x0 === 100, 'the slider moves along');
  $('bet1').click(); await wait(60); ok(w.DiceLabDebug.chart().x0 === 100, 'and the view then stays put');
  $('trendPop').click(); ok(w.DiceLabDebug.chart().mode === 'out' && $('floatLayer').contains($('trendBox')), 'the chart pops out');
  $('trendFull').click(); ok(w.DiceLabDebug.chart().mode === 'full', 'and fills the page');
  // press a point
  const F = w.DiceLabDebug.chart(), pt = F.series.find(s => s.live).pts[40], ev = t => { const e = new w.MouseEvent(t, { bubbles: true, clientX: pt.x, clientY: pt.y, button: 0 }); e.pointerId = 1; e.pointerType = 'mouse'; $('trend').dispatchEvent(e); };
  ev('pointerdown'); ev('pointerup'); await wait(60);
  const row = w.document.querySelector('#hist tr.here'); ok(!!row && +row.cells[0].textContent === pt.n, 'pressing a point opens its bet in the history (' + pt.n + ')');
  ok(w.DiceLabDebug.chart().mode === 'out', 'and leaves the full view, so the bet can be seen'); $('trendBack').click(); ok($('trendHome').contains($('trendBox')), 'the chart goes back in place');
  $('histBet').value = '7'; $('histGo').click(); await wait(30); ok(+w.document.querySelector('#hist tr.here').cells[0].textContent === 7, 'Find bet goes to a bet by number');
  $('histBet').value = '999999'; $('histGo').click(); ok(/has bets 1 to 3,002/.test($('histMsg').textContent), 'and says which numbers exist');
  $('reset').click(); $('bet1').click(); await wait(60);
  const old = w.DiceLabDebug.sessions().find(s => s.n === 3002); $('histRun').value = String(old.id); $('histRun').dispatchEvent(new w.Event('change')); await wait(30);
  ok(+w.document.querySelector('#hist tr').cells[0].textContent === 3002, 'an earlier session can be opened from the list');
  let csv = ''; Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: t => { csv = t; return Promise.resolve(); } } }); $('csvBtn').click(); await wait(50); ok(csv.split('\n').length === 3003, 'the CSV holds all of its bets');
  // long turbo in bursts, and stopping it
  const st = p.saved(); (st.v || st).turboN = 60000; const t = await open({ 'diceLab.settings.v1': JSON.stringify(st) }); t.set('bal', '1e9'); t.set('base', '1'); t.$('reset').click();
  t.$('turbo').click(); ok(/^Stop turbo/.test(t.$('turbo').textContent), 'a long turbo runs in bursts and can be stopped');
  for (let i = 0; i < 400 && /^Stop/.test(t.$('turbo').textContent); i++) await wait(50);
  await wait(80); ok(t.w.DiceLabDebug.sessions().find(s => s.live).n === 60000, 'it plays exactly the number of bets asked for');
  t.$('turbo').click(); t.$('turbo').click(); const n = t.w.DiceLabDebug.sessions().find(s => s.live).n; await wait(100); ok(n < 120000 && t.w.DiceLabDebug.sessions().find(s => s.live).n === n, 'Stop turbo stops it');
  ok(![p, q, z, t].some(x => x.errs.length), 'no page errors ' + [p, q, z, t].map(x => x.errs.join()).join(''));
  console.log('\n' + pass + ' passed, ' + failN + ' failed'); process.exit(failN ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
