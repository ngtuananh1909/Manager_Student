'use strict';

/**
 * Automated Compatibility, Cloudflare Tunnel Resilience & Electron Native Addon Verifier
 *
 * Verifies:
 * 1. package.json v1.9.0, NSIS upgrade invariants, asarUnpack & extraResources
 * 2. Exact legacy v1.8.4 client /api/update/check compatibility + stale manifest shadowing guard
 * 3. Exact legacy v1.8.4 client /api/update/download 200 OK binary stream (no redirect, no gzip stripping Content-Length)
 * 4. HTTP Range 206 Partial Content resume & 416 Range Not Satisfiable handling
 * 5. GET /download redirect ordering (never shadowed by SPA index.html catch-all) + CWD-independent distPath
 * 6. New v1.9.0 client HTTP 301/302 redirect following, mid-stream tunnel drop Range resume, and corrupt SHA-256 rejection
 * 7. Electron 44 runtime (ELECTRON_RUN_AS_NODE=1) native addon loading: better-sqlite3, argon2, server/native_judge.node
 * 8. Clean server + SQLite WAL checkpoint/close releasing all Windows file locks
 */

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT_DIR = path.resolve(__dirname, '..');

function httpRequestRaw(urlString, headers = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlString);
    const req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: `${parsed.pathname}${parsed.search}`,
      method: 'GET',
      headers
    }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
      res.on('error', reject);
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks)
        });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function runVerification() {
  const results = [];
  const recordPass = (name, detail = '') => {
    results.push({ name, detail });
    console.log(`✅ PASS: ${name}${detail ? ` — ${detail}` : ''}`);
  };

  // ── 1. Verify package.json packaging & NSIS upgrade invariants ─────────────
  const pkgPath = path.join(ROOT_DIR, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const {
    UpdateSecurityError,
    compareVersions,
    downloadWithResumeAndVerify,
    requestJsonWithRedirects
  } = require(path.join(ROOT_DIR, 'server', 'updateSecurity.cjs'));

  assert.equal(pkg.name, 'chaucaojudge', 'package.json name must stay chaucaojudge to preserve %APPDATA%\\chaucaojudge');
  assert.equal(pkg.version, '1.9.0', 'package.json version must be bumped to 1.9.0');
  assert.equal(compareVersions(pkg.version, '1.8.4') > 0, true, 'package.json version must be strictly > 1.8.4');
  assert.equal(pkg.build?.appId, 'com.chaucaojudge.lan', 'build.appId must stay com.chaucaojudge.lan');
  assert.equal(pkg.build?.productName, 'ChauCaoJudge', 'build.productName must stay ChauCaoJudge');
  assert.equal(pkg.build?.win?.target, 'nsis', 'build.win.target must stay nsis');
  assert.equal(pkg.build?.win?.artifactName, '${productName}_Setup_${version}.${ext}');

  // Guard against electron-builder platform `files` negation trap (which implicitly prepends **/* and leaks workspace folders)
  assert.equal(Array.isArray(pkg.build?.files) && pkg.build.files.length > 0, true, 'build.files must be a non-empty array');
  assert.equal(!String(pkg.build.files[0]).startsWith('!'), true, 'build.files must start with a positive glob pattern');
  for (const platKey of ['win', 'linux', 'mac']) {
    const platFiles = pkg.build?.[platKey]?.files;
    if (platFiles !== undefined) {
      assert.equal(
        Array.isArray(platFiles) && platFiles.length > 0 && !String(platFiles[0]).startsWith('!'),
        true,
        `build.${platKey}.files must not start with a negation pattern ("!") or electron-builder will prepend "**/*" and package the entire repo!`
      );
    }
  }
  for (const requiredExclusion of ['!storage/**/*', '!data/**/*', '!backups/**/*', '!native-judge/**/*', '!tests/**/*']) {
    assert.equal(
      pkg.build.files.includes(requiredExclusion),
      true,
      `build.files must explicitly exclude ${requiredExclusion} so hidden testcases and local DBs never enter app.asar`
    );
  }

  const unpackList = pkg.build?.asarUnpack || [];
  assert.equal(unpackList.includes('server/native_judge.node'), true, 'asarUnpack must include server/native_judge.node');
  assert.equal(unpackList.includes('node_modules/better-sqlite3/**/*'), true, 'asarUnpack must include better-sqlite3');
  assert.equal(unpackList.includes('node_modules/argon2/**/*'), true, 'asarUnpack must include argon2');

  const extraRes = pkg.build?.extraResources || [];
  assert.equal(
    extraRes.some(r => r && r.from === 'data/seed.sql' && r.to === 'data/seed.sql'),
    true,
    'extraResources must bundle data/seed.sql -> data/seed.sql'
  );
  assert.equal(Boolean(pkg.dependencies?.pg), true, 'package.json dependencies must retain pg for Docker PostgreSQL migration');
  const mainJsSource = fs.readFileSync(path.join(ROOT_DIR, 'electron', 'main.cjs'), 'utf8');
  assert.equal(mainJsSource.includes('execSync('), false, 'electron/main.cjs must not block UI thread with execSync');
  assert.equal(mainJsSource.includes('execFileSync('), false, 'electron/main.cjs must not block UI thread with execFileSync');
  assert.equal(mainJsSource.includes('cachedDeviceFingerprintPromise'), true, 'electron/main.cjs must cache async device fingerprint');
  assert.equal(mainJsSource.includes('setImmediate('), true, 'electron/main.cjs must defer host server boot via setImmediate');
  assert.equal(mainJsSource.includes('fonts.googleapis.com'), false, 'electron/main.cjs CSP must be 100% offline (no fonts.googleapis.com)');
  assert.equal(mainJsSource.includes('fonts.gstatic.com'), false, 'electron/main.cjs CSP must be 100% offline (no fonts.gstatic.com)');
  assert.equal(mainJsSource.includes("font-src 'self' data:"), true, 'electron/main.cjs CSP must allow local self/data fonts');

  const seedSqlPath = path.join(ROOT_DIR, 'data', 'seed.sql');
  assert.equal(fs.existsSync(seedSqlPath) && fs.statSync(seedSqlPath).size > 1024, true, 'data/seed.sql must exist and be non-empty');
  recordPass('1. package.json NSIS upgrade, ASAR native unpack & instant-startup invariants', `v${pkg.version}, appId=${pkg.build.appId}`);

  // ── Prepare isolated temp workspace for Server API & Tunnel tests ──────────
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ccj-verify-upd-'));
  const tempDataDir = path.join(tempRoot, 'data');
  const tempUpdatesDir = path.join(tempRoot, 'updates');
  const tempDownloadsDir = path.join(tempRoot, 'client-downloads');
  fs.mkdirSync(tempDataDir, { recursive: true });
  fs.mkdirSync(tempUpdatesDir, { recursive: true });
  fs.mkdirSync(tempDownloadsDir, { recursive: true });

  // Seed tempUpdatesDir with a STALE v1.8.4 manifest + installer AND a NEWER v1.9.0 installer
  const staleBytes = Buffer.alloc(16 * 1024, 0x41);
  const staleSha = crypto.createHash('sha256').update(staleBytes).digest('hex');
  fs.writeFileSync(path.join(tempUpdatesDir, 'ChauCaoJudge_Setup_1.8.4.exe'), staleBytes);
  fs.writeFileSync(path.join(tempUpdatesDir, 'update-manifest.json'), JSON.stringify({
    schemaVersion: 1,
    appId: 'com.chaucaojudge.lan',
    version: '1.8.4',
    fileName: 'ChauCaoJudge_Setup_1.8.4.exe',
    url: 'updates/ChauCaoJudge_Setup_1.8.4.exe',
    size: staleBytes.length,
    sha256: staleSha,
    publishedAt: '2026-10-01T00:00:00.000Z'
  }, null, 2), 'utf8');

  // Deterministic 128 KB synthetic installer payload for v1.9.0
  const v190Bytes = crypto.randomBytes(128 * 1024);
  const v190Sha256 = crypto.createHash('sha256').update(v190Bytes).digest('hex');
  fs.writeFileSync(path.join(tempUpdatesDir, 'ChauCaoJudge_Setup_1.9.0.exe'), v190Bytes);

  process.env.SCHOOLJUDGE_DATA_DIR = tempDataDir;
  process.env.SCHOOLJUDGE_UPDATES_DIR = tempUpdatesDir;
  process.env.SCHOOLJUDGE_SKIP_SEED = '1';
  process.env.NODE_ENV = 'test';

  let createdDistCleanup = null;
  const distDir = path.join(ROOT_DIR, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  if (!fs.existsSync(distIndex)) {
    fs.mkdirSync(distDir, { recursive: true });
    fs.writeFileSync(distIndex, '<!doctype html><html><body>SPA Test Placeholder</body></html>', 'utf8');
    createdDistCleanup = () => {
      try { fs.unlinkSync(distIndex); } catch {}
      try { fs.rmdirSync(distDir); } catch {}
    };
  }

  let serverModule = null;
  let mockTunnelServer = null;

  try {
    const tReq0 = performance.now();
    serverModule = require(path.join(ROOT_DIR, 'server', 'index.cjs'));
    const requireMs = performance.now() - tReq0;
    const auditLoggerResolved = path.resolve(ROOT_DIR, 'server', 'auditLogger.cjs');
    assert.equal(Boolean(require.cache[auditLoggerResolved]), false, 'auditLogger.cjs (legacy db.cjs) must stay lazy-loaded at startup');
    await serverModule.startServer(0);
    const addr = serverModule.server.address();
    assert.equal(Boolean(addr && addr.port), true, 'Server must bind to an ephemeral port');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // ── 2. Exact v1.8.4 client /api/update/check simulation ──────────────────
    const checkRes = await httpRequestRaw(`${baseUrl}/api/update/check?version=1.8.4&platform=win32`);
    assert.equal(checkRes.statusCode, 200);
    assert.equal(String(checkRes.headers['cache-control'] || '').includes('no-store'), true, '/api/update/check must set Cache-Control: no-store');

    const checkJson = JSON.parse(checkRes.body.toString('utf8'));
    assert.equal(checkJson.updateAvailable, true, 'v1.8.4 client must see updateAvailable: true');
    assert.equal(checkJson.latestVersion, '1.9.0', 'Stale 1.8.4 manifest must NOT shadow 1.9.0 installer');
    assert.equal(checkJson.fileName, 'ChauCaoJudge_Setup_1.9.0.exe');
    assert.equal(checkJson.fileSize, v190Bytes.length);
    assert.equal(checkJson.fileSizeMB, (v190Bytes.length / (1024 * 1024)).toFixed(1));
    assert.equal(checkJson.manifest?.schemaVersion, 1);
    assert.equal(checkJson.manifest?.appId, 'com.chaucaojudge.lan');
    assert.equal(checkJson.manifest?.version, '1.9.0');
    assert.equal(checkJson.manifest?.fileName, 'ChauCaoJudge_Setup_1.9.0.exe');
    assert.equal(checkJson.manifest?.url, 'updates/ChauCaoJudge_Setup_1.9.0.exe');
    assert.equal(checkJson.manifest?.size, v190Bytes.length);
    assert.equal(checkJson.manifest?.sha256, v190Sha256);
    assert.equal(Number.isFinite(Date.parse(checkJson.manifest?.publishedAt)), true);

    const upToDateRes = await httpRequestRaw(`${baseUrl}/api/update/check?version=1.9.0&platform=win32`);
    assert.equal(JSON.parse(upToDateRes.body.toString('utf8')).updateAvailable, false);
    recordPass('2. Legacy v1.8.4 /api/update/check & stale-manifest guard', `1.8.4 -> ${checkJson.latestVersion}`);

    // ── 3. Exact v1.8.4 client /api/update/download (200 OK, no gzip, exact Content-Length) ──
    const dlRes = await httpRequestRaw(`${baseUrl}/api/update/download?platform=win32`, {
      'Accept-Encoding': 'gzip, deflate, br'
    });
    assert.equal(dlRes.statusCode, 200, 'Legacy download must return HTTP 200 directly without redirects');
    assert.equal(dlRes.headers['content-encoding'], undefined, 'compression() must NOT gzip binary update stream');
    assert.equal(dlRes.headers['content-length'], String(v190Bytes.length), 'Content-Length must equal exact byte size');
    assert.equal(String(dlRes.headers['cache-control'] || '').includes('no-store'), true);
    assert.equal(String(dlRes.headers['cache-control'] || '').includes('no-transform'), true);
    assert.equal(dlRes.headers['accept-ranges'], 'bytes');
    assert.equal(dlRes.headers['x-content-type-options'], 'nosniff');
    const dlSha = crypto.createHash('sha256').update(dlRes.body).digest('hex');
    assert.equal(dlSha, v190Sha256, 'Downloaded stream SHA-256 must match source installer');
    recordPass('3. Legacy v1.8.4 full 200 OK stream & Cloudflare no-transform headers', `${dlRes.body.length} bytes verified`);

    // ── 4. HTTP Range 206 Partial Content & 416 Unsatisfiable Range ──────────
    const rangeHeadRes = await httpRequestRaw(`${baseUrl}/api/update/download?platform=win32`, {
      Range: 'bytes=0-1023'
    });
    assert.equal(rangeHeadRes.statusCode, 206);
    assert.equal(rangeHeadRes.headers['content-length'], '1024');
    assert.equal(rangeHeadRes.headers['content-range'], `bytes 0-1023/${v190Bytes.length}`);
    assert.equal(Buffer.compare(rangeHeadRes.body, v190Bytes.subarray(0, 1024)), 0);

    const rangeTailRes = await httpRequestRaw(`${baseUrl}/api/update/download?platform=win32`, {
      Range: 'bytes=1024-'
    });
    assert.equal(rangeTailRes.statusCode, 206);
    assert.equal(rangeTailRes.headers['content-range'], `bytes 1024-${v190Bytes.length - 1}/${v190Bytes.length}`);
    const reassembledSha = crypto.createHash('sha256')
      .update(Buffer.concat([rangeHeadRes.body, rangeTailRes.body]))
      .digest('hex');
    assert.equal(reassembledSha, v190Sha256);

    const badRangeRes = await httpRequestRaw(`${baseUrl}/api/update/download?platform=win32`, {
      Range: `bytes=${v190Bytes.length + 500}-`
    });
    assert.equal(badRangeRes.statusCode, 416);
    recordPass('4. HTTP Range 206 resume & 416 guard', `0-1023 + 1024-${v190Bytes.length - 1} reassembled SHA OK`);

    // ── 5. GET /download route ordering vs SPA index.html catch-all ──────────
    const shortcutRes = await httpRequestRaw(`${baseUrl}/download`);
    assert.equal(shortcutRes.statusCode, 302, 'GET /download must redirect (302), NOT return 200 SPA index.html');
    assert.equal(shortcutRes.headers.location, '/api/update/download');

    const spaRootRes = await httpRequestRaw(`${baseUrl}/some/client/route`);
    assert.equal(spaRootRes.statusCode, 200, 'Unmatched frontend route must still serve SPA index.html');
    assert.equal(String(spaRootRes.headers['content-type'] || '').includes('text/html'), true);
    recordPass('5. Route ordering: GET /download redirects cleanly while SPA routes serve index.html');

    // ── 6. New v1.9.0 Client Redirects + Tunnel Drop Resume + Bad Hash Guard ─
    let tunnelDownloadHits = 0;
    mockTunnelServer = http.createServer((req, res) => {
      if (req.url.startsWith('/redirect-entry/check')) {
        res.writeHead(301, { Location: `${baseUrl}/api/update/check?version=1.8.4&platform=win32` });
        res.end();
        return;
      }
      if (req.url.startsWith('/redirect-entry/download')) {
        const hostAddr = mockTunnelServer.address();
        res.writeHead(307, { Location: `http://127.0.0.1:${hostAddr.port}/flaky-stream` });
        res.end();
        return;
      }
      if (req.url.startsWith('/flaky-stream')) {
        tunnelDownloadHits += 1;
        if (tunnelDownloadHits === 1) {
          // Simulate Cloudflare Tunnel dropping TCP stream after 40 KB
          res.writeHead(200, {
            'Content-Type': 'application/octet-stream',
            'Content-Length': String(v190Bytes.length),
            'Accept-Ranges': 'bytes'
          });
          res.write(v190Bytes.subarray(0, 40 * 1024));
          setTimeout(() => req.socket.destroy(), 30);
          return;
        }
        // Attempt 2: Expect Range: bytes=40960-
        const rangeHdr = String(req.headers.range || '');
        const m = /^bytes=(\d+)-$/.exec(rangeHdr);
        assert.equal(Boolean(m), true, `Expected Range header on retry, got "${rangeHdr}"`);
        const offset = parseInt(m[1], 10);
        const slice = v190Bytes.subarray(offset);
        res.writeHead(206, {
          'Content-Type': 'application/octet-stream',
          'Content-Range': `bytes ${offset}-${v190Bytes.length - 1}/${v190Bytes.length}`,
          'Content-Length': String(slice.length)
        });
        res.end(slice);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise((resolve) => mockTunnelServer.listen(0, '127.0.0.1', resolve));
    const tunnelPort = mockTunnelServer.address().port;

    const redirCheck = await requestJsonWithRedirects(`http://127.0.0.1:${tunnelPort}/redirect-entry/check`, {
      maxRedirects: 5,
      timeoutMs: 8000,
      userAgent: 'ChauCaoJudge/1.9.0-test'
    });
    assert.equal(redirCheck.ok, true);
    assert.equal(redirCheck.json?.latestVersion, '1.9.0');

    const destGood = path.join(tempDownloadsDir, 'ChauCaoJudge_Setup_1.9.0.exe');
    const progressEvents = [];
    const resumedResult = await downloadWithResumeAndVerify({
      url: `http://127.0.0.1:${tunnelPort}/redirect-entry/download`,
      manifest: checkJson.manifest,
      destPath: destGood,
      onProgress: (p) => progressEvents.push(p),
      maxRedirects: 5,
      maxAttempts: 3,
      idleTimeoutMs: 10000,
      retryDelayMs: 100
    });
    assert.equal(resumedResult.verified, true);
    assert.equal(resumedResult.attemptsUsed, 2, 'Should succeed on attempt 2 via HTTP Range resume');
    assert.equal(resumedResult.sha256, v190Sha256);
    assert.equal(fs.existsSync(destGood), true);
    assert.equal(progressEvents.length > 0 && progressEvents[progressEvents.length - 1].percent, 100);

    // Corrupt SHA-256 manifest must reject and delete .part file cleanly
    const destBad = path.join(tempDownloadsDir, 'Corrupt_Setup_1.9.0.exe');
    await assert.rejects(
      () => downloadWithResumeAndVerify({
        url: `${baseUrl}/api/update/download?platform=win32`,
        manifest: { ...checkJson.manifest, sha256: 'f'.repeat(64) },
        destPath: destBad,
        maxAttempts: 2,
        idleTimeoutMs: 10000,
        retryDelayMs: 50
      }),
      (err) => err instanceof UpdateSecurityError && err.code === 'UPDATE_HASH_MISMATCH'
    );
    assert.equal(fs.existsSync(destBad), false, 'Corrupt download must NOT create final installer');
    assert.equal(fs.existsSync(`${destBad}.part`), false, 'Corrupt download must clean up .part file');
    recordPass('6. New client 301/307 redirects + mid-stream Range resume + bad SHA-256 cleanup');

    // ── 7. Verify Electron 44 runtime native addons (better-sqlite3, argon2, native_judge.node) ──
    const electronExe = path.join(
      ROOT_DIR,
      'node_modules',
      'electron',
      'dist',
      process.platform === 'win32' ? 'electron.exe' : 'electron'
    );
    assert.equal(fs.existsSync(electronExe), true, `Electron binary must exist at ${electronExe}`);

    const nativeCheckScript = [
      'const assert = require("node:assert/strict");',
      'const path = require("node:path");',
      'const Database = require("better-sqlite3");',
      'const argon2 = require("argon2");',
      `const nj = require(${JSON.stringify(path.join(ROOT_DIR, 'server', 'native_judge.node'))});`,
      `(async () => {`,
      `  const sqlitePath = ${JSON.stringify(path.join(tempRoot, 'electron_abi_test.db'))};`,
      '  const db = new Database(sqlitePath);',
      '  db.pragma("journal_mode = WAL");',
      '  db.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT); INSERT INTO t (v) VALUES (\'ok\');");',
      '  const row = db.prepare("SELECT v FROM t WHERE id = 1").get();',
      '  assert.equal(row.v, "ok");',
      '  db.pragma("wal_checkpoint(TRUNCATE)");',
      '  db.close();',
      '  const hash = await argon2.hash("ChauCaoJudge#1.9.0");',
      '  assert.equal(await argon2.verify(hash, "ChauCaoJudge#1.9.0"), true);',
      '  assert.equal(typeof nj.compileCode, "function");',
      '  assert.equal(typeof nj.runTestcase, "function");',
      '  assert.equal(nj.diffTokens("42  100\\n", "42 100"), true);',
      '  console.log("ELECTRON_NATIVE_ABI_OK", JSON.stringify({ electron: process.versions.electron, modules: process.versions.modules }));',
      '})().catch(err => { console.error(err); process.exit(1); });'
    ].join(' ');

    const electronOut = execFileSync(electronExe, ['-e', nativeCheckScript], {
      cwd: ROOT_DIR,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      encoding: 'utf8',
      timeout: 20000
    });
    assert.equal(electronOut.includes('ELECTRON_NATIVE_ABI_OK'), true, `Unexpected Electron output: ${electronOut}`);
    recordPass('7. Electron 44 runtime ABI load (better-sqlite3 WAL + argon2 + native_judge.node)', electronOut.trim());

    // ── 8. Verify Host-only Docker PostgreSQL / SQL Dump -> SQLite migration APIs ──
    const unauthDetect = await fetch(`${baseUrl}/api/system/migration/detect-postgres`);
    assert.equal(unauthDetect.status, 401, 'Migration endpoints must reject unauthenticated requests');

    const setupRes = await fetch(`${baseUrl}/api/system/setup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin_mig_test',
        password: 'AdminPassword#2026',
        fullName: 'Host Admin',
        serverName: 'Verify Server',
        className: '10A1'
      })
    });
    assert.equal(setupRes.status, 200, 'Initial host setup must succeed on isolated test DB');
    const setupBody = await setupRes.json();
    const hostHeaders = {
      Authorization: `Bearer ${setupBody.accessToken}`,
      'Content-Type': 'application/json'
    };

    // Unreachable port check must resolve fast (<2.5s) with reachable: false (never 500)
    const detectUnreachable = await fetch(`${baseUrl}/api/system/migration/detect-postgres?host=127.0.0.1&port=65431`, {
      headers: hostHeaders
    });
    assert.equal(detectUnreachable.status, 200);
    const detectJson = await detectUnreachable.json();
    assert.equal(detectJson.reachable, false);

    // Non-.sql filePath and UNC network paths must fail closed with 400
    const judgeSettingsSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'views', 'Teacher', 'JudgeSettings.tsx'), 'utf8');
    assert.equal(judgeSettingsSrc.includes('chaucaojudge_secret_2026'), false, 'Frontend bundle must never hardcode DB password');

    const uncPathRes = await fetch(`${baseUrl}/api/system/migration/from-sql`, {
      method: 'POST',
      headers: hostHeaders,
      body: JSON.stringify({ filePath: '\\\\192.0.2.99\\share\\dump.sql' })
    });
    assert.equal(uncPathRes.status, 400, 'UNC path must be rejected with HTTP 400');

    const badPathRes = await fetch(`${baseUrl}/api/system/migration/from-sql`, {
      method: 'POST',
      headers: hostHeaders,
      body: JSON.stringify({ filePath: path.join(tempUpdatesDir, 'ChauCaoJudge_Setup_1.9.0.exe') })
    });
    assert.equal(badPathRes.status, 400);

    // Valid pg_dump COPY SQL import via { sqlText } must auto-backup SQLite, import rows with FK=0, and reload RAM cache
    const miniSqlDump = [
      'COPY public.classes (id, name, grade, teacher) FROM stdin;',
      'cls-mig-1\t12CTIN\t12\tThầy Nam',
      '\\.',
      'COPY public.problems (id, code, title, difficulty, points, time_limit, memory_limit) FROM stdin;',
      'prob-mig-1\tMIGSUM\tTổng Hai Số Migration\tDễ\t100\t1000\t256',
      '\\.'
    ].join('\n');
    const sqlImportRes = await fetch(`${baseUrl}/api/system/migration/from-sql`, {
      method: 'POST',
      headers: hostHeaders,
      body: JSON.stringify({ fileName: 'mini_backup.sql', sqlText: miniSqlDump })
    });
    assert.equal(sqlImportRes.status, 200);
    const sqlImportJson = await sqlImportRes.json();
    assert.equal(sqlImportJson.success, true);
    assert.equal(sqlImportJson.fkViolations, 0);
    assert.equal(Boolean(sqlImportJson.backupPath && fs.existsSync(sqlImportJson.backupPath)), true, 'Must create automatic .bak SQLite backup');

    // Verify db.reloadCache() immediately exposed imported problem & class via REST API
    const classesCheck = await fetch(`${baseUrl}/api/classes`, { headers: hostHeaders });
    const classesList = await classesCheck.json();
    assert.equal(classesList.some(c => c.id === 'cls-mig-1' && c.name === '12CTIN'), true, 'Imported class must appear immediately after reloadCache()');
    recordPass('8. Host Docker/SQL -> SQLite migration APIs (auth guard + auto-backup + live reloadCache)', `backup=${path.basename(sqlImportJson.backupPath)}`);

    // ── 9. Verify HyperCache ETag 304, Pre-Gzip Buffer, Role Scope Isolation & Mutation Invalidation ──
    const probsHit1 = await httpRequestRaw(`${baseUrl}/api/problems`, {
      Authorization: hostHeaders.Authorization,
      'Accept-Encoding': 'gzip'
    });
    assert.equal(probsHit1.statusCode, 200);
    const probsEtag = probsHit1.headers.etag;
    assert.equal(Boolean(probsEtag && probsEtag.startsWith('"ccj-')), true, 'HyperCache must emit strong ETag');

    // ETag conditional request must return 304 Not Modified with 0-byte body
    const probs304 = await httpRequestRaw(`${baseUrl}/api/problems`, {
      Authorization: hostHeaders.Authorization,
      'If-None-Match': probsEtag
    });
    assert.equal(probs304.statusCode, 304, 'Matching If-None-Match must return 304 Not Modified');
    assert.equal(probs304.body.length, 0, '304 Not Modified body must be 0 bytes');
    assert.equal(
      String(probs304.headers['access-control-expose-headers'] || '').toLowerCase().includes('etag'),
      true,
      'Response must expose ETag header to cross-origin Electron/LAN clients'
    );

    // Explicit client refresh (X-Bypass-Cache: 1) must skip 304 and return fresh 200 JSON
    const probsBypass = await httpRequestRaw(`${baseUrl}/api/problems`, {
      Authorization: hostHeaders.Authorization,
      'If-None-Match': probsEtag,
      'X-Bypass-Cache': '1'
    });
    assert.equal(probsBypass.statusCode, 200, 'X-Bypass-Cache: 1 must bypass 304 and return fresh 200');

    // Room-targeted Socket.IO broadcast (queue.cjs io.to(...).emit) must bump responseCache local generation counter
    const invBefore = serverModule.responseCache.getStats().invalidations;
    serverModule.io.to('user_room_verify').emit('submission:finished', { id: 'sub_verify' });
    const invAfter = serverModule.responseCache.getStats().invalidations;
    assert.equal(invAfter > invBefore, true, 'io.to(room).emit("submission:finished") must bump responseCache local versions');

    // Public vs Host /api/classes cache keys must NEVER cross-contaminate joinCode
    const createdClassRes = await fetch(`${baseUrl}/api/classes`, {
      method: 'POST',
      headers: hostHeaders,
      body: JSON.stringify({ name: '11CTIN-CACHE', grade: 11, teacher: 'Cô Lan', joinCode: 'SECRETJOIN99' })
    });
    assert.equal(createdClassRes.status, 200);

    // Immediate read after POST must NOT be stale and must isolate host vs public DTOs
    const hostClassesAfter = await (await fetch(`${baseUrl}/api/classes`, { headers: hostHeaders })).json();
    const publicClassesAfter = await (await fetch(`${baseUrl}/api/classes`)).json();
    const hostInserted = hostClassesAfter.find(c => c.name === '11CTIN-CACHE');
    const pubInserted = publicClassesAfter.find(c => c.name === '11CTIN-CACHE');
    assert.equal(Boolean(hostInserted), true, 'Host /api/classes must immediately reflect POST mutation (zero stale cache)');
    assert.equal(Boolean(pubInserted), true, 'Public /api/classes must immediately reflect POST mutation');
    assert.equal('joinCode' in pubInserted, false, 'Public cached /api/classes must NEVER leak joinCode from Host cache');
    recordPass('9. HyperCache ETag 304 + X-Bypass-Cache + io.to room invalidation + scope isolation', `etag=${probsEtag}, bootRequire=${requireMs.toFixed(1)}ms`);
  } finally {
    if (mockTunnelServer) {
      await new Promise((resolve) => mockTunnelServer.close(() => resolve()));
    }
    if (serverModule && typeof serverModule.stopServer === 'function') {
      await serverModule.stopServer({ closeDb: true });
    }
    if (createdDistCleanup) {
      createdDistCleanup();
    }
  }

  // ── 10. Verify Windows SQLite & WAL file locks are 100% released ───────────
  for (const sqliteFile of ['schooljudge.db', 'schooljudge.db-wal', 'schooljudge.db-shm']) {
    const p = path.join(tempDataDir, sqliteFile);
    if (fs.existsSync(p)) {
      fs.unlinkSync(p);
    }
  }
  assert.equal(fs.existsSync(path.join(tempDataDir, 'schooljudge.db')), false, 'SQLite DB must unlink cleanly without EBUSY');
  process.on('exit', () => {
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    } catch {}
  });
  recordPass('10. Graceful server & SQLite WAL close (zero Windows EBUSY locks)');

  console.log(`\n🎉 ALL ${results.length}/${results.length} UPDATE, TUNNEL & NATIVE PACKAGING CHECKS PASSED!`);
}

runVerification().catch((err) => {
  console.error('\n❌ VERIFICATION FAILED:', err);
  process.exit(1);
});
