#!/usr/bin/env node
// The bet history in src/index.html (DiceHistory): every bet can be read back exactly as it was played.
// Usage: NODE_PATH=<folder with fake-indexeddb installed>/node_modules node tests/bet_history_test.js
'use strict';
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const E = globalThis.DiceEngine = require(path.join(root, 'src', 'engine.js'));
const page = fs.readFileSync(path.join(root, 'src', 'index.html'), 'utf8');
(0, eval)(page.slice(page.indexOf('/* bet-history-start */'), page.indexOf('/* bet-history-end */')));
const { IDBFactory, IDBKeyRange } = require('fake-indexeddb'); globalThis.IDBKeyRange = IDBKeyRange;
const KEYS = ['nonce', 'roll', 'win', 'dir', 'chance', 'target', 'bet', 'profit', 'balance', 'clientSeed'];
let pass = 0, failN = 0;
const ok = (c, m) => { if (c) pass++; else failN++; console.log((c ? 'ok   ' : 'FAIL ') + m); };

function play(H, N) {
  const s = E.newSession({ base: 1, chance: 49.5, dir: 'under', balance: 1e9, conditions: [
    { trigger: 'every', n: 1, on: 'losses', action: 'increaseBet', value: 100 }, { trigger: 'every', n: 1, on: 'wins', action: 'resetBet', value: 0 },
    { trigger: 'every', n: 7, on: 'bets', action: 'switchOverUnder', value: 0 }] });
  const seeds = { serverSeed: 'history-test', clientSeed: 'c0', nonce: 1 }, run = H.begin({ start: 1e9 }), all = [];
  for (let i = 0; i < N; i++) { const r = E.playBet(s, seeds); if (!r) break; s.history.length = 0; r.clientSeed = seeds.clientSeed; H.add(run, r); all.push(r); if (i % 5000 === 4999) seeds.clientSeed = 'c' + i; }
  return { run, all };
}
async function wrong(H, run, all, step) { let bad = 0; for (let i = 0; i < all.length; i += step) { const x = await H.find(run, i + 1); if (!x || x.seq !== i + 1 || KEYS.some(k => x[k] !== all[i][k])) bad++; } return bad; }

(async () => {
  for (const mode of ['browser', 'memory']) {
    const idb = mode === 'browser' ? new IDBFactory() : null, H = DiceHistory.open({ idb });
    const { run, all } = play(H, 60000); await H.idle();
    ok(H.where === mode && all.length === 60000, mode + ': 60,000 bets played');
    ok(await wrong(H, run, all, 41) === 0, mode + ': bets across the whole run read back exactly');
    ok(await wrong(H, run, all.slice(0, 30), 1) === 0 && !!(await H.find(run, 60000)), mode + ': the first and the last bet are there');
    ok(await H.find(run, 60001) === null && await H.find(run, 0) === null, mode + ': a number outside the run finds nothing');
    let bad = 0; for (let k = 0; k * 64 < all.length; k++) { const part = all.slice(k * 64, k * 64 + 64).map(r => r.balance); if (run.lo[k] !== Math.min(...part) || run.hi[k] !== Math.max(...part) || part[run.loAt[k]] !== run.lo[k] || part[run.hiAt[k]] !== run.hi[k]) bad++; }
    ok(bad === 0, mode + ': the chart outline holds the true low and high of every 64 bets');
    if (!idb) continue;
    ok(H.memBytes === 0 && H.waiting() === 0, 'nothing is left waiting to be stored');
    H.close(run); const two = play(H, 500); await H.idle();
    const B = DiceHistory.open({ idb }); await B.ready;
    ok(B.runs.length === 2 && B.runs[0].n === 60000 && B.runs[1].n === 500 && B.runs[1].no === 2, 'both sessions are there on the next visit, numbered 1 and 2');
    ok(await wrong(B, B.runs[0], all, 97) === 0 && await wrong(B, B.runs[1], two.all, 1) === 0, 'their bets read back exactly on the next visit');
    await B.outline(B.runs[0]); ok(B.runs[0].lo[900] === run.lo[900] && B.runs[0].hiAt[937] === run.hiAt[937], 'and so does the chart outline');
    await B.remove([B.runs[0]]); const C = DiceHistory.open({ idb }); await C.ready;
    ok(C.runs.length === 1 && C.runs[0].n === 500, 'a deleted session is gone, the other one stays');
  }
  // The browser runs out of room part of the way
  const idb = new IDBFactory(); let full = false; const notes = [];
  const H = DiceHistory.open({ idb, memCap: 1500000, notify: w => notes.push(w) }); await H.ready;
  const first = play(H, 20000); await H.idle(); H.close(first.run); await H.idle();
  const put = require('fake-indexeddb').IDBObjectStore.prototype.put;
  require('fake-indexeddb').IDBObjectStore.prototype.put = function () { if (full) { const e = new Error('no space'); e.name = 'QuotaExceededError'; throw e; } return put.apply(this, arguments); };
  full = true; const second = play(H, 40000); await H.idle();
  ok(H.full && notes.includes('room'), 'a full browser is reported');
  ok(await wrong(H, second.run, second.all, 13) === 0 && await wrong(H, first.run, first.all, 101) === 0, 'and no bet is lost: they stay in memory');
  ok(H.blocked() === '', 'betting goes on while memory lasts');
  H.memCap = H.memBytes; ok(/^Betting is paused so that no bet is lost/.test(H.blocked()), 'and pauses with a message when that is full too');
  full = false; await H.remove([first.run]); await H.idle();
  ok(!H.full && H.blocked() === '' && H.memBytes === 0, 'after deleting a session the rest is stored');
  const D = DiceHistory.open({ idb }); await D.ready;
  ok(D.runs.length === 1 && await wrong(D, D.runs[0], second.all, 13) === 0, 'and is there on the next visit');
  console.log('\n' + pass + ' passed, ' + failN + ' failed'); process.exit(failN ? 1 : 0);
})().catch(e => { console.log(e); process.exit(1); });
