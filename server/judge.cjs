'use strict';

const fs = require('fs');
const path = require('path');
const { execSync, spawn, spawnSync } = require('child_process');
const os = require('os');
const crypto = require('crypto');

let nativeJudge = null;
try {
  nativeJudge = require('./native_judge.node');
} catch (e1) {
  try {
    nativeJudge = require('../native-judge/native_judge.node');
  } catch (e2) {}
}
if (nativeJudge) {
  console.log('🚀 [Native Judge] Đã nạp thành công Rust Win32 Sandbox Addon (NAPI-RS)!');
} else {
  console.warn('⚠️ [Native Judge] Không nạp được Rust Addon, sử dụng cơ chế fallback Node.js spawn/Docker.');
}

// ---------------------------------------------------------------------------
// Docker image used for all compilation and execution.
// The image must be pre-pulled on the host. Judge fails closed if unavailable.
// ---------------------------------------------------------------------------
const DOCKER_IMAGE = 'gcc:13-bookworm';

// ---------------------------------------------------------------------------
// Resource ceilings (Docker flags). These are upper bounds; per-problem limits
// are enforced by the watchdog timer and output cap inside the container.
// ---------------------------------------------------------------------------
const DOCKER_MEMORY_BYTES = 5120 * 1024 * 1024; // 5120 MiB (5 GB) hard ceiling
const DOCKER_SWAP_BYTES = 5120 * 1024 * 1024;   // swap = memory (disable extra swap)
const DOCKER_CPU_QUOTA = 100000;                  // 1 CPU core (period=100000)
const DOCKER_PIDS_LIMIT = 64;
const OUTPUT_CAP_BYTES = 4 * 1024 * 1024;        // 4 MiB per test output cap

class JudgeEngine {
  constructor() {
    this.tempDir = path.join(os.tmpdir(), 'schooljudge_runner');
    try {
      fs.mkdirSync(this.tempDir, { recursive: true });
    } catch (e) {
      this.tempDir = path.join(process.cwd(), '.temp_runner');
      fs.mkdirSync(this.tempDir, { recursive: true });
    }
    this._compilerInfo = null; // lazy
  }

  // ── Compiler detection ────────────────────────────────────────────────────

  detectCompilers() {
    let hasDocker = false;
    let dockerVersion = '';
    let imageAvailable = false;
    let hasNativeGpp = false;
    let nativeGppPath = '';
    let nativeGppVersion = '';

    try {
      const out = execSync('docker --version', {
        timeout: 3000,
        stdio: ['ignore', 'pipe', 'ignore']
      }).toString().trim();
      hasDocker = true;
      dockerVersion = out;
    } catch (e) {
      hasDocker = false;
    }

    if (hasDocker) {
      try {
        execSync(`docker image inspect ${DOCKER_IMAGE}`, {
          timeout: 5000,
          stdio: ['ignore', 'ignore', 'ignore']
        });
        imageAvailable = true;
      } catch (e) {
        imageAvailable = false;
      }
    }

    const candidatePaths = [
      path.join(process.cwd(), 'toolchain', 'w64devkit', 'bin', 'g++.exe'),
      path.join(process.cwd(), 'toolchain', 'bin', 'g++.exe'),
      'g++',
      'C:\\w64devkit\\bin\\g++.exe',
      'C:\\MinGW\\bin\\g++.exe',
      'C:\\Program Files\\CodeBlocks\\MinGW\\bin\\g++.exe'
    ];

    for (const p of candidatePaths) {
      try {
        if (p.includes('\\') && !fs.existsSync(p)) continue;
        const out = execSync(`"${p}" --version`, {
          timeout: 3000,
          stdio: ['ignore', 'pipe', 'ignore']
        }).toString().trim();
        hasNativeGpp = true;
        nativeGppPath = p;
        nativeGppVersion = out.split('\n')[0];
        break;
      } catch (e) {}
    }

    const hasNativeSandbox = !!nativeJudge;
    const mode = hasNativeSandbox
      ? 'rust_sandbox'
      : ((hasDocker && imageAvailable) ? 'docker' : (hasNativeGpp ? 'native' : 'none'));

    return {
      mode,
      hasNativeSandbox,
      sandboxEngine: hasNativeSandbox ? 'Rust Win32 Job Object (NAPI-RS)' : (mode === 'docker' ? 'Docker Sandbox' : (hasNativeGpp ? 'Native Spawn' : 'None')),
      mode,
      hasDocker,
      dockerVersion,
      imageAvailable,
      dockerImage: DOCKER_IMAGE,
      hasNativeGpp,
      nativeGppPath,
      nativeGppVersion,
      platform: process.platform
    };
  }

  getDiagnostics() {
    this._compilerInfo = this.detectCompilers();
    return this._compilerInfo;
  }

  _getCompilerInfo() {
    if (!this._compilerInfo) {
      this._compilerInfo = this.detectCompilers();
    }
    return this._compilerInfo;
  }

  // ── Output normalisation ──────────────────────────────────────────────────

  normalizeOutput(str) {
    if (!str) return '';
    return str
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .map(line => line.trimEnd())
      .join('\n')
      .trim();
  }

  // ── Line-level diff (LCS-based) ───────────────────────────────────────────

  computeDiff(actualStr, expectedStr, maxLines = 150) {
    const actualLines = actualStr.split('\n');
    const expectedLines = expectedStr.split('\n');
    const am = Math.min(actualLines.length, 500);
    const en = Math.min(expectedLines.length, 500);

    const dp = Array.from({ length: am + 1 }, () => new Int32Array(en + 1));
    for (let i = 1; i <= am; i++) {
      for (let j = 1; j <= en; j++) {
        if (actualLines[i - 1] === expectedLines[j - 1]) {
          dp[i][j] = dp[i - 1][j - 1] + 1;
        } else {
          dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
        }
      }
    }

    let i = am, j = en;
    const raw = [];
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && actualLines[i - 1] === expectedLines[j - 1]) {
        raw.push({ type: 'equal', actual: actualLines[i - 1], expected: expectedLines[j - 1], ai: i - 1, ei: j - 1 });
        i--; j--;
      } else if (j > 0 && (i === 0 || dp[i][j - 1] >= dp[i - 1][j])) {
        raw.push({ type: 'removed', expected: expectedLines[j - 1], ei: j - 1 });
        j--;
      } else {
        raw.push({ type: 'added', actual: actualLines[i - 1], ai: i - 1 });
        i--;
      }
    }
    raw.reverse();

    const normalized = [];
    let idx = 0;
    while (idx < raw.length) {
      const seg = raw[idx];
      if (seg.type === 'equal') {
        normalized.push({ type: 'equal', lineNo: (seg.ei ?? seg.ai) + 1, content: seg.expected });
        idx++;
      } else if (seg.type === 'removed') {
        if (idx + 1 < raw.length && raw[idx + 1].type === 'added') {
          const next = raw[idx + 1];
          normalized.push({ type: 'modified', lineNo: seg.ei + 1, content: next.actual, expectedContent: seg.expected });
          idx += 2;
        } else {
          normalized.push({ type: 'removed', lineNo: seg.ei + 1, content: seg.expected });
          idx++;
        }
      } else {
        if (idx + 1 < raw.length && raw[idx + 1].type === 'removed') {
          const next = raw[idx + 1];
          normalized.push({ type: 'modified', lineNo: next.ei + 1, content: seg.actual, expectedContent: next.expected });
          idx += 2;
        } else {
          normalized.push({ type: 'added', lineNo: (seg.ai ?? 0) + 1, content: seg.actual });
          idx++;
        }
      }
    }

    const totalDiffCount = normalized.filter(l => l.type !== 'equal').length;
    const truncated = normalized.length > maxLines;
    return { diff: normalized.slice(0, maxLines), truncated, totalDiffCount };
  }

  checkCodeSecurity(code) {
    if (!code || typeof code !== 'string') return null;

    // 1. Chống gọi thư viện hệ điều hành Windows / Mạng can thiệp máy chủ giáo viên
    if (/#\s*include\s*<windows\.h>/i.test(code)) {
      return 'Chính sách an toàn: Không cho phép sử dụng thư viện <windows.h> trong bài thi.';
    }
    if (/#\s*include\s*<(winsock2?|sys\/socket|arpa\/inet)\.h>/i.test(code)) {
      return 'Chính sách an toàn: Không cho phép sử dụng thư viện kết nối mạng trong bài thi.';
    }

    // 2. Chống thực thi command shell nguy hiểm (system("shutdown"), popen, WinExec...)
    // Chỉ bắt khi gọi lệnh dạng hàm thực thi chuỗi ký tự, không bắt biến thông thường
    if (/\b(system|_popen|popen)\s*\(\s*["'](?!\s*pause\b)/i.test(code)) {
      return 'Chính sách an toàn: Không cho phép thực thi lệnh hệ điều hành (system/popen) trong bài thi.';
    }
    if (/\b(WinExec|ShellExecute[AW]?|CreateProcess[AW]?)\s*\(/i.test(code)) {
      return 'Chính sách an toàn: Không cho phép khởi tạo tiến trình hệ thống ngoài.';
    }

    return null;
  }

  // ── Special Judge & Custom Checker Engine ────────────────────────────────

  compareFloatOutput(actualStr, expectedStr, eps = 1e-6) {
    const actTokens = (actualStr || '').trim().split(/\s+/).filter(Boolean);
    const expTokens = (expectedStr || '').trim().split(/\s+/).filter(Boolean);

    if (actTokens.length !== expTokens.length) {
      return {
        pass: false,
        message: `Số lượng phần tử khác nhau (Nhận: ${actTokens.length}, Kỳ vọng: ${expTokens.length})`
      };
    }

    for (let i = 0; i < actTokens.length; i++) {
      const a = actTokens[i];
      const e = expTokens[i];
      const numA = Number(a);
      const numB = Number(e);

      if (!isNaN(numA) && !isNaN(numB)) {
        const diff = Math.abs(numA - numB);
        const relativeDiff = Math.abs(diff / (Math.abs(numB) > 1e-9 ? numB : 1));
        if (diff > eps && relativeDiff > eps) {
          return {
            pass: false,
            message: `Sai số tại phần tử thứ ${i + 1}: Nhận ${a}, Kỳ vọng ${e} (Sai số tuyệt đối: ${diff.toExponential(2)} > ${eps})`
          };
        }
      } else {
        if (a !== e) {
          return {
            pass: false,
            message: `Khác biệt tại phần tử thứ ${i + 1}: Nhận '${a}', Kỳ vọng '${e}'`
          };
        }
      }
    }

    return { pass: true, message: `Accepted (Special Judge: Sai số float trong giới hạn ±${eps})` };
  }

  compareUnorderedOutput(actualStr, expectedStr) {
    const actTokens = (actualStr || '').trim().split(/\s+/).filter(Boolean).sort();
    const expTokens = (expectedStr || '').trim().split(/\s+/).filter(Boolean).sort();

    if (actTokens.length !== expTokens.length) {
      return {
        pass: false,
        message: `Số lượng phần tử khác nhau (Nhận: ${actTokens.length}, Kỳ vọng: ${expTokens.length})`
      };
    }

    for (let i = 0; i < actTokens.length; i++) {
      if (actTokens[i] !== expTokens[i]) {
        return {
          pass: false,
          message: `Tập hợp đáp án không khớp. Không tìm thấy phần tử '${expTokens[i]}'`
        };
      }
    }

    return { pass: true, message: 'Accepted (Special Judge: Khớp tập hợp không phân biệt thứ tự)' };
  }

  async prepareChecker(problem, workspaceFolder) {
    if (!problem) return null;
    let checkerFile = null;
    const checkerType = String(problem.checkerType || '').toLowerCase();
    const floatEps = Number(problem.floatTolerance) || 1e-6;

    // 1. Dò tìm file checker trong thư mục testcase của bài tập
    const candidates = [
      path.join(__dirname, '..', 'storage', 'testcases', problem.id || ''),
      path.join('D:\\Manager_Student', 'storage', 'testcases', problem.id || ''),
      path.join(process.cwd(), 'storage', 'testcases', problem.id || '')
    ];
    const probStorageDir = candidates.find(d => fs.existsSync(d));
    if (probStorageDir) {
      const exts = ['.cpp', '.cc', '.py', '.pas'];
      for (const ext of exts) {
        const p = path.join(probStorageDir, `checker${ext}`);
        if (fs.existsSync(p)) {
          checkerFile = p;
          break;
        }
      }
    }

    // 2. Nếu có mã nguồn checker trực tiếp trong problem object
    if (!checkerFile && problem.checkerCode && typeof problem.checkerCode === 'string' && problem.checkerCode.trim()) {
      checkerFile = path.join(workspaceFolder, 'checker.cpp');
      fs.writeFileSync(checkerFile, problem.checkerCode, 'utf8');
    }

    // 3. Biên dịch hoặc cấu hình Checker thực thi
    if (checkerFile) {
      const ext = path.extname(checkerFile).toLowerCase();
      if (ext === '.cpp' || ext === '.cc') {
        const binExt = process.platform === 'win32' ? '.exe' : '';
        const checkerBin = path.join(workspaceFolder, `checker${binExt}`);
        const info = this._getCompilerInfo();
        const compiler = info.nativeGppPath || 'g++';
        try {
          execSync(`"${compiler}" -O2 -std=c++17 -o "${checkerBin}" "${checkerFile}"`, {
            timeout: 10000,
            stdio: 'pipe'
          });
          return { type: 'executable', binary: checkerBin };
        } catch (cErr) {
          if (info.mode === 'docker') {
            try {
              fs.copyFileSync(checkerFile, path.join(workspaceFolder, 'checker_src.cpp'));
              execSync(`docker run --rm --network=none -v "${workspaceFolder}:/work" -w /work ${DOCKER_IMAGE} g++ -O2 -std=c++17 -o /work/checker_bin /work/checker_src.cpp`, {
                timeout: 10000,
                stdio: 'pipe'
              });
              return { type: 'docker', binary: '/work/checker_bin', hostDir: workspaceFolder };
            } catch (dErr) {}
          }
        }
      } else if (ext === '.py') {
        return { type: 'python', script: checkerFile };
      }
    }

    if (checkerType === 'float' || problem.floatTolerance !== undefined) {
      return { type: 'float', eps: floatEps };
    }
    if (checkerType === 'unordered') {
      return { type: 'unordered' };
    }

    return null;
  }

  async runCustomChecker(checkerInfo, inputData, userOutput, expectedOutput, tempFolder) {
    if (!checkerInfo) return null;

    if (checkerInfo.type === 'float') {
      return this.compareFloatOutput(userOutput, expectedOutput, checkerInfo.eps);
    }
    if (checkerInfo.type === 'unordered') {
      return this.compareUnorderedOutput(userOutput, expectedOutput);
    }

    // Standard Testlib / Themis CLI: checker <input_file> <output_file> <answer_file>
    const inPath = path.join(tempFolder, 'test_in.tmp');
    const outPath = path.join(tempFolder, 'test_user_out.tmp');
    const ansPath = path.join(tempFolder, 'test_ans.tmp');

    try {
      fs.writeFileSync(inPath, inputData || '', 'utf8');
      fs.writeFileSync(outPath, userOutput || '', 'utf8');
      fs.writeFileSync(ansPath, expectedOutput || '', 'utf8');

      if (checkerInfo.type === 'executable') {
        const res = spawnSync(checkerInfo.binary, [inPath, outPath, ansPath], {
          timeout: 4000,
          encoding: 'utf8',
          windowsHide: true
        });
        const passed = res.status === 0;
        const msg = (res.stderr || res.stdout || '').trim();
        return {
          pass: passed,
          message: msg || (passed ? 'Accepted (Special Judge)' : 'Wrong Answer (Special Judge)')
        };
      } else if (checkerInfo.type === 'python') {
        const res = spawnSync('python', [checkerInfo.script, inPath, outPath, ansPath], {
          timeout: 4000,
          encoding: 'utf8',
          windowsHide: true
        });
        const passed = res.status === 0;
        const msg = (res.stderr || res.stdout || '').trim();
        return {
          pass: passed,
          message: msg || (passed ? 'Accepted (Special Judge Python)' : 'Wrong Answer (Special Judge Python)')
        };
      } else if (checkerInfo.type === 'docker') {
        const res = spawnSync('docker', [
          'run', '--rm', '--network=none',
          '-v', `${checkerInfo.hostDir}:/work`,
          '-w', '/work',
          DOCKER_IMAGE,
          checkerInfo.binary, '/work/test_in.tmp', '/work/test_user_out.tmp', '/work/test_ans.tmp'
        ], {
          timeout: 5000,
          encoding: 'utf8',
          windowsHide: true
        });
        const passed = res.status === 0;
        const msg = (res.stderr || res.stdout || '').trim();
        return {
          pass: passed,
          message: msg || (passed ? 'Accepted (Special Judge Docker)' : 'Wrong Answer (Special Judge Docker)')
        };
      }
    } catch (e) {
      return { pass: false, message: `Lỗi thực thi Special Judge: ${e.message}` };
    } finally {
      try { if (fs.existsSync(inPath)) fs.unlinkSync(inPath); } catch (e) {}
      try { if (fs.existsSync(outPath)) fs.unlinkSync(outPath); } catch (e) {}
      try { if (fs.existsSync(ansPath)) fs.unlinkSync(ansPath); } catch (e) {}
    }

    return null;
  }

  // ── Unified Compile Code (Docker or Native G++) ──────────────────────────

  async compileCode(subId, code, memoryLimitMb = 256) {
    // 🛡️ BẢO MẬT: Kiểm tra chính sách an toàn tĩnh trước khi biên dịch (bảo vệ máy chủ giáo viên)
    const secViolation = this.checkCodeSecurity(code);
    if (secViolation) {
      return { success: false, error: secViolation };
    }

    if (nativeJudge) {
      try {
        const subFolder = path.join(this.tempDir, `sub_${subId}_${crypto.randomBytes(4).toString('hex')}`);
        fs.mkdirSync(subFolder, { recursive: true });
        const res = await nativeJudge.compileCode({
          sourceCode: code,
          workingDir: subFolder,
          memoryLimitMb: Number(memoryLimitMb) || 256,
          compilerPath: this._getCompilerInfo().nativeGppPath || undefined,
        });
        if (res.success && res.binaryPath) {
          return { success: true, binaryPath: res.binaryPath, subFolder: res.subFolder || subFolder };
        } else {
          return { success: false, error: res.error || 'Lỗi biên dịch' };
        }
      } catch (err) {
        console.error('Rust native compile error, falling back:', err);
      }
    }

    const info = this._getCompilerInfo();
    if (info.mode === 'docker') {
      return this.compileCodeDocker(subId, code);
    }
    return this.compileCodeNative(subId, code);
  }

  async compileCodeNative(subId, code) {
    const subFolder = path.join(this.tempDir, `sub_${subId}_${crypto.randomBytes(4).toString('hex')}`);
    fs.mkdirSync(subFolder, { recursive: true });

    const sourcePath = path.join(subFolder, 'solution.cpp');
    const binaryExt = process.platform === 'win32' ? '.exe' : '';
    const binaryPath = path.join(subFolder, `solution${binaryExt}`);
    fs.writeFileSync(sourcePath, code, 'utf8');

    const compiler = this._getCompilerInfo().nativeGppPath || 'g++';
    const compilerDir = path.dirname(compiler);
    const env = Object.assign({}, process.env, {
      PATH: compilerDir + (process.platform === 'win32' ? ';' : ':') + (process.env.PATH || '')
    });
    const compileArgs = ['-O2', '-std=c++17', '-o', binaryPath, sourcePath];

    return new Promise((resolve) => {
      let stderr = '';
      const child = spawn(compiler, compileArgs, {
        cwd: subFolder,
        windowsHide: true,
        env,
        stdio: ['ignore', 'ignore', 'pipe']
      });

      const timer = setTimeout(() => {
        try { child.kill('SIGKILL'); } catch (e) {}
        fs.rmSync(subFolder, { recursive: true, force: true });
        resolve({ success: false, error: 'Compile timeout (10 000 ms)' });
      }, 10000);

      child.stderr.on('data', (d) => {
        if (stderr.length < 64 * 1024) stderr += d.toString();
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        fs.rmSync(subFolder, { recursive: true, force: true });
        resolve({ success: false, error: `g++ spawn failed: ${err.message}` });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        if (code !== 0 || !fs.existsSync(binaryPath)) {
          fs.rmSync(subFolder, { recursive: true, force: true });
          resolve({ success: false, error: stderr || `g++ exited with code ${code}` });
        } else {
          resolve({ success: true, binaryPath, subFolder });
        }
      });
    });
  }

  async compileCodeDocker(subId, code) {
    const subFolder = path.join(this.tempDir, `sub_${subId}_${crypto.randomBytes(4).toString('hex')}`);
    fs.mkdirSync(subFolder, { recursive: true });

    const sourcePath = path.join(subFolder, 'solution.cpp');
    fs.writeFileSync(sourcePath, code, 'utf8');

    const containerName = `judge_cmp_${subId}_${crypto.randomBytes(4).toString('hex')}`;
    const compileArgs = [
      'run', '--rm',
      '--name', containerName,
      '--stop-timeout=1',
      '--network=none',
      '--read-only',
      `--tmpfs=/tmp:size=64m`,
      `--volume=${subFolder}:/work:rw`,
      `--workdir=/work`,
      `--memory=${DOCKER_MEMORY_BYTES}`,
      `--memory-swap=${DOCKER_SWAP_BYTES}`,
      `--cpus=1`,
      `--pids-limit=${DOCKER_PIDS_LIMIT}`,
      '--security-opt=no-new-privileges',
      '--user=65534:65534',
      '--cap-drop=ALL',
      DOCKER_IMAGE,
      'g++', '-O2', '-std=c++17', '-o', '/work/solution', '/work/solution.cpp'
    ];

    return new Promise((resolve) => {
      let stderr = '';
      const child = spawn('docker', compileArgs, {
        stdio: ['ignore', 'ignore', 'pipe']
      });

      const timer = setTimeout(() => {
        try { child.kill('SIGKILL'); } catch (e) {}
        try { execSync(`docker rm -f ${containerName}`, { stdio: 'ignore', timeout: 3000 }); } catch (e) {}
        fs.rmSync(subFolder, { recursive: true, force: true });
        resolve({ success: false, error: 'Compile timeout (10 000 ms)' });
      }, 10000);

      child.stderr.on('data', (d) => {
        if (stderr.length < 64 * 1024) stderr += d.toString();
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        fs.rmSync(subFolder, { recursive: true, force: true });
        resolve({ success: false, error: `docker spawn failed: ${err.message}` });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        const binaryPath = path.join(subFolder, 'solution');
        if (code !== 0 || !fs.existsSync(binaryPath)) {
          fs.rmSync(subFolder, { recursive: true, force: true });
          resolve({ success: false, error: stderr || `g++ exited ${code}` });
        } else {
          resolve({ success: true, binaryPath, subFolder });
        }
      });
    });
  }

  // ── Unified runSingleTest (Docker or Native) ──────────────────────────────

  async runSingleTest(binaryPath, subFolder, inputData, timeLimitMs, memoryLimitMb, problemCode = '', requireFreopen = false) {
    if (nativeJudge && process.platform === 'win32') {
      try {
        const runOpts = {
          executablePath: binaryPath,
          workingDir: subFolder,
          inputData: inputData || '',
          timeLimitMs: Math.max(50, Number(timeLimitMs) || 1000),
          memoryLimitMb: Math.max(16, Number(memoryLimitMb) || 256),
          requireFreopen: !!requireFreopen,
        };
        if (problemCode) runOpts.problemCode = String(problemCode).trim();
        const res = await nativeJudge.runTestcase(runOpts);

        const statusMap = {
          'AC': 'OK',
          'OK': 'OK',
          'TLE': 'TLE',
          'MLE': 'MLE',
          'RE': 'RE',
          'WA': 'WA',
        };

        let status = statusMap[res.verdict] || 'RE';
        let message = null;
        if (status === 'TLE') {
          message = `Chạy quá thời gian quy định (${timeLimitMs}ms - CPU: ${res.cpuTimeMs}ms)`;
        } else if (status === 'MLE') {
          message = `Vượt giới hạn bộ nhớ (${memoryLimitMb} MiB - Thực tế: ${Math.round(res.memoryKb / 1024)} MiB)`;
        } else if (status === 'RE') {
          message = `Runtime Error (exit ${res.exitCode}): ${res.stderr || 'Lỗi thực thi'}`;
        } else if (status === 'WA') {
          message = 'Quy chế thi bắt buộc dùng freopen. Không tìm thấy tệp đầu ra (.out).';
        }

        return {
          status,
          time: res.cpuTimeMs,
          memory: Math.round(res.memoryKb / 1024),
          output: res.outputPreview || '',
          message,
        };
      } catch (err) {
        console.error('Rust native runTestcase error, falling back:', err);
      }
    }

    const info = this._getCompilerInfo();
    if (info.mode === 'docker') {
      return this.runSingleTestDocker(binaryPath, subFolder, inputData, timeLimitMs, memoryLimitMb, problemCode, requireFreopen);
    }
    return this.runSingleTestNative(binaryPath, subFolder, inputData, timeLimitMs, memoryLimitMb, problemCode, requireFreopen);
  }

  async runSingleTestNative(binaryPath, subFolder, inputData, timeLimitMs, memoryLimitMb, problemCode = '', requireFreopen = false) {
    const codeName = problemCode ? problemCode.trim() : '';

    const candidateNames = new Set();
    if (codeName) {
      candidateNames.add(codeName);
      candidateNames.add(codeName.toLowerCase());
      candidateNames.add(codeName.toUpperCase());
    }

    try {
      const srcPath = path.join(subFolder, 'solution.cpp');
      if (fs.existsSync(srcPath)) {
        const srcContent = fs.readFileSync(srcPath, 'utf8');
        const taskMatch = srcContent.match(/#define\s+TASK\s+["']([^"'\\]+)["']/i);
        if (taskMatch && taskMatch[1]) {
          candidateNames.add(taskMatch[1]);
          candidateNames.add(taskMatch[1].toLowerCase());
          candidateNames.add(taskMatch[1].toUpperCase());
        }
        const freopenMatches = srcContent.matchAll(/freopen\s*\(\s*["']([^"'\\]+)\.inp["']/gi);
        for (const fm of freopenMatches) {
          if (fm && fm[1]) {
            candidateNames.add(fm[1]);
            candidateNames.add(fm[1].toLowerCase());
            candidateNames.add(fm[1].toUpperCase());
          }
        }
      }
    } catch (e) {}

    try {
      const files = fs.readdirSync(subFolder);
      for (const f of files) {
        if (f.toLowerCase().endsWith('.out')) {
          try { fs.unlinkSync(path.join(subFolder, f)); } catch (e) {}
        }
      }
    } catch (e) {}

    const createdInpPaths = [];
    const writeInp = (filename) => {
      try {
        const p = path.join(subFolder, filename);
        fs.writeFileSync(p, inputData, 'utf8');
        createdInpPaths.push(p);
      } catch (e) {}
    };

    writeInp('.inp');
    writeInp('.INP');
    for (const name of candidateNames) {
      writeInp(`${name}.inp`);
      writeInp(`${name}.INP`);
    }

    return new Promise((resolve) => {
      const startTime = process.hrtime.bigint();
      let stdout = '';
      let stderr = '';
      let isTimeout = false;
      let killed = false;

      const compiler = this._getCompilerInfo().nativeGppPath || '';
      const compilerDir = compiler ? path.dirname(compiler) : '';
      const env = Object.assign({}, process.env, {
        PATH: compilerDir ? `${compilerDir};${process.env.PATH || ''}` : process.env.PATH
      });

      const child = spawn(binaryPath, [], {
        cwd: subFolder,
        windowsHide: true,
        env,
        stdio: ['pipe', 'pipe', 'pipe']
      });

      const timer = setTimeout(() => {
        isTimeout = true;
        killed = true;
        try {
          if (process.platform === 'win32' && child.pid) {
            execSync(`taskkill /pid ${child.pid} /t /f`, { stdio: 'ignore' });
          } else {
            child.kill('SIGKILL');
          }
        } catch (e) {}
      }, timeLimitMs + 500);

      try {
        child.stdin.write(inputData);
        child.stdin.end();
      } catch (e) {}

      child.stdout.on('data', (chunk) => {
        if (stdout.length < OUTPUT_CAP_BYTES) stdout += chunk.toString();
      });

      child.stderr.on('data', (chunk) => {
        if (stderr.length < 8 * 1024) stderr += chunk.toString();
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        const durationMs = Number((process.hrtime.bigint() - startTime) / 1000000n);
        resolve({ status: 'RE', error: err.message, time: durationMs, memory: 0, output: stdout });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        const durationMs = Math.max(1, Number((process.hrtime.bigint() - startTime) / 1000000n));

        let effectiveOutput = stdout;
        let foundOutFile = false;

        try {
          const files = fs.readdirSync(subFolder);
          const outFiles = files.filter(f => f.toLowerCase().endsWith('.out'));
          for (const ofile of outFiles) {
            const outPath = path.join(subFolder, ofile);
            if (fs.existsSync(outPath) && fs.statSync(outPath).isFile()) {
              const fc = fs.readFileSync(outPath, 'utf8');
              foundOutFile = true;
              if (fc.length > 0 || !effectiveOutput.trim()) {
                effectiveOutput = fc;
                break;
              }
            }
          }
        } catch (e) {}

        for (const p of createdInpPaths) {
          try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch (e) {}
        }
        try {
          const files = fs.readdirSync(subFolder);
          for (const f of files) {
            if (f.toLowerCase().endsWith('.out') || f.toLowerCase().endsWith('.inp') || f === '.inp' || f === '.out') {
              try { fs.unlinkSync(path.join(subFolder, f)); } catch (e) {}
            }
          }
        } catch (e) {}

        if (requireFreopen && !foundOutFile) {
          return resolve({
            status: 'WA', time: durationMs, memory: 0, output: effectiveOutput,
            message: `Quy chế thi bắt buộc dùng freopen. Không tìm thấy tệp đầu ra (.out).`
          });
        }

        if (isTimeout) {
          return resolve({
            status: 'TLE', time: timeLimitMs, memory: memoryLimitMb || 0,
            output: effectiveOutput,
            message: `Chạy quá thời gian quy định (${timeLimitMs}ms)`
          });
        }

        if (code !== 0 && !killed) {
          return resolve({
            status: 'RE', time: durationMs, memory: 0, output: effectiveOutput,
            message: `Runtime Error (exit ${code}): ${stderr || 'Segmentation fault hoặc chia cho 0'}`
          });
        }

        resolve({ status: 'OK', time: durationMs, memory: 0, output: effectiveOutput });
      });
    });
  }

  async runSingleTestDocker(binaryPath, subFolder, inputData, timeLimitMs, memoryLimitMb, problemCode = '', requireFreopen = false) {
    const memBytes = Math.min(memoryLimitMb * 1024 * 1024, DOCKER_MEMORY_BYTES);
    const codeName = problemCode ? problemCode.trim() : '';

    // Collect candidate problem/task names for file I/O (.inp / .out)
    const candidateNames = new Set();
    if (codeName) {
      candidateNames.add(codeName);
      candidateNames.add(codeName.toLowerCase());
      candidateNames.add(codeName.toUpperCase());
    }

    // Inspect solution.cpp in subFolder to discover any defined TASK or freopen target
    try {
      const srcPath = path.join(subFolder, 'solution.cpp');
      if (fs.existsSync(srcPath)) {
        const srcContent = fs.readFileSync(srcPath, 'utf8');
        const taskMatch = srcContent.match(/#define\s+TASK\s+["']([^"'\\]+)["']/i);
        if (taskMatch && taskMatch[1]) {
          candidateNames.add(taskMatch[1]);
          candidateNames.add(taskMatch[1].toLowerCase());
          candidateNames.add(taskMatch[1].toUpperCase());
        }
        const freopenMatches = srcContent.matchAll(/freopen\s*\(\s*["']([^"'\\]+)\.inp["']/gi);
        for (const fm of freopenMatches) {
          if (fm && fm[1]) {
            candidateNames.add(fm[1]);
            candidateNames.add(fm[1].toLowerCase());
            candidateNames.add(fm[1].toUpperCase());
          }
        }
      }
    } catch (e) {}

    // Clean up any stale .out files in subFolder before running
    try {
      const files = fs.readdirSync(subFolder);
      for (const f of files) {
        if (f.toLowerCase().endsWith('.out')) {
          try { fs.unlinkSync(path.join(subFolder, f)); } catch (e) {}
        }
      }
    } catch (e) {}

    // Write .inp files for all candidate names and '.inp'
    const createdInpPaths = [];
    const writeInp = (filename) => {
      try {
        const p = path.join(subFolder, filename);
        fs.writeFileSync(p, inputData, 'utf8');
        createdInpPaths.push(p);
      } catch (e) {}
    };

    writeInp('.inp');
    writeInp('.INP');
    for (const name of candidateNames) {
      writeInp(`${name}.inp`);
      writeInp(`${name}.INP`);
    }

    const containerName = `judge_run_${crypto.randomBytes(6).toString('hex')}`;
    const runArgs = [
      'run', '--rm', '-i',
      '--name', containerName,
      '--stop-timeout=1',
      '--network=none',
      '--read-only',
      `--tmpfs=/tmp:size=32m`,
      `--volume=${subFolder}:/work:rw`,
      `--workdir=/work`,
      `--memory=${memBytes}`,
      `--memory-swap=${memBytes}`,
      `--cpu-quota=${DOCKER_CPU_QUOTA}`,
      `--pids-limit=${DOCKER_PIDS_LIMIT}`,
      '--security-opt=no-new-privileges',
      '--user=65534:65534',
      '--cap-drop=ALL',
      DOCKER_IMAGE,
      '/work/solution'
    ];

    return new Promise((resolve) => {
      const startTime = process.hrtime.bigint();
      let stdout = '';
      let stderr = '';
      let isTimeout = false;

      const child = spawn('docker', runArgs, {
        stdio: ['pipe', 'pipe', 'pipe']
      });

      const timer = setTimeout(() => {
        isTimeout = true;
        try { child.kill('SIGKILL'); } catch (e) {}
        try { execSync(`docker rm -f ${containerName}`, { stdio: 'ignore', timeout: 3000 }); } catch (e) {}
      }, timeLimitMs + 1000); // +1s for Docker overhead

      try {
        child.stdin.write(inputData);
        child.stdin.end();
      } catch (e) {}

      child.stdout.on('data', (chunk) => {
        if (stdout.length < OUTPUT_CAP_BYTES) stdout += chunk.toString();
      });

      child.stderr.on('data', (chunk) => {
        if (stderr.length < 8 * 1024) stderr += chunk.toString();
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        const durationMs = Number((process.hrtime.bigint() - startTime) / 1000000n);
        resolve({ status: 'RE', error: err.message, time: durationMs, memory: 0, output: stdout });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        const durationMs = Math.max(1, Number((process.hrtime.bigint() - startTime) / 1000000n));

        // Read freopen .out file if present (check all candidate files or any file ending in .out)
        let effectiveOutput = stdout;
        let foundOutFile = false;

        try {
          const files = fs.readdirSync(subFolder);
          const outFiles = files.filter(f => f.toLowerCase().endsWith('.out'));
          for (const ofile of outFiles) {
            const outPath = path.join(subFolder, ofile);
            if (fs.existsSync(outPath) && fs.statSync(outPath).isFile()) {
              const fc = fs.readFileSync(outPath, 'utf8');
              foundOutFile = true;
              if (fc.length > 0 || !effectiveOutput.trim()) {
                effectiveOutput = fc;
                break;
              }
            }
          }
        } catch (e) {}

        // Cleanup all created inp and generated out files
        for (const p of createdInpPaths) {
          try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch (e) {}
        }
        try {
          const files = fs.readdirSync(subFolder);
          for (const f of files) {
            if (f.toLowerCase().endsWith('.out') || f.toLowerCase().endsWith('.inp') || f === '.inp' || f === '.out') {
              try { fs.unlinkSync(path.join(subFolder, f)); } catch (e) {}
            }
          }
        } catch (e) {}

        // Strict freopen check
        if (requireFreopen && !foundOutFile) {
          return resolve({
            status: 'WA', time: durationMs, memory: 0, output: effectiveOutput,
            message: `Quy chế thi bắt buộc dùng freopen. Không tìm thấy tệp đầu ra (.out).`
          });
        }

        if (isTimeout) {
          return resolve({
            status: 'TLE', time: timeLimitMs, memory: memoryLimitMb || 0,
            output: effectiveOutput,
            message: `Chạy quá thời gian quy định (${timeLimitMs}ms)`
          });
        }

        // OOM: Docker exits 137 on OOM kill
        if (code === 137 && !isTimeout) {
          return resolve({
            status: 'MLE', time: durationMs, memory: memoryLimitMb,
            output: '', message: `Vượt giới hạn bộ nhớ (${memoryLimitMb} MiB)`
          });
        }

        if (code !== 0) {
          return resolve({
            status: 'RE', time: durationMs, memory: 0, output: effectiveOutput,
            message: `Runtime Error (exit ${code}): ${stderr || 'Segmentation fault hoặc chia cho 0'}`
          });
        }

        resolve({ status: 'OK', time: durationMs, memory: 0, output: effectiveOutput });
      });
    });
  }

  // ── Main gradeSubmission ──────────────────────────────────────────────────

  async gradeSubmission(submission, problem, onProgress) {
    const { id, code } = submission;
    const testCases = problem.testCases || [];
    const timeLimit = problem.timeLimit || 1000;
    const memoryLimit = problem.memoryLimit || 128;

    // Zero testcases → AC immediately
    if (testCases.length === 0) {
      return {
        status: 'AC', score: 0, passedTests: 0, totalTests: 0,
        executionTime: 0, memoryUsed: 0, details: []
      };
    }

    const info = this._getCompilerInfo();
    const modeLabel = info.mode === 'docker'
      ? 'Docker Sandbox'
      : `Trình biên dịch Native (${path.basename(info.nativeGppPath || 'g++')})`;
    if (onProgress) onProgress({ status: 'COMPILING', message: `Đang biên dịch C++ bằng ${modeLabel}...` });

    // Fail closed: either Docker or native g++ is required
    if (info.mode === 'none') {
      const reason = 'Không tìm thấy trình biên dịch C++ (Docker hoặc MinGW/G++). Vui lòng cài đặt g++ hoặc bật Docker để chấm bài.';
      return {
        status: 'INFRASTRUCTURE_ERROR',
        score: 0, passedTests: 0, totalTests: testCases.length,
        executionTime: 0, memoryUsed: 0,
        message: reason,
        details: testCases.map((_, idx) => ({
          testIndex: idx + 1, status: 'INFRASTRUCTURE_ERROR',
          time: 0, memory: 0, message: reason
        }))
      };
    }

    // Compile
    const compileRes = await this.compileCode(id, code, memoryLimit);
    if (!compileRes.success) {
      const ceMsg = compileRes.error || 'Lỗi biên dịch';
      return {
        status: 'CE', score: 0, passedTests: 0, totalTests: testCases.length,
        executionTime: 0, memoryUsed: 0, compileError: ceMsg,
        details: testCases.map((_, idx) => ({
          testIndex: idx + 1, status: 'CE', time: 0, memory: 0, message: 'Lỗi biên dịch'
        }))
      };
    }

    const { binaryPath, subFolder } = compileRes;
    const testResults = [];
    let passedCount = 0;
    let earnedScore = 0;
    let maxTime = 0;
    let maxMem = 0;
    let overallStatus = 'AC';
    const maxProbPoints = problem.points !== undefined && problem.points !== null ? Number(problem.points) : 100;
    
    // Tính tổng điểm cấu hình của tất cả test cases để chuẩn hóa tỉ lệ theo maxProbPoints
    const totalDefinedScore = testCases.reduce((sum, tc) => {
      const val = (tc.score !== undefined && tc.score !== null && !isNaN(Number(tc.score))) ? Number(tc.score) : 0;
      return sum + val;
    }, 0);

    // Chuẩn bị Special Judge / Custom Checker nếu có
    const checkerInfo = await this.prepareChecker(problem, compileRes.subFolder);
    if (checkerInfo && onProgress) {
      onProgress({
        status: 'TESTING',
        message: `Đang sử dụng Special Judge (${checkerInfo.type})...`
      });
    }

    for (let i = 0; i < testCases.length; i++) {
      const tc = testCases[i];
      let tcWeight;
      if (totalDefinedScore > 0) {
        const rawScore = (tc.score !== undefined && tc.score !== null && !isNaN(Number(tc.score)))
          ? Number(tc.score)
          : (totalDefinedScore / testCases.length);
        tcWeight = (rawScore / totalDefinedScore) * maxProbPoints;
      } else {
        tcWeight = testCases.length > 0 ? (maxProbPoints / testCases.length) : 0;
      }

      if (onProgress) {
        onProgress({
          status: 'TESTING',
          currentTest: i + 1,
          totalTests: testCases.length,
          message: `Đang chấm test ${i + 1}/${testCases.length}${tc.isTrap ? ' [Test Bẫy]' : ''}...`
        });
      }

      const requireFreopen = !!submission.requireFreopen;
      const runResult = await this.runSingleTest(
        binaryPath, subFolder, tc.input, timeLimit, memoryLimit, problem.code, requireFreopen
      );

      maxTime = Math.max(maxTime, runResult.time || 0);
      maxMem = Math.max(maxMem, runResult.memory || 0);

      let testStatus = 'AC';
      let errorMsg = null;
      let diffResult = null;

      if (runResult.status === 'TLE') {
        testStatus = 'TLE';
        errorMsg = runResult.message;
      } else if (runResult.status === 'MLE') {
        testStatus = 'MLE';
        errorMsg = runResult.message;
      } else if (runResult.status === 'RE') {
        testStatus = 'RE';
        errorMsg = runResult.message;
      } else if (runResult.status === 'WA' && runResult.message) {
        // freopen enforcement
        testStatus = 'WA';
        errorMsg = runResult.message;
      } else {
        let isAc = false;
        let specialJudgeMsg = null;

        if (checkerInfo) {
          const checkRes = await this.runCustomChecker(checkerInfo, tc.input, runResult.output, tc.expectedOutput, compileRes.subFolder);
          if (checkRes) {
            isAc = checkRes.pass;
            specialJudgeMsg = checkRes.message;
          }
        }

        if (!checkerInfo || specialJudgeMsg === null) {
          if (nativeJudge && typeof nativeJudge.diffTokens === 'function') {
            isAc = nativeJudge.diffTokens(runResult.output || '', tc.expectedOutput || '');
          } else {
            const actualNorm = this.normalizeOutput(runResult.output);
            const expectNorm = this.normalizeOutput(tc.expectedOutput);
            isAc = (actualNorm === expectNorm);
          }
          if (!isAc) {
            const actualNorm = this.normalizeOutput(runResult.output);
            const expectNorm = this.normalizeOutput(tc.expectedOutput);
            diffResult = this.computeDiff(actualNorm, expectNorm, 150);
            errorMsg = tc.isSample
              ? `Kết quả sai. Đầu ra: "${actualNorm.slice(0, 50)}", Kỳ vọng: "${expectNorm.slice(0, 50)}"`
              : 'Kết quả sai trên bộ test này.';
          }
        }

        if (isAc) {
          testStatus = 'AC';
          passedCount++;
          earnedScore += tcWeight;
          if (specialJudgeMsg) errorMsg = specialJudgeMsg;
        } else {
          testStatus = 'WA';
          if (specialJudgeMsg) errorMsg = specialJudgeMsg;
        }
      }

      if (testStatus !== 'AC' && overallStatus === 'AC') {
        overallStatus = testStatus;
      }

      const truncatePreview = (str, maxLen = 100000) => {
        if (!str) return '';
        const s = typeof str === 'string' ? str : String(str);
        return s.length <= maxLen ? s : s.slice(0, maxLen) + `\n... [Đã rút gọn ${s.length - maxLen} ký tự]`;
      };

      testResults.push({
        testIndex: i + 1,
        name: tc.name || `test${String(i + 1).padStart(2, '0')}`,
        status: testStatus,
        time: runResult.time,
        memory: runResult.memory,
        isSample: tc.isSample,
        isTrap: tc.isTrap,
        scoreEarned: testStatus === 'AC' ? Math.round(tcWeight * 100) / 100 : 0,
        message: errorMsg,
        input: truncatePreview(tc.input, 100000),
        userOutput: truncatePreview(runResult.output, 100000),
        expectedOutput: truncatePreview(tc.expectedOutput, 100000),
        diff: diffResult ? diffResult.diff : undefined,
        diffTruncated: diffResult ? diffResult.truncated : undefined
      });

      if (onProgress) {
        onProgress({
          status: 'TESTING',
          currentTest: i + 1,
          totalTests: testCases.length,
          lastTestIndex: i + 1,
          lastTestStatus: testStatus,
          lastTestTime: runResult.time,
          lastTestMemory: runResult.memory,
          details: testResults.map(tr => ({
            testIndex: tr.testIndex,
            name: tr.name,
            status: tr.status,
            time: tr.time,
            memory: tr.memory
          })),
          message: `Đã chấm test ${i + 1}/${testCases.length}: ${testStatus}`
        });
      }
    }

    // Cleanup per-submission workspace
    try { fs.rmSync(subFolder, { recursive: true, force: true }); } catch (e) {}

    const finalScore = passedCount === testCases.length
      ? maxProbPoints
      : Math.min(maxProbPoints, Math.round(earnedScore * 10) / 10);

    return {
      status: overallStatus,
      score: finalScore,
      passedTests: passedCount,
      totalTests: testCases.length,
      executionTime: maxTime,
      memoryUsed: maxMem,
      details: testResults
    };
  }

  // ── runCustomInput (student custom test — no score impact) ────────────────

  async runCustomInput(code, customInput, timeLimit = 2000, memoryLimit = 256, problemCode = '') {
    const info = this._getCompilerInfo();
    if (info.mode === 'none') {
      const reason = 'Không tìm thấy trình biên dịch C++ (Docker hoặc MinGW/G++).';
      return { status: 'INFRASTRUCTURE_ERROR', time: 0, memory: 0, stdout: '', stderr: reason };
    }

    const compileRes = await this.compileCode('custom_' + Date.now(), code, memoryLimit);
    if (!compileRes.success) {
      return { status: 'CE', time: 0, memory: 0, stdout: '', stderr: compileRes.error };
    }

    let targetCode = problemCode ? problemCode.trim() : '';
    if (!targetCode && code) {
      const taskMatch = code.match(/#define\s+TASK\s+["']([^"'\\]+)["']/i);
      if (taskMatch && taskMatch[1]) {
        targetCode = taskMatch[1];
      } else {
        const m = code.match(/freopen\s*\(\s*["']([^"'\\]+)\.inp["']/i);
        if (m) targetCode = m[1];
      }
    }

    const result = await this.runSingleTest(
      compileRes.binaryPath, compileRes.subFolder,
      customInput, timeLimit, memoryLimit, targetCode
    );

    try { fs.rmSync(compileRes.subFolder, { recursive: true, force: true }); } catch (e) {}

    return {
      status: result.status,
      time: result.time,
      memory: result.memory,
      stdout: result.output || '',
      stderr: result.message || ''
    };
  }
}

module.exports = new JudgeEngine();
