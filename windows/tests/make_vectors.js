#!/usr/bin/env node
// Writes test inputs for the Windows app's checker (tests/DiceLab.Tests), made with Node's own
// crypto (OpenSSL), so the C# Ed25519 code is checked against an independent implementation.
//   node make_vectors.js <dice-lab root> <out dir>
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(process.argv[2]), out = path.resolve(process.argv[3]);
fs.mkdirSync(path.join(out, 'updates'), { recursive: true });
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const rawPub = k => Buffer.from(k.export({ format: 'jwk' }).x, 'base64url');
const L = (1n << 252n) + 27742317777372353535851937790883648493n;
const leToBig = b => BigInt('0x' + Buffer.from(b).reverse().toString('hex'));
const bigToLe = (n, len) => { const h = n.toString(16).padStart(len * 2, '0'); return Buffer.from(h, 'hex').reverse(); };

// ---- Ed25519 vectors ----
const vec = [];
const add = (pub, msg, sig, valid, note) => vec.push({ pub: pub.toString('hex'), msg: msg.toString('hex'), sig: sig.toString('hex'), valid, note });
// RFC 8032 section 7.1, tests 1-3.
add(Buffer.from('d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a', 'hex'), Buffer.alloc(0),
    Buffer.from('e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b', 'hex'), true, 'RFC 8032 test 1');
add(Buffer.from('3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c', 'hex'), Buffer.from('72', 'hex'),
    Buffer.from('92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00', 'hex'), true, 'RFC 8032 test 2');
add(Buffer.from('fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025', 'hex'), Buffer.from('af82', 'hex'),
    Buffer.from('6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a', 'hex'), true, 'RFC 8032 test 3');
for (let i = 0; i < 400; i++) {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const msg = crypto.randomBytes(Math.floor(Math.random() * 400));
  const sig = crypto.sign(null, msg, privateKey), pub = rawPub(publicKey);
  const agree = (p, m, s) => { try { return crypto.verify(null, m, crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: p.toString('base64url') }, format: 'jwk' }), s); } catch { return false; } };
  add(pub, msg, sig, true, 'random');
  if (i % 4 === 0) { const s = Buffer.from(sig); s[i % 64] ^= 1 << (i % 8); add(pub, msg, s, agree(pub, msg, s), 'sig bit flip'); }
  if (i % 4 === 1 && msg.length) { const m = Buffer.from(msg); m[i % m.length] ^= 0x80; add(pub, m, sig, false, 'msg bit flip'); }
  if (i % 4 === 2) { const p = Buffer.from(pub); p[i % 32] ^= 1 << (i % 8); add(p, msg, sig, agree(p, msg, sig), 'key bit flip'); }
  if (i % 4 === 3) { // S + L: same point maths, but non-canonical S must be refused
    const s = leToBig(sig.subarray(32)) + L;
    if (s < (1n << 256n)) { const bad = Buffer.concat([sig.subarray(0, 32), bigToLe(s, 32)]); add(pub, msg, bad, agree(pub, msg, bad), 'S + L (non-canonical)'); }
  }
}
// Keys that are not on the curve or not canonical (y >= p).
add(Buffer.from('ff'.repeat(31) + '7f', 'hex'), Buffer.from('x'), Buffer.alloc(64), false, 'key y >= p');
add(Buffer.from('02' + '00'.repeat(31), 'hex'), Buffer.from('x'), Buffer.alloc(64), false, 'key not on curve');
fs.writeFileSync(path.join(out, 'ed25519.json'), JSON.stringify(vec));

// ---- update files signed with a throwaway test key ----
const { privateKey: tk, publicKey: tpub } = crypto.generateKeyPairSync('ed25519');
fs.writeFileSync(path.join(out, 'test-key.txt'), rawPub(tpub).toString('base64'));
const files = {};
for (const n of ['index.html', 'engine.js', 'lab.js']) {
  const b = fs.readFileSync(path.join(root, 'macos', 'build-web', n));
  files['/' + n] = { sha256: sha(b), base64: b.toString('base64') };
}
const base = () => JSON.parse(JSON.stringify({ format: 1, app: 'local.dicelab.lab', sequence: 7, labVersion: 'test-1', created: '2026-12-23T00:00:00Z', files }));
const wrap = (plBuf, sigBuf) => JSON.stringify({ format: 1, payload: plBuf.toString('base64'), signature: sigBuf.toString('base64') });
const signed = q => { const pl = Buffer.from(typeof q === 'string' ? q : JSON.stringify(q)); return wrap(pl, crypto.sign(null, pl, tk)); };
const cases = [];
const put = (name, text, expect) => { fs.writeFileSync(path.join(out, 'updates', name + '.dicelab'), text); cases.push({ name, expect }); };

put('good', signed(base()), 'accept');
put('good-seq-9', signed(Object.assign(base(), { sequence: 9 })), 'accept');
put('good-seq-3', signed(Object.assign(base(), { sequence: 3 })), 'accept');
{ const pl = Buffer.from(JSON.stringify(base())); const s = crypto.sign(null, pl, tk); pl[Math.floor(pl.length / 2)] ^= 1; put('payload-bit-flip', wrap(pl, s), 'refuse'); }
{ const pl = Buffer.from(JSON.stringify(base())); const s = crypto.sign(null, pl, tk); s[10] ^= 1; put('signature-bit-flip', wrap(pl, s), 'refuse'); }
{ const good = JSON.parse(signed(base())); const q = base(); q.sequence = 99; good.payload = Buffer.from(JSON.stringify(q)).toString('base64'); put('number-raised-unsigned', JSON.stringify(good), 'refuse'); }
{ const good = JSON.parse(signed(base())); const q = base(); const evil = Buffer.from('fetch("https://example.invalid")');
  q.files['/lab.js'] = { sha256: sha(evil), base64: evil.toString('base64') }; good.payload = Buffer.from(JSON.stringify(q)).toString('base64'); put('code-swapped-unsigned', JSON.stringify(good), 'refuse'); }
{ const { privateKey: other } = crypto.generateKeyPairSync('ed25519'); const pl = Buffer.from(JSON.stringify(base())); put('other-key', wrap(pl, crypto.sign(null, pl, other)), 'refuse'); }
put('missing-fields', '{"format":1}', 'refuse');
put('not-json', 'not json at all', 'refuse');
fs.writeFileSync(path.join(out, 'updates', 'too-large.dicelab'), Buffer.alloc(5000001, 32)); cases.push({ name: 'too-large', expect: 'refuse' });
let q;
q = base(); q.app = 'other.app'; put('signed-other-app', signed(q), 'refuse');
q = base(); q.files['/extra.js'] = q.files['/lab.js']; put('signed-extra-file', signed(q), 'refuse');
q = base(); delete q.files['/engine.js']; put('signed-missing-file', signed(q), 'refuse');
q = base(); q.files['/lab.js'].sha256 = '0'.repeat(64); put('signed-bad-hash', signed(q), 'refuse');
q = base(); q.labVersion = '<script>'; put('signed-odd-version', signed(q), 'refuse');
q = base(); q.labVersion = 'ok\n'; put('signed-version-newline', signed(q), 'refuse');
q = base(); q.sequence = 0; put('signed-number-0', signed(q), 'refuse');
q = base(); q.sequence = 1.5; put('signed-number-1.5', signed(q), 'refuse');
q = base(); q.sequence = true; put('signed-number-true', signed(q), 'refuse');
q = base(); q.sequence = 1000000000; put('signed-number-too-big', signed(q), 'refuse');
q = base(); q.format = 2; put('signed-format-2', signed(q), 'refuse');
put('signed-duplicate-member', signed(JSON.stringify(base()).replace('"app":"local.dicelab.lab"', '"app":"local.dicelab.lab","app":"local.dicelab.lab"')), 'refuse');
{ const t = JSON.parse(signed(base())); t.signature = t.signature.slice(0, 20) + '\n' + t.signature.slice(20); put('outer-base64-whitespace', JSON.stringify(t), 'refuse'); }
{ const t = JSON.parse(signed(base())); t.format = '1'; put('outer-format-string', JSON.stringify(t), 'refuse'); }
{ const t = Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), Buffer.from(signed(base()))]); fs.writeFileSync(path.join(out, 'updates', 'outer-bom.dicelab'), t); cases.push({ name: 'outer-bom', expect: 'accept' }); }
fs.writeFileSync(path.join(out, 'cases.json'), JSON.stringify(cases));
console.log('wrote ' + vec.length + ' Ed25519 vectors and ' + cases.length + ' update files to ' + out);
