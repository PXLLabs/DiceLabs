
// The provider's Advanced Bet condition editor, shared by the Lab and the strategy builder. Each condition is a
// block titled "Condition N". Open, it shows Bet Condition / Profit Condition, the On row, the Do row and
// Minimize / Delete, with the provider's menus in the provider's order and words (DiceEngine.MENUS). Minimized, it shows
// The provider's one-line summary with move up, move down, edit and delete. The condition objects keep the
// engine's own form, so saved strategies and imports read the same as before.
(function (root) {
  'use strict';
  var E = root.DiceEngine;
  function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function sel(list, val, label) {
    var s = mk('select'); s.setAttribute('aria-label', label);
    list.forEach(function (o) { var op = mk('option', '', o[1]); op.value = o[0]; s.appendChild(op); });
    s.value = val; return s;
  }
  // fixed icons (no page data goes into them)
  var SV = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">';
  var ICONS = { up: SV + '<path d="M3.5 10.5 8 6l4.5 4.5"/></svg>', down: SV + '<path d="M3.5 5.5 8 10l4.5-4.5"/></svg>',
    edit: SV + '<path d="M10.5 2.5l3 3L6 13H3v-3z"/></svg>', del: SV + '<path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.7 9h6.6l.7-9M6.7 7v4.5M9.3 7v4.5"/></svg>' };
  function actOf(id) { for (var i = 0; i < E.ACTIONS.length; i++) if (E.ACTIONS[i][0] === id) return E.ACTIONS[i]; return null; }
  function render(box, list, hooks) {
    hooks = hooks || {};
    var open = hooks.open, changed = hooks.onChange || function () {}, uid = hooks.id || 'cb';
    box.innerHTML = '';
    if (!list.length) { box.appendChild(mk('p', 'hint cb-empty', hooks.empty || 'No conditions: every bet is the bet amount at the win chance you set.')); return; }
    list.forEach(function (c, i) {
      E.providerForm(c);
      var lvl = !!E.LEVEL[c.trigger], act = actOf(c.action);
      var blk = mk('div', 'cb' + (c.enabled === false ? ' off' : ''));
      blk.appendChild(mk('div', 'cb-title', 'Condition ' + (i + 1)));
      var redraw = function () { render(box, list, hooks); };
      if (open && open.has(c)) {
        var bx = mk('div', 'cb-box');
        // Bet Condition / Profit Condition
        var radios = mk('div', 'cb-radios');
        E.MENUS.type.forEach(function (t) {
          var lab = mk('label', 'cb-radio'), r = mk('input');
          r.type = 'radio'; r.name = uid + '-type-' + i; r.value = t[0]; r.checked = (t[0] === 'profit') === lvl;
          r.addEventListener('change', function () {
            if (!r.checked) return;
            var a = actOf(c.action), takes = a && a[2];
            if (t[0] === 'profit' && !lvl) {
              var v = c.value; c.trigger = 'balanceAbove'; c.value = 0; delete c.n; delete c.on;
              if (takes) c.amount = v !== undefined ? v : 0;
            } else if (t[0] === 'bet' && lvl) {
              var am = c.amount; c.trigger = 'every'; c.n = 1; c.on = 'wins'; delete c.amount;
              if (takes) c.value = am !== undefined ? am : 0; else delete c.value;
            }
            changed('type', c); redraw();
          });
          lab.appendChild(r); lab.appendChild(document.createTextNode(' ' + t[1])); radios.appendChild(lab);
        });
        bx.appendChild(radios);
        // On row
        bx.appendChild(mk('div', 'cb-lab', 'On'));
        var on = mk('div', 'cb-on');
        if (lvl) {
          var L = E.LEVEL[c.trigger];
          var subj = c.trigger.replace(/(Above|Gte|Below|Lte)$/, ''), cmp = c.trigger.slice(subj.length);
          var sS = sel(E.MENUS.subject, subj, 'Balance, Loss or Profit'), cS = sel(E.MENUS.compare, cmp, 'Comparison');
          var th = mk('input'); th.type = 'number'; th.min = '0'; th.step = '0.00000001'; th.value = (+c.value || 0).toFixed(8); th.setAttribute('aria-label', 'Amount');
          sS.addEventListener('change', function () { c.trigger = sS.value + cS.value; changed('value', c); redraw(); });
          cS.addEventListener('change', function () { c.trigger = sS.value + cS.value; changed('value', c); redraw(); });
          th.addEventListener('input', function () { c.value = Math.max(0, +th.value || 0); changed('threshold', c); });
          th.addEventListener('change', function () { th.value = (+c.value || 0).toFixed(8); });
          on.appendChild(sS); on.appendChild(cS); on.appendChild(th);
        } else {
          var tS = sel(E.MENUS.betOn, c.trigger, 'When');
          var nI = mk('input'); nI.type = 'number'; nI.min = '1'; nI.step = '1'; nI.value = Math.max(1, Math.floor(+c.n || 1)); nI.setAttribute('aria-label', 'How many');
          var oS = sel(E.MENUS.betOf, c.on || 'wins', 'Wins, Losses or Bets');
          tS.addEventListener('change', function () { c.trigger = tS.value; changed('value', c); redraw(); });
          nI.addEventListener('input', function () { c.n = Math.max(1, Math.floor(+nI.value || 1)); changed('count', c); });
          nI.addEventListener('change', function () { nI.value = c.n; });
          oS.addEventListener('change', function () { c.on = oS.value; changed('value', c); });
          on.appendChild(tS); on.appendChild(nI); on.appendChild(oS);
        }
        bx.appendChild(on);
        // Do row
        bx.appendChild(mk('div', 'cb-lab', 'Do'));
        var after = null, dorow = mk('div', 'cb-do'), aS = sel(E.MENUS.action, c.action, 'Action');
        aS.addEventListener('change', function () {
          var was = actOf(c.action), now = actOf(aS.value), key = lvl ? 'amount' : 'value';
          c.action = aS.value;
          if (!now[2]) delete c[key];
          else if (c[key] === undefined || (was && was[3] !== now[3])) c[key] = now[0] === 'setChance' ? 49.5 : 0;
          changed('action', c); redraw();
        });
        dorow.appendChild(aS);
        if (act && act[2]) {
          var key = lvl ? 'amount' : 'value', wrap = mk('div', 'cb-val'), vI = mk('input');
          vI.type = 'number'; vI.setAttribute('aria-label', 'Value');
          vI.step = act[3] === 'amount' ? '0.00000001' : '0.01';
          if (act[3] === 'amount' || act[3] === 'pct' || act[3] === 'points') vI.min = '0';
          if (act[3] === 'chance') { vI.min = String(E.CHANCE_MIN); vI.max = String(E.CHANCE_MAX); }
          // a win chance outside the limits stays as typed, with a message, and betting is off until it is changed
          var isCh = act[3] === 'chance', lim = mk('div', 'lim'), out = function () { return isCh ? E.limitText(+c[key] || 0, E.CHANCE_MIN, E.CHANCE_MAX, '%') : ''; };
          var show = function () { vI.value = act[3] === 'amount' ? (+c[key] || 0).toFixed(8) : out() ? String(+c[key] || 0) : (+c[key] || 0).toFixed(2); };
          var mark = function () { lim.textContent = out(); vI.classList.toggle('badlim', !!lim.textContent); };
          lim.setAttribute('role', 'alert'); show(); mark();
          vI.addEventListener('input', function () { c[key] = +vI.value || 0; mark(); changed('actionValue', c); });
          vI.addEventListener('change', function () {
            if (!isCh) c[key] = Math.max(0, +c[key] || 0);
            else if (!out()) c[key] = E.clampChance(c[key]);
            show(); mark(); changed('actionValue', c);
          });
          wrap.appendChild(vI);
          if (act[3] !== 'amount') wrap.appendChild(mk('span', 'cb-unit', '%'));
          dorow.appendChild(wrap);
          if (isCh) after = lim;
        } else dorow.appendChild(mk('div'));
        bx.appendChild(dorow);
        if (after) bx.appendChild(after);
        var btns = mk('div', 'cb-btns');
        if (c.enabled === false) {
          var onB = mk('button', '', 'Turn on'); onB.type = 'button';
          onB.title = 'This condition was turned off in an earlier version. The provider has no off switch, so turn it on or delete it.';
          onB.addEventListener('click', function () { delete c.enabled; changed('struct', c); redraw(); });
          btns.appendChild(onB);
        }
        var minB = mk('button', '', 'Minimize'), delB = mk('button', 'danger', 'Delete');
        minB.type = delB.type = 'button';
        minB.addEventListener('click', function () { open['delete'](c); redraw(); });
        delB.addEventListener('click', function () { list.splice(i, 1); open['delete'](c); changed('struct', c); redraw(); });
        btns.appendChild(minB); btns.appendChild(delB);
        bx.appendChild(btns);
        blk.appendChild(bx);
      } else {
        var t = E.condText(c), row = mk('div', 'cb-min'), sum = mk('div', 'cb-sum');
        if (t) {
          var head = t.on.replace(/^On /, ''), m = lvl ? null : /^(.*?) (\d+ (?:Wins|Losses|Bets))$/.exec(head);
          sum.appendChild(document.createTextNode((c.enabled === false ? 'Off: ' : '') + 'On '));
          if (m) { sum.appendChild(document.createTextNode(m[1] + ' ')); sum.appendChild(mk('span', 'cb-hl', m[2])); }
          else {
            var mm = /^(.*) (\d+\.\d{8})$/.exec(head);
            if (mm) { sum.appendChild(document.createTextNode(mm[1] + ' ')); sum.appendChild(mk('span', 'cb-hl', mm[2])); }
            else sum.appendChild(document.createTextNode(head));
          }
          sum.appendChild(document.createTextNode(' > ' + (t.value ? t.act.slice(0, t.act.length - t.value.length - 1) + ' ' : t.act)));
          if (t.value) sum.appendChild(mk('span', 'cb-hl', t.value));
        } else sum.textContent = 'A condition the provider does not have';
        var ctl = mk('div', 'cb-ctl');
        var mkB = function (ico, title, fn, cls) { var b = mk('button', 'mini cb-ico' + (cls ? ' ' + cls : '')); b.innerHTML = ICONS[ico]; b.type = 'button'; b.title = title; b.setAttribute('aria-label', title + ' (condition ' + (i + 1) + ')'); b.addEventListener('click', fn); ctl.appendChild(b); };
        if (i > 0) mkB('up', 'Move up', function () { var x = list[i - 1]; list[i - 1] = list[i]; list[i] = x; changed('struct', c); redraw(); });
        if (i < list.length - 1) mkB('down', 'Move down', function () { var x = list[i + 1]; list[i + 1] = list[i]; list[i] = x; changed('struct', c); redraw(); });
        mkB('edit', 'Edit', function () { open.add(c); redraw(); });
        mkB('del', 'Delete', function () { list.splice(i, 1); changed('struct', c); redraw(); }, 'danger');
        row.appendChild(sum); row.appendChild(ctl);
        blk.appendChild(row);
      }
      box.appendChild(blk);
    });
  }
  // a new block, open, as the provider adds one
  function add(list, hooks) {
    var c = { trigger: 'every', n: 1, on: 'wins', action: 'increaseBet', value: 0 };
    list.push(c); if (hooks && hooks.open) hooks.open.add(c);
    return c;
  }
  root.DiceCondBlocks = { render: render, add: add };
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* builder-code-start */
// DiceLabs strategy builder core: exact evaluator, strategy families, optimizer, spec checker.
// Every number it reports comes from the Lab engine's own rules (settle, multiplierFor, winOutcomes).
// Browser: window.DiceBuilder (needs window.DiceEngine first). Node: require('./builder-core.js')(engine).
//
// Exact evaluation: a session is a Markov chain over engine states. Starting from newSession(cfg),
// each live state is split into its win branch and its loss branch with the engine's exact
// probability winOutcomes(chance)/10001, and each branch is advanced with the engine's own settle().
// States that behave identically from here on are merged. Probability mass is followed until a
// stop fires for all but a negligible remainder (default 1e-12), which is reported, never hidden.
(function (root) {
  'use strict';

  function create(E) {
    if (!E || typeof E.settle !== 'function') throw new Error('DiceBuilder needs the DiceEngine');

    var TRIG = Object.create(null), ACT = Object.create(null);   // no inherited names such as "constructor"
    E.TRIGGERS.forEach(function (t) { TRIG[t[0]] = { label: t[1], kind: t[2] }; });
    E.ACTIONS.forEach(function (a) { ACT[a[0]] = { label: a[1], takesValue: a[2] }; });

    function pWin(chance) { return E.winOutcomes(chance) / 10001; }
    // Highest 2dp win chance whose multiplier is at least m (so one win pays at least m x the bet).
    function chanceFor(m) {
      if (!(m > 0)) return E.CHANCE_MAX;
      var lo = Math.round(E.CHANCE_MIN * 100), hi = Math.round(E.CHANCE_MAX * 100);
      var c = Math.min(hi, Math.max(lo, Math.floor(9900 / m + 1e-9)));
      while (c < hi && E.multiplierFor((c + 1) / 100) >= m - 1e-12) c++;
      while (c > lo && E.multiplierFor(c / 100) < m - 1e-12) c--;   // the lowest win chance caps the multiplier
      return c / 100;
    }
    function gcd(a, b) { while (b) { var t = a % b; a = b; b = t; } return a; }
    function lcm(a, b) { return a / gcd(a, b) * b; }

    // Which parts of the session state can change what happens next. Everything else is dropped
    // from the merge key. Streak and count values are folded to a smaller value that makes every
    // trigger fire exactly as the real value would.
    function analyse(cfg) {
      var a = { streakCap: 0, streakPer: 1, needStreak: false, totPer: 1, needTot: false,
                betsPer: 1, betsCap: 0, needBets: false, exactBets: cfg.maxBets > 0 };
      (cfg.conditions || []).forEach(function (c) {
        if (c.enabled === false || !TRIG[c.trigger] || TRIG[c.trigger].kind !== 'count') return;
        var n = Math.max(1, Math.floor(c.n || 1));
        // a streak of Bets is the number of bets so far (every bet extends it)
        if (c.on === 'bets') {
          a.needBets = true;
          if (c.trigger === 'every' || c.trigger === 'everyStreak') a.betsPer = lcm(a.betsPer, n);
          else a.betsCap = Math.max(a.betsCap, n);
          return;
        }
        if (c.trigger === 'every') { a.needTot = true; a.totPer = lcm(a.totPer, n); }
        else if (c.trigger === 'everyStreak') { a.needStreak = true; a.streakPer = lcm(a.streakPer, n); }
        else { a.needStreak = true; a.streakCap = Math.max(a.streakCap, n); }
      });
      if (a.betsPer > 1e6) a.exactBets = true;
      if (a.totPer > 1e6) a.totPer = 0;      // 0 = keep the exact count
      if (a.streakPer > 1e6) a.streakPer = 0;
      return a;
    }
    function foldStreak(s, a) {
      var C = a.streakCap + 1;
      if (s <= C) return s;
      return a.streakPer ? C + ((s - C) % a.streakPer) : s;
    }
    function canon(s, a) {
      if (a.needStreak) { s.winStreak = foldStreak(s.winStreak, a); s.lossStreak = foldStreak(s.lossStreak, a); }
      else { s.winStreak = s.winStreak ? 1 : 0; s.lossStreak = s.lossStreak ? 1 : 0; }
      if (a.needTot && a.totPer) { s.wins %= a.totPer; s.losses %= a.totPer; }
      else if (!a.needTot) { s.wins = 0; s.losses = 0; }
      if (!a.exactBets) {
        if (!a.needBets) s.bets = 0;
        else { var C = a.betsCap + 1; if (s.bets > C) s.bets = C + ((s.bets - C) % a.betsPer); }
      }
    }
    // Direction is left out on purpose: under and over win on the same number of outcomes,
    // and only "Switch over/under" reads it, so it never changes a probability.
    function keyOf(s, a) {
      var k = s.net + '|' + s.bet + '|' + s.chance + '|' + s.winStreak + '|' + s.lossStreak;
      if (a.needTot) k += '|' + s.wins + '|' + s.losses;
      if (a.needBets || a.exactBets) k += '|' + s.bets;
      return k;
    }
    function clone(s) {
      return { cfg: s.cfg, bet: s.bet, dir: s.dir, chance: s.chance, balance: s.balance, net: s.net,
        wagered: 0, bets: s.bets, wins: s.wins, losses: s.losses, winStreak: s.winStreak,
        lossStreak: s.lossStreak, peak: 0, drawdown: 0, maxBet: 0, bestWinStreak: 0, worstLossStreak: 0,
        stopped: false, stopReason: '', history: null, rotations: 0 };
    }

    // exact(cfg, opt): opt.target (net counted as reaching the goal), opt.tol, opt.maxSteps,
    // opt.maxStates, opt.timeMs. Returns probabilities, expected values and the outcome spread.
    function exact(cfg, opt) {
      opt = opt || {};
      var t0 = Date.now(), tol = opt.tol || 1e-12, a = analyse(cfg);
      // noFold keeps every counter exact (slower); the tests use it to prove the folding changes nothing
      if (opt.noFold) a = { streakCap: Infinity, streakPer: 0, needStreak: true, totPer: 0, needTot: true, betsPer: 1, betsCap: 0, needBets: true, exactBets: true };
      var maxSteps = cfg.maxBets > 0 ? cfg.maxBets : (opt.maxSteps || 200000);
      var maxStates = opt.maxStates || 250000, timeMs = opt.timeMs || 20000, maxWork = opt.maxWork || Infinity, work = 0;
      var eps = 1e-8 * Math.max(1, cfg.balance || 1);
      var hasTarget = opt.target !== undefined && opt.target !== null;
      var target = hasTarget ? +opt.target : (cfg.stopProfit > 0 ? cfg.stopProfit : Infinity);
      var r = { status: 'exact', pTarget: 0, byReason: {}, ev: 0, wagered: 0, avgBets: 0,
        worstLoss: 0, bestNet: -Infinity, maxBet: 0, unresolved: 0, steps: 0, peakStates: 0, dist: null, ms: 0 };
      var dist = {};
      function end(s, p) {
        var why = s.stopReason || 'Stopped';
        r.byReason[why] = (r.byReason[why] || 0) + p;
        r.ev += p * s.net;
        if (s.net >= target - eps) r.pTarget += p;
        if (-s.net > r.worstLoss) r.worstLoss = -s.net;
        if (s.net > r.bestNet) r.bestNet = s.net;
        var k = String(s.net); dist[k] = (dist[k] || 0) + p;
      }
      var s0 = E.newSession(cfg); s0.history = null; canon(s0, a);
      var cur = new Map(); cur.set(keyOf(s0, a), { s: s0, p: 1 });
      var alive = 1, step = 0;
      while (cur.size) {
        if (step >= maxSteps) { r.status = cfg.maxBets > 0 ? 'exact' : 'partial'; break; }
        if (alive < tol) { r.status = 'exact'; break; }
        if (cur.size > maxStates) { r.status = 'too-complex'; break; }
        // maxWork (states expanded) is a budget that does not depend on how fast the device is,
        // so the optimizer gives the same answer every run; timeMs is only a safety net
        if (work > maxWork) { r.status = 'too-slow'; break; }
        if (((step & 15) === 0 || cur.size > 64) && Date.now() - t0 > timeMs) { r.status = 'too-slow'; break; }
        work += cur.size;
        // optimizer shortcut: even if every live session still reached the target, this candidate
        // could not beat the best one found so far, so stop working on it
        if (opt.cutoff > 0 && r.pTarget + alive < opt.cutoff - 1e-12) { r.status = 'dominated'; break; }
        var next = new Map(); alive = 0;
        cur.forEach(function (o) {
          var s = o.s, p = o.p;
          if (s.bet > s.balance + 1e-9) { s.stopped = true; s.stopReason = 'Balance too low for next bet'; end(s, p); return; }
          r.wagered += p * s.bet; r.avgBets += p;
          if (s.bet > r.maxBet) r.maxBet = s.bet;
          var q = pWin(s.chance);
          for (var w = 0; w < 2; w++) {
            var pp = p * (w ? q : 1 - q);
            if (pp === 0) continue;
            var t = clone(s);
            E.settle(t, !!w, null);
            if (t.stopped) { end(t, pp); continue; }
            canon(t, a);
            var k = keyOf(t, a), had = next.get(k);
            if (had) had.p += pp; else next.set(k, { s: t, p: pp });
            alive += pp;
          }
        });
        cur = next; step++;
        if (cur.size > r.peakStates) r.peakStates = cur.size;
      }
      // a run cut off by "Number of bets" lands here only when maxBets is hit inside settle,
      // so anything still alive was cut off by a limit of this calculation, not by the strategy
      cur.forEach(function (o) { r.unresolved += o.p; });
      if (r.unresolved > 0) {
        var unres = 0;
        cur.forEach(function (o) { unres += o.p * o.s.net; if (-o.s.net > r.worstLoss) r.worstLoss = -o.s.net; });
        r.evUnresolved = unres;
      }
      if (r.unresolved <= tol && r.status !== 'exact' && r.status !== 'too-complex' && r.status !== 'too-slow') r.status = 'exact';
      r.steps = step;
      r.edge = r.wagered > 0 ? -(r.ev + (r.evUnresolved || 0)) / r.wagered : 0;
      r.pFail = 1 - r.pTarget - r.unresolved;
      r.dist = Object.keys(dist).map(function (k) { return { net: +k, p: dist[k] }; })
        .sort(function (x, y) { return x.net - y.net; });
      if (r.bestNet === -Infinity) r.bestNet = 0;
      r.ms = Date.now() - t0;
      return r;
    }

    // ---------- the goal ----------
    // goal = { balance, targetPct, stopPct, maxBets, allowOvershoot, maxBetPct, minAvgBets }
    function goalAmounts(g) {
      var bal = +g.balance > 0 ? +g.balance : 1000;
      return { bal: bal, G: bal * (+g.targetPct || 0) / 100, L: bal * (+g.stopPct || 0) / 100,
               maxBets: Math.max(0, Math.floor(+g.maxBets || 0)) };
    }
    function fairCeiling(g) { var a = goalAmounts(g); return a.L / (a.L + a.G); }
    function checkGoal(g) {
      var e = [], a = goalAmounts(g || {});
      if (!(+g.balance > 0)) e.push('Starting balance must be above 0.');
      if (!(+g.targetPct > 0)) e.push('Target must be above 0%.');
      if (!(+g.stopPct > 0) || +g.stopPct > 100) e.push('Stop loss must be between 0% and 100%.');
      if (+g.maxBetPct < 0) e.push('Largest bet limit cannot be negative.');
      if (+g.minAvgBets < 0) e.push('Average bets cannot be negative.');
      return { ok: !e.length, errors: e, amounts: a };
    }

    // ---------- strategy families the optimizer can search ----------
    var CH = [0.01, 0.1, 0.5, 1, 2, 3, 5, 8, 10, 12.5, 15, 20, 25, 30, 33, 40, 45, 49.5, 55, 60, 66, 70, 75, 80, 85, 90, 95, 98].filter(function (c) { return c >= E.CHANCE_MIN && c <= E.CHANCE_MAX; });
    function r8(x) { return Math.round(x * 1e8) / 1e8; }
    function base(a, b, extra) {
      var c = { base: r8(b), chance: 49.5, dir: 'under', balance: a.bal, conditions: [], stopProfit: r8(a.G),
                stopLoss: 0, maxBets: a.maxBets, stopOnAnyWin: false };
      for (var k in extra) c[k] = extra[k];
      return c;
    }
    // Stop loss that keeps the worst case at or under L when no bet can exceed bmax:
    // the session stops as soon as one more full loss could pass L.
    function guardStop(L, bmax) { return r8(Math.max(1e-8, L - bmax + Math.max(1e-8, L * 1e-9))); }

    var FAMILIES = [
      { id: 'single', name: 'One bet',
        about: 'A single bet of your whole stop-loss at the win chance that pays your target. The simplest way to reach a target before a stop, and within about one point of what fair odds would give.',
        params: [],
        build: function (a) {
          return base(a, a.L, { chance: chanceFor((a.L + a.G) / a.L), stopProfit: 0, maxBets: 1 });
        },
        describe: function (p, cfg) { return 'One bet of ' + fmtAmt(cfg.base) + ' at ' + cfg.chance + '%'; } },
      { id: 'flat', name: 'Flat bet',
        about: 'The same bet at the same win chance until the target or the stop.',
        params: [{ key: 'chance', label: 'Win chance %', min: E.CHANCE_MIN, max: E.CHANCE_MAX, step: 0.5, minStep: 0.01, grid: CH },
                 { key: 'k', label: 'Stop-loss split into', min: 1, max: 200, step: 1, int: true, grid: [1, 2, 3, 4, 5, 6, 8, 10, 15, 20] }],
        build: function (a, p) {
          var b = a.L / Math.round(p.k);
          return base(a, b, { chance: E.clampChance(p.chance), stopLoss: guardStop(a.L, b) });
        },
        describe: function (p) { return 'Bet 1/' + Math.round(p.k) + ' of the stop at ' + E.clampChance(p.chance) + '%'; } },
      { id: 'martingale', name: 'Raise after losses (Martingale style)',
        about: 'Raise the bet after each loss, and go back to the base bet after a win or after a set number of losses in a row. The base bet is sized so that a full run of raises costs exactly your stop.',
        params: [{ key: 'chance', label: 'Win chance %', min: E.CHANCE_MIN, max: E.CHANCE_MAX, step: 0.5, minStep: 0.01, grid: [10, 20, 25, 33, 40, 49.5, 60, 66, 75, 90] },
                 { key: 'x', label: 'Raise after a loss %', min: 0, max: 400, step: 10, minStep: 1, grid: [25, 50, 100, 150, 200] },
                 { key: 'm', label: 'Losses in a row before reset', min: 1, max: 20, step: 1, int: true, grid: [2, 3, 4, 5, 6, 8, 10] }],
        build: function (a, p) {
          var g = 1 + p.x / 100, m = Math.round(p.m), sum = 0;
          for (var i = 0; i < m; i++) sum += Math.pow(g, i);
          var b = a.L / sum, bmax = b * Math.pow(g, m - 1) * (1 + 1e-9);
          return base(a, b, { chance: E.clampChance(p.chance), stopLoss: guardStop(a.L, bmax),
            conditions: [{ trigger: 'every', n: 1, on: 'losses', action: 'increaseBet', value: +(+p.x).toFixed(4) },
                         { trigger: 'every', n: 1, on: 'wins', action: 'resetBet' },
                         { trigger: 'everyStreak', n: m, on: 'losses', action: 'resetBet' }] });
        },
        describe: function (p) { return 'Raise ' + (+p.x).toFixed(0) + '% per loss, reset after ' + Math.round(p.m) + ' losses in a row, ' + E.clampChance(p.chance) + '%'; } },
      { id: 'paroli', name: 'Raise after wins (Paroli style)',
        about: 'Raise the bet after each win, back to the base bet after a loss or after a set number of wins in a row.',
        params: [{ key: 'chance', label: 'Win chance %', min: E.CHANCE_MIN, max: E.CHANCE_MAX, step: 0.5, minStep: 0.01, grid: [10, 25, 33, 49.5, 66, 80] },
                 { key: 'x', label: 'Raise after a win %', min: 0, max: 400, step: 10, minStep: 1, grid: [50, 100, 200] },
                 { key: 'r', label: 'Wins in a row before reset', min: 1, max: 10, step: 1, int: true, grid: [2, 3, 4] },
                 { key: 'k', label: 'Stop-loss split into', min: 1, max: 200, step: 1, int: true, grid: [5, 10, 20, 50] }],
        build: function (a, p) {
          var g = 1 + p.x / 100, r = Math.round(p.r), b = a.L / Math.round(p.k), bmax = b * Math.pow(g, r - 1) * (1 + 1e-9);
          if (bmax > a.L) return null;
          return base(a, b, { chance: E.clampChance(p.chance), stopLoss: guardStop(a.L, bmax),
            conditions: [{ trigger: 'every', n: 1, on: 'wins', action: 'increaseBet', value: +(+p.x).toFixed(4) },
                         { trigger: 'everyStreak', n: r, on: 'wins', action: 'resetBet' },
                         { trigger: 'every', n: 1, on: 'losses', action: 'resetBet' }] });
        },
        describe: function (p) { return 'Raise ' + (+p.x).toFixed(0) + '% per win, reset after ' + Math.round(p.r) + ' wins, bet 1/' + Math.round(p.k) + ' of the stop, ' + E.clampChance(p.chance) + '%'; } },
      { id: 'dalembert', name: 'Add after a loss (D\u2019Alembert style)',
        about: 'Add a fixed step to the bet after each loss and go back to the base bet after a win (the provider\u2019s Add to bet amount and Reset bet amount).',
        params: [{ key: 'chance', label: 'Win chance %', min: E.CHANCE_MIN, max: E.CHANCE_MAX, step: 0.5, minStep: 0.01, grid: [25, 33, 49.5, 66] },
                 { key: 'u', label: 'Step size (base bets)', min: 1, max: 5, step: 1, int: true, grid: [1, 2] },
                 { key: 'k', label: 'Stop-loss split into', min: 2, max: 200, step: 1, int: true, grid: [10, 20, 40, 80] }],
        guard: true,
        build: function (a, p) {
          var b = a.L / Math.round(p.k);
          return base(a, b, { chance: E.clampChance(p.chance), stopLoss: a.L,
            conditions: [{ trigger: 'every', n: 1, on: 'losses', action: 'addBet', value: r8(b * Math.round(p.u)) },
                         { trigger: 'every', n: 1, on: 'wins', action: 'resetBet' }] });
        },
        describe: function (p) { return '+' + Math.round(p.u) + ' base bet' + (Math.round(p.u) === 1 ? '' : 's') + ' per loss, back to base on a win, bet 1/' + Math.round(p.k) + ' of the stop, ' + E.clampChance(p.chance) + '%'; } }
    ];
    function family(id) { for (var i = 0; i < FAMILIES.length; i++) if (FAMILIES[i].id === id) return FAMILIES[i]; return null; }
    function fmtAmt(x) { return (+x).toFixed(8).replace(/\.?0+$/, ''); }

    // ---------- the strategy spec (the builder's own format, also what a future local model would write) ----------
    // spec = { name, chance, dir, base, conditions:[{trigger,n,on,action,value,amount,enabled}],
    //          stopOnAnyWin, knobs:[{path,min,max,step,int}] }
    // Only the provider's own conditions and limits are allowed, so every spec can be entered at the provider as it is.
    // Amounts (base, bet and profit thresholds, Set bet values) are plain currency at the goal's balance.
    var KNOB_PATH = /^(chance|base|conditions\.(\d+)\.(n|value|amount))$/;
    function num(x) { return typeof x === 'number' ? x : (typeof x === 'string' && x.trim() !== '' ? +x : NaN); }
    function checkSpec(spec) {
      var e = [];
      if (!spec || typeof spec !== 'object') return { ok: false, errors: ['Strategy must be an object.'] };
      var ch = num(spec.chance);
      if (!(ch >= E.CHANCE_MIN && ch <= E.CHANCE_MAX)) e.push('Win chance must be between ' + E.CHANCE_MIN + ' and ' + E.CHANCE_MAX + ', as the provider allows.');
      if (spec.dir !== undefined && spec.dir !== 'under' && spec.dir !== 'over') e.push('Direction must be "under" or "over".');
      if (!(num(spec.base) > 0)) e.push('Base bet must be above 0.');
      var conds = spec.conditions === undefined ? [] : spec.conditions;
      if (!Array.isArray(conds)) e.push('"conditions" must be a list.');
      else {
        if (conds.length > 60) e.push('At most 60 conditions.');
        conds.forEach(function (c, i) {
          var at = 'Condition ' + (i + 1) + ': ';
          if (!c || typeof c !== 'object') { e.push(at + 'must be an object.'); return; }
          var T = TRIG[c.trigger], A = ACT[c.action];
          if (!T) e.push(at + (E.NOT_ON_PROVIDER[c.trigger] ? '"' + c.trigger + '" is not one of the provider\u2019s conditions.' : 'unknown trigger "' + c.trigger + '".'));
          if (!A) e.push(at + (E.NOT_ON_PROVIDER[c.action] ? '"' + c.action + '" is not one of the provider\u2019s actions.' : 'unknown action "' + c.action + '".'));
          if (T && T.kind === 'count') {
            var n = num(c.n);
            if (!(n >= 1 && n <= 100000 && Math.floor(n) === n)) e.push(at + 'count must be a whole number from 1.');
            if (['bets', 'wins', 'losses'].indexOf(c.on) < 0) e.push(at + '"on" must be bets, wins or losses.');
          }
          if (T && T.kind === 'level' && !isFinite(num(c.value))) e.push(at + 'needs a threshold number in "value".');
          if (A && A.takesValue) {
            var v = T && T.kind === 'level' ? num(c.amount) : num(c.value);
            if (!isFinite(v)) e.push(at + 'needs a number for the action' + (T && T.kind === 'level' ? ' in "amount".' : ' in "value".'));
            else if (c.action === 'setBet' && !(v > 0)) e.push(at + 'Set bet amount needs an amount above 0.');
            else if (c.action === 'setChance' && !(v >= E.CHANCE_MIN && v <= E.CHANCE_MAX)) e.push(at + 'Set win chance must be between ' + E.CHANCE_MIN + ' and ' + E.CHANCE_MAX + '.');
          }
        });
      }
      (spec.knobs || []).forEach(function (k, i) {
        var at = 'Tunable ' + (i + 1) + ': ', m = KNOB_PATH.exec(k && k.path || '');
        if (!m) { e.push(at + 'unknown setting "' + (k && k.path) + '".'); return; }
        if (m[2] !== undefined && (!Array.isArray(conds) || +m[2] >= conds.length)) e.push(at + 'points at a condition that does not exist.');
        if (!(num(k.min) <= num(k.max))) e.push(at + 'minimum must not be above maximum.');
        if (!(num(k.step) > 0)) e.push(at + 'step must be above 0.');
      });
      return { ok: !e.length, errors: e };
    }
    function specToCfg(spec, goal) {
      var a = goalAmounts(goal || {});
      var conds = (spec.conditions || []).map(function (c) {
        var o = { trigger: c.trigger, action: c.action, enabled: c.enabled !== false };
        if (TRIG[c.trigger] && TRIG[c.trigger].kind === 'count') { o.n = Math.max(1, Math.floor(num(c.n) || 1)); o.on = c.on; }
        if (c.value !== undefined) o.value = num(c.value) || 0;
        if (c.amount !== undefined && c.amount !== null) o.amount = num(c.amount) || 0;
        return o;
      });
      return { base: r8(num(spec.base)), chance: E.clampChance(num(spec.chance)), dir: spec.dir === 'over' ? 'over' : 'under',
        balance: a.bal, conditions: conds, stopProfit: r8(a.G), stopLoss: r8(a.L), maxBets: a.maxBets,
        stopOnAnyWin: !!spec.stopOnAnyWin };
    }
    function setPath(spec, path, v) {
      var m = KNOB_PATH.exec(path);
      if (m[2] === undefined) spec[m[1]] = v; else spec.conditions[+m[2]][m[3]] = v;
    }
    function getPath(spec, path) {
      var m = KNOB_PATH.exec(path);
      return m[2] === undefined ? num(spec[m[1]]) : num(spec.conditions[+m[2]][m[3]]);
    }
    // The user's own strategy as a family whose parameters are the settings they marked tunable.
    function customFamily(spec, goal) {
      var knobs = (spec.knobs || []).map(function (k, i) {
        var lo = num(k.min), hi = num(k.max), st = num(k.step), isInt = !!k.int || /\.n$/.test(k.path), grid = [];
        var n = Math.min(12, Math.max(2, Math.floor((hi - lo) / st) + 1));
        for (var j = 0; j < n; j++) { var v = lo + (hi - lo) * j / (n - 1); grid.push(isInt ? Math.round(v) : +v.toFixed(8)); }
        return { key: 'k' + i, path: k.path, label: k.label || k.path, min: lo, max: hi, step: st,
                 minStep: isInt ? 1 : Math.max(st / 64, 1e-8), int: isInt, grid: grid };
      });
      return { id: 'custom', name: spec.name ? 'Your strategy: ' + spec.name : 'Your strategy', about: 'The strategy in the editor, with the settings you marked as tunable.',
        params: knobs,
        build: function (a, p) {
          var s = JSON.parse(JSON.stringify(spec));
          knobs.forEach(function (k) { setPath(s, k.path, p[k.key]); });
          if (!checkSpec(s).ok) return null;
          return specToCfg(s, goal);
        },
        guard: true,
        describe: function (p) {
          if (!knobs.length) return 'As written';
          return knobs.map(function (k) { return k.label + ' ' + (k.int ? Math.round(p[k.key]) : +(+p[k.key]).toFixed(4)); }).join(', ');
        } };
    }

    // ---------- scoring one candidate ----------
    // When overshoot is not allowed, a strategy whose worst case passes the stop gets its stop loss
    // tightened by its own largest bet, which provably keeps every outcome at or under the stop.
    function evaluate(fam, goal, params, opt) {
      var a = goalAmounts(goal), cfg = fam.build(a, params || {});
      if (!cfg) return null;
      var xo = { target: a.G, timeMs: opt && opt.timeMs, maxWork: opt && opt.maxWork, maxStates: opt && opt.maxStates, cutoff: opt && opt.cutoff };
      var ev = exact(cfg, xo);
      var guarded = false, over = function (r) { return r.worstLoss > a.L * (1 + 1e-9) + 1e-9; };
      if (fam.guard && !goal.allowOvershoot && over(ev) && ev.maxBet > 0) {
        // Stopping once one more bet could pass the stop is always safe when that bet is no larger than
        // the largest bet seen so far. Start from the untightened run's largest bet (safe), then loosen
        // step by step while the exact worst case stays within the stop.
        cfg.stopLoss = guardStop(a.L, ev.maxBet * (1 + 1e-9));
        ev = exact(cfg, xo); guarded = true;
        for (var it = 0; it < 4 && ev.status === 'exact'; it++) {
          var tryStop = guardStop(a.L, ev.maxBet * (1 + 1e-9));
          if (tryStop <= cfg.stopLoss + 1e-12) break;
          var c2 = JSON.parse(JSON.stringify(cfg)); c2.stopLoss = tryStop;
          var ev2 = exact(c2, xo);
          if (ev2.status !== 'exact' || over(ev2)) break;
          cfg = c2; ev = ev2;
        }
      }
      var why = [];
      if (ev.status === 'dominated') why.push('cannot beat the best result found so far');
      else if (ev.status !== 'exact' || ev.unresolved > 1e-9) why.push('could not be worked out exactly (' + ev.status + ')');
      if (!goal.allowOvershoot && ev.worstLoss > a.L * (1 + 1e-9) + 1e-9) why.push('can lose more than the stop');
      if (+goal.maxBetPct > 0 && ev.maxBet > a.bal * goal.maxBetPct / 100 * (1 + 1e-9)) why.push('bets more than the largest bet limit');
      if (+goal.minAvgBets > 0 && ev.avgBets < +goal.minAvgBets) why.push('sessions are shorter than the average you asked for');
      return { family: fam.id, familyName: fam.name, params: params || {}, describe: fam.describe(params || {}, cfg),
               cfg: cfg, r: ev, ok: !why.length, why: why, guarded: guarded };
    }
    function better(x, y) {           // is x better than y
      if (!y) return true; if (!x) return false;
      if (x.ok !== y.ok) return x.ok;
      var d = x.r.pTarget - y.r.pTarget;
      if (Math.abs(d) > 1e-12) return d > 0;
      return x.r.ev > y.r.ev;         // tie: the one that loses less on average
    }

    // ---------- optimizer ----------
    // Grid (or a seeded sample of it) first, then coordinate search from the best few points.
    // job.step(ms) does work for about ms milliseconds and returns progress; call until done.
    function optimizer(goal, fams, opt) {
      opt = opt || {};
      var perFamily = opt.perFamily || 120, keep = opt.keep || 14, perKind = opt.perKind || 2, seed = (opt.seed || 20261223) >>> 0;
      function rnd() { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; }
      var queue = [], board = [], seen = {}, done = 0, total = 0, evals = 0;
      fams.forEach(function (fam) {
        var pts = [];
        if (!fam.params.length) pts.push({});
        else {
          var size = fam.params.reduce(function (m, p) { return m * p.grid.length; }, 1);
          if (size <= perFamily) {
            (function walk(i, cur) {
              if (i === fam.params.length) { pts.push(JSON.parse(JSON.stringify(cur))); return; }
              fam.params[i].grid.forEach(function (v) { cur[fam.params[i].key] = v; walk(i + 1, cur); });
            })(0, {});
          } else {
            for (var j = 0; j < perFamily; j++) {
              var p = {};
              fam.params.forEach(function (q) { p[q.key] = q.grid[Math.floor(rnd() * q.grid.length)]; });
              pts.push(p);
            }
          }
        }
        var climbs = fam.params.length ? Math.max(30, Math.floor(perFamily / 2)) : 0;
        total += pts.length + climbs;
        queue.push({ fam: fam, pts: pts, phase: 'grid', top: [], climbBudget: climbs, climbs: [] });
      });
      function tryPoint(job, p) {
        var key = job.fam.id + JSON.stringify(p);
        if (seen[key]) return seen[key] === true ? null : seen[key];
        var best = board.length && board[0].ok ? board[0].r.pTarget : 0;
        var res = evaluate(job.fam, goal, p, { timeMs: opt.timeMs || 3000, maxWork: opt.maxWork || 20000, maxStates: opt.maxStates || 40000,
          cutoff: job.top.length >= 3 ? Math.min(best, job.top[job.top.length - 1].r.pTarget) : 0 }); evals++;
        seen[key] = res || true;
        if (!res) return null;
        res.ok && insert(res);
        job.top.push(res); job.top.sort(function (x, y) { return better(x, y) ? -1 : better(y, x) ? 1 : 0; });
        if (job.top.length > 3) job.top.length = 3;
        return res;
      }
      // the board keeps the best two of each family, so the list shows different kinds of strategy
      function insert(res) {
        var same = [];
        for (var i = 0; i < board.length; i++) if (board[i].family === res.family) {
          if (Math.abs(board[i].r.pTarget - res.r.pTarget) < 1e-12 && Math.abs(board[i].r.ev - res.r.ev) < 1e-12) return;
          same.push(board[i]);
        }
        if (same.length >= perKind) {
          var worst = same[same.length - 1];
          if (!better(res, worst)) return;
          board.splice(board.indexOf(worst), 1);
        }
        board.push(res);
        board.sort(function (x, y) { return better(x, y) ? -1 : better(y, x) ? 1 : 0; });
        if (board.length > keep) board.length = keep;
      }
      function clampP(q, v) { v = Math.min(q.max, Math.max(q.min, v)); return q.int ? Math.round(v) : +v.toFixed(8); }
      function climbStep(job) {
        if (!job.climbs.length) {
          job.climbs = job.top.map(function (t) { var st = {}; job.fam.params.forEach(function (q) { st[q.key] = q.int ? Math.max(1, Math.round(q.step)) : q.step; }); return { at: t, step: st, idx: 0 }; });
          if (!job.climbs.length) { job.climbBudget = 0; return; }
        }
        var c = job.climbs[0], q = job.fam.params[c.idx], improved = false;
        for (var dir = -1; dir <= 1; dir += 2) {
          var p = JSON.parse(JSON.stringify(c.at.params)); p[q.key] = clampP(q, p[q.key] + dir * c.step[q.key]);
          var res = tryPoint(job, p); job.climbBudget--; done++;
          if (res && better(res, c.at)) { c.at = res; improved = true; break; }
          if (job.climbBudget <= 0) return;
        }
        if (!improved) {
          var minS = q.int ? 1 : (q.minStep || q.step / 64);
          if (c.step[q.key] > minS + 1e-12) c.step[q.key] = q.int ? Math.max(1, Math.floor(c.step[q.key] / 2)) : Math.max(minS, c.step[q.key] / 2);
          else {
            c.idx++;
            if (c.idx >= job.fam.params.length) {
              c.idx = 0;
              var stuck = job.fam.params.every(function (qq) { return c.step[qq.key] <= (qq.int ? 1 : (qq.minStep || qq.step / 64)) + 1e-12; });
              if (stuck) { c.passes = (c.passes || 0) + 1; if (c.passes > 1) job.climbs.shift(); }
            }
          }
        }
        if (!job.climbs.length) job.climbBudget = 0;
      }
      var api = {
        total: function () { return total; },
        step: function (ms) {
          var t0 = Date.now();
          while (queue.length && Date.now() - t0 < (ms || 30)) {
            var job = queue[0];
            if (job.phase === 'grid') {
              if (job.pts.length) { tryPoint(job, job.pts.shift()); done++; }
              else job.phase = 'climb';
            } else if (job.climbBudget > 0) climbStep(job);
            else { done += 0; queue.shift(); }
          }
          return { done: !queue.length, progress: total ? Math.min(1, done / total) : 1, evals: evals,
                   board: board.slice(), family: queue.length ? queue[0].fam.name : '' };
        },
        board: function () { return board.slice(); }
      };
      return api;
    }
    function runAll(goal, fams, opt) { var j = optimizer(goal, fams, opt), s; do { s = j.step(1e9); } while (!s.done); return s; }

    // ---------- confirmation by simulation (real seeded rolls, two seed pairs) ----------
    // Every bet is rolled from a seed pair exactly as the provider rolls it (HMAC-SHA256, nonce going up by
    // one per bet), so the same pair always gives the same result. seeds: a list of pairs
    // {serverSeed, clientSeed, nonce}; a number in the list, or a missing pair, gets a fresh random pair.
    // Runs in small pieces so the page stays responsive: step(ms) works for about ms milliseconds and
    // returns. A session with no bet limit ends after sessionCap bets and counts as not reaching the
    // target; the whole job stops after betBudget bets (so a strategy that never ends cannot freeze it).
    function confirmJob(cfg, goalOrTarget, sessions, seeds, opt) {
      opt = opt || {};
      var G = typeof goalOrTarget === 'number' ? goalOrTarget : goalAmounts(goalOrTarget).G;
      var eps = 1e-8 * Math.max(1, cfg.balance || 1);
      var cap = cfg.maxBets > 0 ? cfg.maxBets : (opt.sessionCap || 100000), budget = opt.betBudget || 4e7;
      var st = (seeds && seeds.length ? seeds : [0, 0]).map(function (sd) {
        var job = E.seededJob(cfg, sessions, cap, sd && typeof sd === 'object' ? sd : null);
        return { job: job, seen: 0, hit: 0 };
      });
      var idx = 0, outOfBudget = false;
      function result() {
        return st.map(function (x) {
          var o = x.job.out, n = o.sessions || 1, p = x.hit / n;
          return { serverSeed: o.serverSeed, serverSeedHash: o.serverSeedHash, clientSeed: o.clientSeed,
                   firstNonce: o.firstNonce, lastNonce: o.nextNonce - 1,
                   sessions: o.sessions, pTarget: p, se: Math.sqrt(p * (1 - p) / n), meanNet: o.net / n,
                   avgBets: o.bets / n, unfinished: o.unfinished, sessionCap: cfg.maxBets > 0 ? 0 : cap };
        });
      }
      function spent() { return st.reduce(function (t, x) { return t + x.job.out.bets; }, 0); }
      function step(ms) {
        var t0 = Date.now();
        while (idx < st.length && !outOfBudget) {
          var x = st[idx], s = x.job.step(Math.min(40, ms)), nets = x.job.out.nets;
          for (; x.seen < nets.length; x.seen++) if (nets[x.seen] >= G - eps) x.hit++;
          if (s.done) idx++;
          if (spent() >= budget && idx < st.length) outOfBudget = true;
          if (Date.now() - t0 >= ms) break;
        }
        var total = sessions * st.length, done = st.reduce(function (t, y) { return t + y.job.out.sessions; }, 0);
        return { done: idx >= st.length || outOfBudget, outOfBudget: outOfBudget, progress: done / total, results: result() };
      }
      return { step: step };
    }
    function confirm(cfg, goalOrTarget, sessions, seeds, opt) { return confirmJob(cfg, goalOrTarget, sessions, seeds, opt).step(Infinity).results; }

    // ---------- Lab interchange ----------
    // The Lab's "Export strategy" JSON, so a result loads with the Lab's own Import button.
    function toLabExport(cfg, name) {
      return { preset: name || 'Builder result', winChance: cfg.chance, direction: cfg.dir,
        multiplier: E.multiplierFor(cfg.chance), target: E.targetFor(cfg.chance, cfg.dir),
        sizing: { mode: 'fixed', value: 0, baseBet: cfg.base, stopProfitMultiple: 0, stopLossPercentOfBalance: 0, rebase: false },
        stopProfit: cfg.stopProfit, stopLoss: cfg.stopLoss, numberOfGames: cfg.maxBets,
        stopOnAnyWin: !!cfg.stopOnAnyWin, startingBalance: cfg.balance,
        conditions: (cfg.conditions || []).filter(function (c) { return c.enabled !== false; }) };
    }
    function toProvider(cfg, name) { return E.providerSheet(cfg, { name: name || 'Builder result' }); }
    function cfgToSpec(cfg, name) {
      return { name: name || '', chance: cfg.chance, dir: cfg.dir, base: cfg.base,
        stopOnAnyWin: !!cfg.stopOnAnyWin, conditions: JSON.parse(JSON.stringify(cfg.conditions || [])), knobs: [] };
    }

    // Plain description of the format, for people and for a future local model that writes specs.
    var SPEC_GUIDE = {
      format: 'DiceLabs strategy spec v1',
      provider: 'Dice at the provider (Advanced Bet). Only the provider\u2019s own conditions and limits; the goal\u2019s target and stop become "Profit greater than or equal to" and "Loss greater than or equal to" conditions that stop the autobet.',
      fields: { name: 'text', chance: 'win chance ' + E.CHANCE_MIN + ' to ' + E.CHANCE_MAX + ' (the provider\u2019s range)', dir: '"under" or "over"', base: 'bet amount, above 0',
        stopOnAnyWin: 'true to stop at the first win (the provider: On Every 1 Wins, Stop autobet)',
        conditions: 'list, checked in order after every bet', knobs: 'optional settings the optimizer may change: {path, min, max, step}' },
      triggers: E.TRIGGERS.map(function (t) { return { id: t[0], label: t[1], kind: t[2] }; }),
      actions: E.ACTIONS.map(function (x) { return { id: x[0], label: x[1], takesValue: x[2], valueKind: x[3] }; }),
      rules: ['Bet conditions (kind count) need n (whole number from 1) and on (bets, wins or losses). A streak of Bets is the number of bets so far.',
              'Profit conditions (kind level) compare Balance, Loss or Profit with value; their action amount goes in amount. Loss is the session loss (minus Profit).',
              'Other actions that take a number read it from value: pct = percent, amount = currency, chance = win chance ' + E.CHANCE_MIN + ' to ' + E.CHANCE_MAX + ', points = win chance points.',
              'Conditions run top down after every bet. Bets can not go below 0; win chance stays between ' + E.CHANCE_MIN + ' and ' + E.CHANCE_MAX + '.',
              'Knob paths: chance, base, conditions.<index>.n, conditions.<index>.value, conditions.<index>.amount.']
    };

    return { exact: exact, evaluate: evaluate, optimizer: optimizer, runAll: runAll, confirm: confirm, confirmJob: confirmJob,
      FAMILIES: FAMILIES, family: family, customFamily: customFamily, fairCeiling: fairCeiling, goalAmounts: goalAmounts,
      checkGoal: checkGoal, checkSpec: checkSpec, specToCfg: specToCfg, cfgToSpec: cfgToSpec, toLabExport: toLabExport, toProvider: toProvider,
      getPath: getPath, chanceFor: chanceFor, pWin: pWin, SPEC_GUIDE: SPEC_GUIDE, analyse: analyse };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = create;
  else root.DiceBuilder = create(root.DiceEngine);
})(typeof globalThis !== 'undefined' ? globalThis : this);

// DiceLabs strategy builder: the screen. Needs DiceEngine and DiceBuilder.
// DiceBuilderUI.mount(element, host) where host may give:
//   getLab() -> { balance, cfg, name }   the Lab's current strategy, for "Start from: the Lab"
//   loadIntoLab(exportJson, goal)        load a result into the Lab's own controls
// No network, no storage, no eval: plain DOM and the engine.
(function (root) {
  'use strict';
  var E = root.DiceEngine, B = root.DiceBuilder;

  var CSS = [
    '.bld{display:block}',
    '.bld .bgrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin-bottom:9px}',
    '.bld .bgrid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-bottom:9px}',
    '@media(max-width:760px){.bld .bgrid{grid-template-columns:repeat(2,minmax(0,1fr))}}',
    '.bld .bnote{background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font-size:12px;color:var(--dim);margin:0 0 10px}',
    '.bld .bnote b{color:var(--ink)}',
    '.bld .bh{font-size:11px;text-transform:uppercase;letter-spacing:.07em;color:var(--dim);font-weight:650;margin:14px 0 8px;padding-top:10px;border-top:1px solid var(--line)}',
    '.bld .bh:first-child{border-top:0;padding-top:0;margin-top:0}',
    '.bld .rule{display:grid;grid-template-columns:22px 1.6fr .6fr .8fr 18px 1.6fr .8fr .8fr auto;gap:5px;align-items:center;background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:6px;margin-bottom:6px}',
    '.bld .rule.off{opacity:.55}',
    '.bld .rule .num{font-family:var(--mono);color:var(--faint);font-size:11px;text-align:center}',
    '.bld .rule .arrow{color:var(--faint);text-align:center}',
    '.bld .rule .acts{display:flex;gap:3px}',
    '.bld .rule .acts button{padding:4px 7px;font-size:12px}',
    '.bld .rule input,.bld .rule select{padding:5px 6px;font-size:12px}',
    '@media(max-width:760px){.bld .rule{grid-template-columns:22px 1fr 1fr;}.bld .rule .arrow{display:none}}',
    '.bld .knob{display:grid;grid-template-columns:2fr 1fr 1fr 1fr auto;gap:5px;align-items:center;margin-bottom:5px}',
    '.bld .bstats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin:8px 0}',
    '@media(max-width:760px){.bld .bstats{grid-template-columns:repeat(2,minmax(0,1fr))}}',
    '.bld .bstat{background:var(--panel2);border:1px solid var(--line);border-radius:7px;padding:6px 9px}',
    '.bld .bstat .k{font-size:9.5px;color:var(--dim);text-transform:uppercase;letter-spacing:.05em}',
    '.bld .bstat .v{font-family:var(--mono);font-size:15px;margin-top:1px}',
    '.bld .bstat .s{font-size:11px;color:var(--faint)}',
    '.bld .bstatus{font-size:12px;color:var(--dim);margin:4px 0}',
    '.bld .bbar{height:6px;background:var(--panel2);border:1px solid var(--line);border-radius:4px;overflow:hidden;margin:6px 0}',
    '.bld .bbar i{display:block;height:100%;width:0;background:var(--accent)}',
    '.bld .bwrap{max-height:420px;overflow:auto}',
    '.bld .bwrap td.desc{white-space:normal;text-align:left;font-family:inherit;min-width:220px}',
    '.bld .bwrap td .btns{flex-wrap:nowrap}',
    '.bld .bwrap td button{padding:3px 8px;font-size:11.5px;flex:0 0 auto;min-width:0}',
    '.bld .chk{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--ink);margin:0 0 6px}',
    '.bld .fams{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:2px 12px;margin-bottom:8px}',
    '.bld .bchart{width:100%;height:auto;display:block;background:var(--panel2);border:1px solid var(--line);border-radius:7px}',
    '.bld .err{color:var(--lose);font-size:12px;white-space:pre-line;margin:4px 0}',
    '.bld .good{color:var(--win)}'
  ].join('\n');

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'cls') e.className = attrs[k];
      else if (k === 'on') { for (var ev in attrs.on) e.addEventListener(ev, attrs.on[ev]); }
      else if (attrs[k] !== undefined && attrs[k] !== null && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    }
    (kids || []).forEach(function (c) { if (c !== null && c !== undefined) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function field(label, input) { return el('div', null, [el('label', { text: label }), input]); }
  function pct(x, d) { return (100 * x).toFixed(d === undefined ? 2 : d) + '%'; }
  function amt(x) { var a = Math.abs(x), d = a >= 100 ? 2 : a >= 1 ? 4 : 8; return (+x).toFixed(d).replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1'); }
  function signed(x) { return (x >= 0 ? '+' : '') + amt(x); }
  function n(v, d) { v = +v; return isFinite(v) ? v : d; }

  function mount(rootEl, host) {
    host = host || {};
    var TR = {}, AC = {};
    E.TRIGGERS.forEach(function (t) { TR[t[0]] = { label: t[1], kind: t[2] }; });
    E.ACTIONS.forEach(function (a) { AC[a[0]] = { label: a[1], takes: a[2] }; });

    var goal = { balance: 1000, targetPct: 5, stopPct: 20, maxBets: 0, maxBetPct: 0, minAvgBets: 0, allowOvershoot: false };
    var lab0 = host.getLab && host.getLab();
    if (lab0 && lab0.balance > 0) goal.balance = lab0.balance;
    var spec = presetSpec('Martingale');
    var knobs = [];           // { ref: 'chance'|'base'|condition object, field: 'n'|'value'|'amount', min, max, step }
    var job = null, lastCheck = null;

    rootEl.innerHTML = '';
    rootEl.classList.add('bld');

    // ---------- goal ----------
    var goalInputs = [];
    function numInput(get, set, step, min) {
      var i = el('input', { type: 'number', step: step || 'any', min: min === undefined ? null : min });
      i.value = get(); goalInputs.push({ i: i, get: get });
      i.addEventListener('input', function () { set(i.value); goalChanged(); });
      return i;
    }
    var ceilingLine = el('div', { cls: 'bnote' });
    var goalErr = el('div', { cls: 'err' });
    rootEl.appendChild(el('div', { cls: 'bh', text: 'Your goal for one session' }));
    rootEl.appendChild(el('div', { cls: 'bgrid' }, [
      field('Starting balance', numInput(function () { return goal.balance; }, function (v) { goal.balance = n(v, 0); }, 'any', 0)),
      field('Target profit (% of balance)', numInput(function () { return goal.targetPct; }, function (v) { goal.targetPct = n(v, 0); }, 'any', 0)),
      field('Stop loss (% of balance)', numInput(function () { return goal.stopPct; }, function (v) { goal.stopPct = n(v, 0); }, 'any', 0)),
      field('Most bets per session (0 = no limit)', numInput(function () { return goal.maxBets; }, function (v) { goal.maxBets = Math.max(0, Math.floor(n(v, 0))); }, 1, 0))
    ]));
    var overshoot = el('input', { type: 'checkbox' });
    overshoot.addEventListener('change', function () { goal.allowOvershoot = overshoot.checked; goalChanged(); });
    rootEl.appendChild(el('div', { cls: 'bgrid3' }, [
      field('Largest single bet (% of balance, 0 = no limit)', numInput(function () { return goal.maxBetPct; }, function (v) { goal.maxBetPct = Math.max(0, n(v, 0)); }, 'any', 0)),
      field('Sessions should average at least (bets, 0 = any)', numInput(function () { return goal.minAvgBets; }, function (v) { goal.minAvgBets = Math.max(0, n(v, 0)); }, 'any', 0)),
      el('div', null, [el('label', { text: 'Stop loss rule' }), el('label', { cls: 'chk' }, [overshoot, 'Allow a last bet to go past my stop'])])
    ]));
    rootEl.appendChild(goalErr);
    rootEl.appendChild(ceilingLine);

    function goalChanged() {
      var g = B.checkGoal(goal);
      goalErr.textContent = g.ok ? '' : g.errors.join('\n');
      if (!g.ok) { ceilingLine.textContent = ''; return; }
      var a = g.amounts, one = B.evaluate(B.family('single'), goal, {});
      ceilingLine.innerHTML = '';
      ceilingLine.appendChild(document.createTextNode('Reaching +' + amt(a.G) + ' before losing ' + amt(a.L) + ': with no house edge the best possible chance is '));
      ceilingLine.appendChild(el('b', { text: pct(B.fairCeiling(goal)) }));
      ceilingLine.appendChild(document.createTextNode('. With the 1% edge, a single bet of ' + amt(a.L) + ' gets '));
      ceilingLine.appendChild(el('b', { text: pct(one.r.pTarget) }));
      ceilingLine.appendChild(document.createTextNode('. Every strategy loses about 1% of what it wagers, so no setting can make one that wins over time. The builder finds the most reliable way to reach your target before your stop and shows what that costs.'));
    }

    // ---------- strategy editor ----------
    rootEl.appendChild(el('div', { cls: 'bh', text: 'Strategy editor' }));
    var startSel = el('select');
    [['', 'Start from…'], ['lab', 'The strategy in the Lab now'], ['blank', 'Blank (flat bet)']].concat(
      Object.keys(E.PRESETS).map(function (k) { return ['p:' + k, k]; }),
      [['f:martingale', 'Raise after losses, sized to this goal']]
    ).forEach(function (o) { startSel.appendChild(el('option', { value: o[0], text: o[1] })); });
    startSel.addEventListener('change', function () { startFrom(startSel.value); startSel.value = ''; });
    var nameI = el('input', { type: 'text', maxlength: 60, placeholder: 'Name (optional)' });
    var chanceI = el('input', { type: 'number', step: 0.01, min: E.CHANCE_MIN, max: E.CHANCE_MAX });
    var dirS = el('select', null, [el('option', { value: 'under', text: 'Under' }), el('option', { value: 'over', text: 'Over' })]);
    var baseI = el('input', { type: 'number', step: 'any', min: 0 });
    var anyWinC = el('input', { type: 'checkbox' });
    var basePctL = el('div', { cls: 'mut', style: 'font-size:11px;margin-top:2px' });
    nameI.addEventListener('input', function () { spec.name = nameI.value; });
    chanceI.addEventListener('input', function () { spec.chance = n(chanceI.value, spec.chance); specChanged(); });
    dirS.addEventListener('change', function () { spec.dir = dirS.value; });
    baseI.addEventListener('input', function () { spec.base = n(baseI.value, 0); specChanged(); });
    anyWinC.addEventListener('change', function () { spec.stopOnAnyWin = anyWinC.checked; specChanged(); });
    rootEl.appendChild(el('div', { cls: 'bgrid' }, [field('Start from', startSel), field('Name', nameI),
      field('Win chance %', chanceI), field('Direction', dirS)]));
    rootEl.appendChild(el('div', { cls: 'bgrid' }, [el('div', null, [el('label', { text: 'Base bet' }), baseI, basePctL]),
      el('div', null, [el('label', { text: 'Stop' }), el('label', { cls: 'chk' }, [anyWinC, 'Stop at the first win'])]),
      el('div', { cls: 'mut', style: 'font-size:11px;align-self:end' , text: 'Target and stop loss come from your goal above and become Profit and Loss conditions. Only the provider\u2019s own conditions are offered, with win chance ' + E.CHANCE_MIN + '% to ' + E.CHANCE_MAX + '%.' })]));
    var rulesBox = el('div');
    rootEl.appendChild(el('label', { text: 'Conditions' }));
    rootEl.appendChild(rulesBox);
    rootEl.appendChild(el('div', { cls: 'cb-addrow' }, [
      el('button', { type: 'button', text: 'Add Condition Block', on: { click: function () {
        DiceCondBlocks.add(spec.conditions, { open: ruleOpen }); drawRules(); drawKnobs(); specChanged(); } } })
    ]));
    rootEl.appendChild(el('p', { cls: 'cb-note', style: 'margin-bottom:10px', text: 'Conditions will be executed in a top down order' }));

    // tunable settings
    var knobBox = el('div');
    rootEl.appendChild(el('label', { text: 'Tunable settings (the optimizer may change these within your range)' }));
    rootEl.appendChild(knobBox);
    rootEl.appendChild(el('div', { cls: 'btns left', style: 'margin-bottom:8px' }, [
      el('button', { type: 'button', text: 'Add tunable setting', on: { click: function () {
        var opts = knobOptions(); if (!opts.length) return;
        var o = opts[0], v = currentValue(o.ref, o.field);
        knobs.push(defaultRange(o.ref, o.field, v)); drawKnobs(); } } })
    ]));

    var specErr = el('div', { cls: 'err' });
    rootEl.appendChild(specErr);
    var checkBtn = el('button', { type: 'button', cls: 'primary', text: 'Check exactly' });
    var labBtn = el('button', { type: 'button', text: 'Load into the Lab' });
    var jsonBtn = el('button', { type: 'button', text: 'Show as text' });
    rootEl.appendChild(el('div', { cls: 'btns left' }, [checkBtn, labBtn, jsonBtn]));
    var jsonBox = el('div', { style: 'display:none;margin-top:8px' });
    var jsonTa = el('textarea', { rows: 10, spellcheck: 'false' });
    var jsonMsg = el('div', { cls: 'err' });
    jsonBox.appendChild(el('label', { text: 'Strategy as text. Edit it and press Apply, or paste one in.' }));
    jsonBox.appendChild(jsonTa);
    jsonBox.appendChild(el('div', { cls: 'btns left', style: 'margin-top:6px' }, [el('button', { type: 'button', text: 'Apply', on: { click: applyJson } })]));
    jsonBox.appendChild(jsonMsg);
    rootEl.appendChild(jsonBox);
    var checkOut = el('div');
    rootEl.appendChild(checkOut);

    checkBtn.addEventListener('click', function () { runCheck(); });
    labBtn.addEventListener('click', function () {
      var cfg = lastCheck && lastCheck.specKey === specKey() ? lastCheck.res.cfg : null;
      if (!cfg) { var res = checkNow(); if (!res) return; cfg = res.cfg; }
      sendToLab(cfg, spec.name || 'Builder strategy');
    });
    jsonBtn.addEventListener('click', function () {
      var on = jsonBox.style.display === 'none';
      jsonBox.style.display = on ? '' : 'none';
      jsonBtn.textContent = on ? 'Hide text' : 'Show as text';
      if (on) { jsonTa.value = JSON.stringify(fullSpec(), null, 2); jsonMsg.textContent = ''; }
    });

    // ---------- optimizer ----------
    rootEl.appendChild(el('div', { cls: 'bh', text: 'Optimizer' }));
    rootEl.appendChild(el('div', { cls: 'bnote', text: 'Searches the strategy types you tick for the highest chance of reaching your target before your stop, within your limits above. Every result is worked out exactly from the game\u2019s odds, not guessed, and you can check any of them on real dice rolls.' }));
    var famBox = el('div', { cls: 'fams' }), famChecks = {};
    B.FAMILIES.forEach(function (f) {
      var c = el('input', { type: 'checkbox', checked: true }); famChecks[f.id] = c;
      famBox.appendChild(el('label', { cls: 'chk', title: f.about }, [c, f.name]));
    });
    var customC = el('input', { type: 'checkbox' }); famChecks.custom = customC;
    famBox.appendChild(el('label', { cls: 'chk', title: 'The strategy in the editor, changing only its tunable settings' }, [customC, 'Your strategy (tunable settings)']));
    rootEl.appendChild(famBox);
    var depthS = el('select', null, [el('option', { value: '60', text: 'Quick search' }), el('option', { value: '120', text: 'Normal search', selected: true }), el('option', { value: '240', text: 'Thorough search' })]);
    var runBtn = el('button', { type: 'button', cls: 'primary', text: 'Find the best settings' });
    var stopBtn = el('button', { type: 'button', text: 'Stop', disabled: true });
    rootEl.appendChild(el('div', { cls: 'bgrid' }, [field('Search depth', depthS), el('div', { style: 'align-self:end' }, [el('div', { cls: 'btns' }, [runBtn, stopBtn])])]));
    var bar = el('i'), barBox = el('div', { cls: 'bbar' }, [bar]), optStatus = el('div', { cls: 'bstatus' });
    rootEl.appendChild(barBox); rootEl.appendChild(optStatus);
    var optOut = el('div');
    rootEl.appendChild(optOut);
    runBtn.addEventListener('click', startOptimizer);
    stopBtn.addEventListener('click', function () { if (job) { job.cancel = true; } });

    // ---------- behaviour ----------
    function presetSpec(name) {
      var p = E.PRESETS[name], bal = goal.balance || 1000;
      return { name: name, chance: p.chance || 49.5, dir: 'under', base: +(bal * 0.005).toFixed(8), stopOnAnyWin: false,
               conditions: JSON.parse(JSON.stringify(p.conditions)) };
    }
    function startFrom(v) {
      if (!v) return;
      if (v === 'lab') {
        var lab = host.getLab && host.getLab();
        if (!lab || !lab.cfg) { specErr.textContent = 'The Lab has no strategy to copy yet.'; return; }
        if (lab.balance > 0) { goal.balance = lab.balance; }
        spec = B.cfgToSpec(lab.cfg, lab.name || 'From the Lab');
      } else if (v === 'blank') spec = { name: '', chance: 49.5, dir: 'under', base: +((goal.balance || 1000) * 0.01).toFixed(8), stopOnAnyWin: false, conditions: [] };
      else if (v.indexOf('p:') === 0) spec = presetSpec(v.slice(2));
      else if (v.indexOf('f:') === 0) {
        var f = B.family(v.slice(2)), a = B.goalAmounts(goal);
        var cfg = f.build(a, { chance: 49.5, x: 100, m: 5 });
        spec = B.cfgToSpec(cfg, f.name);
      }
      knobs = [];
      redrawAll();
    }
    function redrawAll() { drawGoalInputs(); drawHeader(); drawRules(); drawKnobs(); specChanged(); goalChanged(); }
    function drawGoalInputs() { goalInputs.forEach(function (g) { if (document.activeElement !== g.i) g.i.value = g.get(); }); overshoot.checked = !!goal.allowOvershoot; }
    function drawHeader() {
      nameI.value = spec.name || ''; chanceI.value = spec.chance; dirS.value = spec.dir === 'over' ? 'over' : 'under';
      baseI.value = spec.base; anyWinC.checked = !!spec.stopOnAnyWin;
    }
    function opts(sel, list, val) {
      list.forEach(function (o) { sel.appendChild(el('option', { value: o[0], text: o[1] })); });
      sel.value = val;
      return sel;
    }
    var ruleOpen = typeof WeakSet === 'function' ? new WeakSet() : { has: function () { return false; }, add: function () {}, 'delete': function () {} };
    function drawRules() {
      DiceCondBlocks.render(rulesBox, spec.conditions, { open: ruleOpen, id: 'bld',
        empty: 'No conditions: every bet is the base bet at the starting win chance.',
        onChange: function (kind, c) {
          if (kind === 'type') knobs = knobs.filter(function (k) { return k.ref !== c; });
          else if (kind === 'action') {
            var lvl = (TR[c.trigger] || {}).kind === 'level';
            knobs = knobs.filter(function (k) { return !(k.ref === c && k.field !== 'n' && !(lvl && k.field === 'value')); });
          } else if (kind === 'struct') knobs = knobs.filter(function (k) { return typeof k.ref !== 'object' || spec.conditions.indexOf(k.ref) >= 0; });
          if (kind === 'type' || kind === 'action' || kind === 'struct' || kind === 'value') drawKnobs();
          specChanged();
        } });
    }

    function knobOptions() {
      var list = [{ ref: 'chance', field: '', label: 'Win chance %' }, { ref: 'base', field: '', label: 'Base bet' }];
      spec.conditions.forEach(function (c, i) {
        var T = TR[c.trigger] || {}, A = AC[c.action] || {};
        if (T.kind === 'count') list.push({ ref: c, field: 'n', label: 'Condition ' + (i + 1) + ': how many' });
        if (T.kind === 'level') list.push({ ref: c, field: 'value', label: 'Condition ' + (i + 1) + ': amount' });
        if (A.takes) list.push({ ref: c, field: T.kind === 'level' ? 'amount' : 'value', label: 'Condition ' + (i + 1) + ': ' + A.label.toLowerCase() });
      });
      return list;
    }
    function currentValue(ref, f) { return typeof ref === 'string' ? n(spec[ref], 0) : n(ref[f], 0); }
    function defaultRange(ref, f, v) {
      if (ref === 'chance') return { ref: ref, field: '', min: Math.max(1, E.CHANCE_MIN), max: E.CHANCE_MAX, step: 1 };
      if (f === 'n') return { ref: ref, field: f, min: 1, max: Math.max(4, v * 3), step: 1 };
      var lo = v > 0 ? v / 2 : 0, hi = v > 0 ? v * 2 : 100;
      return { ref: ref, field: f, min: +lo.toFixed(8), max: +hi.toFixed(8), step: +((hi - lo) / 10).toFixed(8) || 1 };
    }
    function drawKnobs() {
      knobBox.innerHTML = '';
      if (!knobs.length) knobBox.appendChild(el('div', { cls: 'mut', style: 'font-size:12px;margin:0 0 6px', text: 'None yet. Mark a setting as tunable to let the optimizer search it for your strategy.' }));
      var list = knobOptions();
      knobs.forEach(function (k, ki) {
        var sel = el('select');
        list.forEach(function (o, oi) { var op = el('option', { value: String(oi), text: o.label }); if (o.ref === k.ref && o.field === k.field) op.selected = true; sel.appendChild(op); });
        sel.addEventListener('change', function () { var o = list[+sel.value]; knobs[ki] = defaultRange(o.ref, o.field, currentValue(o.ref, o.field)); drawKnobs(); });
        function box(key, title) {
          var i = el('input', { type: 'number', step: 'any', title: title }); i.value = k[key];
          i.addEventListener('input', function () { k[key] = n(i.value, k[key]); });
          return i;
        }
        knobBox.appendChild(el('div', { cls: 'knob' }, [sel, box('min', 'Lowest'), box('max', 'Highest'), box('step', 'Step'),
          el('button', { type: 'button', cls: 'danger', text: '\u2715', title: 'Remove', on: { click: function () { knobs.splice(ki, 1); drawKnobs(); } } })]));
      });
      if (knobs.length) knobBox.insertBefore(el('div', { cls: 'knob mut', style: 'font-size:10px;text-transform:uppercase;letter-spacing:.05em' }, [el('span', { text: 'Setting' }), el('span', { text: 'Lowest' }), el('span', { text: 'Highest' }), el('span', { text: 'Step' }), el('span')]), knobBox.firstChild);
      customC.checked = customC.checked || false;
    }
    function fullSpec() {
      var s = JSON.parse(JSON.stringify(spec));
      s.knobs = knobs.map(function (k) {
        var path = typeof k.ref === 'string' ? k.ref : 'conditions.' + spec.conditions.indexOf(k.ref) + '.' + k.field;
        return { path: path, min: k.min, max: k.max, step: k.step };
      }).filter(function (k) { return k.path.indexOf('conditions.-1') < 0; });
      return s;
    }
    function specKey() { return JSON.stringify([fullSpec(), goal]); }
    function specChanged() {
      var a = B.goalAmounts(goal);
      basePctL.textContent = spec.base > 0 && a.bal > 0 ? (100 * spec.base / a.bal).toFixed(3).replace(/\.?0+$/, '') + '% of balance' : '';
      var c = B.checkSpec(fullSpec());
      specErr.textContent = c.ok ? '' : c.errors.join('\n');
    }
    function applyJson() {
      var o;
      try { o = JSON.parse(jsonTa.value); } catch (e) { jsonMsg.className = 'err'; jsonMsg.textContent = 'That text is not valid: ' + e.message; return; }
      var c = B.checkSpec(o);
      if (!c.ok) { jsonMsg.className = 'err'; jsonMsg.textContent = c.errors.join('\n'); return; }
      spec = { name: String(o.name || '').slice(0, 60), chance: +o.chance, dir: o.dir === 'over' ? 'over' : 'under', base: +o.base,
               stopOnAnyWin: !!o.stopOnAnyWin, conditions: B.specToCfg(o, goal).conditions };
      knobs = (o.knobs || []).map(function (k) {
        var m = /^conditions\.(\d+)\.(n|value|amount)$/.exec(k.path);
        return { ref: m ? spec.conditions[+m[1]] : k.path, field: m ? m[2] : '', min: +k.min, max: +k.max, step: +k.step };
      });
      redrawAll();
      jsonMsg.className = 'good'; jsonMsg.textContent = 'Applied.';
    }

    function checkNow() {
      var g = B.checkGoal(goal), c = B.checkSpec(fullSpec());
      if (!g.ok || !c.ok) { specErr.textContent = (g.errors.concat(c.errors)).join('\n'); return null; }
      var fam = B.customFamily(fullSpec(), goal);
      var p = {}; fam.params.forEach(function (q) { p[q.key] = B.getPath(fullSpec(), q.path); });
      return B.evaluate(fam, goal, p, { timeMs: 4000, maxStates: 200000 });
    }
    function runCheck() {
      checkOut.innerHTML = '';
      checkOut.appendChild(el('div', { cls: 'bstatus', text: 'Working it out\u2026' }));
      setTimeout(function () {
        var res = checkNow();
        checkOut.innerHTML = '';
        if (!res) return;
        lastCheck = { specKey: specKey(), res: res };
        showResult(checkOut, res, 'Your strategy');
      }, 20);
    }
    function sendToLab(cfg, name) {
      if (!host.loadIntoLab) return;
      var ok = host.loadIntoLab(B.toLabExport(cfg, name), goal);
      if (ok !== false) flash('Loaded into the Lab. Open the Lab controls to run it.');
    }
    var flashEl = el('div', { cls: 'bstatus good' });
    rootEl.insertBefore(flashEl, rootEl.firstChild);
    function flash(t) { flashEl.textContent = t; setTimeout(function () { if (flashEl.textContent === t) flashEl.textContent = ''; }, 5000); }

    function stat(k, v, s, cls) { return el('div', { cls: 'bstat' }, [el('div', { cls: 'k', text: k }), el('div', { cls: 'v' + (cls ? ' ' + cls : ''), text: v }), s ? el('div', { cls: 's', text: s }) : null]); }
    function showResult(box, res, title) {
      var r = res.r, a = B.goalAmounts(goal), fair = B.fairCeiling(goal);
      box.appendChild(el('div', { cls: 'bh', text: title + ': result' }));
      var exactOk = r.status === 'exact' && r.unresolved <= 1e-9;
      var line = exactOk ? 'Worked out exactly from the odds' + (r.unresolved > 0 ? ', leaving out only outcomes too rare to matter.' : '.')
        : r.status === 'too-complex' || r.status === 'too-slow' ? 'Too many possible paths to work out exactly in time, so these figures cover only part of the outcomes. Use Check with real rolls to see how it does on actual dice.'
        : 'Not fully worked out (' + r.status + ').';
      if (res.guarded) line += ' Your stop loss was tightened to ' + amt(res.cfg.stopLoss) + ' so that no session can lose more than ' + amt(a.L) + '.';
      box.appendChild(el('div', { cls: 'bstatus', text: line }));
      if (res.why && res.why.length && !(res.why.length === 1 && /exactly/.test(res.why[0]) && !exactOk)) box.appendChild(el('div', { cls: 'err', text: 'Outside your limits: ' + res.why.join('; ') + '.' }));
      box.appendChild(el('div', { cls: 'bstats' }, [
        stat('Reaches target', pct(r.pTarget), 'no strategy can beat ' + pct(fair), 'w'),
        stat('Ends short', pct(Math.max(0, r.pFail)), r.byReason['Stop on loss reached'] ? pct(r.byReason['Stop on loss reached']) + ' at the stop loss' : ''),
        stat('Worst possible loss', amt(r.worstLoss), pct(r.worstLoss / a.bal) + ' of balance', 'l'),
        exactOk ? stat('Average result', signed(r.ev), pct(r.ev / a.bal, 3) + ' of balance per session', r.ev >= 0 ? 'w' : 'l')
          : stat('Average result', 'not worked out', 'needs every outcome; use Check with real rolls'),
        stat('Average bets', r.avgBets.toFixed(2), 'per session'),
        stat('Average wagered', amt(r.wagered), 'per session'),
        stat('Largest bet', amt(r.maxBet), pct(r.maxBet / a.bal) + ' of balance'),
        stat('House edge paid', pct(r.edge, 3), 'of everything wagered')
      ]));
      if (r.dist && r.dist.length) box.appendChild(distChart(r.dist, a));
      var simOut = el('div');
      var simBtn = el('button', { type: 'button', text: 'Check with real rolls' });
      var simJob = null;
      simBtn.addEventListener('click', function () {
        if (simJob) { simJob.stopped = true; return; }   // the button reads Stop while it runs
        var job = simJob = B.confirmJob(res.cfg, goal, 50000, [0, 0]), last = null;
        simBtn.textContent = 'Stop'; simOut.textContent = 'Rolling 2 \u00d7 50,000 sessions from two new seed pairs\u2026';
        function show(s, stopped) {
          simOut.innerHTML = '';
          simOut.appendChild(el('div', { cls: 'bstatus', text: 'Every bet below was rolled from a real seed pair, the same way the provider rolls it. ' +
            'Enter a pair in Verify a roll to check any bet by its nonce.' }));
          s.results.forEach(function (x, i) {
            if (!x.sessions) return;
            var z = (x.pTarget - r.pTarget) / (x.se || 1e-12);
            simOut.appendChild(el('div', { cls: 'seedline' }, [
              el('div', { cls: 'k', text: 'Seed pair ' + (i + 1) + ': nonces ' + x.firstNonce.toLocaleString('en-US') + ' to ' + x.lastNonce.toLocaleString('en-US') }),
              el('div', { text: 'Server seed ' }), el('code', { text: x.serverSeed }),
              el('div', { text: 'Server seed hash (SHA-256) ' }), el('code', { text: x.serverSeedHash }),
              el('div', { text: 'Client seed ' }), el('code', { text: x.clientSeed })]));
            simOut.appendChild(el('div', { cls: 'bstatus', text: 'Seed pair ' + (i + 1) + ': reached the target in ' + pct(x.pTarget) + ' of ' + x.sessions.toLocaleString('en-US') + ' sessions (give or take ' + pct(1.96 * x.se) +
              ' from luck), average ' + x.avgBets.toFixed(2) + ' bets, average result ' + signed(x.meanNet) +
              (exactOk && x.sessions >= 1000 ? (Math.abs(z) <= 3 ? '. That matches the figure worked out from the odds.' : '. That is further from the figure worked out from the odds than luck usually explains.') : '.') +
              (x.unfinished ? ' ' + x.unfinished.toLocaleString('en-US') + ' of them had not ended after ' + x.sessionCap.toLocaleString('en-US') + ' bets and count as not reaching the target.' : '') }));
          });
          if (s.outOfBudget || stopped) simOut.appendChild(el('div', { cls: 'bstatus', text: stopped ? 'Stopped before all 2 \u00d7 50,000 sessions ran.' :
            'Stopped early because these sessions run very long; the figures cover the sessions that ran.' }));
        }
        (function tick() {
          if (job.stopped) { if (last) show(last, true); else simOut.textContent = 'Stopped.'; simJob = null; simBtn.textContent = 'Check with real rolls'; return; }
          var s = last = job.step(120);
          if (!s.done) { simOut.textContent = 'Rolling\u2026 ' + Math.floor(s.progress * 100) + '% (press Stop to end early)'; setTimeout(tick, 0); return; }
          show(s, false); simJob = null; simBtn.textContent = 'Check with real rolls';
        })();
      });
      var resName = res.familyName === 'Your strategy' ? (spec.name || 'Builder strategy') : res.describe;
      var lab = el('button', { type: 'button', text: 'Load into the Lab', on: { click: function () { sendToLab(res.cfg, resName); } } });
      var provOut = el('div');
      var prov = el('button', { type: 'button', text: 'Export to Provider', on: { click: function () {
        provOut.innerHTML = '';
        var sheet = B.toProvider(res.cfg, resName);
        var ta = el('textarea', { rows: 16, spellcheck: 'false', readonly: 'readonly' });
        ta.value = sheet.text;
        provOut.appendChild(el('label', { text: 'Settings and conditions to enter at the provider, and the steps you take yourself' }));
        provOut.appendChild(ta);
        var cp = el('button', { type: 'button', text: 'Copy', on: { click: function () {
          ta.focus(); ta.select();
          var done = function (ok) { cp.textContent = ok ? 'Copied' : 'Selected, press Cmd+C or Ctrl+C'; setTimeout(function () { cp.textContent = 'Copy'; }, 2500); };
          try { navigator.clipboard.writeText(ta.value).then(function () { done(true); }, function () { done(false); }); } catch (e) { done(false); }
        } } });
        provOut.appendChild(el('div', { cls: 'btns left', style: 'margin-top:6px' }, [cp]));
      } } });
      box.appendChild(el('div', { cls: 'btns left', style: 'margin-top:8px' }, [simBtn, lab, prov]));
      box.appendChild(provOut);
      box.appendChild(simOut);
    }
    function distChart(dist, a) {
      var W = 640, H = 170, pad = 26, lo = dist[0].net, hi = dist[dist.length - 1].net, bins = [];
      if (dist.length <= 40) bins = dist.map(function (d) { return { lo: d.net, hi: d.net, p: d.p }; });
      else {
        var nb = 40, w = (hi - lo) / nb || 1;
        for (var i = 0; i < nb; i++) bins.push({ lo: lo + i * w, hi: lo + (i + 1) * w, p: 0 });
        dist.forEach(function (d) { var i = Math.min(nb - 1, Math.floor((d.net - lo) / w)); bins[i].p += d.p; });
        bins = bins.filter(function (b) { return b.p > 0; });
      }
      var maxP = Math.max.apply(null, bins.map(function (b) { return b.p; })), bw = (W - 2 * pad) / bins.length;
      function esc(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
      var out = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="bchart" role="img" aria-label="How sessions end">';
      bins.forEach(function (b, i) {
        var h = Math.max(1, (H - 2 * pad) * b.p / maxP), x = pad + i * bw, y = H - pad - h, mid = (b.lo + b.hi) / 2;
        var tip = (b.lo === b.hi ? 'Ends at ' + signed(b.lo) : 'Ends between ' + signed(b.lo) + ' and ' + signed(b.hi)) + ': ' + pct(b.p, 3) + ' of sessions';
        out += '<rect x="' + (x + 1).toFixed(2) + '" y="' + y.toFixed(2) + '" width="' + Math.max(1, bw - 2).toFixed(2) + '" height="' + h.toFixed(2) +
          '" rx="2" fill="' + (mid >= a.G - 1e-9 ? 'var(--win)' : mid >= 0 ? 'var(--gold)' : 'var(--lose)') + '"><title>' + esc(tip) + '</title></rect>';
      });
      out += '<text x="' + pad + '" y="' + (H - 8) + '" fill="var(--faint)" font-size="11">' + esc(signed(lo)) + '</text>';
      out += '<text x="' + (W - pad) + '" y="' + (H - 8) + '" fill="var(--faint)" font-size="11" text-anchor="end">' + esc(signed(hi)) + '</text>';
      out += '<text x="' + pad + '" y="15" fill="var(--dim)" font-size="11">How sessions end (hover a bar for its share)</text></svg>';
      var box = el('div'); box.innerHTML = out;
      return box;
    }

    function startOptimizer() {
      if (job) return;
      var g = B.checkGoal(goal);
      if (!g.ok) { optStatus.textContent = g.errors.join(' '); return; }
      var fams = B.FAMILIES.filter(function (f) { return famChecks[f.id].checked; });
      if (customC.checked) {
        var c = B.checkSpec(fullSpec());
        if (!c.ok) { optStatus.textContent = 'Your strategy has problems: ' + c.errors.join(' '); return; }
        fams.push(B.customFamily(fullSpec(), JSON.parse(JSON.stringify(goal))));
      }
      if (!fams.length) { optStatus.textContent = 'Tick at least one strategy type.'; return; }
      var goalCopy = JSON.parse(JSON.stringify(goal));
      job = { j: B.optimizer(goalCopy, fams, { perFamily: +depthS.value }), cancel: false, t0: Date.now(), goal: goalCopy };
      runBtn.disabled = true; stopBtn.disabled = false; optOut.innerHTML = '';
      (function tick() {
        var s = job.j.step(40);
        bar.style.width = (100 * s.progress).toFixed(1) + '%';
        optStatus.textContent = (s.done ? 'Finished' : job.cancel ? 'Stopped' : 'Searching ' + s.family) + ': ' + s.evals + ' settings checked in ' + ((Date.now() - job.t0) / 1000).toFixed(1) + ' s.';
        drawBoard(s.board, job.goal);
        if (s.done || job.cancel) { runBtn.disabled = false; stopBtn.disabled = true; job = null; return; }
        setTimeout(tick, 0);
      })();
    }
    function drawBoard(board, g) {
      optOut.innerHTML = '';
      if (!board.length) { optOut.appendChild(el('div', { cls: 'bstatus', text: 'No strategy within your limits yet.' })); return; }
      var fair = B.fairCeiling(g), best = board[0].r.pTarget, a = B.goalAmounts(g);
      optOut.appendChild(el('div', { cls: 'bnote', text: 'Best found: ' + pct(best) + ' chance of reaching +' + amt(a.G) + ' before losing ' + amt(a.L) +
        '. Without the house edge the ceiling would be ' + pct(fair) + '; the ' + (100 * (fair - best)).toFixed(2) + ' point gap comes from the edge. Splitting the stop into several smaller bets can narrow it a little, but no setting can close it. Every result here still loses money on average (see Average result).' }));
      var tb = el('tbody');
      board.forEach(function (x, i) {
        tb.appendChild(el('tr', null, [
          el('td', { text: String(i + 1) }),
          el('td', { cls: 'desc' }, [el('div', { text: x.familyName }), el('div', { cls: 'mut', text: x.describe })]),
          el('td', { cls: 'w', text: pct(x.r.pTarget) }),
          el('td', { cls: x.r.status === 'exact' ? (x.r.ev >= 0 ? 'w' : 'l') : '', text: x.r.status === 'exact' ? signed(x.r.ev) : '\u2014' }),
          el('td', { text: amt(x.r.worstLoss) }),
          el('td', { text: x.r.avgBets.toFixed(1) }),
          el('td', { text: amt(x.r.maxBet) }),
          el('td', null, [el('div', { cls: 'btns' }, [
            el('button', { type: 'button', text: 'Details', on: { click: function () { var d = el('div'); optDetail.innerHTML = ''; optDetail.appendChild(d); showResult(d, x, x.familyName); optDetail.scrollIntoView && optDetail.scrollIntoView({ block: 'nearest' }); } } }),
            el('button', { type: 'button', text: 'Edit', on: { click: function () { spec = B.cfgToSpec(x.cfg, x.familyName); knobs = []; redrawAll(); flash('Copied into the editor.'); } } }),
            el('button', { type: 'button', text: 'Lab', on: { click: function () { sendToLab(x.cfg, x.familyName + ': ' + x.describe); } } })
          ])])
        ]));
      });
      optOut.appendChild(el('div', { cls: 'bwrap' }, [el('table', null, [
        el('thead', null, [el('tr', null, ['#', 'Strategy', 'Reaches target', 'Avg result', 'Worst loss', 'Avg bets', 'Largest bet', ''].map(function (h) { return el('th', { text: h }); }))]),
        tb])]));
      var optDetail = el('div');
      optOut.appendChild(optDetail);
    }

    redrawAll();
    return { getSpec: fullSpec, getGoal: function () { return JSON.parse(JSON.stringify(goal)); },
             setGoal: function (g) { for (var k in g) goal[k] = g[k]; overshoot.checked = !!goal.allowOvershoot; redrawAll(); },
             setSpec: function (s) { jsonTa.value = JSON.stringify(s); applyJson(); },
             check: function () { var r = checkNow(); if (r) { lastCheck = { specKey: specKey(), res: r }; checkOut.innerHTML = ''; showResult(checkOut, r, 'Your strategy'); } return r; },
             optimize: startOptimizer, busy: function () { return !!job; } };
  }

  root.DiceBuilderUI = { mount: mount, CSS: CSS };
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* builder-code-end */

/* bet-history-start */
// The bet history. Every bet is kept, for this session and all earlier ones, in this browser only.
//  - Bets are held in columns of numbers, 8,192 bets to a block, about 41 bytes a bet. (The engine's own
//    list of records took several times that and the table threw old bets away.)
//  - A full block is squeezed (the browser's own gzip) and moved to the browser's database, IndexedDB,
//    so memory stays about the same however long a session runs. Blocks come back when they are looked at.
//  - The lowest and highest balance of every 64 bets stay in memory, which is all the chart needs to draw
//    millions of bets without reading them.
//  - Nothing is ever dropped to make room. If the browser refuses to store more, bets stay in memory and
//    the page says so; if that fills up as well, betting pauses until there is room.
//  - With bet tracking off a bet is only counted: its number falls in a gap of the session, and nothing but
//    the balance line survives. A session without a single tracked bet is never stored at all.
(function(root){
  'use strict';
  var BLOCK = 8192, SUM = 64, REC = 41, KEEP = 48, DB = 'diceLab.history';

  // One block: number columns over a single buffer, plus the client seeds its bets used.
  function Block(cap, buf){
    var b = buf || new ArrayBuffer(cap * REC + 8 - (cap * REC) % 8);
    this.cap = cap; this.n = 0; this.buf = b; this.seeds = [];
    this.chance = new Float64Array(b, 0, cap); this.bet = new Float64Array(b, cap * 8, cap);
    this.profit = new Float64Array(b, cap * 16, cap); this.balance = new Float64Array(b, cap * 24, cap);
    this.nonce = new Uint32Array(b, cap * 32, cap); this.seed = new Uint16Array(b, cap * 36, cap);
    this.roll = new Uint16Array(b, cap * 38, cap); this.flags = new Uint8Array(b, cap * 40, cap);
  }
  var COLS = ['chance', 'bet', 'profit', 'balance', 'nonce', 'seed', 'roll', 'flags'];
  function trim(b){   // a block that is not full, copied without its empty rows
    if (b.n === b.cap) return b;
    var c = new Block(b.n); c.n = b.n; c.seeds = b.seeds;
    COLS.forEach(function(k){ c[k].set(b[k].subarray(0, b.n)); }); return c;
  }
  function plain(b){ var t = trim(b); return { n: t.n, cap: t.cap, s: b.seeds.slice(), z: 0, d: t === b ? b.buf.slice(0) : t.buf }; }
  // Numbers next to each other share their high bytes, so putting byte 1 of every number first, then byte 2
  // and so on makes gzip far more effective on the balance and bet columns.
  function shuffle(buf, cap, back){
    var a = new Uint8Array(buf), out = new Uint8Array(a.length), i, j, k;
    out.set(a);
    for (k = 0; k < 4; k++) { var o = k * cap * 8;
      for (j = 0; j < 8; j++) for (i = 0; i < cap; i++)
        if (back) out[o + i * 8 + j] = a[o + j * cap + i]; else out[o + j * cap + i] = a[o + i * 8 + j]; }
    return out;
  }
  function through(bytes, stream){
    var w = stream.writable.getWriter(); w.write(bytes).catch(function(){}); w.close().catch(function(){});
    var r = stream.readable.getReader(), parts = [], len = 0;
    return (function next(){ return r.read().then(function(x){
      if (!x.done) { parts.push(x.value); len += x.value.length; return next(); }
      var out = new Uint8Array(len), at = 0; parts.forEach(function(p){ out.set(p, at); at += p.length; });
      return out; }); })();
  }
  var canZip = typeof root.CompressionStream === 'function' && typeof root.DecompressionStream === 'function';
  function pack(b){
    var rec = plain(b);
    if (!canZip) return Promise.resolve(rec);
    return through(shuffle(rec.d, rec.cap, false), new root.CompressionStream('gzip')).then(function(u){
      if (u.length < rec.d.byteLength) { rec.z = 1; rec.d = u.buffer; } return rec; }, function(){ return rec; });
  }
  function unpack(rec){
    var done = function(buf){ var b = new Block(rec.cap, buf); b.n = rec.n; b.seeds = rec.s; return b; };
    if (!rec.z) return Promise.resolve(done(rec.d.slice(0)));
    return through(new Uint8Array(rec.d), new root.DecompressionStream('gzip')).then(function(u){ return done(shuffle(u.buffer, rec.cap, true).buffer); });
  }
  function grow(a, n){ if (a.length >= n) return a; var b = new a.constructor(Math.max(n, a.length * 2, 64)); b.set(a); return b; }

  // opts: { idb, notify, memCap, nextNo }
  function open(opts){
    opts = opts || {};
    var notify = opts.notify || function(){}, runs = [], db = null, ready, saving = false, queue = [], timer = null, hot = [];
    var H = { runs: runs, where: 'memory', full: false, failed: false, memBytes: 0, memCap: opts.memCap || 256 * 1048576, BLOCK: BLOCK, SUM: SUM };

    function Run(m){
      this.id = m.id; this.no = m.no; this.at = m.at; this.start = m.start; this.name = m.name || '';
      this.n = m.n || 0; this.last = m.last === undefined ? m.start : m.last;
      this.grp = m.grp > 0 ? +m.grp : 0; this.row = m.row > 0 ? Math.floor(m.row) : 0;   // side-by-side: which run, and which row of it
      this.gaps = [];       // [first, last] bet numbers played with tracking off, in order
      this.blocks = [];     // each: { raw, rec (packed, in memory), saved, busy, gone }
      this.lo = new Float64Array(0); this.hi = new Float64Array(0); this.loAt = new Uint8Array(0); this.hiAt = new Uint8Array(0);
      this.sums = m.n ? 0 : 1;   // 1 when lo/hi are complete
      this.dirty = false; this.dead = false; this.kept = this.n;   // kept: how many bets the browser's database holds
      var end = 0, self = this;
      (Array.isArray(m.gaps) ? m.gaps : []).forEach(function(g){
        if (!Array.isArray(g) || !(g[0] > end) || !(g[1] >= g[0]) || g[0] > self.n) return;
        end = Math.min(self.n, Math.floor(g[1])); self.gaps.push([Math.floor(g[0]), end]); });
      for (var i = 0; i * BLOCK < this.n; i++) this.blocks.push({ raw: null, rec: null, saved: true, off: allOff(this, i) });
    }
    function meta(r, n){ return { id: r.id, no: r.no, at: r.at, start: r.start, name: r.name, n: n, last: r.last, grp: r.grp, row: r.row, gaps: r.gaps.map(function(g){ return g.slice(); }) }; }
    // The stretch of untracked bets that bet number seq falls in, or null.
    H.offAt = function(r, seq){
      var g = r.gaps, a = 0, b = g.length - 1, k;
      while (a <= b) { k = (a + b) >> 1; if (seq < g[k][0]) b = k - 1; else if (seq > g[k][1]) a = k + 1; else return g[k]; }
      return null;
    };
    H.kept = function(r){ return r.gaps.reduce(function(n, g){ return n - (g[1] - g[0] + 1); }, r.n); };   // how many bets can be opened
    function sizeOf(r, i){ return Math.min(BLOCK, r.n - i * BLOCK); }
    function allOff(r, i){ var g = H.offAt(r, i * BLOCK + 1); return !!g && g[1] >= i * BLOCK + sizeOf(r, i); }
    var lastId = 0;
    H.begin = function(info){   // a new session; it joins the list with its first tracked bet
      lastId = Math.max(lastId + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000));
      return new Run({ id: lastId, no: 0, at: Date.now(), start: info.start, name: info.name, grp: info.grp, row: info.row });
    };
    H.add = function(r, rec, untracked){   // rec: the engine's record of one bet, plus clientSeed
      if (!r.n) r.at = Date.now();
      if (!r.no && !untracked) {
        r.no = opts.nextNo ? opts.nextNo() : runs.reduce(function(m, x){ return Math.max(m, x.no); }, 0) + 1; runs.push(r); notify('runs');
        r.blocks.forEach(function(x, k){ if (x.off && !x.saved) queue.push([r, k]); });
      }
      var i = r.n % BLOCK, e = r.blocks[r.blocks.length - 1];
      if (!i) { e = { raw: new Block(BLOCK), rec: null, saved: false }; r.blocks.push(e); }
      var b = e.raw, s = b.seeds.length - 1, g = r.gaps[r.gaps.length - 1];
      if (untracked) {
        if (g && g[1] === r.n) g[1]++; else r.gaps.push([r.n + 1, r.n + 1]);
        b.balance[i] = rec.balance;
      } else {
      if (s < 0 || b.seeds[s] !== rec.clientSeed) { s = b.seeds.indexOf(rec.clientSeed); if (s < 0) s = b.seeds.push(rec.clientSeed) - 1; }
      b.chance[i] = rec.chance; b.bet[i] = rec.bet; b.profit[i] = rec.profit; b.balance[i] = rec.balance;
      b.nonce[i] = rec.nonce; b.seed[i] = s; b.roll[i] = Math.round(rec.roll * 100); b.flags[i] = (rec.win ? 1 : 0) | (rec.dir === 'over' ? 2 : 0);
      }
      b.n = i + 1; r.last = rec.balance;
      note(r, r.n, rec.balance); r.n++; r.dirty = true;
      if (b.n === BLOCK) { var at = r.blocks.length - 1; e.off = allOff(r, at); if (e.off) touch(r, at); if (r.no) { queue.push([r, at]); pump(); } }
      if (!timer) timer = setTimeout(function(){ timer = null; H.flush(); }, 500);
      return r.n;
    };
    H.close = function(r){   // the session is over: its last, partly filled block is stored for good
      var i = r.blocks.length - 1, e = r.blocks[i];
      if (r.no && e && e.raw && !e.saved && e.raw.n < BLOCK) { queue.push([r, i]); pump(); }
    };
    function note(r, at, v){   // lowest and highest balance of each 64 bets
      var k = Math.floor(at / SUM), o = at % SUM;
      if (k >= r.lo.length) { r.lo = grow(r.lo, k + 1); r.hi = grow(r.hi, k + 1); r.loAt = grow(r.loAt, k + 1); r.hiAt = grow(r.hiAt, k + 1); }
      if (!o || v < r.lo[k]) { r.lo[k] = v; r.loAt[k] = o; }
      if (!o || v > r.hi[k]) { r.hi[k] = v; r.hiAt[k] = o; }
    }
    // The block if it is in memory; otherwise null, and it is fetched and 'loaded' announced.
    H.peek = function(r, i){
      var e = r.blocks[i]; if (!e) return null;
      if (e.raw) { if (e.saved || e.rec || e.off) touch(r, i); return e.raw; }
      if (!e.gone && !e.off) H.load(r, i).then(function(){ notify('loaded'); }, function(){ notify('loaded'); });
      return null;
    };
    H.load = function(r, i){
      var e = r.blocks[i]; if (!e) return Promise.resolve(null);
      if (e.raw || e.off) return Promise.resolve(e.raw);
      if (e.busy) return e.busy;
      e.busy = (e.rec ? Promise.resolve(e.rec) : e.saved && db ? ask('blocks', 'get', [r.id, i]) : Promise.resolve(null)).then(function(rec){
        if (!rec) return null;
        return unpack(rec);
      }).then(function(b){ e.busy = null; if (!b) { e.gone = true; return null; } e.raw = b; touch(r, i); return b; },
              function(){ e.busy = null; e.gone = true; return null; });
      return e.busy;
    };
    function touch(r, i){   // blocks that are safely kept elsewhere leave memory, oldest used first
      for (var k = hot.length - 1; k >= 0; k--) if (hot[k][0] === r && hot[k][1] === i) { if (k === hot.length - 1) return; hot.splice(k, 1); break; }
      hot.push([r, i]);
      while (hot.length > KEEP) { var h = hot.shift(), e = h[0].blocks[h[1]]; if (e && (e.saved || e.rec || e.off)) e.raw = null; }
    }
    function row(r, seq, b){
      var i = (seq - 1) % BLOCK, dir = b.flags[i] & 2 ? 'over' : 'under';
      return { seq: seq, nonce: b.nonce[i], roll: b.roll[i] / 100, win: !!(b.flags[i] & 1), dir: dir, chance: b.chance[i],
               target: root.DiceEngine.targetFor(b.chance[i], dir), bet: b.bet[i], profit: b.profit[i], balance: b.balance[i], clientSeed: b.seeds[b.seed[i]] };
    }
    function offRow(r, seq){ var e = r.blocks[Math.floor((seq - 1) / BLOCK)]; return { seq: seq, off: true, balance: e && e.raw ? e.raw.balance[(seq - 1) % BLOCK] : null }; }
    H.row = function(r, seq){ if (!(seq >= 1 && seq <= r.n)) return null; if (H.offAt(r, seq)) return offRow(r, seq); var b = H.peek(r, Math.floor((seq - 1) / BLOCK)); return b ? row(r, seq, b) : null; };
    H.find = function(r, seq){ if (!(seq >= 1 && seq <= r.n)) return Promise.resolve(null);
      if (H.offAt(r, seq)) return Promise.resolve(offRow(r, seq));
      return H.load(r, Math.floor((seq - 1) / BLOCK)).then(function(b){ return b ? row(r, seq, b) : null; }); };
    H.gone = function(r, seq){ var e = r.blocks[Math.floor((seq - 1) / BLOCK)]; return !!(e && e.gone); };
    H.run = function(id){ return runs.filter(function(r){ return r.id === id; })[0] || null; };
    H.byNo = function(no){ return runs.filter(function(r){ return r.no === no; })[0] || null; };
    // The outline of a session kept from an earlier visit, needed before the chart can draw it.
    H.outline = function(r){
      if (r.sums === 1) return Promise.resolve(r);
      if (r.outlining) return r.outlining;
      var part = function(i){
        if (i >= r.blocks.length) { r.sums = 1; r.outlining = null; return r; }
        var e = r.blocks[i], at = i * BLOCK;
        return (db && e.saved && !e.raw ? ask('sums', 'get', [r.id, i]) : Promise.resolve(null)).then(function(q){
          var want = Math.ceil(Math.min(BLOCK, r.n - at) / SUM), k;
          if (q && q.n === Math.min(BLOCK, r.n - at)) {
            var o = at / SUM; note(r, (o + want - 1) * SUM, 0);
            r.lo.set(q.lo, o); r.hi.set(q.hi, o); r.loAt.set(q.loAt, o); r.hiAt.set(q.hiAt, o); return;
          }
          return H.load(r, i).then(function(b){ if (b) for (k = 0; k < b.n; k++) note(r, at + k, b.balance[k]); });
        }).then(function(){ return part(i + 1); });
      };
      r.outlining = part(0); return r.outlining;
    };

    // Opens a session from an earlier visit for more bets: its last, partly filled block is brought back.
    H.resume = function(r){
      var i = r.blocks.length - 1, e = r.blocks[i], part = r.n % BLOCK;
      if (r.dead || !e) return Promise.reject(new Error('gone'));
      return H.outline(r).then(function(){
        if (!part) return null;
        return e.raw || (e.rec ? unpack(e.rec) : ask('blocks', 'get', [r.id, i]).then(function(rec){ return rec && unpack(rec); }));
      }).then(function(b){
        if (!part) return r;
        if (!b || b.n !== part) throw new Error('incomplete');
        var c = new Block(BLOCK); COLS.forEach(function(k){ c[k].set(b[k].subarray(0, part)); });
        c.n = part; c.seeds = b.seeds.slice();
        hot = hot.filter(function(h){ return h[0] !== r || h[1] !== i; });
        e.raw = c; e.rec = null; e.saved = e.off = e.gone = false; return r;
      });
    };

    // ---- Keeping it: the browser's database, or packed in memory when there is none ----
    function ask(store, op, a, b){
      return new Promise(function(ok, no){
        var t = db.transaction(store, op === 'get' || op === 'getAll' ? 'readonly' : 'readwrite'), q = t.objectStore(store)[op](a, b);
        q.onsuccess = function(){ if (op.slice(0, 3) === 'get') ok(q.result); };
        t.oncomplete = function(){ ok(q.result); }; t.onabort = t.onerror = function(){ no(t.error || q.error); };
      });
    }
    function sumsOf(r, i, n){
      var o = i * BLOCK / SUM, e = o + Math.ceil(n / SUM);
      return { n: n, lo: r.lo.slice(o, e), hi: r.hi.slice(o, e), loAt: r.loAt.slice(o, e), hiAt: r.hiAt.slice(o, e) };
    }
    function write(list){   // list: [run, block index, packed]; the session's own line goes with them, so they always agree
      return new Promise(function(ok, no){
        var t = db.transaction(['runs', 'blocks', 'sums'], 'readwrite'), seen = [];
        t.oncomplete = function(){ seen.forEach(function(s){ s[0].kept = Math.max(s[0].kept, s[1]); }); ok(); };
        t.onabort = t.onerror = function(){ no(t.error); };
        list.forEach(function(x){
          if (!x[2].off) t.objectStore('blocks').put(x[2], [x[0].id, x[1]]);
          else t.objectStore('blocks')['delete']([x[0].id, x[1]]);   // an untracked block leaves only its outline
          t.objectStore('sums').put(sumsOf(x[0], x[1], x[2].n), [x[0].id, x[1]]);
          seen = seen.filter(function(s){ return s[0] !== x[0]; }); seen.push([x[0], x[1] * BLOCK + x[2].n, x[2]]);
        });
        seen.forEach(function(s){ var m = meta(s[0], Math.max(s[1], s[0].kept)); m.last = lastOf(s[0], m.n); t.objectStore('runs').put(m, s[0].id); });
        try { if (t.commit) t.commit(); } catch (x) {}   // no need to wait: the page may be closing
      });
    }
    function lastOf(r, n){ var e = r.blocks[Math.floor((n - 1) / BLOCK)]; return e && e.raw ? e.raw.balance[(n - 1) % BLOCK] : r.last; }
    function refused(err){
      var q = !!err && (err.name === 'QuotaExceededError' || /quota|space/i.test(String(err.name) + err.message));
      if (q) H.full = true; else H.failed = true;
      notify('room');
    }
    function inMemory(e, rec){ if (!e.rec) H.memBytes += rec.d.byteLength; e.rec = rec; }
    H.waiting = function(){ return queue.length; };
    H.blocked = function(){   // why betting has to wait, or ''
      if (H.memBytes < H.memCap) return '';
      return H.where === 'browser'
        ? 'Betting is paused so that no bet is lost: this browser has no storage left for the bet history and the memory set aside for it is full too. Delete earlier sessions in Settings > Backup & storage, or turn bet tracking off, to go on.'
        : 'Betting is paused so that no bet is lost: this browser is not letting the page store its bet history, and the memory set aside for it is full. Delete earlier sessions in Settings > Backup & storage, or turn bet tracking off, to go on.';
    };
    function offRec(r, i){ return { n: sizeOf(r, i), off: 1 }; }
    function pump(){   // full blocks, one at a time and in order
      if (saving || !queue.length || !H.opened) return;
      saving = true;
      var q = queue[0], r = q[0], i = q[1], e = r.blocks[i], next = function(){ saving = false; queue.shift(); touch(r, i); notify('saved'); pump(); };
      if (r.dead) { saving = false; queue.shift(); pump(); return; }
      (e.off || allOff(r, i) ? Promise.resolve(offRec(r, i)) : pack(e.raw)).then(function(rec){
        if (r.dead) return;
        if (rec.off) e.off = true;
        if (!db || H.full || H.failed) { if (!rec.off) inMemory(e, rec); return; }
        return write([[r, i, rec]]).then(function(){ e.saved = true; }, function(err){ if (!rec.off) inMemory(e, rec); refused(err); });
      }).then(next, next);
    }
    // The block still being filled is stored as it is every second or so, and when the page is left.
    H.flush = function(leaving){
      notify('flush');
      if (!db || H.full || H.failed) return Promise.resolve();
      var list = [], had = [];
      runs.forEach(function(r){
        if (!r.dirty || r.dead) return;
        var from = r.blocks.length - 1;
        if (leaving) while (from > 0 && !r.blocks[from - 1].saved && !r.blocks[from - 1].rec) from--;
        else if (from > 0 && !r.blocks[from - 1].saved) return;   // earlier blocks first, so nothing is ever missing in the middle
        for (var i = from; i < r.blocks.length; i++) { var b = r.blocks[i].raw, no = (r.blocks[i].off || allOff(r, i)) && sizeOf(r, i) === BLOCK; if ((b || no) && !r.blocks[i].saved) list.push([r, i, no ? offRec(r, i) : plain(b)]); else if (i === r.blocks.length - 1) r.dirty = false; }
        had.push([r, r.n]);
      });
      if (!list.length) {
        if (!timer && runs.some(function(r){ return r.dirty && !r.dead; })) timer = setTimeout(function(){ timer = null; H.flush(); }, 500);
        return Promise.resolve();
      }
      return write(list).then(function(){ had.forEach(function(h){ if (h[0].n === h[1]) h[0].dirty = false; }); }, refused);
    };
    H.idle = function(){   // settles when everything so far is stored
      return ready.then(function wait(){ if (queue.length || saving) return new Promise(function(ok){ setTimeout(ok, 5); }).then(wait); return H.flush(); });
    };
    H.remove = function(list){   // deletes whole sessions, then tries to store what did not fit before
      list.forEach(function(r){
        r.dead = true; var k = runs.indexOf(r); if (k >= 0) runs.splice(k, 1);
        r.blocks.forEach(function(e){ if (e.rec) H.memBytes -= e.rec.d.byteLength; e.rec = null; });
        hot = hot.filter(function(h){ return h[0] !== r; });
      });
      if (!db) { notify('runs'); return Promise.resolve(); }
      return new Promise(function(ok, no){
        var t = db.transaction(['runs', 'blocks', 'sums'], 'readwrite');
        t.oncomplete = ok; t.onabort = t.onerror = function(){ no(t.error); };
        list.forEach(function(r){ t.objectStore('runs')['delete'](r.id);
          var range = root.IDBKeyRange.bound([r.id, 0], [r.id, 1e15]); t.objectStore('blocks')['delete'](range); t.objectStore('sums')['delete'](range); });
      }).then(function(){ H.full = false; H.failed = false; return retry(); }, function(e){ refused(e); }).then(function(){ notify('runs'); notify('room'); });
    };
    function retry(){
      var todo = [];
      runs.forEach(function(r){ r.blocks.forEach(function(e, i){ if ((e.rec || e.off) && !e.saved) todo.push([r, i, e]); }); });
      return (function step(){
        if (!todo.length || H.full || H.failed) return H.flush();
        var x = todo.shift();
        return write([[x[0], x[1], x[2].rec || offRec(x[0], x[1])]]).then(function(){ x[2].saved = true; if (x[2].rec) H.memBytes -= x[2].rec.d.byteLength; x[2].rec = null; return step(); }, refused);
      })();
    }
    H.usage = function(){   // how much room the browser gives this page
      var s = root.navigator && root.navigator.storage;
      return s && s.estimate ? s.estimate().then(function(x){ return { used: x.usage || 0, limit: x.quota || 0 }; }, function(){ return null; }) : Promise.resolve(null);
    };
    H.canZip = canZip;

    ready = new Promise(function(ok){
      var idb = opts.idb, q;
      try { q = idb ? idb.open(DB, 1) : null; } catch (e) { q = null; }
      if (!q) { ok(); return; }
      var late = setTimeout(ok, 4000);
      q.onupgradeneeded = function(){ ['runs', 'blocks', 'sums'].forEach(function(s){ if (!q.result.objectStoreNames.contains(s)) q.result.createObjectStore(s); }); };
      q.onerror = q.onblocked = function(ev){ if (ev && ev.preventDefault) ev.preventDefault(); ok(); };
      q.onsuccess = function(){
        clearTimeout(late); if (H.opened) { q.result.close(); return; }
        db = q.result; db.onversionchange = function(){ db.close(); };
        ask('runs', 'getAll').then(function(list){
          H.where = 'browser';
          var old = (list || []).filter(function(m){ return m && m.n > 0 && typeof m.id === 'number' && typeof m.no === 'number' && isFinite(m.start); })
            .sort(function(a, b){ return a.id - b.id; }).map(function(m){ return new Run(m); });
          var top = old.reduce(function(m, r){ return Math.max(m, r.no); }, 0);
          runs.forEach(function(r){ if (r.no <= top) { top++; r.no = top; r.dirty = true; } });
          Array.prototype.unshift.apply(runs, old);
        }).then(ok, function(){ db = null; ok(); });
      };
    }).then(function(){ H.opened = true; notify('runs'); pump(); });
    H.ready = ready;
    return H;
  }
  root.DiceHistory = { open: open, BLOCK: BLOCK, SUM: SUM };
})(typeof globalThis !== 'undefined' ? globalThis : this);
/* bet-history-end */

(function(){
  // Refuse to run inside another site's frame, so no other page can lay itself over the buttons
  if (window.top !== window.self) {
    document.body.textContent = 'DiceLabs only runs in its own tab. Open this page directly.';
    return;
  }
  var E = window.DiceEngine, $ = function(i){ return document.getElementById(i); };
  var newClientSeed = function(){ return E.randomHex(5); };   // 10 characters, like the provider's
  var seeds = { serverSeed: E.randomHex(32), clientSeed: newClientSeed(), nonce: E.FIRST_NONCE };
  seeds.serverHash = E.sha256Hex(seeds.serverSeed);          // the hash shown when this seed went live
  var nextSeed = { serverSeed: E.randomHex(32) };
  nextSeed.hash = E.sha256Hex(nextSeed.serverSeed);          // committed BEFORE you choose a client seed
  var pairs = [], prevClient = null;
  // live: the session being played, in the bet history; pastRuns: the earlier sessions drawn on the chart
  var live = null, pastRuns = [], lastRec = null, turboLeft = 0, turboId = 0;
  var hist = { id: null, hi: null, lo: 1, sel: null, shown: 500 };        // what the History table shows
  var prevSeed = null, S = null, timer = null, conds = [];
  // runSeq numbers every bet since the session (or run of re-based sessions) began. The engine's
  // own r.n restarts at 1 when a profit stop re-bases into a new session, so charts and the
  // history table use r.seq instead (this was the bug that drew a line back to the chart's start).
  var runSeq = 0;
  // ---- Settings: one object, saved to browser storage when the page is allowed to keep it ----
  var DEFAULTS = {
    theme: 'slate', accent: '', fontSize: 14, compact: false, decimals: 'auto', separators: true,
    confirmClear: true, keys: true, wide: false, collapsed: {}, layout: { wide: {}, narrow: {}, pop: {}, race: {} }, track: true,
    launch: 'zero', launchChance: 33, launchDir: 'under',
    speed: 100, burst: 1, turboN: 1000, histRows: 300,
    chart: { height: 190, bg: '', bgOn: false, grid: true, gridN: 3, gridColor: '', axis: true,
      line: '', lineW: 2, lineStyle: 'straight', area: false, areaOp: 15,
      startLine: true, startColor: '', startDash: 'dashed',
      dots: 'auto', dotMax: 150, dotR: 3.5, winColor: '', lossColor: '', dotRing: true,
      past: true, pastN: 5, pastColor: '', pastOp: 75, pastW: 1.5,
      yMode: 'auto', yValue: 'balance', tip: true, window: 0,
      lanes: ['#5ca8ff', '#e9c66a', '#c58cff', '#4fd1c5', '#ff9f6b', '#f2777c', '#9ad15c', '#e879b9'] }
  };
  var STORE = (function(){   // localStorage only if it really works here; otherwise memory only
    var ok = false, where = 'none';
    try { var k = 'diceLab.probe'; window.localStorage.setItem(k, '1'); ok = window.localStorage.getItem(k) === '1';
      window.localStorage.removeItem(k); } catch (e) { ok = false; }
    if (ok) where = (location.protocol === 'dicelab:') ? 'app' : 'browser';
    return { ok: ok, where: where,
      get: function(k){ if (!ok) return null; try { var v = window.localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
      set: function(k, v){ if (!ok) return false; try { window.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
      del: function(k){ if (!ok) return; try { window.localStorage.removeItem(k); } catch (e) {} } };
  })();
  // Where the windows are. x and w are in 48ths of the page width, h is a height in pixels (0 = as tall as
  // its contents), r is the order from the top. Anything that does not fit these ranges is left out.
  var CARD_IDS = ['game', 'roll', 'run', 'conds', 'sizing', 'tools', 'stops', 'seeds', 'compare'], COLS = 48, MIN_W = 9, MIN_H = 70;
  function cleanLayout(o){
    var out = { wide: {}, narrow: {}, pop: {}, race: {} }, num = function(v, a, b){ return typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, Math.round(v))) : null; };
    if (!o || typeof o !== 'object') return out;
    ['wide', 'narrow'].forEach(function(m){
      var from = o[m]; if (!from || typeof from !== 'object') return;
      CARD_IDS.forEach(function(id){
        var c = Object.prototype.hasOwnProperty.call(from, id) ? from[id] : null; if (!c || typeof c !== 'object') return;
        var w = num(c.w, MIN_W, COLS), x = num(c.x, 0, COLS), h = num(c.h, 0, 4000), ord = num(c.r, 0, 99);
        if (w === null || x === null || ord === null) return;
        out[m][id] = { x: Math.min(x, COLS - w), w: w, h: h && h < MIN_H ? MIN_H : h || 0, r: ord };
      });
    });
    ['pop', 'race'].forEach(function(k){   // the two charts, popped out
      var p = o[k] && typeof o[k] === 'object' ? o[k] : {}, q = { x: num(p.x, 0, 20000), y: num(p.y, 0, 20000), w: num(p.w, 200, 20000), h: num(p.h, 150, 20000) };
      if (q.x !== null && q.y !== null && q.w !== null && q.h !== null) out[k] = q; });
    return out;
  }
  function merge(base, over){   // deep copy of base with over's known keys laid on top (types checked)
    var out = {};
    Object.keys(base).forEach(function(k){
      var b = base[k], o = over ? over[k] : undefined;
      if (b && typeof b === 'object' && !Array.isArray(b)) out[k] = merge(b, (o && typeof o === 'object') ? o : {});
      else if (Array.isArray(b)) out[k] = Array.isArray(o) ? o.slice(0, 32).map(String) : b.slice();
      else if (o !== undefined && typeof o === typeof b) out[k] = o;
      else out[k] = b;
    });
    if (base === DEFAULTS && over && over.collapsed && typeof over.collapsed === 'object') {
      out.collapsed = {}; Object.keys(over.collapsed).forEach(function(k){ out.collapsed[k] = !!over.collapsed[k]; });
    }
    if (base === DEFAULTS) out.layout = cleanLayout(over && over.layout);
    return out;
  }
  // Every stored or restored setting is checked against the choices and ranges the Settings sheet
  // offers, so a hand-edited backup cannot pick an inherited name like "__proto__" or a value that
  // throws or hangs (for example 1e9 bets per tick).
  var SET_RULES = {
    theme: ['slate', 'classic', 'light', 'contrast'], decimals: ['auto', '2', '4', '6', '8'],
    launch: ['zero', 'last', 'session'], launchDir: ['under', 'over'],
    fontSize: [11, 18], launchChance: [E.CHANCE_MIN, E.CHANCE_MAX], speed: [0, 5000], burst: [1, 1000], turboN: [10, 1000000], histRows: [20, 5000],
    'chart.yValue': ['balance', 'profit'], 'chart.yMode': ['auto', 'zero', 'centre'], 'chart.window': [[0, 100, 500, 2000]],
    'chart.lineStyle': ['straight', 'step'], 'chart.startDash': ['dashed', 'dotted', 'solid'], 'chart.dots': ['auto', 'always', 'never'],
    'chart.height': [100, 600], 'chart.gridN': [1, 12], 'chart.lineW': [0.5, 8], 'chart.areaOp': [2, 100], 'chart.dotMax': [10, 5000],
    'chart.dotR': [0.5, 10], 'chart.pastN': [0, 20], 'chart.pastOp': [5, 100], 'chart.pastW': [0.5, 6]
  };
  var SET_COLORS = ['accent', 'chart.bg', 'chart.gridColor', 'chart.line', 'chart.startColor', 'chart.winColor', 'chart.lossColor', 'chart.pastColor'];
  function cleanSettings(s){
    Object.keys(SET_RULES).forEach(function(path){
      var r = SET_RULES[path], ks = path.split('.'), o = s, d = DEFAULTS;
      for (var i = 0; i < ks.length - 1; i++) { o = o[ks[i]]; d = d[ks[i]]; }
      var k = ks[ks.length - 1], v = o[k];
      if (typeof r[0] === 'string') { if (r.indexOf(v) < 0) o[k] = d[k]; }
      else if (Array.isArray(r[0])) { if (r[0].indexOf(+v) < 0) o[k] = d[k]; else o[k] = +v; }
      else if (typeof v !== 'number' || !isFinite(v)) o[k] = d[k];
      else o[k] = Math.max(r[0], Math.min(r[1], v));
    });
    SET_COLORS.forEach(function(path){
      var ks = path.split('.'), o = ks.length > 1 ? s[ks[0]] : s, k = ks[ks.length - 1];
      if (o[k] !== '' && !/^#[0-9a-fA-F]{6}$/.test(o[k])) o[k] = '';
    });
    s.chart.lanes = s.chart.lanes.slice(0, 8).map(function(c){ return /^#[0-9a-fA-F]{6}$/.test(c) ? c : '#888888'; });
    if (!s.chart.lanes.length) s.chart.lanes = DEFAULTS.chart.lanes.slice();
    return s;
  }
  var SESS = null;   // remembers the session between visits; set up at the end
  function loadSettings(o){ return cleanSettings(merge(DEFAULTS, o)); }
  var SET = loadSettings(STORE.get('diceLab.settings.v1'));
  function saveSettings(){ cleanSettings(SET); STORE.set('diceLab.settings.v1', SET); if (SESS) SESS.sync(); }

  var dec = function(x){
    if (SET.decimals !== 'auto') return +SET.decimals;
    var a = Math.abs(x); return a && a < 0.01 ? 8 : 2; };
  var fmt = function(x, d){ d = d === undefined ? dec(x) : d;
    return Number(x).toLocaleString('en-US', {minimumFractionDigits:d, maximumFractionDigits:d, useGrouping: SET.separators}); };
  var esc = function(s){ return String(s).replace(/[&<>"']/g, function(c){
    return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };

  function opts(list, val){
    return list.map(function(o){ return '<option value="'+o[0]+'"'+(o[0]===val?' selected':'')+'>'+o[1]+'</option>'; }).join('');
  }
  var TRIG = E.TRIGGERS.map(function(t){ return [t[0],t[1]]; });
  var ACT  = E.ACTIONS.map(function(a){ return [a[0],a[1]]; });
  var kindOf = function(t){ var f = E.TRIGGERS.filter(function(x){return x[0]===t;})[0]; return f ? f[2] : 'count'; };
  var needsVal = function(a){ var f = E.ACTIONS.filter(function(x){return x[0]===a;})[0]; return f ? f[2] : false; };
  var valKind = function(a){ var f = E.ACTIONS.filter(function(x){return x[0]===a;})[0]; return f ? f[3] : ''; };
  var valStep = function(a){ return valKind(a) === 'amount' ? '0.00000001' : '0.01'; };

  // The provider's condition blocks (see DiceCondBlocks). Open blocks are remembered by object, so moving a
  // block keeps it open; presets and loaded strategies start minimized, as at the provider.
  var condOpen = typeof WeakSet === 'function' ? new WeakSet() : { has:function(){return false;}, add:function(){}, 'delete':function(){} };
  function drawConds(){
    DiceCondBlocks.render($('conds'), conds, { open: condOpen, id: 'lab',
      empty: 'No conditions: every bet is your bet amount at your win chance.',
      onChange: function(kind, c){
        if (kind === 'threshold') markCondScale();
        else if (kind === 'actionValue') { if (valKind(c.action) === 'amount') markCondScale(); refresh(); }
        else if (kind === 'count') {}
        else { markCondScale(); refresh(); }
      } });
  }

  var RUN = { hits:0, wagered:0, bets:0, net:0, start:null };
  var r8s = function(x){ var v = (+x); if (!isFinite(v)) return '0';
    return v.toFixed(8).replace(/0+$/,'').replace(/\.$/,''); };

  // Conditions can hold absolute currency numbers: profit thresholds scale with the
  // BALANCE, bet thresholds and Set-amount values scale with the BASE BET. Each such
  // number keeps a snapshot normalised to balance 1 / base 1, so rescaling is always
  // computed from the snapshot and can never drift by chaining.
  var condBal = null, condBase = null, spRel = null, slRel = null;
  function snapKind(c){
    var k = {};
    if (E.LEVEL[c.trigger]) k.value = 'bal';   // Balance, Loss and Profit amounts follow the balance
    if (c.action === 'setBet' || c.action === 'addBet' || c.action === 'subBet') { if (c.amount !== undefined && c.amount !== null) k.amount = 'base';
      else if (!k.value) k.value = 'base'; }
    return k;
  }
  // record current numbers as relative to the balance/base they were written for
  function snapshotConds(bal, base){
    conds.forEach(function(c){
      var k = snapKind(c);
      if (k.value)  c._rv = (+c.value||0)  / ((k.value  === 'bal' ? bal : base) || 1);
      if (k.amount) c._ra = (+c.amount||0) / (base || 1);
    });
  }
  function applyCondScale(bal, base){
    var n = 0;
    conds.forEach(function(c){
      var k = snapKind(c);
      if (k.value && c._rv !== undefined) {
        var v = +(c._rv * (k.value === 'bal' ? bal : base)).toFixed(8);
        if (v !== c.value) { c.value = v; n++; }
      }
      if (k.amount && c._ra !== undefined) {
        var a = +(c._ra * base).toFixed(8);
        if (a !== c.amount) { c.amount = a; n++; }
      }
    });
    return n;
  }
  function markCondScale(){
    condBal = +$('bal').value||0; condBase = +$('base').value||0;
    snapshotConds(condBal, condBase);
  }

  function applySizing(){
    var mode = $('sizeMode').value, bal = +$('bal').value||0, v = +$('sizeVal').value||0;
    $('sizeRow').style.display = mode === 'fixed' ? 'none' : '';
    $('sizeLbl').textContent = mode === 'div' ? 'Divisor' : 'Percent';
    $('base').readOnly = mode !== 'fixed';
    $('base').style.opacity = mode === 'fixed' ? '1' : '.75';
    if (mode === 'div' && v > 0) $('base').value = r8s(bal / v);
    else if (mode === 'pct' && v > 0) $('base').value = r8s(bal * v / 100);
    $('sizeOut').value = $('base').value;
    var base = +$('base').value||0, spm = +$('spMult').value||0, slp = +$('slPct').value||0;
    // keep condition numbers in step with the recomputed bet
    var rescaled = 0;
    if (mode !== 'fixed' && bal > 0 && base > 0) {
      rescaled = applyCondScale(bal, base);
      if (rescaled && typeof drawConds === 'function') drawConds();
    }
    // stops typed as plain amounts follow the balance too. Each keeps its size as a
    // fraction of the balance it was written for, so rescaling never drifts.
    if (mode !== 'fixed' && bal > 0) {
      if (!(spm > 0)) { if (spRel === null) spRel = (+$('sp').value||0) / bal; else $('sp').value = r8s(spRel * bal); }
      if (!(slp > 0)) { if (slRel === null) slRel = (+$('sl').value||0) / bal; else $('sl').value = r8s(slRel * bal); }
    } else { spRel = null; slRel = null; }
    condBal = bal; condBase = base;
    $('sp').readOnly = spm > 0; $('sl').readOnly = slp > 0;
    if (spm > 0) $('sp').value = r8s(base * spm);
    if (slp > 0) $('sl').value = r8s(safeStop(Math.max(0, bal*slp/100)).stop);
    var bits = [];
    if (mode !== 'fixed') bits.push('Bet is <strong>' + fmt(base) + '</strong>, recomputed whenever you change the balance.');
    if (spm > 0) bits.push('Stop on profit <strong>' + fmt(+$('sp').value) + '</strong>.');
    if (slp > 0) bits.push('Stop on loss <strong>' + fmt(+$('sl').value) + '</strong>, so a run of straight losses ends at or under ' + slp + '% of balance.');
    if (rescaled) bits.push('Rescaled <strong>' + rescaled + '</strong> condition value' + (rescaled===1?'':'s') + ' to the new balance.');
    if (!bits.length) bits.push('Everything is set manually. Pick a divisor or percent to have the bet follow the balance.');
    $('sizeHint').innerHTML = bits.join(' ');
  }

  // ---- Win chance, multiplier and roll target: three ways to set the same thing, all held to the provider's
  // limits. A value outside them stays as typed with "Minimum is" or "Maximum is" under the box, and
  // betting is off until it is changed. Meanwhile the last allowed win chance is used for what is shown.
  var goodCh = 33, badBox = '';   // badBox: which of the three boxes holds a value that isn't allowed
  function limitsOf(id){
    if (id === 'mult') return [E.multiplierFor(E.CHANCE_MAX), E.multiplierFor(E.CHANCE_MIN), '\u00d7'];
    if (id === 'chance' || $('dir').value === 'under') return [E.CHANCE_MIN, E.CHANCE_MAX, id === 'chance' ? '%' : ''];
    return [E.targetFor(E.CHANCE_MAX, 'over'), E.targetFor(E.CHANCE_MIN, 'over'), ''];
  }
  function boxError(id){
    var L = limitsOf(id), v = $(id).value.trim();
    return E.limitText(v === '' ? NaN : +v, L[0], L[1], L[2]);
  }
  function chanceNow(){
    if (!badBox && !boxError('chance')) goodCh = E.clampChance(+$('chance').value);
    return goodCh;
  }
  function setBadBox(id){
    badBox = id || '';
    ['chance','mult','target'].forEach(function(k){
      $(k + 'Err').textContent = k === badBox ? boxError(k) : '';
      $(k).classList.toggle('badlim', k === badBox);
    });
  }
  // puts an allowed win chance in every box; the box being typed in is left alone
  function putChance(ch, from){
    goodCh = E.clampChance(ch); setBadBox('');
    if (from !== 'chance') $('chance').value = from ? goodCh.toFixed(2) : goodCh;
    if (from !== 'chSlider') $('chSlider').value = Math.round(goodCh * 100);
    if (from !== 'mult') $('mult').value = E.multiplierFor(goodCh).toFixed(4);
    if (from !== 'target') $('target').value = E.targetFor(goodCh, $('dir').value).toFixed(2);
  }
  function typedBox(id, done){
    var err = boxError(id), v = +$(id).value;
    if (err) setBadBox(id);
    else putChance(id === 'mult' ? E.chanceForMultiplier(v) : id === 'target' && $('dir').value === 'over' ? 100 - v : v, done ? (id === 'chance' ? '' : 'done') : id);
    refresh(); if (S && S.bets === 0) newSession();
  }
  // why betting is off right now, or '' when everything is within the limits
  function limitProblem(){
    if (SESS && SESS.waking) return 'Opening your last session.';
    if (badBox) return { chance: 'Win chance', mult: 'Multiplier', target: 'Roll target' }[badBox] + ': ' + boxError(badBox) + '.';
    for (var i = 0; i < conds.length; i++) {
      var c = conds[i];
      if (c.enabled === false || c.action !== 'setChance') continue;
      var t = E.limitText(+(E.LEVEL[c.trigger] ? c.amount : c.value) || 0, E.CHANCE_MIN, E.CHANCE_MAX, '%');
      if (t) return 'Condition ' + (i + 1) + ', Set win chance: ' + t + '.';
    }
    return '';
  }
  function cfg(){
    return { base:+$('base').value||0.00000001, chance:chanceNow(), dir:$('dir').value,
             balance:+$('bal').value||0, conditions:conds,
             stopProfit:+$('sp').value||0, stopLoss:+$('sl').value||0,
             maxBets:+$('maxb').value||0,
             stopOnAnyWin:$('anyWin').checked };
  }
  // A run of straight losses, played by the engine with these conditions: the bet placed each time
  // and the total lost after it. For strategies that raise the bet after losses this is the worst run,
  // so a stop on loss set at one of these totals ends that run exactly there.
  function lossRun(list, base, bal, chance, dir, upTo){
    // the balance is left out (set very high) so the run shows what the conditions do, not when money runs out
    var cfg = { base: base, chance: E.clampChance(chance||49.5), dir: dir === 'over' ? 'over' : 'under', balance: 1e15,
                conditions: cleanConds(list), stopProfit: 0, stopLoss: 0, maxBets: 0, stopOnAnyWin: false };
    var s = E.newSession(cfg), bets = [], lost = [], flat = 0, i;
    for (i = 0; i < 5000 && !s.stopped && s.bet > 0; i++) {
      bets.push(s.bet); E.settle(s, false, null); lost.push(-s.net);
      if (-s.net > upTo + 1e-9) break;
      flat = (bets.length > 1 && bets[bets.length-1] === bets[bets.length-2]) ? flat + 1 : 0;
      if (flat >= 200) break;   // the bet has settled at one size; the rest of the run is that bet again and again
    }
    return { bets: bets, lost: lost, ended: s.stopped, flatBet: flat >= 200 ? bets[bets.length-1] : 0 };
  }
  // The stop on loss that keeps a run of straight losses at or under upTo: the largest total lost
  // that run reaches without passing upTo (0 when even the first bet passes it).
  function safeStopFor(list, base, bal, chance, dir, upTo){
    var r = lossRun(list, base, bal, chance, dir, upTo), stop = 0, i;
    for (i = 0; i < r.lost.length; i++) if (r.lost[i] <= upTo + 1e-9) stop = Math.max(stop, r.lost[i]);
    if (r.flatBet > 0 && r.lost.length && r.lost[r.lost.length-1] <= upTo)
      stop = r.lost[r.lost.length-1] + Math.floor((upTo - r.lost[r.lost.length-1]) / r.flatBet + 1e-9) * r.flatBet;
    return { stop: +r8s(stop), run: r };
  }
  function safeStop(upTo){
    return safeStopFor(conds, +$('base').value||0, +$('bal').value||0, chanceNow(), $('dir').value, upTo);
  }
  // A losing-streak reset is how the provider limits how far the bet can climb, since it has no bet limit.
  function hasLossReset(list){
    return list.some(function(c){ return c.enabled !== false && c.on === 'losses' && c.action === 'resetBet' &&
      ['streakGreater','firstStreak','everyStreak','every'].indexOf(c.trigger) >= 0 && !(c.trigger === 'every' && (+c.n||1) === 1); });
  }
  function refresh(){
    var off = limitProblem(); ['bet1','auto','turbo'].forEach(function(id){ $(id).disabled = !!off; $(id).title = off; });
    $('trendBet').disabled = $('trendAuto').disabled = !!off;
    if (off) stop();
    $('mult').min = limitsOf('mult')[0]; $('mult').max = limitsOf('mult')[1];
    $('target').min = limitsOf('target')[0]; $('target').max = limitsOf('target')[1];
    $('targetLab').textContent = $('dir').value === 'under' ? 'Roll Under' : 'Roll Over';
    var ch = chanceNow(), m = E.multiplierFor(ch);
    $('chLab').textContent = '\u2014 ' + E.winOutcomes(ch).toLocaleString() + ' of 10,001 outcomes';
    $('payline').innerHTML = 'Payout <strong>' + m.toFixed(4) + 'x</strong> &middot; target ' +
      (($('dir').value==='under') ? 'Under ' : 'Over ') + E.targetFor(ch, $('dir').value).toFixed(2);
    if ($('sizeMode')) applySizing();
    var b = +$('bal').value||0;
    var tgt = E.targetFor(ch, $('dir').value), pct = tgt, busy = document.activeElement;
    if (!badBox && busy !== $('mult')) $('mult').value = m.toFixed(4);
    if (!badBox && busy !== $('target')) $('target').value = tgt.toFixed(2);
    $('roMult').innerHTML = m.toFixed(4) + '&times;';
    $('roDirK').textContent = $('dir').value === 'under' ? 'Roll Under' : 'Roll Over';
    $('roTarget').textContent = tgt.toFixed(2);
    $('roChance').textContent = ch.toFixed(4) + '%';
    if ($('dir').value === 'under') {
      $('fWin').style.left = '0%'; $('fWin').style.width = pct + '%';
      $('fLose').style.left = pct + '%'; $('fLose').style.width = (100-pct) + '%';
    } else {
      $('fLose').style.left = '0%'; $('fLose').style.width = pct + '%';
      $('fWin').style.left = pct + '%'; $('fWin').style.width = (100-pct) + '%';
    }
    $('knob').style.left = pct + '%';
    var R = Math.max(0, riskPct()/100*b), ss = safeStop(R), rb = ss.run.bets, grows = rb.length > 1 && rb[rb.length-1] > rb[0] + 1e-12;
    var hint = 'A stop on loss is checked after each bet, so the last bet can take you past it. ';
    if (!(R > 0)) hint += 'Set a percentage above 0 to get a suggested stop.';
    else if (!(ss.stop > 0)) hint += 'Your first bet alone loses more than ' + riskPct() + '% of balance, so no stop on loss can keep a session under it.';
    else {
      var same = rb.every(function(x){ return x === rb[0]; });
      hint += (same ? 'If every bet loses, your bet stays at <strong>' + fmt(rb[0]) + '</strong>. '
        : 'If every bet loses, your bets go <strong>' + rb.slice(0, 6).map(function(x){ return fmt(x); }).join(', ') + '</strong>' + (rb.length > 6 ? ' and so on' : '') + '. ') +
        'To keep that run under ' + riskPct() + '% of balance, set stop on loss to about <strong>' + fmt(ss.stop) + '</strong>.';
      if (grows) hint += ' Bets that rise after losses are why a session can lose more than the stop on loss looks like it allows.' +
        (hasLossReset(conds) ? '' : ' To keep them smaller, you can add a condition such as On Streak greater than 3 Losses &gt; Reset bet amount.');
    }
    $('slhint').innerHTML = hint;
  }

  function newSession(){
    if (live && live.n) {
      HIST.close(live); pastRuns.push(live);
      while (pastRuns.length > Math.max(0, SET.chart.pastN)) pastRuns.shift();
    }
    S = E.newSession(cfg()); runSeq = 0; lastRec = null;
    live = HIST.begin({ start: S.balance, name: stratName() || '' });
    trend.view = null; if (hist.id === null) { hist.hi = null; drawHist(); }
    drawHistRuns();
    $('stopMsg').className = 'banner'; stats();
  }
  function stats(){
    queueTrend();
    $('trendLive').textContent = 'Balance ' + fmt(S.balance) + ' (' + (S.net >= 0 ? '+' : '') + fmt(S.net) + '), ' + S.bets.toLocaleString('en-US') + ' bets';
    $('sBal').textContent = fmt(S.balance);
    $('sNet').textContent = (S.net>=0?'+':'') + fmt(S.net);
    $('sNet').className = 'v ' + (S.net>0?'w':S.net<0?'l':'');
    $('sWag').textContent = fmt(S.wagered);
    $('sBets').textContent = S.bets + ' (' + S.wins + '/' + S.losses + ')';
    $('sNext').textContent = fmt(S.bet);
    $('sCh').textContent = S.chance.toFixed(2);
    $('sMax').textContent = fmt(S.maxBet);
    $('sDD').textContent = fmt(S.drawdown);
    $('sWS').textContent = S.bestWinStreak;
    $('sLS').textContent = S.worstLossStreak;
    $('nonceView').value = betsOnPair();
    $('rotCount').value = S.rotations;
  }
  function showRoll(r){
    var el = $('lastRoll');
    el.style.display = ''; el.style.left = r.roll + '%';
    el.textContent = r.roll.toFixed(2);
    el.style.color = r.win ? 'var(--win)' : 'var(--lose)';
    el.style.borderColor = r.win ? 'var(--win)' : 'var(--lose)';
  }
  // ---- The bet history: every bet of this session and all earlier ones (see DiceHistory) ----
  var HIST = window.DiceHistory.open({
    idb: (function(){ try { return window.indexedDB || null; } catch (e) { return null; } })(),
    nextNo: function(){   // sessions are numbered on from the last one, also after a visit or in a second tab
      var n = HIST.runs.reduce(function(m, r){ return Math.max(m, r.no); }, 0), kept = STORE.get('diceLab.sessions.v1');
      n = Math.max(n, typeof kept === 'number' && kept >= 0 && kept < 1e12 ? Math.floor(kept) : 0) + 1;
      STORE.set('diceLab.sessions.v1', n); return n; },
    notify: function(what){
      if (what === 'flush') { if (SESS) SESS.save(); return; }
      if (what === 'loaded') { queueHist(); queueTrend(); }
      else if (what === 'runs') { drawHistRuns(); queueHist(); }
      else if (what === 'room') { drawRoom(); }
      if (what !== 'saved' && $('hsText')) drawHistStore();
    } });
  var N0 = function(n){ return Number(n).toLocaleString('en-US'); };
  function histRunShown(){ return hist.id === null ? live : HIST.run(hist.id) || live; }
  function histPage(){ return Math.max(20, Math.min(5000, SET.histRows|0)); }
  function histTop(run){ var n = run ? run.n : 0; return hist.hi === null ? n : Math.max(Math.min(n, histPage()), Math.min(n, hist.hi)); }   // the newest bet on the page shown
  function whenText(at){ var d = new Date(at);
    return isFinite(d.getTime()) ? d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }) : ''; }
  function runName(r){
    if (r === live) return !r.n ? 'This session (no bets yet)' : r.no ? 'This session (session ' + r.no + ')' : 'This session (bet tracking off)';
    var when = whenText(r.at);
    return 'Session ' + r.no + (r.grp ? ', side-by-side row ' + r.row : '') + ' \u00b7 ' + when + ' \u00b7 ' + N0(r.n) + ' bet' + (r.n === 1 ? '' : 's') + ' \u00b7 ' + (r.last >= r.start ? '+' : '') + fmt(r.last - r.start) + (r.name ? ' \u00b7 ' + r.name : '');
  }
  function drawHistRuns(){
    var sel = $('histRun'), old = HIST.runs.filter(function(r){ return r !== live; }), list = old.slice(-hist.shown).reverse();
    if (hist.id !== null) { var c = HIST.run(hist.id); if (c && c !== live && list.indexOf(c) < 0) list.push(c); }
    sel.innerHTML = (live ? '<option value="">' + esc(runName(live)) + '</option>' : '') +
      list.map(function(r){ return '<option value="' + r.id + '">' + esc(runName(r)) + '</option>'; }).join('') +
      (old.length > hist.shown ? '<option value="more">Show ' + N0(Math.min(500, old.length - hist.shown)) + ' older sessions</option>' : '');
    sel.value = hist.id === null ? '' : String(hist.id);
    drawRacePick();
  }
  var histQueued = false, histCost = 0;
  function queueHist(){   // at most once a frame, and less often when a page of rows is slow to draw
    if (histQueued) return; histQueued = true;
    setTimeout(function(){ histQueued = false; drawHist(); }, Math.max(30, Math.min(1000, histCost * 6)));
  }
  function drawHist(){
    var run = histRunShown(), body = $('hist'), tab = $('tab-hist');
    if (tab.style.display === 'none' || tab.parentNode.classList.contains('shut')) return;
    var t0 = Date.now(), n = run ? run.n : 0, hi = histTop(run), lo = hi, html = [], room = histPage(), r, i, g;
    if (!n) html.push('<tr><td colspan="8" class="mut" style="text-align:center;padding:16px">No bets yet</td></tr>');
    for (i = hi; n && i >= 1 && room > 0; i--, room--) {
      g = HIST.offAt(run, i); lo = g ? g[0] : i;
      if (g) {   // a stretch played with tracking off takes one line
        html.push('<tr class="gap"><td colspan="8" class="mut">' + (g[0] === g[1] ? 'Bet ' + N0(g[0]) + ' was' : 'Bets ' + N0(g[0]) + ' to ' + N0(g[1]) + ' were') + ' played with bet tracking off, so ' + (g[0] === g[1] ? 'it was' : 'they were') + ' not saved</td></tr>');
        i = g[0]; continue;
      }
      r = HIST.row(run, i);
      var here = hist.sel && hist.sel.id === run.id && hist.sel.seq === i ? ' class="here" aria-current="true"' : '';
      html.push(!r ? '<tr' + here + '><td>' + i + '</td><td colspan="7" class="mut">' + (HIST.gone(run, i) ? 'This bet could not be read back from this browser\'s storage' : 'Reading...') + '</td></tr>' :
        '<tr' + here + '><td>'+i+'</td><td class="mut">'+r.nonce+'</td><td>'+fmt(r.bet)+'</td>'+
        '<td class="mut">'+r.chance.toFixed(2)+'</td>'+
        '<td class="mut">'+(r.dir==='under'?'U ':'O ')+r.target.toFixed(2)+'</td>'+
        '<td class="'+(r.win?'w':'l')+'">'+r.roll.toFixed(2)+'</td>'+
        '<td class="'+(r.win?'w':'l')+'">'+(r.profit>=0?'+':'')+fmt(r.profit)+'</td>'+
        '<td>'+fmt(r.balance)+'</td></tr>');
    }
    lo = n ? Math.max(1, lo) : 0; hist.lo = lo; body.innerHTML = html.join('');
    $('histAt').textContent = n ? 'Bets ' + N0(lo) + ' to ' + N0(hi) + ' of ' + N0(n) : '';
    $('histNewest').disabled = $('histNewer').disabled = hi >= n && (hist.hi === null || run !== live);
    $('histOlder').disabled = $('histOldest').disabled = lo <= 1;
    $('histChart').style.display = hist.sel && run && hist.sel.id === run.id ? '' : 'none';
    $('csvBtn').disabled = !run || !HIST.kept(run);
    drawRoom(); histCost = Date.now() - t0;
  }
  function drawRoom(){   // says where the bets are, and says it loudly when the browser stops storing them
    var bets = HIST.runs.reduce(function(m, r){ return m + HIST.kept(r); }, 0), k = HIST.runs.length;
    var count = k ? N0(bets) + ' bet' + (bets === 1 ? '' : 's') + ' in ' + N0(k) + ' session' + (k === 1 ? '' : 's') + '. ' : '';
    $('histRoom').textContent = !HIST.opened ? 'Opening the saved bets…' : count + (HIST.where === 'browser' ? (SET.track ? 'Every bet is kept in this browser until you delete it. ' : 'What was saved before stays in this browser until you delete it. ') + 'Press a point on the balance chart or the side-by-side chart to jump to its bet here.'
      : 'This browser does not let the page store its bet history, so bets are kept until you close or reload the page.');
    var msg = HIST.full ? 'This browser has no storage left for the bet history. Nothing was lost: new bets are kept in memory until you close or reload the page. To make room, delete earlier sessions in Settings > Backup & storage.'
      : HIST.failed ? 'This browser stopped storing the bet history. Nothing was lost: new bets are kept in memory until you close or reload the page.' : '';
    $('roomMsg').className = 'banner' + (msg ? ' show bad' : ''); $('roomMsg').textContent = msg;
  }
  function size(b){ return b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(b >= 1e8 ? 0 : 1) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB'; }
  function drawHistStore(){
    var bets = HIST.runs.reduce(function(m, r){ return m + HIST.kept(r); }, 0), k = HIST.runs.length;
    var text = 'The bet history holds ' + N0(bets) + ' bets in ' + N0(k) + ' session' + (k === 1 ? '' : 's') + '. Nothing is ever deleted to make room. ' + (SET.track ? '' : 'Bet tracking is off, so new bets are not added. ');
    text += HIST.where === 'browser' ? 'It is kept in this browser only, nobody else can see it, and a bet takes about 7 to 40 bytes. If this browser runs out of storage, the page says so and keeps new bets in memory, and betting pauses before that fills up. Clearing the site data, or using a private window, removes it.'
      : 'This browser does not let the page store it, so it lasts until you close or reload the page. If the memory set aside for it fills up, betting pauses.';
    if (!HIST.opened) text = 'Opening the saved bets…';
    $('hsText').textContent = text;
    $('hsDel').disabled = !HIST.runs.some(function(r){ return !inPlay(r); });
    HIST.usage().then(function(u){ if (u && u.limit && HIST.where === 'browser' && $('hsText')) $('hsText').textContent = text + ' This page now uses ' + size(u.used) + ' of the ' + size(u.limit) + ' this browser allows it.'; });
  }
  function histSay(t){ $('histMsg').className = 'banner' + (t ? ' show info' : ''); $('histMsg').textContent = t || ''; }
  function inPlay(r){ return r === live || lanes.some(function(l){ return l.run === r; }); }   // on screen now, so still growing or not reset yet
  // Opens the History on one exact bet and marks it. Every point on both charts and the Find box end up here.
  function openBet(run, seq){
    [trend, race].forEach(function(c){ if (c.mode() === 'full') c.to(c.was || 'home'); });
    var off = HIST.offAt(run, seq);
    hist.id = run === live ? null : run.id; hist.hi = Math.min(run.n, seq + Math.floor(histPage() / 2)); hist.sel = off ? null : { id: run.id, seq: seq };
    if (!off) (run.grp ? race : trend).mark = { run: run, seq: seq };
    histSay(off ? 'Bet ' + N0(seq) + ' was played with bet tracking off, so it was not saved.' : '');
    showHist(); (run.grp ? race : trend).queue(); toBet();
    if (!off) HIST.find(run, seq).then(function(r){ if (hist.sel && hist.sel.id === run.id && hist.sel.seq === seq) { drawHist(); toBet(); if (!r) histSay('Bet ' + N0(seq) + ' could not be read back from this browser\'s storage. It may have been deleted in another tab.'); } });
  }
  function showHist(){
    var card = document.querySelector('.card[data-card=tools]');
    if (card.classList.contains('shut')) { SET.collapsed.tools = false; card.classList.remove('shut'); saveSettings(); placeBoard(); }
    document.querySelector('.tabs button[data-tab=hist]').click();
    drawHistRuns(); drawHist();
  }
  function toBet(){
    var tr = $('hist').querySelector('.here'); if (!tr) return;
    tr.scrollIntoView({ block: 'center' });
    // not underneath a popped out chart: the row goes to the middle of the tallest free strip of the screen
    var a = tr.getBoundingClientRect(), H = window.innerHeight, top = 0, best = [0, 0], hidden = false;
    var boxes = [trend, race].filter(function(c){ return c.mode() === 'out'; }).map(function(c){ return c.box.getBoundingClientRect(); })
      .filter(function(b){ return a.left < b.right && a.right > b.left; }).sort(function(p, q){ return p.top - q.top; });
    boxes.forEach(function(b){ if (a.top < b.bottom && a.bottom > b.top) hidden = true; if (b.top - top > best[1] - best[0]) best = [top, b.top]; top = Math.max(top, b.bottom); });
    if (H - top > best[1] - best[0]) best = [top, H];
    if (hidden && best[1] - best[0] > 60) window.scrollBy(0, a.top - (best[0] + best[1]) / 2);
  }
  function findBet(){
    var run = histRunShown(), v = Math.floor(+$('histBet').value);
    if (!run || !run.n) { histSay('This session has no bets yet.'); return; }
    if (!(v >= 1 && v <= run.n)) { histSay((run === live ? 'This session' : 'Session ' + run.no) + ' has bets 1 to ' + N0(run.n) + '.'); return; }
    openBet(run, v);
  }
  $('histGo').onclick = findBet;
  $('histBet').onkeydown = function(e){ if (e.key === 'Enter') findBet(); };
  $('histRun').onchange = function(){
    if (this.value === 'more') { hist.shown += 500; drawHistRuns(); return; }
    hist.id = this.value === '' ? null : +this.value; hist.hi = null; histSay(''); drawHist();
  };
  function histMove(to){ var run = histRunShown(); if (!run) return; hist.hi = to === null || (to >= run.n && to !== 0) ? null : Math.max(1, to); drawHist(); $('histWrap').scrollTop = 0; }
  $('histNewest').onclick = function(){ histMove(null); };
  $('histNewer').onclick = function(){ var run = histRunShown(), i = histTop(run), k = histPage(), g; while (k-- > 0 && i < run.n) { g = HIST.offAt(run, i + 1); i = g ? g[1] : i + 1; } histMove(i); };
  $('histOlder').onclick = function(){ histMove(Math.max(1, hist.lo - 1)); };
  $('histOldest').onclick = function(){ histMove(1); };
  $('histChart').onclick = function(){ var r = hist.sel && HIST.run(hist.sel.id); if (r) showOnChart(r, hist.sel.seq); };
  // ---- The balance charts. One for the session (with earlier ones, aligned by bet number) and one for the
  // side-by-side rows; both zoom, move along, pop out, fill the page and open the bet under a point. ----
  function col(v, cssVar){ return /^#[0-9a-fA-F]{3,8}$/.test(v || '') ? v : 'var(' + cssVar + ')'; }
  var DASH = { dashed: '4 4', dotted: '1.5 3', solid: '' };
  // Shared frame for the two charts: background, grid, value labels and bet-number labels.
  function chartFrame(svg, lo, hi, x0, x1, tall){   // tall: fill this many pixels instead of the height in Settings
    var C = SET.chart, H = tall || Math.max(100, Math.min(600, C.height|0 || 190));
    svg.style.height = tall ? '100%' : H + 'px';
    var W = Math.max(280, svg.clientWidth || svg.parentNode.clientWidth || 600);
    var wide = Math.max(fmt(hi + (hi - lo) * 0.06).length, fmt(lo - (hi - lo) * 0.06).length);   // room for the longest balance on the axis
    var L = C.axis ? Math.max(62, Math.min(W / 3, 12 + wide * 6)) : 8, R = 10, T = 10, B = C.axis ? 22 : 8, pw = W - L - R, ph = H - T - B;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    if (hi - lo < 1e-12) { hi += Math.max(Math.abs(hi) * 0.01, 1e-8); lo -= Math.max(Math.abs(lo) * 0.01, 1e-8); }
    var pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    var X = function(n){ return L + (n - x0) / (x1 - x0) * pw; }, Y = function(b){ return T + (hi - b) / (hi - lo) * ph; };
    var g = [];
    if (C.bgOn) g.push('<rect x="0" y="0" width="' + W + '" height="' + H + '" fill="' + col(C.bg, '--panel2') + '"/>');
    var gn = Math.max(1, Math.min(12, C.gridN|0 || 3));
    for (var k = 0; k <= gn; k++) {
      var v = lo + (hi - lo) * k / gn, y = Y(v).toFixed(1);
      if (C.grid) g.push('<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" stroke="' + col(C.gridColor, '--line') + '" stroke-width="1"/>');
      if (C.axis) g.push('<text x="' + (L - 6) + '" y="' + (+y + 3) + '" text-anchor="end">' + fmt(v) + '</text>');
    }
    if (C.axis) {
      g.push('<text x="' + L + '" y="' + (H - 6) + '">bet ' + x0 + '</text>');
      g.push('<text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end">bet ' + x1 + '</text>');
      if (pw > 460) for (var j = 1; j < 4; j++) { var bn = Math.round(x0 + (x1 - x0) * j / 4);
        if (bn > x0 && bn < x1 && x1 - x0 >= 8) g.push('<text x="' + X(bn).toFixed(1) + '" y="' + (H - 6) + '" text-anchor="middle">' + bn + '</text>'); }
    }
    return { g: g, X: X, Y: Y, L: L, R: R, T: T, W: W, H: H, pw: pw, ph: ph, x0: x0, x1: x1, lo: lo, hi: hi };
  }
  function seriesPath(F, pts, step){
    return pts.map(function(q, i){
      var x = F.X(q.n).toFixed(1), y = F.Y(q.v).toFixed(1);
      if (!i) return 'M' + x + ' ' + y;
      return step ? 'H' + x + 'V' + y : 'L' + x + ' ' + y;
    }).join('');
  }
  function yRange(start, lists){
    var lo = start, hi = start;
    lists.forEach(function(p){ p.forEach(function(q){ if (q.v < lo) lo = q.v; if (q.v > hi) hi = q.v; }); });
    var m = SET.chart.yMode;
    if (m === 'zero') { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    if (m === 'centre') { var d = Math.max(hi - start, start - lo); lo = start - d; hi = start + d; }
    return [lo, hi];
  }
  // The points to draw for one session between bets a and b: every bet when there is a pixel for each, and
  // otherwise the lowest and highest of each small group, so no spike is lost. Every point is a real bet.
  function pointsOf(run, a, b, pw, prof){
    var out = [], base = prof ? run.start : 0, from = Math.max(1, a), to = Math.min(run.n, b), all = true;
    var put = function(n, v, w){ out.push({ n: n, b: v, v: v - base, w: w }); };
    if (a <= 0) put(0, run.start, null);
    if (to < from) return { pts: out, all: true };
    var B = HIST.BLOCK, Q = HIST.SUM, span = to - from + 1, st = Math.max(1, Math.ceil(span / pw)), sk = Math.max(1, Math.ceil(span / Q / pw));
    var bets = function(c, p, q){   // from the bets themselves
      if (st > 1) all = false;
      for (var i = p; i <= q; i += st) {
        var lo = i, hi = i, lv = Infinity, hv = -Infinity, w = 0;
        for (var j = i; j < i + st && j <= q; j++) { var o = (j - 1) % B, x = c.balance[o];
          if (x < lv) { lv = x; lo = j; } if (x > hv) { hv = x; hi = j; } w = c.flags[o] & 1; }
        if (lo === hi) put(lo, lv, run.gaps.length && HIST.offAt(run, lo) ? null : w); else if (lo < hi) { put(lo, lv, null); put(hi, hv, null); } else { put(hi, hv, null); put(lo, lv, null); }
      }
    };
    var outline = function(p, q){   // from the lowest and highest of every 64
      all = false;
      var k0 = Math.floor((p - 1) / Q), k1 = Math.min(run.lo.length - 1, Math.floor((q - 1) / Q));
      for (var k = k0; k <= k1; k += sk) {
        var ln = 0, hn = 0, l2 = Infinity, h2 = -Infinity;
        for (var m = k; m < k + sk && m <= k1; m++) { if (run.lo[m] < l2) { l2 = run.lo[m]; ln = m * Q + run.loAt[m] + 1; } if (run.hi[m] > h2) { h2 = run.hi[m]; hn = m * Q + run.hiAt[m] + 1; } }
        [[ln, l2], [hn, h2]].sort(function(x, y){ return x[0] - y[0]; }).forEach(function(x, z, two){ if (x[0] >= p && x[0] <= q && !(z && two[0][0] === x[0])) put(x[0], x[1], null); });
      }
    };
    if (span > Q * pw) outline(from, to);
    else for (var i = Math.floor((from - 1) / B); i * B < to; i++) { var c = HIST.peek(run, i), p = Math.max(from, i * B + 1), q = Math.min(to, (i + 1) * B); if (c) bets(c, p, q); else outline(p, q); }
    if (to === run.n && !(out.length && out[out.length - 1].n === to)) put(to, run.last, null);
    return { pts: out, all: all };
  }
  // P: the id its elements start with. o: card (the window it lives in), pop (where its popped out place is
  // kept), lines() (what to draw: { run, color, past }, the ones on screen now first), window() (how many of
  // the newest bets to show when not zoomed, 0 = all), tip(), after(), and how it is named and told apart.
  function makeChart(P, o){
    var V = { view: null, mark: null, series: [], hover: null, geo: null, was: null, box: $(P + 'Box') }, el = $(P), queued = false, said = '', saidTimer = 0;
    var chartPart = function(n){ return $(P + n); };
    function now(){ return o.lines().filter(function(l){ return !l.past; }); }
    function newest(){ return now().reduce(function(m, l){ return Math.max(m, l.run.n); }, 0); }
    function end(){ return o.lines().reduce(function(m, l){ return Math.max(m, l.run.n); }, 1); }   // the last bet number the chart can reach
    V.queue = function(){
      if (queued) return; queued = true;
      (window.requestAnimationFrame || function(f){ return setTimeout(f, 16); })(function(){ queued = false; V.draw(); });
    };
    V.say = function(t){ said = t; clearTimeout(saidTimer); saidTimer = setTimeout(function(){ said = ''; V.queue(); }, 6000); V.queue(); };
    V.draw = function(){
      var svg = chartPart('Svg'), C = SET.chart, prof = C.yValue === 'profit', step = C.lineStyle === 'step', lines = o.lines(), mine = now(), last = newest(), win = o.window();
      if (!svg || !o.ready()) return;
      var starts = mine.map(function(l){ return prof ? 0 : l.run.start; }), val0 = starts.length ? starts[0] : 0, last0 = end(), x0 = 0, x1 = Math.max(1, last);
      if (V.view) {
        var sp = V.view.b - V.view.a;
        if (V.view.follow) { V.view.b = Math.max(sp, last); V.view.a = V.view.b - sp; }
        x0 = V.view.a; x1 = V.view.b;
      } else if (win && last >= win) x0 = last + 1 - win;
      else if (!win) x1 = last0;
      x1 = Math.max(x1, x0 + 1);
      var out = V.mode() !== 'home', grown = !out && cardEl().classList.contains('sized');
      V.box.classList.toggle('fill', grown); el.style.minHeight = grown ? Math.max(100, C.height|0) + 'px' : '';
      var tall = out || grown ? Math.max(90, el.clientHeight) : 0, pw = Math.max(200, (svg.clientWidth || 600) - 72);
      V.series = lines.map(function(l){ var q = pointsOf(l.run, x0, x1, pw, prof); return { run: l.run, line: l, pts: q.pts, all: q.all }; })
        .filter(function(s){ return !s.line.past || s.pts.length > (V.view ? 0 : 1); });
      var cur = V.series.filter(function(s){ return !s.line.past; }), past = V.series.filter(function(s){ return s.line.past; });
      var lists = V.series.map(function(s){ return s.pts; }), first = lists.filter(function(l){ return l.length; })[0];
      // zoomed in, the height fits what is in view; otherwise the start is always in view too
      var rg = yRange(V.view && C.yMode !== 'centre' && first ? first[0].v : val0, lists);
      if (!V.view) starts.forEach(function(v){ rg[0] = Math.min(rg[0], v); rg[1] = Math.max(rg[1], v); });
      var F = chartFrame(svg, rg[0], rg[1], x0, x1, tall), g = F.g, seen = {};
      if (!lines.length) g.length = 0;   // nothing to put an axis to yet
      if (C.startLine) starts.forEach(function(v){
        var sy = F.Y(v), k = sy.toFixed(1); if (seen[k] || sy < F.T || sy > F.T + F.ph) return; seen[k] = 1;
        g.push('<line x1="' + F.L + '" x2="' + (F.W - F.R) + '" y1="' + k + '" y2="' + k +
          '" stroke="' + col(C.startColor, '--dim') + '" stroke-width="1"' + (Object.prototype.hasOwnProperty.call(DASH, C.startDash) && DASH[C.startDash] ? ' stroke-dasharray="' + DASH[C.startDash] + '"' : '') + '/>'); });
      // a win or loss: green and red, or in a row's own colour, filled for a win and hollow for a loss
      var dot = function(q, r, ring, c){ return '<circle cx="' + F.X(q.n).toFixed(1) + '" cy="' + F.Y(q.v).toFixed(1) + '" r="' + r + '" fill="' +
        (c ? (q.w ? c + '"' : 'var(--panel)"') + ' stroke="' + c + '" stroke-width="1.5"' : (q.w ? col(C.winColor, '--win') : col(C.lossColor, '--lose')) + '"' + (ring ? ' stroke="var(--panel)" stroke-width="1.5"' : '')) + '/>'; };
      var most = C.dots === 'always' ? 5000 : C.dots === 'never' ? 0 : Math.max(1, C.dotMax|0), rad = Math.max(0.5, Math.min(10, +C.dotR || 3.5));
      past.forEach(function(p){
        var op = Math.max(0.05, Math.min(1, (+C.pastOp || 75) / 100));
        g.push('<path d="' + seriesPath(F, p.pts, step) + '" fill="none" stroke="' + p.line.color + '" stroke-width="' + (+C.pastW || 1.5) + '" stroke-linejoin="round" opacity="' + op + '"/>');
        if (V.view && p.all && p.pts.length <= most) g.push('<g opacity="' + op + '">' + p.pts.map(function(q){ return q.w === null ? '' : dot(q, Math.max(0.5, rad * 0.7), false); }).join('') + '</g>');
      });
      var dots = cur.length > 0 && cur.every(function(s){ return s.all && s.pts.length - 1 <= most; });
      cur.forEach(function(s){
        var tc = s.pts, d = seriesPath(F, tc, step);
        if (o.area && C.area && tc.length > 1) {
          var yb = F.Y(Math.max(F.lo, Math.min(F.hi, val0))).toFixed(1);
          g.push('<path d="' + d + 'L' + F.X(tc[tc.length - 1].n).toFixed(1) + ' ' + yb + 'L' + F.X(tc[0].n).toFixed(1) + ' ' + yb +
            'Z" fill="' + s.line.color + '" opacity="' + Math.max(0.02, Math.min(1, (+C.areaOp || 15) / 100)) + '" stroke="none"/>');
        }
        if (d) g.push('<path d="' + d + '" fill="none" stroke="' + s.line.color + '" stroke-width="' + Math.max(0.5, Math.min(8, +C.lineW || 2)) + '" stroke-linejoin="round"/>');
        if (dots) tc.forEach(function(q){ if (q.w !== null) g.push(dot(q, rad, C.dotRing, o.area ? '' : s.line.color)); });
      });
      if (!last && !past.length) g.push('<text x="' + (F.L + F.pw / 2) + '" y="' + (F.T + F.ph / 2) + '" text-anchor="middle">No bets yet</text>');
      if (V.mark && V.mark.seq >= x0 && V.mark.seq <= x1 && V.series.some(function(q){ return q.run === V.mark.run; })) {   // the bet that is open in the history
        var mr = HIST.row(V.mark.run, V.mark.seq);
        if (mr && mr.balance !== null) { var mx = F.X(mr.seq).toFixed(1), my = F.Y(mr.balance - (prof ? V.mark.run.start : 0)).toFixed(1);
          g.push('<line x1="' + mx + '" x2="' + mx + '" y1="' + F.T + '" y2="' + (F.T + F.ph) + '" stroke="var(--gold)" stroke-width="1" opacity=".6"/><circle id="' + P + 'Mark" cx="' + mx + '" cy="' + my + '" r="7" fill="none" stroke="var(--gold)" stroke-width="2.5"/>'); }
      }
      g.push('<line id="' + P + 'X" x1="0" x2="0" y1="' + F.T + '" y2="' + (F.T + F.ph) + '" stroke="var(--dim)" stroke-width="1" style="display:none"/>');
      g.push('<circle id="' + P + 'Dot" r="5.5" fill="none" stroke="var(--ink)" stroke-width="2" style="display:none"/>');
      svg.innerHTML = g.join('');
      V.geo = F;
      var pos = chartPart('Pos'), room = Math.max(0, last0 - (x1 - x0));
      pos.style.display = room > 0 ? '' : 'none'; pos.max = String(room); pos.value = String(Math.min(room, x0));
      el.classList.toggle('zoomed', room > 0);
      chartPart('Now').disabled = !(V.view && !V.view.follow); chartPart('Fit').disabled = !V.view && !win;
      chartPart('Note').textContent = said || (room > 0 ? 'Bets ' + N0(Math.max(1, x0)) + ' to ' + N0(x1) + ' of ' + N0(last0) + (V.view && !V.view.follow ? '. ' : ', following the newest bet. ') : '') +
        (SET.track ? 'Press a point to open that bet in the history. ' : 'Bet tracking is off, so new bets can\'t be opened from the chart. ') +
        (out ? 'Scroll or pinch to zoom, drag to move along.' : 'Zoom with + and -, by pinching, or with Ctrl or Cmd and the scroll wheel, then drag to move along.') +
        (dots && last ? (o.area ? ' Dots are wins and losses.' : ' Filled dots are wins, hollow ones losses.') : '') +
        (past.length ? ' Faint lines are earlier sessions, lined up by bet number.' : '');
      o.after(past.length, lines);
      if (V.hover) point(V.hover);
    };
    // The bet under the pointer: closest by bet number, then by height, on whichever line is nearest.
    // Where rows lie exactly on each other it is the one drawn on top.
    function pick(ev){
      if (!V.geo) return null;
      var F = V.geo, box = chartPart('Svg').getBoundingClientRect(), sx = (box.width || F.W) / F.W, sy = (box.height || F.H) / F.H;
      var cx = (ev.clientX - box.left) / sx, cy = (ev.clientY - box.top) / sy, best = null;
      V.series.forEach(function(q){
        var near = Infinity, hit = null, hy = Infinity, s0 = q.pts.length > 1 && !q.pts[0].n ? 1 : 0, i, dx;   // the start is not a bet
        for (i = s0; i < q.pts.length; i++) { dx = Math.abs(F.X(q.pts[i].n) - cx); if (dx < near) near = dx; }
        for (i = s0; i < q.pts.length; i++) { dx = Math.abs(F.X(q.pts[i].n) - cx); if (dx > near + 3) continue;
          var dy = Math.abs(F.Y(q.pts[i].v) - cy) + dx * 0.05; if (dy < hy) { hy = dy; hit = q.pts[i]; } }
        if (!hit) return;
        var far = Math.hypot(Math.max(0, near - 8) * 3, hy) - (q.line.past ? 0 : 5);
        if (!best || far <= best.far) best = { run: q.run, line: q.line, p: hit, far: far, sx: sx, sy: sy };
      });
      return best;
    }
    function point(ev){
      V.hover = { clientX: ev.clientX, clientY: ev.clientY };
      var k = SET.chart.tip ? pick(ev) : null; if (!k || !chartPart('X')) { tipOff(); return; }
      var F = V.geo, p = k.p, px = F.X(p.n), py = F.Y(p.v), xl = chartPart('X'), dt = chartPart('Dot'), tip = chartPart('Tip'), r = p.n ? HIST.row(k.run, p.n) : null;
      xl.setAttribute('x1', px); xl.setAttribute('x2', px); xl.style.display = '';
      dt.setAttribute('cx', px); dt.setAttribute('cy', py); dt.style.display = '';
      tip.innerHTML = o.who(k) + (r && !r.off
        ? 'Bet #' + r.seq + ' &middot; <span class="' + (r.win ? 'w' : 'l') + '">' + (r.win ? 'Win' : 'Loss') + ' ' +
          (r.profit >= 0 ? '+' : '') + fmt(r.profit) + '</span><br>Balance ' + fmt(r.balance) +
          '<br>Bet ' + fmt(r.bet) + ' at ' + r.chance.toFixed(2) + '% &middot; roll ' + r.roll.toFixed(2)
        : (p.n ? 'Bet #' + p.n : 'Start') + ' &middot; balance ' + fmt(p.b) + (r ? '<br>Not tracked' : '')) + o.tip(k);
      tip.style.display = 'block';
      var wpx = F.W * k.sx, left = px * k.sx + 12;
      if (left + tip.offsetWidth > wpx) left = px * k.sx - tip.offsetWidth - 12;
      tip.style.left = Math.max(0, left) + 'px'; tip.style.top = Math.max(0, Math.min(F.H * k.sy - tip.offsetHeight - 4, py * k.sy - 10)) + 'px';
    }
    function tipOff(){ chartPart('Tip').style.display = 'none'; if (chartPart('X')) chartPart('X').style.display = 'none'; if (chartPart('Dot')) chartPart('Dot').style.display = 'none'; }
    function hide(){ V.hover = null; tipOff(); }
    function openAt(run, seq){
      if (HIST.offAt(run, seq)) V.say('Bet ' + N0(seq) + ' was played with bet tracking off, so it was not saved and can\'t be opened.');
      else { hide(); openBet(run, seq); }
    }
    // Zooming and moving along. A view is a range of bet numbers; follow keeps its right end on the newest bet.
    V.set = function(a, b, follow){
      var e = end(), n = newest(), sp = Math.max(4, Math.round(b - a));
      if (sp >= e) { V.view = null; o.all(); V.queue(); return; }
      a = Math.max(0, Math.min(e - sp, Math.round(a)));
      V.view = { a: a, b: a + sp, follow: follow === undefined ? n > 0 && a + sp === n : follow }; V.queue();
    };
    function zoomBy(f, at){   // at: the bet number that stays where it is
      if (!V.geo) return;
      var a = V.geo.x0, b = V.geo.x1, sp = b - a, keepEnd = at === undefined && b >= newest() && (!V.view || V.view.follow);
      var n = at === undefined ? (keepEnd ? b : (a + b) / 2) : at, ns = Math.max(4, sp * f);
      if (f < 1 && ns > sp - 1 && sp > 4) ns = sp - 1;
      if (f > 1 && ns < sp + 1) ns = sp + 1;
      var na = n - (n - a) / sp * ns; V.set(na, na + ns);
    }
    function panBy(bets){ if (V.geo) V.set(V.geo.x0 + bets, V.geo.x1 + bets); }
    function betAt(clientX){ var F = V.geo, box = chartPart('Svg').getBoundingClientRect(); return F.x0 + ((clientX - box.left) / ((box.width || F.W) / F.W) - F.L) / F.pw * (F.x1 - F.x0); }
    function betsPerPx(){ var F = V.geo, box = chartPart('Svg').getBoundingClientRect(); return (F.x1 - F.x0) / F.pw / ((box.width || F.W) / F.W); }
    (function(){
      var down = {}, ids = function(){ return Object.keys(down); }, drag = null, pinch = null;
      el.addEventListener('pointerdown', function(e){
        if (e.button) return;
        down[e.pointerId] = { x: e.clientX, y: e.clientY };
        if (ids().length === 1 && V.geo) { drag = { x: e.clientX, y: e.clientY, a: V.geo.x0, b: V.geo.x1, per: betsPerPx(), moved: false }; point(e); }
        else if (ids().length === 2 && V.geo) { var k = ids(), p = down[k[0]], q = down[k[1]]; drag = null; hide();
          pinch = { d: Math.max(20, Math.hypot(p.x - q.x, p.y - q.y)), a: V.geo.x0, b: V.geo.x1, n: betAt((p.x + q.x) / 2) }; }
      });
      el.addEventListener('pointermove', function(e){
        if (down[e.pointerId]) down[e.pointerId] = { x: e.clientX, y: e.clientY };
        if (pinch && ids().length >= 2) {
          var k = ids(), p = down[k[0]], q = down[k[1]], f = pinch.d / Math.max(20, Math.hypot(p.x - q.x, p.y - q.y));
          V.set(pinch.n - (pinch.n - pinch.a) * f, pinch.n + (pinch.b - pinch.n) * f); return;
        }
        if (drag) {
          if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) { drag.moved = true; try { el.setPointerCapture(e.pointerId); } catch (x) {} }
          if (drag.moved && el.classList.contains('zoomed')) { hide(); el.classList.add('drag'); var by = (drag.x - e.clientX) * drag.per; V.set(drag.a + by, drag.b + by); return; }
        }
        point(e);
      });
      var up = function(e, ok){
        var was = drag; delete down[e.pointerId]; el.classList.remove('drag');
        if (!ids().length) { drag = null; pinch = null; }
        if (ok && was && !was.moved) { var k = pick(e); if (k && k.p.n) openAt(k.run, k.p.n); }
        else if (e.pointerType === 'touch') hide();
      };
      el.addEventListener('pointerup', function(e){ up(e, true); });
      el.addEventListener('pointercancel', function(e){ up(e, false); });
      el.addEventListener('pointerleave', function(e){ if (!drag || !drag.moved) { hide(); if (e.pointerType !== 'touch') { delete down[e.pointerId]; drag = null; } } });
      el.addEventListener('wheel', function(e){
        if (!V.geo || (V.mode() === 'home' && !e.ctrlKey && !e.metaKey)) return;   // in the page, the wheel still scrolls the page
        e.preventDefault();
        var unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 300 : 1, dx = e.deltaX * unit, dy = e.deltaY * unit;
        if (e.shiftKey || Math.abs(dx) > Math.abs(dy)) panBy((dx || dy) * betsPerPx()); else zoomBy(Math.exp(Math.max(-1, Math.min(1, dy * 0.0025))), betAt(e.clientX));
        V.queue();
      }, { passive: false });
      el.addEventListener('keydown', function(e){
        if (!V.geo || e.ctrlKey || e.metaKey || e.altKey) return;
        var all = V.series.filter(function(s){ return !s.line.past && s.run.n; }), i = all.findIndex(function(s){ return V.mark && s.run === V.mark.run; });
        var k = e.key, sp = V.geo.x1 - V.geo.x0, run = all.length ? all[Math.max(0, i)].run : null, at = i >= 0 ? V.mark.seq : run ? run.n : 0;
        if (k === '+' || k === '=') zoomBy(0.5); else if (k === '-') zoomBy(2); else if (k === '0') chartPart('Fit').click();
        else if (k === 'PageUp') panBy(-sp * 0.8); else if (k === 'PageDown') panBy(sp * 0.8);
        else if ((k === 'ArrowUp' || k === 'ArrowDown') && all.length > 1) {   // from row to row at the same bet
          run = all[(Math.max(0, i) + (k === 'ArrowUp' ? all.length - 1 : 1)) % all.length].run; V.mark = { run: run, seq: Math.min(at, run.n) }; V.queue(); }
        else if ((k === 'ArrowLeft' || k === 'ArrowRight') && run) { at = Math.max(1, Math.min(run.n, at + (k === 'ArrowLeft' ? (V.mark ? -1 : 0) : 1))); V.mark = { run: run, seq: at };
          if (V.view && (at < V.view.a || at > V.view.b)) V.set(at - sp / 2, at + sp / 2); V.queue(); }
        else if (k === 'Enter' && V.mark) openAt(V.mark.run, V.mark.seq); else return;
        e.preventDefault(); e.stopPropagation();
      });
    })();
    chartPart('In').onclick = function(){ zoomBy(0.5); V.draw(); };
    chartPart('Out').onclick = function(){ zoomBy(2); V.draw(); };
    chartPart('Fit').onclick = function(){ V.view = null; o.all(); V.draw(); };
    chartPart('Now').onclick = function(){ if (V.geo) { var sp = V.geo.x1 - V.geo.x0; V.view = { a: 0, b: sp, follow: true }; V.draw(); } };
    chartPart('Pos').oninput = function(){ var sp = V.geo.x1 - V.geo.x0, a = +this.value; V.set(a, a + sp); };
    // Brings one bet of one of its lines into view and marks it
    V.show = function(run, seq){
      V.mark = { run: run, seq: seq };
      var sp = V.geo && V.view ? V.geo.x1 - V.geo.x0 : 120;
      V.set(seq - sp / 2, seq + sp / 2, false); V.draw();
      if (V.mode() !== 'home') return;
      var c = cardEl();
      if (c.classList.contains('shut')) { SET.collapsed[o.card] = false; c.classList.remove('shut'); saveSettings(); placeBoard(); }
      el.scrollIntoView({ block: 'center' });
    };
    // The chart can leave its window: 'out' is a window of its own, 'full' fills the page.
    function cardEl(){ return document.querySelector('.card[data-card=' + o.card + ']'); }
    V.mode = function(){ var c = V.box.classList; return c.contains('full') ? 'full' : c.contains('out') ? 'out' : 'home'; };
    V.to = function(mode){
      var box = V.box, was = V.mode(), home = chartPart('Home'); if (mode === was) mode = 'home';
      if (mode === 'full') V.was = was;
      (mode === 'home' ? home : $('floatLayer')).insertBefore(box, mode === 'home' ? home.firstChild : null);
      box.classList.toggle('out', mode !== 'home'); box.classList.toggle('full', mode === 'full');
      home.classList.toggle('away', mode !== 'home');
      chartPart('Full').textContent = mode === 'full' ? 'Shrink' : 'Expand';
      chartPart('Pop').style.display = mode === 'home' ? '' : 'none'; chartPart('Back').style.display = mode === 'full' ? 'none' : '';
      document.documentElement.style.overflow = document.querySelector('.trendBox.full') ? 'hidden' : '';
      V.place(); placeBoard(); hide(); V.draw();
    };
    V.rect = function(){   // where the popped out chart goes, always inside the browser window
      var W = window.innerWidth || 1024, H = window.innerHeight || 700, p = SET.layout[o.pop], small = W <= 900;
      var w = Math.min(W, p.w || (small ? W : Math.min(760, Math.max(440, Math.floor((W - 54) / 2))))), h = Math.min(H, p.h || (small ? Math.max(260, Math.round(H * 0.46)) : 400)), at = o.corner(W - w, H - h, small);
      return { w: w, h: h, x: Math.max(0, Math.min(W - w, p.w ? p.x : at[0])), y: Math.max(0, Math.min(H - h, p.w ? p.y : at[1])) };
    };
    V.place = function(){
      var st = V.box.style, r = V.rect(), out = V.mode() === 'out';
      st.left = out ? r.x + 'px' : ''; st.top = out ? r.y + 'px' : ''; st.width = out ? r.w + 'px' : ''; st.height = out ? r.h + 'px' : '';
    };
    V.keep = function(r){ if (r) SET.layout[o.pop] = r; else { SET.layout[o.pop] = V.rect(); saveSettings(); } };
    // the one touched last lies on top
    V.box.addEventListener('pointerdown', function(){ if (V.mode() === 'out') [trend, race].forEach(function(c){ c.box.classList.toggle('front', c === V); }); });
    chartPart('Pop').onclick = function(){ V.to('out'); };
    chartPart('Full').onclick = function(){ V.to(V.mode() === 'full' ? V.was || 'home' : 'full'); };
    chartPart('Back').onclick = chartPart('Here').onclick = function(){ V.to('home'); };
    window.addEventListener('resize', function(){ V.place(); V.queue(); });
    return V;
  }
  // The session, with earlier ones behind it
  var trend = makeChart('trend', { card: 'run', pop: 'pop', area: true,
    ready: function(){ return !!(S && live); },
    lines: function(){
      return (live ? [{ run: live, color: col(SET.chart.line, '--accent') }] : [])
        .concat($('trendPast').checked && SET.chart.past ? pastRuns.map(function(r){ return { run: r, color: col(SET.chart.pastColor, '--line2'), past: true }; }) : []); },
    window: function(){ return +$('trendWin').value || 0; },
    all: function(){ $('trendWin').value = '0'; },
    who: function(k){ return k.run === live ? '' : k.run.no ? 'Session ' + k.run.no + ' &middot; ' : 'Earlier session &middot; '; },
    tip: function(){ return ''; },
    corner: function(x, y, small){ return small ? [0, y] : [x - 18, y - 18]; },
    after: function(past){
      var C = SET.chart;
      $('lgPast').style.display = past ? '' : 'none'; $('lgStart').style.display = C.startLine ? '' : 'none';
      $('lgCur').style.borderColor = col(C.line, '--accent'); $('lgPastI').style.borderColor = col(C.pastColor, '--line2');
      $('lgStartI').style.borderTop = '1px ' + (C.startDash === 'solid' ? 'solid' : C.startDash) + ' ' + col(C.startColor, '--dim');
    } });
  // The side-by-side rows: the ones on screen, or (race.shown) an earlier run out of the history
  var race = makeChart('race', { card: 'compare', pop: 'race', area: false,
    ready: function(){ return true; },
    lines: raceLines,
    window: function(){ return 0; }, all: function(){},
    who: function(k){ return raceName(k.line) + '<br>'; },
    tip: function(k){   // and where the other rows were at that bet
      return race.series.filter(function(s){ return s.run !== k.run; }).map(function(s){
        var r = HIST.row(s.run, Math.min(k.p.n, s.run.n)), b = r && r.balance !== null ? r.balance : null;
        if (b === null) s.pts.forEach(function(p){ if (p.n <= k.p.n) b = p.b; });
        return '<br><span class="mut">' + raceName(s.line) + ': ' + (b === null ? '-' : fmt(b)) + (s.run.n < k.p.n ? ' (stopped)' : '') + '</span>'; }).join(''); },
    corner: function(x, y, small){ return small ? [0, 0] : [18, y - 18]; },
    after: function(past, lines){
      var html = lines.map(function(l, i){ return '<button class="quiet" data-i="' + i + '" title="Open this row\'s bets in the History">' + raceName(l) + '</button>'; }).join('');
      if (race.key !== html) { race.key = html; $('raceKey').innerHTML = html; }
    } });
  race.shown = null; race.key = '';
  function raceName(l){ return '<span class="swatch" style="background:' + l.color + '"></span>' + esc(l.name || 'Row ' + l.row); }
  function raceLines(){
    if (race && race.shown) return HIST.runs.filter(function(r){ return r.grp === race.shown; }).sort(function(a, b){ return a.row - b.row || a.id - b.id; })
      .map(function(r, i){ return { run: r, color: laneColor(i), name: r.name, row: r.row }; });
    var out = []; lanes.forEach(function(l, i){ if (l.run) out.push({ run: l.run, color: laneColor(i), name: l.run.name, row: i + 1 }); });
    return out;
  }
  // The list of earlier side-by-side runs: every run with a row that is not on screen any more
  function drawRacePick(){
    var by = {}, ids = [], sel = $('racePick');
    HIST.runs.forEach(function(r){ if (!r.grp) return; if (!by[r.grp]) { by[r.grp] = { rows: 0, bets: 0, old: false, at: r.at }; ids.push(r.grp); }
      var g = by[r.grp]; g.rows++; g.bets = Math.max(g.bets, r.n); if (!inPlay(r)) g.old = true; });
    if (race.shown && !by[race.shown]) race.shown = null;
    ids = ids.filter(function(id){ return by[id].old; }).reverse().filter(function(id, i){ return i < 300 || id === race.shown; });
    sel.innerHTML = '<option value="">Rows on screen now</option>' + ids.map(function(id){ var g = by[id];
      return '<option value="' + id + '">' + esc(whenText(g.at) + ' \u00b7 ' + g.rows + ' row' + (g.rows === 1 ? '' : 's') + ' \u00b7 ' + N0(g.bets) + ' bets') + '</option>'; }).join('');
    sel.value = race.shown ? String(race.shown) : ''; sel.style.display = ids.length ? '' : 'none';
  }
  function raceTo(id){   // null: the rows on screen
    race.shown = id; race.view = null; race.mark = null; drawRacePick();
    return Promise.all(raceLines().map(function(l){ return HIST.outline(l.run); })).then(function(){ race.draw(); });
  }
  $('racePick').onchange = function(){ raceTo(+this.value || null); };
  $('raceKey').onclick = function(e){
    var b = e.target.closest ? e.target.closest('button') : null, l = b && raceLines()[+b.dataset.i]; if (!l) return;
    if (!l.run.no) { race.say('This row was played with bet tracking off, so its bets were not saved.'); return; }
    if (race.mode() === 'full') race.to(race.was || 'home');
    hist.id = l.run.id; hist.hi = null; hist.sel = null; histSay(''); showHist(); $('histWrap').scrollIntoView({ block: 'nearest' });
  };
  $('raceBet').onclick = function(){ $('cmpBet').click(); };
  $('raceAuto').onclick = function(){ $('cmpAuto').click(); };
  function queueTrend(){ trend.queue(); }
  $('trendWin').onchange = $('trendPast').onchange = function(){ trend.view = null; trend.draw(); };
  $('trendBet').onclick = function(){ $('bet1').click(); };
  $('trendAuto').onclick = function(){ $('auto').click(); };
  // From the history back to the chart: any session, and any side-by-side row, can be brought onto its chart.
  function showOnChart(run, seq){
    if (run.grp) {
      var on = lanes.some(function(l){ return l.run === run; });
      if (on ? race.shown : race.shown !== run.grp) raceTo(on ? null : run.grp).then(function(){ race.show(run, seq); }); else race.show(run, seq);
      return;
    }
    HIST.outline(run).then(function(){
      if (run !== live && pastRuns.indexOf(run) < 0) { while (pastRuns.length && pastRuns.length >= Math.max(1, SET.chart.pastN)) pastRuns.shift(); pastRuns.push(run); }
      if (run !== live) { $('trendPast').checked = true; if (!SET.chart.past) { SET.chart.past = true; saveSettings(); } }
      trend.show(run, seq);
    });
  }
  // ---- Bet tracking: one switch, shown in the Session, Side-by-side and History windows ----
  var TRACK_ON = 'Bet tracking is on: every bet is saved in the History.',
    TRACK_OFF = 'Bet tracking is off: bets play and count as usual, but they are not saved, so they can\'t be opened or found later. Bets saved before stay.';
  function drawTrack(){
    [].forEach.call(document.querySelectorAll('.recsw input:not(#keepSess)'), function(x){ x.checked = SET.track; });
    [].forEach.call(document.querySelectorAll('.recnote'), function(x){ x.textContent = SET.track ? TRACK_ON : TRACK_OFF; x.classList.toggle('off', !SET.track); });
  }
  [].forEach.call(document.querySelectorAll('.recsw input:not(#keepSess)'), function(x){ x.onchange = function(){
    SET.track = this.checked; saveSettings(); drawTrack(); drawRoom(); queueHist(); trend.queue(); race.queue(); if ($('hsText')) drawHistStore(); }; });

  // The provider's order: the next server seed is generated and its hash shown first; you then
  // pick a client seed; rotating reveals the old server seed and the locked-in next one goes live.
  function betsOnPair(){ return seeds.nonce - E.FIRST_NONCE; }   // seeds.nonce is the number of the next bet
  function lossesFor(ss, cs, n){   // how many of the first n bets lose at the current chance/direction
    var ch = chanceNow(), dir = $('dir').value, t = E.targetFor(ch, dir), L = 0;
    for (var i=0;i<n;i++){ var r = E.diceRoll(ss, cs, E.FIRST_NONCE + i).roll; if (dir==='under' ? !(r < t) : !(r > t)) L++; }
    return L;
  }
  function drawPairs(){
    if (!pairs.length) return;
    $('pairLog').innerHTML = pairs.slice().reverse().map(function(p){
      return '<div style="margin-bottom:7px">#' + p.n + ' &middot; client <code>' + esc(p.client) + '</code> &middot; ' + p.bets + ' bets<br>' +
        'revealed <code>' + esc(p.seed) + '</code><br>' +
        (p.ok ? '<span class="w">\u2713 SHA-256 of the revealed seed matches the hash you were shown</span>'
              : '<span class="l">\u2717 MISMATCH: the revealed seed is not the one the casino committed to. These rolls were tampered with.</span>') +
        '</div>';
    }).join('');
  }
  function doRotate(quiet){
    var newCS = ($('csNext').value || '').trim() || newClientSeed();
    // reveal and check the pair that is ending
    var shown = seeds.serverHash, revealed = seeds.serverSeed;
    pairs.push({ n: pairs.length + 1, client: seeds.clientSeed, bets: betsOnPair(), seed: revealed,
                 hash: shown, ok: E.sha256Hex(revealed) === shown });
    if (pairs.length > 30) pairs.shift();
    prevSeed = revealed; prevClient = seeds.clientSeed;
    $('ssShown').textContent = prevSeed;
    // the next seed goes live, still tied to the hash you saw before choosing your client seed
    var live = nextSeed.serverSeed;
    if ($('cheatDemo').checked) {
      // a dishonest server, now that it knows your client seed, grinds 60 fresh seeds and keeps
      // the one that loses most of your next 100 bets. It cannot change the hash you already saw.
      var best = live, worst = lossesFor(live, newCS, 100);
      for (var k=0;k<60;k++){ var c = E.randomHex(32), L = lossesFor(c, newCS, 100); if (L > worst) { worst = L; best = c; } }
      live = best;
      $('seedHint').innerHTML = 'Cheating casino: it swapped in a seed that loses <strong>' + worst +
        '</strong> of your next 100 bets. Change the seed pair again to reveal it and see the check fail.';
    } else $('seedHint').textContent = '';
    seeds.serverSeed = live; seeds.serverHash = nextSeed.hash; seeds.clientSeed = newCS; seeds.nonce = E.FIRST_NONCE;
    nextSeed = { serverSeed: E.randomHex(32) }; nextSeed.hash = E.sha256Hex(nextSeed.serverSeed);
    showSeeds(); $('csNext').value = newClientSeed(); drawPairs();
    if (S) S.rotations++;
    if (!quiet) { stop(); newSession(); }
  }
  function showSeeds(){
    $('cs').value = seeds.clientSeed; $('ssHash').textContent = seeds.serverHash;
    $('ssNextHash').textContent = nextSeed.hash;
  }
  function checkRotate(){
    var mode = $('rotMode').value, n = +$('rotN').value||0;
    if (mode === 'off' || n <= 0) return;
    if (mode === 'bets'   && betsOnPair() >= n) doRotate(true);
    if (mode === 'profit' && S.net >= n * (S.rotations + 1)) doRotate(true);
    if (mode === 'loss'   && -S.net >= n * (S.rotations + 1)) doRotate(true);
  }
  // In a batch (autoplay ticks, turbo) the page is redrawn once at the end, not after every bet.
  var batch = false;
  function one(){
    if (S.stopped || limitProblem()) return false;
    var wait = SET.track && HIST.blocked();
    if (wait) { stop(); $('stopMsg').className = 'banner show bad'; $('stopMsg').textContent = wait; return false; }
    var csUsed = seeds.clientSeed;
    var r = E.playBet(S, seeds);
    if (!r) { finish(); return false; }
    r.clientSeed = csUsed; runSeq = r.seq = HIST.add(live, r, !SET.track); lastRec = r;
    S.history.length = 0;   // the bet is in the history now; the engine's own list would only take up memory
    checkRotate();
    if (!batch) { showRoll(r); stats(); drawHist(); }
    if (S.stopped) return finish();
    return true;
  }
  function many(n){
    var ok = true;
    batch = true;
    try { for (var i = 0; i < n && ok; i++) ok = one(); } finally { batch = false; }
    if (lastRec) showRoll(lastRec);
    stats(); queueHist();
    return ok;
  }
  function finish(){
    var canRebase = $('rebase').checked && S.stopReason === 'Stop on profit reached' && S.balance > 0;
    if (canRebase) {
      RUN.hits++; RUN.wagered += S.wagered; RUN.bets += S.bets; RUN.net += S.net;
      $('bal').value = r8s(S.balance);
      applySizing();
      var rot = S.rotations;
      S = E.newSession(cfg());   // the bet history and its numbering carry on
      S.rotations = rot;
      if (S.bet <= 0 || S.bet > S.balance) {
        $('stopMsg').className = 'banner show bad';
        $('stopMsg').textContent = 'Re-based bet is below what the balance allows. Stopped after ' + RUN.hits + ' target hits.';
        stop(); return false;
      }
      $('stopMsg').className = 'banner show good';
      $('stopMsg').innerHTML = 'Target hit #' + RUN.hits + ' \u2014 re-based to balance <strong>' + fmt(S.balance) +
        '</strong>, bet now <strong>' + fmt(S.bet) + '</strong>. Run total ' +
        (RUN.net>=0?'+':'') + fmt(RUN.net) + ' over ' + RUN.bets + ' bets.';
      stats(); return true;
    }
    stop();
    $('stopMsg').className = 'banner show ' + (S.net >= 0 ? 'good' : 'bad');
    var runbit = RUN.hits ? ' \u00b7 run: ' + RUN.hits + ' target hits, ' +
      (RUN.net+S.net>=0?'+':'') + fmt(RUN.net + S.net) + ' over ' + (RUN.bets + S.bets) + ' bets' : '';
    $('stopMsg').textContent = S.stopReason + ' \u2014 ' + S.bets + ' bets, ' +
      (S.net>=0?'+':'') + fmt(S.net) + ' net, ' + fmt(S.wagered) + ' wagered, ' +
      S.rotations + ' seed rotation' + (S.rotations===1?'':'s') + '.' + runbit;
    return false;
  }
  function stop(){ if (timer) { clearInterval(timer); timer = null; } turboLeft = 0;
    autoLabel('Start autoplay', true); turboLabel(); }
  function autoLabel(t, idle){ $('auto').textContent = $('trendAuto').textContent = t; $('auto').classList.toggle('primary', idle); }
  function turboLabel(){ $('turbo').textContent = turboLeft ? 'Stop turbo (' + turboLeft.toLocaleString('en-US') + ' to go)'
    : 'Turbo (' + (Math.max(1, SET.turboN|0)).toLocaleString('en-US') + ' bets)'; }

  $('bet1').onclick = function(){ one(); };
  $('auto').onclick = function(){
    if (timer) { stop(); return; }
    if (limitProblem()) return;
    stop();
    if (S.stopped) newSession();
    autoLabel('Stop autoplay', false);
    timer = setInterval(function(){
      if (HIST.waiting() > 24) return;   // let the history catch up, so memory stays small
      many(Math.max(1, Math.min(1000, +$('burst').value||1)));
    }, Math.max(0, +$('speed').value||0));
  };
  // Turbo: the first 5,000 bets at once, the rest in short bursts so the page and the chart stay live
  $('turbo').onclick = function(){
    if (turboLeft) { stop(); return; }
    stop();
    var n = Math.max(10, Math.min(1000000, SET.turboN|0)), first = Math.min(n, 5000);
    var ok = many(first); drawHist();
    if (!ok || n === first) return;
    turboLeft = n - first; turboLabel();
    var id = ++turboId;
    (function burst(){
      setTimeout(function(){
        if (!turboLeft || id !== turboId) return;
        if (HIST.waiting() <= 24) {
          var t = Date.now(), k;
          batch = true;
          try { while (turboLeft && Date.now() - t < 30) for (k = 0; k < 100 && turboLeft; k++) { if (!one()) { turboLeft = 0; break; } turboLeft--; } } finally { batch = false; }
          if (lastRec) showRoll(lastRec);
          stats(); queueHist(); turboLabel();
        }
        if (turboLeft) burst();
      }, 0);
    })();
  };
  $('reset').onclick = function(){
    if ($('restoreOnReset').checked && +$('startBal').value) { doRestore(); return; }
    stop(); RUN = {hits:0,wagered:0,bets:0,net:0,start:null}; applySizing(); newSession();
  };
  $('rotate').onclick = function(){ doRotate(false); };
  function riskPct(){
    var p = +$('riskPct').value; if (!isFinite(p)) p = 20;
    p = Math.min(9999, Math.max(-9999, p)); return p;
  }
  $('riskPct').onchange = function(){ this.value = riskPct(); refresh(); };
  $('risk20').onclick = function(){
    var p = riskPct(); $('riskPct').value = p;
    $('sl').value = r8s(safeStop(Math.max(0, p/100*(+$('bal').value||0))).stop);
    refresh(); if (S && S.bets===0) newSession();
  };
  $('addCond').onclick = function(){ DiceCondBlocks.add(conds, { open: condOpen }); markCondScale(); drawConds(); refresh(); };
  $('clearCond').onclick = function(){ conds = []; drawConds(); refresh(); };

  // ---- Strategies: the built-in presets plus any you save. Deleting hides a built-in (you can
  // restore it in Settings > Strategies) or removes a saved one for good. ----
  // A strategy that uses anything the provider does not have is removed, not trimmed: a condition or
  // action the provider lacks, a win chance (or Set win chance) outside the engine's limits.
  // A largest-bet cap from an older version is not refused: the field is gone, so it is ignored.
  function notOnProvider(o){
    var why = [];
    if (!o || typeof o !== 'object') return why;
    var trigOk = E.TRIGGERS.map(function(t){return t[0];}), actOk = E.ACTIONS.map(function(a){return a[0];});
    var badC = 0, badSet = 0;
    (Array.isArray(o.conditions) ? o.conditions : []).forEach(function(c){
      if (!c || trigOk.indexOf(c.trigger) < 0 || actOk.indexOf(c.action) < 0) { badC++; return; }
      if (c.action === 'setChance') { var lv = E.LEVEL[c.trigger] ? c.amount : c.value;
        if (!(+lv >= E.CHANCE_MIN && +lv <= E.CHANCE_MAX)) badSet++; }
    });
    if (badC) why.push(badC === 1 ? 'a condition the provider does not have' : badC + ' conditions the provider does not have');
    if (badSet) why.push('a Set win chance outside ' + E.CHANCE_MIN + '% to ' + E.CHANCE_MAX + '%');
    var ch = [o.winChance, o.chance].filter(function(v){ return v != null && v !== '' && !(+v >= E.CHANCE_MIN && +v <= E.CHANCE_MAX); })[0];
    if (ch !== undefined) why.push('a ' + String(ch).slice(0, 20) + '% win chance (the provider allows ' + E.CHANCE_MIN + '% to ' + E.CHANCE_MAX + '%)');
    if (Array.isArray(o.conditions) && o.conditions.length > E.IMPORT.maxConditions) why.push('more than ' + E.IMPORT.maxConditions + ' conditions');
    return why;
  }
  var REMOVED_ON_LOAD = [];
  var STRATS = (function(){
    var o = STORE.get('diceLab.strategies.v1') || {};
    var user = (Array.isArray(o.user) ? o.user : []).filter(function(u){
      if (notOnProvider(u).length) { REMOVED_ON_LOAD.push(String(u && u.name || 'Saved strategy').slice(0, 60)); return false; }
      return true; });
    return { user: user.map(normStrategy).filter(Boolean).slice(0, 500),
             hidden: Array.isArray(o.hidden) ? o.hidden.filter(function(n){ return typeof n === 'string' && E.PRESETS[n]; }) : [] };
  })();
  function saveStrats(){ STORE.set('diceLab.strategies.v1', STRATS); }
  if (REMOVED_ON_LOAD.length) saveStrats();
  // Keeps only conditions the provider has; info.dropped counts the ones left out (older Lab versions
  // had bet amount and win chance conditions and base-unit steps that the provider does not offer)
  function cleanConds(list, info){
    var trigOk = E.TRIGGERS.map(function(t){return t[0];}), actOk = E.ACTIONS.map(function(a){return a[0];});
    var out = [];
    (list || []).forEach(function(c){
      if (!c || trigOk.indexOf(c.trigger) < 0 || actOk.indexOf(c.action) < 0) { if (info) info.dropped++; return; }
      var x = { trigger:c.trigger, n:Math.max(1, Math.floor(+c.n||1)),
        on:['bets','wins','losses'].indexOf(c.on)>=0 ? c.on : 'bets', action:c.action, value:+c.value||0,
        enabled:c.enabled !== false };
      if (c.amount !== undefined && c.amount !== null) x.amount = +c.amount||0;
      out.push(x);
    });
    return out;
  }
  function normStrategy(o){   // checks a saved/imported strategy and fills safe defaults
    if (!o || typeof o !== 'object' || !Array.isArray(o.conditions)) return null;
    var r = normStrategy0(o);
    if (!r) return r;
    return r;
  }
  function normStrategy0(o){
    var sz = o.sizing || {}, mode = ['fixed','div','pct'].indexOf(sz.mode) >= 0 ? sz.mode : 'fixed';
    var num = function(v){ v = +v; return isFinite(v) ? v : 0; };
    if (o.preset) {   // an imported preset (like the exported custom strategies): it loads exactly
      var ps = null;  // like a built-in one, keeping your bet, direction and stops where it sets none
      if (o.sizing && typeof o.sizing === 'object') {
        ps = { mode: mode };
        ['val','spMult','slPct'].forEach(function(k){ if (sz[k] !== undefined) ps[k] = Math.max(0, num(sz[k])); });
        if (sz.rebase !== undefined) ps.rebase = !!sz.rebase;
      }
      return { id: String(o.id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 7))).slice(0, 40),
        name: String(o.name || 'Imported preset').slice(0, 60), preset: true,
        chance: E.clampChance(num(o.chance) || 33), dir: (o.dir === 'over' || o.dir === 'under') ? o.dir : null,
        conditions: cleanConds(o.conditions), sizing: ps, refBal: 1, refBase: 1 };
    }
    return { id: String(o.id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 7))).slice(0, 40),
      name: String(o.name || 'Saved strategy').slice(0, 60),
      chance: E.clampChance(num(o.chance) || 33), dir: o.dir === 'over' ? 'over' : 'under',
      conditions: cleanConds(o.conditions),
      refBal: num(o.refBal) > 0 ? num(o.refBal) : 1, refBase: num(o.refBase) > 0 ? num(o.refBase) : 1,
      sizing: { mode: mode, val: Math.max(0, num(sz.val)), spMult: Math.max(0, num(sz.spMult)),
                slPct: Math.max(0, num(sz.slPct)), rebase: !!sz.rebase },
      base: Math.max(0, num(o.base)), sp: Math.max(0, num(o.sp)), sl: Math.max(0, num(o.sl)),
      maxb: Math.max(0, Math.floor(num(o.maxb))), anyWin: !!o.anyWin };
  }
  function builtinStrategy(name){
    var p = E.PRESETS[name]; if (!p) return null;
    // amounts in a built-in (D'Alembert's 0.00000001) are the provider's literal amounts, so they are
    // written for the balance and bet on screen now and follow them from then on
    return { key: name, name: name, builtin: true, chance: p.chance, dir: p.dir || null,
             conditions: p.conditions, sizing: p.sizing || null,
             refBal: (+$('bal').value||0) || 1, refBase: (+$('base').value||0) || 1 };
  }
  function currentStrategy(name){   // the setup on screen, in the saved-strategy format
    var bal = +$('bal').value||0, base = +$('base').value||0;
    return { key: 'current', name: name || 'Current setup', chance: chanceNow(), dir: $('dir').value,
      conditions: cleanConds(conds), refBal: bal > 0 ? bal : 1, refBase: base > 0 ? base : 1,
      sizing: { mode: $('sizeMode').value, val: +$('sizeVal').value||0, spMult: +$('spMult').value||0,
                slPct: +$('slPct').value||0, rebase: $('rebase').checked },
      base: base, sp: +$('sp').value||0, sl: +$('sl').value||0, maxb: +$('maxb').value||0, anyWin: $('anyWin').checked };
  }
  function visibleBuiltins(){ return Object.keys(E.PRESETS).filter(function(n){ return STRATS.hidden.indexOf(n) < 0; }); }
  function stratFromKey(key){
    if (!key || typeof key !== 'string') return null;
    if (key === 'current') return currentStrategy();
    if (key.indexOf('user:') === 0) {
      var u = STRATS.user.filter(function(x){ return 'user:' + x.id === key; })[0];
      if (!u) return null;
      var c = JSON.parse(JSON.stringify(u)); c.key = key; if (c.preset) c.builtin = true; return c;
    }
    return builtinStrategy(key);
  }
  function stratOptions(sel, withCurrent){
    var h = withCurrent ? '<option value="current"' + (sel === 'current' ? ' selected' : '') + '>Current setup (on screen)</option>' : '';
    h += '<optgroup label="Built-in">' + visibleBuiltins().map(function(n){
      return '<option value="' + esc(n) + '"' + (n === sel ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</optgroup>';
    if (STRATS.user.length) h += '<optgroup label="Saved">' + STRATS.user.map(function(u){
      var k = 'user:' + u.id; return '<option value="' + esc(k) + '"' + (k === sel ? ' selected' : '') + '>' + esc(u.name) + '</option>'; }).join('') + '</optgroup>';
    return h;
  }
  function drawStratList(sel){
    if (sel === undefined) sel = $('preset').value;
    $('preset').innerHTML = '<option value="">Choose a strategy&hellip;</option>' + stratOptions(sel, false);
    if (!stratFromKey(sel)) $('preset').value = '';
    $('stratDel').disabled = !$('preset').value;
    if (typeof drawLanes === 'function') drawLanes();
    if (typeof drawStratSettings === 'function') drawStratSettings();
  }
  // Puts a strategy on screen. Built-ins behave exactly as the old preset menu did (including
  // keeping the previous stop values when a preset has none of its own).
  function loadStrategy(st){
    conds = JSON.parse(JSON.stringify(st.conditions));
    if (st.builtin) conds.forEach(function(c){ if (c.trigger==='betAbove' && c.value===0) c.value = +(+$('base').value*8).toFixed(8); });
    putChance(st.chance || chanceNow());   // also clears a value that wasn't allowed
    if (st.dir) $('dir').value = st.dir;
    var p = st.sizing;
    if (p) {
      $('sizeMode').value = p.mode || 'fixed'; $('sizeVal').value = p.val || 0;
      $('spMult').value = p.spMult || 0;
      $('slPct').value = p.slPct || 0;
      // a preset may say explicitly whether re-basing belongs with it
      $('rebase').checked = (p.rebase !== undefined) ? !!p.rebase : !!p.spMult;
    }
    RUN = {hits:0,wagered:0,bets:0,net:0,start:null};
    condBal = st.refBal; condBase = st.refBase;   // built-in values are relative to balance 1 / base 1
    snapshotConds(st.refBal, st.refBase);
    if (!st.builtin) {
      var fixed = (p.mode || 'fixed') === 'fixed';
      if (fixed && st.base > 0) $('base').value = r8s(st.base);
      $('maxb').value = st.maxb || 0; $('anyWin').checked = !!st.anyWin;
      if (fixed) { spRel = null; slRel = null; if (!(p.spMult > 0)) $('sp').value = r8s(st.sp); if (!(p.slPct > 0)) $('sl').value = r8s(st.sl); }
      else { spRel = st.sp / st.refBal; slRel = st.sl / st.refBal; }
    }
    applySizing();
    drawConds(); refresh(); stop(); newSession();
  }
  $('preset').onchange = function(){
    var st = stratFromKey(this.value);
    $('stratDel').disabled = !this.value;
    $('stratMsg').className = 'banner';
    if (st) loadStrategy(st);
  };
  // Two taps for anything that can't be undone (can be turned off in Settings)
  function armed(btn, label, fn){
    if (!SET.confirmClear) { fn(); return; }
    if (btn._arm) { clearTimeout(btn._arm); btn._arm = null; btn.textContent = btn._label; btn.classList.remove('armed'); fn(); return; }
    btn._label = btn.textContent; btn.textContent = label; btn.classList.add('armed');
    btn._arm = setTimeout(function(){ btn._arm = null; btn.textContent = btn._label; btn.classList.remove('armed'); }, 4000);
  }
  function deleteStrategy(key){
    var name = key;
    if (key.indexOf('user:') === 0) {
      STRATS.user = STRATS.user.filter(function(u){ if ('user:' + u.id === key) { name = u.name; return false; } return true; });
    } else if (E.PRESETS[key] && STRATS.hidden.indexOf(key) < 0) STRATS.hidden.push(key);
    saveStrats();
    lanes.forEach(function(l){ if (l.key === key) { l.key = 'current'; l.S = null; } });
    drawStratList($('preset').value === key ? '' : $('preset').value);
    return name;
  }
  $('stratDel').onclick = function(){
    var key = $('preset').value; if (!key) return;
    armed(this, 'Tap again to delete', function(){
      var name = deleteStrategy(key);
      $('stratMsg').className = 'banner show info';
      $('stratMsg').textContent = 'Removed "' + name + '" from the list. Your conditions on screen are unchanged.' +
        (E.PRESETS[key] ? ' Built-ins can be restored in Settings > Strategies.' : '');
    });
  };
  $('stratSave').onclick = function(){
    $('saveAs').classList.add('show');
    var cur = $('preset').value, u = cur.indexOf('user:') === 0 ? stratFromKey(cur) : null;
    $('saveName').value = u ? u.name : ''; $('saveName').focus();
  };
  $('saveCancel').onclick = function(){ $('saveAs').classList.remove('show'); $('saveGo').textContent = 'Save'; $('saveGo')._replace = null; };
  $('saveName').oninput = function(){ $('saveGo').textContent = 'Save'; $('saveGo')._replace = null; };
  $('saveName').onkeydown = function(e){ if (e.key === 'Enter') $('saveGo').click(); if (e.key === 'Escape') $('saveCancel').click(); };
  $('saveGo').onclick = function(){
    var name = ($('saveName').value || '').trim().slice(0, 60);
    var msg = function(cls, t){ $('stratMsg').className = 'banner show ' + cls; $('stratMsg').textContent = t; };
    if (!name) { msg('bad', 'Give the strategy a name first.'); return; }
    if ($('sizeMode').value !== 'fixed' && !((+$('bal').value||0) > 0)) { msg('bad', 'Set a balance first, so the saved values know what they were sized for.'); return; }
    var same = STRATS.user.filter(function(u){ return u.name.toLowerCase() === name.toLowerCase(); })[0];
    if (same && this._replace !== same.id) { this._replace = same.id; this.textContent = 'Replace'; msg('info', 'You already have a strategy called "' + same.name + '". Tap Replace to overwrite it.'); return; }
    var off = limitProblem();
    if (off) { msg('bad', 'Not saved. ' + off); return; }
    var why = notOnProvider(currentStrategy(name));
    if (why.length) { msg('bad', 'Not saved: this setup uses ' + why.join(' and ') + '. Strategies here only use what the provider has.'); return; }
    var st = normStrategy(currentStrategy(name));
    if (same) { st.id = same.id; STRATS.user = STRATS.user.map(function(u){ return u.id === same.id ? st : u; }); }
    else STRATS.user.push(st);
    saveStrats(); this._replace = null; this.textContent = 'Save';
    $('saveAs').classList.remove('show');
    drawStratList('user:' + st.id);
    msg('good', (same ? 'Replaced' : 'Saved') + ' "' + name + '" with ' + st.conditions.length + ' condition' + (st.conditions.length === 1 ? '' : 's') + '.' +
      (STORE.ok ? '' : ' This page cannot keep it after you close it, so use Settings > Backup to copy it out.'));
  };

  // ---- Import a strategy (the format in llms.txt). The engine checks every field against a fixed
  // list; this part only shows the result as plain text and saves after the person presses Add. ----
  var aiPending = null;
  function aiShow(on){
    $('aiPanel').classList.toggle('show', on);
    if (!on) { aiPending = null; $('aiPreview').textContent = ''; $('aiMsg').className = 'banner'; $('aiMsg').textContent = ''; }
    else $('aiText').focus();
  }
  function aiNode(tag, text, cls){ var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  function aiErrors(list){
    var m = $('aiMsg'); m.className = 'banner show bad'; m.textContent = '';
    m.appendChild(aiNode('div', 'Not imported. Fix these, or paste them back to your model:'));
    var ul = aiNode('ul', null, 'errs'); list.forEach(function(e){ ul.appendChild(aiNode('li', e)); }); m.appendChild(ul);
    var b = aiNode('button', 'Copy these for my model'); b.type = 'button';
    b.onclick = function(){
      var t = 'DiceLabs could not import the strategy:\n- ' + list.join('\n- ') + '\nPlease fix these and send the whole JSON object again.';
      var done = function(ok){ b.textContent = ok ? 'Copied' : 'Copy failed, select the text above'; setTimeout(function(){ b.textContent = 'Copy these for my model'; }, 1800); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function(){ done(true); }, function(){ done(false); });
      else done(false);
    };
    m.appendChild(b); $('aiPreview').textContent = ''; aiPending = null;
  }
  function aiUniqueName(name){
    var taken = function(n){ return STRATS.user.some(function(u){ return u.name.toLowerCase() === n.toLowerCase(); }); };
    if (!taken(name)) return name;
    for (var i = 2; i < 1000; i++) { var suf = ' (' + i + ')', n = name.slice(0, 60 - suf.length) + suf; if (!taken(n)) return n; }
    return null;
  }
  function aiSaved(st, id){   // a strategy in the import format, in the form this page saves
    return { id: id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 7)), name: st.name,
      chance: st.chance, dir: st.dir, conditions: st.conditions, refBal: st.balance, refBase: st.base,
      sizing: { mode: 'fixed', val: 0, spMult: 0, slPct: 0, rebase: false },
      base: st.base, sp: st.stopProfit, sl: st.stopLoss, maxb: st.maxBets, anyWin: st.stopOnAnyWin };
  }
  function aiAdd(st, replaceId){
    var saved = aiSaved(st, replaceId);
    if (notOnProvider(saved).length) { aiErrors(['This strategy uses ' + notOnProvider(saved).join(' and ') + '.']); return; }
    saved = normStrategy(saved);
    if (!saved) { aiErrors(['The strategy could not be read.']); return; }
    if (!replaceId && STRATS.user.length >= 500) { aiErrors(['You already have 500 saved strategies. Delete some first.']); return; }
    if (replaceId) STRATS.user = STRATS.user.map(function(u){ return u.id === replaceId ? saved : u; });
    else STRATS.user.push(saved);
    saveStrats();
    // load it with the balance it was written for, so its amounts mean what the model meant
    $('sizeMode').value = 'fixed';
    $('bal').value = r8s(st.balance); setStart(st.balance);
    drawStratList('user:' + saved.id);
    $('preset').value = 'user:' + saved.id; $('preset').onchange.call($('preset'));
    aiShow(false); $('aiText').value = '';
    $('stratMsg').className = 'banner show good';
    $('stratMsg').textContent = (replaceId ? 'Replaced' : 'Added') + ' "' + saved.name + '" and loaded it with a balance of ' + r8s(st.balance) + '. ' +
      (STORE.ok ? 'It is saved in this browser only.' : 'This page cannot keep it after you close it, so copy it out in Settings > Strategies if you want it later.');
  }
  function aiPreview(st){
    var pv = $('aiPreview'); pv.textContent = '';
    var dl = aiNode('dl');
    var row = function(k, v){ dl.appendChild(aiNode('dt', k)); dl.appendChild(aiNode('dd', v)); };
    row('Name', st.name);
    row('Win chance', st.chance.toFixed(2) + '% ' + (st.dir === 'over' ? 'Roll Over' : 'Roll Under') + ', payout ' + E.multiplierFor(st.chance).toFixed(4) + 'x');
    row('Balance', r8s(st.balance)); row('Base bet', r8s(st.base));
    row('Stop on profit', st.stopProfit ? r8s(st.stopProfit) : 'Off'); row('Stop on loss', st.stopLoss ? r8s(st.stopLoss) : 'Off');
    row('Number of bets', st.maxBets ? String(st.maxBets) : 'Off (until a stop)');
    row('Stop on any win', st.stopOnAnyWin ? 'On' : 'Off');
    pv.appendChild(dl);
    pv.appendChild(aiNode('div', st.conditions.length ? 'Conditions, checked top to bottom after each bet:' : 'No conditions: every bet is the same.'));
    if (st.conditions.length) {
      var ol = aiNode('ol');
      st.conditions.forEach(function(c){
        var one = JSON.parse(JSON.stringify(c)); one.enabled = true;
        var r = E.providerSheet({ base: st.base, chance: st.chance, dir: st.dir, balance: st.balance, conditions: [one] }, {}).rows[0];
        ol.appendChild(aiNode('li', r ? r.on + ', then ' + r.act + (c.enabled === false ? ' (turned off)' : '') : 'A condition that could not be shown')); });
      pv.appendChild(ol);
    }
    var same = STRATS.user.filter(function(u){ return u.name.toLowerCase() === st.name.toLowerCase(); })[0];
    var bar = aiNode('div', null, 'btns left');
    if (same) {
      pv.appendChild(aiNode('div', 'You already have a saved strategy called "' + same.name + '". Replace it, or keep both.', 'banner show info'));
      var rb = aiNode('button', 'Replace it', 'danger'); rb.type = 'button'; rb.id = 'aiReplace';
      rb.onclick = function(){ aiAdd(st, same.id); };
      var kb = aiNode('button', 'Keep both', 'primary'); kb.type = 'button'; kb.id = 'aiKeep';
      kb.onclick = function(){ var n = aiUniqueName(st.name); if (!n) { aiErrors(['Choose another name.']); return; } st.name = n; aiAdd(st, null); };
      bar.appendChild(kb); bar.appendChild(rb);
    } else {
      var ab = aiNode('button', 'Add and load it', 'primary'); ab.type = 'button'; ab.id = 'aiAdd';
      ab.onclick = function(){ aiAdd(st, null); };
      bar.appendChild(ab);
    }
    pv.appendChild(bar);
  }
  // Adds strategies in the form "Copy out" writes. Used by Settings > Strategies and by Import.
  function addSaved(items){
    var out = { added: 0, skipped: [] };
    items.filter(function(x){
      if (notOnProvider(x).length) { out.skipped.push(String(x && x.name || 'Unnamed').slice(0, 60)); return false; }
      return true; }).map(normStrategy).filter(Boolean).forEach(function(st){
        if (STRATS.user.length >= 500) { out.skipped.push(st.name + ' (the list holds 500 at most)'); return; }
        var same = STRATS.user.filter(function(u){ return u.id === st.id; })[0];
        if (same && st.preset && same.preset) { STRATS.user = STRATS.user.map(function(u){ return u.id === st.id ? st : u; }); out.added++; return; }   // importing the same file again updates it
        if (same) st.id = st.id + '-' + Math.random().toString(36).slice(2, 6);
        STRATS.user.push(st); out.added++; });
    saveStrats(); return out;
  }
  // Import also takes what this page itself writes: the strategies from "Copy out" and a full backup.
  // Returns { list: [...] }, { backup: text }, or null for anything else, which goes to the import format's own checks.
  function ownFile(text){
    var t = String(text).replace(/^\uFEFF/, '').trim(), fence = /^```[^\n]*\n([\s\S]*?)\n?```$/.exec(t), o;
    if (fence) t = fence[1].trim();
    try { o = JSON.parse(t); } catch (e) { return null; }
    if (Array.isArray(o)) return { list: o };
    if (!o || typeof o !== 'object') return null;
    if (o.app === 'dicelabs' || o.app === 'dice-autobet-lab') return { backup: t };
    var has = function(k){ return Object.prototype.hasOwnProperty.call(o, k); };
    return !has('format') && Array.isArray(o.conditions) && (has('sizing') || has('preset') || has('refBal')) ? { list: [o] } : null;   // one saved strategy on its own
  }
  function aiSay(cls, text){ $('aiMsg').className = 'banner show ' + cls; $('aiMsg').textContent = text; }
  function aiList(items){   // a list of saved strategies: names first, nothing saved until confirmed
    var pv = $('aiPreview'); pv.textContent = ''; aiPending = null;
    if (!items.length) { aiSay('bad', 'This is a list of saved strategies, but it is empty, so there is nothing to add.'); return; }
    if (items.length > 500) { aiSay('bad', 'This list holds ' + N0(items.length) + ' strategies. DiceLabs keeps 500 at most.'); return; }
    var good = [], bad = [], room = 500 - STRATS.user.length, ul = aiNode('ul');
    items.forEach(function(x, i){
      var name = '"' + String(x && x.name || 'Item ' + (i + 1)).slice(0, 60) + '"', why = '', st = null;
      if (x && x.format === E.IMPORT.format) { var r = E.parseImport(JSON.stringify(x)); if (r.ok) x = aiSaved(r.strategy); else why = r.errors.slice(0, 2).join(' '); }
      if (!why) why = notOnProvider(x).join(' and ');
      if (!why && !(st = normStrategy(x))) why = 'it is not a saved strategy: it needs a "conditions" list';
      if (st) { good.push(x);
        var twin = STRATS.user.filter(function(u){ return u.id === st.id && u.preset && st.preset; })[0], same = STRATS.user.some(function(u){ return u.name.toLowerCase() === st.name.toLowerCase(); });
        ul.appendChild(aiNode('li', st.name + ': ' + st.chance.toFixed(2) + '% win chance, ' + st.conditions.length + ' condition' + (st.conditions.length === 1 ? '' : 's') + (twin ? '. Updates the one you have' : same ? '. You already have one with this name; both are kept' : '')));
      } else bad.push(name + ': ' + why);
    });
    aiSay(good.length ? 'good' : 'bad', !good.length ? 'This is a list of saved strategies, but none of them can be used.' :
      'This is a list of ' + items.length + ' saved strateg' + (items.length === 1 ? 'y' : 'ies') + '. ' + (bad.length ? good.length + ' of them can be added. ' : '') + 'Check the names below; nothing is saved yet.');
    if (good.length) pv.appendChild(ul);
    if (bad.length) { pv.appendChild(aiNode('div', good.length ? 'These can\'t be added:' : 'Why:')); var no = aiNode('ul'); bad.forEach(function(t){ no.appendChild(aiNode('li', t)); }); pv.appendChild(no); }
    if (!good.length) return;
    if (good.length > room) pv.appendChild(aiNode('div', 'You have room for ' + Math.max(0, room) + ' more. DiceLabs keeps 500 at most, so delete some first to add them all.', 'banner show info'));
    var bar = aiNode('div', null, 'btns left'), b = aiNode('button', 'Add ' + good.length + ' strateg' + (good.length === 1 ? 'y' : 'ies'), 'primary'); b.type = 'button'; b.id = 'aiAddList';
    b.onclick = function(){
      var keep = $('preset').value, r = addSaved(good); drawStratList(keep); aiShow(false); $('aiText').value = '';
      $('stratMsg').className = 'banner show ' + (r.added ? 'good' : 'bad');
      $('stratMsg').textContent = (r.added ? 'Added ' + r.added + ' strateg' + (r.added === 1 ? 'y' : 'ies') + '. Choose one from the Strategy list to load it. ' : 'Nothing was added. ') +
        (r.skipped.length ? 'Not added: ' + r.skipped.join(', ') + '. ' : '') + (r.added ? (STORE.ok ? 'Saved in this browser only.' : 'This page cannot keep them after you close it.') : '');
    };
    bar.appendChild(b); pv.appendChild(bar);
  }
  function aiBackup(text){
    var pv = $('aiPreview'); pv.textContent = ''; aiPending = null;
    aiSay('info', 'This is a full DiceLabs backup, not a strategy. It is loaded in Settings > Backup & storage, where it replaces your saved strategies and settings. Nothing has been changed.');
    var bar = aiNode('div', null, 'btns left'), b = aiNode('button', 'Open it there', 'primary'); b.type = 'button'; b.id = 'aiToBackup';
    b.onclick = function(){ aiShow(false); $('aiText').value = ''; openSettings('data'); $('bkBox').value = text; $('bkMsg').className = 'banner show info'; $('bkMsg').textContent = 'Your backup is in the box. Press Load from the box to replace your saved strategies and settings with it.'; };
    bar.appendChild(b); pv.appendChild(bar);
  }
  // the Describe tab may read the current setup and add a checked strategy, nothing else
  DiceDescribe.init({ current: function(){ return { chance: +$('chance').value, balance: +$('bal').value, base: +$('base').value }; }, freeName: aiUniqueName, add: function(st){ aiAdd(st, null); } });
  $('stratImport').onclick = function(){ aiShow(!$('aiPanel').classList.contains('show')); };
  $('aiCancel').onclick = function(){ aiShow(false); };
  $('aiText').oninput = function(){ aiPending = null; $('aiPreview').textContent = ''; $('aiMsg').className = 'banner'; };
  var AI_MAX = 1000000;   // room for a long list of saved strategies; one strategy keeps its own, smaller limit
  $('aiCheck').onclick = function(){
    var own = ownFile($('aiText').value);
    if (own) { if (own.list) aiList(own.list); else aiBackup(own.backup); return; }
    var r = E.parseImport($('aiText').value);
    if (!r.ok) { aiErrors(r.errors); return; }
    aiPending = r.strategy;
    $('aiMsg').className = 'banner show good'; $('aiMsg').textContent = 'This strategy uses only the provider\u2019s own conditions. Check it below; nothing is saved yet.';
    aiPreview(aiPending);
  };
  $('aiFileBtn').onclick = function(){ $('aiFile').value = ''; $('aiFile').click(); };
  $('aiFile').onchange = function(){
    var f = this.files && this.files[0]; if (!f) return;
    if (f.size > AI_MAX) { aiErrors(['That file is ' + f.size + ' bytes; the limit is ' + AI_MAX + '. Strategies are short JSON files.']); return; }
    var rd = new FileReader();
    rd.onload = function(){ $('aiText').value = String(rd.result || ''); $('aiCheck').click(); };
    rd.onerror = function(){ aiErrors(['That file could not be read.']); };
    rd.readAsText(f);
  };

  ['sizeMode','sizeVal','spMult','slPct'].forEach(function(id){
    $(id).oninput = $(id).onchange = function(){ applySizing(); if (S && S.bets === 0) newSession(); };
  });
  ['base','bal','sp','sl','maxb','dir','anyWin'].forEach(function(id){
    $(id).onchange = function(){
      if (id === 'bal') setStart(+this.value||0);
      var B = +$('bal').value||0;
      if (id === 'sp' && B > 0) spRel = (+this.value||0) / B;
      if (id === 'sl' && B > 0) slRel = (+this.value||0) / B;
      if (id === 'dir') { if (badBox === 'target') setBadBox(''); putChance(chanceNow()); }   // the roll target flips with the direction
      refresh(); if (S && S.bets === 0) newSession();
    };
  });
  ['chance','mult','target'].forEach(function(id){
    $(id).oninput = function(){ typedBox(id, false); };
    $(id).onchange = function(){ typedBox(id, true); };
  });
  $('chSlider').oninput = function(){ putChance(this.value/100, 'chSlider'); refresh(); if (S && S.bets===0) newSession(); };
  $('csNextGen').onclick = function(){ $('csNext').value = newClientSeed(); };
  // Copies the session the table shows. A clipboard cannot take millions of rows, so a very long session
  // is copied 200,000 bets at a time, ending with the bet at the top of the table.
  var CSV_MAX = 200000;
  $('csvBtn').onclick = function(){
    var run = histRunShown(), b = $('csvBtn'), n = run ? run.n : 0, to = n > CSV_MAX ? Math.max(CSV_MAX, histTop(run)) : n, from = Math.max(1, to - CSV_MAX + 1);
    var lines = [['bet','nonce','client_seed','bet_amount','win_chance','direction','target','roll','win','profit','balance'].join(',')], lost = 0, skipped = 0;
    // quote text cells, and keep a cell that starts with = + - @ from being read as a spreadsheet formula
    var cell = function(v){ v = String(v); if (/^[=+\-@\t\r]/.test(v) && isNaN(+v)) v = "'" + v; return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var add = function(r){ if (!r) { lost++; return; } if (r.off) { skipped++; return; } lines.push([r.seq,r.nonce,r.clientSeed,r.bet,r.chance,r.dir,r.target,r.roll,r.win?1:0,r.profit,r.balance].map(cell).join(',')); };
    var done = function(){ b.textContent = 'Copied ' + (n > CSV_MAX ? 'bets ' + from.toLocaleString('en-US') + ' to ' + to.toLocaleString('en-US') : (lines.length - 1).toLocaleString('en-US') + ' rows') + (skipped ? ', without ' + skipped.toLocaleString('en-US') + ' untracked' : '') + (lost ? ', ' + lost + ' could not be read' : '');
      setTimeout(function(){ b.textContent='Copy history as CSV'; }, n > CSV_MAX ? 5000 : 1600); };
    var copy = function(){
      var text = lines.join('\n');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, function(){ b.textContent = 'This browser did not allow copying'; setTimeout(function(){ b.textContent='Copy history as CSV'; },2500); });
      else { var t=document.createElement('textarea'); t.value=text; document.body.appendChild(t); t.select();
             document.execCommand('copy'); document.body.removeChild(t); done(); }
    };
    (function next(at){   // block by block; whatever is in memory is copied without waiting
      while (at <= to) {
        var last = Math.min(to, (Math.floor((at - 1) / HIST.BLOCK) + 1) * HIST.BLOCK), bi = Math.floor((at - 1) / HIST.BLOCK);
        if (!run.blocks[bi].raw && !run.blocks[bi].gone && !run.blocks[bi].off) { b.textContent = 'Reading bets...'; HIST.load(run, bi).then(function(){ next(at); }); return; }
        for (; at <= last; at++) add(HIST.row(run, at));
      }
      copy();
    })(from);
  };
  [].forEach.call(document.querySelectorAll('.tabs button'), function(b){
    b.onclick = function(){
      [].forEach.call(document.querySelectorAll('.tabs button'), function(x){ x.classList.remove('on'); });
      b.classList.add('on');
      ['hist','lab','verify','real','export','build','describe'].forEach(function(t){ $('tab-'+t).style.display = b.dataset.tab===t ? '' : 'none'; });
      if (b.dataset.tab === 'hist') drawHist();
    };
  });
  // a blank box means the first bet; a typed 0 is kept, so any roll can still be looked up
  function nonceOr1(v){ v = String(v).trim(); return v === '' || !isFinite(+v) ? E.FIRST_NONCE : Math.max(0, Math.floor(+v)); }
  $('vFill').onclick = function(){
    if (prevSeed) { $('vSS').value = prevSeed; $('vCS').value = prevClient; $('vN').value = Math.max(E.FIRST_NONCE, E.FIRST_NONCE + pairs[pairs.length-1].bets - 1); }
    else { $('vSS').value = seeds.serverSeed; $('vCS').value = seeds.clientSeed; $('vN').value = Math.max(E.FIRST_NONCE, seeds.nonce-1); }
  };
  $('vBtn').onclick = function(){
    var ss = $('vSS').value, cs = $('vCS').value, n = nonceOr1($('vN').value);
    if (!ss) { $('vOut').className='banner show bad'; $('vOut').textContent='Enter a server seed.'; return; }
    var r = E.diceRoll(ss, cs, n);
    $('vOut').className = 'banner show good';
    $('vOut').innerHTML = 'Roll <strong>'+r.roll.toFixed(2)+'</strong> &nbsp; float '+r.float.toFixed(12)+
      '<br>HMAC = <code>'+E.hmacSha256Hex(ss, cs+':'+n+':0').slice(0,40)+'\u2026</code>'+
      '<br>SHA-256(server seed) = <code>'+E.sha256Hex(ss).slice(0,40)+'\u2026</code>';
  };
  $('vSeq').onclick = function(){
    var ss = $('vSS').value || seeds.serverSeed, cs = $('vCS').value || seeds.clientSeed, n = nonceOr1($('vN').value);
    var out = [];
    for (var i=0;i<10;i++) out.push((n+i)+': '+E.diceRoll(ss,cs,n+i).roll.toFixed(2));
    $('vOut').className = 'banner show info';
    $('vOut').innerHTML = 'All of these are already fixed by the committed seed, before any bet:<br><code>'+
      out.join(' &nbsp; ')+'</code>';
  };


  $('rBtn').onclick = function(){
    var ss = $('rSS').value.trim(), cs = $('rCS').value, lines = $('rBets').value.trim().split('\n');
    if (!ss) { $('rOut').className='banner show bad'; $('rOut').textContent='Paste the revealed server seed.'; return; }
    var rows = [], ok = 0, bad = 0;
    lines.forEach(function(ln){
      var p = ln.split(/[,\s]+/).filter(Boolean);
      if (p.length < 2) return;
      var nonce = parseInt(p[0],10), theirs = parseFloat(p[1]);
      if (isNaN(nonce) || isNaN(theirs)) return;
      var mine = E.diceRoll(ss, cs, nonce).roll;
      var match = Math.abs(mine - theirs) < 1e-9;
      if (match) ok++; else bad++;
      rows.push('<tr><td>'+nonce+'</td><td>'+theirs.toFixed(2)+'</td><td>'+mine.toFixed(2)+
        '</td><td class="'+(match?'w':'l')+'">'+(match?'match':'DIFFERS')+'</td></tr>');
    });
    if (!rows.length) { $('rOut').className='banner show bad'; $('rOut').textContent='No bets parsed. Use "nonce,roll" per line.'; return; }
    $('rWrap').innerHTML = '<table><thead><tr><th>Nonce</th><th>Your roll</th><th>This engine</th><th></th></tr></thead><tbody>'+rows.join('')+'</tbody></table>';
    $('rOut').className = 'banner show ' + (bad ? 'bad' : 'good');
    $('rOut').innerHTML = bad
      ? '<strong>'+bad+' of '+(ok+bad)+' differ.</strong> Either the seed/client seed is not the one those bets used, or this engine diverges from the provider. Check the server seed, client seed and nonces of the rows that differ.'
      : '<strong>All '+ok+' rolls reproduced exactly.</strong> The byte generator, float conversion and dice formula in this engine match the provider for your account.';
    var h = E.sha256Hex(ss);
    $('rOut').innerHTML += '<br>SHA-256 of that server seed = <code>'+h+'</code><br>It must equal the hash the provider showed you before those bets.';
  };


  function stratName(){ var el = $('preset'), o = el.options[el.selectedIndex]; return o && o.value ? o.textContent : ''; }
  // Export to Provider: the setup on screen as the provider's own Advanced Bet entries, plus the steps the
  // player does by hand (the sheet itself is built by DiceEngine.providerSheet)
  function buildSteps(){
    return E.providerSheet(cfg(), { name: stratName() || 'Your strategy',
      sizing: { mode: $('sizeMode').value, val: +$('sizeVal').value||0 }, rebase: $('rebase').checked,
      rotate: { mode: $('rotMode').value, n: +$('rotN').value||0 } }).text;
  }
  function exportOff(){
    var off = limitProblem(); if (!off) return false;
    $('expOut').value = ''; $('impMsg').className = 'banner show bad'; $('impMsg').textContent = 'Nothing to export yet. ' + off; return true;
  }
  $('expSteps').onclick = function(){ if (exportOff()) return; $('expOut').value = buildSteps(); };
  $('expJson').onclick = function(){
    if (exportOff()) return;
    $('expOut').value = JSON.stringify({
      preset: stratName(),
      winChance: chanceNow(), direction: $('dir').value,
      multiplier: E.multiplierFor(chanceNow()),
      target: E.targetFor(chanceNow(), $('dir').value),
      sizing: { mode: $('sizeMode').value, value: +$('sizeVal').value,
                baseBet: +$('base').value, stopProfitMultiple: +$('spMult').value,
                stopLossPercentOfBalance: +$('slPct').value, rebase: $('rebase').checked },
      stopProfit: +$('sp').value, stopLoss: +$('sl').value,
      numberOfGames: +$('maxb').value,
      conditions: conds.filter(function(c){ return c.enabled !== false; })
    }, null, 2);
  };
  $('expCopy').onclick = function(){
    if (!$('expOut').value) { if (exportOff()) return; $('expOut').value = buildSteps(); }
    var t = $('expOut'); t.select();
    var done = function(){ $('expCopy').textContent = 'Copied'; setTimeout(function(){ $('expCopy').textContent = 'Copy'; }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t.value).then(done, done);
    else { document.execCommand('copy'); done(); }
  };


  $('expImport').onclick = function(){
    var raw = $('expOut').value.trim();
    if (raw.length > 65536) { $('impMsg').className='banner show bad'; $('impMsg').textContent='That is more than 65,536 characters, which is far more than a strategy takes.'; return; }
    if (!raw) { $('impMsg').className='banner show bad'; $('impMsg').textContent='Paste a strategy JSON into the box first.'; return; }
    var o;
    try { o = JSON.parse(raw); }
    catch (e) { $('impMsg').className='banner show bad'; $('impMsg').textContent='Not valid JSON: '+e.message; return; }
    if (!o || !Array.isArray(o.conditions)) { $('impMsg').className='banner show bad';
      $('impMsg').textContent='JSON needs a "conditions" array.'; return; }
    var whyNot = notOnProvider(o);
    if (whyNot.length) { $('impMsg').className='banner show bad';
      $('impMsg').textContent='Not loaded: this strategy uses ' + whyNot.join(' and ') + '. Only strategies built from the provider\'s own conditions and settings load here.'; return; }
    var clean = [], skipped = 0;
    o.conditions.forEach(function(c){
      clean.push({ trigger:c.trigger, n:Math.max(1, Math.floor(+c.n||1)),
        on:['bets','wins','losses'].indexOf(c.on)>=0 ? c.on : 'bets',
        action:c.action, value:+c.value||0,
        amount:(c.amount!==undefined&&c.amount!==null)?+c.amount:undefined,
        enabled:c.enabled !== false });
    });
    if (o.direction === 'under' || o.direction === 'over') $('dir').value = o.direction;
    putChance(o.winChance != null && o.winChance !== '' ? +o.winChance : o.chance != null && o.chance !== '' ? +o.chance : chanceNow());
    if (o.sizing) {
      if (['fixed','div','pct'].indexOf(o.sizing.mode) >= 0) $('sizeMode').value = o.sizing.mode;
      if (o.sizing.value != null) $('sizeVal').value = +o.sizing.value||0;
      if (o.sizing.baseBet != null && o.sizing.mode === 'fixed') $('base').value = +o.sizing.baseBet||0;
      if (o.sizing.stopProfitMultiple != null) $('spMult').value = +o.sizing.stopProfitMultiple||0;
      if (o.sizing.stopLossPercentOfBalance != null) $('slPct').value = +o.sizing.stopLossPercentOfBalance||0;
      $('rebase').checked = !!o.sizing.rebase;
    }
    if (o.numberOfGames != null) $('maxb').value = +o.numberOfGames||0;
    conds = clean; $('preset').value = ''; $('stratDel').disabled = true;
    markCondScale();
    drawConds(); applySizing(); refresh();
    if (o.sizing && o.sizing.mode === 'fixed') { if (o.stopProfit != null) $('sp').value = +o.stopProfit||0;
      if (o.stopLoss != null) $('sl').value = +o.stopLoss||0; }
    stop(); RUN = {hits:0,wagered:0,bets:0,net:0,start:null}; newSession();
    $('impMsg').className = 'banner show good';
    $('impMsg').textContent = 'Loaded ' + clean.length + ' condition' + (clean.length===1?'':'s') +
      ', win chance ' + chanceNow().toFixed(2) + '%, bet ' + fmt(+$('base').value) + '. Session reset.';
  };


  // Starting balance: the real wallet figure, kept separate from the live balance so
  // re-basing can move the live one freely without losing the original.
  function setStart(v){ $('startBal').value = r8s(v); }
  function doRestore(){
    var v = +$('startBal').value||0;
    if (!v) { $('sizeHint').textContent = 'No starting balance saved yet.'; return; }
    $('bal').value = r8s(v);
    RUN = {hits:0,wagered:0,bets:0,net:0,start:null};
    applySizing(); refresh(); stop(); newSession();
    $('stopMsg').className = 'banner show info';
    $('stopMsg').innerHTML = 'Balance restored to <strong>' + fmt(v) + '</strong>, bet back to ' +
      fmt(+$('base').value) + '. Run totals cleared.';
  }
  $('saveStart').onclick = function(){
    setStart(+$('bal').value||0);
    $('sizeHint').innerHTML = 'Starting balance saved as <strong>' + fmt(+$('startBal').value) + '</strong>.';
  };
  $('restoreStart').onclick = doRestore;

  // Clear all settings: everything goes back to blank / off except the Balance field.
  // Two taps (the first arms it for 4 seconds), because a cleared setup can't be undone.
  $('clearAll').onclick = function(){ armed(this, 'Tap again to clear', clearAllSettings); };
  function clearAllSettings(){
    stop();
    var keepBal = $('bal').value;
    conds = []; drawConds();
    $('preset').value = ''; $('stratDel').disabled = true;
    if (live && live.n) HIST.close(live);   // the bets stay in the history; only the chart is cleared
    S = null; live = null; pastRuns = []; trend.mark = null;
    $('base').value = '0';
    $('startBal').value = '';
    $('restoreOnReset').checked = true;
    var ch0 = E.clampChance(+SET.launchChance || 33);
    $('dir').value = SET.launchDir === 'over' ? 'over' : 'under'; putChance(ch0);
    $('sizeMode').value = 'fixed'; $('sizeVal').value = '0';
    $('spMult').value = '0'; $('slPct').value = '0'; $('rebase').checked = false;
    $('sp').value = '0'; $('sl').value = '0'; $('maxb').value = '0';
    $('anyWin').checked = false;
    spRel = null; slRel = null; condBal = null; condBase = null;
    $('bal').value = keepBal;
    RUN = {hits:0,wagered:0,bets:0,net:0,start:null};
    refresh(); newSession();
    $('sizeHint').textContent = 'All settings cleared. Balance kept at ' + r8s(+keepBal||0) + '.';
    $('stopMsg').className = 'banner show info';
    $('stopMsg').textContent = 'All settings cleared. Your balance stayed at ' + r8s(+keepBal||0) + '.';
  }
  // Editing the starting balance re-sizes everything from it right away
  // (bet, stop on profit, stop on loss, scaled condition values) and starts a fresh session.
  $('startBal').oninput = $('startBal').onchange = function(){
    if ((+this.value||0) > 0) doRestore();
  };

  // ---- Strategy lab: every strategy on real seeded rolls ----
  // Each strategy plays its sessions on the same seed pair from the same first nonce, every bet rolled
  // with HMAC-SHA256 as the provider rolls it, so all of them face the same dice and the run can be repeated
  // exactly. The work is done in small pieces with a progress line and a Stop button.
  var labJob = null;
  // tap or click a column heading to show its description; tap again or elsewhere to hide it
  document.addEventListener('click', function(e){
    var t = e.target && e.target.closest ? e.target.closest('.hdtip') : null;
    [].forEach.call(document.querySelectorAll('.hdtip.open'), function(x){ if (x !== t) x.classList.remove('open'); });
    if (t) t.classList.toggle('open');
  });
  document.addEventListener('keydown', function(e){
    var t = e.target;
    if (t && t.classList && t.classList.contains('hdtip') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); t.classList.toggle('open'); }
    if (e.key === 'Escape') [].forEach.call(document.querySelectorAll('.hdtip.open'), function(x){ x.classList.remove('open'); });
  });
  function labRow(x){
    var r = x.r, up = r.sessions ? 100*r.up/r.sessions : 0;
    return '<tr><td'+(x.name[0]==='\u25b6'?' class="gd"':'')+'>'+esc(x.name)+'</td>'+
      '<td>'+(100*x.exp).toFixed(2)+'%</td>'+
      '<td class="'+(r.edge>0?'l':'w')+'">'+(100*r.edge).toFixed(2)+'%</td>'+
      '<td>'+up.toFixed(1)+'%</td>'+
      '<td class="'+(r.median>=0?'w':'l')+'">'+fmt(r.median)+'</td>'+
      '<td class="l">'+fmt(r.p05)+'</td><td class="w">'+fmt(r.p95)+'</td>'+
      '<td class="l">'+fmt(-r.worst)+'</td>'+
      '<td>'+fmt(r.wagered/(r.sessions||1))+'</td>'+
      '<td class="mut">'+Math.round(r.bets/(r.sessions||1))+'</td>'+
      '<td class="l">'+fmt(x.lossSession)+'</td><td class="l">'+fmt(x.lossBet)+'</td>'+
      '<td class="mut">'+(r.bets ? r.firstNonce.toLocaleString('en-US')+'\u2013'+r.lastNonce.toLocaleString('en-US') : '\u2013')+'</td></tr>';
  }
  function labSummary(rows){
    return rows.map(function(x){
      var r = x.r, wps = r.wagered/(r.sessions||1), bps = Math.max(1, r.bets/(r.sessions||1));
      x.exp = r.expEdge; x.lossSession = wps*r.expEdge; x.lossBet = wps*r.expEdge/bps; return x;
    });
  }
  $('labRun').onclick = function(){
    if (labJob) { labJob.stopped = true; return; }   // the button reads Stop while it runs
    var off = limitProblem();
    if (off) { $('labMsg').className = 'banner show bad'; $('labMsg').textContent = off; return; }
    var N = Math.max(100, Math.min(50000, Math.floor(+$('labN').value)||2000));
    var B = Math.max(10, Math.min(5000, Math.floor(+$('labB').value)||300));
    var ss = ($('labSS').value || '').trim().slice(0, 200), cs = ($('labCS').value || '').trim().slice(0, 100);
    var nonce0 = Math.min(1e12, nonceOr1($('labNonce').value));
    var pair = { serverSeed: ss || E.randomHex(32), clientSeed: cs || newClientSeed(), nonce: nonce0 };
    var base = cfg(), list = [];
    visibleBuiltins().forEach(function(n){
      var p = E.PRESETS[n], c = JSON.parse(JSON.stringify(p.conditions));
      list.push([n, p.chance || base.chance, c]);   // The provider's built-ins keep your own win chance
    });
    STRATS.user.forEach(function(u){ list.push([u.name, u.chance, JSON.parse(JSON.stringify(u.conditions))]); });
    list.push(['\u25b6 Your current conditions', base.chance, JSON.parse(JSON.stringify(conds))]);
    // keep a run to roughly half a minute at most: each bet costs a roll plus its condition checks
    var load = list.reduce(function(t, it){ return t + 8 + it[2].length; }, 0);
    var Nmax = Math.floor(4e7 / (B * load)), capped = N > Nmax;
    if (Nmax < 20) {
      $('labMsg').className = 'banner show bad';
      $('labMsg').textContent = 'That is too much for one run: ' + list.length + ' strategies with ' + B.toLocaleString() + ' bets per session would take far too long. Lower the bets per session, or hide some strategies in Settings > Strategies, then run again.';
      return;
    }
    if (capped) N = Nmax;
    var hashed = E.sha256Hex(pair.serverSeed);
    $('labSeeds').innerHTML = '<div class="seedline"><div class="k">Seeds for this run (every strategy starts at nonce ' + nonce0.toLocaleString('en-US') + ')</div>' +
      'Server seed <code>' + esc(pair.serverSeed) + '</code><br>Server seed hash (SHA-256) <code>' + hashed + '</code><br>Client seed <code>' + esc(pair.clientSeed) + '</code></div>' +
      '<button id="labReuse" type="button">Use these seeds next time</button>';
    $('labReuse').onclick = function(){ $('labSS').value = pair.serverSeed; $('labCS').value = pair.clientSeed; $('labNonce').value = nonce0;
      $('labMsg').className = 'banner show info'; $('labMsg').textContent = 'The seeds are filled in. Run the lab with the same settings to get the same results.'; };
    $('lab').innerHTML = '';
    var job = labJob = { stopped: false }, rows = [], i = 0, cur = null, t0 = Date.now();
    $('labRun').textContent = 'Stop';
    function finish(stopped){
      labJob = null; $('labRun').textContent = 'Run lab';
      if (!rows.length) { $('labMsg').className = 'banner show info'; $('labMsg').textContent = 'Stopped before any strategy finished.'; return; }
      rows = labSummary(rows);
      $('lab').innerHTML = rows.map(labRow).join('');
      var bySess = rows.slice().sort(function(a,b){ return a.lossSession - b.lossSession; })[0];
      var byBet  = rows.slice().sort(function(a,b){ return a.lossBet - b.lossBet; })[0];
      var strip = function(n){ return n.replace('\u25b6 ',''); };
      $('labMsg').className='banner show info';
      $('labMsg').innerHTML = (stopped ? 'Stopped: ' + rows.length + ' of ' + list.length + ' strategies ran. ' : '') +
        'Rolled ' + rows.reduce(function(t, x){ return t + x.r.bets; }, 0).toLocaleString('en-US') + ' real bets: ' + N.toLocaleString('en-US') + ' sessions per strategy' +
        (capped ? ', the most that keeps one run to about half a minute' : '') + '. Expected edge and the two loss columns are calculated from the odds of the bets played; the rest is what the dice did.<br>' +
        'Cheapest <em>per session</em>: <strong>'+esc(strip(bySess.name))+'</strong> ('+fmt(bySess.lossSession)+
        ' expected loss), but that mostly means its sessions end soonest, and you would just start another.<br>'+
        'Cheapest <em>per bet</em>: <strong>'+esc(strip(byBet.name))+'</strong> ('+fmt(byBet.lossBet)+
        ' per bet), the fairer comparison if you keep playing.<br>'+
        'Your actual result can land above or below the expected edge. Strategies that raise the bet after losses put most of their money into a few long losing streaks, so one unlucky run can swing the total.';
    }
    (function tick(){
      if (job.stopped) return finish(true);
      if (!cur) {
        var item = list[i];
        cur = { name: item[0], job: E.seededJob(Object.assign({}, base, {chance:item[1], conditions:item[2], maxBets:B}), N, B, pair) };
      }
      var st = cur.job.step(120);
      if (st.done) { rows.push({ name: cur.name, r: cur.job.result() }); cur = null; i++; }
      if (i >= list.length) return finish(false);
      var prog = (i + (cur ? st.progress : 0)) / list.length;
      $('labMsg').className = 'banner show info';
      $('labMsg').textContent = 'Rolling\u2026 strategy ' + (i + 1) + ' of ' + list.length + ', ' + Math.floor(prog * 100) + '% done (press Stop to end early).';
      setTimeout(tick, 0);
    })();
  };

  // ---- Build an engine config from a strategy at a given balance, the same way the screen does ----
  // Mirrors loadStrategy + applySizing: sizing gives the base, condition numbers rescale from the
  // balance/base they were written for (only when sizing follows the balance), then the stops.
  function stratConfig(st, bal, fixedBase, spOv, slOv){
    var sz = st.sizing || { mode: 'fixed' }, mode = sz.mode || 'fixed', base;
    if (mode === 'div' && sz.val > 0) base = +r8s(bal / sz.val);
    else if (mode === 'pct' && sz.val > 0) base = +r8s(bal * sz.val / 100);
    else base = (!st.builtin && st.base > 0 && (fixedBase === null || fixedBase === undefined)) ? st.base : (+fixedBase || 0);
    var list = JSON.parse(JSON.stringify(st.conditions || []));
    if (st.builtin) list.forEach(function(c){ if (c.trigger === 'betAbove' && c.value === 0) c.value = +(base * 8).toFixed(8); });
    if (mode !== 'fixed' && bal > 0 && base > 0) {
      list.forEach(function(c){
        var k = snapKind(c);
        if (k.value) { var rv = (+c.value||0) / ((k.value === 'bal' ? st.refBal : st.refBase) || 1);
          c.value = +(rv * (k.value === 'bal' ? bal : base)).toFixed(8); }
        if (k.amount) c.amount = +(((+c.amount||0) / (st.refBase || 1)) * base).toFixed(8);
      });
    }
    var sp = 0, sl = 0;
    if (sz.spMult > 0) sp = +r8s(base * sz.spMult);
    else if (spOv !== null && spOv !== undefined && spOv !== '') sp = Math.max(0, +spOv || 0);
    else if (!st.builtin && st.sp > 0) sp = mode !== 'fixed' ? +r8s((st.sp / st.refBal) * bal) : st.sp;
    if (sz.slPct > 0) sl = safeStopFor(list, base, bal, st.chance != null ? st.chance : chanceNow(), st.dir || $('dir').value, bal * sz.slPct / 100).stop;
    else if (slOv !== null && slOv !== undefined && slOv !== '') sl = Math.max(0, +slOv || 0);
    else if (!st.builtin && st.sl > 0) sl = mode !== 'fixed' ? +r8s((st.sl / st.refBal) * bal) : st.sl;
    return { mode: mode, rebase: sz.rebase !== undefined ? !!sz.rebase : !!sz.spMult,
      cfg: { base: base || 0.00000001, chance: st.chance || chanceNow(), dir: st.dir || $('dir').value || 'under', balance: bal, conditions: list,
             stopProfit: sp, stopLoss: sl, maxBets: st.builtin ? 0 : (+st.maxb || 0),
             stopOnAnyWin: !st.builtin && !!st.anyWin } };
  }

  // ---- Side-by-side runs ----
  var lanes = [], laneId = 0, cmpTimer = null, cmpQueued = false, cmpPairs = [];
  var CMP = { shared: null };
  function makePair(){ var ss = E.randomHex(32); return { serverSeed: ss, hash: E.sha256Hex(ss), clientSeed: newClientSeed(), used: false }; }
  function newCmpPairs(quiet){
    cmpStop();
    var log = [], check = function(label, pair, rows){
      if (!pair || !pair.used) return;
      var okHash = E.sha256Hex(pair.serverSeed) === pair.hash, n = 0, good = 0;
      rows.forEach(function(lane){   // re-derive the last rolls of each row from the revealed seed
        var h = lane.recs.slice(-2000);
        h.forEach(function(r){ n++; if (E.diceRoll(pair.serverSeed, pair.clientSeed, r.nonce).roll === r.roll) good++; });
      });
      log.push({ label: label, client: pair.clientSeed, seed: pair.serverSeed, hash: pair.hash, ok: okHash, n: n, good: good });
    };
    if (!quiet) {
      check('Shared pair', CMP.shared, lanes.filter(function(l){ return l.seed === 'shared'; }));
      lanes.forEach(function(l, i){ if (l.seed === 'own') check('Row ' + (i + 1) + ' own pair', l.pair, [l]); });
      cmpPairs = log.concat(cmpPairs).slice(0, 20);
    }
    CMP.shared = makePair();
    lanes.forEach(function(l){ l.pair = makePair(); laneClear(l); });
    drawLanes(); drawCmpPairs();
    if (!quiet) { $('cmpMsg').className = 'banner show ' + (log.every(function(x){ return x.ok && x.good === x.n; }) ? 'good' : 'bad');
      $('cmpMsg').textContent = log.length ? 'Revealed ' + log.length + ' seed pair' + (log.length === 1 ? '' : 's') + ' and checked them below. New pairs are locked in.' : 'New pairs are locked in. No bets had been made on the old ones.'; }
  }
  function drawCmpPairs(){
    $('cmpPairLog').innerHTML = cmpPairs.length ? cmpPairs.map(function(p){
      return '<div style="margin-bottom:7px">' + esc(p.label) + ' &middot; client <code>' + esc(p.client) + '</code><br>revealed <code>' + esc(p.seed) + '</code><br>' +
        (p.ok ? '<span class="w">\u2713 SHA-256 of the revealed seed matches the hash you were shown</span>' : '<span class="l">\u2717 MISMATCH with the committed hash</span>') +
        ' &middot; <span class="' + (p.good === p.n ? 'w' : 'l') + '">' + p.good + ' of ' + p.n + ' rolls reproduced</span>' + (p.n >= 2000 ? ' (last 2,000 per row)' : '') + '</div>';
    }).join('') : 'None yet.';
  }
  function laneClear(l){
    if (l.run) HIST.close(l.run);   // its bets stay in the history
    l.S = null; l.run = null; l.recs = []; l.peak = 0; l.dd = 0; l.hits = 0; l.seq = 0; l.before = 0; l.status = ''; l.built = null; l.st = null;
  }
  function addLane(key){
    var l = { id: ++laneId, key: key || $('preset').value || 'current', bal: $('bal').value && +$('bal').value > 0 ? r8s(+$('bal').value) : '',
      base: r8s(+$('base').value || 0), sp: '', sl: '', seed: 'shared', pair: makePair() };
    laneClear(l); lanes.push(l); drawLanes(); queueCmp();
  }
  function laneColor(i){ var L = SET.chart.lanes; return /^#[0-9a-fA-F]{3,8}$/.test(L[i % L.length] || '') ? L[i % L.length] : '#5ca8ff'; }
  function drawLanes(){
    if (!$('lanes')) return;
    if (CMP.shared) { $('cmpHash').textContent = CMP.shared.hash;
      if (document.activeElement !== $('cmpCS')) $('cmpCS').value = CMP.shared.clientSeed;
      $('cmpCS').readOnly = CMP.shared.used; $('cmpCSGen').disabled = CMP.shared.used; }
    $('lanes').innerHTML = lanes.map(function(l, i){
      var st = stratFromKey(l.key), fixed = !st || !st.sizing || (st.sizing.mode || 'fixed') === 'fixed';
      var spAuto = st && st.sizing && st.sizing.spMult > 0, slAuto = st && st.sizing && st.sizing.slPct > 0;
      var lbl = function(t){ return i ? '' : '<label>' + t + '</label>'; };
      return '<div class="lane" data-i="' + i + '">' +
        '<div class="sw" style="background:' + laneColor(i) + '"></div>' +
        '<div>' + lbl('Strategy') + '<select class="ls">' + (st ? '' : '<option value="">Choose&hellip;</option>') + stratOptions(l.key, true) + '</select></div>' +
        '<div class="opt">' + lbl('Balance') + '<input class="lb" type="number" step="0.00000001" placeholder="balance" value="' + esc(l.bal) + '"></div>' +
        '<div class="opt">' + lbl('Base bet') + '<input class="lbase" type="number" step="0.00000001" ' + (fixed ? 'value="' + esc(l.base) + '"' : 'readonly placeholder="from sizing" value="' + (l.built ? r8s(l.built.cfg.base) : '') + '"') + '></div>' +
        '<div class="opt">' + lbl('Stop profit') + '<input class="lsp" type="number" step="0.00000001" ' + (spAuto ? 'readonly placeholder="from strategy"' : 'placeholder="' + (st && !st.builtin && st.sp ? 'strategy' : 'off') + '" value="' + esc(l.sp) + '"') + '></div>' +
        '<div class="opt">' + lbl('Stop loss') + '<input class="lsl" type="number" step="0.00000001" ' + (slAuto ? 'readonly placeholder="from strategy"' : 'placeholder="' + (st && !st.builtin && st.sl ? 'strategy' : 'off') + '" value="' + esc(l.sl) + '"') + '></div>' +
        '<div>' + lbl('Seed') + '<select class="lseed"><option value="shared"' + (l.seed === 'shared' ? ' selected' : '') + '>Shared seed</option><option value="own"' + (l.seed === 'own' ? ' selected' : '') + '>Own seed</option></select></div>' +
        '<div><button class="mini x" title="Remove this row">&times;</button></div>' +
        (l.seed === 'own' ? '<div class="laneseed">Client <input class="lcs" value="' + esc(l.pair.clientSeed) + '"' + (l.pair.used ? ' readonly' : '') + '> server (hashed) <code title="' + l.pair.hash + '">' + l.pair.hash + '</code></div>' : '') +
        '</div>';
    }).join('') || '<p class="hint" style="margin:0 0 6px">No rows yet. Add two or more strategies to race them.</p>';
    [].forEach.call($('lanes').querySelectorAll('.lane'), function(row){
      var l = lanes[+row.dataset.i], q = function(s){ return row.querySelector(s); };
      var reset = function(){ laneClear(l); drawHistRuns(); queueCmp(); };
      q('.ls').onchange = function(){ l.key = this.value; l.sp = ''; l.sl = ''; reset(); drawLanes(); };
      q('.lb').onchange = function(){ l.bal = this.value; reset(); drawLanes(); };
      q('.lbase').onchange = function(){ if (!this.readOnly) { l.base = this.value; reset(); } };
      q('.lsp').onchange = function(){ if (!this.readOnly) { l.sp = this.value; reset(); } };
      q('.lsl').onchange = function(){ if (!this.readOnly) { l.sl = this.value; reset(); } };
      q('.lseed').onchange = function(){ l.seed = this.value; reset(); drawLanes(); };
      q('.x').onclick = function(){ laneClear(l); lanes.splice(lanes.indexOf(l), 1);
        lanes.forEach(function(m, k){ if (m.run) { m.run.row = k + 1; m.run.dirty = true; } }); drawLanes(); drawHistRuns(); };
      if (q('.lcs')) q('.lcs').onchange = function(){ if (!l.pair.used) l.pair.clientSeed = (this.value || '').trim() || newClientSeed(); this.value = l.pair.clientSeed; };
    });
    queueCmp();
  }
  function laneStart(l){
    var st = stratFromKey(l.key), bal = +l.bal || 0;
    if (!st) { l.status = 'Choose a strategy'; return false; }
    var off = l.key === 'current' || !st.chance ? limitProblem() : '';
    if (off) { l.status = off; return false; }
    if (!(bal > 0)) { l.status = 'Enter a balance'; return false; }
    var b = stratConfig(st, bal, (l.base === '' ? null : +l.base), l.sp, l.sl);
    var pair = l.seed === 'own' ? l.pair : CMP.shared;
    pair.used = true;
    l.st = st; l.built = b; l.S = E.newSession(b.cfg); l.seeds = { serverSeed: pair.serverSeed, clientSeed: pair.clientSeed, nonce: E.FIRST_NONCE };
    l.recs = []; l.seq = 0; l.before = 0; l.hits = 0; l.start = l.peak = bal; l.dd = 0; l.status = 'Running';
    var mate = lanes.filter(function(m){ return m.run; })[0];   // rows running together belong to one run in the history
    l.run = HIST.begin({ start: bal, name: st.name, grp: mate ? mate.run.grp : Date.now(), row: lanes.indexOf(l) + 1 });
    return true;
  }
  function laneBet(l){
    if (!l.S) { if (l.status && l.status !== 'Running' && l.recs.length) return false; if (!laneStart(l)) return false; drawLanesLight(); }
    if (l.S.stopped) return false;
    var mx = +$('cmpMax').value || 0;
    if (mx > 0 && l.seq >= mx) { l.S.stopped = true; l.S.stopReason = 'Max bets per row reached'; l.status = l.S.stopReason; return false; }
    var r = E.playBet(l.S, l.seeds);
    if (!r) { l.status = l.S.stopReason; return false; }
    r.clientSeed = l.seeds.clientSeed; r.seq = HIST.add(l.run, r, !SET.track); l.seq = l.before + r.seq; l.S.history.length = 0;
    l.recs.push(r); if (l.recs.length > 4000) l.recs.splice(0, 2000);   // the last ones, for the check when the seed is revealed
    l.peak = Math.max(l.peak, r.balance); l.dd = Math.max(l.dd, l.peak - r.balance);
    if (l.S.stopped) return laneFinish(l);
    return true;
  }
  function laneFinish(l){
    var S1 = l.S;
    if (l.built.rebase && S1.stopReason === 'Stop on profit reached' && S1.balance > 0) {
      // typed stops follow the balance after a re-base when sizing follows the balance, as on the main screen
      var nbal = +r8s(S1.balance), b0 = +l.bal || 0, follow = l.built.mode !== 'fixed' && b0 > 0;
      var tsp = (follow && l.sp !== '') ? r8s((+l.sp || 0) / b0 * nbal) : l.sp, tsl = (follow && l.sl !== '') ? r8s((+l.sl || 0) / b0 * nbal) : l.sl;
      var nb = stratConfig(l.st, nbal, (l.base === '' ? null : +l.base), tsp, tsl), S2 = E.newSession(nb.cfg);
      if (S2.bet <= 0 || S2.bet > S2.balance) { l.status = 'Re-based bet too small after ' + (l.hits + 1) + ' target hits'; l.hits++; return false; }
      l.hits++; l.built = nb; S2.carry = { wagered: (S1.carry ? S1.carry.wagered : 0) + S1.wagered, maxBet: Math.max(S1.carry ? S1.carry.maxBet : 0, S1.maxBet),
        wins: (S1.carry ? S1.carry.wins : 0) + S1.wins, losses: (S1.carry ? S1.carry.losses : 0) + S1.losses };
      l.S = S2; return true;
    }
    l.status = S1.stopReason; return false;
  }
  function laneTotals(l){
    var S1 = l.S, c = (S1 && S1.carry) || { wagered: 0, maxBet: 0, wins: 0, losses: 0 };
    if (!S1) return null;
    return { bal: S1.balance, net: S1.balance - l.start, wag: c.wagered + S1.wagered, maxBet: Math.max(c.maxBet, S1.maxBet),
             wins: c.wins + S1.wins, losses: c.losses + S1.losses, dd: l.dd };
  }
  function drawLanesLight(){   // refresh read-only base fields after a row starts
    [].forEach.call($('lanes').querySelectorAll('.lane'), function(row){
      var l = lanes[+row.dataset.i], b = row.querySelector('.lbase');
      if (l && b && b.readOnly && l.built) b.value = r8s(l.built.cfg.base);
      if (l && row.querySelector('.lcs')) row.querySelector('.lcs').readOnly = l.pair.used;
    });
    if (CMP.shared) { $('cmpCS').readOnly = CMP.shared.used; $('cmpCSGen').disabled = CMP.shared.used; }
  }
  var cmpLeft = 0, cmpTid = 0;
  function cmpRound(){ var any = false; lanes.forEach(function(l){ if (laneBet(l)) any = true; }); return any; }
  function cmpWait(){   // the history has no room left: no bet is played that could not be kept
    var w = SET.track && HIST.blocked(); if (!w) return false;
    cmpStop(); $('cmpMsg').className = 'banner show bad'; $('cmpMsg').textContent = w; return true;
  }
  function cmpStep(n){
    if ((SESS && SESS.waking) || cmpWait()) return false;
    if (race.shown) raceTo(null);
    var any = false;
    for (var k = 0; k < n; k++) { if (!cmpRound()) break; any = true; }
    cmpShown(); return any;
  }
  function cmpShown(){ queueCmp(); if (hist.id !== null && lanes.some(function(l){ return l.run && l.run.id === hist.id; })) queueHist(); }
  function cmpLabels(){
    $('cmpAuto').textContent = $('raceAuto').textContent = cmpTimer ? 'Stop all' : 'Start all'; $('cmpAuto').classList.toggle('primary', !cmpTimer);
    $('cmpTurbo').textContent = cmpLeft ? 'Stop turbo (' + N0(cmpLeft) + ' to go)' : 'Turbo (all)';
    queueCmp();   // the rows' Status says whether they are running
  }
  function cmpStop(){ if (cmpTimer) { clearInterval(cmpTimer); cmpTimer = null; drawHistRuns(); } cmpLeft = 0; cmpLabels(); }
  // Turbo: the first 2,000 bets a row at once, the rest in short bursts so the page stays usable
  function cmpTurbo(n){
    var first = Math.min(n, 2000);
    if (!cmpStep(first) || n === first) { drawHistRuns(); return; }
    cmpLeft = n - first; cmpLabels();
    var id = ++cmpTid;
    (function burst(){
      setTimeout(function(){
        if (!cmpLeft || id !== cmpTid || cmpWait()) return;
        if (HIST.waiting() <= 24) {
          var t = Date.now(), k;
          while (cmpLeft && Date.now() - t < 30) for (k = 0; k < 50 && cmpLeft; k++) cmpLeft = cmpRound() ? cmpLeft - 1 : 0;
          cmpShown(); cmpLabels();
        }
        if (cmpLeft) burst(); else drawHistRuns();
      }, 0);
    })();
  }
  function queueCmp(){
    if (cmpQueued) return; cmpQueued = true;
    (window.requestAnimationFrame || function(f){ return setTimeout(f, 16); })(function(){ cmpQueued = false; drawCmp(); });
  }
  function drawCmp(){
    var body = lanes.map(function(l, i){
      var t = laneTotals(l), st = stratFromKey(l.key), nm = st ? st.name : '(none)';
      var seed = l.seed === 'own' ? 'own' : 'shared';
      if (!t) return '<tr><td><span class="swatch" style="background:' + laneColor(i) + '"></span>' + esc(nm) + '</td><td class="mut">' + seed + '</td><td colspan="7" class="mut">' + esc(l.status || 'Ready') + '</td><td></td></tr>';
      return '<tr><td><span class="swatch" style="background:' + laneColor(i) + '"></span>' + esc(nm) + '</td><td class="mut">' + seed + '</td>' +
        '<td>' + fmt(t.bal) + '</td><td class="' + (t.net > 0 ? 'w' : t.net < 0 ? 'l' : '') + '">' + (t.net >= 0 ? '+' : '') + fmt(t.net) + '</td>' +
        '<td>' + fmt(t.wag) + '</td><td>' + l.seq + ' (' + t.wins + '/' + t.losses + ')</td><td>' + fmt(t.maxBet) + '</td><td class="l">' + fmt(t.dd) + '</td>' +
        '<td>' + l.hits + '</td><td class="mut" style="text-align:left">' + esc(l.status === 'Running' && !cmpTimer && !cmpLeft ? 'Ready for the next bet' : l.status || '') + '</td></tr>';
    }).join('');
    $('cmpBody').innerHTML = body || '<tr><td colspan="10" class="mut" style="text-align:center;padding:14px">Add two or more strategies</td></tr>';
    var sh = lanes.filter(function(l){ return l.seed === 'shared'; }).length;
    $('cmpSeedNote').textContent = sh > 1 ? sh + ' rows share one seed: same roll at each bet number' : lanes.length ? 'Each row has its own rolls' : '\u00a0';
    var on = lanes.filter(function(l){ return l.run; });
    $('raceLive').textContent = on.length ? on.length + ' row' + (on.length === 1 ? '' : 's') + ', ' + N0(on.reduce(function(m, l){ return Math.max(m, l.seq); }, 0)) + ' bets' : '';
    race.draw();
  }
  $('laneAdd').onclick = function(){ addLane(lanes.length ? ($('preset').value || 'current') : 'current'); };
  $('cmpCS').onchange = function(){ if (!CMP.shared.used) CMP.shared.clientSeed = (this.value || '').trim() || newClientSeed(); this.value = CMP.shared.clientSeed; };
  $('cmpCSGen').onclick = function(){ if (!CMP.shared.used) { CMP.shared.clientSeed = newClientSeed(); $('cmpCS').value = CMP.shared.clientSeed; } };
  $('cmpPairs').onclick = function(){ newCmpPairs(false); };
  $('cmpBet').onclick = function(){ cmpStop(); cmpStep(1); drawHistRuns(); };
  $('cmpTurbo').onclick = function(){ if (cmpLeft) { cmpStop(); drawHistRuns(); return; } cmpStop(); cmpTurbo(Math.max(1, Math.min(1000000, Math.floor(+$('cmpTurboN').value) || 1000))); };
  $('cmpReset').onclick = function(){ cmpStop(); lanes.forEach(laneClear); race.view = null; race.mark = null; drawHistRuns(); $('cmpMsg').className = 'banner show info';
    $('cmpMsg').textContent = 'Rows reset. They will replay the same seed pairs from the first roll, so you can swap a strategy and see the same dice.'; drawLanes(); };
  $('cmpAuto').onclick = function(){
    if (cmpTimer) { cmpStop(); return; }
    cmpStop();
    if (lanes.length && lanes.every(function(l){ return l.S && l.S.stopped; })) lanes.forEach(laneClear);
    cmpTimer = setInterval(function(){ if (HIST.waiting() > 24) return; if (!cmpStep(Math.max(1, Math.min(1000, +$('burst').value || 1)))) { cmpStop(); queueCmp(); } }, Math.max(0, +$('speed').value || 0)); cmpLabels();
  };

  // ---- Settings sheet ----
  var THEMES = {
    slate:    { name: 'Slate (default)', v: { bg:'#0f151b', panel:'#161e26', panel2:'#1e2832', line:'#2c3844', line2:'#43566a', ink:'#e7ecf1', dim:'#b0bccb', faint:'#8a98a8', win:'#4cd08a', lose:'#f2777c', red:'#ef5a60', accent:'#5ca8ff', gold:'#e9c66a', onwin:'#062012' } },
    classic:  { name: 'Classic casino', v: { bg:'#1a2c38', panel:'#0f212e', panel2:'#213743', line:'#2f4553', line2:'#557086', ink:'#ffffff', dim:'#b1bad3', faint:'#8a9bb0', win:'#00e701', lose:'#ff4d4d', red:'#e9113c', accent:'#1475e1', gold:'#f7c744', onwin:'#02301a' } },
    light:    { name: 'Light', v: { bg:'#eef1f4', panel:'#ffffff', panel2:'#f3f5f8', line:'#d3d9e0', line2:'#a7b2be', ink:'#16202a', dim:'#45515e', faint:'#5c6875', win:'#16824a', lose:'#c23b43', red:'#b3261e', accent:'#1f6fd1', gold:'#8a6400', onwin:'#ffffff' } },
    contrast: { name: 'High contrast', v: { bg:'#000000', panel:'#0b0b0b', panel2:'#161616', line:'#5a5a5a', line2:'#8c8c8c', ink:'#ffffff', dim:'#e2e2e2', faint:'#c4c4c4', win:'#3dff8f', lose:'#ff6b6b', red:'#ff5252', accent:'#59b3ff', gold:'#ffd84d', onwin:'#000000' } }
  };
  function applySettings(){
    var th = (Object.prototype.hasOwnProperty.call(THEMES, SET.theme) ? THEMES[SET.theme] : THEMES.slate).v, root = document.documentElement.style;
    Object.keys(th).forEach(function(k){ root.setProperty('--' + k, th[k]); });
    if (/^#[0-9a-fA-F]{6}$/.test(SET.accent)) root.setProperty('--accent', SET.accent);
    root.setProperty('--fs', Math.max(11, Math.min(18, +SET.fontSize || 14)) + 'px');
    document.body.classList.toggle('compact', !!SET.compact); document.body.classList.toggle('wide', !!SET.wide);
    $('runKeys').style.display = SET.keys ? '' : 'none';
    turboLabel(); drawTrack();
    if (+$('trendWin').value !== +SET.chart.window) $('trendWin').value = String(SET.chart.window);
    [].forEach.call(document.querySelectorAll('.card[data-card]'), function(c){ c.classList.toggle('shut', !!SET.collapsed[c.dataset.card]); });
    placeBoard();
    if (S) { queueTrend(); queueHist(); } queueCmp();
  }
  function getPath(path){ return path.split('.').reduce(function(o, k){ return o[k]; }, SET); }
  function setPath(path, v){ var ks = path.split('.'), o = SET; for (var i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = v; }
  // Each field: [path, label, kind, extra]. kind: sel (extra = [[value,label]...]), num ([min,max,step]), chk, color (theme default when blank)
  var SCHEMA = {
    look: [
      ['theme', 'Colour theme', 'sel', Object.keys(THEMES).map(function(k){ return [k, THEMES[k].name]; })],
      ['accent', 'Accent colour', 'color', '--accent'],
      ['fontSize', 'Text size (px)', 'num', [11, 18, 1]],
      ['decimals', 'Decimals shown', 'sel', [['auto', 'Automatic'], ['2', '2'], ['4', '4'], ['6', '6'], ['8', '8']]],
      ['separators', 'Thousands separators (1,000)', 'chk'],
      ['compact', 'Compact spacing', 'chk'],
      ['wide', 'Use the whole width of the browser window', 'chk']
    ],
    chart: [
      ['chart.height', 'Chart height (px)', 'num', [100, 600, 10]],
      ['chart.yValue', 'Vertical axis shows', 'sel', [['balance', 'Balance'], ['profit', 'Net profit']]],
      ['chart.yMode', 'Vertical range', 'sel', [['auto', 'Fit the data'], ['zero', 'Always include 0'], ['centre', 'Centre on the start']]],
      ['chart.window', 'Bets in view by default', 'sel', [[0, 'All bets'], [100, 'Last 100'], [500, 'Last 500'], [2000, 'Last 2,000']]],
      ['chart.bgOn', 'Own background colour', 'chk'],
      ['chart.bg', 'Background colour', 'color', '--panel2'],
      ['chart.grid', 'Grid lines', 'chk'],
      ['chart.gridN', 'Grid line count', 'num', [1, 12, 1]],
      ['chart.gridColor', 'Grid colour', 'color', '--line'],
      ['chart.axis', 'Axis labels', 'chk'],
      ['chart.line', 'Balance line colour', 'color', '--accent'],
      ['chart.lineW', 'Balance line width', 'num', [0.5, 8, 0.5]],
      ['chart.lineStyle', 'Line shape', 'sel', [['straight', 'Straight'], ['step', 'Steps']]],
      ['chart.area', 'Shade between the line and the start', 'chk'],
      ['chart.areaOp', 'Shade strength (%)', 'num', [2, 100, 1]],
      ['chart.startLine', 'Start balance line', 'chk'],
      ['chart.startColor', 'Start line colour', 'color', '--dim'],
      ['chart.startDash', 'Start line style', 'sel', [['dashed', 'Dashed'], ['dotted', 'Dotted'], ['solid', 'Solid']]],
      ['chart.dots', 'Data points', 'sel', [['auto', 'Only when few bets are in view'], ['always', 'Always'], ['never', 'Never']]],
      ['chart.dotMax', 'Show points up to this many bets', 'num', [10, 5000, 10]],
      ['chart.dotR', 'Point size', 'num', [0.5, 10, 0.5]],
      ['chart.winColor', 'Win point colour', 'color', '--win'],
      ['chart.lossColor', 'Loss point colour', 'color', '--lose'],
      ['chart.dotRing', 'Outline around points', 'chk'],
      ['chart.past', 'Earlier sessions', 'chk'],
      ['chart.pastN', 'Earlier sessions kept', 'num', [0, 20, 1]],
      ['chart.pastColor', 'Earlier session colour', 'color', '--line2'],
      ['chart.pastOp', 'Earlier session strength (%)', 'num', [5, 100, 5]],
      ['chart.pastW', 'Earlier session line width', 'num', [0.5, 6, 0.5]],
      ['chart.tip', 'Read-out when you tap or hover', 'chk']
    ],
    play: [
      ['launch', 'When the Lab opens', 'sel', [['zero', 'Start with everything at 0'], ['last', 'Bring back my last setup'], ['session', 'Carry on with my last session']]],
      ['launchChance', 'Win chance after opening or Clear all (' + E.CHANCE_MIN + ' to ' + E.CHANCE_MAX + ', as the provider allows)', 'num', [E.CHANCE_MIN, E.CHANCE_MAX, 0.01]],
      ['launchDir', 'Direction after opening or Clear all', 'sel', [['under', 'Roll Under'], ['over', 'Roll Over']]],
      ['speed', 'Autoplay speed (ms per bet)', 'num', [0, 5000, 10]],
      ['burst', 'Bets per tick', 'num', [1, 1000, 1]],
      ['turboN', 'Turbo button bets', 'num', [10, 1000000, 10]],
      ['histRows', 'Rows on each History page', 'num', [20, 5000, 10]],
      ['confirmClear', 'Ask twice before clearing or deleting', 'chk'],
      ['keys', 'Keyboard shortcuts (B, A, T, R, S, Esc)', 'chk']
    ]
  };
  function fieldHtml(f){
    var id = 'set_' + f[0].replace(/\./g, '_'), v = getPath(f[0]), lab = '<label for="' + id + '">' + esc(f[1]) + '</label>';
    if (f[2] === 'chk') return '<div class="opt2"><input type="checkbox" id="' + id + '"' + (v ? ' checked' : '') + ' data-p="' + f[0] + '">' + lab + '</div>';
    if (f[2] === 'sel') return '<div class="opt2">' + lab + '<select id="' + id + '" data-p="' + f[0] + '">' + f[3].map(function(o){
      return '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></div>';
    if (f[2] === 'num') return '<div class="opt2">' + lab + '<input type="number" id="' + id + '" data-p="' + f[0] + '" min="' + f[3][0] + '" max="' + f[3][1] + '" step="' + f[3][2] + '" value="' + esc(v) + '"></div>';
    if (f[2] === 'color') {
      var shown = /^#[0-9a-fA-F]{6}$/.test(v) ? v : (getComputedStyle(document.documentElement).getPropertyValue(f[3]).trim() || '#888888');
      if (!/^#[0-9a-fA-F]{6}$/.test(shown)) shown = '#888888';
      return '<div class="opt2">' + lab + '<input type="color" id="' + id + '" data-p="' + f[0] + '" value="' + shown + '">' +
        '<button class="quiet" data-reset="' + f[0] + '" title="Use the theme colour"' + (v ? '' : ' disabled') + '>Theme</button></div>';
    }
    return '';
  }
  function drawSettings(){
    ['look', 'chart', 'play'].forEach(function(t){
      var extra = t === 'chart' ? '<div class="sect full">Side-by-side row colours</div><div class="full" style="display:flex;gap:6px;flex-wrap:wrap">' +
        SET.chart.lanes.map(function(c, i){ return '<input type="color" data-lane="' + i + '" value="' + (/^#[0-9a-fA-F]{6}$/.test(c) ? c : '#888888') + '" title="Row ' + (i + 1) + '">'; }).join('') +
        '<button data-chartreset="1">Reset chart options</button></div>' : '';
      var note = t === 'play' ? '<p class="hint full">' + (STORE.ok ? '' : 'Bringing back your last setup or session needs storage, which this page does not have, so the Lab will open at 0. ') +
        'Speed and bets per tick also apply to the side-by-side rows.</p>' : '';
      $('st-' + t).innerHTML = '<div class="sgrid">' + SCHEMA[t].map(fieldHtml).join('') + extra + note + '</div>';
    });
    [].forEach.call($('settings').querySelectorAll('[data-p]'), function(el){
      el.onchange = el.oninput = function(){
        var path = el.dataset.p, old = getPath(path), v;
        if (el.type === 'checkbox') v = el.checked;
        else if (el.type === 'number') { v = +el.value; if (!isFinite(v) || el.value === '') return;
          v = Math.max(+el.min, Math.min(+el.max, v)); }
        else if (typeof old === 'number') v = +el.value;
        else v = el.value;
        setPath(path, v);
        if (path === 'speed') $('speed').value = v;
        if (path === 'burst') $('burst').value = v;
        if (path === 'chart.window') $('trendWin').value = String(v);
        if (el.type === 'color') { var rb = $('settings').querySelector('[data-reset="' + path + '"]'); if (rb) rb.disabled = false; }
        saveSettings(); applySettings();
        if (path === 'theme') drawSettings();
      };
    });
    [].forEach.call($('settings').querySelectorAll('[data-reset]'), function(b){
      b.onclick = function(){ setPath(b.dataset.reset, ''); saveSettings(); applySettings(); drawSettings(); };
    });
    [].forEach.call($('settings').querySelectorAll('[data-lane]'), function(el){
      el.onchange = el.oninput = function(){ SET.chart.lanes[+el.dataset.lane] = el.value; saveSettings(); drawLanes(); };
    });
    var cr = $('settings').querySelector('[data-chartreset]');
    if (cr) cr.onclick = function(){ armed(cr, 'Tap again to reset', function(){ SET.chart = merge(DEFAULTS.chart, {}); saveSettings(); applySettings(); drawSettings(); drawLanes(); }); };
    drawStratSettings(); drawDataSettings();
  }
  function drawStratSettings(){
    var box = $('st-strats'); if (!box) return;
    var rows = visibleBuiltins().map(function(n){ return ['b', n, n]; }).concat(STRATS.user.map(function(u){ return ['u', 'user:' + u.id, u.name]; }));
    box.innerHTML = '<p class="hint" style="margin:0 0 8px">Deleting a built-in hides it from every list; you can bring it back here. Deleting a saved strategy removes it for good, so copy it out below first if you might want it.</p>' +
      rows.map(function(r){ return '<div class="stratrow" data-k="' + esc(r[1]) + '"><span class="nm">' + esc(r[2]) + '</span><span class="tag">' + (r[0] === 'b' ? 'Built-in' : 'Saved') +
        '</span><button data-act="load">Load</button><button data-act="del" class="danger">Delete</button></div>'; }).join('') +
      (STRATS.hidden.length ? '<div class="sect">Hidden built-ins</div>' + STRATS.hidden.map(function(n){
        return '<div class="stratrow" data-k="' + esc(n) + '"><span class="nm mut">' + esc(n) + '</span><button data-act="restore">Restore</button></div>'; }).join('') +
        '<div class="btns left" style="margin-top:8px"><button id="restoreAll">Restore all built-ins</button></div>' : '') +
      '<div class="sect">Copy saved strategies in or out</div>' +
      '<div class="btns left" style="margin-bottom:6px"><button id="stratExp">Copy out</button><button id="stratImp">Add from the box</button></div>' +
      '<textarea id="stratBox" rows="5" placeholder="Saved strategies as JSON appear here. Paste JSON here and press Add from the box."></textarea>' +
      '<div class="banner" id="stratSetMsg" style="margin-top:6px"></div>';
    [].forEach.call(box.querySelectorAll('.stratrow button'), function(b){
      var key = b.parentNode.dataset.k;
      b.onclick = function(){
        if (b.dataset.act === 'load') { $('preset').value = key; $('preset').onchange.call($('preset')); closeSettings(); }
        if (b.dataset.act === 'del') armed(b, 'Tap again', function(){ deleteStrategy(key); });
        if (b.dataset.act === 'restore') { STRATS.hidden = STRATS.hidden.filter(function(n){ return n !== key; }); saveStrats(); drawStratList(); }
      };
    });
    if ($('restoreAll')) $('restoreAll').onclick = function(){ STRATS.hidden = []; saveStrats(); drawStratList(); };
    $('stratExp').onclick = function(){ $('stratBox').value = JSON.stringify(STRATS.user, null, 2); $('stratBox').select(); };
    $('stratImp').onclick = function(){
      var m = $('stratSetMsg'), o;
      if (($('stratBox').value || '').length > 1000000) { m.className = 'banner show bad'; m.textContent = 'That is more than 1,000,000 characters, which is far more than saved strategies take. Nothing was added.'; return; }
      try { o = JSON.parse($('stratBox').value || ''); } catch (e) { m.className = 'banner show bad'; m.textContent = 'That is not valid JSON.'; return; }
      var res = addSaved(Array.isArray(o) ? o : [o]), added = res.added, skippedNames = res.skipped;
      drawStratList();
      $('stratSetMsg').className = 'banner show ' + (added ? 'good' : 'bad');
      $('stratSetMsg').textContent = (added ? 'Added ' + added + ' strateg' + (added === 1 ? 'y' : 'ies') + '.' : (skippedNames.length ? 'Nothing added.' : 'Nothing to add. Each strategy needs a "conditions" list.')) +
        (skippedNames.length ? ' Not added, because ' + (skippedNames.length === 1 ? 'it uses' : 'they use') + ' conditions or settings the provider does not have: ' + skippedNames.join(', ') + '.' : '');
    };
  }
  function storageLine(){
    if (STORE.where === 'browser') return 'Settings and saved strategies are kept in this browser, so they come back next time you open the Lab here. A backup holds these and your window layout, not the bet history or your last session.' +
      (SET.launch === 'session' ? ' Your last session is kept here too. To delete it, turn off "Remember my session" in the Session window.' : '');
    if (STORE.where === 'app') return 'In the Mac app, settings and saved strategies last until you quit the app. The app keeps nothing on disk by design. Copy them out below to keep them between launches.';
    return 'This page is not allowed to keep anything after you close it, so settings and saved strategies last for this visit only. Copy them out below to keep them.';
  }
  function drawDataSettings(){
    $('st-data').innerHTML = '<div class="banner show info">' + storageLine() + '</div>' +
      '<div class="btns left" style="margin-bottom:6px"><button id="bkExp" class="primary">Copy everything out</button><button id="bkImp">Load from the box</button>' +
      '<button id="bkReset" class="danger">Reset settings to defaults</button></div>' +
      '<textarea id="bkBox" rows="8" placeholder="Your settings, saved strategies and hidden built-ins appear here as JSON. Paste a backup here and press Load from the box."></textarea>' +
      '<div class="banner" id="bkMsg" style="margin-top:6px"></div>' +
      '<div class="sect">Bet history</div><p class="hint" id="hsText" style="margin:0 0 8px"></p>' +
      '<div class="btns left"><button id="hsKeep">Ask this browser to keep it</button><button id="hsDel" class="danger">Delete earlier sessions</button></div>' +
      '<div class="banner" id="hsMsg" style="margin-top:6px"></div>';
    drawHistStore();
    $('hsKeep').onclick = function(){
      var say = function(good, t){ $('hsMsg').className = 'banner show ' + (good ? 'good' : 'info'); $('hsMsg').textContent = t; }, st = navigator.storage;
      if (!st || !st.persist || HIST.where !== 'browser') { say(false, 'This browser has no such setting for this page.'); return; }
      st.persist().then(function(ok){ say(ok, ok ? 'This browser will not clear the bet history on its own. Clearing the site data yourself still removes it.'
        : 'This browser did not agree. It still keeps the bet history, but may clear it by itself if the device runs very low on space or you stay away for a long time.'); }, function(){ say(false, 'This browser did not answer.'); });
    };
    $('hsDel').onclick = function(){ var b = this; armed(b, 'Tap again to delete for good', function(){
      var old = HIST.runs.filter(function(r){ return !inPlay(r); }), bets = old.reduce(function(n, r){ return n + HIST.kept(r); }, 0);
      race.shown = null; race.mark = null; pastRuns = []; if (hist.id !== null) { hist.id = null; hist.hi = null; } trend.mark = null; hist.sel = null;
      HIST.remove(old).then(function(){
        if ($('hsMsg')) { $('hsMsg').className = 'banner show good'; $('hsMsg').textContent = 'Deleted ' + old.length + ' earlier session' + (old.length === 1 ? '' : 's') + ' with ' + bets.toLocaleString('en-US') + ' bets. The session and the side-by-side rows on screen were kept.'; }
        drawHistStore(); });
      drawHistRuns(); drawHist(); queueTrend(); queueCmp(); }); };
    $('bkExp').onclick = function(){
      $('bkBox').value = JSON.stringify({ app: 'dicelabs', version: 1, settings: SET, strategies: STRATS.user, hidden: STRATS.hidden }, null, 2);
      $('bkBox').select();
      try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText($('bkBox').value).then(function(){
        $('bkMsg').className = 'banner show good'; $('bkMsg').textContent = 'Copied to the clipboard. It is also selected in the box.'; }, function(){
        $('bkMsg').className = 'banner show info'; $('bkMsg').textContent = 'Selected in the box. Copy it with Cmd+C or Ctrl+C.'; }); } catch (e) {}
    };
    $('bkImp').onclick = function(){
      var o, m = $('bkMsg');
      if (($('bkBox').value || '').length > 1000000) { m.className = 'banner show bad'; m.textContent = 'That is more than 1,000,000 characters, which is far more than a backup takes. Nothing was loaded.'; return; }
      try { o = JSON.parse($('bkBox').value || ''); } catch (e) { m.className = 'banner show bad'; m.textContent = 'That is not valid JSON.'; return; }
      if (!o || (o.app !== 'dicelabs' && o.app !== 'dice-autobet-lab')) { m.className = 'banner show bad'; m.textContent = 'That does not look like a Lab backup.'; return; }
      SET = loadSettings(o.settings && typeof o.settings === 'object' ? o.settings : {});
      var bkSkipped = [];
      if (Array.isArray(o.strategies)) STRATS.user = o.strategies.filter(function(x){
        if (notOnProvider(x).length) { bkSkipped.push(String(x && x.name || 'Unnamed').slice(0, 60)); return false; }
        return true; }).map(normStrategy).filter(Boolean).slice(0, 500);
      if (Array.isArray(o.hidden)) STRATS.hidden = o.hidden.filter(function(n){ return typeof n === 'string' && E.PRESETS[n]; });
      saveSettings(); saveStrats(); applySettings(); drawStratList(); drawSettings();
      $('speed').value = SET.speed; $('burst').value = SET.burst;
      $('bkMsg').className = 'banner show good'; $('bkMsg').textContent = 'Loaded ' + STRATS.user.length + ' saved strateg' + (STRATS.user.length === 1 ? 'y' : 'ies') + ' and your settings.' +
        (bkSkipped.length ? ' Left out ' + bkSkipped.join(', ') + ', because ' + (bkSkipped.length === 1 ? 'it uses' : 'they use') + ' conditions or settings the provider does not have.' : '');
    };
    $('bkReset').onclick = function(){ var b = this; armed(b, 'Tap again to reset', function(){
      SET = merge(DEFAULTS, {}); saveSettings(); applySettings(); drawSettings(); drawLanes();
      $('speed').value = SET.speed; $('burst').value = SET.burst;
      $('bkMsg').className = 'banner show good'; $('bkMsg').textContent = 'Settings are back to their defaults. Saved strategies were kept.'; }); };
  }
  var lastFocus = null;
  function openSettings(tab){
    lastFocus = document.activeElement;
    drawSettings(); $('settings').classList.add('show');
    showSetTab(tab || 'look'); $('setClose').focus();
  }
  function closeSettings(){ $('settings').classList.remove('show'); if (SET.launch === 'last') saveLast(); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  function showSetTab(t){
    [].forEach.call($('setTabs').querySelectorAll('button'), function(b){ b.classList.toggle('on', b.dataset.st === t); });
    ['look', 'chart', 'play', 'strats', 'data'].forEach(function(x){ $('st-' + x).style.display = x === t ? '' : 'none'; });
  }
  [].forEach.call($('setTabs').querySelectorAll('button'), function(b){ b.onclick = function(){ showSetTab(b.dataset.st); }; });
  $('openSettings').onclick = function(){ openSettings('look'); };
  $('chartOpts').onclick = function(){ openSettings('chart'); };
  $('setClose').onclick = closeSettings;
  $('settings').addEventListener('pointerdown', function(e){ if (e.target === $('settings')) closeSettings(); });
  $('speed').onchange = function(){ SET.speed = Math.max(0, +this.value || 0); saveSettings(); };
  $('burst').onchange = function(){ SET.burst = Math.max(1, Math.min(1000, +this.value || 1)); this.value = SET.burst; saveSettings(); };
  $('trendWin').addEventListener('change', function(){ SET.chart.window = +this.value || 0; saveSettings(); });

  // ---- Windows. Each card sits on a board 48 columns wide and slides up until it touches the one above, so
  // the page is always flush and windows never overlap. Locked unless you unlock it; the arrangement is kept
  // with the settings, separately for wide and narrow screens. ----
  var LAY0 = {
    wide: { game: { x: 0, w: 13, r: 0 }, conds: { x: 13, w: 35, r: 1 }, roll: { x: 0, w: 13, r: 2 }, run: { x: 13, w: 35, r: 3 }, sizing: { x: 0, w: 13, r: 4 },
            tools: { x: 13, w: 35, r: 5 }, stops: { x: 0, w: 13, r: 6 }, seeds: { x: 0, w: 13, r: 7 }, compare: { x: 13, w: 35, r: 8 } },
    narrow: {} };
  CARD_IDS.forEach(function(id, i){ LAY0.narrow[id] = { x: 0, w: COLS, r: i }; });
  var board = $('board'), cardOf = {}, frameOf = {}, layOpen = false, held = null, layQueued = false, GAP = 12;
  function layMode(){ return (window.innerWidth || 1024) > 900 ? 'wide' : 'narrow'; }
  function layNow(){   // every window's place on this kind of screen, in order from the top
    var m = layMode(), own = SET.layout[m];
    return CARD_IDS.map(function(id){ var d = LAY0[m][id], c = own[id] || d; return { id: id, x: c.x, w: c.w, h: c.h || 0, r: c.r }; })
      .sort(function(a, b){ return a.r - b.r || a.x - b.x; });
  }
  function over(a, b){ return a.x < b.x + b.w && b.x < a.x + a.w; }
  function pack(list){   // gives each window its distance from the top, in order
    list.forEach(function(c, i){ c.y = 0; for (var k = 0; k < i; k++) if (over(c, list[k])) c.y = Math.max(c.y, list[k].y + list[k].px + GAP); });
    return list;
  }
  function measured(list){   // the width decides the height, so widths go on first
    var W = board.clientWidth || 1252, col = (W + GAP) / COLS;
    list.forEach(function(c){ var el = cardOf[c.id], st = el.style, shut = el.classList.contains('shut');
      st.width = (c.w * col - GAP) + 'px'; st.height = c.h && !shut ? c.h + 'px' : ''; st.minHeight = ''; el.classList.toggle('sized', !!c.h && !shut); });
    list.forEach(function(c){ c.px = cardOf[c.id].offsetHeight || 0; });
    return list;
  }
  function put(el, c, col){ el.style.left = c.x * col + 'px'; el.style.top = c.y + 'px'; }
  function placeBoard(){
    if (!board || !cardOf.game) return;
    GAP = document.body.classList.contains('compact') ? 9 : 12;
    var y0 = window.scrollY; board.classList.add('placed');
    var list = held ? held.list : pack(measured(layNow())), W = board.clientWidth || 1252, col = (W + GAP) / COLS, bottom = 0;
    list.forEach(function(c){ bottom = Math.max(bottom, c.y + c.px); });
    if (!held) flush(list, bottom);
    list.forEach(function(c){
      var f = frameOf[c.id];
      if (!held || held.id !== c.id || held.size) put(cardOf[c.id], c, col);
      put(f, c, col); f.style.width = (c.w * col - GAP) + 'px'; f.style.height = c.px + 'px'; f.classList.toggle('target', !!held && held.id === c.id && !held.size);
    });
    board.style.height = bottom + 'px'; board.classList.toggle('moving', !!held);
    if (!held && window.scrollY !== y0) window.scrollTo(window.scrollX, y0);
  }
  // In the starting layout the last window on the shorter side is stretched to the same bottom line.
  function flush(list, bottom){
    if (layMode() !== 'wide' || Object.keys(SET.layout.wide).length) return;
    list.forEach(function(c, i){
      if (cardOf[c.id].classList.contains('shut') || c.y + c.px >= bottom || list.slice(i + 1).some(function(d){ return over(c, d); })) return;
      if (bottom - c.y - c.px > FLUSH_MAX) return;
      c.px = bottom - c.y; cardOf[c.id].style.minHeight = c.px + 'px'; });
  }
  var FLUSH_MAX = 330;
  function queuePlace(){ if (layQueued) return; layQueued = true;
    (window.requestAnimationFrame || function(f){ return setTimeout(f, 16); })(function(){ layQueued = false; if (!held) placeBoard(); }); }
  function keep(list){   // saves an arrangement: the order is read off the places
    var m = layMode(), out = {};
    pack(list).slice().sort(function(a, b){ return a.y - b.y || a.x - b.x; }).forEach(function(c, i){ out[c.id] = { x: c.x, w: c.w, h: c.h, r: i }; });
    SET.layout[m] = out; saveSettings(); drawLayBar(); placeBoard(); queueTrend(); queueCmp();
  }
  // Puts window c into the others: before the first one it overlaps whose middle is below its top edge.
  function insertAt(others, c, top){
    pack(others);
    var i = 0; while (i < others.length && !(over(c, others[i]) && top < others[i].y + others[i].px / 2)) i++;
    if (i === others.length) { var last = -1; others.forEach(function(o, k){ if (over(c, o)) last = k; }); i = last < 0 ? 0 : others.length; }
    return pack(others.slice(0, i).concat([c], others.slice(i)));
  }
  // Follows one press from start to end; move gets how far the pointer went since, on the page.
  function follow(ev, move, done){
    var el = ev.currentTarget, x0 = ev.clientX + window.scrollX, y0 = ev.clientY + window.scrollY, last = ev, on = true, went = false;
    try { el.setPointerCapture(ev.pointerId); } catch (e) {}
    var go = function(){ move(last.clientX + window.scrollX - x0, last.clientY + window.scrollY - y0); };
    var mv = function(e){ if (e.pointerId !== ev.pointerId) return; last = e; if (!went && Math.hypot(e.clientX - ev.clientX, e.clientY - ev.clientY) < 5) return; went = true; e.preventDefault(); go(); };
    var up = function(e){ if (e.pointerId !== ev.pointerId) return; on = false; el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); done(went, e.type === 'pointercancel'); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    (function edge(){   // near the top or bottom of the screen the page scrolls along
      if (!on) return;
      if (went && ev.edge !== false) { var y = last.clientY, H = window.innerHeight, by = y < 50 ? (y - 50) / 4 : y > H - 50 ? (y - H + 50) / 4 : 0; if (by) { window.scrollBy(0, by); go(); } }
      (window.requestAnimationFrame || setTimeout)(edge);
    })();
  }
  function startMove(id, ev){
    var list = pack(measured(layNow())), me = list.filter(function(c){ return c.id === id; })[0], rest = list.filter(function(c){ return c !== me; });
    var W = board.clientWidth, col = (W + GAP) / COLS, el = cardOf[id], x0 = me.x * col, y0 = me.y;
    follow(ev, function(dx, dy){
      if (!held) { held = { id: id, list: list }; el.classList.add('held'); }
      var left = Math.max(0, Math.min(W + GAP - me.w * col, x0 + dx)), top = Math.max(-20, y0 + dy);
      me.x = Math.max(0, Math.min(COLS - me.w, Math.round(left / col))); held.list = insertAt(rest, me, top);
      el.style.left = left + 'px'; el.style.top = top + 'px'; placeBoard();
    }, function(went, off){
      var got = held; held = null; el.classList.remove('held'); el._moved = went; setTimeout(function(){ el._moved = false; }, 0);
      if (went && !off && got) keep(got.list); else placeBoard();
    });
  }
  function startSize(id, side, ev){
    var list = pack(measured(layNow())), me = list.filter(function(c){ return c.id === id; })[0], W = board.clientWidth, col = (W + GAP) / COLS;
    var s0 = list.map(function(c){ return { x: c.x, w: c.w, y: c.y, px: c.px }; }), m0 = s0[list.indexOf(me)], h0 = me.px;
    follow(ev, function(dx, dy){
      held = held || { id: id, list: list, size: true };
      var d = Math.round(dx / col);
      list.forEach(function(c, i){ c.x = s0[i].x; c.w = s0[i].w; });
      if (side.indexOf('e') >= 0) me.w = Math.max(MIN_W, Math.min(COLS - m0.x, m0.w + d));
      if (side === 'w') { me.x = Math.max(0, Math.min(m0.x + m0.w - MIN_W, m0.x + d)); me.w = m0.x + m0.w - me.x; }
      // a window right beside it gives way instead of being pushed down
      list.forEach(function(c, i){
        var b = s0[i]; if (c === me || b.y >= m0.y + m0.px || m0.y >= b.y + b.px) return;
        if (b.x === m0.x + m0.w && me.x + me.w > b.x && b.x + b.w - me.x - me.w >= MIN_W) { c.w = b.x + b.w - me.x - me.w; c.x = me.x + me.w; }
        if (b.x + b.w === m0.x && me.x < m0.x && me.x - b.x >= MIN_W) c.w = me.x - b.x;
      });
      if (side.indexOf('s') >= 0 && !cardOf[id].classList.contains('shut')) me.h = Math.max(MIN_H, Math.min(4000, Math.round(h0 + dy)));
      held.list = pack(measured(list)); placeBoard();
    }, function(went, off){ held = null; if (went && !off) keep(list); else placeBoard(); });
  }
  function nudge(id, what, big){   // the same moves from the keyboard and the arrow buttons
    var list = pack(measured(layNow())), me = list.filter(function(c){ return c.id === id; })[0], i = list.indexOf(me), k, st = 1;
    if (what === 'left') me.x = Math.max(0, me.x - st); else if (what === 'right') me.x = Math.min(COLS - me.w, me.x + st);
    else if (what === 'up') { for (k = i - 1; k >= 0 && !over(me, list[k]); k--); if (k < 0) return; list.splice(i, 1); list.splice(k, 0, me); }
    else if (what === 'down') { for (k = i + 1; k < list.length && !over(me, list[k]); k++); if (k >= list.length) return; list.splice(i, 1); list.splice(k, 0, me); }
    else if (what === 'narrower') me.w = Math.max(MIN_W, me.w - st); else if (what === 'wider') me.w = Math.min(COLS - me.x, me.w + st);
    else if (what === 'shorter') me.h = Math.max(MIN_H, (me.h || me.px) - 20); else if (what === 'taller') me.h = Math.min(4000, (me.h || me.px) + 20);
    keep(measured(list));
  }
  function drawLayBar(){
    var own = Object.keys(SET.layout[layMode()]).length > 0;
    $('layLock').textContent = layOpen ? '\u{1F513} Lock layout' : '\u{1F512} Unlock layout'; $('layLock').setAttribute('aria-pressed', String(!layOpen));
    $('layLock').title = layOpen ? 'Lock every window in place' : 'Windows are locked in place. Unlock to move and resize them';
    $('layReset').style.display = own || layOpen ? '' : 'none'; $('layReset').disabled = !own;
    $('layNote').style.display = layOpen ? '' : 'none';
    $('layNote').textContent = layMode() === 'wide'
      ? 'Drag a window by its heading to move it. Drag its edges or its bottom right corner to resize it, and double-press the corner to fit its contents again. With the keyboard, pick a heading and use the arrow keys, with Shift to resize. Your layout is kept in this browser.'
      : 'Use the arrows on each heading, or drag the heading, to change the order. Drag a window\'s bottom edge to change its height, and double-press the corner to fit its contents again. Your layout is kept in this browser.';
    board.classList.toggle('open', layOpen);
    CARD_IDS.forEach(function(id){ var h = cardOf[id].querySelector('h2'); if (layOpen) h.tabIndex = 0; else h.removeAttribute('tabindex'); });
  }
  [].forEach.call(document.querySelectorAll('.card[data-card]'), function(c){
    var id = c.dataset.card, h = c.querySelector('h2'), f = document.createElement('div'), name = h.firstChild.textContent.trim();
    cardOf[id] = c; frameOf[id] = f; f.className = 'frame grips';
    f.innerHTML = '<i data-g="w"></i><i data-g="e"></i><i data-g="s"></i><i data-g="se"></i>'; board.appendChild(f);
    var b = document.createElement('span'); b.className = 'layMove';
    b.innerHTML = '<button data-m="up" aria-label="Move ' + esc(name) + ' up" title="Move up">&#9650;</button><button data-m="down" aria-label="Move ' + esc(name) + ' down" title="Move down">&#9660;</button>'; h.appendChild(b);
    [].forEach.call(b.children, function(x){ x.onclick = function(e){ e.stopPropagation(); if (layOpen) { nudge(id, x.dataset.m); h.scrollIntoView({ block: 'nearest' }); } }; });
    // A heading folds its window when you tap it; which ones are folded is remembered with the settings
    h.onclick = function(e){
      if (c._moved || (e.target && e.target.closest && e.target.closest('.layMove'))) return;
      SET.collapsed[id] = !c.classList.contains('shut');
      c.classList.toggle('shut', SET.collapsed[id]); saveSettings(); placeBoard(); if (!SET.collapsed[id]) { queueTrend(); queueCmp(); if (id === 'tools') drawHist(); } };
    h.addEventListener('pointerdown', function(e){ if (layOpen && !e.button && !(e.target.closest && e.target.closest('button'))) startMove(id, e); });
    h.addEventListener('keydown', function(e){
      if (!layOpen || e.target !== h || e.ctrlKey || e.metaKey || e.altKey) return;
      var k = { ArrowLeft: ['left', 'narrower'], ArrowRight: ['right', 'wider'], ArrowUp: ['up', 'shorter'], ArrowDown: ['down', 'taller'] }[e.key];
      if (k) { e.preventDefault(); nudge(id, k[e.shiftKey ? 1 : 0]); h.scrollIntoView({ block: 'nearest' }); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); h.click(); } });
    [].forEach.call(f.children, function(g){
      g.addEventListener('pointerdown', function(e){ if (!e.button) { e.preventDefault(); startSize(id, g.dataset.g, e); } });
      if (g.dataset.g === 'se') g.addEventListener('dblclick', function(){ var l = measured(layNow()); l.forEach(function(x){ if (x.id === id) x.h = 0; }); keep(measured(l)); });
    });
    if (window.ResizeObserver) new ResizeObserver(queuePlace).observe(c);   // contents grew or shrank: the rest moves along
  });
  $('layLock').onclick = function(){ layOpen = !layOpen; drawLayBar(); placeBoard(); };
  $('layReset').onclick = function(){ armed(this, 'Tap again to go back', function(){ SET.layout[layMode()] = {}; SET.layout.pop = {}; SET.layout.race = {}; saveSettings(); drawLayBar(); trend.place(); race.place(); placeBoard(); queueTrend(); queueCmp(); }); };
  window.addEventListener('resize', function(){ drawLayBar(); queuePlace(); });
  // A popped out chart is moved by its bar and resized by its edges, locked or not
  [trend, race].forEach(function(c){
    c.box.querySelector('.floatBar').addEventListener('pointerdown', function(e){
      if (e.button || c.mode() !== 'out' || e.target.tagName === 'BUTTON') return;
      var r = c.rect(), sx = window.scrollX, sy = window.scrollY; e.edge = false;
      follow(e, function(dx, dy){ c.keep({ x: Math.max(0, Math.round(r.x + dx - window.scrollX + sx)), y: Math.max(0, Math.round(r.y + dy - window.scrollY + sy)), w: r.w, h: r.h }); c.place(); },
        function(went){ if (went) c.keep(); });
    });
    [].forEach.call(c.box.querySelectorAll('.grips i'), function(g){
      g.addEventListener('pointerdown', function(e){
        if (e.button) return; e.preventDefault(); e.edge = false;
        var r = c.rect(), d = g.dataset.g;
        follow(e, function(dx, dy){
          var p = { x: r.x, y: r.y, w: r.w, h: r.h };
          if (d.indexOf('e') >= 0) p.w = Math.min(window.innerWidth - r.x, r.w + dx);
          if (d.indexOf('s') >= 0) p.h = Math.min(window.innerHeight - r.y, r.h + dy);
          if (d === 'w') { p.x = Math.max(0, Math.min(r.x + r.w - 260, r.x + dx)); p.w = r.x + r.w - p.x; }
          p.w = Math.round(Math.max(260, p.w)); p.h = Math.round(Math.max(220, p.h)); p.x = Math.round(p.x);
          c.keep(p); c.place(); c.queue();
        }, function(went){ if (went) c.keep(); });
      });
    });
  });
  drawLayBar();

  // Keyboard shortcuts (off in Settings > Play). Never fire while typing in a field.
  document.addEventListener('keydown', function(e){
    if (e.key === 'Escape' && $('settings').classList.contains('show')) { closeSettings(); return; }
    var full = e.key === 'Escape' && [race, trend].filter(function(c){ return c.mode() === 'full'; })[0];
    if (full) { full.to(full.was || 'home'); return; }
    if (!SET.keys || e.metaKey || e.ctrlKey || e.altKey || $('settings').classList.contains('show')) return;
    var t = e.target && e.target.tagName; if ((e.target && e.target.type !== 'range' && t === 'INPUT') || t === 'TEXTAREA' || t === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    var k = (e.key || '').toLowerCase(), map = { b: 'bet1', a: 'auto', t: 'turbo', r: 'reset' };
    if (map[k]) { e.preventDefault(); $(map[k]).click(); }
    else if (k === 's') { e.preventDefault(); openSettings('look'); }
  });

  // "Bring back my last setup": saved when you leave the page or close Settings
  function saveLast(){
    if (SET.launch !== 'last' || !STORE.ok || limitProblem()) return;
    STORE.set('diceLab.last.v1', { strategy: currentStrategy('Last setup'), key: $('preset').value, bal: +$('bal').value || 0, startBal: $('startBal').value });
  }
  function restoreLast(){
    var o = STORE.get('diceLab.last.v1'); if (!o || !o.strategy) return;
    if (notOnProvider(o.strategy).length) return;   // a last setup the provider could not run is not brought back
    var st = normStrategy(o.strategy); if (!st) return;
    if (o.bal > 0) $('bal').value = r8s(o.bal);
    if (o.startBal) $('startBal').value = o.startBal;
    loadStrategy(st);
    if (o.key && stratFromKey(o.key)) $('preset').value = o.key;
    $('stratDel').disabled = !$('preset').value;
  }

  // ---- "Remember my session": the whole session, kept in this browser's storage and brought back on the next
  // visit. Off unless the visitor turns it on. The bets themselves are in the bet history; this holds the rest:
  // the seeds (the server seed included, or the same dice could not carry on), the engine's counters, the boxes and
  // the side-by-side rows. It never starts a bet. Only one open tab keeps the session, so two can't mix. ----
  SESS = (function(){
    var KEY = 'diceLab.session.v1', own = false, shares = true, release = null, asking = null, me = { waking: false };
    var BOXES = ['bal', 'base', 'startBal', 'dir', 'sizeMode', 'sizeVal', 'spMult', 'slPct', 'sp', 'sl', 'maxb', 'riskPct', 'rotMode', 'rotN', 'csNext', 'cmpMax', 'cmpTurboN'];
    var TICKS = ['rebase', 'anyWin', 'restoreOnReset', 'cheatDemo'];
    var hex = function(v){ return typeof v === 'string' && /^[0-9a-f]{64}$/.test(v); };
    var num = function(v){ return typeof v === 'number' && isFinite(v); };
    var str = function(v, n){ return typeof v === 'string' ? v.slice(0, n) : ''; };
    var need = function(ok, what){ if (!ok) throw new Error(what); };
    function on(){ return SET.launch === 'session' && STORE.ok; }
    function draw(){
      $('keepSess').checked = SET.launch === 'session'; $('keepSess').disabled = !STORE.ok;
      $('keepNote').textContent = !STORE.ok ? 'This page is not allowed to keep anything after you close it.'
        : !on() ? 'Off: the page starts fresh each time you open it. Turn it on to carry on where you left off next time.'
        : asking || me.waking || own ? 'On: your balance, chart, strategy, side-by-side rows and seeds come back next time you open the page. This keeps the hidden server seed in this browser too, where someone using this device could read it before it is revealed.'
        : 'On, but DiceLabs is open in another tab, and that tab\'s session is the one being remembered. This one is not.';
    }
    // One tab at a time. The browser gives the lock back by itself when a tab closes or crashes.
    function claim(){
      if (own) return Promise.resolve(true);
      if (asking) return asking;
      asking = new Promise(function(ok){
        var alone = function(){ shares = false; own = true; ok(true); };   // no locks here: carry on, but never write to the same saved session
        if (!navigator.locks || typeof AbortController !== 'function') { alone(); return; }
        var stop = new AbortController(), t = setTimeout(function(){ stop.abort(); }, 1500);   // a tab being reloaded needs a moment to let go
        navigator.locks.request(KEY, { signal: stop.signal }, function(){
          clearTimeout(t); own = true; ok(true); return new Promise(function(done){ release = done; });
        }).catch(function(e){ clearTimeout(t); if (e && e.name === 'AbortError') ok(false); else alone(); });
      }).then(function(got){ asking = null; if (got && !on()) letGo(); draw(); return got; });
      return asking;
    }
    function letGo(){ own = false; if (release) { release(); release = null; } }

    function bare(s){ if (!s) return null; var o = {}; Object.keys(s).forEach(function(k){ if (k !== 'history') o[k] = s[k]; }); return o; }
    function state(){
      var boxes = {}, ticks = {};
      BOXES.forEach(function(id){ boxes[id] = $(id).value; }); TICKS.forEach(function(id){ ticks[id] = $(id).checked; });
      return { v: 1, at: Date.now(), boxes: boxes, ticks: ticks, chance: chanceNow(), key: $('preset').value, conds: conds, linked: S.cfg.conditions === conds,
        scale: [condBal, condBase, spRel, slRel], S: bare(S), run: live.id, n: live.n, past: pastRuns.map(function(r){ return r.id; }), total: RUN, last: lastRec,
        seeds: seeds, next: nextSeed, pairs: pairs, prev: [prevSeed, prevClient],
        shared: CMP.shared, revealed: cmpPairs, rows: lanes.slice(0, 50).map(function(l){
          return { key: l.key, bal: l.bal, base: l.base, sp: l.sp, sl: l.sl, seed: l.seed, pair: l.pair, status: l.status, S: bare(l.S), built: l.built, st: l.st,
            seeds: l.seeds, seq: l.seq, hits: l.hits, start: l.start, peak: l.peak, dd: l.dd, run: l.run ? l.run.id : 0, n: l.run ? l.run.n : 0 }; }) };
    }
    me.save = function(){ if (on() && own && !me.waking) STORE.set(KEY, state()); };
    me.sync = function(){   // after any change of settings
      if (!on()) { STORE.del(KEY); if (own) letGo(); $('backMsg').className = 'banner'; draw(); return; }
      if (!own && !me.waking) claim().then(function(got){ if (got) me.save(); });
      draw();
    };

    // Reading it back. Everything is checked first, so a damaged save changes nothing on screen.
    function readConds(list){
      need(Array.isArray(list) && list.length <= 1000, 'conditions'); var info = { dropped: 0 }, out = cleanConds(list, info); need(!info.dropped, 'conditions');
      out.forEach(function(c, i){ ['_rv', '_ra'].forEach(function(k){ if (num(list[i][k])) c[k] = list[i][k]; }); }); return out;
    }
    function readCfg(c, list){
      need(c && num(c.base) && num(c.balance), 'setup');
      return { base: c.base, chance: E.clampChance(+c.chance || 33), dir: c.dir === 'over' ? 'over' : 'under', balance: c.balance, conditions: list || readConds(c.conditions),
        stopProfit: +c.stopProfit || 0, stopLoss: +c.stopLoss || 0, maxBets: +c.maxBets || 0, stopOnAnyWin: !!c.stopOnAnyWin };
    }
    function readS(o, cfg){
      need(o && typeof o === 'object', 'session'); var s = E.newSession(cfg);
      Object.keys(s).forEach(function(k){ if (k === 'cfg' || k === 'history') return; need(typeof o[k] === typeof s[k] && (typeof s[k] !== 'number' || isFinite(o[k])), k); s[k] = o[k]; });
      s.dir = s.dir === 'over' ? 'over' : 'under'; s.chance = E.clampChance(s.chance);
      if (o.carry) { s.carry = {}; ['wagered', 'maxBet', 'wins', 'losses'].forEach(function(k){ need(num(o.carry[k]), k); s.carry[k] = o.carry[k]; }); }
      return s;
    }
    function readSeeds(o, hashed){
      need(o && hex(o.serverSeed) && typeof o.clientSeed === 'string' && o.clientSeed && num(o.nonce) && o.nonce >= E.FIRST_NONCE && (!hashed || hex(o.serverHash)), 'seeds');
      var out = { serverSeed: o.serverSeed, clientSeed: o.clientSeed.slice(0, 256), nonce: Math.floor(o.nonce) }; if (hashed) out.serverHash = o.serverHash; return out;
    }
    function readPair(o){ need(o && hex(o.serverSeed) && hex(o.hash) && typeof o.clientSeed === 'string', 'pair'); return { serverSeed: o.serverSeed, hash: o.hash, clientSeed: o.clientSeed.slice(0, 256), used: !!o.used }; }
    function readLog(list, max){ return (Array.isArray(list) ? list : []).filter(function(p){ return p && hex(p.seed) && hex(p.hash); }).slice(0, max).map(function(p){
      return { label: str(p.label, 40), n: +p.n || 0, client: str(p.client, 256), bets: +p.bets || 0, seed: p.seed, hash: p.hash, ok: !!p.ok, good: +p.good || 0 }; }); }
    function readRow(o){
      need(o && typeof o === 'object', 'row');
      var l = { id: 0, key: str(o.key, 80), bal: str(String(o.bal), 40), base: str(String(o.base), 40), sp: str(String(o.sp), 40), sl: str(String(o.sl), 40), seed: o.seed === 'own' ? 'own' : 'shared', pair: readPair(o.pair) };
      laneClear(l); if (!o.S) { l.status = str(o.status, 200); return { l: l }; }
      need(o.built && o.st && num(o.start) && num(o.peak) && num(o.dd) && num(o.seq) && num(o.hits), 'row');
      l.built = { mode: str(o.built.mode, 10), rebase: !!o.built.rebase, cfg: readCfg(o.built.cfg) }; l.S = readS(o.S, l.built.cfg); l.seeds = readSeeds(o.seeds);
      l.st = o.st; l.st.conditions = readConds(o.st.conditions); l.st.name = str(o.st.name, 60);
      l.seq = o.seq; l.hits = o.hits; l.start = o.start; l.peak = o.peak; l.dd = o.dd; l.status = str(o.status, 200);
      return { l: l, run: o.run, n: o.n };
    }
    // The saved bets of that session, ready for more; or null when they are not all there (tracking was off, say)
    function bets(id, n){
      var r = shares && n > 0 ? HIST.run(id) : null;
      return r && r.n === n ? HIST.resume(r).catch(function(){ return null; }) : Promise.resolve(null);
    }
    function read(o){
      need(o && o.v === 1 && o.boxes && o.ticks && o.total && Array.isArray(o.scale) && Array.isArray(o.rows), 'save');
      var list = readConds(o.conds), x = { o: o, conds: list, S: readS(o.S, readCfg(o.S.cfg, o.linked ? list : null)), seeds: readSeeds(o.seeds, true),
        next: { serverSeed: o.next && o.next.serverSeed, hash: o.next && o.next.hash }, shared: readPair(o.shared), rows: o.rows.slice(0, 50).map(readRow) };
      need(hex(x.next.serverSeed) && hex(x.next.hash), 'next seed');
      ['hits', 'wagered', 'bets', 'net'].forEach(function(k){ need(num(o.total[k]), 'total'); });
      return Promise.all([bets(o.run, o.n)].concat(x.rows.map(function(q){ return q.l.S ? bets(q.run, q.n) : null; }))).then(function(runs){ x.runs = runs; return x; });
    }
    function show(x){
      var o = x.o, prev = Array.isArray(o.prev) ? o.prev : [], fresh = false, grp = Date.now();
      BOXES.forEach(function(id){ if (typeof o.boxes[id] !== 'string') return; var was = $(id).value; $(id).value = o.boxes[id].slice(0, 256); if ($(id).tagName === 'SELECT' && !$(id).value) $(id).value = was; });
      TICKS.forEach(function(id){ $(id).checked = !!o.ticks[id]; });
      seeds = x.seeds; nextSeed = x.next; pairs = readLog(o.pairs, 30); prevSeed = hex(prev[0]) ? prev[0] : null; prevClient = str(prev[1], 256) || null;
      showSeeds(); drawPairs(); if (prevSeed) $('ssShown').textContent = prevSeed;
      conds = x.conds; S = x.S; RUN = { hits: +o.total.hits, wagered: +o.total.wagered, bets: +o.total.bets, net: +o.total.net, start: null };
      putChance(+o.chance || 33); var sc = o.scale.map(function(v){ return num(v) ? v : null; });
      condBal = sc[0]; condBase = sc[1]; spRel = sc[2]; slRel = sc[3];
      pastRuns = (Array.isArray(o.past) ? o.past : []).map(function(id){ return HIST.run(id); }).filter(Boolean);
      if (x.runs[0]) { live = x.runs[0]; runSeq = live.n; }
      else { var old = HIST.run(o.run); if (old) pastRuns.push(old); live = HIST.begin({ start: S.balance, name: str(o.key && stratFromKey(o.key) ? stratFromKey(o.key).name : '', 60) }); runSeq = 0; fresh = o.n > 0; }
      CMP.shared = x.shared; cmpPairs = readLog(o.revealed, 20);
      lanes = x.rows.map(function(q, i){
        var l = q.l, r = x.runs[i + 1]; l.id = ++laneId; if (!l.S) return l;
        if (r) { l.run = r; l.before = l.seq - r.n; r.row = i + 1; }
        else { l.run = HIST.begin({ start: l.S.balance, name: l.st.name, grp: grp, row: i + 1 }); l.before = l.seq; fresh = true; }
        if (r) for (var k = Math.max(1, r.n - 1999); k <= r.n; k++) l.recs.push(k);   // read below, for the check when the seeds are revealed
        return l; });
      drawStratList(stratFromKey(o.key) ? o.key : ''); drawConds(); drawCmpPairs(); drawLanes();
      hist.id = null; hist.hi = null; trend.view = race.view = null;
      var q = o.last; lastRec = q && num(q.roll) && num(q.balance) && num(q.profit) ? { seq: +q.seq, nonce: +q.nonce, roll: q.roll, win: !!q.win, dir: q.dir === 'over' ? 'over' : 'under', chance: +q.chance, target: +q.target, bet: +q.bet, profit: q.profit, balance: q.balance, net: +q.net, clientSeed: str(q.clientSeed, 256) } : null;
      if (lastRec) showRoll(lastRec);
      return Promise.all(lanes.map(function(l){ return Promise.all(l.recs.map(function(k){ return HIST.find(l.run, k); })).then(function(list){ l.recs = list.filter(function(r){ return r && !r.off; }); }); }))
        .then(function(){ return fresh; });
    }
    function done(cls, text, again){
      me.waking = false; refresh(); drawHistRuns(); drawHist(); stats(); queueCmp(); draw();
      if (!text) return;
      var m = $('backMsg'); m.className = 'banner show ' + cls; m.textContent = text + ' ';
      if (!again) return;
      var b = document.createElement('button'); b.textContent = 'Start fresh instead'; b.className = 'quiet'; b.id = 'backFresh';
      b.onclick = function(){ armed(b, 'Tap again to start fresh', function(){ me.save = function(){}; STORE.del(KEY); window.location.reload(); }); };
      m.appendChild(b);
    }
    me.start = function(){   // once, when the page opens
      draw(); if (!on()) { STORE.del(KEY); return; }
      me.waking = true; refresh();
      claim().then(function(got){
        if (!got) { done('info', 'DiceLabs is already open in another tab, so this one started fresh. Your session stays with that tab.'); return; }
        return HIST.ready.then(function(){
          var o = STORE.get(KEY); if (!o) { done(); return; }
          return read(o).then(function(x){ return show(x).then(function(fresh){
            if (!S.bets && !lanes.some(function(l){ return l.S; })) { done(); return; }
            var d = new Date(+o.at || Date.now());
            done('info', 'Welcome back. This is your session from ' + d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) + '. ' +
              (S.stopped ? 'It had ended: ' + S.stopReason + '. Start autoplay or Reset session begins a new one.' : 'Nothing is running: it carries on when you place a bet.') +
              (fresh ? ' Some of its bets were not saved, so a chart starts again from the balance you had.' : ''), true);
          }); });
        });
      }).catch(function(){ done('bad', 'Your last session could not be opened, so the page started fresh.'); });
    };
    $('keepSess').onchange = function(){ SET.launch = this.checked ? 'session' : 'zero'; saveSettings(); };
    $('auto').addEventListener('click', hide); $('bet1').addEventListener('click', hide); $('turbo').addEventListener('click', hide); $('reset').addEventListener('click', hide); $('clearAll').addEventListener('click', hide);
    function hide(){ $('backMsg').className = 'banner'; }
    me.owner = function(){ return own; };
    return me;
  })();
  window.addEventListener('pagehide', function(){ saveLast(); SESS.save(); HIST.flush(true); });
  document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'hidden') { saveLast(); SESS.save(); HIST.flush(true); } });


  // builder-mount-start
  // Strategy builder (Tools > Strategy builder). It reads the Lab only to copy the current strategy,
  // and changes the Lab only when you press one of its "Load into the Lab" buttons.
  window.DiceBuilderUI.mount($('builderRoot'), {
    getLab: function(){ return { balance: +$('bal').value || 0, cfg: JSON.parse(JSON.stringify(cfg())), name: stratName() || 'From the Lab' }; },
    loadIntoLab: function(exp, goal){
      stop();
      if (goal && goal.balance > 0) { $('bal').value = r8s(goal.balance); setStart(goal.balance); }
      $('expOut').value = JSON.stringify(exp, null, 2);
      $('expImport').onclick();
      $('anyWin').checked = !!exp.stopOnAnyWin;
      $('sp').value = r8s(exp.stopProfit || 0); $('sl').value = r8s(exp.stopLoss || 0);
      spRel = null; slRel = null;
      refresh(); newSession();
      return true;
    }
  });
  // builder-mount-end
  // Read-only hooks for the headless tests (no way to change anything through them)
  window.DiceLabDebug = Object.freeze({ cfg: function(){ return JSON.parse(JSON.stringify(cfg())); },
    stratConfig: function(key, bal, base, sp, sl){ return JSON.parse(JSON.stringify(stratConfig(stratFromKey(key), bal, base, sp, sl))); },
    lanes: function(){ return lanes.map(function(l){ return { key: l.key, seed: l.seed, seq: l.seq, hits: l.hits, status: l.status,
      recs: l.recs.map(function(r){ return { seq: r.seq, nonce: r.nonce, roll: r.roll, win: r.win, bet: r.bet, balance: r.balance }; }),
      cfg: l.built ? l.built.cfg : null, pair: l.seed === 'own' ? { hash: l.pair.hash, clientSeed: l.pair.clientSeed } : null }; }); },
    shared: function(){ return { hash: CMP.shared.hash, clientSeed: CMP.shared.clientSeed }; },
    pairs: function(){ return JSON.parse(JSON.stringify(cmpPairs)); },
    history: function(no){ var out = [], q, h = no ? HIST.runs.filter(function(r){ return r.no === no; })[0] : live; for (var i = 1; h && i <= h.n; i++) { q = HIST.row(h, i); if (q && !q.off) out.push(q); } return out; },
    sessions: function(){ return HIST.runs.map(function(r){ return { id: r.id, no: r.no, n: r.n, start: r.start, last: r.last, live: r === live, grp: r.grp, row: r.row, kept: HIST.kept(r) }; }); },
    chart: function(which){ var c = which === 'race' ? race : trend, F = c.geo; return { x0: F && F.x0, x1: F && F.x1, zoomed: !!c.view, mode: c.mode(),
      series: c.series.map(function(q){ return { no: q.run.no, row: q.run.row, live: !q.line.past, pts: q.pts.map(function(p){ return { n: p.n, b: p.b, x: F.X(p.n), y: F.Y(p.v) }; }) }; }) }; },
    historyStore: function(){ return { where: HIST.where, full: HIST.full, waiting: HIST.waiting(), memory: HIST.memBytes, squeezed: HIST.canZip }; },
    historyIdle: function(){ return HIST.idle(); },
    session: function(){ return { waking: SESS.waking, owner: SESS.owner(), bets: S.bets, balance: S.balance, bet: S.bet, nonce: seeds.nonce, running: !!(timer || turboLeft || cmpTimer || cmpLeft) }; },
    settings: function(){ return JSON.parse(JSON.stringify(SET)); }, storage: function(){ return STORE.where; } });
  // ---- Launch: everything starts at 0 (no strategy, no conditions, no stops) unless Settings
  // says to bring back the last setup and this page is allowed to keep it. ----
  conds = [];
  showSeeds(); $('csNext').value = newClientSeed();
  var ch0 = E.clampChance(+SET.launchChance || 33);
  $('dir').value = SET.launchDir === 'over' ? 'over' : 'under'; putChance(ch0);
  $('speed').value = SET.speed; $('burst').value = SET.burst;
  drawStratList('');
  applySettings();
  drawConds(); applySizing(); refresh(); newSession();
  if (SET.launch === 'last') restoreLast();
  if (REMOVED_ON_LOAD.length) { $('stratMsg').className = 'banner show info';
    $('stratMsg').textContent = 'Removed ' + REMOVED_ON_LOAD.length + ' saved strateg' + (REMOVED_ON_LOAD.length === 1 ? 'y' : 'ies') +
      ' that used conditions or settings the provider does not have: ' + REMOVED_ON_LOAD.join(', ') + '.'; }
  newCmpPairs(true); drawLanes();
  SESS.start();
})();
