#!/usr/bin/env node
// The side-by-side chart, its bets in the History, and the bet tracking switch of src/index.html, in jsdom.
// Usage: NODE_PATH=<folder with jsdom installed>/node_modules node tests/rows_and_tracking_test.js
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
  await wait(150); const w = dom.window, $ = id => w.document.getElementById(id), D = w.DiceLabDebug;
  return { w, $, errs, D, set: (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event('input')); $(id).dispatchEvent(new w.Event('change')); },
    race: () => D.chart('race'), rows: () => D.sessions().filter(s => s.grp),
    track: on => { const x = w.document.querySelector('.recsw input'); if (x.checked !== on) x.click(); },
    press: (id, pt) => ['pointerdown', 'pointerup'].forEach(t => { const e = new w.MouseEvent(t, { bubbles: true, clientX: pt.x, clientY: pt.y, button: 0 }); e.pointerId = 1; e.pointerType = 'mouse'; $(id).dispatchEvent(e); }),
    here: () => { const r = w.document.querySelector('#hist tr.here'); return r ? +r.cells[0].textContent : 0; },
    saved: () => JSON.parse(w.localStorage.getItem('diceLab.settings.v1') || '{}') };
}
(async () => {
  let p = await open(), { $, w, D } = p;
  p.set('bal', '100000'); p.set('base', '1'); $('reset').click();
  const need = 2 - D.lanes().length; for (let i = 0; i < need; i++) $('laneAdd').click();
  const L = D.lanes().length;
  p.set('cmpTurboN', '1500'); $('cmpTurbo').click(); await wait(120);
  let c = p.race(), rows = p.rows();
  ok(rows.length === L && rows.every((r, i) => r.n === 1500 && r.row === i + 1 && r.grp === rows[0].grp), 'every row is kept in the history as a run of its own (' + L + ' rows, 1,500 bets each)');
  ok(new Set(rows.map(r => r.id)).size === L, 'rows started together do not overwrite each other');
  ok(c.series.length === L && c.x1 === 1500, 'the chart draws every row');
  ok(c.series.every(s => { const b = D.history(s.no); return b.length === 1500 && s.pts.every(q => !q.n || b[q.n - 1].balance === q.b); }), 'its points are the real bets of each row');
  $('raceIn').click(); $('raceIn').click(); await wait(60); c = p.race(); ok(c.zoomed && c.x0 === 1125 && c.x1 === 1500, 'the row chart zooms');
  ok(!D.chart().zoomed, 'without touching the session chart');
  $('racePop').click(); $('trendPop').click(); ok(p.race().mode === 'out' && D.chart().mode === 'out', 'both charts can float at once');
  $('raceFull').click(); ok(p.race().mode === 'full', 'the row chart fills the page');
  c = p.race(); const s1 = c.series[1], pt = s1.pts.find((q, i) => i > 10 && c.series.every(s => s === s1 || s.pts.every(z => Math.abs(z.x - q.x) > 4 || Math.abs(z.y - q.y) > 14))) || c.series[L - 1].pts[20], own = c.series.find(s => s.pts.includes(pt));
  p.press('race', pt); await wait(60);
  ok(p.here() === pt.n && $('histRun').value === String(rows.find(r => r.no === own.no).id), 'pressing a point opens that bet of that row (row ' + own.row + ', bet ' + pt.n + ')');
  ok(p.race().mode === 'out', 'and leaves the full view'); ok(/side-by-side row/.test($('histRun').selectedOptions[0].textContent), 'the run is named by its row');
  $('raceBack').click(); $('trendBack').click(); ok($('raceHome').contains($('raceBox')) && $('trendHome').contains($('trendBox')), 'both go back in place');
  $('raceKey').querySelectorAll('button')[0].click(); await wait(30); ok($('histRun').value === String(rows[0].id), 'a name in the legend opens that row in the history');
  // an earlier run
  $('cmpReset').click(); $('cmpBet').click(); await wait(80);
  ok(p.rows().length === L * 2 && p.race().x1 === 1 && $('racePick').options.length === 2, 'after Reset rows the earlier run is kept and listed');
  p.set('racePick', $('racePick').options[1].value); await wait(80); ok(p.race().x1 === 1500 && p.race().series.length === L, 'and can be brought back on the chart');
  $('histBet').value = '77'; $('histGo').click(); await wait(30); $('histChart').click(); await wait(60); c = p.race(); ok(c.x0 < 77 && c.x1 > 77 && !!$('raceMark'), 'Show on chart works for a row of an earlier run');
  $('cmpBet').click(); await wait(60); ok(p.race().x1 === 2, 'betting goes back to the rows on screen');
  // long turbo
  p.set('cmpTurboN', '30000'); $('cmpTurbo').click(); ok(/^Stop turbo/.test($('cmpTurbo').textContent), 'a long turbo of rows runs in bursts and can be stopped');
  await wait(60); $('cmpTurbo').click(); await wait(80); const at = p.race().x1; await wait(120); ok(at > 2000 && at < 30002 && p.race().x1 === at, 'and stops');
  // removing a row keeps its bets
  const before = p.rows().length; w.document.querySelector('#lanes .lane button.danger, #lanes .lane .rm, #lanes .lane button:last-child').click(); await wait(60); ok(p.rows().length === before, 'taking a row away keeps its bets');
  // tracking
  const sw = [...w.document.querySelectorAll('.recsw input:not(#keepSess)')]; ok(sw.length === 3 && sw.every(x => x.checked), 'bet tracking is on by default, with a switch in three places');
  $('reset').click(); $('cmpReset').click(); for (let i = 0; i < 5; i++) $('bet1').click(); const kept0 = D.sessions().length;
  p.track(false); ok(sw.every(x => !x.checked) && /not saved/.test(w.document.querySelector('.recnote').textContent), 'the switches move together and say what off means');
  for (let i = 0; i < 4; i++) $('bet1').click(); $('cmpBet').click(); $('cmpBet').click(); await wait(80);
  let cur = D.sessions().find(s => s.live); ok(cur.n === 9 && cur.kept === 5 && D.history().length === 5, 'with it off bets still count, but are not in the history');
  ok(D.sessions().length === kept0, 'rows played with it off add nothing to the history'); ok(p.race().x1 === 2, 'and still show on their chart');
  ok(D.chart().series.find(s => s.live).pts.length === 10, 'the balance line goes on');
  c = D.chart(); p.press('trend', c.series.find(s => s.live).pts[8]); await wait(60); ok(/tracking off/.test($('trendNote').textContent), 'pressing such a point says why it can\'t be opened');
  p.set('histRun', ''); $('histNewest').click(); await wait(30); const g = w.document.querySelectorAll('#hist tr.gap'); ok(g.length === 1 && /Bets 6 to 9/.test(g[0].textContent), 'the history shows the stretch as one line');
  $('histBet').value = '7'; $('histGo').click(); await wait(30); ok(/tracking off/.test($('histMsg').textContent), 'Find bet says so too');
  p.track(true); $('bet1').click(); $('bet1').click(); await wait(60); cur = D.sessions().find(s => s.live); ok(cur.n === 11 && cur.kept === 7, 'switched back on, bets are kept again');
  let csv = ''; Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: t => { csv = t; return Promise.resolve(); } } }); $('csvBtn').click(); await wait(50); ok(csv.split('\n').length === 8, 'the CSV holds the tracked bets only');
  p.track(false); const q = await open({ 'diceLab.settings.v1': JSON.stringify(p.saved()) }); ok(!q.w.document.querySelector('.recsw input').checked, 'the choice is remembered');
  q.set('bal', '1e9'); q.set('base', '1'); q.$('reset').click(); for (let i = 0; i < 9; i++) q.$('turbo').click(); await wait(200);
  ok(q.D.sessions().every(s => !s.n) && q.D.chart().x1 === 9000, 'a long untracked session draws its line and stores nothing');
  q.track(true); q.$('bet1').click(); await wait(60); cur = q.D.sessions().find(s => s.live); ok(cur.n === 9001 && cur.kept === 1, 'tracking can start in the middle of a session');
  ok(!p.errs.length && !q.errs.length, 'no page errors ' + p.errs.concat(q.errs).slice(0, 3).join(' | '));
  console.log('\n' + pass + ' passed, ' + failN + ' failed'); process.exit(failN ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
