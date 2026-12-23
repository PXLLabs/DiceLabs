#!/usr/bin/env node
// Import strategy with the page's own files: a list of saved strategies, and a full backup. In jsdom.
// Usage: NODE_PATH=<folder with jsdom installed>/node_modules node tests/import_saved_test.js [a saved-strategies file]
'use strict';
const { JSDOM } = require('jsdom'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8'), eng = fs.readFileSync(path.join(root, 'src', 'engine.js'), 'utf8');
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) pass++; else failN++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function open() {
  const errs = [], dom = new JSDOM(html.replace('<script src="engine.js"></script>', '<script>' + eng + '</script>'), { url: 'https://example.test/', runScripts: 'dangerously', pretendToBeVisual: true,
    beforeParse(w) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.scrollTo = w.scrollBy = () => {}; w.Element.prototype.scrollIntoView = function () {}; Object.defineProperty(w, 'crypto', { value: crypto.webcrypto });
      w.addEventListener('error', e => errs.push(e.message)); } });
  await wait(100); const w = dom.window, $ = id => w.document.getElementById(id);
  const check = t => { $('aiText').value = t; $('aiText').dispatchEvent(new w.Event('input')); $('aiCheck').click(); return $('aiMsg').textContent; };
  return { w, $, errs, check, names: () => [...$('preset').options].filter(o => /^user:/.test(o.value)).map(o => o.textContent), pv: () => $('aiPreview').textContent };
}
(async () => {
  let p = await open(), { w, $ } = p; $('stratImport').click();
  // made-up strategies, saved and copied out the way a visitor does it
  const guide = fs.readFileSync(path.join(root, 'src', 'llms.txt'), 'utf8'), one = JSON.parse(/```json\s*(\{\s*"format"[\s\S]*?)```/.exec(guide)[1]);   // the guide's own example
  const mk = n => JSON.stringify(Object.assign({}, one, { name: n }));
  ['Test one', 'Test two'].forEach(n => { $('aiPanel').classList.contains('show') || $('stratImport').click(); const m = p.check(mk(n)); if (!$('aiAdd')) throw new Error('single import: ' + m); $('aiAdd').click(); });
  ok(p.names().length === 2, 'a single strategy in the import format works as before');
  $('stratImport').click(); ok((p.check('```json\n' + mk('Test three') + '\n```'), !!$('aiAdd')), 'also inside a fenced block');
  $('openSettings').click(); $('stratExp').click(); const list = $('stratBox').value, items = JSON.parse(list); $('bkExp').click(); const backup = $('bkBox').value;
  p = await open(); ({ w, $ } = p); $('stratImport').click();
  for (const [how, text] of [['pasted', list], ['in a fenced block', '```json\n' + list + '\n```'], ['with a byte order mark', '\ufeff' + list]]) {
    const m = p.check(text); ok(/list of 2 saved strategies/.test(m) && /Test one/.test(p.pv()) && /Test two/.test(p.pv()), 'a list of saved strategies is recognised, ' + how); }
  ok(!p.names().length, 'nothing is saved before confirming');
  $('aiAddList').click(); ok(p.names().length === 2 && /Added 2 strategies/.test($('stratMsg').textContent) && !$('aiPanel').classList.contains('show'), 'pressing Add saves them all');
  $('openSettings').click(); $('stratExp').click(); ok(JSON.stringify(JSON.parse($('stratBox').value).map(x => x.conditions)) === JSON.stringify(items.map(x => x.conditions)), 'with the same conditions'); $('setClose').click();
  $('stratImport').click(); p.check(list); ok(/already have one with this name/.test(p.pv()), 'names already in the list are pointed out');
  const m1 = p.check(JSON.stringify(items[0])); ok(/list of 1 saved strategy/.test(m1), 'one saved strategy on its own works too');
  // by file
  Object.defineProperty($('aiFile'), 'files', { configurable: true, value: [new w.File([list], 'strategies.json')] }); $('aiFile').dispatchEvent(new w.Event('change')); await wait(100); ok(/list of 2 saved/.test($('aiMsg').textContent), 'and as a file');
  // partly or wholly unusable
  const bad = [items[0], Object.assign({}, items[1], { name: 'Odd one', conditions: [{ trigger: 'moon', action: 'howl', value: 1 }] }), 7, { name: '<img src=x onerror=alert(1)>' }];
  p.check(JSON.stringify(bad)); ok(/1 of them can be added/.test($('aiMsg').textContent) && /"Odd one": a condition the provider does not have/.test(p.pv()) && /"Item 3": it is not a saved strategy/.test(p.pv()) && !$('aiPreview').querySelector('img'), 'items that can\'t be used are named, with the reason, as plain text');
  let m = p.check(JSON.stringify(bad.slice(1))); ok(/none of them can be used/.test(m) && !/valid JSON/.test(m) && !$('aiAddList'), 'a list with nothing usable says so');
  m = p.check('[]'); ok(/it is empty/.test(m) && !/valid JSON/.test(m), 'so does an empty list');
  m = p.check(JSON.stringify([JSON.parse(mk('Test four'))])); ok(!!$('aiAddList') && /Test four/.test(p.pv()), 'a list in the import format works as well');
  m = p.check('[{"name": "x",]'); ok(/not valid JSON/.test(m), 'text that really is broken still says so');
  // backup
  m = p.check(backup); ok(/full DiceLabs backup/.test(m) && !/valid JSON/.test(m), 'a full backup is recognised'); const n0 = p.names().length;
  $('aiToBackup').click(); ok($('settings').classList.contains('show') && $('bkBox').value === backup && p.names().length === n0, 'and is opened where it belongs, without loading it'); $('bkImp').click(); ok(/Loaded 2 saved/.test($('bkMsg').textContent), 'where it loads');
  if (process.argv[2]) { $('setClose').click(); $('stratImport').click(); const t = fs.readFileSync(process.argv[2], 'utf8'), k = JSON.parse(t).length, was = p.names().length; p.check(t); ok(new RegExp('list of ' + k + ' saved').test($('aiMsg').textContent) && $('aiPreview').querySelectorAll('ul').length === 1, 'the given file: all ' + k + ' can be added'); $('aiAddList').click(); ok(p.names().length === was + k, 'and are'); }
  ok(!p.errs.length, 'no page errors ' + p.errs.slice(0, 3).join(' | '));
  console.log('\n' + pass + ' passed, ' + failN + ' failed'); process.exit(failN ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
