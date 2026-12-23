
(function(){
  var E = window.DiceEngine, $ = function(i){ return document.getElementById(i); };
  var newClientSeed = function(){ return E.randomHex(5); };   // 10 characters, like the provider's
  var seeds = { serverSeed: E.randomHex(32), clientSeed: newClientSeed(), nonce: 0 };
  seeds.serverHash = E.sha256Hex(seeds.serverSeed);          // the hash shown when this seed went live
  var nextSeed = { serverSeed: E.randomHex(32) };
  nextSeed.hash = E.sha256Hex(nextSeed.serverSeed);          // committed BEFORE you choose a client seed
  var pairs = [], prevClient = null;
  var prevSeed = null, S = null, timer = null, conds = [];
  // runSeq numbers every bet since the session (or run of re-based sessions) began. The engine's
  // own r.n restarts at 1 when a profit stop re-bases into a new session, so charts and the
  // history table use r.seq instead (this was the bug that drew a line back to the chart's start).
  var runSeq = 0;
  // ---- Settings: one object, saved to browser storage when the page is allowed to keep it ----
  var DEFAULTS = {
    theme: 'slate', accent: '', fontSize: 14, compact: false, decimals: 'auto', separators: true,
    confirmClear: true, keys: true, collapsed: {},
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
    return out;
  }
  var SET = merge(DEFAULTS, STORE.get('diceLab.settings.v1'));
  function saveSettings(){ STORE.set('diceLab.settings.v1', SET); }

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

  function drawConds(){
    $('conds').innerHTML = conds.map(function(c,i){
      var lvl = kindOf(c.trigger) === 'level';
      return '<div class="cond'+(c.enabled===false?' off':'')+'" data-i="'+i+'">'+
        '<input class="en" type="checkbox"'+(c.enabled===false?'':' checked')+'>'+
        '<select class="t">'+opts(TRIG,c.trigger)+'</select>'+
        (lvl ? '<input class="th" type="number" step="0.00000001" value="'+(c.value!==undefined?c.value:0)+'">'
             : '<input class="n" type="number" min="1" value="'+(c.n||1)+'">')+
        (lvl ? '<span class="mut" style="font-size:10px;text-align:center">&mdash;</span>'
             : '<select class="o">'+opts([['bets','bets'],['wins','wins'],['losses','losses']],c.on)+'</select>')+
        '<select class="a">'+opts(ACT,c.action)+'</select>'+
        (needsVal(c.action) && !lvl ? '<input class="v" type="number" step="0.01" value="'+(c.value!==undefined?c.value:0)+'">'
         : needsVal(c.action) ? '<input class="v2" type="number" step="0.01" value="'+(c.amount!==undefined?c.amount:0)+'">'
         : '<span class="mut" style="font-size:10px;text-align:center">&mdash;</span>')+
        '<span class="ord"><button class="mini up" title="Up">&#9650;</button>'+
        '<button class="mini dn" title="Down">&#9660;</button>'+
        '<button class="mini x" title="Remove">&times;</button></span></div>';
    }).join('') || '<p class="hint" style="margin:0">No conditions &mdash; flat betting.</p>';
    [].forEach.call($('conds').querySelectorAll('.cond'), function(row){
      var i = +row.dataset.i, q = function(s){ return row.querySelector(s); };
      q('.en').onchange = function(){ conds[i].enabled = this.checked; drawConds(); };
      q('.t').onchange = function(){ conds[i].trigger = this.value; drawConds(); refresh(); };
      q('.a').onchange = function(){ conds[i].action = this.value; drawConds(); refresh(); };
      if (q('.o')) q('.o').onchange = function(){ conds[i].on = this.value; };
      if (q('.n')) q('.n').oninput = function(){ conds[i].n = Math.max(1, +this.value||1); };
      if (q('.th')) q('.th').oninput = function(){ conds[i].value = +this.value||0; markCondScale(); };
      if (q('.v')) q('.v').oninput = function(){ conds[i].value = +this.value||0; refresh(); };
      if (q('.v2')) q('.v2').oninput = function(){ conds[i].amount = +this.value||0; markCondScale(); };
      q('.up').onclick = function(){ if(i>0){ var t=conds[i-1]; conds[i-1]=conds[i]; conds[i]=t; drawConds(); } };
      q('.dn').onclick = function(){ if(i<conds.length-1){ var t=conds[i+1]; conds[i+1]=conds[i]; conds[i]=t; drawConds(); } };
      q('.x').onclick = function(){ conds.splice(i,1); drawConds(); refresh(); };
    });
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
    if (c.trigger === 'profitAbove' || c.trigger === 'profitBelow' ||
        c.trigger === 'balanceAbove' || c.trigger === 'balanceBelow') k.value = 'bal';
    else if (c.trigger === 'betAbove' || c.trigger === 'betBelow') k.value = 'base';
    if (c.action === 'setBet') { if (c.amount !== undefined && c.amount !== null) k.amount = 'base';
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
      if (condBase && Math.abs(base/condBase - 1) > 1e-12 && +$('cap').value)
        $('cap').value = r8s((+$('cap').value) * (base/condBase));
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
    if (slp > 0) $('sl').value = r8s(Math.max(0, bal*slp/100 - biggestBet()));
    var bits = [];
    if (mode !== 'fixed') bits.push('Bet is <strong>' + fmt(base) + '</strong>, recomputed whenever you change the balance.');
    if (spm > 0) bits.push('Stop on profit <strong>' + fmt(+$('sp').value) + '</strong>.');
    if (slp > 0) bits.push('Stop on loss <strong>' + fmt(+$('sl').value) + '</strong> (' + slp + '% of balance minus the largest bet).');
    if (rescaled) bits.push('Rescaled <strong>' + rescaled + '</strong> condition value' + (rescaled===1?'':'s') + ' to the new balance.');
    if (!bits.length) bits.push('Everything is set manually. Pick a divisor or percent to have the bet follow the balance.');
    $('sizeHint').innerHTML = bits.join(' ');
  }

  function cfg(){
    return { base:+$('base').value||0.00000001, chance:+$('chance').value||33, dir:$('dir').value,
             balance:+$('bal').value||0, conditions:conds,
             stopProfit:+$('sp').value||0, stopLoss:+$('sl').value||0,
             maxBets:+$('maxb').value||0, maxBetCap:+$('cap').value||0,
             stopOnAnyWin:$('anyWin').checked };
  }
  function biggestBet(){ return biggestBetFor(conds, +$('base').value||0, +$('cap').value||0); }
  function biggestBetFor(conds, base, cap){
    var m = 1;
    conds.forEach(function(c){
      if (c.enabled === false) return;
      if (c.action === 'increaseBet') m *= (1 + (+c.value||0)/100);
      if (c.action === 'addUnits') m += (+c.value||0);
    });
    var big = base * Math.pow(m, 1) ;
    // assume a ladder can stack up to 4 steps before a reset in most presets
    var stack = base; conds.forEach(function(c){ if(c.enabled!==false && c.action==='increaseBet') stack *= (1+(+c.value||0)/100); });
    big = Math.max(big, stack);
    return cap > 0 ? Math.min(big, cap) : big;
  }
  function refresh(){
    var ch = E.clampChance(+$('chance').value||33), m = E.multiplierFor(ch);
    $('chLab').textContent = '\u2014 ' + E.winOutcomes(ch).toLocaleString() + ' of 10,001 outcomes';
    $('payline').innerHTML = 'Payout <strong>' + m.toFixed(4) + 'x</strong> &middot; target ' +
      (($('dir').value==='under') ? 'Under ' : 'Over ') + E.targetFor(ch, $('dir').value).toFixed(2);
    if ($('sizeMode')) applySizing();
    var b = +$('bal').value||0, big = biggestBet();
    var tgt = E.targetFor(ch, $('dir').value), pct = tgt;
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
    $('slhint').innerHTML = 'A stop is checked after the bet settles, so it can be overshot by one bet. ' +
      'Largest bet your ladder reaches: <strong>' + fmt(big) + '</strong>. ' +
      'To keep one session under ' + riskPct() + '% of balance, set stop on loss to about <strong>' +
      fmt(Math.max(0, riskPct()/100*b - big)) + '</strong>.';
  }

  function newSession(){
    if (S && S.history && S.history.length) {
      var h0 = S.history[0];
      pastRuns.push({ start: h0.balance - h0.profit, bals: S.history.map(function(r){ return r.balance; }) });
      while (pastRuns.length > Math.max(0, SET.chart.pastN)) pastRuns.shift();
    }
    S = E.newSession(cfg()); runSeq = 0;
    $('hist').innerHTML = '<tr><td colspan="8" class="mut" style="text-align:center;padding:16px">No bets yet</td></tr>';
    $('stopMsg').className = 'banner'; stats();
  }
  function stats(){
    queueTrend();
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
    $('nonceView').value = seeds.nonce;
    $('rotCount').value = S.rotations;
  }
  function showRoll(r){
    var el = $('lastRoll');
    el.style.display = ''; el.style.left = r.roll + '%';
    el.textContent = r.roll.toFixed(2);
    el.style.color = r.win ? 'var(--win)' : 'var(--lose)';
    el.style.borderColor = r.win ? 'var(--win)' : 'var(--lose)';
  }
  function addRow(r){
    if (r.seq === 1) $('hist').innerHTML = '';
    var tr = document.createElement('tr');
    tr.innerHTML = '<td>'+r.seq+'</td><td class="mut">'+r.nonce+'</td><td>'+fmt(r.bet)+'</td>'+
      '<td class="mut">'+r.chance.toFixed(2)+'</td>'+
      '<td class="mut">'+(r.dir==='under'?'U ':'O ')+r.target.toFixed(2)+'</td>'+
      '<td class="'+(r.win?'w':'l')+'">'+r.roll.toFixed(2)+'</td>'+
      '<td class="'+(r.win?'w':'l')+'">'+(r.profit>=0?'+':'')+fmt(r.profit)+'</td>'+
      '<td>'+fmt(r.balance)+'</td>';
    $('hist').insertBefore(tr, $('hist').firstChild);
    var keep = Math.max(20, SET.histRows|0);
    while ($('hist').children.length > keep) $('hist').removeChild($('hist').lastChild);
  }
  // ---- Balance trend chart: this session plus up to 5 earlier ones, aligned by bet number ----
  var pastRuns = [], trendQueued = false, trendPts = [], trendGeo = null;
  function queueTrend(){
    if (trendQueued) return; trendQueued = true;
    (window.requestAnimationFrame || function(f){ return setTimeout(f, 16); })(function(){ trendQueued = false; drawTrend(); });
  }
  function thin(arr, maxN){   // keep the high and low of each bucket so spikes survive
    if (arr.length <= maxN) return arr;
    var out = [arr[0]], step = (arr.length - 1) / (maxN / 2);
    for (var i = 1; i < arr.length; i += step) {
      var a = Math.floor(i), b = Math.min(arr.length, Math.floor(i + step)), lo = null, hi = null;
      for (var j = a; j < b; j++) { if (!lo || arr[j].v < lo.v) lo = arr[j]; if (!hi || arr[j].v > hi.v) hi = arr[j]; }
      if (lo && hi) { if (lo.n <= hi.n) { out.push(lo); if (hi !== lo) out.push(hi); } else { out.push(hi); out.push(lo); } }
    }
    out.push(arr[arr.length - 1]); return out;
  }
  function col(v, cssVar){ return /^#[0-9a-fA-F]{3,8}$/.test(v || '') ? v : 'var(' + cssVar + ')'; }
  var DASH = { dashed: '4 4', dotted: '1.5 3', solid: '' };
  // Shared frame for the two charts: background, grid, value labels and bet-number labels.
  function chartFrame(svg, lo, hi, x0, x1){
    var C = SET.chart, H = Math.max(100, Math.min(600, C.height|0 || 190));
    svg.style.height = H + 'px';
    var W = Math.max(280, svg.clientWidth || svg.parentNode.clientWidth || 600);
    var L = C.axis ? 62 : 8, R = 10, T = 10, B = C.axis ? 22 : 8, pw = W - L - R, ph = H - T - B;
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
  function drawTrend(){
    var svg = $('trendSvg'); if (!svg || !S) return;
    var C = SET.chart, prof = C.yValue === 'profit';
    var hist = S.history, start = hist.length ? hist[0].balance - hist[0].profit : S.balance;
    var val = function(b){ return prof ? b - start : b; };
    var all = [{ n: 0, b: start, v: val(start), r: null }].concat(hist.map(function(r, i){
      return { n: r.seq || (i + 1), b: r.balance, v: val(r.balance), r: r }; }));
    var win = +$('trendWin').value || 0, cur = (win && all.length > win) ? all.slice(all.length - win) : all;
    var showPast = $('trendPast').checked && C.past;
    $('lgPast').style.display = (showPast && pastRuns.length) ? '' : 'none';
    $('lgStart').style.display = C.startLine ? '' : 'none';
    var x0 = cur[0].n, x1 = Math.max(cur[cur.length - 1].n, x0 + 1);
    var past = showPast ? pastRuns.slice(-Math.max(0, C.pastN)).map(function(p){
      var pts = [{ n: 0, v: prof ? 0 : p.start }].concat(p.bals.map(function(b, i){ return { n: i + 1, v: prof ? b - p.start : b }; }));
      return pts.filter(function(q){ return q.n >= x0 && (win ? q.n <= x1 : true); });
    }).filter(function(p){ return p.length > 1; }) : [];
    if (!win) past.forEach(function(p){ x1 = Math.max(x1, p[p.length - 1].n); });
    var rg = yRange(val(start), [cur].concat(past));
    var F = chartFrame(svg, rg[0], rg[1], x0, x1), g = F.g, step = C.lineStyle === 'step';
    var lineCol = col(C.line, '--accent');
    if (C.startLine) g.push('<line x1="' + F.L + '" x2="' + (F.W - F.R) + '" y1="' + F.Y(val(start)).toFixed(1) + '" y2="' + F.Y(val(start)).toFixed(1) +
      '" stroke="' + col(C.startColor, '--dim') + '" stroke-width="1"' + (DASH[C.startDash] ? ' stroke-dasharray="' + DASH[C.startDash] + '"' : '') + '/>');
    past.forEach(function(p){
      g.push('<path d="' + seriesPath(F, thin(p, F.pw * 2), step) + '" fill="none" stroke="' + col(C.pastColor, '--line2') +
        '" stroke-width="' + (+C.pastW || 1.5) + '" stroke-linejoin="round" opacity="' + Math.max(0.05, Math.min(1, (+C.pastOp || 75) / 100)) + '"/>');
    });
    var tc = thin(cur, F.pw * 2), d = seriesPath(F, tc, step);
    if (C.area && cur.length > 1) {
      var yb = F.Y(Math.max(F.lo, Math.min(F.hi, val(start)))).toFixed(1);
      g.push('<path d="' + d + 'L' + F.X(tc[tc.length - 1].n).toFixed(1) + ' ' + yb + 'L' + F.X(tc[0].n).toFixed(1) + ' ' + yb +
        'Z" fill="' + lineCol + '" opacity="' + Math.max(0.02, Math.min(1, (+C.areaOp || 15) / 100)) + '" stroke="none"/>');
    }
    g.push('<path d="' + d + '" fill="none" stroke="' + lineCol + '" stroke-width="' + Math.max(0.5, Math.min(8, +C.lineW || 2)) + '" stroke-linejoin="round"/>');
    var showDots = C.dots === 'always' || (C.dots === 'auto' && cur.length - 1 <= Math.max(1, C.dotMax|0));
    if (showDots) cur.forEach(function(q){
      if (!q.r) return;
      g.push('<circle cx="' + F.X(q.n).toFixed(1) + '" cy="' + F.Y(q.v).toFixed(1) + '" r="' + Math.max(0.5, Math.min(10, +C.dotR || 3.5)) + '" fill="' +
        (q.r.win ? col(C.winColor, '--win') : col(C.lossColor, '--lose')) + '"' + (C.dotRing ? ' stroke="var(--panel)" stroke-width="1.5"' : '') + '/>');
    });
    if (cur.length < 2) g.push('<text x="' + (F.L + F.pw / 2) + '" y="' + (F.T + F.ph / 2) + '" text-anchor="middle">No bets yet</text>');
    g.push('<line id="trendX" x1="0" x2="0" y1="' + F.T + '" y2="' + (F.T + F.ph) + '" stroke="var(--dim)" stroke-width="1" style="display:none"/>');
    g.push('<circle id="trendDot" r="5.5" fill="none" stroke="var(--ink)" stroke-width="2" style="display:none"/>');
    svg.innerHTML = g.join('');
    $('lgCur').style.borderColor = lineCol;
    $('lgPastI').style.borderColor = col(C.pastColor, '--line2');
    $('lgStartI').style.borderTop = '1px ' + (C.startDash === 'solid' ? 'solid' : C.startDash) + ' ' + col(C.startColor, '--dim');
    trendPts = cur; trendGeo = F;
    $('trendNote').textContent = (C.tip ? 'Tap or hover the chart to read any bet.' : 'Read-outs are off in Chart options.') +
      (showDots ? ' Dots are wins and losses.' : C.dots === 'never' ? '' : ' Dots appear when ' + (C.dotMax|0) + ' or fewer bets are in view.') +
      (past.length ? ' Faint lines are your last ' + past.length + ' session' + (past.length === 1 ? '' : 's') + ', lined up by bet number.' : '');
  }
  function trendPoint(ev){
    if (!trendGeo || trendPts.length < 2 || !SET.chart.tip) return;
    var box = $('trendSvg').getBoundingClientRect(), sx = (box.width || trendGeo.W) / trendGeo.W;
    var cx = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - box.left) / sx;
    var n = trendGeo.x0 + (cx - trendGeo.L) / trendGeo.pw * (trendGeo.x1 - trendGeo.x0);
    var best = trendPts[0];   // nearest bet by number (points are sorted)
    var a = 0, b = trendPts.length - 1;
    while (b - a > 1) { var m = (a + b) >> 1; if (trendPts[m].n < n) a = m; else b = m; }
    best = Math.abs(trendPts[a].n - n) <= Math.abs(trendPts[b].n - n) ? trendPts[a] : trendPts[b];
    var px = trendGeo.X(best.n), py = trendGeo.Y(best.v);
    var xl = $('trendX'), dt = $('trendDot');
    xl.setAttribute('x1', px); xl.setAttribute('x2', px); xl.style.display = '';
    dt.setAttribute('cx', px); dt.setAttribute('cy', py); dt.style.display = '';
    var r = best.r, tip = $('trendTip');
    tip.innerHTML = r
      ? 'Bet #' + (r.seq || r.n) + ' &middot; <span class="' + (r.win ? 'w' : 'l') + '">' + (r.win ? 'Win' : 'Loss') + ' ' +
        (r.profit >= 0 ? '+' : '') + fmt(r.profit) + '</span><br>Balance ' + fmt(r.balance) +
        '<br>Bet ' + fmt(r.bet) + ' at ' + r.chance.toFixed(2) + '% &middot; roll ' + r.roll.toFixed(2)
      : 'Start &middot; balance ' + fmt(best.b);
    tip.style.display = 'block';
    var wpx = box.width || trendGeo.W, left = px * sx + 12;
    if (left + tip.offsetWidth > wpx) left = px * sx - tip.offsetWidth - 12;
    tip.style.left = Math.max(0, left) + 'px'; tip.style.top = Math.max(0, py - 10) + 'px';
  }
  function trendHide(){ $('trendTip').style.display = 'none';
    if ($('trendX')) $('trendX').style.display = 'none'; if ($('trendDot')) $('trendDot').style.display = 'none'; }
  $('trend').addEventListener('pointermove', trendPoint);
  $('trend').addEventListener('pointerdown', trendPoint);
  $('trend').addEventListener('pointerleave', trendHide);
  $('trendWin').onchange = $('trendPast').onchange = drawTrend;
  window.addEventListener('resize', queueTrend);

  // The provider's order: the next server seed is generated and its hash shown first; you then
  // pick a client seed; rotating reveals the old server seed and the locked-in next one goes live.
  function lossesFor(ss, cs, n){   // how many of the first n bets lose at the current chance/direction
    var ch = E.clampChance(+$('chance').value||33), dir = $('dir').value, t = E.targetFor(ch, dir), L = 0;
    for (var i=0;i<n;i++){ var r = E.diceRoll(ss, cs, i).roll; if (dir==='under' ? !(r < t) : !(r > t)) L++; }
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
    pairs.push({ n: pairs.length + 1, client: seeds.clientSeed, bets: seeds.nonce, seed: revealed,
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
    seeds.serverSeed = live; seeds.serverHash = nextSeed.hash; seeds.clientSeed = newCS; seeds.nonce = 0;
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
    if (mode === 'bets'   && seeds.nonce >= n) doRotate(true);
    if (mode === 'profit' && S.net >= n * (S.rotations + 1)) doRotate(true);
    if (mode === 'loss'   && -S.net >= n * (S.rotations + 1)) doRotate(true);
  }
  function one(){
    if (S.stopped) return false;
    var csUsed = seeds.clientSeed;
    var r = E.playBet(S, seeds);
    if (!r) { finish(); return false; }
    r.clientSeed = csUsed; r.seq = ++runSeq;
    addRow(r); showRoll(r); checkRotate(); stats();
    if (S.stopped) return finish();
    return true;
  }
  function finish(){
    var canRebase = $('rebase').checked && S.stopReason === 'Stop on profit reached' && S.balance > 0;
    if (canRebase) {
      RUN.hits++; RUN.wagered += S.wagered; RUN.bets += S.bets; RUN.net += S.net;
      $('bal').value = r8s(S.balance);
      applySizing();
      var keep = S.history, rot = S.rotations;
      S = E.newSession(cfg());
      S.history = keep; S.rotations = rot;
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
  function stop(){ if (timer) { clearInterval(timer); timer = null; }
    $('auto').textContent = 'Start autoplay'; $('auto').classList.add('primary'); }

  $('bet1').onclick = function(){ one(); };
  $('auto').onclick = function(){
    if (timer) { stop(); return; }
    if (S.stopped) newSession();
    $('auto').textContent = 'Stop autoplay'; $('auto').classList.remove('primary');
    timer = setInterval(function(){
      var n = Math.max(1, +$('burst').value||1);
      for (var i=0;i<n;i++) if (!one()) return;
    }, Math.max(0, +$('speed').value||0));
  };
  $('turbo').onclick = function(){ stop(); for (var i=0;i<1000;i++) if (!one()) break; };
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
    $('sl').value = Math.max(0, (p/100*(+$('bal').value||0) - biggestBet())).toFixed(8).replace(/0+$/,'').replace(/\.$/,'');
    refresh(); if (S && S.bets===0) newSession();
  };
  $('addCond').onclick = function(){ conds.push({trigger:'every',n:1,on:'losses',action:'increaseBet',value:50,enabled:true}); markCondScale(); drawConds(); refresh(); };
  $('clearCond').onclick = function(){ conds = []; drawConds(); refresh(); };
  $('capRule').onclick = function(){ conds.push({trigger:'betAbove',value:+(biggestBet()*2).toFixed(8),action:'resetBet',enabled:true}); markCondScale(); drawConds(); refresh(); };

  // ---- Strategies: the built-in presets plus any you save. Deleting hides a built-in (you can
  // restore it in Settings > Strategies) or removes a saved one for good. ----
  var STRATS = (function(){
    var o = STORE.get('diceLab.strategies.v1') || {};
    return { user: Array.isArray(o.user) ? o.user.map(normStrategy).filter(Boolean) : [],
             hidden: Array.isArray(o.hidden) ? o.hidden.filter(function(n){ return typeof n === 'string' && E.PRESETS[n]; }) : [] };
  })();
  function saveStrats(){ STORE.set('diceLab.strategies.v1', STRATS); }
  function cleanConds(list){
    var trigOk = E.TRIGGERS.map(function(t){return t[0];}), actOk = E.ACTIONS.map(function(a){return a[0];});
    var out = [];
    (list || []).forEach(function(c){
      if (!c || trigOk.indexOf(c.trigger) < 0 || actOk.indexOf(c.action) < 0) return;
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
      maxb: Math.max(0, Math.floor(num(o.maxb))), cap: Math.max(0, num(o.cap)), anyWin: !!o.anyWin };
  }
  function builtinStrategy(name){
    var p = E.PRESETS[name]; if (!p) return null;
    return { key: name, name: name, builtin: true, chance: p.chance, dir: p.dir || null,
             conditions: p.conditions, sizing: p.sizing || null, refBal: 1, refBase: 1 };
  }
  function currentStrategy(name){   // the setup on screen, in the saved-strategy format
    var bal = +$('bal').value||0, base = +$('base').value||0;
    return { key: 'current', name: name || 'Current setup', chance: E.clampChance(+$('chance').value||33), dir: $('dir').value,
      conditions: cleanConds(conds), refBal: bal > 0 ? bal : 1, refBase: base > 0 ? base : 1,
      sizing: { mode: $('sizeMode').value, val: +$('sizeVal').value||0, spMult: +$('spMult').value||0,
                slPct: +$('slPct').value||0, rebase: $('rebase').checked },
      base: base, sp: +$('sp').value||0, sl: +$('sl').value||0, maxb: +$('maxb').value||0,
      cap: +$('cap').value||0, anyWin: $('anyWin').checked };
  }
  function visibleBuiltins(){ return Object.keys(E.PRESETS).filter(function(n){ return STRATS.hidden.indexOf(n) < 0; }); }
  function stratFromKey(key){
    if (!key) return null;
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
    $('chance').value = st.chance; $('chSlider').value = Math.round(st.chance*100);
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
      $('cap').value = r8s(st.cap || 0);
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
    var st = normStrategy(currentStrategy(name));
    if (same) { st.id = same.id; STRATS.user = STRATS.user.map(function(u){ return u.id === same.id ? st : u; }); }
    else STRATS.user.push(st);
    saveStrats(); this._replace = null; this.textContent = 'Save';
    $('saveAs').classList.remove('show');
    drawStratList('user:' + st.id);
    msg('good', (same ? 'Replaced' : 'Saved') + ' "' + name + '" with ' + st.conditions.length + ' condition' + (st.conditions.length === 1 ? '' : 's') + '.' +
      (STORE.ok ? '' : ' This page cannot keep it after you close it, so use Settings > Backup to copy it out.'));
  };
  ['sizeMode','sizeVal','spMult','slPct'].forEach(function(id){
    $(id).oninput = $(id).onchange = function(){ applySizing(); if (S && S.bets === 0) newSession(); };
  });
  ['base','bal','chance','sp','sl','maxb','cap','dir','anyWin'].forEach(function(id){
    $(id).onchange = function(){
      if (id === 'bal') setStart(+this.value||0);
      var B = +$('bal').value||0;
      if (id === 'sp' && B > 0) spRel = (+this.value||0) / B;
      if (id === 'sl' && B > 0) slRel = (+this.value||0) / B;
      if (id==='chance') $('chSlider').value = Math.round(E.clampChance(+this.value)*100);
      refresh(); if (S && S.bets === 0) newSession();
    };
  });
  $('chSlider').oninput = function(){ $('chance').value = (this.value/100).toFixed(2); refresh(); if (S && S.bets===0) newSession(); };
  $('csNextGen').onclick = function(){ $('csNext').value = newClientSeed(); };
  $('csvBtn').onclick = function(){
    var rows = [['bet','nonce','client_seed','bet_amount','win_chance','direction','target','roll','win','profit','balance']];
    S.history.forEach(function(r){ rows.push([r.seq||r.n,r.nonce,r.clientSeed||seeds.clientSeed,r.bet,r.chance,r.dir,r.target,r.roll,r.win?1:0,r.profit,r.balance]); });
    var text = rows.map(function(r){ return r.join(','); }).join('\n');
    var done = function(){ var b=$('csvBtn'); b.textContent='Copied '+S.history.length+' rows';
      setTimeout(function(){ b.textContent='Copy history as CSV'; },1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done,done);
    else { var t=document.createElement('textarea'); t.value=text; document.body.appendChild(t); t.select();
           document.execCommand('copy'); document.body.removeChild(t); done(); }
  };
  [].forEach.call(document.querySelectorAll('.tabs button'), function(b){
    b.onclick = function(){
      [].forEach.call(document.querySelectorAll('.tabs button'), function(x){ x.classList.remove('on'); });
      b.classList.add('on');
      ['hist','lab','verify','real','export'].forEach(function(t){ $('tab-'+t).style.display = b.dataset.tab===t ? '' : 'none'; });
    };
  });
  $('vFill').onclick = function(){
    if (prevSeed) { $('vSS').value = prevSeed; $('vCS').value = prevClient; $('vN').value = Math.max(0, pairs[pairs.length-1].bets-1); }
    else { $('vSS').value = seeds.serverSeed; $('vCS').value = seeds.clientSeed; $('vN').value = Math.max(0, seeds.nonce-1); }
  };
  $('vBtn').onclick = function(){
    var ss = $('vSS').value, cs = $('vCS').value, n = +$('vN').value||0;
    if (!ss) { $('vOut').className='banner show bad'; $('vOut').textContent='Enter a server seed.'; return; }
    var r = E.diceRoll(ss, cs, n);
    $('vOut').className = 'banner show good';
    $('vOut').innerHTML = 'Roll <strong>'+r.roll.toFixed(2)+'</strong> &nbsp; float '+r.float.toFixed(12)+
      '<br>HMAC = <code>'+E.hmacSha256Hex(ss, cs+':'+n+':0').slice(0,40)+'\u2026</code>'+
      '<br>SHA-256(server seed) = <code>'+E.sha256Hex(ss).slice(0,40)+'\u2026</code>';
  };
  $('vSeq').onclick = function(){
    var ss = $('vSS').value || seeds.serverSeed, cs = $('vCS').value || seeds.clientSeed, n = +$('vN').value||0;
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
      ? '<strong>'+bad+' of '+(ok+bad)+' differ.</strong> Either the seed/client seed is not the one those bets used, or this engine diverges from the provider. Send me the mismatching rows.'
      : '<strong>All '+ok+' rolls reproduced exactly.</strong> The byte generator, float conversion and dice formula in this engine match the provider for your account.';
    var h = E.sha256Hex(ss);
    $('rOut').innerHTML += '<br>SHA-256 of that server seed = <code>'+h+'</code><br>It must equal the hash the provider showed you before those bets.';
  };


  var PROVIDER_TRIG = { every:'Every', everyStreak:'Every streak of', firstStreak:'First streak of',
    streakGreater:'Streak greater than', streakLower:'Streak lower than',
    betAbove:'Bet amount above', betBelow:'Bet amount below',
    chanceAbove:'Win chance above', chanceBelow:'Win chance below',
    profitAbove:'Greater than', profitBelow:'Less than',
    balanceAbove:'Balance above', balanceBelow:'Balance below' };
  var PROVIDER_ACT = { resetBet:'Reset amount', increaseBet:'Increase amount', decreaseBet:'Decrease amount',
    addUnits:'Increase amount by base units', subUnits:'Decrease amount by base units', setBet:'Set amount to',
    resetChance:'Reset win chance', increaseChance:'Increase win chance', decreaseChance:'Decrease win chance',
    addChance:'Add win chance points', subChance:'Deduct win chance points', setChance:'Set win chance to',
    switch:'Switch over/under', stop:'Stop autoplay' };
  function condLine(c){
    var t = PROVIDER_TRIG[c.trigger] || c.trigger, a = PROVIDER_ACT[c.action] || c.action, on, val = '';
    if (['betAbove','betBelow','chanceAbove','chanceBelow','profitAbove','profitBelow'].indexOf(c.trigger) >= 0) {
      on = 'On ' + t + ' ' + fmt(c.value) + (c.trigger.indexOf('profit') === 0 ? ' Net Gain' : '');
      if (c.trigger === 'profitBelow' && c.value < 0) {
        var bal0 = +$('bal').value||0;
        on += '\n         [if your editor will not take a negative Net Gain, use instead:' +
              ' On Balance below ' + fmt(bal0 + c.value) + ']';
      }
    } else {
      var word = c.on === 'bets' ? 'Bets' : c.on === 'wins' ? 'Wins' : 'Losses';
      on = 'On ' + t + ' ' + (c.n || 1) + ' ' + word;
    }
    var amt = (c.amount !== undefined && c.amount !== null) ? c.amount : c.value;
    if (['increaseBet','decreaseBet','increaseChance','decreaseChance'].indexOf(c.action) >= 0) val = '  ' + amt + '.00 %';
    else if (['addUnits','subUnits','addChance','subChance','setBet','setChance'].indexOf(c.action) >= 0) val = '  ' + fmt(amt);
    return { on: on, act: a + val };
  }
  function stratName(){ var el = $('preset'), o = el.options[el.selectedIndex]; return o && o.value ? o.textContent : ''; }
  function buildSteps(){
    var ch = E.clampChance(+$('chance').value||33), dir = $('dir').value;
    var L = [];
    L.push('PROVIDER DICE \u2014 STRATEGY ENTRY SHEET');
    L.push('Strategy: ' + (stratName() || '(your own conditions)'));
    L.push('');
    L.push('1. GAME SETTINGS (set these before opening the strategy editor)');
    L.push('   Multiplier   ' + E.multiplierFor(ch).toFixed(4));
    L.push('   ' + (dir === 'under' ? 'Roll Under' : 'Roll Over') + '    ' + E.targetFor(ch, dir).toFixed(2));
    L.push('   Win Chance   ' + ch.toFixed(4) + ' %');
    L.push('');
    L.push('2. BET AMOUNT');
    var mode = $('sizeMode').value, bal = +$('bal').value||0, sv = +$('sizeVal').value||0;
    if (mode === 'div') L.push('   Balance \u00f7 ' + sv + '  =  ' + fmt(+$('base').value) + '   (recompute this each time your balance changes)');
    else if (mode === 'pct') L.push('   ' + sv + '% of balance  =  ' + fmt(+$('base').value));
    else L.push('   ' + fmt(+$('base').value));
    L.push('   Number of Games   ' + (+$('maxb').value || 0));
    L.push('');
    L.push('3. CONDITIONS \u2014 add in this exact order (The provider runs them top to bottom)');
    var active = conds.filter(function(c){ return c.enabled !== false; });
    if (!active.length) L.push('   (none \u2014 flat betting)');
    active.forEach(function(c, i){
      var x = condLine(c);
      L.push('   Condition ' + (i+1));
      L.push('      ' + x.on);
      L.push('      ' + x.act);
    });
    var spv = +$('sp').value||0, slv = +$('sl').value||0;
    if (spv > 0 || slv > 0) {
      L.push('');
      L.push('4. STOP CONDITIONS \u2014 add as further condition blocks');
      if (spv > 0) { L.push('   Condition ' + (active.length+1));
        L.push('      On Greater than ' + fmt(spv) + ' Net Gain'); L.push('      Stop autoplay'); }
      if (slv > 0) { L.push('   Condition ' + (active.length + (spv>0?2:1)));
        L.push('      On Less than -' + fmt(slv) + ' Net Gain'); L.push('      Stop autoplay'); }
    }
    if ($('rebase').checked) {
      L.push('');
      L.push('NOTE: re-basing is on. Each time the profit stop fires, read your new balance,');
      L.push('recompute the bet amount from it, and update the stop-profit value before restarting.');
    }
    return L.join('\n');
  }
  $('expSteps').onclick = function(){ $('expOut').value = buildSteps(); };
  $('expJson').onclick = function(){
    $('expOut').value = JSON.stringify({
      preset: stratName(),
      winChance: +$('chance').value, direction: $('dir').value,
      multiplier: E.multiplierFor(+$('chance').value||33),
      target: E.targetFor(E.clampChance(+$('chance').value||33), $('dir').value),
      sizing: { mode: $('sizeMode').value, value: +$('sizeVal').value,
                baseBet: +$('base').value, stopProfitMultiple: +$('spMult').value,
                stopLossPercentOfBalance: +$('slPct').value, rebase: $('rebase').checked },
      stopProfit: +$('sp').value, stopLoss: +$('sl').value,
      numberOfGames: +$('maxb').value, maxBetCap: +$('cap').value,
      conditions: conds.filter(function(c){ return c.enabled !== false; })
    }, null, 2);
  };
  $('expCopy').onclick = function(){
    if (!$('expOut').value) $('expOut').value = buildSteps();
    var t = $('expOut'); t.select();
    var done = function(){ $('expCopy').textContent = 'Copied'; setTimeout(function(){ $('expCopy').textContent = 'Copy'; }, 1500); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t.value).then(done, done);
    else { document.execCommand('copy'); done(); }
  };


  $('expImport').onclick = function(){
    var raw = $('expOut').value.trim();
    if (!raw) { $('impMsg').className='banner show bad'; $('impMsg').textContent='Paste a strategy JSON into the box first.'; return; }
    var o;
    try { o = JSON.parse(raw); }
    catch (e) { $('impMsg').className='banner show bad'; $('impMsg').textContent='Not valid JSON: '+e.message; return; }
    if (!o || !Array.isArray(o.conditions)) { $('impMsg').className='banner show bad';
      $('impMsg').textContent='JSON needs a "conditions" array.'; return; }
    var trigOk = E.TRIGGERS.map(function(t){return t[0];}), actOk = E.ACTIONS.map(function(a){return a[0];});
    var clean = [], skipped = 0;
    o.conditions.forEach(function(c){
      if (!c || trigOk.indexOf(c.trigger) < 0 || actOk.indexOf(c.action) < 0) { skipped++; return; }
      clean.push({ trigger:c.trigger, n:Math.max(1, Math.floor(+c.n||1)),
        on:['bets','wins','losses'].indexOf(c.on)>=0 ? c.on : 'bets',
        action:c.action, value:+c.value||0,
        amount:(c.amount!==undefined&&c.amount!==null)?+c.amount:undefined,
        enabled:c.enabled !== false });
    });
    if (o.winChance) { $('chance').value = E.clampChance(+o.winChance); $('chSlider').value = Math.round(E.clampChance(+o.winChance)*100); }
    if (o.direction === 'under' || o.direction === 'over') $('dir').value = o.direction;
    if (o.sizing) {
      if (['fixed','div','pct'].indexOf(o.sizing.mode) >= 0) $('sizeMode').value = o.sizing.mode;
      if (o.sizing.value != null) $('sizeVal').value = +o.sizing.value||0;
      if (o.sizing.baseBet != null && o.sizing.mode === 'fixed') $('base').value = +o.sizing.baseBet||0;
      if (o.sizing.stopProfitMultiple != null) $('spMult').value = +o.sizing.stopProfitMultiple||0;
      if (o.sizing.stopLossPercentOfBalance != null) $('slPct').value = +o.sizing.stopLossPercentOfBalance||0;
      $('rebase').checked = !!o.sizing.rebase;
    }
    if (o.numberOfGames != null) $('maxb').value = +o.numberOfGames||0;
    if (o.maxBetCap != null) $('cap').value = +o.maxBetCap||0;
    conds = clean; $('preset').value = ''; $('stratDel').disabled = true;
    markCondScale();
    drawConds(); applySizing(); refresh();
    if (o.sizing && o.sizing.mode === 'fixed') { if (o.stopProfit != null) $('sp').value = +o.stopProfit||0;
      if (o.stopLoss != null) $('sl').value = +o.stopLoss||0; }
    stop(); RUN = {hits:0,wagered:0,bets:0,net:0,start:null}; newSession();
    $('impMsg').className = 'banner show ' + (skipped ? 'bad' : 'good');
    $('impMsg').textContent = 'Loaded ' + clean.length + ' condition' + (clean.length===1?'':'s') +
      ', win chance ' + (+$('chance').value).toFixed(2) + '%, bet ' + fmt(+$('base').value) +
      (skipped ? '. Skipped ' + skipped + ' with an unrecognised trigger or action.' : '. Session reset.');
  };


  // Conditions cannot read the balance, but balance = starting balance + net profit.
  // A ladder of profit thresholds that Set amount therefore tracks a fixed fraction of balance.

  // Var of one bet of size b at multiplier M is b^2 (0.99M - 0.98), so holding risk constant
  // across multipliers needs the divisor to scale as sqrt(0.99M - 0.98).
  $('parityBtn').onclick = function(){
    var ch = E.clampChance(+$('chance').value||33);
    var M = E.multiplierFor(ch), M0 = E.multiplierFor(49.5);
    var anchor = Math.max(1, +$('parityAnchor').value||312);
    var D = Math.round(anchor * Math.sqrt((0.99*M - 0.98)/(0.99*M0 - 0.98)));
    $('sizeMode').value = 'div'; $('sizeVal').value = D;
    applySizing(); refresh(); if (S && S.bets === 0) newSession();
    $('sizeHint').innerHTML = 'Risk-parity divisor <strong>' + D + '</strong> at ' + ch.toFixed(2) +
      '% (' + M.toFixed(4) + '&times;). This keeps per-bet risk the same as divisor ' + anchor +
      ' would at 2.0000&times;, so changing the win chance no longer silently changes how much you are risking.';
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
    S = null; pastRuns = [];
    $('base').value = '0';
    $('startBal').value = '';
    $('restoreOnReset').checked = true;
    var ch0 = E.clampChance(+SET.launchChance || 33);
    $('chance').value = ch0; $('chSlider').value = Math.round(ch0 * 100); $('dir').value = SET.launchDir === 'over' ? 'over' : 'under';
    $('sizeMode').value = 'fixed'; $('sizeVal').value = '0';
    $('spMult').value = '0'; $('slPct').value = '0'; $('rebase').checked = false;
    $('sp').value = '0'; $('sl').value = '0'; $('maxb').value = '0'; $('cap').value = '0';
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

  $('buildLadder').onclick = function(){
    var B0 = +$('bal').value||0, f = 0, mode = $('sizeMode').value, sv = +$('sizeVal').value||0;
    if (mode === 'div' && sv > 0) f = 1/sv;
    else if (mode === 'pct' && sv > 0) f = sv/100;
    else f = (+$('base').value||0) / (B0||1);
    var ratio = Math.max(1.05, +$('ladRatio').value||1.25);
    var parts = String($('ladSteps').value||'8/6').split('/');
    var up = Math.max(0, Math.min(20, parseInt(parts[0],10)||8));
    var dn = Math.max(0, Math.min(20, parseInt(parts[1],10)||6));
    if (!B0 || !f) { $('sizeHint').textContent = 'Set a balance and a sizing fraction first.'; return; }
    var alpha = Math.max(0, +$('ladAlpha').value||1), asym = $('ladAsym').value === '1';
    var wager = function(bal){
      var a = (asym && bal < B0) ? 1 : alpha;
      return f * B0 * Math.pow(bal/B0, a);
    };
    var out = [{ trigger:'every', n:1, on:'bets', action:'resetBet', enabled:true }];
    for (var k = 1; k <= dn; k++) {
      var bal = B0 * Math.pow(ratio, -k);
      out.push({ trigger:'profitBelow', value:+(bal - B0).toFixed(8), action:'setBet',
                 amount:+wager(bal).toFixed(8), enabled:true });
    }
    for (var j2 = 1; j2 <= up; j2++) {
      var b2 = B0 * Math.pow(ratio, j2);
      out.push({ trigger:'profitAbove', value:+(b2 - B0).toFixed(8), action:'setBet',
                 amount:+wager(b2).toFixed(8), enabled:true });
    }
    conds = out;
    markCondScale();
    drawConds(); applySizing(); refresh(); stop(); newSession();
    var lo = B0*Math.pow(ratio,-dn), hi = B0*Math.pow(ratio,up);
    $('sizeHint').innerHTML = 'Built <strong>' + out.length + ' conditions</strong> tracking ' +
      (100*f).toFixed(3) + '% of balance across ' + fmt(lo) + ' to ' + fmt(hi) +
      '. Order matters: the anchor is first, then thresholds outward, so the furthest one you have crossed wins.' +
      (alpha !== 1 ? ' Pressing at \u03b1=' + alpha + (asym ? ', only above the starting balance.' : ' in both directions.') : '');
  };

  $('labRun').onclick = function(){
    var N = Math.max(100, Math.min(50000, +$('labN').value||4000));
    var B = Math.max(10, Math.min(5000, +$('labB').value||300));
    $('labMsg').className='banner show info'; $('labMsg').textContent='Running '+N.toLocaleString()+' sessions per strategy\u2026';
    $('lab').innerHTML = '';
    setTimeout(function(){
      var base = cfg(), list = [];
      visibleBuiltins().forEach(function(n){
        var p = E.PRESETS[n], c = JSON.parse(JSON.stringify(p.conditions));
        c.forEach(function(x){ if (x.trigger==='betAbove' && x.value===0) x.value = base.base*8; });
        list.push([n, p.chance, c]);
      });
      STRATS.user.forEach(function(u){
        var c = JSON.parse(JSON.stringify(u.conditions));
        if (u.preset) c.forEach(function(x){ if (x.trigger==='betAbove' && x.value===0) x.value = base.base*8; });
        list.push([u.name, u.chance, c]);
      });
      list.push(['\u25b6 Your current conditions', base.chance, JSON.parse(JSON.stringify(conds))]);
      var rows = list.map(function(item){
        var cc = Object.assign({}, base, {chance:item[1], conditions:item[2], maxBets:B});
        var r = E.simulate(cc, N, B, 7);
        // analytic expected edge over the same condition set
        var st=99991, rnd=function(){st^=st<<13;st>>>=0;st^=st>>17;st^=st<<5;st>>>=0;return st/4294967296;};
        var ev=0, wag=0, probe=Math.min(N, 600);
        for (var k=0;k<probe;k++){
          var s=E.newSession(cc), g=0;
          while(!s.stopped && g++<B){
            if (s.bet > s.balance+1e-9) break;
            var p=E.winOutcomes(s.chance)/10001, m=E.multiplierFor(s.chance);
            ev += s.bet*(m*p-1); wag += s.bet; E.settle(s, rnd()<p, null);
          }
        }
        var wps = r.wagered/r.sessions, bps = Math.max(1, r.bets/r.sessions), ex = wag? -ev/wag : 0.0101;
        return { name:item[0], exp:ex, r:r, lossSession: wps*ex, lossBet: wps*ex/bps };
      });
      $('lab').innerHTML = rows.map(function(x){
        var r = x.r, up = 100*r.up/r.sessions;
        return '<tr><td'+(x.name[0]==='\u25b6'?' class="gd"':'')+'>'+esc(x.name)+'</td>'+
          '<td>'+(100*x.exp).toFixed(2)+'%</td>'+
          '<td class="'+(r.edge>0?'l':'w')+'">'+(100*r.edge).toFixed(2)+'%</td>'+
          '<td>'+up.toFixed(1)+'%</td>'+
          '<td class="'+(r.median>=0?'w':'l')+'">'+fmt(r.median)+'</td>'+
          '<td class="l">'+fmt(r.p05)+'</td><td class="w">'+fmt(r.p95)+'</td>'+
          '<td class="l">'+fmt(-r.worst)+'</td>'+
          '<td>'+fmt(r.wagered/r.sessions)+'</td>'+
          '<td class="mut">'+Math.round(r.bets/r.sessions)+'</td>'+
          '<td class="l">'+fmt(x.lossSession)+'</td><td class="l">'+fmt(x.lossBet)+'</td></tr>';
      }).join('');
      var bySess = rows.slice().sort(function(a,b){ return a.lossSession - b.lossSession; })[0];
      var byBet  = rows.slice().sort(function(a,b){ return a.lossBet - b.lossBet; })[0];
      var strip = function(n){ return n.replace('\u25b6 ',''); };
      $('labMsg').className='banner show info';
      $('labMsg').innerHTML = 'Cheapest <em>per session</em>: <strong>'+esc(strip(bySess.name))+'</strong> ('+fmt(bySess.lossSession)+
        ' expected loss) \u2014 but that mostly means its sessions end soonest, and you would just start another.<br>'+
        'Cheapest <em>per bet</em>: <strong>'+esc(strip(byBet.name))+'</strong> ('+fmt(byBet.lossBet)+
        ' per bet) \u2014 the fairer comparison if you keep playing.<br>'+
        'Realised edge differs from expected where a ladder\u2019s wagering is heavy-tailed, so a few rare long streaks dominate the total.';
    }, 30);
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
    var cap = st.builtin ? 0 : (+st.cap || 0);
    if (mode !== 'fixed' && bal > 0 && base > 0) {
      list.forEach(function(c){
        var k = snapKind(c);
        if (k.value) { var rv = (+c.value||0) / ((k.value === 'bal' ? st.refBal : st.refBase) || 1);
          c.value = +(rv * (k.value === 'bal' ? bal : base)).toFixed(8); }
        if (k.amount) c.amount = +(((+c.amount||0) / (st.refBase || 1)) * base).toFixed(8);
      });
      if (cap && Math.abs(base / st.refBase - 1) > 1e-12) cap = +r8s(cap * (base / st.refBase));
    }
    var sp = 0, sl = 0;
    if (sz.spMult > 0) sp = +r8s(base * sz.spMult);
    else if (spOv !== null && spOv !== undefined && spOv !== '') sp = Math.max(0, +spOv || 0);
    else if (!st.builtin && st.sp > 0) sp = mode !== 'fixed' ? +r8s((st.sp / st.refBal) * bal) : st.sp;
    if (sz.slPct > 0) sl = +r8s(Math.max(0, bal * sz.slPct / 100 - biggestBetFor(list, base, cap)));
    else if (slOv !== null && slOv !== undefined && slOv !== '') sl = Math.max(0, +slOv || 0);
    else if (!st.builtin && st.sl > 0) sl = mode !== 'fixed' ? +r8s((st.sl / st.refBal) * bal) : st.sl;
    return { mode: mode, rebase: sz.rebase !== undefined ? !!sz.rebase : !!sz.spMult,
      cfg: { base: base || 0.00000001, chance: st.chance || 33, dir: st.dir || 'under', balance: bal, conditions: list,
             stopProfit: sp, stopLoss: sl, maxBets: st.builtin ? 0 : (+st.maxb || 0), maxBetCap: cap,
             stopOnAnyWin: !st.builtin && !!st.anyWin } };
  }

  // ---- Side-by-side runs ----
  var lanes = [], laneId = 0, cmpTimer = null, cmpQueued = false, cmpGeo = null, cmpPairs = [];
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
  function laneClear(l){ l.S = null; l.recs = []; l.pts = []; l.hits = 0; l.seq = 0; l.status = ''; l.built = null; l.st = null; }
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
      var reset = function(){ laneClear(l); queueCmp(); };
      q('.ls').onchange = function(){ l.key = this.value; l.sp = ''; l.sl = ''; reset(); drawLanes(); };
      q('.lb').onchange = function(){ l.bal = this.value; reset(); drawLanes(); };
      q('.lbase').onchange = function(){ if (!this.readOnly) { l.base = this.value; reset(); } };
      q('.lsp').onchange = function(){ if (!this.readOnly) { l.sp = this.value; reset(); } };
      q('.lsl').onchange = function(){ if (!this.readOnly) { l.sl = this.value; reset(); } };
      q('.lseed').onchange = function(){ l.seed = this.value; reset(); drawLanes(); };
      q('.x').onclick = function(){ lanes.splice(lanes.indexOf(l), 1); drawLanes(); queueCmp(); };
      if (q('.lcs')) q('.lcs').onchange = function(){ if (!l.pair.used) l.pair.clientSeed = (this.value || '').trim() || newClientSeed(); this.value = l.pair.clientSeed; };
    });
    queueCmp();
  }
  function laneStart(l){
    var st = stratFromKey(l.key), bal = +l.bal || 0;
    if (!st) { l.status = 'Choose a strategy'; return false; }
    if (!(bal > 0)) { l.status = 'Enter a balance'; return false; }
    var b = stratConfig(st, bal, (l.base === '' ? null : +l.base), l.sp, l.sl);
    var pair = l.seed === 'own' ? l.pair : CMP.shared;
    pair.used = true;
    l.st = st; l.built = b; l.S = E.newSession(b.cfg); l.seeds = { serverSeed: pair.serverSeed, clientSeed: pair.clientSeed, nonce: 0 };
    l.recs = []; l.pts = [{ n: 0, b: bal }]; l.seq = 0; l.hits = 0; l.start = bal; l.status = 'Running';
    return true;
  }
  function laneBet(l){
    if (!l.S) { if (l.status && l.status !== 'Running' && l.recs.length) return false; if (!laneStart(l)) return false; drawLanesLight(); }
    if (l.S.stopped) return false;
    var mx = +$('cmpMax').value || 0;
    if (mx > 0 && l.seq >= mx) { l.S.stopped = true; l.S.stopReason = 'Max bets per row reached'; l.status = l.S.stopReason; return false; }
    var r = E.playBet(l.S, l.seeds);
    if (!r) { l.status = l.S.stopReason; return false; }
    r.seq = ++l.seq; l.recs.push(r); l.pts.push({ n: r.seq, b: r.balance });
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
    var peak = l.start, dd = 0; l.pts.forEach(function(p){ if (p.b > peak) peak = p.b; if (peak - p.b > dd) dd = peak - p.b; });
    return { bal: S1.balance, net: S1.balance - l.start, wag: c.wagered + S1.wagered, maxBet: Math.max(c.maxBet, S1.maxBet),
             wins: c.wins + S1.wins, losses: c.losses + S1.losses, dd: dd };
  }
  function drawLanesLight(){   // refresh read-only base fields after a row starts
    [].forEach.call($('lanes').querySelectorAll('.lane'), function(row){
      var l = lanes[+row.dataset.i], b = row.querySelector('.lbase');
      if (l && b && b.readOnly && l.built) b.value = r8s(l.built.cfg.base);
      if (l && row.querySelector('.lcs')) row.querySelector('.lcs').readOnly = l.pair.used;
    });
    if (CMP.shared) { $('cmpCS').readOnly = CMP.shared.used; $('cmpCSGen').disabled = CMP.shared.used; }
  }
  function cmpStep(n){
    var any = false;
    for (var k = 0; k < n; k++) { var live = false; lanes.forEach(function(l){ if (laneBet(l)) live = true; }); any = any || live; if (!live) break; }
    queueCmp(); return any;
  }
  function cmpStop(){ if (cmpTimer) { clearInterval(cmpTimer); cmpTimer = null; } $('cmpAuto').textContent = 'Start all'; $('cmpAuto').classList.add('primary'); }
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
        '<td>' + l.hits + '</td><td class="mut" style="text-align:left">' + esc(l.status || '') + '</td></tr>';
    }).join('');
    $('cmpBody').innerHTML = body || '<tr><td colspan="10" class="mut" style="text-align:center;padding:14px">Add two or more strategies</td></tr>';
    var sh = lanes.filter(function(l){ return l.seed === 'shared'; }).length;
    $('cmpSeedNote').textContent = sh > 1 ? sh + ' rows share one seed: same roll at each bet number' : lanes.length ? 'Each row has its own rolls' : '\u00a0';
    drawCmpChart();
  }
  function drawCmpChart(){
    var svg = $('cmpSvg'); if (!svg) return;
    var C = SET.chart, prof = C.yValue === 'profit', series = [], x1 = 1;
    lanes.forEach(function(l, i){
      if (!l.pts || l.pts.length < 1) return;
      var pts = l.pts.map(function(p){ return { n: p.n, v: prof ? p.b - l.start : p.b }; });
      series.push({ i: i, pts: pts, l: l }); x1 = Math.max(x1, pts[pts.length - 1].n);
    });
    var starts = series.map(function(s){ return s.pts[0].v; });
    var ref = starts.length ? starts[0] : 0, lists = series.map(function(s){ return s.pts; });
    var rg = yRange(ref, lists);
    starts.forEach(function(v){ rg[0] = Math.min(rg[0], v); rg[1] = Math.max(rg[1], v); });
    var F = chartFrame(svg, rg[0], rg[1], 0, x1), g = F.g, step = C.lineStyle === 'step';
    if (C.startLine) {
      var seen = {};
      starts.forEach(function(v){ var y = F.Y(v).toFixed(1); if (seen[y]) return; seen[y] = 1;
        g.push('<line x1="' + F.L + '" x2="' + (F.W - F.R) + '" y1="' + y + '" y2="' + y + '" stroke="' + col(C.startColor, '--dim') + '" stroke-width="1"' + (DASH[C.startDash] ? ' stroke-dasharray="' + DASH[C.startDash] + '"' : '') + '/>'); });
    }
    series.forEach(function(s){
      g.push('<path d="' + seriesPath(F, thin(s.pts, F.pw * 2), step) + '" fill="none" stroke="' + laneColor(s.i) + '" stroke-width="' + Math.max(0.5, Math.min(8, +C.lineW || 2)) + '" stroke-linejoin="round"/>');
    });
    if (!series.some(function(s){ return s.pts.length > 1; })) g.push('<text x="' + (F.L + F.pw / 2) + '" y="' + (F.T + F.ph / 2) + '" text-anchor="middle">No bets yet</text>');
    g.push('<line id="cmpX" x1="0" x2="0" y1="' + F.T + '" y2="' + (F.T + F.ph) + '" stroke="var(--dim)" stroke-width="1" style="display:none"/>');
    svg.innerHTML = g.join('');
    cmpGeo = { F: F, series: series, prof: prof };
  }
  function cmpPoint(ev){
    if (!cmpGeo || !SET.chart.tip || !cmpGeo.series.length) return;
    var F = cmpGeo.F, box = $('cmpSvg').getBoundingClientRect(), sx = (box.width || F.W) / F.W;
    var cx = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - box.left) / sx;
    var n = Math.max(0, Math.min(F.x1, Math.round(F.x0 + (cx - F.L) / F.pw * (F.x1 - F.x0))));
    var lines = cmpGeo.series.map(function(s){
      var p = null; for (var k = s.pts.length - 1; k >= 0; k--) if (s.pts[k].n <= n) { p = s.pts[k]; break; }
      var st = stratFromKey(s.l.key);
      return '<span class="swatch" style="background:' + laneColor(s.i) + '"></span>' + esc(st ? st.name : '') + ': ' + (p ? fmt(p.v) : '-') + (p && p.n < n ? ' (stopped)' : '');
    });
    var px = F.X(n), xl = $('cmpX'); xl.setAttribute('x1', px); xl.setAttribute('x2', px); xl.style.display = '';
    var tip = $('cmpTip'); tip.innerHTML = 'Bet #' + n + '<br>' + lines.join('<br>'); tip.style.display = 'block';
    var wpx = box.width || F.W, left = px * sx + 12;
    if (left + tip.offsetWidth > wpx) left = px * sx - tip.offsetWidth - 12;
    tip.style.left = Math.max(0, left) + 'px'; tip.style.top = '8px';
  }
  $('cmpChart').addEventListener('pointermove', cmpPoint);
  $('cmpChart').addEventListener('pointerdown', cmpPoint);
  $('cmpChart').addEventListener('pointerleave', function(){ $('cmpTip').style.display = 'none'; if ($('cmpX')) $('cmpX').style.display = 'none'; });
  $('laneAdd').onclick = function(){ addLane(lanes.length ? ($('preset').value || 'current') : 'current'); };
  $('cmpCS').onchange = function(){ if (!CMP.shared.used) CMP.shared.clientSeed = (this.value || '').trim() || newClientSeed(); this.value = CMP.shared.clientSeed; };
  $('cmpCSGen').onclick = function(){ if (!CMP.shared.used) { CMP.shared.clientSeed = newClientSeed(); $('cmpCS').value = CMP.shared.clientSeed; } };
  $('cmpPairs').onclick = function(){ newCmpPairs(false); };
  $('cmpBet').onclick = function(){ cmpStop(); cmpStep(1); };
  $('cmpTurbo').onclick = function(){ cmpStop(); cmpStep(Math.max(1, Math.min(1000000, +$('cmpTurboN').value || 1000))); };
  $('cmpReset').onclick = function(){ cmpStop(); lanes.forEach(laneClear); $('cmpMsg').className = 'banner show info';
    $('cmpMsg').textContent = 'Rows reset. They will replay the same seed pairs from the first roll, so you can swap a strategy and see the same dice.'; drawLanes(); };
  $('cmpAuto').onclick = function(){
    if (cmpTimer) { cmpStop(); return; }
    if (lanes.length && lanes.every(function(l){ return l.S && l.S.stopped; })) lanes.forEach(laneClear);
    $('cmpAuto').textContent = 'Stop all'; $('cmpAuto').classList.remove('primary');
    cmpTimer = setInterval(function(){ if (!cmpStep(Math.max(1, +$('burst').value || 1))) { cmpStop(); queueCmp(); } }, Math.max(0, +$('speed').value || 0));
  };

  // ---- Settings sheet ----
  var THEMES = {
    slate:    { name: 'Slate (default)', v: { bg:'#0f151b', panel:'#161e26', panel2:'#1e2832', line:'#2c3844', line2:'#43566a', ink:'#e7ecf1', dim:'#b0bccb', faint:'#8a98a8', win:'#4cd08a', lose:'#f2777c', red:'#ef5a60', accent:'#5ca8ff', gold:'#e9c66a', onwin:'#062012' } },
    classic:  { name: 'Classic casino', v: { bg:'#1a2c38', panel:'#0f212e', panel2:'#213743', line:'#2f4553', line2:'#557086', ink:'#ffffff', dim:'#b1bad3', faint:'#8a9bb0', win:'#00e701', lose:'#ff4d4d', red:'#e9113c', accent:'#1475e1', gold:'#f7c744', onwin:'#02301a' } },
    light:    { name: 'Light', v: { bg:'#eef1f4', panel:'#ffffff', panel2:'#f3f5f8', line:'#d3d9e0', line2:'#a7b2be', ink:'#16202a', dim:'#45515e', faint:'#5c6875', win:'#16824a', lose:'#c23b43', red:'#b3261e', accent:'#1f6fd1', gold:'#8a6400', onwin:'#ffffff' } },
    contrast: { name: 'High contrast', v: { bg:'#000000', panel:'#0b0b0b', panel2:'#161616', line:'#5a5a5a', line2:'#8c8c8c', ink:'#ffffff', dim:'#e2e2e2', faint:'#c4c4c4', win:'#3dff8f', lose:'#ff6b6b', red:'#ff5252', accent:'#59b3ff', gold:'#ffd84d', onwin:'#000000' } }
  };
  function applySettings(){
    var th = (THEMES[SET.theme] || THEMES.slate).v, root = document.documentElement.style;
    Object.keys(th).forEach(function(k){ root.setProperty('--' + k, th[k]); });
    if (/^#[0-9a-fA-F]{6}$/.test(SET.accent)) root.setProperty('--accent', SET.accent);
    root.setProperty('--fs', Math.max(11, Math.min(18, +SET.fontSize || 14)) + 'px');
    document.body.classList.toggle('compact', !!SET.compact);
    $('runKeys').style.display = SET.keys ? '' : 'none';
    $('turbo').textContent = 'Turbo (' + (Math.max(1, SET.turboN|0)).toLocaleString('en-US') + ' bets)';
    if (+$('trendWin').value !== +SET.chart.window) $('trendWin').value = String(SET.chart.window);
    [].forEach.call(document.querySelectorAll('.card[data-card]'), function(c){ c.classList.toggle('shut', !!SET.collapsed[c.dataset.card]); });
    if (S) queueTrend(); queueCmp();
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
      ['compact', 'Compact spacing', 'chk']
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
      ['launch', 'When the Lab opens', 'sel', [['zero', 'Start with everything at 0'], ['last', 'Bring back my last setup']]],
      ['launchChance', 'Win chance after opening or Clear all (0 is not allowed)', 'num', [0.01, 98, 0.01]],
      ['launchDir', 'Direction after opening or Clear all', 'sel', [['under', 'Roll Under'], ['over', 'Roll Over']]],
      ['speed', 'Autoplay speed (ms per bet)', 'num', [0, 5000, 10]],
      ['burst', 'Bets per tick', 'num', [1, 1000, 1]],
      ['turboN', 'Turbo button bets', 'num', [10, 1000000, 10]],
      ['histRows', 'Rows kept in the History table', 'num', [20, 5000, 10]],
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
      var note = t === 'play' ? '<p class="hint full">' + (STORE.ok ? '' : '"Bring back my last setup" needs storage, which this page does not have, so the Lab will open at 0. ') +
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
      try { o = JSON.parse($('stratBox').value || ''); } catch (e) { m.className = 'banner show bad'; m.textContent = 'That is not valid JSON.'; return; }
      var list = (Array.isArray(o) ? o : [o]).map(normStrategy).filter(Boolean), added = 0;
      list.forEach(function(st){
        var same = STRATS.user.filter(function(u){ return u.id === st.id; })[0];
        if (same && st.preset && same.preset) { STRATS.user = STRATS.user.map(function(u){ return u.id === st.id ? st : u; }); added++; return; }   // importing the same file again updates it
        if (same) st.id = st.id + '-' + Math.random().toString(36).slice(2, 6);
        STRATS.user.push(st); added++; });
      saveStrats(); drawStratList();
      $('stratSetMsg').className = 'banner show ' + (added ? 'good' : 'bad');
      $('stratSetMsg').textContent = added ? 'Added ' + added + ' strateg' + (added === 1 ? 'y' : 'ies') + '.' : 'Nothing to add. Each strategy needs a "conditions" list.';
    };
  }
  function storageLine(){
    if (STORE.where === 'browser') return 'Settings and saved strategies are kept in this browser, so they come back next time you open the Lab here.';
    if (STORE.where === 'app') return 'In the Mac app, settings and saved strategies last until you quit the app. The app keeps nothing on disk by design. Copy them out below to keep them between launches.';
    return 'This page is not allowed to keep anything after you close it, so settings and saved strategies last for this visit only. Copy them out below to keep them.';
  }
  function drawDataSettings(){
    $('st-data').innerHTML = '<div class="banner show info">' + storageLine() + '</div>' +
      '<div class="btns left" style="margin-bottom:6px"><button id="bkExp" class="primary">Copy everything out</button><button id="bkImp">Load from the box</button>' +
      '<button id="bkReset" class="danger">Reset settings to defaults</button></div>' +
      '<textarea id="bkBox" rows="8" placeholder="Your settings, saved strategies and hidden built-ins appear here as JSON. Paste a backup here and press Load from the box."></textarea>' +
      '<div class="banner" id="bkMsg" style="margin-top:6px"></div>';
    $('bkExp').onclick = function(){
      $('bkBox').value = JSON.stringify({ app: 'dicelabs', version: 1, settings: SET, strategies: STRATS.user, hidden: STRATS.hidden }, null, 2);
      $('bkBox').select();
      try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText($('bkBox').value).then(function(){
        $('bkMsg').className = 'banner show good'; $('bkMsg').textContent = 'Copied to the clipboard. It is also selected in the box.'; }, function(){
        $('bkMsg').className = 'banner show info'; $('bkMsg').textContent = 'Selected in the box. Copy it with Cmd+C or Ctrl+C.'; }); } catch (e) {}
    };
    $('bkImp').onclick = function(){
      var o, m = $('bkMsg');
      try { o = JSON.parse($('bkBox').value || ''); } catch (e) { m.className = 'banner show bad'; m.textContent = 'That is not valid JSON.'; return; }
      if (!o || (o.app !== 'dicelabs' && o.app !== 'dice-autobet-lab')) { m.className = 'banner show bad'; m.textContent = 'That does not look like a Lab backup.'; return; }
      SET = merge(DEFAULTS, o.settings || {});
      if (Array.isArray(o.strategies)) STRATS.user = o.strategies.map(normStrategy).filter(Boolean);
      if (Array.isArray(o.hidden)) STRATS.hidden = o.hidden.filter(function(n){ return typeof n === 'string' && E.PRESETS[n]; });
      saveSettings(); saveStrats(); applySettings(); drawStratList(); drawSettings();
      $('speed').value = SET.speed; $('burst').value = SET.burst;
      $('bkMsg').className = 'banner show good'; $('bkMsg').textContent = 'Loaded ' + STRATS.user.length + ' saved strateg' + (STRATS.user.length === 1 ? 'y' : 'ies') + ' and your settings.';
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
  $('burst').onchange = function(){ SET.burst = Math.max(1, +this.value || 1); saveSettings(); };
  $('trendWin').addEventListener('change', function(){ SET.chart.window = +this.value || 0; saveSettings(); });

  // Cards fold up when you tap their heading; which ones are folded is remembered with the settings
  [].forEach.call(document.querySelectorAll('.card[data-card]>h2'), function(h){
    h.onclick = function(){ var c = h.parentNode, k = c.dataset.card; SET.collapsed[k] = !c.classList.contains('shut');
      c.classList.toggle('shut', SET.collapsed[k]); saveSettings(); if (!SET.collapsed[k]) { queueTrend(); queueCmp(); } };
  });

  // Keyboard shortcuts (off in Settings > Play). Never fire while typing in a field.
  document.addEventListener('keydown', function(e){
    if (e.key === 'Escape' && $('settings').classList.contains('show')) { closeSettings(); return; }
    if (!SET.keys || e.metaKey || e.ctrlKey || e.altKey || $('settings').classList.contains('show')) return;
    var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || (e.target && e.target.isContentEditable)) return;
    var k = (e.key || '').toLowerCase(), map = { b: 'bet1', a: 'auto', t: 'turbo', r: 'reset' };
    if (map[k]) { e.preventDefault(); $(map[k]).click(); }
    else if (k === 's') { e.preventDefault(); openSettings('look'); }
  });

  // "Bring back my last setup": saved when you leave the page or close Settings
  function saveLast(){
    if (SET.launch !== 'last' || !STORE.ok) return;
    STORE.set('diceLab.last.v1', { strategy: currentStrategy('Last setup'), key: $('preset').value, bal: +$('bal').value || 0, startBal: $('startBal').value });
  }
  function restoreLast(){
    var o = STORE.get('diceLab.last.v1'); if (!o || !o.strategy) return;
    var st = normStrategy(o.strategy); if (!st) return;
    if (o.bal > 0) $('bal').value = r8s(o.bal);
    if (o.startBal) $('startBal').value = o.startBal;
    loadStrategy(st);
    if (o.key && stratFromKey(o.key)) $('preset').value = o.key;
    $('stratDel').disabled = !$('preset').value;
  }
  window.addEventListener('pagehide', saveLast);
  document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'hidden') saveLast(); });

  // Read-only hooks for the headless tests (no way to change anything through them)
  window.DiceLabDebug = Object.freeze({ cfg: function(){ return JSON.parse(JSON.stringify(cfg())); },
    stratConfig: function(key, bal, base, sp, sl){ return JSON.parse(JSON.stringify(stratConfig(stratFromKey(key), bal, base, sp, sl))); },
    lanes: function(){ return lanes.map(function(l){ return { key: l.key, seed: l.seed, seq: l.seq, hits: l.hits, status: l.status,
      recs: l.recs.map(function(r){ return { seq: r.seq, nonce: r.nonce, roll: r.roll, win: r.win, bet: r.bet, balance: r.balance }; }),
      cfg: l.built ? l.built.cfg : null, pair: l.seed === 'own' ? { hash: l.pair.hash, clientSeed: l.pair.clientSeed } : null }; }); },
    shared: function(){ return { hash: CMP.shared.hash, clientSeed: CMP.shared.clientSeed }; },
    pairs: function(){ return JSON.parse(JSON.stringify(cmpPairs)); },
    history: function(){ return S ? S.history.map(function(r){ return { n: r.n, seq: r.seq, balance: r.balance }; }) : []; },
    settings: function(){ return JSON.parse(JSON.stringify(SET)); }, storage: function(){ return STORE.where; } });
  // ---- Launch: everything starts at 0 (no strategy, no conditions, no stops) unless Settings
  // says to bring back the last setup and this page is allowed to keep it. ----
  conds = [];
  showSeeds(); $('csNext').value = newClientSeed();
  var ch0 = E.clampChance(+SET.launchChance || 33);
  $('chance').value = ch0; $('chSlider').value = Math.round(ch0 * 100); $('dir').value = SET.launchDir === 'over' ? 'over' : 'under';
  $('speed').value = SET.speed; $('burst').value = SET.burst;
  drawStratList('');
  applySettings();
  drawConds(); applySizing(); refresh(); newSession();
  if (SET.launch === 'last') restoreLast();
  newCmpPairs(true); drawLanes();
})();
