#!/usr/bin/env node
// Checks the condition editor against the provider's own Advanced Bet screens, and the Strategy lab's real
// seeded rolls. Usage: NODE_PATH=<folder with jsdom installed>/node_modules node tests/provider_conditions_test.js [repo root]
// 1. Every menu has the provider's options in the provider's order and words (from the provider's screens, Dec 2026).
// 2. The provider's four strategies read exactly as the provider shows them when minimized.
// 3. In the page: blocks titled "Condition N", minimized summaries, move/edit/delete buttons where the provider
//    has them, the open editor (Bet Condition / Profit Condition, On row, Do row, Minimize, Delete),
//    "Add Condition Block" and "Conditions will be executed in a top down order".
// 4. The Strategy lab rolls every bet from a seed pair (checked against Node's own HMAC-SHA256),
//    shows the seeds, and gives the same results again from the same seeds.
'use strict';
const { JSDOM } = require('jsdom');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const html = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
const eng = fs.readFileSync(path.join(root, 'src', 'engine.js'), 'utf8');
const E = require(path.join(root, 'src', 'engine.js'));
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) pass++; else failN++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const labels = list => list.map(x => x[1]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- 1. menus, as on the provider's screens ----
ok(same(labels(E.MENUS.type), ['Bet Condition', 'Profit Condition']), 'condition types: Bet Condition, Profit Condition');
ok(same(labels(E.MENUS.betOn), ['Every', 'Every streak of', 'First streak of', 'Streak greater than', 'Streak lower than']), 'Bet Condition "On" menu matches the provider');
ok(same(labels(E.MENUS.betOf), ['Wins', 'Losses', 'Bets']), 'Bet Condition counts Wins, Losses, Bets');
ok(same(labels(E.MENUS.subject), ['Balance', 'Loss', 'Profit']), 'Profit Condition subjects: Balance, Loss, Profit');
ok(same(labels(E.MENUS.compare), ['Greater than', 'Greater than or equal to', 'Lower than', 'Lower than or equal to']), 'Profit Condition comparisons match the provider');
ok(same(labels(E.MENUS.action), ['Increase bet amount', 'Decrease bet amount', 'Increase win chance', 'Decrease win chance',
  'Add to bet amount', 'Subtract from bet amount', 'Add to win chance', 'Subtract from win chance', 'Set bet amount',
  'Set win chance', 'Switch over under', 'Reset bet amount', 'Reset win chance', 'Stop autobet']), '"Do" menu has the provider\'s 14 actions in order');
// every subject + comparison is a real engine trigger, and nothing else is
const lvl = [];
E.MENUS.subject.forEach(s => E.MENUS.compare.forEach(c => lvl.push(s[0] + c[0])));
ok(lvl.every(id => E.LEVEL[id]) && Object.keys(E.LEVEL).length === lvl.length, 'every Balance/Loss/Profit comparison exists in the engine, and no others');
ok(E.TRIGGERS.length === E.MENUS.betOn.length + lvl.length, 'the engine has no conditions beyond the provider\'s');

// ---- 2. The provider's strategies, as the provider shows them minimized ----
const want = {
  'Martingale': ['On Every 1 Losses > Increase bet amount 100.00%', 'On Every 1 Wins > Reset bet amount'],
  'Delayed Martingale': ['On Streak greater than 3 Losses > Increase bet amount 100.00%', 'On First streak of 3 Losses > Increase bet amount 100.00%', 'On Every 1 Wins > Reset bet amount'],
  'Paroli': ['On Every 1 Wins > Increase bet amount 100.00%', 'On Streak greater than 3 Wins > Reset bet amount', 'On Every 1 Losses > Reset bet amount'],
  "D'Alembert": ['On Every 1 Wins > Add to bet amount 0.00000001', 'On Every 1 Losses > Subtract from bet amount 0.00000001']
};
Object.keys(want).forEach(n => ok(same(E.PRESETS[n].conditions.map(c => E.condText(c).text), want[n]), n + ' reads as the provider shows it'));
ok(E.condText({ trigger: 'balanceGte', value: 1, action: 'setBet', amount: 0.5 }).text === 'On Balance Greater than or equal to 1.00000000 > Set bet amount 0.50000000', 'a Profit Condition reads On Balance Greater than or equal to ...');
ok(E.condText({ trigger: 'profitBelow', value: -5, action: 'stop' }).text === 'On Loss Greater than 5.00000000 > Stop autobet', 'a negative Profit amount is shown as the same Loss condition');

// the AI guide uses the same words, in the same order
const guide = fs.readFileSync(path.join(root, 'src', 'llms.txt'), 'utf8');
const inOrder = words => { let at = 0; return words.every(x => { const i = guide.indexOf('"' + x + '"', at); if (i < 0) return false; at = i; return true; }); };
ok(inOrder(labels(E.MENUS.type)) && inOrder(labels(E.MENUS.betOn)) && inOrder(labels(E.MENUS.compare)), 'the AI guide names the provider\'s menus in the provider\'s order');
ok(labels(E.MENUS.action).every(a => guide.indexOf('| ' + a + ' ') > 0) && /On Every 1 Losses > Increase bet amount 100\.00%/.test(guide), 'the AI guide lists the provider\'s 14 actions and the minimized wording');

// ---- 3 and 4. the page ----
const dom = new JSDOM(html.replace('<script src="engine.js"></script>', '<script>' + eng + '</script>'), {
  url: 'https://example.test/DiceLabs/', runScripts: 'dangerously', pretendToBeVisual: true,
  beforeParse(w) { w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; Object.defineProperty(w, 'crypto', { value: crypto.webcrypto });
    // a strategy saved by an older version that still holds a largest-bet cap
    w.localStorage.setItem('diceLab.strategies.v1', JSON.stringify({ user: [{ name: 'Old capped', chance: 49.5, dir: 'under', base: 1, cap: 5, refBal: 100, refBase: 1,
      sizing: { mode: 'fixed' }, conditions: [{ trigger: 'every', n: 1, on: 'losses', action: 'increaseBet', value: 100 }] }], hidden: [] })); } });
const w = dom.window, D = w.document, $ = id => D.getElementById(id);
const errs = []; w.addEventListener('error', e => errs.push(e.message));
const set = (el, v) => { el.value = v; el.dispatchEvent(new w.Event('input', { bubbles: true })); el.dispatchEvent(new w.Event('change', { bubbles: true })); };
const visible = () => { const b = D.body.cloneNode(true); b.querySelectorAll('script,style').forEach(x => x.remove()); return b.textContent; };
const blocks = () => [...$('conds').querySelectorAll(':scope > .cb')];
const sums = () => blocks().map(b => (b.querySelector('.cb-sum') || {}).textContent);
const optText = s => [...s.options].map(o => o.textContent);
function roll(ss, cs, n) {
  const b = crypto.createHmac('sha256', ss).update(cs + ':' + n + ':0').digest();
  let f = 0; for (let i = 0; i < 4; i++) f += b[i] / Math.pow(256, i + 1);
  return Math.floor(f * 10001);
}

setTimeout(async () => {
  const order = [...D.querySelectorAll('.card[data-card]')].map(c => c.dataset.card);
  ok(order.indexOf('tools') >= 0 && order.indexOf('tools') < order.indexOf('compare'), 'Tools sits above the side-by-side runs');
  const pick = name => { const o = [...$('preset').options].find(x => x.textContent.trim() === name); set($('preset'), o.value); };
  pick('Delayed Martingale');
  ok(same(sums(), want['Delayed Martingale']), 'Delayed Martingale shows the provider\'s three minimized blocks');
  ok(same(blocks().map(b => b.querySelector('.cb-title').textContent), ['Condition 1', 'Condition 2', 'Condition 3']), 'blocks are titled Condition 1, 2, 3');
  const btns = b => [...b.querySelectorAll('.cb-ctl button')].map(x => x.title);
  ok(same(btns(blocks()[0]), ['Move down', 'Edit', 'Delete']) && same(btns(blocks()[1]), ['Move up', 'Move down', 'Edit', 'Delete']) &&
     same(btns(blocks()[2]), ['Move up', 'Edit', 'Delete']), 'move up / move down / edit / delete appear where the provider has them');
  ok(/Add Condition Block/.test($('addCond').textContent) && /Conditions will be executed in a top down order/.test(visible()), 'Add Condition Block and the top-down line are there');
  // move the first block down
  blocks()[0].querySelector('button[title="Move down"]').click();
  ok(sums()[1] === want['Delayed Martingale'][0], 'Move down swaps the blocks');
  // edit: the open block
  blocks()[0].querySelector('button[title="Edit"]').click();
  let bx = blocks()[0].querySelector('.cb-box');
  ok(!!bx && same([...bx.querySelectorAll('.cb-radio')].map(l => l.textContent.trim()), ['Bet Condition', 'Profit Condition']), 'Edit opens the block with Bet Condition / Profit Condition');
  ok(same([...bx.querySelectorAll('.cb-lab')].map(x => x.textContent), ['On', 'Do']), 'the open block has an On row and a Do row');
  let sel = bx.querySelectorAll('select');
  ok(same(optText(sel[0]), labels(E.MENUS.betOn)) && same(optText(sel[1]), labels(E.MENUS.betOf)) && same(optText(sel[2]), labels(E.MENUS.action)), 'the open Bet Condition shows the provider\'s three menus');
  ok(same([...bx.querySelectorAll('.cb-btns button')].map(x => x.textContent), ['Minimize', 'Delete']), 'Minimize and Delete under the block');
  // switch to Profit Condition
  const prof = bx.querySelector('input[value="profit"]'); prof.checked = true; prof.dispatchEvent(new w.Event('change'));
  bx = blocks()[0].querySelector('.cb-box'); sel = bx.querySelectorAll('select');
  ok(same(optText(sel[0]), ['Balance', 'Loss', 'Profit']) && same(optText(sel[1]), labels(E.MENUS.compare)) && same(optText(sel[2]), labels(E.MENUS.action)), 'Profit Condition shows Balance/Loss/Profit, the comparisons and the actions');
  set(sel[0], 'loss'); bx = blocks()[0].querySelector('.cb-box'); sel = bx.querySelectorAll('select');
  set(sel[1], 'Gte'); bx = blocks()[0].querySelector('.cb-box');
  set(bx.querySelector('.cb-on input'), '25');
  set(bx.querySelector('.cb-do select'), 'stop'); bx = blocks()[0].querySelector('.cb-box');
  ok(!bx.querySelector('.cb-do input'), 'Stop autobet takes no value');
  bx.querySelector('.cb-btns button').click();   // Minimize
  ok(sums()[0] === 'On Loss Greater than or equal to 25.00000000 > Stop autobet', 'the edited block minimizes to the provider\'s wording: ' + sums()[0]);
  const st = w.DiceLabDebug && w.DiceLabDebug.conds ? w.DiceLabDebug.conds() : null;
  // add a block: it opens as a new Bet Condition
  $('addCond').click();
  const nb = blocks()[blocks().length - 1];
  ok(nb.querySelector('.cb-title').textContent === 'Condition 4' && !!nb.querySelector('.cb-box input[value="bet"]:checked'), 'Add Condition Block adds an open Bet Condition as Condition 4');
  set(nb.querySelector('.cb-do select'), 'setChance');
  const vi = blocks()[3].querySelector('.cb-do input'); set(vi, '120');
  ok(+blocks()[3].querySelector('.cb-do input').value === 120 && /Maximum is 98%/.test(blocks()[3].textContent) && $('bet1').disabled, 'Set win chance above 98 is kept, explained and turns betting off');
  blocks()[3].querySelector('.cb-btns button.danger').click();
  ok(blocks().length === 3, 'Delete removes the block');
  // the edited strategy runs: export shows the same words
  $('expSteps') && $('expSteps').click();
  ok(/On Loss Greater than or equal to 25\.00000000 > Stop autobet|On Loss Greater than or equal to 25\.00000000/.test($('expOut').value) && /Stop autobet/.test($('expOut').value), 'Export to Provider uses the same words');

  // ---- 4. Strategy lab on real seeded rolls ----
  pick('Martingale');
  set($('bal'), '100'); set($('base'), '1'); set($('chance'), '49.5');
  set($('labN'), '100'); set($('labB'), '50'); set($('labSS'), 'lab-test-server-seed'); set($('labCS'), 'lab-client'); set($('labNonce'), '7');
  const runLab = () => new Promise(res => { $('labRun').click(); const t = setInterval(() => { if ($('labRun').textContent === 'Run lab') { clearInterval(t); res(); } }, 50); });
  await runLab();
  const first = $('lab').innerHTML, seedsTxt = $('labSeeds').textContent;
  ok(/lab-test-server-seed/.test(seedsTxt) && /lab-client/.test(seedsTxt) && seedsTxt.indexOf(crypto.createHash('sha256').update('lab-test-server-seed').digest('hex')) >= 0,
     'the lab shows the server seed, its hash and the client seed');
  ok(/Rolled [\d,]+ real bets/.test($('labMsg').textContent), 'the lab says how many real bets it rolled');
  ok(/(^|>)7\u2013/.test(first), 'every strategy starts at the chosen nonce (7)');
  await runLab();
  ok($('lab').innerHTML === first, 'the same seeds and settings give the same results');
  set($('labSS'), ''); await runLab();
  ok($('lab').innerHTML !== first && !/lab-test-server-seed/.test($('labSeeds').textContent), 'a blank server seed gives a new random one');
  // the rolls themselves: the engine's batch runner against Node's HMAC-SHA256, bet by bet
  const cfg = { base: 1, chance: 49.5, dir: 'under', balance: 100, conditions: E.PRESETS.Martingale.conditions, stopProfit: 0, stopLoss: 0, maxBets: 0 };
  const r = E.simulate(cfg, 50, 40, { serverSeed: 'abc', clientSeed: 'xyz', nonce: 3 });
  let s = E.newSession(cfg), nonce = 3, nets = [], played = 0, k = 0;
  while (nets.length < 50) {
    if (s.stopped || played >= 40) { nets.push(s.net); s = E.newSession(cfg); played = 0; continue; }
    if (s.bet > s.balance + 1e-9) { s.stopped = true; continue; }
    const ti = Math.round(E.targetFor(s.chance, s.dir) * 100), ri = roll('abc', 'xyz', nonce++);
    E.settle(s, ri < ti, null); played++; k++;
  }
  nets.sort((a, b) => a - b);
  ok(same(nets, r.nets) && r.lastNonce === nonce - 1 && r.bets === k, 'every lab bet is the HMAC-SHA256 roll of its nonce (' + k + ' bets, nonces 3 to ' + r.lastNonce + ')');
  ok(Math.abs(r.expEdge - 0.0101) < 0.0002, 'expected edge is calculated from the odds of the bets played (' + (100 * r.expEdge).toFixed(4) + '%)');
  ok(!/E\.simulate\([^)]*,\s*7\)/.test(html) && !/st\^=st<<13/.test(html + eng), 'no fixed-seed shortcut is left in the page or engine');
  // hover descriptions
  const tips = [...D.querySelectorAll('#labWrap th .hdtip')];
  ok(tips.length >= 9 && tips.every(t => t.getAttribute('tabindex') === '0' && t.querySelector('.hdtipbox').textContent.length > 40), 'lab column headings have descriptions that open on hover, keyboard focus or tap');
  tips[4].click(); ok(tips[4].classList.contains('open'), 'tapping a heading opens its description');
  D.body.click(); ok(!tips[4].classList.contains('open'), 'tapping elsewhere closes it');
  ok(!/heavy-tailed|ladder/i.test(visible()), 'no "heavy-tailed" or "ladder" wording on the page');
  // the largest-bet cap is gone; anything that still holds one opens and the cap is ignored
  ok(!$('cap') && !/max bet cap/i.test(visible()), 'there is no Max bet cap field');
  ok([...$('preset').options].some(o => o.textContent.trim() === 'Old capped'), 'a saved strategy that holds a cap still opens');
  const capS = E.newSession({ base: 1, chance: 0.495, dir: 'under', balance: 1e6, conditions: [{ trigger: 'every', n: 1, on: 'losses', action: 'increaseBet', value: 100, enabled: true }], stopProfit: 0, stopLoss: 0, maxBets: 0, maxBetCap: 5 });
  for (let i = 0; i < 4; i++) E.settle(capS, false, null);
  ok(capS.bet === 16, 'the engine ignores a cap value it is given (bet after 4 losses is ' + capS.bet + ')');
  $('expOut').value = JSON.stringify({ winChance: 49.5, direction: 'under', sizing: { mode: 'fixed', baseBet: 1 }, maxBetCap: 5, conditions: [{ trigger: 'every', n: 1, on: 'losses', action: 'increaseBet', value: 100 }] });
  $('expImport').click();
  ok(!/bad/.test($('impMsg').className), 'an exported strategy that holds a cap still imports (' + $('impMsg').textContent.slice(0, 80) + ')');
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  console.log(`\n${pass} passed, ${failN} failed`);
  process.exit(failN ? 1 : 0);
}, 400);
