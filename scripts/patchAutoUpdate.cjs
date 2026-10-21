'use strict';

const fs = require('fs');
const path = require('path');

// 1. Patch server/updateSecurity.cjs
const secPath = path.join(__dirname, '..', 'server', 'updateSecurity.cjs');
let secCode = fs.readFileSync(secPath, 'utf8');

const oldParseFn = /function parseVersion\(value\) \{[\s\S]*?return match\.slice\(1\)\.map\(Number\);\s*\}/;
const newParseFn = `function parseVersion(value) {
  const clean = String(value || '').trim().replace(/^v/i, '');
  const match = /^(\\d+)\\.(\\d+)\\.(\\d+)/.exec(clean);
  if (!match) fail('INVALID_UPDATE_VERSION', \`Phiên bản cập nhật phải có dạng x.y.z (nhận được: "\${value}").\`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}`;

if (oldParseFn.test(secCode)) {
  secCode = secCode.replace(oldParseFn, newParseFn);
  fs.writeFileSync(secPath, secCode, 'utf8');
  console.log('✅ Patched server/updateSecurity.cjs (parseVersion)');
} else {
  console.log('ℹ️ server/updateSecurity.cjs already patched or not matched');
}

// 2. Patch server/index.cjs (/api/update/check)
const srvPath = path.join(__dirname, '..', 'server', 'index.cjs');
let srvCode = fs.readFileSync(srvPath, 'utf8');

const oldCompareInServer = /isNewer\s*=\s*force\s*\|\|\s*\(latest\.manifest\.version\s*!==\s*clientVersion\);/;
if (oldCompareInServer.test(srvCode)) {
  srvCode = srvCode.replace(oldCompareInServer, 'isNewer = force;');
  fs.writeFileSync(srvPath, srvCode, 'utf8');
  console.log('✅ Patched server/index.cjs (isNewer fallback)');
} else {
  console.log('ℹ️ server/index.cjs already patched or not matched');
}
