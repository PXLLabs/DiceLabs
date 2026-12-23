/* DiceLabs "Describe" tab: plain words -> on-device model -> DiceLabs' own checks -> the engine.
   The model's answer is treated as untrusted text. It is parsed by DiceNL.toStrategy, then by the same
   parseImport check as any pasted strategy, and shown with textContent only. */
(function () {
  'use strict';
  var E = DiceEngine, NL = DiceNL, INFO = DICE_MODEL_INFO, host = null, worker = null, ready = false, busy = null, seq = 0, sim = 0;
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, text, cls) { var n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; }
  function show(id, on) { $(id).classList.toggle('ds-hide', !on); }
  function say(kind, text) { $('dsModelMsg').className = 'banner show ' + kind; $('dsModelMsg').textContent = text; }
  var MB = Math.round(INFO.bytes / 1e6);

  // ---- the model file, kept in this browser only (IndexedDB) ----
  function db() { return new Promise(function (ok, no) {
    var q; try { q = indexedDB.open('dicelabs-model', 1); } catch (e) { no(e); return; }
    q.onupgradeneeded = function () { q.result.createObjectStore('m'); }; q.onsuccess = function () { ok(q.result); }; q.onerror = function () { no(q.error); }; }); }
  function store(mode, fn) { return db().then(function (d) { return new Promise(function (ok, no) {
    var t = d.transaction('m', mode), q = fn(t.objectStore('m')); t.oncomplete = function () { d.close(); ok(q && q.result); }; t.onerror = t.onabort = function () { d.close(); no(t.error); }; }); }); }
  function hex(buf) { return Array.from(new Uint8Array(buf), function (b) { return (b < 16 ? '0' : '') + b.toString(16); }).join(''); }
  // the file must be exactly the one this version of the page was made with
  function check(buf) {
    if (buf.byteLength !== INFO.bytes) return Promise.reject(new Error('That is not the DiceLabs model file for this version: the size is different. Nothing was loaded.'));
    return crypto.subtle.digest('SHA-256', buf).then(function (h) { if (hex(h) !== INFO.sha256) throw new Error('The model file does not match the one DiceLabs was made with, so it was not used.'); return buf; });
  }
  function buttons(s) { show('dsGet', s === 'none' && !!INFO.file); show('dsFileBtn', s === 'none'); show('dsRemove', s === 'ready'); show('dsBarBox', s === 'busy'); $('dsWrite').disabled = s !== 'ready'; }
  function none(kind, text) { ready = false; buttons('none'); say(kind || 'info', text || 'Nothing is downloaded until you press the button. The model is ' + MB + ' MB, comes from this site, and is then kept in this browser until you remove it.'); }
  function start(buf, kept) {
    say('info', 'Starting the model…'); buttons('busy'); $('dsBar').style.width = '100%';
    return new Promise(function (ok, no) {
      if (worker) worker.terminate();
      // a blob worker takes over this page's own security policy, so it cannot connect anywhere the page cannot
      var u = URL.createObjectURL(new Blob([DICE_WORKER_SRC], { type: 'text/javascript' }));
      worker = new Worker(u); URL.revokeObjectURL(u);
      worker.onerror = function () { if (!ready) no(new Error('This browser could not start the model. Try a current Chrome, Edge, Firefox or Safari.')); else if (busy) busy({ error: 'The model stopped with an error. Reload the page and try again.' }); };
      worker.onmessage = function (e) { var d = e.data; if (d.t === 'ready') ok(d); else if (d.t === 'fail') no(new Error(d.why)); else if (d.t === 'answer' && busy && d.id === seq) busy(d); };
      worker.postMessage({ t: 'load', file: buf }, [buf]);
    }).then(function () { ready = true; buttons('ready'); say('good', 'The model is ready on this device' + (kept ? ', and works offline from now on.' : '. This browser would not keep the file, so you will need to load it again next time.')); });
  }
  function keepAndStart(buf) {
    return check(buf).then(function () { say('info', 'Saving the model in this browser…'); return store('readwrite', function (s) { return s.put({ sha: INFO.sha256, blob: new Blob([buf]) }, 'model'); }).then(function () { return true; }, function () { return false; }); }).then(function (k) { return start(buf, k); });
  }
  var oops = function (e) { none('bad', e && e.message || 'The model could not be loaded.'); };
  $('dsGet').onclick = function () {
    buttons('busy'); say('info', 'Downloading the model from this site…');
    // the only request this page ever makes: one fixed file from its own site, after this button is pressed
    var buf = new Uint8Array(INFO.bytes), at = 0;
    fetch(INFO.file, { credentials: 'omit' }).then(function (r) {
      if (!r.ok) throw new Error('The model could not be downloaded from this site.');
      var rd = r.body.getReader();
      return rd.read().then(function step(c) {
        if (c.done) { if (at !== INFO.bytes) throw new Error('The download was incomplete. Try again.'); return keepAndStart(buf.buffer); }
        if (at + c.value.length > INFO.bytes) { rd.cancel(); throw new Error('The downloaded file is larger than expected, so it was not used.'); }
        buf.set(c.value, at); at += c.value.length; $('dsBar').style.width = (100 * at / INFO.bytes).toFixed(1) + '%';
        say('info', 'Downloading the model from this site: ' + Math.round(at / 1e6) + ' of ' + MB + ' MB'); return rd.read().then(step);
      });
    }).catch(function (e) { oops(e instanceof TypeError ? new Error('The model could not be downloaded. Check your connection and try again.') : e); });
  };
  $('dsFileBtn').onclick = function () { $('dsFile').value = ''; $('dsFile').click(); };
  $('dsFile').onchange = function () { var f = this.files && this.files[0]; if (!f) return; buttons('busy'); say('info', 'Reading the file…');
    if (f.size !== INFO.bytes) { oops(new Error('That is not the DiceLabs model file for this version: the size is different. Nothing was loaded.')); return; }
    f.arrayBuffer().then(keepAndStart).catch(oops); };
  $('dsRemove').onclick = function () {
    if (worker) worker.terminate(); worker = null; ready = false;
    if (busy) { busy = null; $('dsState').textContent = ''; }
    store('readwrite', function (s) { return s.delete('model'); }).then(function () { none('info', 'The model was removed from this device.'); }, function () { none('bad', 'This browser did not let DiceLabs remove the file. Clear this site’s data in your browser settings.'); }); };

  // ---- asking and showing ----
  var TXT = {
    promise: 'No setting can promise a profit or a sure win. Every bet loses a little on average, whatever the strategy.',
    cant: 'I did not write this one, because part of it is not something dice autobet conditions can do. They can react to wins, losses or bets (in total or in a row) and to your balance, profit or loss. They can change the bet or the win chance, reset them, switch over and under, or stop.',
    other: 'That does not read like a dice strategy. Say how much you bet, your win chance or payout, what happens after a win or a loss, and when to stop.',
    lost: 'I could not turn that into a strategy. Try shorter sentences, one rule at a time.',
    long: 'That is too long for the model. Try a shorter description.'
  }, MISS = { winChance: function (s) { return 'a win chance of ' + s.chance + '%'; }, balance: function (s) { return 'a balance of ' + s.balance; }, baseBet: function (s) { return 'a base bet of ' + s.base; } };
  // the engine's reasons name fields as the import format does; say them the way the page does
  var FIELD = { winChance: 'Win chance', balance: 'Balance', baseBet: 'Base bet', stopOnProfit: 'Stop on profit', stopOnLoss: 'Stop on loss', numberOfBets: 'Number of bets', stopOnAnyWin: 'Stop on any win', direction: 'Direction', conditions: 'Conditions' };
  function plain(x) { return String(x).replace(/"?conditions\[(\d+)\]\.(\w+)"?/g, function (_, i, k) { return 'Condition ' + (+i + 1) + ', ' + ({ value: 'the amount', threshold: 'the level', count: 'the count' }[k] || k); })
    .replace(/"(\w+)"/g, function (m, k) { return Object.prototype.hasOwnProperty.call(FIELD, k) ? FIELD[k] : m; }); }
  function list(a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
  function banner(kind, text) { return el('div', text, 'banner show ' + kind); }
  function defaults() { var c = host.current(), ok = function (v, lo, hi, d) { return isFinite(v) && v >= lo && v <= hi ? v : d; };
    var b = ok(c.balance, 1e-8, 1e12, 100); return { winChance: ok(c.chance, E.CHANCE_MIN, E.CHANCE_MAX, 49.5), balance: b, baseBet: Math.min(b, ok(c.base, 1e-8, 1e12, 1)) }; }
  function answer(r) {
    var o = $('dsOut'); o.textContent = '';
    if (r.tooLong) { o.appendChild(banner('bad', TXT.long)); return; }
    if (!r.text) { o.appendChild(banner('bad', TXT.lost)); return; }
    var d = NL.toStrategy(r.text, r.norm, defaults());
    if (d.kind !== 'ok') o.appendChild(banner('bad', TXT[d.kind] || TXT.lost));
    if (!d.strategy || (d.kind === 'promise' && r.text === 'promise\n')) return;
    var p = E.parseImport(JSON.stringify(d.strategy));
    if (!p.ok) { o.appendChild(banner('bad', 'DiceLabs checked this strategy and refused it:')); var ul = el('ul'); p.errors.forEach(function (x) { ul.appendChild(el('li', plain(x))); }); o.lastChild.appendChild(ul); return; }
    var st = p.strategy;
    if (d.kind === 'promise') o.appendChild(el('div', 'Here is the rest of what you described:'));
    if (r.sure < INFO.unsure) o.appendChild(banner('info', 'I am not certain I read this one right. Check each line below.'));
    else o.appendChild(el('div', 'This is how I read it. Check each line before you use it.'));
    var dl = el('dl'), row = function (k, v) { dl.appendChild(el('dt', k)); dl.appendChild(el('dd', v)); };
    row('Win chance', st.chance.toFixed(2) + '%, ' + (st.dir === 'over' ? 'Roll Over' : 'Roll Under') + ', payout ' + E.multiplierFor(st.chance).toFixed(4) + 'x');
    row('Balance', String(st.balance)); row('Base bet', NL.tidy(st.base));
    if (st.stopProfit) row('Stop on profit', NL.tidy(st.stopProfit)); if (st.stopLoss) row('Stop on loss', NL.tidy(st.stopLoss));
    if (st.maxBets) row('Number of bets', String(st.maxBets)); if (st.stopOnAnyWin) row('Stop on any win', 'On');
    o.appendChild(dl);
    o.appendChild(el('div', st.conditions.length ? 'Conditions, checked top to bottom after each bet:' : 'No conditions: every bet is the same.'));
    if (st.conditions.length) { var ol = el('ol'); st.conditions.forEach(function (c) { var t = E.condText(c); ol.appendChild(el('li', t ? t.on + ', then ' + t.act : 'A condition that could not be shown')); }); o.appendChild(ol); }
    if (d.missing.length) o.appendChild(banner('info', 'You did not say, so I used ' + list(d.missing.map(function (k) { return MISS[k](st); })) + '.'));
    if (d.unused.length) o.appendChild(banner('info', 'You typed ' + list(d.unused) + ', but it is not used above. Check whether something is missing.'));
    if (d.notes.length) o.appendChild(banner('info', 'One of your targets is already met by the starting balance, so that stop is off.'));
    var bar = el('div', null, 'ds-row'), t = el('button', 'Test it: 1,000 sessions', 'primary'), a = el('button', 'Add to my strategies and load it'), res = el('div');
    t.type = a.type = 'button'; t.id = 'dsTest'; a.id = 'dsAdd'; t.onclick = function () { test(st, t, res); }; a.onclick = function () { st.name = host.freeName(st.name) || st.name; host.add(st); a.textContent = 'Added'; a.disabled = true; };
    bar.appendChild(t); bar.appendChild(a); o.appendChild(bar); o.appendChild(res);
  }
  function test(st, btn, out) {
    var me = ++sim, N = 1000, cap = st.maxBets || 1000, job = E.seededJob({ base: st.base, chance: st.chance, dir: st.dir, balance: st.balance, conditions: st.conditions, stopProfit: st.stopProfit, stopLoss: st.stopLoss, stopOnAnyWin: st.stopOnAnyWin, maxBets: st.maxBets }, N, cap);
    btn.disabled = true;
    (function go() {
      if (me !== sim) return;
      var s = job.step(25); out.textContent = ''; 
      if (!s.done) { out.appendChild(el('p', 'Rolling: ' + Math.round(s.progress * 100) + '%', 'hint')); setTimeout(go, 0); return; }
      btn.disabled = false; btn.textContent = 'Test it again with new seeds';
      var r = job.result(), pc = function (x) { return (100 * x / N).toFixed(1) + '%'; }, m = function (x) { return (x > 0 ? '+' : '') + (+x.toFixed(4)); }, dl = el('dl'), row = function (k, v) { dl.appendChild(el('dt', k)); dl.appendChild(el('dd', v)); };
      row('Ended ahead', pc(r.up)); if (st.stopProfit) row('Reached stop on profit', pc(r.hitProfit)); if (st.stopLoss) row('Reached stop on loss', pc(r.hitLoss)); row('Balance could not cover the next bet', pc(r.bust));
      row('Average result', m(r.net / N) + ' per session'); row('Middle result', m(r.median)); row('Worst session', m(-r.worst)); row('Expected loss from the odds', (100 * r.expEdge).toFixed(2) + '% of everything bet');
      row('Server seed', r.serverSeed); row('Client seed', r.clientSeed); row('Nonces', r.firstNonce + ' to ' + r.lastNonce);
      out.appendChild(el('div', '1,000 play-money sessions of up to ' + cap.toLocaleString('en-US') + ' bets, rolled by the DiceLabs engine:')); out.appendChild(dl);
    })();
  }
  $('dsWrite').onclick = function () {
    var text = $('dsText').value.trim(); if (!ready || busy || !text) { if (!text) $('dsText').focus(); return; }
    sim++; $('dsOut').textContent = ''; $('dsWrite').disabled = true; $('dsState').textContent = 'Writing…';
    busy = function (d) { busy = null; $('dsWrite').disabled = !ready; $('dsState').textContent = d.r ? 'Written in ' + (d.r.ms / 1000).toFixed(1) + ' seconds.' : ''; if (d.error) { $('dsOut').textContent = ''; $('dsOut').appendChild(banner('bad', d.error)); } else answer(d.r); };
    worker.postMessage({ t: 'write', id: ++seq, text: text });
  };
  ['Martingale at 2x with 0.1 bets on a 100 balance, stop when I am up 10 or down 50', '10x payout, bet 1, raise the bet 10% after a loss and reset after a win, 500 bets max', 'Start with 2 on a 300 balance. After 3 wins in a row switch sides, after 5 losses in a row stop'].forEach(function (x) {
    var b = el('button', x); b.type = 'button'; b.onclick = function () { $('dsText').value = x; $('dsText').focus(); }; $('dsEx').appendChild(b); });

  window.DiceDescribe = { init: function (h) {
    host = h;
    if (typeof WebAssembly !== 'object' || typeof Worker !== 'function' || !(window.crypto && crypto.subtle)) { buttons('off'); say('bad', 'This browser cannot run the model. Try a current Chrome, Edge, Firefox or Safari.'); return; }
    $('dsHash').textContent = INFO.sha256; $('dsSave').href = INFO.file;
    if (INFO.virusTotalReport) { $('dsReport').href = 'https://www.virustotal.com/gui/file/' + INFO.sha256; show('dsReport', true); }
    // a saved model is only started when this tab is opened
    var tab = document.querySelector('.tabs button[data-tab=describe]'), begun = false;
    function begin() {
      if (begun) return; begun = true;
      store('readonly', function (s) { return s.get('model'); }).then(function (m) {
        if (!m || m.sha !== INFO.sha256) { none(); if (m) store('readwrite', function (s) { return s.delete('model'); }).catch(function () {}); return; }
        return m.blob.arrayBuffer().then(check).then(function (b) { return start(b, true); });
      }).catch(function (e) { if (e && /model file/.test(e.message)) oops(e); else none(); });
    }
    tab.addEventListener('click', begin); if ($('tab-describe').style.display !== 'none') begin();
  } };
})();
