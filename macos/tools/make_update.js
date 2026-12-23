#!/usr/bin/env node
// Builds a signed Lab update file (.dicelab) for the Mac app.
//   node make_update.js <dice-lab root> --lab-version <Lab version>
// - Packages src/ exactly like the app build (package_web.js build()).
// - Payload: { format, app, sequence, labVersion, created, files{path:{sha256,base64}} }
// - Signs the payload bytes with the Ed25519 key in macos/signing/ (never shipped).
// - Verifies the result with the PUBLIC key compiled into the app (UpdateKey.swift),
//   so a file this tool writes is one the app will accept.
// - Bumps macos/release.json so the next app rebuild's built-in Lab has this number.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { build, sha } = require('./package_web.js');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const ai = process.argv.indexOf('--lab-version');
const labVersion = ai > 0 ? process.argv[ai + 1] : null;
const fail = m => { console.error('UPDATE FAILED: ' + m); process.exit(1); };
if (!labVersion || !/^[\w.-]{1,64}$/.test(labVersion)) fail('give --lab-version <version>');

const keyPath = path.join(root, 'macos', 'signing', 'update-signing-key.pem');
if (!fs.existsSync(keyPath)) fail('no signing key at ' + keyPath + ' (run make_signing_key.js once)');
const privateKey = crypto.createPrivateKey(fs.readFileSync(keyPath));

// Public key the app trusts, read from the Swift source the app is compiled from.
const keySwift = fs.readFileSync(path.join(root, 'macos', 'DiceLab', 'Sources', 'UpdateKey.swift'), 'utf8');
const pubB64 = (keySwift.match(/publicKeyBase64 = "([A-Za-z0-9+/=]{44})"/) || [])[1];
if (!pubB64) fail('could not read the public key from UpdateKey.swift');
const publicKey = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519',
  x: Buffer.from(pubB64, 'base64').toString('base64url') }, format: 'jwk' });
const derived = crypto.createPublicKey(privateKey).export({ format: 'jwk' }).x;
if (derived !== Buffer.from(pubB64, 'base64').toString('base64url')) fail('signing key does not match the key built into the app');

const relPath = path.join(root, 'macos', 'release.json');
const release = JSON.parse(fs.readFileSync(relPath, 'utf8'));
const sequence = release.sequence + 1;

const { files } = build(root);
const payloadObj = { format: 1, app: 'local.dicelab.lab', sequence, labVersion,
  created: new Date().toISOString(), files: {} };
for (const p of Object.keys(files)) {
  const buf = Buffer.from(files[p][1], 'utf8');
  payloadObj.files[p] = { sha256: sha(buf), base64: buf.toString('base64') };
}
const payload = Buffer.from(JSON.stringify(payloadObj), 'utf8');
const signature = crypto.sign(null, payload, privateKey);
if (!crypto.verify(null, payload, publicKey, signature)) fail('self-check: signature did not verify with the app key');

const out = { format: 1, payload: payload.toString('base64'), signature: signature.toString('base64') };
const outPath = path.join(root, 'macos', 'updates', 'DiceLabs-update-' + sequence + '.dicelab');
fs.writeFileSync(outPath, JSON.stringify(out) + '\n');
release.sequence = sequence; release.labVersion = labVersion;
fs.writeFileSync(relPath, JSON.stringify(release) + '\n');
console.log('Wrote ' + outPath);
console.log('  update #' + sequence + ', Lab ' + labVersion + ', ' + fs.statSync(outPath).size + ' bytes, file sha256 ' + sha(fs.readFileSync(outPath)));
