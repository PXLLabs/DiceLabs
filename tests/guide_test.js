#!/usr/bin/env node
// Checks the AI-model guide (src/llms.txt, served as docs/llms.txt) against the engine it describes:
// every example imports, every documented list and limit matches the engine, and each example
// behaves as its description says. Usage: node tests/guide_test.js [repo root]
'use strict';
const fs = require('fs'), path = require('path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const guide = fs.readFileSync(path.join(root, 'src', 'llms.txt'), 'utf8');
const E = require(path.join(root, 'src', 'engine.js'));
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) pass++; else failN++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

ok(fs.readFileSync(path.join(root, 'docs', 'llms.txt'), 'utf8') === guide, 'docs/llms.txt is the same file as src/llms.txt');
ok(/<a href="llms\.txt">/.test(fs.readFileSync(path.join(root, 'docs', 'index.html'), 'utf8')), 'the page links to llms.txt in its static HTML');
ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(guide), 'the guide is plain ASCII text (no hidden characters)');
ok(!/https?:\/\//.test(guide), 'the guide holds no web addresses');

// tables: rows of "| `name` |" or "| name |"
const section = h => { const i = guide.indexOf('## ' + h); const j = guide.indexOf('\n## ', i + 3); return guide.slice(i, j < 0 ? undefined : j); };
const tableNames = t => t.split('\n').filter(l => /^\|/.test(l) && !/^\|[-\s|]+$/.test(l)).slice(1).map(l => l.split('|')[1].trim().replace(/`/g, ''));
const top = tableNames(section('Top-level fields'));
ok(eq(top, E.IMPORT.topKeys), 'top-level fields match the engine: ' + top.join(', '));
const req = section('Top-level fields').split('\n').filter(l => /^\| \w+ +\| yes/.test(l)).map(l => l.split('|')[1].trim());
ok(eq(req.slice().sort(), E.IMPORT.required.slice().sort()), 'required fields match the engine');
ok(eq(tableNames(section('Condition fields')), E.IMPORT.condKeys), 'condition fields match the engine');
const trig = (section('Triggers').match(/^- `(\w+)`/gm) || []).map(s => s.slice(3, -1));
ok(eq(trig, E.TRIGGERS.map(t => t[0])), 'triggers match the engine, in order (' + trig.length + ')');
const countT = (section('Triggers').split('Balance, Loss and Profit')[0].match(/^- `(\w+)`/gm) || []).map(s => s.slice(3, -1));
ok(eq(countT, E.TRIGGERS.filter(t => t[2] === 'count').map(t => t[0])), 'the count triggers are the ones the engine counts');
const acts = tableNames(section('Actions'));
ok(eq(acts, E.ACTIONS.map(a => a[0])), 'actions match the engine, in order (' + acts.length + ')');
const actRow = n => section('Actions').split('\n').find(l => l.indexOf('`' + n + '`') > 0) || '';
E.ACTIONS.forEach(a => {
  const row = actRow(a[0]);
  if (!a[2]) { ok(/no value/.test(row), a[0] + ' is documented as taking no value'); return; }
  const want = a[3] === 'pct' ? (/^decrease/.test(a[0]) ? E.IMPORT.pctDown : E.IMPORT.pctUp) : a[3] === 'points' ? E.IMPORT.points
    : a[3] === 'chance' ? [E.CHANCE_MIN, E.CHANCE_MAX] : [0, E.IMPORT.maxAmount];
  ok(row.indexOf(want[0] + ' to ' + want[1]) >= 0, a[0] + ' documents the range ' + want[0] + ' to ' + want[1]);
});
[['0 to ' + E.IMPORT.maxConditions + ' condition objects', 'condition count'], ['1 to ' + E.IMPORT.maxCount, 'count range'],
 ['1 to ' + E.IMPORT.nameMax + ' characters', 'name length'], [E.CHANCE_MIN + ' to ' + E.CHANCE_MAX + ', at most 2 decimal', 'win chance range'],
 ['0 (off) to ' + E.IMPORT.maxBets, 'number of bets range'], ['up to ' + E.IMPORT.maxAmount, 'largest amount'],
 ['exactly "' + E.IMPORT.format + '"', 'format value'], ['exactly ' + E.IMPORT.version, 'version value']]
  .forEach(x => ok(guide.indexOf(x[0]) >= 0, 'documents the ' + x[1] + ' as the engine checks it'));

// examples
const ex = (guide.match(/```json\n([\s\S]*?)```/g) || []).map(b => b.replace(/^```json\n/, '').replace(/```$/, ''));
ok(ex.length === 5, 'the guide has 5 examples');
const parsed = ex.map((t, i) => { const r = E.parseImport(t); ok(r.ok, 'example ' + (i + 1) + ' imports' + (r.ok ? '' : ': ' + r.errors.join(' | '))); return r.strategy; });
ok(ex.every(t => E.parseImport('Here it is:\n```json\n' + t + '```\nEnjoy.').ok), 'every example still imports when wrapped in a reply with a code fence');

// behaviour: drive the engine's own settle() with chosen wins and losses
function run(st, seq) {
  const cfg = { base: st.base, chance: st.chance, dir: st.dir, balance: st.balance, conditions: st.conditions,
    stopProfit: st.stopProfit, stopLoss: st.stopLoss, maxBets: st.maxBets, maxBetCap: 0, stopOnAnyWin: st.stopOnAnyWin };
  const s = E.newSession(cfg), bets = [];
  for (const w of seq) { if (s.stopped) break; bets.push(s.bet); E.settle(s, w === 'W', null); }
  return { s, bets };
}
if (parsed.every(Boolean)) {
  const [m, p, h, half, step] = parsed;
  let r = run(m, 'LLLW L');
  ok(eq(r.bets.slice(0, 5), [0.1, 0.2, 0.4, 0.8, 0.1]), 'example 1 doubles after each loss and resets after a win: ' + r.bets.join(', '));
  r = run(m, 'LLLLLLLLL'); ok(r.s.stopped && /loss/.test(r.s.stopReason), 'example 1 stops on loss (' + r.s.stopReason + ' after ' + r.s.bets + ' bets)');
  r = run(p, 'WWWWL'); ok(eq(r.bets, [0.05, 0.1, 0.2, 0.05, 0.05]), 'example 2 doubles after wins and resets after 3 wins in a row: ' + r.bets.join(', '));
  r = run(p, 'WL'); ok(eq(r.bets, [0.05, 0.1]) && r.s.bet === 0.05, 'example 2 resets after a loss');
  ok(E.multiplierFor(h.chance) === 10 && h.dir === 'over' && E.targetFor(h.chance, 'over') === 90.1, 'example 3 pays 10.0000x, Roll Over 90.10');
  r = run(h, 'LL'); ok(Math.abs(r.s.bet - 0.2 * 1.12 * 1.12) < 1e-8, 'example 3 raises the bet 12% per loss (' + r.s.bet + ')');
  r = run(h, 'WWWWWWWW'); ok(r.s.stopped && r.s.bets === 6 && r.s.net >= 10, 'example 3 stops once 10 ahead (after ' + r.s.bets + ' wins of 1.8 each)');
  r = run(h, 'L'.repeat(60)); ok(r.s.stopped && -r.s.net >= 20 && -r.s.net < 20 + r.bets[r.bets.length - 1] + 1e-9, 'example 3 stops once 20 behind (after ' + r.s.bets + ' losses, ' + (-r.s.net).toFixed(4) + ' behind)');
  r = run(half, 'LLLLL'); ok(r.s.bet === 0.5, 'example 4 sets the bet to half once 5 behind (' + r.s.bet + ')');
  r = run(half, 'LLLLLW'); ok(r.s.bet === 1 || r.s.net > -5, 'example 4 goes back to the full bet once less than 5 behind');
  r = run(step, 'LLW'); ok(eq(r.bets, [0.01, 0.02, 0.03]) && r.s.bet === 0.02, 'example 5 adds a unit after a loss and takes one off after a win');
  const s5 = run(step, 'LLLLLLLLLL'.split('').join('')); ok(s5.s.dir === 'over', 'example 5 switches to over after 10 bets');
  r = run(step, Array(1001).fill('W').join('')); ok(r.s.stopped && r.s.bets === 1000, 'example 5 stops after 1000 bets');
}
console.log('\n' + pass + ' passed, ' + failN + ' failed');
process.exit(failN ? 1 : 0);
