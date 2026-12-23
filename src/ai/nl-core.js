/* DiceLabs on-device model: reading side.
   normalize()  tidies what the person typed (numbers, currency, spelling of units)
   Tokenizer    byte-level BPE, the same split the model was trained with
   Grammar      the only lines the model is allowed to write, and only with numbers from the request
   toStrategy() turns those lines into the DiceLabs import format; all arithmetic happens here
   Nothing in this file touches the network or the page. */
(function (root) {
  'use strict';
  var ONES = { zero:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12,
    thirteen:13, fourteen:14, fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19 };
  var TENS = { twenty:20, thirty:30, forty:40, fourty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90 };
  var ORD = { second:2, third:3, fourth:4, fifth:5, sixth:6, seventh:7, eighth:8, ninth:9, tenth:10 };
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function tidy(x) {            // shortest plain way to write a number, at most 8 decimals
    var s = (Math.round(x * 1e8) / 1e8).toFixed(8);
    return s.indexOf('.') < 0 ? s : s.replace(/0+$/, '').replace(/\.$/, '');
  }
  function ordSuffix(n) { var t = n % 100; return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'); }
  function words(t) {           // "twenty five" -> 25, "two hundred" -> 200, "a thousand" -> 1000
    var w = t.split(/(\s+|-)/), out = [], i = 0;
    function val(k) { var x = w[k]; return own(ONES, x) ? ONES[x] : own(TENS, x) ? TENS[x] : null; }
    while (i < w.length) {
      var m = /^([^a-z0-9]*)([a-z]+)([^a-z]*)$/.exec(w[i]);
      if (!m) { out.push(w[i++]); continue; }
      var pre = m[1], x = m[2], post = m[3], n = null, j = i;
      if (own(TENS, x)) {
        n = TENS[x];
        if (!post && i + 2 < w.length) { var y = /^([a-z]+)([^a-z]*)$/.exec(w[i + 2]); if (y && own(ONES, y[1]) && ONES[y[1]] > 0 && ONES[y[1]] < 10) { n += ONES[y[1]]; j = i + 2; post = y[2]; } }
      } else if (own(ONES, x)) n = ONES[x];
      else if (x === 'a' && !post && i + 2 < w.length && /^(hundred|thousand)\b/.test(w[i + 2])) n = 1;
      if (n === null) { out.push(w[i++]); continue; }
      while (!post && j + 2 < w.length) {
        var z = /^(hundred|thousand)([^a-z]*)$/.exec(w[j + 2]); if (!z) break;
        n *= z[1] === 'hundred' ? 100 : 1000; j += 2; post = z[2];
        if (!post && j + 2 < w.length && /^\s+$/.test(w[j + 1])) {
          var k2 = val(j + 2); if (k2 !== null && k2 > 0) { n += k2; j += 2; }
        }
      }
      out.push(pre + n + post); i = j + 1;
    }
    return out.join('');
  }
  function normalize(text) {
    var t = String(text).slice(0, 2000).toLowerCase();
    t = t.replace(/[\u2018\u2019\u02bc`]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014\u2212]/g, '-')
      .replace(/(->|=>|\u2192)/g, ' then ').replace(/\u00d7/g, 'x').replace(/\u00a2/g, ' cents').replace(/\u00bd/g, '0.5').replace(/\u2265|>=/g, ' at least ').replace(/\u2264|<=/g, ' at most ')
      .replace(/[$\u20ac\u00a3\u20bf\u00a5\u20b9]/g, ' ').replace(/[^\x20-\x7e]+/g, ' ');
    t = t.replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
    t = words(t);
    t = t.replace(/\b(second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\b/g, function (m, x, at, all) {
      return /\b(a|1)\s$/.test(all.slice(0, at)) || /^\s*of\b/.test(all.slice(at + m.length)) ? m : ordSuffix(ORD[x]); });
    t = t.replace(/\bhalf (a |an |of a |1 )?(percent|per cent|pct|%)/g, '0.5%').replace(/\bby (a|1) quarter\b/g, 'by 25%')
      .replace(/\bby (a|1) third\b/g, 'by 33%').replace(/\bby (a )?half\b/g, 'by 50%');
    var BAL = '(balance|bankroll|bank|bal|money|wallet|budget|account|funds|cash|stack|deposit)';
    [['a |1 |one )?half', 50], ['a |1 |one )?third', 33], ['a |1 |one )?quarter', 25], ['a |1 |one )?tenth', 10]].forEach(function (x) {
      t = t.replace(new RegExp('\\b(' + x[0] + '(?: of)? (my|the|our)( whole| entire| total| starting)? ' + BAL + '\\b', 'g'), x[1] + '% of $2 $4'); });
    t = t.replace(new RegExp('\\b(until|till|when|if|once|after) (i|i have|i\'ve|ive|my) (?:have )?doubled? (?:my |the )?' + BAL + '\\b', 'g'), '$1 im up 100%');
    t = t.replace(/\btwice in a row\b/g, '2 times in a row').replace(/\bthrice\b/g, '3 times');
    t = t.replace(/\b(per ?cent|pct|percentage)\b(?! points?)/g, '%').replace(/(\d)\s+%/g, '$1%');
    t = t.replace(/(^|[^\d.])\.(\d)/g, '$10.$2');
    t = t.replace(/(\d+(?:\.\d+)?)\s?(k|thousand)\b/g, function (_, n) { return tidy(+n * 1000); })
      .replace(/(\d+(?:\.\d+)?)\s?(mil|million)\b/g, function (_, n) { return tidy(+n * 1e6); });
    t = t.replace(/(\d+(?:\.\d+)?)\s?(cents?|c)\b/g, function (_, n) { return tidy(+n / 100); });
    t = t.replace(/\d+\.\d+/g, function (n) { return tidy(+n); });
    return t.replace(/\s+/g, ' ').trim().slice(0, 600);
  }
  function numbersIn(norm) {    // [{n:'0.5', pct:true}] in the order they appear, each once
    var re = /\d+(?:\.\d+)?/g, m, seen = {}, out = [];
    while ((m = re.exec(norm))) {
      var k = tidy(+m[0]), pct = norm[re.lastIndex] === '%';
      if (own(seen, k)) { if (pct) seen[k].pct = true; else seen[k].raw = true; continue; }
      out.push(seen[k] = { n: k, pct: pct, raw: !pct });
    }
    return out;
  }

  // ---- tokenizer ----
  function Tokenizer(tok) {     // tok: { tokens:[...], merges:['a b', ...] }
    var ids = new Map(), rank = new Map(), cache = new Map();
    tok.tokens.forEach(function (s, i) { ids.set(s, i); });
    tok.merges.forEach(function (s, i) { rank.set(s, i); });
    function bpe(p) {
      if (cache.has(p)) return cache.get(p);
      var a = p.split('');
      for (;;) {
        var best = Infinity, at = -1;
        for (var i = 0; i + 1 < a.length; i++) { var r = rank.get(a[i] + ' ' + a[i + 1]); if (r !== undefined && r < best) { best = r; at = i; } }
        if (at < 0) break;
        var pair = a[at] + a[at + 1], L = a[at], R = a[at + 1], b = [];
        for (var j = 0; j < a.length; j++) if (j + 1 < a.length && a[j] === L && a[j + 1] === R) { b.push(pair); j++; } else b.push(a[j]);
        a = b;
      }
      var o = []; a.forEach(function (s) { if (ids.has(s)) o.push(ids.get(s)); });
      if (cache.size < 5000) cache.set(p, o);
      return o;
    }
    this.encode = function (text) {
      var out = [], parts = text.split(/(\d)/), re = /'s|'t|'re|'ve|'m|'ll|'d| ?[a-zA-Z]+| ?[^\sa-zA-Z0-9]+|\s+(?!\S)|\s+/g;
      parts.forEach(function (s) {
        if (!s) return;
        (s.match(re) || (/^\d$/.test(s) ? [s] : [])).forEach(function (p) { bpe(p.replace(/ /g, '\u0120').replace(/\n/g, '\u010a')).forEach(function (i) { out.push(i); }); });
      });
      return out;
    };
    this.piece = function (i) { return tok.tokens[i].replace(/\u0120/g, ' ').replace(/\u010a/g, '\n'); };
  }

  // ---- grammar ----
  // Line 1 is one word. Then settings, at most one line each and in this order. Then condition lines.
  var KINDS = ['ok', 'promise', 'cant', 'other'];
  function Grammar(norm) {
    var nums = numbersIn(norm), all = nums.map(function (x) { return x.n; }).filter(function (n) { return +n > 0; });
    var pcts = nums.filter(function (x) { return x.pct && +x.n > 0; }).map(function (x) { return x.n + '%'; });
    var ints = all.filter(function (n) { return n.indexOf('.') < 0 && +n <= 1000000; });
    function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
    var counts = uniq(['1', '2', '3'].concat(ints)), mult = uniq(['2', '3', '4', '0.5'].concat(all)), units = uniq(['1', '2', '3'].concat(all));
    var chance = all.filter(function (n) { return +n >= 0.01 && +n <= 99.99; }), pay = all.filter(function (n) { return +n > 1 && +n <= 9900; });   // the engine's own check enforces the provider's limits and says why
    function w(p, a, s) { return a.map(function (x) { return p + x + (s || ''); }); }
    var plain = uniq(nums.filter(function (x) { return x.raw && +x.n > 0; }).map(function (x) { return x.n; })), amt = plain.concat(uniq(pcts));   // a number only ever written with % is never an amount of money
    var stage = [
      [].concat(w('chance ', chance), w('payout ', pay), w('under ', chance), w('over ', chance)),
      ['side under', 'side over'], w('balance ', plain), w('bet ', amt), [].concat(w('take ', amt), w('take to ', plain)),
      [].concat(w('stop ', amt), w('stop to ', plain)), w('bets ', counts), ['firstwin'] ];
    var trig = [];
    ['loss', 'win', 'bet'].forEach(function (o) { trig = trig.concat(w('every ', counts, ' ' + o)); });
    ['loss', 'win'].forEach(function (o) { ['everystreak ', 'streak ', 'from ', 'more ', 'fewer '].forEach(function (k) { trig = trig.concat(w(k, counts, ' ' + o)); }); });
    ['profit', 'loss', 'balance'].forEach(function (s) { ['>=', '>', '<', '<='].forEach(function (c) { trig = trig.concat(w(s + ' ' + c + ' ', amt)); }); });
    trig.push('profit > 0', 'profit <= 0', 'loss > 0', 'loss <= 0');      // "while I am ahead"
    var act = [].concat(w('bet x', mult), w('bet +', amt), w('bet -', amt), w('bet =', amt), w('bet +', units, 'u'), w('bet -', units, 'u'), w('bet =', units, 'u'),
      ['bet reset', 'chance reset', 'switch', 'stop'], w('chance +', amt), w('chance -', amt), w('chance =', chance), w('payout =', pay));
    trig = trig.map(function (x) { return x + ' : '; }); act = act.map(function (x) { return x + '\n'; });
    stage = stage.map(function (a) { return a.map(function (x) { return x + '\n'; }); });
    var MAXC = 12;
    // A number the person wrote once cannot be two settings (the balance and also the bet), unless they go all in.
    // One number may still be both stops, as in "stop at 20 up or down".
    var times = {}, allin = /\b(all in|all of it|whole|entire|everything|all my|full)\b/.test(norm);
    (norm.match(/\d+(?:\.\d+)?/g) || []).forEach(function (n) { times[n] = (times[n] || 0) + 1; });
    function takes(ln) { var m = /^(\w+) (?:to )?([\d.]+)%?\n$/.exec(ln); return m ? { k: m[1] === 'stop' ? 'take' : m[1], n: m[2] } : null; }
    function free(ln, used) { var t = allin ? null : takes(ln); if (!t || !times[t.n]) return true; var u = used[t.n] || []; return u.indexOf(t.k) >= 0 || u.length < times[t.n]; }
    function any(list, p) { for (var i = 0; i < list.length; i++) if (list[i].lastIndexOf(p, 0) === 0) return true; return false; }
    // could `s` be the start of an allowed answer?
    function what(tr, a) { return tr + (/^(chance|payout)/.test(a) ? 'chance' : /^bet/.test(a) ? 'bet' : a); }   // one moment, one change to the bet and one to the chance
    this.viable = function (s) {
      var L = s.split('\n'), part = L.pop();
      if (!L.length) return any(KINDS.map(function (k) { return k + '\n'; }), part);
      if (KINDS.indexOf(L[0]) < 0) return false;
      if (L[0] === 'cant' || L[0] === 'other') return L.length === 1 && part === '';
      var at = 0, seen = {}, conds = 0, used = {};
      for (var i = 1; i < L.length; i++) {
        var ln = L[i] + '\n', k = L[i].indexOf(' : ');
        if (k >= 0) { if (seen[ln] || trig.indexOf(L[i].slice(0, k + 3)) < 0 || act.indexOf(ln.slice(k + 3)) < 0) return false; var wh = what(L[i].slice(0, k + 3), ln.slice(k + 3)); if (seen[wh]) return false; seen[ln] = seen[wh] = 1; conds++; at = 99; continue; }
        while (at < stage.length && stage[at].indexOf(ln) < 0) at++;
        if (at >= stage.length || !free(ln, used)) return false;
        var t = takes(ln); if (t && !(used[t.n] || []).some(function (k) { return k === t.k; })) (used[t.n] = used[t.n] || []).push(t.k);
        at++;
      }
      if (part === '') return true;
      for (var j = at; j < stage.length; j++) if (stage[j].some(function (x) { return x.lastIndexOf(part, 0) === 0 && free(x, used); })) return true;
      if (conds >= MAXC) return false;
      var c = part.indexOf(' : ');
      if (c < 0) return any(trig, part) ;
      return trig.indexOf(part.slice(0, c + 3)) >= 0 && act.some(function (a) { return a.lastIndexOf(part.slice(c + 3), 0) === 0 && !seen[what(part.slice(0, c + 3), a)]; });
    };
    this.canEnd = function (s) {
      if (!/\n$/.test(s) || !this.viable(s)) return false;
      return !(s === 'ok\n');
    };
  }

  // ---- lines -> DiceLabs import format ----
  function r8(x) { return Math.round(x * 1e8) / 1e8; }
  function r2(x) { return Math.round(x * 100) / 100; }
  // defaults: what DiceLabs uses for anything the person did not say
  function toStrategy(text, norm, defaults) {
    var L = text.split('\n').filter(Boolean), kind = L[0], used = {}, missing = [], notes = [];
    var d = defaults || { winChance: 49.5, balance: 100, baseBet: 1 };
    function num(x) { var n = x.replace(/^to /, '').replace(/[%u]$/, ''); used[n] = 1; return +n; }
    var out = { format: 'dicelabs-strategy', version: 1, name: 'My strategy' }, set = {}, rows = [];
    L.slice(1).forEach(function (ln) {
      var k = ln.indexOf(' : ');
      if (k >= 0) { rows.push([ln.slice(0, k), ln.slice(k + 3)]); return; }
      var m = /^(\w+)(?: (.*))?$/.exec(ln); set[m[1]] = m[2] === undefined ? true : m[2];
    });
    function payout(m) { return r2(99 / m); }
    if (set.chance) out.winChance = r2(num(set.chance));
    else if (set.payout) out.winChance = payout(num(set.payout));
    else if (set.under) { out.winChance = r2(num(set.under)); out.direction = 'under'; }
    else if (set.over) { out.winChance = r2(100 - num(set.over)); out.direction = 'over'; }
    else { out.winChance = d.winChance; missing.push('winChance'); }
    if (set.side) out.direction = set.side;
    if (set.balance) out.balance = num(set.balance); else { out.balance = d.balance; missing.push('balance'); }
    function amount(x) { var n = num(x); return r8(/%$/.test(x) ? out.balance * n / 100 : n); }
    if (set.bet) out.baseBet = amount(set.bet);
    else { out.baseBet = Math.min(d.baseBet, out.balance); missing.push('baseBet'); }
    function target(x, sign) { if (/^to /.test(x)) return r8(Math.max(0, sign * (num(x) - out.balance))); return amount(x); }
    if (set.take) out.stopOnProfit = target(set.take, 1);
    if (set.stop) out.stopOnLoss = target(set.stop, -1);
    if ((set.take && !out.stopOnProfit) || (set.stop && !out.stopOnLoss)) notes.push('target');
    if (set.bets) out.numberOfBets = num(set.bets);
    if (set.firstwin) out.stopOnAnyWin = true;
    // "ahead: bet 4, otherwise bet 2" says what to start with, when nothing else does
    [['winChance', 'chance'], ['winChance', 'payout'], ['baseBet', 'bet']].forEach(function (w) {
      if (missing.indexOf(w[0]) < 0) return;
      rows.forEach(function (r) {
        var t = r[0].split(' '), m = new RegExp('^' + w[1] + ' =([\\d.]+)$').exec(r[1]); if (!m || missing.indexOf(w[0]) < 0 || !/^(profit|loss|balance)$/.test(t[0])) return;
        var now = t[0] === 'balance' ? out.balance : 0, at = /%$/.test(t[2]) ? out.balance * parseFloat(t[2]) / 100 : +t[2];
        if ({ '>': now > at, '>=': now >= at, '<': now < at, '<=': now <= at }[t[1]]) { out[w[0]] = w[1] === 'payout' ? payout(+m[1]) : +m[1]; missing.splice(missing.indexOf(w[0]), 1); }
      });
    });
    var CMP = { '>': 'Above', '>=': 'Gte', '<': 'Below', '<=': 'Lte' }, ON = { loss: 'losses', win: 'wins', bet: 'bets' };
    out.conditions = rows.map(function (r) {
      var t = r[0].split(' '), a = r[1], c = {}, m;
      if (CMP[t[1]]) { c.trigger = t[0] + CMP[t[1]]; c.threshold = amount(t[2]); }
      else {
        var n = num(t[1]);
        c.trigger = { every: 'every', everystreak: 'everyStreak', streak: 'firstStreak', from: 'streakGreater', more: 'streakGreater', fewer: 'streakLower' }[t[0]];
        if (t[0] === 'from') { n -= 1; if (n < 1) { c.trigger = 'every'; n = 1; } }
        c.count = n; c.on = ON[t[2]];
      }
      if (a === 'bet reset') c.action = 'resetBet'; else if (a === 'chance reset') c.action = 'resetChance';
      else if (a === 'switch' || a === 'stop') c.action = a;
      else if ((m = /^bet x(.+)$/.exec(a))) { var f = num(m[1]); c.action = f >= 1 ? 'increaseBet' : 'decreaseBet'; c.value = Math.round(Math.abs(f - 1) * 1e6) / 1e4; }
      else if ((m = /^payout =(.+)$/.exec(a))) { c.action = 'setChance'; c.value = payout(num(m[1])); }
      else {
        m = /^(bet|chance) ([-+=])(.+)$/.exec(a);
        var bet = m[1] === 'bet', pct = /%$/.test(m[3]), unit = /u$/.test(m[3]), v = num(m[3]);
        if (m[2] === '=') { c.action = bet ? 'setBet' : 'setChance'; c.value = bet ? (unit ? r8(v * out.baseBet) : pct ? r8(v * out.balance / 100) : v) : r2(v); }
        else if (pct) { c.action = (m[2] === '+' ? 'increase' : 'decrease') + (bet ? 'Bet' : 'Chance'); c.value = v; }
        else { c.action = (m[2] === '+' ? 'add' : 'sub') + (bet ? 'Bet' : 'Chance'); c.value = unit ? r8(v * out.baseBet) : v; }
      }
      return c;
    });
    var unused = numbersIn(norm).map(function (x) { return x.n; }).filter(function (n) { return !used[n] && +n !== 0; });
    return { kind: kind, strategy: kind === 'cant' || kind === 'other' ? null : out, missing: missing, unused: unused, notes: notes };
  }
  // signs that an answer misread the request: numbers it leaves out, or a bet larger than the balance
  function unusedIn(text, norm) { if (!/^(ok|promise)\n./.test(text)) return []; var d = toStrategy(text, norm), u = d.unused.slice(); if (d.strategy.baseBet > d.strategy.balance) u.push('bet over balance'); return u; }
  var api = { unusedIn: unusedIn, normalize: normalize, numbersIn: numbersIn, Tokenizer: Tokenizer, Grammar: Grammar, toStrategy: toStrategy, tidy: tidy };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DiceNL = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
