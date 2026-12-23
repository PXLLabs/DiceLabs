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
  var FIRST_NONCE = 1;   // the provider numbers the first bet of a seed pair 1; 0 is never used by a bet
  function diceRoll(serverSeed, clientSeed, nonce) {
    var f = generateFloats(serverSeed, clientSeed, nonce, 0, 1)[0];
    var ri = Math.floor(f * 10001);
    return { float: f, rollInt: ri, roll: ri / 100 };
  }

  // ---------- Fast roller for batch runs ----------
  // The same roll as diceRoll (HMAC-SHA256 of server seed and "client seed:nonce:0", first 4 bytes),
  // computed with the key's inner and outer pad blocks hashed once, so each nonce costs two SHA-256
  // blocks instead of four and nothing is allocated per roll. Tested against diceRoll and Node crypto.
  function compress(st, buf, off, w) {
    for (var i = 0; i < 16; i++, off += 4) w[i] = (buf[off] << 24) | (buf[off + 1] << 16) | (buf[off + 2] << 8) | buf[off + 3];
    for (i = 16; i < 64; i++) {
      var x = w[i - 15], y = w[i - 2];
      var s0 = ((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3);
      var s1 = ((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    var a = st[0], b = st[1], c = st[2], d = st[3], e = st[4], f = st[5], g = st[6], h = st[7];
    for (i = 0; i < 64; i++) {
      var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      var t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      var t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    st[0] = (st[0] + a) | 0; st[1] = (st[1] + b) | 0; st[2] = (st[2] + c) | 0; st[3] = (st[3] + d) | 0;
    st[4] = (st[4] + e) | 0; st[5] = (st[5] + f) | 0; st[6] = (st[6] + g) | 0; st[7] = (st[7] + h) | 0;
  }
  var IV = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  function makeRoller(serverSeed, clientSeed) {
    var key = utf8(serverSeed); if (key.length > 64) key = sha256(key);
    var pad = new Uint8Array(64), w = new Int32Array(64);
    var ist = new Int32Array(IV), ost = new Int32Array(IV);
    for (var i = 0; i < 64; i++) pad[i] = (key[i] || 0) ^ 0x36; compress(ist, pad, 0, w);
    for (i = 0; i < 64; i++) pad[i] = (key[i] || 0) ^ 0x5c; compress(ost, pad, 0, w);
    var pre = utf8(String(clientSeed) + ':'), P = pre.length;
    var buf = new Uint8Array(((P + 20 + 2 + 9 + 63) >> 6) << 6 || 64), st = new Int32Array(8);
    var obuf = new Uint8Array(64); obuf[32] = 0x80; obuf[62] = 0x03;   // 96 bytes = 768 bits
    buf.set(pre);
    var digits = new Uint8Array(20);
    return function rollInt(nonce) {
      var n = nonce, d = 0;
      do { digits[d++] = 48 + (n % 10); n = Math.floor(n / 10); } while (n > 0);
      var L = P; while (d > 0) buf[L++] = digits[--d];
      buf[L++] = 58; buf[L++] = 48;                       // ":0"
      var blocks = ((L + 9 + 63) >> 6), end = blocks << 6;
      buf[L] = 0x80; for (var j = L + 1; j < end; j++) buf[j] = 0;
      var bits = (64 + L) * 8;
      buf[end - 4] = bits >>> 24; buf[end - 3] = (bits >>> 16) & 255; buf[end - 2] = (bits >>> 8) & 255; buf[end - 1] = bits & 255;
      st.set(ist); for (j = 0; j < blocks; j++) compress(st, buf, j << 6, w);
      for (j = 0; j < 8; j++) { var v = st[j]; obuf[j * 4] = v >>> 24; obuf[j * 4 + 1] = (v >>> 16) & 255; obuf[j * 4 + 2] = (v >>> 8) & 255; obuf[j * 4 + 3] = v & 255; }
      st.set(ost); compress(st, obuf, 0, w);
      return Math.floor(((st[0] >>> 0) / 4294967296) * 10001);
    };
  }

  // ---------- Game rules ----------
  var HOUSE = 99, CHANCE_MIN = 0.01, CHANCE_MAX = 98;   // The provider's own limits: 0.01% (9900x) to 98% (1.0102x)
  // Round half up, as you would by hand. A computer stores some exact halves a hair too low
  // (99 / 70.4 x 10,000 comes out as 14062.499999999998, not 14062.5), so they would round down.
  // The nudge, a few parts in 10^16, only moves those.
  function halfUp(y) { return Math.round(y + Math.abs(y) * 4.5e-16); }
  function r8(x) { return halfUp(x * 1e8) / 1e8; }
  function r2(x) { return halfUp(x * 100) / 100; }
  // Payouts, profit and balance keep every decimal; only what is shown is rounded to 8. A bet has 8
  // decimals and a multiplier 4, so a payout never needs more than 12. This drops the tiny errors a
  // computer adds past those. Very large amounts have no room for 12 decimals, so they keep 10 or 8.
  function exactMoney(x) {
    var a = Math.abs(x), d = a < 9e3 ? 1e12 : a < 9e5 ? 1e10 : 1e8;
    return Math.round(x * d) / d;
  }
  function clampChance(c) { return Math.min(CHANCE_MAX, Math.max(CHANCE_MIN, r2(c))); }
  function multiplierFor(chance) { return halfUp((HOUSE / clampChance(chance)) * 10000) / 10000; }
  // The win chance that pays closest to a typed multiplier (1.0102x is 98%, 9900x is 0.01%)
  function chanceForMultiplier(m) { return clampChance(HOUSE / m); }
  // 'Minimum is ...' or 'Maximum is ...' for a value outside the limits, '' when it is allowed
  function limitText(v, min, max, unit) { return !(v >= min) ? 'Minimum is ' + min + (unit || '') : v > max ? 'Maximum is ' + max + (unit || '') : ''; }
  function targetFor(chance, dir) { var c = clampChance(chance); return dir === 'under' ? c : r2(100 - c); }
  // Compare in integer outcome space: rollInt vs target*100, both exact integers.
  function isWin(roll, target, dir) {
    var ri = Math.round(roll * 100), ti = Math.round(target * 100);
    return dir === 'under' ? ri < ti : ri > ti;
  }
  function winOutcomes(chance) { return Math.round(clampChance(chance) * 100); }
  function rtp(chance) { return multiplierFor(chance) * winOutcomes(chance) / 10001; }

  // ---------- Conditions ----------
  // Exactly the conditions the provider's dice offers (Advanced Bet > Condition), in the provider's own words.
  // 'count' = Bet condition (On <type> <n> <Wins/Losses/Bets>); 'level' = Profit condition
  // (On <Balance/Loss/Profit> <comparison> <amount>). Old saves using profitAbove etc. keep working.
  var TRIGGERS = [
    ['every',         'Every',                               'count'],
    ['everyStreak',   'Every streak of',                     'count'],
    ['firstStreak',   'First streak of',                     'count'],
    ['streakGreater', 'Streak greater than',                 'count'],
    ['streakLower',   'Streak lower than',                   'count'],
    ['balanceAbove',  'Balance Greater than',                'level'],
    ['balanceGte',    'Balance Greater than or equal to',    'level'],
    ['balanceBelow',  'Balance Lower than',                  'level'],
    ['balanceLte',    'Balance Lower than or equal to',      'level'],
    ['lossAbove',     'Loss Greater than',                   'level'],
    ['lossGte',       'Loss Greater than or equal to',       'level'],
    ['lossBelow',     'Loss Lower than',                     'level'],
    ['lossLte',       'Loss Lower than or equal to',         'level'],
    ['profitAbove',   'Profit Greater than',                 'level'],
    ['profitGte',     'Profit Greater than or equal to',     'level'],
    ['profitBelow',   'Profit Lower than',                   'level'],
    ['profitLte',     'Profit Lower than or equal to',       'level']
  ];
  // The provider's subject and comparison for each Profit condition, used to show and export it the way the provider does
  var LEVEL = {
    balanceAbove: ['Balance', 'Greater than'], balanceGte: ['Balance', 'Greater than or equal to'],
    balanceBelow: ['Balance', 'Lower than'],   balanceLte: ['Balance', 'Lower than or equal to'],
    lossAbove:    ['Loss', 'Greater than'],    lossGte:    ['Loss', 'Greater than or equal to'],
    lossBelow:    ['Loss', 'Lower than'],      lossLte:    ['Loss', 'Lower than or equal to'],
    profitAbove:  ['Profit', 'Greater than'],  profitGte:  ['Profit', 'Greater than or equal to'],
    profitBelow:  ['Profit', 'Lower than'],    profitLte:  ['Profit', 'Lower than or equal to']
  };
  // [id, the provider's label, takes a value, kind of value: 'pct' | 'amount' | 'chance' | 'points']
  var ACTIONS = [
    ['increaseBet',    'Increase bet amount',      true,  'pct'],
    ['decreaseBet',    'Decrease bet amount',      true,  'pct'],
    ['increaseChance', 'Increase win chance',      true,  'pct'],
    ['decreaseChance', 'Decrease win chance',      true,  'pct'],
    ['addBet',         'Add to bet amount',        true,  'amount'],
    ['subBet',         'Subtract from bet amount', true,  'amount'],
    ['addChance',      'Add to win chance',        true,  'points'],
    ['subChance',      'Subtract from win chance', true,  'points'],
    ['setBet',         'Set bet amount',           true,  'amount'],
    ['setChance',      'Set win chance',           true,  'chance'],
    ['switch',         'Switch over under',        false, ''],
    ['resetBet',       'Reset bet amount',         false, ''],
    ['resetChance',    'Reset win chance',         false, ''],
    ['stop',           'Stop autobet',             false, '']
  ];

  // The menus of the provider's condition editor (Advanced Bet > Condition), in the provider's order and words.
  // A Bet Condition reads: On <betOn> <whole number> <betOf>. A Profit Condition reads:
  // On <subject> <compare> <amount>; its trigger id is subject + compare id, e.g. 'loss' + 'Gte'.
  // Both then read: Do <action> <value, when the action takes one>.
  var MENUS = {
    type:    [['bet', 'Bet Condition'], ['profit', 'Profit Condition']],
    betOn:   [['every', 'Every'], ['everyStreak', 'Every streak of'], ['firstStreak', 'First streak of'],
              ['streakGreater', 'Streak greater than'], ['streakLower', 'Streak lower than']],
    betOf:   [['wins', 'Wins'], ['losses', 'Losses'], ['bets', 'Bets']],
    subject: [['balance', 'Balance'], ['loss', 'Loss'], ['profit', 'Profit']],
    compare: [['Above', 'Greater than'], ['Gte', 'Greater than or equal to'], ['Below', 'Lower than'], ['Lte', 'Lower than or equal to']],
    action:  ACTIONS.map(function (a) { return [a[0], a[1]]; })
  };
  // A negative Profit amount is the same condition as a positive Loss amount (and the other way round).
  // The provider's amount field takes zero or more, so conditions are shown and exported in that form.
  var FLIP = { profitAbove: 'lossBelow', profitGte: 'lossLte', profitBelow: 'lossAbove', profitLte: 'lossGte',
               lossAbove: 'profitBelow', lossGte: 'profitLte', lossBelow: 'profitAbove', lossLte: 'profitGte' };
  function providerForm(c) {
    if (LEVEL[c.trigger] && FLIP[c.trigger] && (+c.value || 0) < 0) { c.trigger = FLIP[c.trigger]; c.value = -(+c.value); }
    return c;
  }
  function actionValueText(kind, v) {
    v = +v || 0;
    // two decimals as the provider shows, or every decimal the value has, so what you read is what is played
    var t = v.toFixed(2), full = (+t === v ? t : String(r8(v))) + '%';
    return kind === 'pct' ? full : kind === 'amount' ? v.toFixed(8)
      : kind === 'chance' ? clampChance(v).toFixed(2) + '%' : kind === 'points' ? full : '';
  }
  // A condition in the provider's words, as the provider shows a minimized condition block:
  // "On Every 1 Losses > Increase bet amount 100.00%". null for anything the provider does not have.
  function condText(c) {
    c = providerForm({ trigger: c.trigger, n: c.n, on: c.on, action: c.action, value: c.value, amount: c.amount });
    var lvl = LEVEL[c.trigger], act = null, trig = null, i;
    for (i = 0; i < ACTIONS.length; i++) if (ACTIONS[i][0] === c.action) act = ACTIONS[i];
    for (i = 0; i < TRIGGERS.length; i++) if (TRIGGERS[i][0] === c.trigger) trig = TRIGGERS[i];
    if (!act || !trig) return null;
    var on, val = act[2] ? actionValueText(act[3], lvl ? c.amount : c.value) : '';
    if (lvl) on = 'On ' + lvl[0] + ' ' + lvl[1] + ' ' + (+c.value || 0).toFixed(8);
    else on = 'On ' + trig[1] + ' ' + Math.max(1, Math.floor(+c.n || 1)) + ' ' + (c.on === 'bets' ? 'Bets' : c.on === 'wins' ? 'Wins' : 'Losses');
    var doTxt = act[1] + (val ? ' ' + val : '');
    return { kind: lvl ? 'Profit Condition' : 'Bet Condition', on: on, act: doTxt, value: val, text: on + ' > ' + doTxt };
  }

  // The provider's own four strategies, copied condition for condition from the provider's Advanced Bet screen.
  // Like the provider's, they change only the conditions: your bet amount, win chance, direction and
  // stops stay as you set them. Strategies you make yourself can be saved, exported and imported
  // in Settings > Strategies.
  var PRESETS = {
    'Martingale': { conditions:[
      { trigger:'every', n:1, on:'losses', action:'increaseBet', value:100 },
      { trigger:'every', n:1, on:'wins', action:'resetBet' } ] },
    'Delayed Martingale': { conditions:[
      { trigger:'streakGreater', n:3, on:'losses', action:'increaseBet', value:100 },
      { trigger:'firstStreak', n:3, on:'losses', action:'increaseBet', value:100 },
      { trigger:'every', n:1, on:'wins', action:'resetBet' } ] },
    'Paroli': { conditions:[
      { trigger:'every', n:1, on:'wins', action:'increaseBet', value:100 },
      { trigger:'streakGreater', n:3, on:'wins', action:'resetBet' },
      { trigger:'every', n:1, on:'losses', action:'resetBet' } ] },
    "D'Alembert": { conditions:[
      { trigger:'every', n:1, on:'wins', action:'addBet', value:0.00000001 },
      { trigger:'every', n:1, on:'losses', action:'subBet', value:0.00000001 } ] }
  };
  // Conditions and actions from earlier Lab versions that the provider does not have
  var NOT_ON_PROVIDER = { betAbove:1, betBelow:1, chanceAbove:1, chanceBelow:1, addUnits:1, subUnits:1 };

  function fires(c, s, win) {
    switch (c.trigger) {
      // Loss is the session's loss, the opposite of Profit (negative while in profit)
      case 'profitAbove':  return s.net > c.value;
      case 'profitGte':    return s.net >= c.value;
      case 'profitBelow':  return s.net < c.value;
      case 'profitLte':    return s.net <= c.value;
      case 'lossAbove':    return -s.net > c.value;
      case 'lossGte':      return -s.net >= c.value;
      case 'lossBelow':    return -s.net < c.value;
      case 'lossLte':      return -s.net <= c.value;
      case 'balanceAbove': return s.balance > c.value;
      case 'balanceGte':   return s.balance >= c.value;
      case 'balanceBelow': return s.balance < c.value;
      case 'balanceLte':   return s.balance <= c.value;
    }
    if (NOT_ON_PROVIDER[c.trigger]) return false;
    var n = Math.max(1, Math.floor(c.n || 1)), streak, total;
    if (c.on === 'bets') {
      // every bet continues a streak of bets, so a Bets streak is the number of bets so far
      streak = total = s.bets;
    } else {
      if ((c.on === 'wins') !== !!win) return false;
      streak = win ? s.winStreak : s.lossStreak;
      total  = win ? s.wins : s.losses;
    }
    switch (c.trigger) {
      case 'every':         return total % n === 0;
      case 'everyStreak':   return streak % n === 0;
      case 'firstStreak':   return streak === n;
      case 'streakGreater': return streak > n;
      case 'streakLower':   return streak < n;
    }
    return false;
  }

  // A win chance outside the limits is not used: the session stops, and the last allowed one stays.
  // True when that happened, so that no later condition runs.
  function changeChance(s, chance) {
    chance = r2(chance);
    if (chance >= CHANCE_MIN && chance <= CHANCE_MAX) { s.chance = chance; return false; }
    if (!s.stopped) { s.stopped = true; s.stopReason = 'New win chance not allowed'; }
    return true;
  }
  function apply(c, s, cfg) {
    // level triggers keep their threshold in .value, so the action amount lives in .amount
    var v = (c.amount !== undefined && c.amount !== null) ? (+c.amount || 0) : (+c.value || 0);
    switch (c.action) {
      case 'resetBet':       s.bet = r8(cfg.base); break;
      case 'increaseBet':    s.bet = r8(Math.max(0, s.bet * (1 + v/100))); break;
      case 'decreaseBet':    s.bet = r8(Math.max(0, s.bet * (1 - v/100))); break;
      case 'addBet':         s.bet = r8(Math.max(0, s.bet + v)); break;
      case 'subBet':         s.bet = r8(Math.max(0, s.bet - v)); break;
      case 'setBet':         s.bet = r8(Math.max(0, v)); break;
      case 'resetChance':    s.chance = clampChance(cfg.chance); break;
      case 'increaseChance': return changeChance(s, s.chance * (1 + v/100));
      case 'decreaseChance': return changeChance(s, s.chance * (1 - v/100));
      case 'addChance':      return changeChance(s, s.chance + v);
      case 'subChance':      return changeChance(s, s.chance - v);
      case 'setChance':      return changeChance(s, v);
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
    var profit = exactMoney((win ? s.bet * mult : 0) - s.bet);   // the payout is not rounded
    if (s.bet > s.maxBet) s.maxBet = s.bet;
    s.balance = exactMoney(s.balance + profit); s.net = exactMoney(s.net + profit); s.wagered = r8(s.wagered + s.bet);
    s.bets++;
    if (win) { s.wins++; s.winStreak++; s.lossStreak = 0; } else { s.losses++; s.lossStreak++; s.winStreak = 0; }
    if (s.winStreak > s.bestWinStreak) s.bestWinStreak = s.winStreak;
    if (s.lossStreak > s.worstLossStreak) s.worstLossStreak = s.lossStreak;
    if (s.net > s.peak) s.peak = s.net;
    if (s.peak - s.net > s.drawdown) s.drawdown = s.peak - s.net;
    if (record) { record.profit = profit; record.balance = s.balance; record.net = s.net; s.history.push(record); }
    var conds = cfg.conditions || [];
    for (var i = 0; i < conds.length; i++) if (conds[i].enabled !== false && fires(conds[i], s, win) && apply(conds[i], s, cfg)) break;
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
  // ---------- Batch runs on real seeded rolls ----------
  // Plays sessions one after another on one seed pair, exactly as the provider does: every bet is the
  // HMAC-SHA256 roll of the server seed and "client seed:nonce:0", and the nonce goes up by one per
  // bet, carrying on from one session to the next. The same seeds and settings always give the same
  // results. Works in pieces: step(ms) plays for about ms milliseconds and returns, so a page can show
  // progress and stay responsive. Each bet also adds its own expected result (bet x (multiplier x
  // win chance - 1)), so the expected edge is calculated from the very bets that were played.
  // pair: { serverSeed, clientSeed, nonce }  (a fresh random pair when left out; nonce starts at FIRST_NONCE)
  function seededJob(cfg, sessions, maxBets, pair) {
    pair = pair || {};
    var serverSeed = pair.serverSeed ? String(pair.serverSeed) : randomHex(32);
    var clientSeed = pair.clientSeed !== undefined && pair.clientSeed !== '' ? String(pair.clientSeed) : randomHex(5);
    var nonce0 = isFinite(parseFloat(pair.nonce)) ? Math.max(0, Math.floor(+pair.nonce)) : FIRST_NONCE, nonce = nonce0, roll = makeRoller(serverSeed, clientSeed);
    var cap = maxBets > 0 ? Math.floor(maxBets) : Infinity;
    var out = { sessions:0, wagered:0, net:0, bets:0, hitProfit:0, hitLoss:0, bust:0, up:0, worst:0, bestStreak:0,
                unfinished:0, nets:[], ev:0, serverSeed:serverSeed, serverSeedHash:sha256Hex(serverSeed),
                clientSeed:clientSeed, firstNonce:nonce0, nextNonce:nonce0 };
    var s = null, played = 0;
    function endSession() {
      if (!s.stopped) out.unfinished++;   // still running after maxBets bets
      out.sessions++; out.wagered += s.wagered; out.net += s.net; out.bets += s.bets; out.nets.push(s.net);
      if (s.stopReason === 'Stop on profit reached') out.hitProfit++;
      if (s.stopReason === 'Stop on loss reached') out.hitLoss++;
      if (s.stopReason === 'Balance too low for next bet') out.bust++;
      if (s.net > 0) out.up++;
      if (-s.net > out.worst) out.worst = -s.net;
      if (s.bestWinStreak > out.bestStreak) out.bestStreak = s.bestWinStreak;
      s = null;
    }
    function step(ms) {
      var t0 = Date.now(), k = 0;
      while (out.sessions < sessions) {
        if (!s) { s = newSession(cfg); played = 0; }
        while (!s.stopped && played < cap) {
          if (s.bet > s.balance + 1e-9) { s.stopped = true; s.stopReason = 'Balance too low for next bet'; break; }
          var ti = Math.round(targetFor(s.chance, s.dir) * 100), ri = roll(nonce++);
          var p = winOutcomes(s.chance) / 10001;
          out.ev += s.bet * (multiplierFor(s.chance) * p - 1);
          settle(s, s.dir === 'under' ? ri < ti : ri > ti, null);
          played++;
          if ((++k & 1023) === 0 && Date.now() - t0 >= ms) { out.nextNonce = nonce; return status(); }
        }
        endSession();
        if (Date.now() - t0 >= ms) break;
      }
      out.nextNonce = nonce;
      return status();
    }
    function status() {
      return { done: out.sessions >= sessions, progress: sessions ? out.sessions / sessions : 1, out: out };
    }
    // the summary figures; call when done (or to see the sessions that have run so far)
    function result() {
      var o = {}, n = out.sessions;
      for (var key in out) if (key !== 'nets') o[key] = out[key];
      var nets = out.nets.slice().sort(function (a, b) { return a - b; });
      o.nets = nets;
      o.lastNonce = out.nextNonce - 1;
      o.median = n ? nets[Math.floor(n / 2)] : 0;
      o.p05 = n ? nets[Math.floor(n * 0.05)] : 0;
      o.p95 = n ? nets[Math.floor(n * 0.95)] : 0;
      o.edge = o.wagered ? -o.net / o.wagered : 0;          // what the dice did
      o.expEdge = o.wagered ? -o.ev / o.wagered : 0;        // calculated from each bet's odds
      return o;
    }
    return { step: step, result: result, out: out };
  }
  function simulate(cfg, sessions, maxBets, pair) {
    var j = seededJob(cfg, sessions, maxBets, pair); while (!j.step(Infinity).done) {} return j.result();
  }

  function randomHex(n) { var b = new Uint8Array(n); (root.crypto || globalThis.crypto).getRandomValues(b); return hex(b); }

  // ---------- Export to Provider ----------
  // Turns a Lab setup into the provider's own Advanced Bet entries: game settings, every condition in
  // the provider's wording and order, the Lab's stops written as Profit conditions, and anything
  // the player has to do by hand (or that the provider cannot do at all).
  // extras: { name, startBalance, sizing:{mode:'fixed'|'div'|'pct', val}, rebase, rotate:{mode,n} }
  function providerSheet(cfg, extras) {
    extras = extras || {};
    var a8 = function (x) { return (+x || 0).toFixed(8); };
    var pc = function (x) { x = +x || 0; var t = x.toFixed(2); return (+t === x ? t : String(r8(x))) + ' %'; };
    var ch = clampChance(cfg.chance), dir = cfg.dir === 'over' ? 'over' : 'under';
    var rows = [], cannot = [], steps = [];
    function addRow(c, why) {
      var t = NOT_ON_PROVIDER[c.trigger] || NOT_ON_PROVIDER[c.action] ? null : condText(c);
      if (!t) {
        cannot.push('A condition using "' + (c.trigger) + ' / ' + (c.action) + '" is not something the provider has, so it is left out.');
        return;
      }
      rows.push({ kind: t.kind, on: t.on, act: t.act, why: why || '' });
    }
    (cfg.conditions || []).forEach(function (c) { if (c.enabled !== false) addRow(c); });
    // the Lab checks these after the conditions, in this order, which is what the provider does with
    // condition blocks placed at the bottom of the list
    if (cfg.stopOnAnyWin) addRow({ trigger: 'every', n: 1, on: 'wins', action: 'stop' }, 'the Lab\u2019s Stop on any win');
    if (cfg.stopProfit > 0) addRow({ trigger: 'profitGte', value: cfg.stopProfit, action: 'stop' }, 'the Lab\u2019s stop on profit');
    if (cfg.stopLoss > 0) addRow({ trigger: 'lossGte', value: cfg.stopLoss, action: 'stop' }, 'the Lab\u2019s stop on loss');

    var sz = extras.sizing || { mode: 'fixed' }, bal = +extras.startBalance || +cfg.balance || 0;
    steps.push('Before you start: on the provider\u2019s Dice, open Auto, choose Create Strategy, give it a name, add the conditions above in the same order, and save it.');
    steps.push('Each time: choose the strategy under Select Strategy, set the Bet Amount, Number of Bets, ' +
      (dir === 'under' ? 'Roll Under' : 'Roll Over') + ' and Win Chance shown above, then press Start Autobet.');
    var usesBal = (cfg.conditions || []).some(function (c) { return c.enabled !== false && LEVEL[c.trigger] && LEVEL[c.trigger][0] === 'Balance'; });
    if (usesBal) steps.push('Balance conditions read your real balance at the provider. The amounts here are for a balance of ' + a8(bal) +
      '. If yours is different when you start, change those amounts by the same difference first.');
    if (sz.mode === 'div' || sz.mode === 'pct') steps.push('The bet amount is ' + (sz.mode === 'div' ? 'your balance divided by ' + sz.val : sz.val + '% of your balance') +
      ', which is ' + a8(cfg.base) + ' for a balance of ' + a8(bal) + '. The provider uses a fixed amount, so work it out from your balance before each start, and scale any amounts in the conditions the same way.');
    if (extras.rebase) steps.push('Re-basing is on: whenever the autobet stops at the profit stop, work out the bet amount and the stop amounts again from your new balance, update the strategy, and start again.');
    if (extras.rotate && extras.rotate.mode && extras.rotate.mode !== 'off') {
      var rm = extras.rotate.mode, rn = extras.rotate.n;
      steps.push('Optional seed change (it does not change your odds): ' + (rm === 'bets' ? 'every ' + rn + ' bets' : rm === 'profit' ? 'each time you are up by ' + a8(rn) : 'each time you are down by ' + a8(rn)) +
        ', stop the autobet, open Fairness and change the seed pair, then start again. Stopping and starting resets the provider\u2019s streak and profit counts, so the strategy then starts over.');
    }
    if (!(cfg.stopProfit > 0) && !(cfg.stopLoss > 0) && !(cfg.maxBets > 0) &&
        !rows.some(function (r) { return /Stop autobet/.test(r.act); }))
      steps.push('Nothing in this strategy stops it, so it runs until you press Stop Autobet or your balance cannot cover the next bet.');
    steps.push('When the autobet stops, the session is over. The provider counts Profit and Loss from when you pressed Start Autobet.');

    var L = [];
    L.push('DICELABS \u2192 PROVIDER DICE: ' + (extras.name || 'Your strategy'));
    L.push('');
    L.push('GAME SETTINGS');
    L.push('  Bet Amount       ' + a8(cfg.base));
    L.push('  Number of Bets   ' + (cfg.maxBets > 0 ? cfg.maxBets : '0 (no limit)'));
    L.push('  Multiplier       ' + multiplierFor(ch).toFixed(4) + '\u00d7');
    L.push('  ' + (dir === 'under' ? 'Roll Under' : 'Roll Over ') + '       ' + targetFor(ch, dir).toFixed(2));
    L.push('  Win Chance       ' + ch.toFixed(4) + ' %');
    L.push('');
    L.push('CONDITIONS (the provider runs them top down)');
    if (!rows.length) L.push('  None. Every bet is the same.');
    rows.forEach(function (r, i) {
      L.push('  Condition ' + (i + 1) + ' \u2013 ' + r.kind + (r.why ? '   (' + r.why + ')' : ''));
      L.push('    ' + r.on);
      L.push('    Do ' + r.act);
    });
    if (cannot.length) { L.push(''); L.push('CANNOT BE COPIED TO THE PROVIDER'); cannot.forEach(function (t) { L.push('  \u2022 ' + t); }); }
    L.push('');
    L.push('YOUR STEPS');
    steps.forEach(function (t, i) { L.push('  ' + (i + 1) + '. ' + t); });
    return { text: L.join('\n'), rows: rows, steps: steps, cannot: cannot,
             game: { bet: r8(cfg.base), bets: cfg.maxBets || 0, multiplier: multiplierFor(ch), dir: dir, target: targetFor(ch, dir), chance: ch } };
  }


  // ---- Strategy import (the format an AI model writes from the guide in llms.txt) ----
  // Data only, never code: the text is parsed as JSON, every key is checked against a fixed list,
  // every number against a fixed range, and anything unknown is refused with a message a person
  // can paste back to the model. Nothing here runs or evaluates what it reads.
  var IMPORT = {
    format: 'dicelabs-strategy', version: 1,
    maxChars: 65536, maxConditions: 50, nameMax: 60,
    maxAmount: 1e12, maxCount: 1000000, maxBets: 1000000,
    pctUp: [0, 100000], pctDown: [0, 100], points: [0, +(CHANCE_MAX - CHANCE_MIN).toFixed(2)],
    topKeys: ['format', 'version', 'name', 'winChance', 'direction', 'balance', 'baseBet',
              'stopOnProfit', 'stopOnLoss', 'numberOfBets', 'stopOnAnyWin', 'conditions'],
    required: ['format', 'version', 'name', 'winChance', 'balance', 'baseBet', 'conditions'],
    condKeys: ['trigger', 'count', 'on', 'threshold', 'action', 'value', 'enabled'],
    on: ['bets', 'wins', 'losses'], directions: ['under', 'over']
  };
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function decimals(x) {   // decimal places in the shortest way of writing x (as JSON wrote it)
    if (!isFinite(x)) return 99;
    var m = String(Math.abs(x)).match(/^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/);
    if (!m) return 99;
    var d = (m[2] || '').length - (m[3] ? +m[3] : 0);
    return Math.max(0, d);
  }
  // Pulls the JSON object out of what a model replied: the first ``` fenced block if there is one,
  // otherwise everything from the first { to the last }.
  function extractJson(text) {
    var t = String(text);
    var f = t.indexOf('```');
    if (f >= 0) {
      var nl = t.indexOf('\n', f), end = t.indexOf('```', f + 3);
      if (nl >= 0 && end > nl) t = t.slice(nl + 1, end);
      else if (end > f) t = t.slice(f + 3, end);
    }
    var a = t.indexOf('{'), b = t.lastIndexOf('}');
    return a >= 0 && b > a ? t.slice(a, b + 1) : t.trim();
  }
  function parseImport(text) {
    var errs = [], I = IMPORT;
    var fail = function (m) { errs.push(m); };
    if (typeof text !== 'string' || !text.trim()) return { ok: false, errors: ['The text is empty. Paste the strategy JSON your model wrote.'] };
    if (text.length > I.maxChars) return { ok: false, errors: ['The text is ' + text.length + ' characters long; the limit is ' + I.maxChars + '. A strategy is a short JSON object.'] };
    var o;
    try { o = JSON.parse(extractJson(text)); }
    catch (e) { return { ok: false, errors: ['This is not valid JSON (' + String(e && e.message || e).slice(0, 120) + '). Send only the JSON object, with double quotes and no comments.'] }; }
    if (!o || typeof o !== 'object' || Array.isArray(o)) return { ok: false, errors: ['The JSON must be one object { ... } describing one strategy, not a list or a single value.'] };
    Object.keys(o).forEach(function (k) { if (I.topKeys.indexOf(k) < 0) fail('Unknown field "' + String(k).slice(0, 40) + '". Allowed fields: ' + I.topKeys.join(', ') + '.'); });
    I.required.forEach(function (k) { if (!own(o, k)) fail('Missing required field "' + k + '".'); });
    if (errs.length) return { ok: false, errors: errs };
    if (o.format !== I.format) fail('"format" must be "' + I.format + '".');
    if (o.version !== I.version) fail('"version" must be the number ' + I.version + '.');
    // numbers: type, range and decimal places
    function num(v, label, lo, hi, dp, intOnly) {
      if (typeof v !== 'number' || !isFinite(v)) { fail('"' + label + '" must be a number (no quotes).'); return null; }
      if (v < lo || v > hi) { fail('"' + label + '" is ' + v + '; it must be from ' + lo + ' to ' + hi + '.'); return null; }
      if (intOnly && Math.floor(v) !== v) { fail('"' + label + '" must be a whole number.'); return null; }
      if (dp !== null && decimals(v) > dp) { fail('"' + label + '" has more than ' + dp + ' decimal places.'); return null; }
      return v;
    }
    var name = '';
    if (typeof o.name !== 'string') fail('"name" must be text.');
    else {
      name = o.name.trim();
      if (!name) fail('"name" is empty.');
      else if (name.length > I.nameMax) fail('"name" is ' + name.length + ' characters; the limit is ' + I.nameMax + '.');
      else if (/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/.test(name)) fail('"name" contains control or invisible characters. Use plain letters, numbers and punctuation.');
    }
    var chance = num(o.winChance, 'winChance', CHANCE_MIN, CHANCE_MAX, 2);
    var dir = own(o, 'direction') ? o.direction : 'under';
    if (I.directions.indexOf(dir) < 0) { fail('"direction" must be "under" or "over".'); dir = 'under'; }
    var bal = num(o.balance, 'balance', 0, I.maxAmount, 8);
    if (bal === 0) { fail('"balance" must be more than 0.'); bal = null; }
    var base = num(o.baseBet, 'baseBet', 0, I.maxAmount, 8);
    if (base === 0) { fail('"baseBet" must be more than 0.'); base = null; }
    if (bal !== null && base !== null && base > bal) fail('"baseBet" (' + base + ') is larger than "balance" (' + bal + ').');
    var sp = own(o, 'stopOnProfit') ? num(o.stopOnProfit, 'stopOnProfit', 0, I.maxAmount, 8) : 0;
    var sl = own(o, 'stopOnLoss') ? num(o.stopOnLoss, 'stopOnLoss', 0, I.maxAmount, 8) : 0;
    var nb = own(o, 'numberOfBets') ? num(o.numberOfBets, 'numberOfBets', 0, I.maxBets, 0, true) : 0;
    var anyWin = false;
    if (own(o, 'stopOnAnyWin')) { if (typeof o.stopOnAnyWin !== 'boolean') fail('"stopOnAnyWin" must be true or false.'); else anyWin = o.stopOnAnyWin; }
    var conds = [];
    if (!Array.isArray(o.conditions)) fail('"conditions" must be a list [ ... ] (it can be empty).');
    else if (o.conditions.length > I.maxConditions) fail('"conditions" has ' + o.conditions.length + ' entries; the limit is ' + I.maxConditions + '.');
    else o.conditions.forEach(function (c, i) {
      var at = 'conditions[' + i + ']', before = errs.length;
      if (!c || typeof c !== 'object' || Array.isArray(c)) { fail(at + ' must be an object { ... }.'); return; }
      Object.keys(c).forEach(function (k) { if (I.condKeys.indexOf(k) < 0) fail(at + ' has an unknown field "' + String(k).slice(0, 40) + '". Allowed: ' + I.condKeys.join(', ') + '.'); });
      var trig = TRIGGERS.filter(function (t) { return t[0] === c.trigger; })[0];
      var act = ACTIONS.filter(function (a) { return a[0] === c.action; })[0];
      if (!trig) fail(at + '.trigger "' + String(c.trigger).slice(0, 40) + '" is not one of: ' + TRIGGERS.map(function (t) { return t[0]; }).join(', ') + '.');
      if (!act) fail(at + '.action "' + String(c.action).slice(0, 40) + '" is not one of: ' + ACTIONS.map(function (a) { return a[0]; }).join(', ') + '.');
      if (own(c, 'enabled') && typeof c.enabled !== 'boolean') fail(at + '.enabled must be true or false.');
      if (!trig || !act) return;
      var x = { trigger: trig[0], n: 1, on: 'bets', action: act[0], value: 0, enabled: c.enabled !== false };
      if (trig[2] === 'count') {
        if (!own(c, 'count')) fail(at + ' needs "count" (a whole number from 1 to ' + I.maxCount + ') for trigger "' + trig[0] + '".');
        else { var n = num(c.count, at + '.count', 1, I.maxCount, 0, true); if (n !== null) x.n = n; }
        if (I.on.indexOf(c.on) < 0) fail(at + '.on must be "bets", "wins" or "losses" for trigger "' + trig[0] + '".');
        else x.on = c.on;
        if (own(c, 'threshold')) fail(at + ' has "threshold", which only Balance, Loss and Profit triggers use.');
      } else {
        if (!own(c, 'threshold')) fail(at + ' needs "threshold" (an amount) for trigger "' + trig[0] + '".');
        else { var th = num(c.threshold, at + '.threshold', -I.maxAmount, I.maxAmount, 8); if (th !== null) x.value = th; }
        if (own(c, 'count')) fail(at + ' has "count", which only the streak and Every triggers use.');
        if (own(c, 'on')) fail(at + ' has "on", which only the streak and Every triggers use.');
      }
      var v = 0;
      if (act[2]) {
        if (!own(c, 'value')) fail(at + ' needs "value" for action "' + act[0] + '".');
        else {
          var k = act[3], r;
          if (k === 'pct') r = (act[0] === 'decreaseBet' || act[0] === 'decreaseChance') ? I.pctDown : I.pctUp, v = num(c.value, at + '.value', r[0], r[1], 4);
          else if (k === 'amount') v = num(c.value, at + '.value', 0, I.maxAmount, 8);
          else if (k === 'points') v = num(c.value, at + '.value', I.points[0], I.points[1], 2);
          else if (k === 'chance') v = num(c.value, at + '.value', CHANCE_MIN, CHANCE_MAX, 2);
        }
      } else if (own(c, 'value')) fail(at + ' has "value", but action "' + act[0] + '" takes none.');
      if (errs.length > before) return;
      if (trig[2] === 'count') x.value = v; else x.amount = v;
      conds.push(x);
    });
    if (errs.length) return { ok: false, errors: errs.slice(0, 20).concat(errs.length > 20 ? ['...and ' + (errs.length - 20) + ' more.'] : []) };
    return { ok: true, errors: [], strategy: { name: name, chance: chance, dir: dir, balance: bal, base: base,
      stopProfit: sp, stopLoss: sl, maxBets: nb, stopOnAnyWin: anyWin, conditions: conds } };
  }
  // The engine form written back out in the import format (used for the guide's checks and Copy out)
  function toImportFormat(st) {
    return { format: IMPORT.format, version: IMPORT.version, name: st.name, winChance: st.chance, direction: st.dir,
      balance: st.balance, baseBet: st.base, stopOnProfit: st.stopProfit || 0, stopOnLoss: st.stopLoss || 0,
      numberOfBets: st.maxBets || 0, stopOnAnyWin: !!st.stopOnAnyWin,
      conditions: st.conditions.map(function (c) {
        var lvl = !!LEVEL[c.trigger], act = ACTIONS.filter(function (a) { return a[0] === c.action; })[0], o = { trigger: c.trigger };
        if (lvl) o.threshold = c.value; else { o.count = c.n; o.on = c.on; }
        o.action = c.action;
        if (act && act[2]) o.value = lvl ? c.amount : c.value;
        if (c.enabled === false) o.enabled = false;
        return o; }) };
  }

  var api = { makeRoller:makeRoller, seededJob:seededJob, MENUS:MENUS, condText:condText, providerForm:providerForm, FLIP:FLIP, sha256Hex:sha256Hex, hmacSha256Hex:function(k,m){ return hex(hmacSha256(k,m)); },
    generateFloats:generateFloats, diceRoll:diceRoll, FIRST_NONCE:FIRST_NONCE, multiplierFor:multiplierFor, targetFor:targetFor,
    isWin:isWin, winOutcomes:winOutcomes, rtp:rtp, clampChance:clampChance, chanceForMultiplier:chanceForMultiplier, limitText:limitText,
    newSession:newSession, settle:settle, playBet:playBet, simulate:simulate, randomHex:randomHex,
    providerSheet:providerSheet, parseImport:parseImport, toImportFormat:toImportFormat, IMPORT:IMPORT, TRIGGERS:TRIGGERS, ACTIONS:ACTIONS, PRESETS:PRESETS, LEVEL:LEVEL, NOT_ON_PROVIDER:NOT_ON_PROVIDER, CHANCE_MIN:CHANCE_MIN, CHANCE_MAX:CHANCE_MAX, r8:r8,
    CHANCE_MIN:CHANCE_MIN, CHANCE_MAX:CHANCE_MAX };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DiceEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
