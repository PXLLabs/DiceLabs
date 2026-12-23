#!/usr/bin/env node
// Win chance 0.01% to 98%, multiplier 1.0102x to 9900x and the matching roll targets, at every place a value
// can get in: the three boxes, the slider, condition values, import, saving, exports, side by side runs, the
// strategy builder. A typed value outside the limits stays as typed, shows a message and turns betting off.
// Usage: NODE_PATH=<folder with jsdom installed>/node_modules node tests/limit_boxes_test.js [repo root]
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const read = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');
const html = read('index.html'), eng = read('engine.js'), E = require(path.join(root, 'src', 'engine.js'));
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) pass++; else failN++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const open = store => {
  const w = new JSDOM(html.replace('<script src="engine.js"></script>', '<script>' + eng.replace(/<\/script/g, '<\\/script') + '</script>'), {
    runScripts: 'dangerously', url: 'https://example.test/', pretendToBeVisual: true,
    beforeParse(win) { win.TextEncoder = TextEncoder; win.TextDecoder = TextDecoder; Object.defineProperty(win, 'crypto', { value: crypto.webcrypto }); win.matchMedia = win.matchMedia || (() => ({ matches: false, addEventListener() {}, addListener() {} })); win.HTMLElement.prototype.scrollIntoView = () => {};
      Object.keys(store || {}).forEach(k => win.localStorage.setItem(k, JSON.stringify(store[k]))); }
  }).window;
  return w;
};
const w = open(), $ = id => w.document.getElementById(id), D = w.DiceLabDebug;
const fire = (n, t) => n.dispatchEvent(new w.Event(t, { bubbles: true }));
const type = (n, v) => { n.value = v; fire(n, 'input'); }, set = (n, v) => { type(n, v); fire(n, 'change'); };
const four = () => [$('chance').value, $('mult').value, $('target').value, $('chSlider').value].map(Number).join(' ');
const off = () => ['bet1', 'auto', 'turbo'].every(id => $(id).disabled), on = () => ['bet1', 'auto', 'turbo'].every(id => !$(id).disabled);
set($('bal'), '1000'); set($('base'), '1');

// the edges, from each box, in both directions
set($('dir'), 'over');
set($('chance'), '0.01'); ok(four() === '0.01 9900 99.99 1' && $('roMult').textContent === '9900.0000\u00d7' && on(), '0.01% pays 9900x, Roll Over 99.99');
set($('chance'), '98'); ok(four() === '98 1.0102 2 9800' && $('roTarget').textContent === '2.00' && on(), '98% pays 1.0102x, Roll Over 2.00');
set($('mult'), '9900'); ok(four() === '0.01 9900 99.99 1' && on(), 'typing 9900x gives 0.01%');
set($('mult'), '1.0102'); ok(four() === '98 1.0102 2 9800' && on(), 'typing 1.0102x is accepted and gives 98%');
set($('target'), '99.99'); ok(four() === '0.01 9900 99.99 1' && on(), 'typing Roll Over 99.99 gives 0.01%');
set($('target'), '2'); ok(four() === '98 1.0102 2 9800' && on(), 'typing Roll Over 2.00 gives 98%');
set($('dir'), 'under'); ok(four() === '98 1.0102 98 9800' && $('targetLab').textContent === 'Roll Under', 'turning to Roll Under keeps 98% and moves the target to 98.00');
set($('target'), '0.01'); ok(four() === '0.01 9900 0.01 1' && on(), 'typing Roll Under 0.01 gives 0.01%');
set($('target'), '98'); ok(four() === '98 1.0102 98 9800' && on(), 'typing Roll Under 98 gives 98%');
type($('chSlider'), '1'); ok(four() === '0.01 9900 0.01 1', 'the slider reaches 0.01%');
type($('chSlider'), '9800'); ok(four() === '98 1.0102 98 9800', 'the slider reaches 98%');
set($('mult'), '198'); ok(four() === '0.5 198 0.5 50' && D.cfg().chance === 0.5, '198x gives 0.5%');
set($('mult'), '1.4063'); ok(+$('chance').value === 70.4 && +$('mult').value === 1.4063, '1.4063x gives 70.4%');
let bad = 0; for (let c = 1; c <= 9800; c++) { const m = E.multiplierFor(c / 100); if (E.multiplierFor(E.chanceForMultiplier(m)) !== m) bad++; }
ok(!bad, 'every payout from 0.01% to 98% leads back to itself when typed (' + bad + ' wrong)');

// past the limits
const refuse = (id, v, msg, dir) => {
  set($('dir'), dir || 'under'); set($('chance'), '33'); set($(id), v);
  const t = [$(id).value === v, $(id + 'Err').textContent === msg, off(), D.cfg().chance === 33, ['chance', 'mult', 'target'].every(k => k === id || !$(k + 'Err').textContent)];
  $('turbo').onclick(); $('bet1').onclick(); $('auto').onclick(); t.push(D.history().length === 0, $('auto').textContent === 'Start autoplay');
  ok(t.every(Boolean), id + ' ' + (v || '(empty)') + (id === 'target' ? ' ' + (dir || 'under') : '') + ' is kept, says "' + msg + '" and turns betting off' + (t.every(Boolean) ? '' : ' ' + t + ' ' + $(id + 'Err').textContent));
};
refuse('chance', '0.009', 'Minimum is 0.01%'); refuse('chance', '98.01', 'Maximum is 98%'); refuse('chance', '0', 'Minimum is 0.01%');
refuse('chance', '-5', 'Minimum is 0.01%'); refuse('chance', '', 'Minimum is 0.01%'); refuse('chance', '100', 'Maximum is 98%');
refuse('mult', '1.0101', 'Minimum is 1.0102\u00d7'); refuse('mult', '9900.01', 'Maximum is 9900\u00d7'); refuse('mult', '', 'Minimum is 1.0102\u00d7');
refuse('target', '0', 'Minimum is 0.01'); refuse('target', '98.01', 'Maximum is 98');
refuse('target', '1.99', 'Minimum is 2', 'over'); refuse('target', '100', 'Maximum is 99.99', 'over');
set($('mult'), '3'); ok(on() && !$('multErr').textContent && !$('targetErr').textContent && +$('chance').value === 33, 'an allowed value in any box clears the message and turns betting back on');
set($('dir'), 'under'); set($('target'), '99'); set($('dir'), 'over'); ok(on() && +$('target').value === 67 && !$('targetErr').textContent, 'turning the direction clears a refused target');

// refused value: nothing leaves the page with it
set($('dir'), 'under'); set($('chance'), '98.5');
$('expJson').onclick(); ok($('expOut').value === '' && /Maximum is 98%/.test($('impMsg').textContent), 'JSON export waits for an allowed win chance');
$('expSteps').onclick(); ok($('expOut').value === '', 'the provider export waits too');
$('stratSave').onclick(); $('saveName').value = 'x'; $('saveGo').onclick(); ok(/Not saved.*Maximum is 98%/.test($('stratMsg').textContent), 'saving is refused with the reason');
set($('chance'), '98'); $('expJson').onclick(); let j = JSON.parse($('expOut').value);
ok(j.winChance === 98 && j.multiplier === 1.0102 && j.target === 98, 'JSON export at 98%');
$('expSteps').onclick(); ok(/1\.0102/.test($('expOut').value) && /98\.00/.test($('expOut').value), 'provider export at 98%');
set($('chance'), '0.01'); $('expSteps').onclick(); ok(/9900\.0000/.test($('expOut').value), 'provider export at 0.01% shows 9900x');

// import box, and strategies kept from before
const imp = o => { $('expOut').value = JSON.stringify(Object.assign({ conditions: [] }, o)); $('expImport').onclick(); return /^Loaded/.test($('impMsg').textContent); };
ok(imp({ winChance: 0.01 }) && four() === '0.01 9900 0.01 1' && imp({ winChance: 98, direction: 'over' }) && four() === '98 1.0102 2 9800', 'import takes 0.01% and 98%');
ok([0.009, 98.01, 0, -1, 'abc'].every(v => !imp({ winChance: v })) && +$('chance').value === 98, 'import refuses 0.009, 98.01, 0, below 0 and text');
const sc = v => ({ conditions: [{ trigger: 'every', n: 1, on: 'bets', action: 'setChance', value: v }] });
ok(imp(sc(0.01)) && imp(sc(98)) && !imp(sc(0.009)) && !imp(sc(98.01)), 'import holds Set win chance to the same limits');
set($('chance'), '98.5'); ok(imp({ winChance: 50 }) && on() && !$('chanceErr').textContent, 'a loaded strategy clears a refused value');

// condition value
$('clearCond').onclick(); $('addCond').onclick();
const act = () => $('conds').querySelector('select[aria-label="Action"]'), val = () => $('conds').querySelector('input[aria-label="Value"]');
set(act(), 'setChance');
const cond = (v, msg) => { set(val(), v); const e = $('conds').querySelector('.lim').textContent; return e === msg && val().value === (msg ? v : (+v).toFixed(2)) && (msg ? off() : on()); };
ok(cond('0.009', 'Minimum is 0.01%') && cond('98.01', 'Maximum is 98%') && cond('0.01', '') && cond('98', ''), 'a Set win chance value is kept, explained and turns betting off outside the limits');
set(val(), '99'); $('saveAs').classList.remove('show'); $('stratSave').onclick(); $('saveName').value = 'y'; $('saveGo').onclick(); ok(/^Not saved/.test($('stratMsg').textContent), 'a setup with such a condition is not saved');
$('labRun').onclick(); ok(/Maximum is 98%/.test($('labMsg').textContent), 'the strategy comparison waits for an allowed value');

// side by side with the setup on screen
$('clearCond').onclick(); set($('chance'), '99');
const add = [...w.document.querySelectorAll('button')].find(b => /add/i.test(b.id) && /cmp|lane/i.test(b.id));
$('preset').value = ''; if (add) add.onclick(); $('cmpBet').onclick();
ok(D.lanes().length > 0 && D.lanes().every(l => l.seq === 0 && /Maximum is 98%/.test(l.status)), 'side by side does not run the setup on screen while a value is refused');
set($('chance'), '0.01'); $('cmpReset').onclick(); $('cmpBet').onclick(); ok(D.lanes().every(l => l.seq === 1 && l.cfg.chance === 0.01), 'and runs it at 0.01%');

// real bets at both edges
for (const c of ['0.01', '98']) { set($('chance'), c); $('reset').onclick(); $('turbo').onclick(); ok(D.history().length > 0, 'bets run at ' + c + '%'); }

// saved strategies and settings from the browser
const cs = { name: 'low', chance: 0.01, dir: 'over', conditions: [], sizing: { mode: 'fixed' } };
const w2 = open({ 'diceLab.strategies.v1': { user: [Object.assign({ id: 'a' }, cs), Object.assign({ id: 'b' }, cs, { name: 'high', chance: 98.01 })], hidden: [] }, 'diceLab.settings.v1': { launchChance: 0.01 } });
const o2 = [...w2.document.getElementById('preset').options].map(o => o.textContent);
ok(o2.includes('low') && !o2.includes('high') && +w2.document.getElementById('chance').value === 0.01, 'a saved strategy and the starting win chance can be 0.01%; a saved 98.01% is refused');
const C = w.DiceBuilder || w.DiceBuilderCore, spec = c => ({ chance: c, dir: 'under', base: 1, conditions: [] });
if (C && C.checkSpec) ok(C.checkSpec(spec(0.01)).ok && C.checkSpec(spec(98)).ok && !C.checkSpec(spec(0.009)).ok && !C.checkSpec(spec(98.01)).ok, 'the strategy builder has the same limits');
else ok(false, 'builder not found: ' + Object.keys(w).filter(k => /dice/i.test(k)));
console.log('\n' + pass + ' passed, ' + failN + ' failed');
w.close(); w2.close(); process.exit(failN ? 1 : 0);
