/* A condition that takes the win chance past the lowest or highest stops the session and leaves the
   last allowed win chance in place. Works with any limits.
     node tests/win_chance_stop_test.js                                                              */
const fs = require('fs'), path = require('path');
const src = process.argv[2] || path.join(__dirname, '..', 'src');
const E = require(path.resolve(src, 'engine.js')), LO = E.CHANCE_MIN, HI = E.CHANCE_MAX, WHY = 'New win chance not allowed';
let pass = 0, fail = 0;
const ok = (c, n) => { c ? pass++ : fail++; console.log((c ? 'PASS ' : 'FAIL ') + n); };
const every = (action, value) => ({ trigger: 'every', n: 1, on: 'bets', action, value });
const make = (chance, conditions, more) => E.newSession(Object.assign({ base: 1, chance, dir: 'over', balance: 1000, conditions, stopProfit: 0, stopLoss: 0, maxBets: 0 }, more));
const run = (s, n) => { while (!s.stopped && s.bets < n) E.settle(s, false, null); return s; };
const at = (s, bets, chance, why) => s.bets === bets && s.chance === chance && s.stopped === !!why && s.stopReason === (why || '');
const r2 = (x) => Math.round(x * 100) / 100;

let s = run(make(r2(LO + 1.2), [every('subChance', 1)]), 10);
ok(at(s, 2, r2(LO + 0.2), WHY), 'subtracting past the lowest stops on that bet and keeps ' + r2(LO + 0.2) + '% (' + s.bets + ' bets, ' + s.chance + '%, ' + s.stopReason + ')');
s = run(make(r2(HI - 1.2), [every('addChance', 1)]), 10);
ok(at(s, 2, r2(HI - 0.2), WHY), 'adding past the highest stops the same way (' + s.bets + ' bets, ' + s.chance + '%)');
s = run(make(HI, [every('increaseChance', 10)]), 10);
ok(at(s, 1, HI, WHY), 'raising by a percentage past the highest stops');
s = run(make(LO, [every('decreaseChance', 90)]), 10);
ok(at(s, 1, LO, WHY), 'lowering by a percentage past the lowest stops');
s = run(make(r2(LO + 2), [every('subChance', 1)]), 2);
ok(at(s, 2, LO, ''), 'landing exactly on the lowest is allowed');
s = run(make(r2(HI - 2), [every('addChance', 1)]), 2);
ok(at(s, 2, HI, ''), 'landing exactly on the highest is allowed');
s = run(make(50, [every('setChance', HI + 1)]), 5);
ok(at(s, 1, 50, WHY), 'setting a win chance that is not allowed stops and keeps 50%');
s = run(make(LO, [every('subChance', 1), every('increaseBet', 100), every('resetChance', 0)]), 5);
ok(at(s, 1, LO, WHY) && s.bet === 1, 'no later condition runs after that');
s = run(make(LO, [every('stop', 0), every('subChance', 1)]), 5);
ok(s.stopReason === 'Condition: stop autobet', 'an earlier stop keeps its own reason');
s = run(make(50, [every('subChance', 1), Object.assign(every('setChance', HI + 1), { enabled: false })]), 5);
ok(at(s, 5, 45, ''), 'normal changes and switched-off conditions are untouched');
s = make(LO, [every('subChance', 1)]); E.settle(s, true, null);
ok(s.stopped && s.wins === 1 && s.balance > 1000, 'the bet that led to the stop is still paid');
ok(/stops the session and leaves the last allowed win chance/.test(fs.readFileSync(path.join(src, 'llms.txt'), 'utf8')), 'the AI guide says so');

console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
