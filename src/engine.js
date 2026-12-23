// Dice autobet engine: Standard provably fair rolls + full advanced autobet conditions.
// Browser: window.DiceEngine. Node: require('./engine.js').
(function (root) {
  'use strict';
  var K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  function utf8(str) { return new TextEncoder().encode(String(str)); }
  function sha256(bytes) {
    var l = bytes.length, padded = ((l + 9 + 63) >> 6) << 6;
    var m = new Uint8Array(padded); m.set(bytes); m[l] = 0x80;
    var dv = new DataView(m.buffer);
    dv.setUint32(padded - 4, (l * 8) >>> 0);
    dv.setUint32(padded - 8, Math.floor(l / 0x20000000));
    var h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var w = new Uint32Array(64);
    for (var off = 0; off < padded; off += 64) {
      for (var i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
      for (i = 16; i < 64; i++) {
        var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      var a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
      for (i = 0; i < 64; i++) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
      h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
    }
    var out = new Uint8Array(32), odv = new DataView(out.buffer);
    for (i = 0; i < 8; i++) odv.setUint32(i * 4, h[i]);
    return out;
  }
  function hmacSha256(keyStr, msgStr) {
    var key = utf8(keyStr), msg = utf8(msgStr);
    if (key.length > 64) key = sha256(key);
    var k = new Uint8Array(64); k.set(key);
    var inner = new Uint8Array(64 + msg.length), outer = new Uint8Array(64 + 32);
    for (var i = 0; i < 64; i++) { inner[i] = k[i] ^ 0x36; outer[i] = k[i] ^ 0x5c; }
    inner.set(msg, 64);
    outer.set(sha256(inner), 64);
    return sha256(outer);
  }
  function hex(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16); return s; }
  function sha256Hex(str) { return hex(sha256(utf8(str))); }

  // ---------- the provider's published provably fair steps ----------
  // bytes = HMAC_SHA256(serverSeed, `${clientSeed}:${nonce}:${round}`), 32 per round, read from cursor
  function byteStream(serverSeed, clientSeed, nonce, cursor) {
    var round = Math.floor((cursor || 0) / 32), pos = (cursor || 0) - round * 32, buf = null;
    return function next() {
      if (!buf) buf = hmacSha256(serverSeed, clientSeed + ':' + nonce + ':' + round);
      var v = buf[pos++];
      if (pos === 32) { pos = 0; round++; buf = null; }
      return v;
    };
  }
  function generateFloats(serverSeed, clientSeed, nonce, cursor, count) {
    var next = byteStream(serverSeed, clientSeed, nonce, cursor), out = [];
    for (var n = 0; n < count; n++) {
      var f = 0;
      for (var i = 0; i < 4; i++) f += next() / Math.pow(256, i + 1);
      out.push(f);
    }
    return out;
  }
  // 10,001 outcomes, 0.00 .. 100.00. rollInt (0..10000) is the exact outcome index:
  // all win/lose comparisons use it, so no floating-point boundary errors are possible.
  function diceRoll(serverSeed, clientSeed, nonce) {
    var f = generateFloats(serverSeed, clientSeed, nonce, 0, 1)[0];
    var ri = Math.floor(f * 10001);
    return { float: f, rollInt: ri, roll: ri / 100 };
  }

  // ---------- Game rules ----------
  var HOUSE = 99, CHANCE_MIN = 0.01, CHANCE_MAX = 98;
  function r8(x) { return Math.round(x * 1e8) / 1e8; }
  function r2(x) { return Math.round(x * 100) / 100; }
  function clampChance(c) { return Math.min(CHANCE_MAX, Math.max(CHANCE_MIN, r2(c))); }
  function multiplierFor(chance) { return Math.round((HOUSE / clampChance(chance)) * 10000) / 10000; }
  function targetFor(chance, dir) { var c = clampChance(chance); return dir === 'under' ? c : r2(100 - c); }
  // Compare in integer outcome space: rollInt vs target*100, both exact integers.
  function isWin(roll, target, dir) {
    var ri = Math.round(roll * 100), ti = Math.round(target * 100);
    return dir === 'under' ? ri < ti : ri > ti;
  }
  function winOutcomes(chance) { return Math.round(clampChance(chance) * 100); }
  function rtp(chance) { return multiplierFor(chance) * winOutcomes(chance) / 10001; }

  // ---------- Conditions ----------
  var TRIGGERS = [
    ['every',         'Every',              'count'],
    ['everyStreak',   'Every streak of',    'count'],
    ['firstStreak',   'First streak of',    'count'],
    ['streakGreater', 'Streak greater than','count'],
    ['streakLower',   'Streak lower than',  'count'],
    ['betAbove',      'Bet amount above',   'level'],
    ['betBelow',      'Bet amount below',   'level'],
    ['chanceAbove',   'Win chance above',   'level'],
    ['chanceBelow',   'Win chance below',   'level'],
    ['profitAbove',   'Profit above',       'level'],
    ['profitBelow',   'Profit below',       'level'],
    ['balanceAbove',  'Balance above',      'level'],
    ['balanceBelow',  'Balance below',      'level']
  ];
  var ACTIONS = [
    ['resetBet',       'Reset bet amount',      false],
    ['increaseBet',    'Increase bet by %',     true],
    ['decreaseBet',    'Decrease bet by %',     true],
    ['addUnits',       'Increase bet by units', true],
    ['subUnits',       'Decrease bet by units', true],
    ['setBet',         'Set bet to',            true],
    ['resetChance',    'Reset win chance',      false],
    ['increaseChance', 'Increase chance by %',  true],
    ['decreaseChance', 'Decrease chance by %',  true],
    ['addChance',      'Add chance points',     true],
    ['subChance',      'Deduct chance points',  true],
    ['setChance',      'Set win chance to',     true],
    ['switch',         'Switch over/under',     false],
    ['stop',           'Stop autobet',          false]
  ];

  // The provider's standard autobet strategies only. Every one runs at 49.5% (2.00x) by default and keeps
  // your own bet amount, direction and stops, the way the provider's do. Strategies you make yourself can be
  // saved, exported and imported in Settings > Strategies.
  var PRESETS = {
    'Martingale': { chance:49.5, conditions:[
      { trigger:'every', n:1, on:'losses', action:'increaseBet', value:100 },
      { trigger:'every', n:1, on:'wins', action:'resetBet' } ] },
    // flat for the first two losses in a row, then double on the 3rd loss and every loss after
    'Delayed Martingale': { chance:49.5, conditions:[
      { trigger:'streakGreater', n:2, on:'losses', action:'increaseBet', value:100 },
      { trigger:'every', n:1, on:'wins', action:'resetBet' } ] },
    // double after each win, back to the base bet after a loss or after 3 wins in a row
    'Paroli': { chance:49.5, conditions:[
      { trigger:'every', n:1, on:'wins', action:'increaseBet', value:100 },
      { trigger:'everyStreak', n:3, on:'wins', action:'resetBet' },
      { trigger:'every', n:1, on:'losses', action:'resetBet' } ] },
    "D'Alembert": { chance:49.5, conditions:[
      { trigger:'every', n:1, on:'losses', action:'addUnits', value:1 },
      { trigger:'every', n:1, on:'wins', action:'subUnits', value:1 } ] }
  };

  function fires(c, s, win) {
    switch (c.trigger) {
      case 'betAbove':    return s.bet > c.value;
      case 'betBelow':    return s.bet < c.value;
      case 'chanceAbove': return s.chance > c.value;
      case 'chanceBelow': return s.chance < c.value;
      case 'profitAbove': return s.net > c.value;
      case 'profitBelow': return s.net < c.value;
      case 'balanceAbove': return s.balance > c.value;
      case 'balanceBelow': return s.balance < c.value;
    }
    var n = Math.max(1, Math.floor(c.n || 1));
    if (c.on === 'bets') return s.bets % n === 0;
    if ((c.on === 'wins') !== !!win) return false;
    var streak = win ? s.winStreak : s.lossStreak;
    var total  = win ? s.wins : s.losses;
    switch (c.trigger) {
      case 'every':         return total % n === 0;
      case 'everyStreak':   return streak % n === 0;
      case 'firstStreak':   return streak === n;
      case 'streakGreater': return streak > n;
      case 'streakLower':   return streak < n;
    }
    return false;
  }

  function apply(c, s, cfg) {
    // level triggers keep their threshold in .value, so the action amount lives in .amount
    var v = (c.amount !== undefined && c.amount !== null) ? (+c.amount || 0) : (+c.value || 0);
    switch (c.action) {
      case 'resetBet':       s.bet = r8(cfg.base); break;
      case 'increaseBet':    s.bet = r8(s.bet * (1 + v/100)); break;
      case 'decreaseBet':    s.bet = r8(s.bet * (1 - v/100)); break;
      case 'addUnits':       s.bet = r8(s.bet + v * cfg.base); break;
      case 'subUnits':       s.bet = r8(Math.max(cfg.base, s.bet - v * cfg.base)); break;
      case 'setBet':         s.bet = r8(v); break;
      case 'resetChance':    s.chance = clampChance(cfg.chance); break;
      case 'increaseChance': s.chance = clampChance(s.chance * (1 + v/100)); break;
      case 'decreaseChance': s.chance = clampChance(s.chance * (1 - v/100)); break;
      case 'addChance':      s.chance = clampChance(s.chance + v); break;
      case 'subChance':      s.chance = clampChance(s.chance - v); break;
      case 'setChance':      s.chance = clampChance(v); break;
      case 'switch':         s.dir = s.dir === 'under' ? 'over' : 'under'; break;
      case 'stop':           s.stopped = true; s.stopReason = 'Condition: stop autobet'; break;
    }
  }

  function newSession(cfg) {
    return { cfg:cfg, bet:r8(cfg.base), dir:cfg.dir || 'under', chance:clampChance(cfg.chance || 33),
      balance:cfg.balance, net:0, wagered:0, bets:0, wins:0, losses:0, winStreak:0, lossStreak:0,
      peak:0, drawdown:0, maxBet:0, bestWinStreak:0, worstLossStreak:0,
      stopped:false, stopReason:'', history:[], rotations:0 };
  }

  function settle(s, win, record) {
    var cfg = s.cfg, mult = multiplierFor(s.chance);
    var profit = r8((win ? s.bet * mult : 0) - s.bet);
    if (s.bet > s.maxBet) s.maxBet = s.bet;
    s.balance = r8(s.balance + profit); s.net = r8(s.net + profit); s.wagered = r8(s.wagered + s.bet);
    s.bets++;
    if (win) { s.wins++; s.winStreak++; s.lossStreak = 0; } else { s.losses++; s.lossStreak++; s.winStreak = 0; }
    if (s.winStreak > s.bestWinStreak) s.bestWinStreak = s.winStreak;
    if (s.lossStreak > s.worstLossStreak) s.worstLossStreak = s.lossStreak;
    if (s.net > s.peak) s.peak = s.net;
    if (s.peak - s.net > s.drawdown) s.drawdown = s.peak - s.net;
    if (record) { record.profit = profit; record.balance = s.balance; record.net = s.net; s.history.push(record); }
    var conds = cfg.conditions || [];
    for (var i = 0; i < conds.length; i++) if (conds[i].enabled !== false && fires(conds[i], s, win)) apply(conds[i], s, cfg);
    if (cfg.maxBetCap > 0 && s.bet > cfg.maxBetCap) s.bet = r8(cfg.maxBetCap);
    if (!s.stopped && cfg.stopOnAnyWin && win) { s.stopped = true; s.stopReason = 'Stop on any win'; }
    if (!s.stopped && cfg.stopProfit > 0 && s.net >= cfg.stopProfit) { s.stopped = true; s.stopReason = 'Stop on profit reached'; }
    if (!s.stopped && cfg.stopLoss > 0 && -s.net >= cfg.stopLoss) { s.stopped = true; s.stopReason = 'Stop on loss reached'; }
    if (!s.stopped && cfg.maxBets > 0 && s.bets >= cfg.maxBets) { s.stopped = true; s.stopReason = 'Number of bets reached'; }
    if (!s.stopped && s.bet > s.balance + 1e-9) { s.stopped = true; s.stopReason = 'Balance too low for next bet'; }
  }

  function playBet(s, seeds) {
    if (s.stopped) return null;
    if (s.bet > s.balance + 1e-9) { s.stopped = true; s.stopReason = 'Balance too low for next bet'; return null; }
    var nonce = seeds.nonce;
    var r = diceRoll(seeds.serverSeed, seeds.clientSeed, nonce);
    seeds.nonce++;
    var target = targetFor(s.chance, s.dir), ti = Math.round(target * 100);
    var win = s.dir === 'under' ? r.rollInt < ti : r.rollInt > ti;
    var rec = { n:s.bets+1, nonce:nonce, roll:r.roll, dir:s.dir, target:target, win:win,
                bet:s.bet, chance:s.chance, multiplier:multiplierFor(s.chance) };
    settle(s, win, rec);
    return rec;
  }

  // fast batch run: same conditions, cheap PRNG instead of HMAC (statistics only, not verifiable rolls)
  function simulate(cfg, sessions, maxBets, seed) {
    var st = (seed || 12345) >>> 0;
    function rnd(){ st ^= st<<13; st>>>=0; st ^= st>>17; st ^= st<<5; st>>>=0; return st/4294967296; }
    var out = { sessions:sessions, wagered:0, net:0, bets:0, hitProfit:0, hitLoss:0, bust:0,
                up:0, worst:0, bestStreak:0, nets:[] };
    for (var k = 0; k < sessions; k++) {
      var s = newSession(cfg), guard = 0;
      while (!s.stopped && guard++ < maxBets) {
        if (s.bet > s.balance + 1e-9) { s.stopped = true; s.stopReason = 'Balance too low for next bet'; break; }
        settle(s, rnd() < winOutcomes(s.chance)/10001, null);
      }
      out.wagered += s.wagered; out.net += s.net; out.bets += s.bets; out.nets.push(s.net);
      if (s.stopReason === 'Stop on profit reached') out.hitProfit++;
      if (s.stopReason === 'Stop on loss reached') out.hitLoss++;
      if (s.stopReason === 'Balance too low for next bet') out.bust++;
      if (s.net > 0) out.up++;
      if (-s.net > out.worst) out.worst = -s.net;
      if (s.bestWinStreak > out.bestStreak) out.bestStreak = s.bestWinStreak;
    }
    out.nets.sort(function(a,b){ return a-b; });
    out.median = out.nets[Math.floor(sessions/2)];
    out.p05 = out.nets[Math.floor(sessions*0.05)];
    out.p95 = out.nets[Math.floor(sessions*0.95)];
    out.edge = out.wagered ? -out.net / out.wagered : 0;
    return out;
  }

  function randomHex(n) { var b = new Uint8Array(n); (root.crypto || globalThis.crypto).getRandomValues(b); return hex(b); }

  var api = { sha256Hex:sha256Hex, hmacSha256Hex:function(k,m){ return hex(hmacSha256(k,m)); },
    generateFloats:generateFloats, diceRoll:diceRoll, multiplierFor:multiplierFor, targetFor:targetFor,
    isWin:isWin, winOutcomes:winOutcomes, rtp:rtp, clampChance:clampChance,
    newSession:newSession, settle:settle, playBet:playBet, simulate:simulate, randomHex:randomHex,
    TRIGGERS:TRIGGERS, ACTIONS:ACTIONS, PRESETS:PRESETS, r8:r8,
    CHANCE_MIN:CHANCE_MIN, CHANCE_MAX:CHANCE_MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DiceEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
