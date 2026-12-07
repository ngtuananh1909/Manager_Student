const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');

const cutsceneVideos = require('../server/cutsceneVideos.cjs');
const roadmapVideos = require('../server/roadmapVideos.cjs');

function makeTempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccj-cutscene-vid-'));
  return {
    DATA_DIR: dir,
    cleanup: () => {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {}
    },
  };
}

function createMockReq(chunks, query = {}, headers = {}) {
  const req = new EventEmitter();
  req.readableEnded = false;
  req.complete = true;
  req.query = query;
  req.headers = headers;
  req.pipe = (dest) => {
    process.nextTick(() => {
      for (const ch of chunks) {
        req.emit('data', ch);
        dest.write(ch);
      }
      req.emit('end');
      dest.end();
    });
    return dest;
  };
  req.unpipe = () => {};
  return req;
}

function createMockRes() {
  return {
    statusCode: 200,
    headersSent: false,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(obj) {
      this.headersSent = true;
      this.body = obj;
      if (this._done) this._done();
      return this;
    },
    end() {
      this.headersSent = true;
      if (this._done) this._done();
    },
  };
}

test('isSafeCutsceneFileName rejects traversal and invalid extensions', () => {
  assert.equal(cutsceneVideos.isSafeCutsceneFileName('gojo_123.mp4'), true);
  assert.equal(cutsceneVideos.isSafeCutsceneFileName('sukuna.webm'), true);
  assert.equal(cutsceneVideos.isSafeCutsceneFileName('../secret.mp4'), false);
  assert.equal(cutsceneVideos.isSafeCutsceneFileName('sub/video.mp4'), false);
  assert.equal(cutsceneVideos.isSafeCutsceneFileName('sub\\video.mp4'), false);
  assert.equal(cutsceneVideos.isSafeCutsceneFileName('script.exe'), false);
  assert.equal(cutsceneVideos.isSafeCutsceneFileName(''), false);
});

test('upload rejects fake MP4 / WebM magic bytes', async () => {
  const db = makeTempDb();
  try {
    const fakePayload = Buffer.from('NOT_A_REAL_VIDEO_FILE_HEADER_123456', 'utf8');
    const req = createMockReq([fakePayload], {
      fileName: 'malicious_rename.mp4',
      acEffectId: 'ac_anime_gojo_purple',
    });
    const res = createMockRes();
    await new Promise((resolve) => {
      res._done = resolve;
      cutsceneVideos.handleUploadCutsceneVideo(db, req, res);
    });
    assert.equal(res.statusCode, 400);
    assert.ok(String(res.body?.error || '').includes('định dạng video'));
    assert.equal(cutsceneVideos.listCutsceneVideos(db).length, 0);
  } finally {
    db.cleanup();
  }
});

test('upload, update timing, list, and delete valid WebM & MP4 headers cleanly', async () => {
  const db = makeTempDb();
  try {
    // Minimal EBML WebM signature (0x1A 0x45 0xDF 0xA3)
    const webmBuf = Buffer.concat([
      Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01, 0x42, 0xf7, 0x81]),
      Buffer.from('webm-cutscene-mock-stream-bytes', 'utf8'),
    ]);

    const req = createMockReq([webmBuf], {
      fileName: 'gojo_purple.webm',
      acEffectId: 'ac_anime_gojo_purple',
      label: 'Gojo Custom Clip',
      revealAtMs: '2100',
      totalDurationMs: '4800',
      endFlashMode: 'whiteout',
    });
    const res = createMockRes();
    await new Promise((resolve) => {
      res._done = resolve;
      cutsceneVideos.handleUploadCutsceneVideo(db, req, res);
    });

    assert.equal(res.statusCode, 201);
    assert.ok(res.body?.video?.id);
    const uploaded = res.body.video;
    assert.equal(uploaded.acEffectId, 'ac_anime_gojo_purple');
    assert.equal(uploaded.revealAtMs, 2100);
    assert.equal(uploaded.totalDurationMs, 4800);
    assert.equal(uploaded.endFlashMode, 'whiteout');
    assert.ok(uploaded.streamUrl.startsWith('/api/cutscenes/videos/stream/'));

    const listed = cutsceneVideos.listCutsceneVideos(db);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].fileExists, true);

    // Check MP4 extension also passes verifyVideoMagicBytes when valid ISO BMFF ftyp header is used
    const mp4Path = path.join(db.DATA_DIR, 'sample.mp4');
    const mp4Buf = Buffer.from([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, // ftyp
      0x6d, 0x70, 0x34, 0x32, 0x00, 0x00, 0x00, 0x00,
    ]);
    fs.writeFileSync(mp4Path, mp4Buf);
    assert.equal(roadmapVideos.verifyVideoMagicBytes(mp4Path, 'sample.mp4'), true);

    // Update timing metadata
    const upd = cutsceneVideos.updateCutsceneVideo(db, uploaded.id, {
      revealAtMs: 2600,
      totalDurationMs: 5600,
      endFlashMode: 'fade',
    });
    assert.equal(upd.status, 200);
    assert.equal(upd.video.revealAtMs, 2600);
    assert.equal(upd.video.totalDurationMs, 5600);
    assert.equal(upd.video.endFlashMode, 'fade');

    // Delete & ensure file cleanup
    const del = cutsceneVideos.deleteCutsceneVideo(db, uploaded.id);
    assert.equal(del.status, 200);
    assert.equal(del.deletedFile, true);
    assert.equal(cutsceneVideos.listCutsceneVideos(db).length, 0);
  } finally {
    db.cleanup();
  }
});
