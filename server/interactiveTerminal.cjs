'use strict';
// Interactive console sessions for the Olympic sandbox: compile once, then run the program as a live
// child process whose stdout/stderr stream to the student's console and whose stdin is fed keystroke
// by keystroke, exactly like running the .exe in a real terminal.
const fs = require('fs');
const path = require('path');
const { spawn, execSync } = require('child_process');
const { StringDecoder } = require('string_decoder');

const MAX_CODE_BYTES = 128 * 1024;
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const MAX_INPUT_BYTES = 1024 * 1024;
const MAX_RUN_MS = 10 * 60 * 1000;

// Force an unbuffered stdout so prompts printed with printf/cout (without flush) show up immediately,
// like on a real console. `#line 1` keeps compiler diagnostics aligned with the student's file.
const UNBUFFERED_PRELUDE =
  '#include <cstdio>\nstatic struct CcjUnbuf{CcjUnbuf(){setvbuf(stdout,NULL,_IONBF,0);}}ccjUnbufInst;\n#line 1\n';

function killTree(child) {
  if (!child || child.killed || child.exitCode !== null) return;
  try {
    if (process.platform === 'win32' && child.pid) {
      execSync(`taskkill /pid ${child.pid} /t /f`, { stdio: 'ignore' });
    } else {
      child.kill('SIGKILL');
    }
  } catch {
    try { child.kill(); } catch {}
  }
}

function attach(socket, judge) {
  let session = null;

  const cleanup = () => {
    if (!session) return;
    const s = session;
    session = null;
    clearTimeout(s.timer);
    killTree(s.child);
    if (s.subFolder) {
      setTimeout(() => {
        try { fs.rmSync(s.subFolder, { recursive: true, force: true }); } catch {}
      }, 400);
    }
  };

  socket.on('term:start', async (payload, ack) => {
    const reply = (v) => { if (typeof ack === 'function') ack(v); };
    try {
      if (session) return reply({ ok: false, error: 'Đang có một phiên console khác.' });
      const code = payload && typeof payload.code === 'string' ? payload.code : '';
      if (!code.trim()) return reply({ ok: false, error: 'Mã nguồn đang trống.' });
      if (Buffer.byteLength(code, 'utf8') > MAX_CODE_BYTES) {
        return reply({ ok: false, error: 'Mã nguồn vượt quá giới hạn 128KB.' });
      }
      const fileName = typeof payload.fileName === 'string' ? payload.fileName.slice(0, 80) : 'main.cpp';

      const placeholder = { starting: true };
      session = placeholder;
      const startedAt = Date.now();
      const id = `term_${startedAt}_${Math.random().toString(36).slice(2, 7)}`;

      const compiled = await judge.compileCode(id, UNBUFFERED_PRELUDE + code, 256, {});
      if (session !== placeholder) {
        // cancelled while compiling
        if (compiled && compiled.subFolder) {
          try { fs.rmSync(compiled.subFolder, { recursive: true, force: true }); } catch {}
        }
        return reply({ ok: false, error: 'Đã hủy.' });
      }
      if (!compiled || !compiled.success) {
        session = null;
        let raw = (compiled && compiled.error) || 'Lỗi biên dịch';
        try { raw = judge._sanitizeRawCompilerLog(raw, fileName) || raw; } catch {}
        let diagnostics = [];
        try { diagnostics = judge.parseCompilerDiagnostics(raw, fileName) || []; } catch {}
        return reply({ ok: false, compileError: true, error: raw, diagnostics });
      }

      const compilerPath = (judge._getCompilerInfo && judge._getCompilerInfo().nativeGppPath) || '';
      const compilerDir = compilerPath ? path.dirname(compilerPath) : '';
      const env = Object.assign({}, process.env, {
        PATH: compilerDir ? `${compilerDir}${path.delimiter}${process.env.PATH || ''}` : process.env.PATH,
      });
      const child = spawn(compiled.binaryPath, [], {
        cwd: compiled.subFolder,
        windowsHide: true,
        env,
        stdio: ['pipe', 'pipe', 'pipe'],
      });

      const s = {
        id,
        child,
        subFolder: compiled.subFolder,
        startedAt,
        outBytes: 0,
        inBytes: 0,
        timer: null,
        finished: false,
      };
      session = s;

      const stream = (decoder) => (buf) => {
        if (session !== s) return;
        s.outBytes += buf.length;
        if (s.outBytes > MAX_OUTPUT_BYTES) {
          socket.emit('term:data', { id, chunk: '\n[Console] Chương trình in quá nhiều dữ liệu — đã dừng.\n' });
          killTree(child);
          return;
        }
        const text = decoder.write(buf);
        if (text) socket.emit('term:data', { id, chunk: text });
      };
      const outDec = new StringDecoder('utf8');
      const errDec = new StringDecoder('utf8');
      child.stdout.on('data', stream(outDec));
      child.stderr.on('data', stream(errDec));
      child.stdin.on('error', () => {});

      s.timer = setTimeout(() => {
        socket.emit('term:data', { id, chunk: '\n[Console] Quá thời gian tối đa của phiên chạy — đã dừng.\n' });
        killTree(child);
      }, MAX_RUN_MS);

      const finish = (exitCode, signal) => {
        if (s.finished) return;
        s.finished = true;
        const tail = outDec.end() + errDec.end();
        if (tail && session === s) socket.emit('term:data', { id, chunk: tail });
        if (session === s) {
          socket.emit('term:exit', {
            id,
            exitCode: typeof exitCode === 'number' ? exitCode : signal ? 1 : 0,
            ms: Date.now() - startedAt,
          });
          cleanup();
        }
      };
      child.on('error', (err) => {
        socket.emit('term:data', { id, chunk: `\n[Console] Không chạy được chương trình: ${err.message}\n` });
        finish(1, null);
      });
      child.on('close', finish);

      return reply({ ok: true, id, compileMs: Date.now() - startedAt, warnings: compiled.warnings || '' });
    } catch (err) {
      cleanup();
      return reply({ ok: false, error: err && err.message ? err.message : 'Lỗi phiên console.' });
    }
  });

  socket.on('term:input', (payload) => {
    if (!session || !session.child || !payload || typeof payload.data !== 'string') return;
    if (payload.id && payload.id !== session.id) return;
    const bytes = Buffer.byteLength(payload.data, 'utf8');
    session.inBytes += bytes;
    if (session.inBytes > MAX_INPUT_BYTES) return;
    try { session.child.stdin.write(payload.data); } catch {}
  });

  socket.on('term:eof', (payload) => {
    if (!session || !session.child) return;
    if (payload && payload.id && payload.id !== session.id) return;
    try { session.child.stdin.end(); } catch {}
  });

  socket.on('term:kill', () => {
    if (!session) return;
    if (session.child) {
      killTree(session.child);
    } else {
      session = null;
    }
  });

  socket.on('disconnect', cleanup);
}

module.exports = { attach, UNBUFFERED_PRELUDE };
