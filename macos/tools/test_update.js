#!/usr/bin/env node
// Tests a signed Lab update the way the Mac app checks it (same rules as
// UpdateVerifier.verify + the "higher number only" rule in main.swift), and
// checks that tampered or wrong files are refused.
//   node test_update.js <dice-lab root> <update file>
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(process.argv[2]);
const updPath = path.resolve(process.argv[3]);
let failures = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) failures++; };
const sha = b => crypto.createHash('sha256').update(b).digest('hex');

const keySwift = fs.readFileSync(path.join(root, 'macos/DiceLab/Sources/UpdateKey.swift'), 'utf8');
const pubB64 = keySwift.match(/publicKeyBase64 = "([A-Za-z0-9+/=]{44})"/)[1];
const pub = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519',
  x: Buffer.from(pubB64, 'base64').toString('base64url') }, format: 'jwk' });
const wa = fs.readFileSync(path.join(root, 'macos/DiceLab/Sources/WebAssets.swift'), 'utf8');
const builtInSeq = +wa.match(/static let sequence = (\d+)/)[1];
const allowed = [...wa.matchAll(/"(\/[a-z.]+)": Asset\(/g)].map(m => m[1]).sort();

const b64 = s => { if (typeof s !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(s) || s.length % 4) return null; return Buffer.from(s, 'base64'); };
function verify(buf, pubKey = pub) {
  if (buf.length > 5000000) return 'too large';
  let o; try { o = JSON.parse(buf.toString('utf8')); } catch { return 'not json'; }
  if (!o || o.format !== 1) return 'outer format';
  const payload = b64(o.payload), sig = b64(o.signature);
  if (!payload || !sig || sig.length !== 64) return 'outer fields';
  if (!crypto.verify(null, payload, pubKey, sig)) return 'signature';
  let p; try { p = JSON.parse(payload.toString('utf8')); } catch { return 'payload json'; }
  if (p.format !== 1 || p.app !== 'local.dicelab.lab') return 'app';
  if (!Number.isInteger(p.sequence) || p.sequence <= 0 || p.sequence >= 1e9) return 'sequence';
  if (typeof p.labVersion !== 'string' || !/^[A-Za-z0-9_.-]{1,64}$/.test(p.labVersion)) return 'labVersion';
  if (!p.files || JSON.stringify(Object.keys(p.files).sort()) !== JSON.stringify(allowed)) return 'file set';
  const files = {};
  for (const k of allowed) {
    const e = p.files[k]; const d = e && b64(e.base64);
    if (!d || !/^[0-9a-f]{64}$/.test(e.sha256) || sha(d) !== e.sha256) return 'file hash ' + k;
    files[k] = d;
  }
  return { sequence: p.sequence, labVersion: p.labVersion, files };
}
// Mirrors ContentStore.minimumAllowed: above the Lab in use, and not below the newest ever installed.
const installable = (r, current, highest = 0) => typeof r === 'object' && r.sequence >= Math.max(current + 1, highest);

const good = fs.readFileSync(updPath);
const r = verify(good);
ok(typeof r === 'object', 'genuine update passes every check' + (typeof r === 'string' ? ' (' + r + ')' : ''));
ok(installable(r, builtInSeq), `update ${r.sequence} installs over the built-in Lab (${builtInSeq})`);
ok(!installable(r, r.sequence), 'the same update is refused a second time (no repeats)');
ok(!installable(r, r.sequence + 1), 'an older update is refused once a newer one is in use');
ok(installable(r, builtInSeq, r.sequence), 'after Use Built-in Lab, the same update can be installed again');
ok(!installable(r, builtInSeq, r.sequence + 3), 'after Use Built-in Lab, an update older than the newest ever installed is refused');
{ const strict = n => Number.isInteger(n); ok(!strict(1.5) && !strict(true) && strict(2), 'update number must be a whole number (not 1.5 or true)'); }

// Update files must equal what the app build packages (and test_packaged.js tested).
for (const k of allowed) {
  const built = fs.readFileSync(path.join(root, 'macos/build-web', k.slice(1)));
  ok(Buffer.compare(built, r.files[k]) === 0, `update ${k} is byte-identical to the tested build (${sha(built).slice(0, 12)})`);
}

// Tampering.
const outer = JSON.parse(good.toString());
const payload = Buffer.from(outer.payload, 'base64');
const p = JSON.parse(payload.toString());
const reenc = (pl, sig = outer.signature) => Buffer.from(JSON.stringify({ format: 1, payload: Buffer.from(pl).toString('base64'), signature: sig }));
const refused = (buf, why) => { const v = verify(buf); ok(typeof v === 'string', `refused: ${why} -> ${typeof v === 'string' ? v : 'ACCEPTED'}`); };

{ const t = Buffer.from(payload); t[Math.floor(t.length / 2)] ^= 1; refused(reenc(t), 'one bit flipped in the payload'); }
{ const s = Buffer.from(outer.signature, 'base64'); s[10] ^= 1; refused(reenc(payload, s.toString('base64')), 'one bit flipped in the signature'); }
{ const q = JSON.parse(JSON.stringify(p)); q.sequence = 99; refused(reenc(JSON.stringify(q)), 'update number raised without re-signing'); }
{ const q = JSON.parse(JSON.stringify(p));
  const evil = Buffer.from('fetch("https://example.invalid")');
  q.files['/lab.js'] = { sha256: sha(evil), base64: evil.toString('base64') };
  refused(reenc(JSON.stringify(q)), 'Lab code swapped (hash fixed up, signature not)'); }
{ const { privateKey } = crypto.generateKeyPairSync('ed25519');
  const q = JSON.parse(JSON.stringify(p)); q.sequence = 50;
  const pl = Buffer.from(JSON.stringify(q));
  refused(reenc(pl, crypto.sign(null, pl, privateKey).toString('base64')), 'signed with a different key'); }
refused(Buffer.from('{"format":1}'), 'missing payload and signature');
refused(Buffer.from('not json at all'), 'not a Lab update file');
refused(Buffer.alloc(5000001, 32), 'over 5 MB');

// Rules inside a validly signed payload (signed here with a throwaway key, checked against it).
{ const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
  const signed = q => { const pl = Buffer.from(JSON.stringify(q)); return reenc(pl, crypto.sign(null, pl, privateKey).toString('base64')); };
  const chk = (q, why) => { const v = verify(signed(q), publicKey); ok(typeof v === 'string', `refused even when signed: ${why} -> ${typeof v === 'string' ? v : 'ACCEPTED'}`); };
  ok(typeof verify(signed(p), publicKey) === 'object', 'control: unchanged payload passes with its own key');
  let q = JSON.parse(JSON.stringify(p)); q.app = 'other.app'; chk(q, 'made for another app');
  q = JSON.parse(JSON.stringify(p)); q.files['/extra.js'] = q.files['/lab.js']; chk(q, 'an extra file');
  q = JSON.parse(JSON.stringify(p)); delete q.files['/engine.js']; chk(q, 'a missing file');
  q = JSON.parse(JSON.stringify(p)); q.files['/lab.js'].sha256 = '0'.repeat(64); chk(q, 'a file hash that does not match');
  q = JSON.parse(JSON.stringify(p)); q.labVersion = '<script>'; chk(q, 'a Lab version with odd characters');
  q = JSON.parse(JSON.stringify(p)); q.sequence = 0; chk(q, 'update number 0');
}

console.log(failures ? `\n${failures} FAILED` : '\nall update tests passed');
process.exit(failures ? 1 : 0);
