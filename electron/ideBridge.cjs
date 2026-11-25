'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const DEFAULT_WORKSPACE_ROOT = path.join(os.homedir(), 'Documents', 'ChauCaoJudge_Workspace');
const VALID_ACTIONS = new Set(['submit', 'run', 'stress', 'focus']);

function sha256Text(text) {
  return crypto.createHash('sha256').update(String(text ?? ''), 'utf8').digest('hex');
}

/**
 * Strictly sanitize problem code so it can NEVER traverse directories.
 * Allows only [A-Za-z0-9_-], max 40 chars, fallback 'SOLUTION'.
 */
function sanitizeProblemCode(raw) {
  if (typeof raw !== 'string') return 'SOLUTION';
  const trimmed = raw.trim();
  if (!trimmed) return 'SOLUTION';
  // Reject/strip any path separators or traversal dots first, keeping only safe identifier characters
  const stripped = trimmed
    .replace(/\.\.+/g, '')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (!stripped || /^\.+$/.test(stripped)) return 'SOLUTION';
  return stripped.toUpperCase();
}

/**
 * Sanitize a single filename (e.g. input/output file) inside a problem workspace.
 */
function sanitizeSingleFileName(raw, fallback) {
  if (typeof raw !== 'string') return fallback;
  const base = path.basename(raw.trim()).replace(/[^A-Za-z0-9._-]+/g, '');
  if (!base || base === '.' || base === '..' || base.includes('..')) return fallback;
  return base.slice(0, 64);
}

function isPathInsideDir(targetPath, parentDir) {
  const resolvedParent = path.resolve(parentDir);
  const resolvedTarget = path.resolve(targetPath);
  if (process.platform === 'win32') {
    const pLow = resolvedParent.toLowerCase();
    const tLow = resolvedTarget.toLowerCase();
    return tLow === pLow || tLow.startsWith(pLow + path.sep);
  }
  return resolvedTarget === resolvedParent || resolvedTarget.startsWith(resolvedParent + path.sep);
}

function lookupCommandOnPath(commandName) {
  if (!commandName) return null;
  try {
    const tool = process.platform === 'win32' ? 'where' : 'which';
    const out = execFileSync(tool, [commandName], {
      encoding: 'utf8',
      timeout: 1200,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore']
    });
    const lines = String(out || '')
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);
    for (const candidate of lines) {
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {
    // Not found on PATH
  }
  return null;
}

function firstExistingPath(candidates) {
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function findJetBrainsClionExe() {
  const roots = [
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'JetBrains'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs')
  ].filter(Boolean);
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    try {
      const entries = fs.readdirSync(root, { withFileTypes: true });
      for (const e of entries) {
        if (e.isDirectory() && /clion/i.test(e.name)) {
          const exe = path.join(root, e.name, 'bin', 'clion64.exe');
          if (fs.existsSync(exe)) return exe;
        }
      }
    } catch {
      // Ignore permission errors
    }
  }
  return null;
}

/**
 * Auto-detect installed C++ IDEs on Windows (and basic cross-platform PATH fallback).
 * Returns [{ id, name, exePath, installed, supportsNativePlugin, description }]
 */
function detectInstalledIdes(customPaths = {}) {
  const pf = process.env.ProgramFiles || 'C:\\Program Files';
  const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');

  const resolveIde = (id, candidates, pathCmds) => {
    const customOverride = customPaths && typeof customPaths[id] === 'string' ? customPaths[id].trim() : '';
    if (customOverride && fs.existsSync(customOverride)) return customOverride;
    const direct = firstExistingPath(candidates);
    if (direct) return direct;
    for (const cmd of pathCmds) {
      const found = lookupCommandOnPath(cmd);
      if (found) return found;
    }
    return null;
  };

  const sublimeExe = resolveIde(
    'sublime',
    [
      path.join(pf, 'Sublime Text', 'sublime_text.exe'),
      path.join(pf, 'Sublime Text 3', 'sublime_text.exe'),
      path.join(localAppData, 'Sublime Text', 'sublime_text.exe')
    ],
    ['subl.exe', 'sublime_text.exe', 'subl']
  );

  const codeblocksExe = resolveIde(
    'codeblocks',
    [
      path.join(pf, 'CodeBlocks', 'codeblocks.exe'),
      path.join(pf86, 'CodeBlocks', 'codeblocks.exe')
    ],
    ['codeblocks.exe', 'codeblocks']
  );

  const devcppExe = resolveIde(
    'devcpp',
    [
      path.join(pf86, 'Embarcadero', 'Dev-Cpp', 'devcpp.exe'),
      path.join(pf86, 'Dev-Cpp', 'devcpp.exe'),
      path.join(pf, 'Dev-Cpp', 'devcpp.exe'),
      'C:\\Dev-Cpp\\devcpp.exe'
    ],
    ['devcpp.exe']
  );

  const vscodeExe = resolveIde(
    'vscode',
    [
      path.join(localAppData, 'Programs', 'Microsoft VS Code', 'Code.exe'),
      path.join(pf, 'Microsoft VS Code', 'Code.exe')
    ],
    ['code.cmd', 'code']
  );

  const clionExe =
    (customPaths?.clion && fs.existsSync(customPaths.clion) ? customPaths.clion : null) ||
    findJetBrainsClionExe() ||
    lookupCommandOnPath('clion64.exe') ||
    lookupCommandOnPath('clion');

  const notepadppExe = resolveIde(
    'notepadpp',
    [
      path.join(pf, 'Notepad++', 'notepad++.exe'),
      path.join(pf86, 'Notepad++', 'notepad++.exe')
    ],
    ['notepad++.exe']
  );

  const customExe =
    customPaths && typeof customPaths.custom === 'string' && fs.existsSync(customPaths.custom.trim())
      ? customPaths.custom.trim()
      : null;

  return [
    {
      id: 'sublime',
      name: 'Sublime Text',
      exePath: sublimeExe,
      installed: Boolean(sublimeExe),
      supportsNativePlugin: true,
      description: 'Nhẹ, siêu mượt cho thi HSG C++ • Hỗ trợ cài Build System nộp bài trực tiếp (Ctrl+B)'
    },
    {
      id: 'codeblocks',
      name: 'Code::Blocks',
      exePath: codeblocksExe,
      installed: Boolean(codeblocksExe),
      supportsNativePlugin: false,
      description: 'IDE chuẩn phòng máy thi HSG Tin học • Tự động đồng bộ khi nhấn Ctrl+S + Thanh HUD nổi'
    },
    {
      id: 'devcpp',
      name: 'Dev-C++',
      exePath: devcppExe,
      installed: Boolean(devcppExe),
      supportsNativePlugin: false,
      description: 'Quen thuộc với học sinh THCS/THPT • Đồng bộ tức thì khi lưu file + Nút Nộp Bài nổi'
    },
    {
      id: 'vscode',
      name: 'Visual Studio Code',
      exePath: vscodeExe,
      installed: Boolean(vscodeExe),
      supportsNativePlugin: true,
      description: 'Tự động tạo .vscode/tasks.json với tác vụ Nộp Bài (Submit) & Chạy Thử (Run)'
    },
    {
      id: 'clion',
      name: 'CLion',
      exePath: clionExe,
      installed: Boolean(clionExe),
      supportsNativePlugin: false,
      description: 'IDE C++ chuyên nghiệp của JetBrains • Hỗ trợ debug sâu & đồng bộ file 2 chiều'
    },
    {
      id: 'notepadpp',
      name: 'Notepad++',
      exePath: notepadppExe,
      installed: Boolean(notepadppExe),
      supportsNativePlugin: false,
      description: 'Trình soạn thảo siêu nhẹ cho máy cấu hình thấp • Tự đồng bộ code khi nhấn Ctrl+S'
    },
    {
      id: 'custom',
      name: 'IDE Tùy Chỉnh (.exe)',
      exePath: customExe,
      installed: Boolean(customExe),
      supportsNativePlugin: false,
      description: customExe
        ? `Đường dẫn đã chọn: ${customExe}`
        : 'Chọn bất kỳ file .exe nào trên máy (Geany, Vim, Zed, Cursor...)'
    }
  ];
}

function buildBridgePsCommand(port, token, action, fileArg) {
  const safePort = Number(port) || 0;
  const safeToken = String(token || '').replace(/[^a-fA-F0-9]/g, '');
  const safeAction = VALID_ACTIONS.has(action) ? action : 'submit';
  const payloadExpr = fileArg
    ? `@{ action = '${safeAction}'; filePath = '${fileArg}' } | ConvertTo-Json -Compress`
    : `@{ action = '${safeAction}' } | ConvertTo-Json -Compress`;
  return (
    `$ErrorActionPreference = 'Stop'; ` +
    `$body = (${payloadExpr}); ` +
    `Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:${safePort}/ide-bridge/action' ` +
    `-Headers @{ 'X-SJ-Bridge-Token' = '${safeToken}' } ` +
    `-ContentType 'application/json; charset=utf-8' -Body $body | Out-Null; ` +
    `Write-Host '[ChauCaoJudge] Sent action: ${safeAction}'`
  );
}

/**
 * Prepare <workspaceRoot>/<SAFE_CODE>/ with .cpp, .inp, optional gen.cpp/brute.cpp, and .vscode/tasks.json.
 */
function prepareProblemWorkspace(opts = {}) {
  const workspaceRoot = path.resolve(opts.workspaceRoot || DEFAULT_WORKSPACE_ROOT);
  const safeCode = sanitizeProblemCode(opts.problemCode);
  const workspaceDir = path.resolve(workspaceRoot, safeCode);
  if (!isPathInsideDir(workspaceDir, workspaceRoot)) {
    throw new Error('Invalid problem workspace path');
  }

  fs.mkdirSync(workspaceDir, { recursive: true });

  const solutionFileName = `${safeCode}.cpp`;
  const solutionPath = path.join(workspaceDir, solutionFileName);
  const inputFileName = sanitizeSingleFileName(opts.inputFileName, `${safeCode.toLowerCase()}.inp`);
  const outputFileName = sanitizeSingleFileName(opts.outputFileName, `${safeCode.toLowerCase()}.out`);
  const inputPath = path.join(workspaceDir, inputFileName);
  const outputPath = path.join(workspaceDir, outputFileName);
  const genPath = path.join(workspaceDir, 'gen.cpp');
  const brutePath = path.join(workspaceDir, 'brute.cpp');

  const lastWrittenHashes = opts.lastWrittenHashes instanceof Map ? opts.lastWrittenHashes : new Map();

  const initialCode =
    typeof opts.code === 'string' && opts.code.length > 0
      ? opts.code
      : `#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false);\n    cin.tie(NULL);\n    return 0;\n}\n`;

  if (opts.overwriteSolution || !fs.existsSync(solutionPath)) {
    lastWrittenHashes.set(solutionPath, sha256Text(initialCode));
    fs.writeFileSync(solutionPath, initialCode, 'utf8');
  } else {
    try {
      const existing = fs.readFileSync(solutionPath, 'utf8');
      lastWrittenHashes.set(solutionPath, sha256Text(existing));
    } catch {}
  }

  const sampleInput = typeof opts.sampleInput === 'string' ? opts.sampleInput : '';
  if (opts.overwriteInput || !fs.existsSync(inputPath)) {
    fs.writeFileSync(inputPath, sampleInput, 'utf8');
  }

  if (typeof opts.genCode === 'string' && opts.genCode.trim().length > 0 && !fs.existsSync(genPath)) {
    lastWrittenHashes.set(genPath, sha256Text(opts.genCode));
    fs.writeFileSync(genPath, opts.genCode, 'utf8');
  }
  if (typeof opts.bruteCode === 'string' && opts.bruteCode.trim().length > 0 && !fs.existsSync(brutePath)) {
    lastWrittenHashes.set(brutePath, sha256Text(opts.bruteCode));
    fs.writeFileSync(brutePath, opts.bruteCode, 'utf8');
  }

  // Generate .vscode/tasks.json pointing to loopback bridge
  const vscodeDir = path.join(workspaceDir, '.vscode');
  fs.mkdirSync(vscodeDir, { recursive: true });
  const vscodeTasksPath = path.join(vscodeDir, 'tasks.json');
  const tasksPayload = {
    version: '2.0.0',
    tasks: [
      {
        label: 'ChauCaoJudge: Nộp Bài (Submit)',
        type: 'shell',
        command: 'powershell',
        args: [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          buildBridgePsCommand(opts.bridgePort, opts.bridgeToken, 'submit', '${file}')
        ],
        group: { kind: 'build', isDefault: true },
        presentation: { reveal: 'silent', panel: 'shared' }
      },
      {
        label: 'ChauCaoJudge: Chạy Thử (Run)',
        type: 'shell',
        command: 'powershell',
        args: [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          buildBridgePsCommand(opts.bridgePort, opts.bridgeToken, 'run', '${file}')
        ],
        group: 'test',
        presentation: { reveal: 'silent', panel: 'shared' }
      }
    ]
  };
  fs.writeFileSync(vscodeTasksPath, JSON.stringify(tasksPayload, null, 2), 'utf8');

  return {
    problemCode: safeCode,
    workspaceDir,
    solutionFileName,
    solutionPath,
    inputFileName,
    inputPath,
    outputFileName,
    outputPath,
    genPath,
    brutePath,
    vscodeTasksPath,
    lastWrittenHashes
  };
}

function syncFileToWorkspace({ filePath, content, lastWrittenHashes, workspaceDir }) {
  if (!filePath || typeof filePath !== 'string') {
    throw new Error('Missing filePath');
  }
  if (workspaceDir && !isPathInsideDir(filePath, workspaceDir)) {
    throw new Error('Target file escapes problem workspace');
  }
  const text = String(content ?? '');
  const hash = sha256Text(text);
  if (lastWrittenHashes instanceof Map) {
    lastWrittenHashes.set(filePath, hash);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, text, 'utf8');
  return { ok: true, filePath, hash, bytes: Buffer.byteLength(text, 'utf8') };
}

/**
 * Bidirectional fs.watch monitor with 180ms debounce + SHA-256 self-write echo suppression.
 */
function watchProblemWorkspace({
  workspaceDir,
  problemCode,
  solutionFileName,
  outputFileName,
  lastWrittenHashes,
  debounceMs = 180,
  onChange
}) {
  const safeCode = sanitizeProblemCode(problemCode);
  const solName = (solutionFileName || `${safeCode}.cpp`).toLowerCase();
  const outName = (outputFileName || `${safeCode.toLowerCase()}.out`).toLowerCase();
  const hashes = lastWrittenHashes instanceof Map ? lastWrittenHashes : new Map();
  const timers = new Map();
  let closed = false;

  const classifyFile = (fileName) => {
    const low = String(fileName || '').toLowerCase();
    if (low === solName) return 'solution';
    if (low === 'gen.cpp') return 'gen';
    if (low === 'brute.cpp') return 'brute';
    if (low === outName) return 'output';
    return null;
  };

  const handleFileEvent = (fileName) => {
    if (closed || !fileName) return;
    const base = path.basename(String(fileName));
    const fileKind = classifyFile(base);
    if (!fileKind) return;

    const fullPath = path.join(workspaceDir, base);
    if (!isPathInsideDir(fullPath, workspaceDir)) return;

    if (timers.has(fullPath)) {
      clearTimeout(timers.get(fullPath));
    }
    const t = setTimeout(() => {
      timers.delete(fullPath);
      if (closed || !fs.existsSync(fullPath)) return;
      try {
        const stat = fs.statSync(fullPath);
        if (!stat.isFile() || stat.size > 2 * 1024 * 1024) return;
        const content = fs.readFileSync(fullPath, 'utf8');
        const hash = sha256Text(content);
        if (hashes.get(fullPath) === hash) {
          return; // Self-write echo suppression!
        }
        hashes.set(fullPath, hash);
        if (typeof onChange === 'function') {
          onChange({
            fileKind,
            problemCode: safeCode,
            filePath: fullPath,
            content,
            bytes: Buffer.byteLength(content, 'utf8'),
            updatedAt: new Date().toISOString()
          });
        }
      } catch {
        // File might be momentarily locked by IDE during atomic save; next event will succeed
      }
    }, Math.max(20, Number(debounceMs) || 180));
    timers.set(fullPath, t);
  };

  const watcher = fs.watch(workspaceDir, { persistent: false }, (_eventType, fileName) => {
    if (fileName) {
      handleFileEvent(fileName);
    } else {
      // Fallback on platforms/IDEs where filename is omitted: scan tracked files
      handleFileEvent(solName);
      handleFileEvent('gen.cpp');
      handleFileEvent('brute.cpp');
      handleFileEvent(outName);
    }
  });
  watcher.on('error', () => {});

  return {
    markSelfWrite(filePath, content) {
      hashes.set(filePath, sha256Text(content));
    },
    close() {
      closed = true;
      for (const t of timers.values()) clearTimeout(t);
      timers.clear();
      try { watcher.close(); } catch {}
    }
  };
}

/**
 * Local Loopback HTTP Bridge bound strictly to 127.0.0.1:0 with 32-char hex X-SJ-Bridge-Token auth.
 */
function startLoopbackBridge(onAction, { getActiveWorkspace } = {}) {
  const token = crypto.randomBytes(16).toString('hex'); // 32-char hex
  const expectedTokenBuf = Buffer.from(token, 'utf8');

  const server = http.createServer((req, res) => {
    const sendJson = (status, body) => {
      const str = JSON.stringify(body);
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      res.end(str);
    };

    const reqPath = String(req.url || '').split('?')[0];
    if (req.method !== 'POST' || reqPath !== '/ide-bridge/action') {
      return sendJson(404, { ok: false, error: 'Not found' });
    }

    const provided = String(req.headers['x-sj-bridge-token'] || '');
    const providedBuf = Buffer.from(provided, 'utf8');
    if (
      providedBuf.length !== expectedTokenBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedTokenBuf)
    ) {
      return sendJson(401, { ok: false, error: 'Unauthorized bridge token' });
    }

    const chunks = [];
    let totalBytes = 0;
    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes <= 64 * 1024) chunks.push(chunk);
    });
    req.on('end', () => {
      if (totalBytes > 64 * 1024) {
        return sendJson(413, { ok: false, error: 'Payload too large' });
      }
      let payload = null;
      try {
        payload = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
      } catch {
        return sendJson(400, { ok: false, error: 'Invalid JSON body' });
      }

      const action = String(payload?.action || '').trim().toLowerCase();
      if (!VALID_ACTIONS.has(action)) {
        return sendJson(400, { ok: false, error: 'Invalid action (expected submit|run|stress|focus)' });
      }

      let latestContent = null;
      let resolvedFilePath = null;
      const activeWs = typeof getActiveWorkspace === 'function' ? getActiveWorkspace() : null;
      const candidatePath = typeof payload?.filePath === 'string' && payload.filePath.trim()
        ? payload.filePath.trim()
        : activeWs?.solutionPath || null;

      if (candidatePath && activeWs?.workspaceDir && isPathInsideDir(candidatePath, activeWs.workspaceDir)) {
        try {
          if (fs.existsSync(candidatePath)) {
            const stat = fs.statSync(candidatePath);
            if (stat.isFile() && stat.size <= 2 * 1024 * 1024) {
              latestContent = fs.readFileSync(candidatePath, 'utf8');
              resolvedFilePath = candidatePath;
            }
          }
        } catch {}
      }

      try {
        if (typeof onAction === 'function') {
          onAction({
            action,
            filePath: resolvedFilePath,
            content: latestContent,
            problemCode: activeWs?.problemCode || null,
            source: 'loopback-http'
          });
        }
      } catch (err) {
        return sendJson(500, { ok: false, error: err.message || 'Action handler error' });
      }

      return sendJson(200, { ok: true, action });
    });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({
        port,
        token,
        url: `http://127.0.0.1:${port}/ide-bridge/action`,
        close: () =>
          new Promise((resClose) => {
            try {
              server.close(() => resClose());
            } catch {
              resClose();
            }
          })
      });
    });
  });
}

/**
 * Install native Sublime Text Build System (ChauCaoJudge.sublime-build)
 * with Compile & Run Local (g++), Submit to ChauCaoJudge, and Run Custom Test variants.
 */
function installSublimePlugin({ port, token, userPackagesDir } = {}) {
  let targetDir = userPackagesDir ? path.resolve(userPackagesDir) : null;
  if (!targetDir) {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    const candidates = [
      path.join(appData, 'Sublime Text', 'Packages', 'User'),
      path.join(appData, 'Sublime Text 3', 'Packages', 'User')
    ];
    targetDir = candidates.find(d => fs.existsSync(path.dirname(path.dirname(d)))) || candidates[0];
  }

  fs.mkdirSync(targetDir, { recursive: true });
  const filePath = path.join(targetDir, 'ChauCaoJudge.sublime-build');

  const buildConfig = {
    shell_cmd: 'g++ -std=c++17 -O2 -Wall "${file}" -o "${file_path}/${file_base_name}.exe" && "${file_path}/${file_base_name}.exe"',
    file_regex: '^(..[^:]*):([0-9]+):?([0-9]+)?:? (.*)$',
    working_dir: '${file_path}',
    selector: 'source.c++',
    variants: [
      {
        name: 'Compile & Run Local (g++)',
        shell_cmd: 'g++ -std=c++17 -O2 -Wall "${file}" -o "${file_path}/${file_base_name}.exe" && "${file_path}/${file_base_name}.exe"'
      },
      {
        name: 'Submit to ChauCaoJudge',
        cmd: [
          'powershell',
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          buildBridgePsCommand(port, token, 'submit', '$file')
        ]
      },
      {
        name: 'Run Custom Test on ChauCaoJudge',
        cmd: [
          'powershell',
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-Command',
          buildBridgePsCommand(port, token, 'run', '$file')
        ]
      }
    ]
  };

  fs.writeFileSync(filePath, JSON.stringify(buildConfig, null, 2), 'utf8');
  return { ok: true, filePath, installedDir: targetDir };
}

const SHELL_METACHAR_RE = /[&|<>^%\r\n"`]/;

function spawnExternalIde({ exePath, workspaceDir, solutionPath, ideId }) {
  if (!exePath || !fs.existsSync(exePath)) {
    throw new Error('Không tìm thấy tệp thực thi của IDE trên máy.');
  }
  let resolvedExe = path.resolve(exePath);

  // If VS Code resolved to bin\code.cmd, prefer sibling Code.exe directly so shell: false is used!
  if (/\.(cmd|bat)$/i.test(resolvedExe) && ideId === 'vscode') {
    const siblingCodeExe = path.resolve(path.dirname(resolvedExe), '..', 'Code.exe');
    if (fs.existsSync(siblingCodeExe)) {
      resolvedExe = siblingCodeExe;
    }
  }

  const rawArgs =
    ideId === 'vscode' || ideId === 'sublime'
      ? [workspaceDir, solutionPath].filter(Boolean)
      : [solutionPath].filter(Boolean);

  const isBatchWrapper = /\.(cmd|bat)$/i.test(resolvedExe);
  if (isBatchWrapper) {
    if (SHELL_METACHAR_RE.test(resolvedExe) || rawArgs.some(a => SHELL_METACHAR_RE.test(String(a)))) {
      throw new Error('Từ chối khởi chạy trình bao bọc batch chứa ký tự điều khiển shell không an toàn.');
    }
    const quotedExe = `"${resolvedExe}"`;
    const quotedArgs = rawArgs.map(a => `"${String(a)}"`);
    const child = spawn(quotedExe, quotedArgs, {
      cwd: workspaceDir || path.dirname(resolvedExe),
      detached: true,
      stdio: 'ignore',
      shell: true,
      windowsHide: false
    });
    child.unref();
    return { ok: true, pid: child.pid || null };
  }

  const child = spawn(resolvedExe, rawArgs, {
    cwd: workspaceDir || path.dirname(resolvedExe),
    detached: true,
    stdio: 'ignore',
    shell: false,
    windowsHide: false
  });
  child.unref();
  return { ok: true, pid: child.pid || null };
}

module.exports = {
  DEFAULT_WORKSPACE_ROOT,
  VALID_ACTIONS,
  sha256Text,
  sanitizeProblemCode,
  sanitizeSingleFileName,
  isPathInsideDir,
  detectInstalledIdes,
  prepareProblemWorkspace,
  syncFileToWorkspace,
  watchProblemWorkspace,
  startLoopbackBridge,
  installSublimePlugin,
  spawnExternalIde
};
