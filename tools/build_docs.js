#!/usr/bin/env node
// Builds docs/ (the public page) from src/: the page itself, plus the optional "Describe a strategy" tab.
//   1. macos/tools/package_web.js packages src/index.html and src/engine.js, exactly as for the apps.
//   2. This file adds the tab from src/ai/. The Mac and Windows apps do not get it.
// Usage: node tools/build_docs.js [repo root]
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..')), docs = path.join(root, 'docs');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8'), ai = f => rd('src/ai/' + f);
const fail = m => { console.error('BUILD FAILED: ' + m); process.exit(1); };
const once = (s, a, b) => { if (s.split(a).length !== 2) fail('expected exactly one: ' + a.slice(0, 70)); return s.replace(a, () => b); };

const { files } = require(path.join(root, 'macos/tools/package_web.js')).build(root);
let html = files['/index.html'][1], lab = files['/lab.js'][1];

// the policy: this site only, for the one model file; WebAssembly may be compiled; the worker is made by this page
html = once(html, "script-src 'self' dicelab:", "script-src 'self' dicelab: 'wasm-unsafe-eval'");
html = once(html, "connect-src 'none'", "connect-src 'self'");
html = once(html, "worker-src 'none'", 'worker-src blob:');
// the tab
html = once(html, '</style>', ai('describe.css').trimEnd() + '\n</style>');
html = once(html, '<button data-tab="build">Strategy builder</button>', '<button data-tab="build">Strategy builder</button>\n          <button data-tab="describe">Describe a strategy</button>');
html = once(html, '        <div id="tab-build"', ai('describe.html').trimEnd() + '\n        <div id="tab-build"');
html = once(html, '<script src="lab.js"></script>', '<script src="nl-core.js"></script>\n<script src="model-info.js"></script>\n<script src="describe.js"></script>\n<script src="lab.js"></script>');
lab = once(lab, "'export','build'].forEach", "'export','build','describe'].forEach");
lab = once(lab, "  $('stratImport').onclick =", "  // the Describe tab may read the current setup and add a checked strategy, nothing else\n  DiceDescribe.init({ current: function(){ return { chance: +$('chance').value, balance: +$('bal').value, base: +$('base').value }; }, freeName: aiUniqueName, add: function(st){ aiAdd(st, null); } });\n  $('stratImport').onclick =");

// the model file must be the one named in src/ai/model.json
const info = JSON.parse(ai('model.json')), bin = fs.readFileSync(path.join(docs, info.file));
if (bin.length !== info.bytes || crypto.createHash('sha256').update(bin).digest('hex') !== info.sha256) fail('docs/' + info.file + ' is not the file src/ai/model.json describes');
const worker = 'var DICE_LM_WASM = "' + fs.readFileSync(path.join(root, 'src/ai/dice-lm.wasm')).toString('base64') + '";\n' + ['nl-core.js', 'nl-run.js', 'describe-worker.js'].map(ai).join('\n');
const out = { 'index.html': html, 'lab.js': lab, 'engine.js': files['/engine.js'][1], 'llms.txt': rd('src/llms.txt'), 'nl-core.js': ai('nl-core.js'), 'describe.js': ai('describe.js'),
  'model-info.js': '/* Made by tools/build_docs.js: which model file this page accepts, and the code that runs it. */\nvar DICE_MODEL_INFO = ' + JSON.stringify(info) + ';\nvar DICE_WORKER_SRC = ' + JSON.stringify(worker).replace(/</g, '\\u003c') + ';\n' };
for (const f in out) fs.writeFileSync(path.join(docs, f), out[f]);
console.log('docs/ built, model ' + (bin.length / 1e6).toFixed(1) + ' MB, VirusTotal link ' + (info.virusTotalReport ? 'shown' : 'hidden'));
