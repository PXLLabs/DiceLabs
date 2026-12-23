#!/usr/bin/env node
// "Remember my session" of src/index.html, in jsdom: off by default, brings everything back, never bets by itself.
// Usage: NODE_PATH=<folder with jsdom and fake-indexeddb installed>/node_modules node tests/remember_session_test.js
'use strict';
const { JSDOM } = require('jsdom'), { IDBFactory, IDBKeyRange } = require('fake-indexeddb'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8'), eng = fs.readFileSync(path.join(root, 'src', 'engine.js'), 'utf8');
const KEY = 'diceLab.session.v1', E = require(path.join(root, 'src', 'engine.js'));
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) pass++; else failN++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
// A browser: its storage, its database and its locks outlive the pages opened in it
function browser() { return { store: {}, idb: new IDBFactory(), held: {} }; }
function locks(b, p) {
  return { request: (name, o, fn) => new Promise((yes, no) => {
    let gone = false; o.signal.addEventListener('abort', () => { gone = true; const e = new Error('aborted'); e.name = 'AbortError'; no(e); });
    (function go() { if (gone) return; if (b.held[name]) { setTimeout(go, 10); return; } b.held[name] = p; Promise.resolve(fn({})).then(() => { if (b.held[name] === p) delete b.held[name]; yes(); }); })(); }) };
}
async function open(b) {
  const p = { errs: [] }, dom = new JSDOM(html.replace('<script src="engine.js"></script>', '<script>' + eng + '</script>'), { url: 'https://example.test/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.scrollTo = w.scrollBy = () => {}; w.Element.prototype.scrollIntoView = function () {}; Object.defineProperty(w, 'crypto', { value: crypto.webcrypto });
      w.indexedDB = b.idb; w.IDBKeyRange = IDBKeyRange; w.ArrayBuffer = ArrayBuffer; w.Uint8Array = Uint8Array; w.Uint16Array = Uint16Array; w.Uint32Array = Uint32Array; w.Float64Array = Float64Array; if (b.locks !== false) Object.defineProperty(w.navigator, 'locks', { value: locks(b, p) });
      Object.keys(b.store).forEach(k => w.localStorage.setItem(k, b.store[k])); w.addEventListener('error', e => p.errs.push(e.message)); } });
  const w = p.w = dom.window, $ = p.$ = id => w.document.getElementById(id), D = p.D = w.DiceLabDebug;
  p.set = (id, v) => { $(id).value = v; $(id).dispatchEvent(new w.Event('input')); $(id).dispatchEvent(new w.Event('change')); };
  p.keep = () => { b.store = {}; for (let i = 0; i < w.localStorage.length; i++) b.store[w.localStorage.key(i)] = w.localStorage.getItem(w.localStorage.key(i)); };
  p.leave = async () => { w.dispatchEvent(new w.Event('pagehide')); await D.historyIdle(); await wait(30); p.keep(); Object.keys(b.held).forEach(k => { if (b.held[k] === p) delete b.held[k]; }); errs.push(...p.errs); w.close(); };
  p.back = () => /show/.test($('backMsg').className) ? $('backMsg').textContent : '';
  p.look = () => ({ stats: ['sBal', 'sNet', 'sWag', 'sBets', 'sNext', 'sMax', 'sDD', 'sWS', 'sLS'].map(i => $(i).textContent).join(' '), seeds: [$('cs').value, $('ssHash').textContent, $('ssNextHash').textContent, $('ssShown').textContent, $('nonceView').value, $('cmpHash').textContent, $('pairLog').textContent].join(' '),
    setup: ['bal', 'base', 'sp', 'chance', 'dir', 'preset'].map(i => $(i).value).join(' ') + $('conds').textContent, rows: $('cmpBody').textContent, chart: D.chart().x1 + ' ' + D.chart().series.filter(s => s.live).map(s => s.pts.length), race: JSON.stringify(D.chart('race').series.map(s => s.pts.slice(-1))) });
  p.first = $('histRoom').textContent;   // what the History says before its storage has opened
  for (let i = 0; i < 300 && D.session().waking; i++) await wait(10); await wait(80); return p;
}
const errs = [], diff = (a, b) => Object.keys(a).filter(k => a[k] !== b[k]).join(', ');
(async () => {
  let b = browser(), p = await open(b), { $, D } = p;
  const start = q => { q.set('bal', '100000'); q.set('base', '1'); q.$('reset').click(); };
  ok(!/does not let/.test(p.first) && /kept in this browser/.test($('histRoom').textContent), 'while the saved bets open, the History does not say they cannot be stored: ' + p.first);
  ok(!$('keepSess').checked, 'off by default'); start(p); $('turbo').click(); await p.leave();
  ok(!b.store[KEY], 'while it is off, nothing about the session is kept'); p = await open(b); ok(p.D.session().bets === 0 && !p.back(), 'and the page starts fresh');
  ({ $, D } = p); $('keepSess').click(); ok(p.w.JSON.parse(p.w.localStorage.getItem('diceLab.settings.v1')).launch === 'session' && /server seed/.test($('keepNote').textContent), 'turning it on says that the hidden server seed is kept too');
  await wait(20); ok(!!p.w.localStorage.getItem(KEY), 'and it is remembered from then on');
  p.set('bal', '100000'); p.set('base', '1'); $('preset').value = 'Paroli'; $('preset').dispatchEvent(new p.w.Event('change')); p.set('sp', '90000'); $('reset').click();
  $('turbo').click(); $('rotate').click(); $('turbo').click(); for (let i = 0; i < 3; i++) $('bet1').click();
  while (D.lanes().length < 2) $('laneAdd').click(); p.set('cmpTurboN', '1100'); $('cmpTurbo').click(); await wait(80);
  let a = p.look(), n = D.session(); await p.leave(); p = await open(b); ({ $, D } = p);
  let c = p.look(); ok(a.stats === c.stats && n.bet === D.session().bet, 'balance, stats and next bet come back'); ok(a.seeds === c.seeds && n.nonce === D.session().nonce, 'so do the seeds, the nonce and the finished pairs'); ok(a.setup === c.setup, 'the strategy and the boxes');
  ok(a.chart === c.chart, 'the chart ' + c.chart); ok(a.rows === c.rows && a.race === c.race, 'and the side-by-side rows with their chart'); ok(!diff(a, c), 'nothing differs ' + diff(a, c));
  ok(!/Running/.test(c.rows) && /Ready for the next bet/.test(c.rows), 'no row says it is running when nothing is');
  ok(/Welcome back/.test(p.back()) && /Nothing is running/.test(p.back()), 'the page says so'); await wait(300); ok(!D.session().running && D.session().bets === n.bets, 'and no bet is placed by itself');
  const s = JSON.parse(p.w.localStorage.getItem(KEY)).seeds, r = E.diceRoll(s.serverSeed, s.clientSeed, s.nonce).roll; $('bet1').click();
  const h = D.history(); ok(h[h.length - 1].roll === r && h[h.length - 1].nonce === s.nonce && h.every((x, i) => x.seq === i + 1), 'the next bet carries on with the same seeds and numbers, and the history has no holes'); ok(!p.back(), 'the message goes away');
  $('cmpBet').click(); await wait(30); ok(D.lanes().every(l => l.seq === 1101), 'the rows carry on too'); $('cmpPairs').click(); ok(/good/.test($('cmpMsg').className) && !/MISMATCH/.test($('cmpPairLog').textContent), 'and their rolls still check out when the seeds are revealed');
  // two tabs
  $('turbo').click(); n = D.session().bets; await wait(600); p.keep(); const q = await open(b); ok(q.D.session().bets === 0 && /another tab/.test(q.back()) && /another tab/.test(q.$('keepNote').textContent), 'a second tab starts fresh and says why');
  start(q); q.$('turbo').click(); q.w.dispatchEvent(new q.w.Event('pagehide')); await wait(50); ok(JSON.parse(q.w.localStorage.getItem(KEY)).S.bets === n, 'and does not replace the remembered session'); q.w.close();
  await p.leave(); p = await open(b); ({ $, D } = p); ok(D.session().bets === n, 'which comes back as it was');
  // tracking off
  const track = () => p.w.document.querySelector('.recsw input').click();
  start(p); track(); $('turbo').click(); await wait(50); a = p.look(); await p.leave(); p = await open(b); ({ $, D } = p); c = p.look();
  ok(a.stats === c.stats && a.seeds === c.seeds, 'with tracking off the balance, stats and seeds come back'); ok(/not saved/.test(p.back()) && !D.history().length, 'and the page says that the bets were not saved');
  track(); start(p); $('turbo').click(); track(); $('turbo').click(); await wait(50); a = p.look(); await p.leave(); p = await open(b); ({ $, D } = p); c = p.look(); ok(!diff(a, c), 'tracking turned off half way: all back ' + diff(a, c)); track();
  // damaged saves
  const good = JSON.parse((await p.leave(), b.store[KEY])), bad = [['not a save', '5'], ['no seeds', Object.assign({}, good, { seeds: {} })], ['a text balance', Object.assign({}, good, { S: Object.assign({}, good.S, { balance: '<b>1' }) })], ['an unknown condition', Object.assign({}, good, { conds: [{ trigger: 'x', action: 'y' }] })], ['no rows', Object.assign({}, good, { rows: 7 })]];
  for (const [what, v] of bad) { b.store[KEY] = typeof v === 'string' ? v : JSON.stringify(v); const t = await open(b); ok(/could not be opened/.test(t.back()) && t.D.session().bets === 0 && !t.$('bet1').disabled, 'a damaged save (' + what + ') is refused and the page works'); t.w.close(); b.held = {}; }
  // browsers without locks, and turning it off
  b.store[KEY] = JSON.stringify(good); b.locks = false; p = await open(b); ({ $, D } = p); ok(D.session().bets === good.S.bets, 'a browser without locks brings the session back as well');
  $('keepSess').click(); ok(!p.w.localStorage.getItem(KEY) && !p.back(), 'turning it off deletes it at once'); await p.leave(); ok(!b.store[KEY], 'and it stays deleted'); p = await open(b); ok(p.D.session().bets === 0 && p.D.sessions().length > 0, 'the page starts fresh again; the bet history is untouched');
  errs.push(...p.errs); ok(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
  console.log('\n' + pass + ' passed, ' + failN + ' failed'); process.exit(failN ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
