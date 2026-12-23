/* Runs the model away from the page, so the page stays responsive. No network code in here. */
var model = null;
onmessage = function (e) {
  var d = e.data;
  if (d.t === 'load') {
    var f = new Uint8Array(d.file), w = atob(DICE_LM_WASM), b = new Uint8Array(w.length), i;
    for (i = 0; i < w.length; i++) b[i] = w.charCodeAt(i);
    model = null;
    DiceRun.open(b, f).then(function (m) { model = m; postMessage({ t: 'ready', bytes: m.bytes() }); }, function (x) { postMessage({ t: 'fail', why: String(x && x.message || x) }); });
  } else if (d.t === 'write') {
    if (!model) { postMessage({ t: 'answer', id: d.id, error: 'The model is not loaded.' }); return; }
    try { var t0 = Date.now(), r = model.write(d.text); r.ms = Date.now() - t0; postMessage({ t: 'answer', id: d.id, r: r }); }
    catch (x) { postMessage({ t: 'answer', id: d.id, error: 'The model stopped with an error.' }); }
  }
};
