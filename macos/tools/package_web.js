#!/usr/bin/env node
// Packages the Lab (src/index.html + src/engine.js) for the Mac app.
// It only MOVES text, it never rewrites the Lab's code:
//   1. The one inline <script> block becomes lab.js (byte-identical body).
//   2. A Content-Security-Policy <meta> tag is added after <meta charset>.
//   3. index.html, engine.js, lab.js are embedded as base64 in
//      DiceLab/Sources/WebAssets.swift, so the app reads no files at run time.
// Then it proves the move was lossless by rebuilding the original index.html
// from the packaged pieces and comparing bytes.
//
// Usage: node package_web.js <dice-lab root>
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');

function build(root) {
const srcDir = path.join(root, 'src');

// Must match the CSP the Swift scheme handler sends as a header.
const CSP = [
  "default-src 'none'",
  "script-src 'self' dicelab:",
  "style-src 'self' dicelab: 'unsafe-inline'",   // inline style="" attributes only; no scripts
  "img-src 'self' dicelab: data:",
  "font-src 'none'",
  "connect-src 'none'",
  "media-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "worker-src 'none'",
  "manifest-src 'none'",
  "form-action 'none'",
  "base-uri 'none'"
].join('; ');


const html = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');
const engine = fs.readFileSync(path.join(srcDir, 'engine.js'), 'utf8');

// ---- safety checks on the source (fail closed) ----
const scriptTags = html.match(/<script\b[^>]*>/gi) || [];
if (scriptTags.length !== 2) fail('expected exactly 2 <script> tags, found ' + scriptTags.length);
if (scriptTags[0] !== '<script src="engine.js">') fail('first script tag changed: ' + scriptTags[0]);
if (scriptTags[1] !== '<script>') fail('second script tag changed: ' + scriptTags[1]);
const checks = [
  [/\son[a-z]+\s*=\s*["']/i, 'inline event handler attribute (onclick= etc.)'],
  [/javascript:/i, 'javascript: URL'],
  [/<(iframe|object|embed|link|base|form)\b/i, 'iframe/object/embed/link/base/form tag'],
  [/\beval\s*\(|new\s+Function\s*\(/, 'eval / new Function'],
  [/setTimeout\s*\(\s*['"]|setInterval\s*\(\s*['"]/, 'string-based timer'],
  [/\b(fetch|XMLHttpRequest|WebSocket|EventSource|importScripts|sendBeacon)\b/, 'network API'],
  [/https?:\/\//i, 'absolute http(s) URL']
];
for (const [re, what] of checks) {
  if (re.test(html)) fail('index.html contains ' + what);
  if (what !== 'inline event handler attribute (onclick= etc.)' && re.test(engine)) fail('engine.js contains ' + what);
}

// ---- 1. move the inline script out ----
const open = '<script>', close = '</script>';
const i0 = html.indexOf(open, html.indexOf('<script src="engine.js"></script>') + 1);
const i1 = html.indexOf(close, i0);
if (i0 < 0 || i1 < 0 || html.indexOf(open, i1) >= 0) fail('could not find a single inline script block');
const labJs = html.slice(i0 + open.length, i1);
let outHtml = html.slice(0, i0) + '<script src="lab.js">' + html.slice(i1);

// ---- 2. add the CSP meta tag ----
const charset = '<meta charset="utf-8">';
if (outHtml.split(charset).length !== 2) fail('expected one <meta charset="utf-8">');
const cspMeta = '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">';
outHtml = outHtml.replace(charset, charset + '\n' + cspMeta);

// ---- prove lossless: rebuild the original from the pieces ----
const rebuilt = outHtml.replace('\n' + cspMeta, '').replace('<script src="lab.js">', open + labJs);
if (rebuilt !== html) fail('rebuild check: packaged pieces do not reproduce src/index.html');

return { csp: CSP, srcHashes: { index: sha(html), engine: sha(engine) },
         files: { '/index.html': ['text/html; charset=utf-8', outHtml],
                  '/engine.js':  ['text/javascript; charset=utf-8', engine],
                  '/lab.js':     ['text/javascript; charset=utf-8', labJs] } };
}

function fail(msg) { console.error('PACKAGE FAILED: ' + msg); process.exit(1); }
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
module.exports = { build, sha };

if (require.main === module) {
const root = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const webOnly = process.argv.includes('--web-only');
const outSwift = path.join(root, 'macos', 'DiceLab', 'Sources', 'WebAssets.swift');
const outWeb = path.join(root, 'macos', 'build-web');   // plain copies, for tests
const release = JSON.parse(fs.readFileSync(path.join(root, 'macos', 'release.json'), 'utf8'));
if (!Number.isInteger(release.sequence) || release.sequence < 1 || !/^[\w.-]{1,64}$/.test(release.labVersion))
  fail('macos/release.json needs an integer sequence >= 1 and a simple labVersion');
const { csp: CSP, srcHashes, files } = build(root);
// ---- 3. write the Swift file and plain copies ----
fs.mkdirSync(outWeb, { recursive: true });
for (const p of Object.keys(files)) fs.writeFileSync(path.join(outWeb, p.slice(1)), Buffer.from(files[p][1], 'utf8'));
if (webOnly) { console.log('Web files written to ' + outWeb + ' (Swift file left unchanged)'); process.exit(0); }
const lines = [
  '// GENERATED by macos/tools/package_web.js from src/index.html and src/engine.js.',
  '// Do not edit by hand. Re-run the packager after changing the Lab.',
  '// Source hashes: index.html ' + srcHashes.index + ', engine.js ' + srcHashes.engine,
  'import Foundation',
  '',
  'enum WebAssets {',
  '    /// Built-in Lab: update number and Lab version. Signed updates must have a higher number.',
  '    static let sequence = ' + release.sequence,
  '    static let labVersion = "' + release.labVersion + '"',
  '    static let contentSecurityPolicy = "' + CSP.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"',
  '',
  '    struct Asset { let mimeType: String; let sha256: String; let base64: String }',
  '',
  '    static let files: [String: Asset] = ['
];
const names = Object.keys(files);
names.forEach((p, k) => {
  const [mime, text] = files[p];
  const buf = Buffer.from(text, 'utf8');
  lines.push('        "' + p + '": Asset(mimeType: "' + mime + '", sha256: "' + sha(buf) + '",');
  lines.push('                     base64: "' + buf.toString('base64') + '")' + (k < names.length - 1 ? ',' : ''));
});
lines.push('    ]', '}', '');
fs.writeFileSync(outSwift, lines.join('\n'));

console.log('Packaged OK (built-in update #' + release.sequence + ', Lab ' + release.labVersion + ')');
console.log('  src index.html sha256 ' + srcHashes.index);
console.log('  src engine.js  sha256 ' + srcHashes.engine);
names.forEach(p => console.log('  ' + p.padEnd(12) + ' ' + sha(Buffer.from(files[p][1], 'utf8'))));
console.log('  CSP: ' + CSP);
}
