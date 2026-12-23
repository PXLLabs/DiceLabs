/* DiceLabs on-device model: running side. Needs nl-core.js (DiceNL) and the bytes of dice-lm.wasm.
   The WebAssembly module is given no imports, so it cannot reach the network, the page or the disk. */
(function (root) {
  'use strict';
  var NL = typeof module !== 'undefined' && module.exports ? require('./nl-core.js') : root.DiceNL;
  function open(wasmBytes, file) {          // file: Uint8Array of the model file
    var h = new DataView(file.buffer, file.byteOffset, file.byteLength), i, magic = '';
    if (file.byteLength < 128) return Promise.reject(new Error('The model file is too short.'));
    for (i = 0; i < 8; i++) magic += String.fromCharCode(file[i]);
    var a = h.getUint32(8, true), b = h.getUint32(12, true);
    if (magic !== 'DiceLM01' || 64 + a + b !== file.byteLength) return Promise.reject(new Error('This is not a DiceLabs model file.'));
    var tok = JSON.parse(new TextDecoder().decode(file.subarray(64, 64 + a)));
    return WebAssembly.instantiate(wasmBytes, {}).then(function (r) {
      var x = r.instance.exports, p = x.reserve(b);
      if (!p) throw new Error('This device does not have enough free memory for the model.');
      new Uint8Array(x.memory.buffer).set(file.subarray(64 + a), p);
      var e = x.init(p, b); if (e !== 1) throw new Error(e === -5 ? 'This device does not have enough free memory for the model.' : 'The model file is damaged (' + e + ').');
      var NO = new Uint32Array(x.memory.buffer, p, 16)[7], outs = new Uint32Array(x.memory.buffer, p + 64, NO).slice();
      return new Model(x, tok, outs);
    });
  }
  function Model(x, tok, outs) {
    var T = new NL.Tokenizer(tok), pieces = Array.from(outs, function (i) { return i < 2 ? '' : T.piece(i); });
    this.bytes = function () { return x.memory.buffer.byteLength; };
    // Writes one answer, then tries the closest other choices, and keeps the answer the model finds likely
    // that also leaves the fewest of the person's numbers out.
    // returns { text, norm, sure } ; sure = the lowest probability among the choices in the answer kept
    this.write = function (request, onStep, maxTokens, opt) {
      var norm = NL.normalize(request); if (!norm) return { text: 'other\n', norm: norm, sure: 1, tokens: 0 };
      var g = new NL.Grammar(norm), ids = [0].concat(T.encode(norm), [0]), pos = 0, steps = 0, o = opt || {}, TRIES = o.tries === undefined ? 8 : o.tries, MISS = o.miss === undefined ? 2 : o.miss;
      if (ids.length > 300) return { text: '', norm: norm, sure: 0, tooLong: true };
      maxTokens = maxTokens || 200;
      for (; pos < ids.length - 1; pos++) x.step(ids[pos], pos, 0);
      function choices(last, at, text) {        // allowed next pieces, best first, with their share of the model's belief
        steps++;
        var lp = new Float32Array(x.memory.buffer, x.step(last, at, 1), outs.length), order = Array.from(lp.keys()).sort(function (a, b) { return lp[b] - lp[a]; });
        var mx = lp[order[0]], z = 0, i, r = [], sum = 0; for (i = 0; i < lp.length; i++) z += Math.exp(lp[i] - mx);
        for (i = 0; i < order.length && r.length < 3; i++) { var k = order[i]; if (outs[k] === 1 ? g.canEnd(text) : outs[k] > 1 && g.viable(text + pieces[k])) r.push([k, Math.exp(lp[k] - mx) / z]); }
        for (i = 0; i < r.length; i++) sum += r[i][1];
        for (i = 0; i < r.length; i++) r[i].push(Math.log(r[i][1] / sum + 1e-9));
        return r;
      }
      function finish(text, last, at, logp, sure, trail) {
        for (var n = trail.length; n < maxTokens; n++) {
          var c = choices(last, at, text); if (!c.length) return null;
          trail.push({ text: text, at: at, logp: logp, sure: sure, alt: c });
          logp += c[0][2]; sure = Math.min(sure, c[0][1]); at++;
          if (outs[c[0][0]] === 1) return { text: text, logp: logp, sure: sure, trail: trail };
          text += pieces[c[0][0]]; last = outs[c[0][0]]; if (onStep) onStep(text);
        }
        return null;
      }
      function score(a) { return a.logp - MISS * NL.unusedIn(a.text, norm).length; }
      var first = finish('', 0, pos, 0, 1, []), best = first, tried = 1;
      if (first && TRIES) {
        var forks = []; first.trail.forEach(function (t) { t.alt.slice(1).forEach(function (c) { if (c[2] > -7) forks.push([t, c]); }); });
        forks.sort(function (a, b) { return b[1][2] - a[1][2]; }); forks = forks.slice(0, TRIES);
        if (score(first) === first.logp && first.sure >= 0.9) forks = [];          // nothing left out and nothing in doubt
        forks.sort(function (a, b) { return b[0].at - a[0].at; });                  // latest first: earlier steps are still in memory
        forks.forEach(function (f) {
          var t = f[0], c = f[1], sure = Math.min(t.sure, c[1]), lp = t.logp + c[2], got;
          if (outs[c[0]] === 1) got = { text: t.text, logp: lp, sure: sure }; else got = finish(t.text + pieces[c[0]], outs[c[0]], t.at + 1, lp, sure, first.trail.slice(0, first.trail.indexOf(t) + 1));
          tried++; if (got && (!best || score(got) > score(best))) best = got; });
      }
      return { text: best ? best.text : '', norm: norm, sure: best ? best.sure : 0, tokens: steps, tried: tried };
    };
    this.logits = function (ids) { var r; ids.forEach(function (t, i) { r = x.step(t, i, 1); }); return Array.from(new Float32Array(x.memory.buffer, r, outs.length)); };
  }
  var api = { open: open };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DiceRun = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
