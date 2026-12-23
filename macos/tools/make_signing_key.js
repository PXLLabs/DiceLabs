#!/usr/bin/env node
// One-time: creates the Ed25519 update-signing key and writes the PUBLIC half into
// DiceLab/Sources/UpdateKey.swift. Refuses to overwrite an existing key, because
// apps already built would then reject every new update.
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..', '..'));
const keyPath = path.join(root, 'macos', 'signing', 'update-signing-key.pem');
if (fs.existsSync(keyPath)) { console.error('Key already exists; not overwriting: ' + keyPath); process.exit(1); }
const { privateKey, publicKey } = crypto.generateKeyPairSync('ed25519');
fs.mkdirSync(path.dirname(keyPath), { recursive: true });
fs.writeFileSync(keyPath, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
const raw = Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url');
fs.writeFileSync(path.join(root, 'macos', 'DiceLab', 'Sources', 'UpdateKey.swift'),
  '// GENERATED once by macos/tools/make_signing_key.js. Public half of the Lab update\n' +
  '// signing key: the app installs an update only if it is signed by the matching private key.\n' +
  'enum UpdateKey {\n    static let publicKeyBase64 = "' + raw.toString('base64') + '"\n}\n');
console.log('Created signing key and UpdateKey.swift; public key ' + raw.toString('base64'));
