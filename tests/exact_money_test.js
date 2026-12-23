/* Payouts, profit and balance keep every decimal; only what is shown is rounded to 8 decimals.
   Bet sizes are still rounded to 8 decimals at each change.
     node tests/exact_money_test.js                                                              */
const path = require('path');
const E = require(path.join(process.argv[2] || path.join(__dirname, '..', 'src'), 'engine.js'));
let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n); };
const make = (o) => E.newSession(Object.assign({ base: 0.00000123, chance: 90, dir: 'under', balance: 1, conditions: [], stopProfit: 0, stopLoss: 0, maxBets: 0 }, o));
const play = (s, wins) => { for (const w of wins) E.settle(s, w, null); return s; };

// 90% pays 1.1000x: 0.00000123 wins 0.000000123, which 8 decimals would turn into 0.00000012.
let s = play(make({}), [true]);
ok(s.net === 0.000000123, 'one win adds the exact profit (' + s.net + ')');
s = play(make({}), Array(10).fill(true));
ok(s.net === 0.00000123, 'ten wins add up with nothing lost to rounding (' + s.net + ')');
ok(s.balance === 1.00000123, 'the balance adds up the same way (' + s.balance + ')');
s = play(make({}), Array(100000).fill(true));
ok(s.net === 0.0123, '100,000 wins still add up exactly (' + s.net + ')');
s = play(make({ base: 0.00000001, chance: 98 }), Array(1000).fill(true));
ok(Math.abs(s.net - 0.000000102) < 1e-15, 'the smallest bet wins its small share instead of nothing (' + s.net + ')');

// A mixed run against whole-number arithmetic.
let want = 0n, bad = 0; s = make({ base: 0.00000777, chance: 33.33 });
const m = BigInt(Math.round(E.multiplierFor(33.33) * 10000));
for (let i = 0; i < 50000; i++) {
  const w = (i * 7919) % 3 === 0; E.settle(s, w, null);
  want += w ? 777n * m - 7770000n : -7770000n;
  if (BigInt(Math.round(s.net * 1e12)) !== want) bad++;
}
ok(bad === 0, '50,000 mixed bets match whole-number arithmetic (' + bad + ' wrong)');

// Stops and conditions see the exact profit.
s = play(make({ stopProfit: 0.00000123 }), Array(10).fill(true));
ok(s.stopped && s.bets === 10, 'stop on profit fires on the bet that reaches it exactly');

// Bets keep their 8 decimals at every step: 200, 266, 354, 471, 626, 833.
const seen = []; s = make({ base: 0.000002, chance: 2, conditions: [{ trigger: 'every', n: 1, on: 'losses', action: 'increaseBet', value: 33 }] });
for (let i = 0; i < 6; i++) { seen.push(Math.round(s.bet * 1e12) / 1e4); E.settle(s, false, null); }
ok(seen.join() === '200,266,354,471,626,833', 'a raised bet is still rounded to 8 decimals each time (' + seen + ')');

// Large balances keep working.
s = play(make({ base: 1000.5, chance: 49.5, balance: 5000000 }), [true, false, true]);
ok(s.balance === 5001000.5 && s.net === 1000.5, 'a large balance adds up (' + s.balance + ')');
s = play(make({ base: 0.1, chance: 90, balance: 50000 }), Array(1000).fill(true));
ok(s.balance === 50010, 'small wins on a large balance add up (' + s.balance + ')');

console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
