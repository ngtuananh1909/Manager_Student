'use strict';

const fs = require('fs');
const path = require('path');
const { execSync, spawn, spawnSync } = require('child_process');
const os = require('os');
const crypto = require('crypto');
const codeSimulator = require('./codeSimulator.cjs');
const complexityProfiler = require('./complexityProfiler.cjs');

function loadNativeJudgeAddon() {
  const candidates = [
    process.env.SCHOOLJUDGE_NATIVE_JUDGE_PATH ? path.resolve(process.env.SCHOOLJUDGE_NATIVE_JUDGE_PATH) : '',
    __dirname.includes('app.asar')
      ? path.join(__dirname.replace('app.asar', 'app.asar.unpacked'), 'native_judge.node')
      : '',
    process.resourcesPath
      ? path.join(process.resourcesPath, 'app.asar.unpacked', 'server', 'native_judge.node')
      : '',
    process.resourcesPath
      ? path.join(process.resourcesPath, 'native_judge.node')
      : '',
    path.join(__dirname, 'native_judge.node'),
    path.join(__dirname, '..', 'native-judge', 'native_judge.node')
  ].filter(Boolean);

  const seen = new Set();
  for (const candidate of candidates) {
    const norm = path.normalize(candidate);
    if (seen.has(norm)) continue;
    seen.add(norm);
    try {
      if (!norm.includes('app.asar' + path.sep) && !fs.existsSync(norm)) continue;
      const loaded = require(norm);
      if (loaded) return loaded;
    } catch {}
  }
  return null;
}

const nativeJudge = loadNativeJudgeAddon();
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
    } catch {
      this.tempDir = path.join(process.cwd(), '.temp_runner');
      fs.mkdirSync(this.tempDir, { recursive: true });
    }
    this._compilerInfo = null; // lazy
    this._fallbackProfileConfig = {
      vendorMode: 'auto',
      performanceMode: 'balanced',
      judgeWorkers: null,
      compileConcurrency: null,
      queueConcurrency: null,
      appliedAt: new Date().toISOString()
    };
    const bootTimer = setTimeout(() => {
      this.protectSensitiveDataPaths();
    }, 50);
    if (bootTimer && typeof bootTimer.unref === 'function') bootTimer.unref();
  }

  // ── Sandbox Sensitive Directory Protection (Medium-IL NO_READ_UP) ─────────

  protectSensitiveDataPaths(extraPaths = []) {
    if (!nativeJudge || typeof nativeJudge.protectSensitiveDirectory !== 'function' || process.platform !== 'win32') {
      return;
    }
    const baseDataDir = process.env.SCHOOLJUDGE_DATA_DIR
      ? path.resolve(process.env.SCHOOLJUDGE_DATA_DIR)
      : process.cwd();
    const candidates = extraPaths && extraPaths.length > 0
      ? extraPaths
      : [
          path.join(baseDataDir, 'data'),
          process.env.SCHOOLJUDGE_DB_PATH ? path.dirname(path.resolve(process.env.SCHOOLJUDGE_DB_PATH)) : '',
          path.join(process.cwd(), 'data')
        ].filter(Boolean);

    const seen = new Set();
    for (const dir of candidates) {
      const norm = path.resolve(dir);
      if (seen.has(norm)) continue;
      seen.add(norm);
      try {
        if (fs.existsSync(norm)) {
          nativeJudge.protectSensitiveDirectory(norm);
        }
      } catch {}
    }
  }

  // ── Dynamic CPU Topology & Hot-Apply Profiles (NO Restart) ────────────────

  _detectFallbackTopology() {
    const cpus = os.cpus() || [];
    const logicalThreads = Math.max(1, cpus.length);
    const cpuName = (cpus[0] && cpus[0].model ? cpus[0].model.trim() : '') || `CPU (${logicalThreads} threads)`;
    const lower = cpuName.toLowerCase();
    const vendor = lower.includes('intel') ? 'intel' : ((lower.includes('amd') || lower.includes('ryzen') || lower.includes('epyc')) ? 'amd' : 'generic');
    const isVm = /vmware|virtualbox|qemu|kvm|xen|virtual machine/i.test(cpuName);
    const physicalCores = Math.max(1, Math.ceil(logicalThreads / 2));
    const smtPairs = [];
    for (let i = 0; i < logicalThreads; i += 2) {
      smtPairs.push(i + 1 < logicalThreads ? [i, i + 1] : [i]);
    }
    const pCores = [
      ...smtPairs.map(pair => pair[0]),
      ...smtPairs.filter(pair => pair.length > 1).map(pair => pair[1])
    ];
    const architecture = isVm
      ? 'generic_vm'
      : (vendor === 'amd' ? 'amd_ryzen' : (vendor === 'intel' ? 'intel_standard' : 'generic_vm'));

    return {
      cpuName,
      vendor,
      architecture,
      physicalCores,
      logicalThreads,
      pCores,
      eCores: [],
      l3Groups: [Array.from({ length: logicalThreads }, (_, i) => i)],
      smtPairs,
      recommendedVendorProfile: architecture,
      recommendedPerformanceMode: logicalThreads <= 4 ? 'quiet' : 'balanced',
      isVm
    };
  }

  detectCpuTopology() {
    if (nativeJudge && typeof nativeJudge.detectCpuTopology === 'function') {
      try {
        return nativeJudge.detectCpuTopology();
      } catch (err) {
        console.warn('[Judge detectCpuTopology fallback]:', err.message);
      }
    }
    return this._detectFallbackTopology();
  }

  _normalizeCpuProfileInput(raw = {}) {
    const vendorRaw = raw.vendorMode ?? raw.cpuVendorMode ?? 'auto';
    const perfRaw = raw.performanceMode ?? raw.cpuPerformanceMode ?? 'balanced';
    const workersRaw = raw.judgeWorkers ?? raw.cpuCustomJudgeWorkers ?? null;
    const compileRaw = raw.compileConcurrency ?? raw.cpuCustomCompileLimit ?? null;
    const queueRaw = raw.queueConcurrency ?? raw.cpuCustomQueueConcurrency ?? null;

    const validVendors = new Set(['auto', 'intel_hybrid', 'intel_standard', 'amd_ryzen', 'generic_vm']);
    const validPerfs = new Set(['quiet', 'balanced', 'turbo', 'strict_fair', 'custom']);

    const vendorMode = validVendors.has(String(vendorRaw).trim().toLowerCase())
      ? String(vendorRaw).trim().toLowerCase()
      : 'auto';
    const performanceMode = validPerfs.has(String(perfRaw).trim().toLowerCase())
      ? String(perfRaw).trim().toLowerCase()
      : 'balanced';

    const toOptUInt = (v) => {
      if (v === null || v === undefined || v === '') return undefined;
      const n = Number(v);
      return Number.isFinite(n) && n >= 1 ? Math.round(n) : undefined;
    };

    return {
      vendorMode,
      performanceMode,
      judgeWorkers: toOptUInt(workersRaw),
      compileConcurrency: toOptUInt(compileRaw),
      queueConcurrency: toOptUInt(queueRaw)
    };
  }

  _formatNativeProfileStatus(st) {
    const rawTs = st.appliedAt;
    let appliedAt = new Date().toISOString();
    if (rawTs) {
      const asNum = Number(rawTs);
      if (Number.isFinite(asNum) && asNum > 1_000_000_000_000) {
        appliedAt = new Date(asNum).toISOString();
      } else if (typeof rawTs === 'string' && rawTs.includes('T')) {
        appliedAt = rawTs;
      }
    }
    return {
      vendorMode: st.vendorMode,
      effectiveArchitecture: st.effectiveArchitecture,
      performanceMode: st.performanceMode,
      pinAffinity: !!st.pinAffinity,
      totalCpus: Number(st.totalCpus) || 1,
      judgeWorkers: Number(st.judgeWorkers) || 1,
      judgeCores: Array.isArray(st.judgeCores) ? st.judgeCores.map(Number) : [0],
      compileConcurrency: Number(st.compileConcurrency) || 1,
      compileCores: Array.isArray(st.compileCores) ? st.compileCores.map(Number) : [],
      recommendedQueueConcurrency: Number(st.recommendedQueueConcurrency) || 4,
      appliedAt
    };
  }

  configureCpuProfile(config = {}) {
    const normalized = this._normalizeCpuProfileInput(config);
    this._fallbackProfileConfig = {
      ...normalized,
      appliedAt: new Date().toISOString()
    };

    if (nativeJudge && typeof nativeJudge.configureCpuProfile === 'function') {
      try {
        const st = nativeJudge.configureCpuProfile(normalized);
        return this._formatNativeProfileStatus(st);
      } catch (err) {
        console.warn('[Judge configureCpuProfile fallback]:', err.message);
      }
    }
    return this.getCpuProfileStatus();
  }

  getCpuProfileStatus() {
    if (nativeJudge && typeof nativeJudge.getCpuProfileStatus === 'function') {
      try {
        return this._formatNativeProfileStatus(nativeJudge.getCpuProfileStatus());
      } catch {}
    }

    const topo = this.detectCpuTopology();
    const cfg = this._fallbackProfileConfig || {};
    const total = Math.max(1, topo.logicalThreads);
    const vendorMode = cfg.vendorMode || 'auto';
    const effectiveArchitecture = vendorMode === 'auto' ? topo.recommendedVendorProfile : vendorMode;
    const performanceMode = cfg.performanceMode || 'balanced';
    const pinAffinity = effectiveArchitecture !== 'generic_vm';

    let targetWorkers = Math.max(1, total >= 4 ? total - 2 : (total >= 2 ? total - 1 : 1));
    let compileConcurrency = Math.max(1, Math.min(4, Math.floor(total / 2)));

    if (performanceMode === 'quiet') {
      targetWorkers = Math.max(1, Math.round(total * 0.4));
      compileConcurrency = total >= 8 ? 2 : 1;
    } else if (performanceMode === 'turbo') {
      targetWorkers = Math.max(1, total >= 4 ? total - 1 : total);
      compileConcurrency = Math.max(2, Math.min(12, Math.floor((total * 3) / 4)));
    } else if (performanceMode === 'strict_fair') {
      targetWorkers = Math.max(1, topo.physicalCores > 1 ? topo.physicalCores - 1 : 1);
      compileConcurrency = Math.min(2, total);
    } else if (performanceMode === 'custom') {
      if (cfg.judgeWorkers) targetWorkers = Math.max(1, Math.min(total, cfg.judgeWorkers));
      if (cfg.compileConcurrency) compileConcurrency = Math.max(1, Math.min(total, cfg.compileConcurrency));
    }

    const startCore = total >= 4 ? 2 : (total >= 2 ? 1 : 0);
    const allOrdered = [
      ...Array.from({ length: Math.max(0, total - startCore) }, (_, i) => i + startCore),
      ...Array.from({ length: startCore }, (_, i) => i)
    ];
    const judgeCores = allOrdered.slice(0, targetWorkers);
    const recommendedQueueConcurrency = cfg.queueConcurrency
      ? Math.max(1, Math.min(64, cfg.queueConcurrency))
      : Math.max(2, Math.min(16, Math.max(4, Math.floor(judgeCores.length / 2))));

    return {
      vendorMode,
      effectiveArchitecture,
      performanceMode,
      pinAffinity,
      totalCpus: total,
      judgeWorkers: judgeCores.length,
      judgeCores,
      compileConcurrency,
      compileCores: [],
      recommendedQueueConcurrency,
      appliedAt: cfg.appliedAt || new Date().toISOString()
    };
  }

  async gradeBatch(batchOptions, onProgress) {
    if (nativeJudge && typeof nativeJudge.gradeBatch === 'function' && process.platform === 'win32') {
      if (typeof onProgress === 'function') {
        return nativeJudge.gradeBatch(batchOptions, onProgress);
      }
      return nativeJudge.gradeBatch(batchOptions);
    }
    throw new Error('nativeJudge.gradeBatch is not available on this platform');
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

    const execDir = process.execPath ? path.dirname(process.execPath) : '';
    const candidatePaths = [
      process.resourcesPath ? path.join(process.resourcesPath, 'toolchain', 'w64devkit', 'bin', 'g++.exe') : '',
      process.resourcesPath ? path.join(process.resourcesPath, 'toolchain', 'bin', 'g++.exe') : '',
      execDir ? path.join(execDir, 'toolchain', 'w64devkit', 'bin', 'g++.exe') : '',
      execDir ? path.join(execDir, 'toolchain', 'bin', 'g++.exe') : '',
      path.join(__dirname, '..', 'toolchain', 'w64devkit', 'bin', 'g++.exe'),
      path.join(__dirname, '..', 'toolchain', 'bin', 'g++.exe'),
      path.join(process.cwd(), 'toolchain', 'w64devkit', 'bin', 'g++.exe'),
      path.join(process.cwd(), 'toolchain', 'bin', 'g++.exe'),
      'g++',
      'C:\\w64devkit\\bin\\g++.exe',
      'C:\\MinGW\\bin\\g++.exe',
      'C:\\Program Files\\CodeBlocks\\MinGW\\bin\\g++.exe'
    ].filter(Boolean);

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
      } catch {}
    }

    const hasNativeSandbox = !!nativeJudge;
    const mode = (hasNativeSandbox && hasNativeGpp)
      ? 'rust_sandbox'
      : ((hasDocker && imageAvailable) ? 'docker' : (hasNativeGpp ? 'native' : 'none'));

    return {
      mode,
      hasNativeSandbox,
      sandboxEngine: (hasNativeSandbox && hasNativeGpp) ? 'Rust Win32 Job Object (NAPI-RS)' : (mode === 'docker' ? 'Docker Sandbox' : (hasNativeGpp ? 'Native Spawn' : 'None')),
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
      process.env.SCHOOLJUDGE_DATA_DIR
        ? path.join(path.resolve(process.env.SCHOOLJUDGE_DATA_DIR), 'storage', 'testcases', problem.id || '')
        : '',
      path.join(__dirname, '..', 'storage', 'testcases', problem.id || ''),
      path.join(process.cwd(), 'storage', 'testcases', problem.id || '')
    ].filter(Boolean);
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

  async warmupPch() {
    if (!nativeJudge || typeof nativeJudge.warmupCompilerPch !== 'function' || process.platform !== 'win32') {
      return { ready: false, cached: false, elapsedMs: 0, error: 'Native PCH unavailable' };
    }
    const info = this._getCompilerInfo();
    if (!info.hasNativeGpp) {
      return { ready: false, cached: false, elapsedMs: 0, error: 'g++ not found' };
    }
    try {
      const res = await nativeJudge.warmupCompilerPch(info.nativeGppPath || undefined);
      if (res && res.ready) {
        console.log(`⚡ [Judge PCH] bits/stdc++.h.gch sẵn sàng (${res.cached ? 'cached' : 'built'} trong ${res.elapsedMs}ms)`);
      } else if (res && res.error) {
        console.warn(`[Judge PCH Warning] ${res.error}`);
      }
      return res;
    } catch (err) {
      console.warn('[Judge PCH Warning]', err.message);
      return { ready: false, cached: false, elapsedMs: 0, error: err.message };
    }
  }

  // ── Compiler Diagnostics Parser & Sanitized Workspace Headers (.h/.hpp) ──

  _sanitizeDisplayFileName(fileName, fallback = 'main.cpp') {
    if (typeof fileName !== 'string') return fallback;
    const base = fileName.replace(/\\/g, '/').split('/').pop().trim();
    if (!base || base.length > 64 || base.includes('..') || !/^[A-Za-z0-9._-]+$/.test(base)) {
      return fallback;
    }
    return base;
  }

  _sanitizeRawCompilerLog(rawOutput, displayFileName = 'main.cpp') {
    if (!rawOutput || typeof rawOutput !== 'string') return '';
    const safeDisplay = this._sanitizeDisplayFileName(displayFileName, 'main.cpp');
    let text = rawOutput;

    if (this.tempDir) {
      const normalizedTemp = String(this.tempDir).replace(/[\\/]+$/, '');
      const escapedWin = normalizedTemp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const escapedPosix = normalizedTemp.replace(/\\/g, '/').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      text = text.replace(new RegExp(`${escapedWin}[\\\\/]+sub_[A-Za-z0-9_-]+[\\\\/]+`, 'gi'), '');
      text = text.replace(new RegExp(`${escapedPosix}[\\\\/]+sub_[A-Za-z0-9_-]+[\\\\/]+`, 'gi'), '');
      text = text.replace(new RegExp(`${escapedWin}[\\\\/]*`, 'gi'), '');
      text = text.replace(new RegExp(`${escapedPosix}[\\\\/]*`, 'gi'), '');
    }

    text = text.replace(/(?:[A-Za-z]:)?(?:[\\/][^:\r\n]*?)[\\/]sub_[A-Za-z0-9_-]+[\\/]([A-Za-z0-9._-]+)/g, '$1');
    text = text.replace(/(?:\/work\/|(?:\.[\\/])?)(solution\.cpp|main\.cpp)(?=[:\s]|$)/gi, safeDisplay);
    text = text.replace(/(^|[\s:'"])(solution\.cpp|main\.cpp)(?=[:\s'"]|$)/gim, `$1${safeDisplay}`);
    return text.slice(0, 65536);
  }

  parseCompilerDiagnostics(rawOutput, displayFileName = 'main.cpp') {
    if (!rawOutput || typeof rawOutput !== 'string') return [];
    const safeDisplay = this._sanitizeDisplayFileName(displayFileName, 'main.cpp');
    const diagnostics = [];
    const lines = rawOutput.split(/\r?\n/);
    const diagRegex = /^(.+?):(\d+):(?:(\d+):)?\s*(fatal error|error|warning|note):\s*(.+)$/i;

    for (const rawLine of lines) {
      if (diagnostics.length >= 100) break;
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      const match = trimmed.match(diagRegex);
      if (!match) continue;

      const rawFilePath = match[1].trim();
      const lineNum = Math.max(1, parseInt(match[2], 10) || 1);
      const colNum = match[3] ? Math.max(1, parseInt(match[3], 10) || 1) : 1;
      const rawSeverity = match[4].toLowerCase();
      const severity = rawSeverity === 'fatal error' ? 'error' : rawSeverity;
      const cleanMessage = this._sanitizeRawCompilerLog(match[5].trim(), safeDisplay);

      const base = rawFilePath.replace(/\\/g, '/').split('/').pop() || safeDisplay;
      const lowerBase = base.toLowerCase();
      const file = (lowerBase === 'solution.cpp' || lowerBase === 'main.cpp')
        ? safeDisplay
        : this._sanitizeDisplayFileName(base, safeDisplay);

      diagnostics.push({
        file,
        line: lineNum,
        column: colNum,
        severity,
        message: cleanMessage,
        raw: `${file}:${lineNum}:${colNum}: ${severity}: ${cleanMessage}`
      });
    }

    return diagnostics;
  }

  _sanitizeExtraHeaders(extraHeaders) {
    if (extraHeaders === undefined || extraHeaders === null) {
      return { ok: true, headers: [] };
    }
    if (!Array.isArray(extraHeaders)) {
      return { ok: false, error: 'extraHeaders phải là mảng các tệp header (.h/.hpp).' };
    }
    if (extraHeaders.length > 10) {
      return { ok: false, error: 'Tối đa 10 tệp header (.h/.hpp) trong một lần biên dịch.' };
    }

    const MAX_HEADER_BYTES = 64 * 1024;
    const validNameRe = /^[A-Za-z0-9._-]{1,64}\.(h|hpp|hh|hxx)$/i;
    const seen = new Set();
    const sanitized = [];

    for (const item of extraHeaders) {
      if (!item || typeof item !== 'object') {
        return { ok: false, error: 'Định dạng tệp header không hợp lệ.' };
      }
      const name = typeof item.name === 'string' ? item.name.trim() : '';
      if (!name || name.includes('..') || name.includes('/') || name.includes('\\') || !validNameRe.test(name)) {
        return { ok: false, error: `Tên tệp header không hợp lệ: "${name}" (chỉ chấp nhận .h/.hpp/.hh/.hxx, không chứa đường dẫn).` };
      }
      if (/^__chaucao_/i.test(name)) {
        return { ok: false, error: `Tên tệp header "${name}" thuộc tiền tố hệ thống nội bộ không được phép sử dụng.` };
      }
      const lowerName = name.toLowerCase();
      if (seen.has(lowerName)) continue;
      seen.add(lowerName);

      const content = typeof item.content === 'string' ? item.content : '';
      if (Buffer.byteLength(content, 'utf8') > MAX_HEADER_BYTES || content.length > MAX_HEADER_BYTES) {
        return { ok: false, error: `Tệp header "${name}" vượt quá giới hạn 64KB.` };
      }
      const secViolation = this.checkCodeSecurity(content);
      if (secViolation) {
        return { ok: false, error: `[${name}] ${secViolation}` };
      }
      sanitized.push({ name, content });
    }

    return { ok: true, headers: sanitized };
  }

  _writeExtraHeaders(subFolder, extraHeaders = []) {
    if (!Array.isArray(extraHeaders) || extraHeaders.length === 0) return;
    const resolvedBase = path.resolve(subFolder);
    for (const hdr of extraHeaders) {
      const targetPath = path.resolve(resolvedBase, hdr.name);
      if (!targetPath.startsWith(resolvedBase + path.sep)) {
        throw new Error(`Unsafe header path rejected: ${hdr.name}`);
      }
      fs.writeFileSync(targetPath, hdr.content, 'utf8');
    }
  }

  async compileCode(subId, code, memoryLimitMb = 256, options = {}) {
    // 🛡️ BẢO MẬT: Kiểm tra chính sách an toàn tĩnh trước khi biên dịch (bảo vệ máy chủ giáo viên)
    if (!(options && options._internalSkipSecurity === true)) {
      const secViolation = this.checkCodeSecurity(code);
      if (secViolation) {
        return { success: false, error: secViolation };
      }
    }

    const headerCheck = this._sanitizeExtraHeaders(options && options.extraHeaders);
    if (!headerCheck.ok) {
      return { success: false, error: headerCheck.error };
    }
    const extraHeaders = [...headerCheck.headers];
    if (options && Array.isArray(options._internalHeaders)) {
      for (const ih of options._internalHeaders) {
        if (ih && typeof ih.name === 'string' && typeof ih.content === 'string') {
          extraHeaders.push({ name: ih.name, content: ih.content });
        }
      }
    }

    if (nativeJudge && this._getCompilerInfo().hasNativeGpp) {
      let subFolder = null;
      try {
        subFolder = path.join(this.tempDir, `sub_${subId}_${crypto.randomBytes(4).toString('hex')}`);
        fs.mkdirSync(subFolder, { recursive: true });
        this._writeExtraHeaders(subFolder, extraHeaders);
        const res = await nativeJudge.compileCode({
          sourceCode: code,
          workingDir: subFolder,
          memoryLimitMb: Number(memoryLimitMb) || 256,
          compilerPath: this._getCompilerInfo().nativeGppPath || undefined,
        });
        if (res.success && res.binaryPath) {
          return { success: true, binaryPath: res.binaryPath, subFolder: res.subFolder || subFolder, warnings: '' };
        } else {
          try { fs.rmSync(subFolder, { recursive: true, force: true }); } catch {}
          if (res.subFolder && res.subFolder !== subFolder) {
            try { fs.rmSync(res.subFolder, { recursive: true, force: true }); } catch {}
          }
          return { success: false, error: res.error || 'Lỗi biên dịch' };
        }
      } catch (err) {
        if (subFolder) {
          try { fs.rmSync(subFolder, { recursive: true, force: true }); } catch {}
        }
        console.error('Rust native compile error, falling back:', err);
      }
    }

    const info = this._getCompilerInfo();
    if (info.mode === 'docker') {
      return this.compileCodeDocker(subId, code, extraHeaders);
    }
    return this.compileCodeNative(subId, code, extraHeaders);
  }

  async compileCodeNative(subId, code, extraHeaders = []) {
    const subFolder = path.join(this.tempDir, `sub_${subId}_${crypto.randomBytes(4).toString('hex')}`);
    fs.mkdirSync(subFolder, { recursive: true });
    this._writeExtraHeaders(subFolder, extraHeaders);

    const sourcePath = path.join(subFolder, 'solution.cpp');
    const binaryExt = process.platform === 'win32' ? '.exe' : '';
    const binaryPath = path.join(subFolder, `solution${binaryExt}`);
    fs.writeFileSync(sourcePath, code, 'utf8');

    const compiler = this._getCompilerInfo().nativeGppPath || 'g++';
    const compilerDir = path.dirname(compiler);
    const env = Object.assign({}, process.env, {
      PATH: compilerDir + (process.platform === 'win32' ? ';' : ':') + (process.env.PATH || '')
    });
    const compileArgs = ['-O2', '-std=c++17', '-I', subFolder, '-o', binaryPath, sourcePath];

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
          resolve({ success: true, binaryPath, subFolder, warnings: stderr || '' });
        }
      });
    });
  }

  async compileCodeDocker(subId, code, extraHeaders = []) {
    const subFolder = path.join(this.tempDir, `sub_${subId}_${crypto.randomBytes(4).toString('hex')}`);
    fs.mkdirSync(subFolder, { recursive: true });
    this._writeExtraHeaders(subFolder, extraHeaders);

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
      'g++', '-O2', '-std=c++17', '-I', '/work', '-o', '/work/solution', '/work/solution.cpp'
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
          resolve({ success: true, binaryPath, subFolder, warnings: stderr || '' });
        }
      });
    });
  }

  // ── File I/O Candidate Extraction (freopen / ifstream / ofstream / fstream / fopen) ──

  _extractFileIoBase(raw) {
    if (!raw || typeof raw !== 'string') return '';
    let s = raw.trim();
    if (!s) return '';
    const lowerWhole = s.toLowerCase();
    if (
      lowerWhole === 'stdin' ||
      lowerWhole === 'stdout' ||
      lowerWhole === 'standard input' ||
      lowerWhole === 'standard output' ||
      lowerWhole === 'keyboard' ||
      lowerWhole === 'screen'
    ) {
      return '';
    }
    if (s.startsWith('./')) s = s.slice(2);
    const stripped = s.replace(/\.(inp|in|out)$/i, '');
    if (!stripped || stripped.length > 128 || stripped.includes('..')) return '';
    if (!/^[A-Za-z0-9_.-]+$/.test(stripped)) return '';
    return stripped;
  }

  _collectFileIoCandidates(srcContent = '', problemCode = '', inputFile = '', outputFile = '') {
    const candidateNames = new Set();
    const addBase = (raw) => {
      const base = this._extractFileIoBase(raw);
      if (!base) return;
      candidateNames.add(base);
      candidateNames.add(base.toLowerCase());
      candidateNames.add(base.toUpperCase());
    };

    addBase(inputFile);
    addBase(outputFile);
    addBase(problemCode);

    if (typeof srcContent === 'string' && srcContent.length > 0) {
      const taskMatch = srcContent.match(/#define\s+TASK\s+["']([^"'\\]+)["']/i);
      if (taskMatch && taskMatch[1]) {
        addBase(taskMatch[1]);
      }

      const lines = srcContent.split(/\r?\n/);
      for (const line of lines) {
        if (
          line.includes('freopen') ||
          line.includes('ifstream') ||
          line.includes('ofstream') ||
          line.includes('fstream') ||
          line.includes('fopen') ||
          line.includes('.open(')
        ) {
          const litMatches = line.matchAll(/["']([^"'\\]+\.(?:inp|in|out))["']/gi);
          for (const lm of litMatches) {
            if (lm && lm[1]) addBase(lm[1]);
          }
        }
      }
    }

    return candidateNames;
  }

  // ── Unified runSingleTest (Docker or Native) ──────────────────────────────

  _sanitizeExactIoFileName(rawName) {
    if (!rawName || typeof rawName !== 'string') return '';
    let s = rawName.trim();
    if (s.startsWith('./')) s = s.slice(2);
    if (!s || s.includes('..') || s.includes('/') || s.includes('\\')) return '';
    const base = path.basename(s);
    if (!base || base !== s || !/^[A-Za-z0-9._-]{1,64}$/.test(base)) return '';
    return base;
  }

  _readFileUtf8Capped(filePath, maxBytes = 512 * 1024) {
    let fd = null;
    try {
      const st = fs.statSync(filePath);
      if (!st.isFile()) return '';
      const bytesToRead = Math.min(Math.max(0, st.size), maxBytes);
      if (bytesToRead === 0) return '';
      fd = fs.openSync(filePath, 'r');
      const buf = Buffer.allocUnsafe(bytesToRead);
      const bytesRead = fs.readSync(fd, buf, 0, bytesToRead, 0);
      return buf.subarray(0, bytesRead).toString('utf8');
    } catch {
      return '';
    } finally {
      if (fd !== null) {
        try { fs.closeSync(fd); } catch {}
      }
    }
  }

  async runSingleTest(
    binaryPath,
    subFolder,
    inputData,
    timeLimitMs,
    memoryLimitMb,
    problemCode = '',
    requireFreopen = false,
    inputFile = '',
    outputFile = ''
  ) {
    const safeInputName = this._sanitizeExactIoFileName(inputFile);
    const safeOutputName = this._sanitizeExactIoFileName(outputFile);
    const isRustSupportedInput = !safeInputName || /\.(?:inp|in)$/i.test(safeInputName);
    const isRustSupportedOutput = !safeOutputName || /\.out$/i.test(safeOutputName);
    const needsArbitraryFileIo = !isRustSupportedInput || !isRustSupportedOutput;

    if (nativeJudge && process.platform === 'win32' && !needsArbitraryFileIo) {
      try {
        if (safeInputName) {
          try { fs.writeFileSync(path.join(subFolder, safeInputName), inputData || '', 'utf8'); } catch {}
        }
        if (safeOutputName) {
          try { fs.unlinkSync(path.join(subFolder, safeOutputName)); } catch {}
        }

        const effectiveCode =
          this._extractFileIoBase(inputFile) ||
          this._extractFileIoBase(outputFile) ||
          (problemCode ? String(problemCode).trim() : '');
        const runOpts = {
          executablePath: binaryPath,
          workingDir: subFolder,
          inputData: inputData || '',
          timeLimitMs: Math.max(50, Number(timeLimitMs) || 1000),
          memoryLimitMb: Math.max(16, Number(memoryLimitMb) || 256),
          requireFreopen: !!requireFreopen,
        };
        if (effectiveCode) runOpts.problemCode = effectiveCode;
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
        const capturedStderr = (res.stderr || '').slice(0, 16384);
        let output = res.outputPreview || '';
        if (!output && safeOutputName) {
          const directOutPath = path.join(subFolder, safeOutputName);
          if (fs.existsSync(directOutPath)) {
            output = this._readFileUtf8Capped(directOutPath, 512 * 1024);
          }
        }
        if (safeOutputName) {
          try { fs.unlinkSync(path.join(subFolder, safeOutputName)); } catch {}
        }
        let message = null;
        if (status === 'TLE') {
          message = `Chạy quá thời gian quy định (${timeLimitMs}ms - CPU: ${res.cpuTimeMs}ms)`;
        } else if (status === 'MLE') {
          message = `Vượt giới hạn bộ nhớ (${memoryLimitMb} MiB - Thực tế: ${Math.round(res.memoryKb / 1024)} MiB)`;
        } else if (status === 'RE') {
          message = `Runtime Error (exit ${res.exitCode}): ${capturedStderr || 'Lỗi thực thi'}`;
        } else if (status === 'WA') {
          message = 'Quy chế thi bắt buộc dùng freopen. Không tìm thấy tệp đầu ra (.out).';
        }

        return {
          status,
          time: res.cpuTimeMs,
          memory: Math.round(res.memoryKb / 1024),
          memoryKb: Number(res.memoryKb) || 0,
          output,
          stderr: capturedStderr,
          message,
          exitCode: Number.isFinite(Number(res.exitCode)) ? Number(res.exitCode) : (status === 'OK' ? 0 : null),
        };
      } catch (err) {
        console.error('Rust native runTestcase error, falling back:', err);
      }
    }

    const info = this._getCompilerInfo();
    if (info.mode === 'docker') {
      return this.runSingleTestDocker(binaryPath, subFolder, inputData, timeLimitMs, memoryLimitMb, problemCode, requireFreopen, inputFile, outputFile);
    }
    return this.runSingleTestNative(binaryPath, subFolder, inputData, timeLimitMs, memoryLimitMb, problemCode, requireFreopen, inputFile, outputFile);
  }

  async runSingleTestNative(
    binaryPath,
    subFolder,
    inputData,
    timeLimitMs,
    memoryLimitMb,
    problemCode = '',
    requireFreopen = false,
    inputFile = '',
    outputFile = ''
  ) {
    let srcContent = '';
    try {
      const srcPath = path.join(subFolder, 'solution.cpp');
      if (fs.existsSync(srcPath)) {
        srcContent = fs.readFileSync(srcPath, 'utf8');
      }
    } catch {}

    const candidateNames = this._collectFileIoCandidates(srcContent, problemCode, inputFile, outputFile);
    const safeInputName = this._sanitizeExactIoFileName(inputFile);
    const safeOutputName = this._sanitizeExactIoFileName(outputFile);

    // Isolate every native run in a fresh per-test directory so Low-IL binaries (from Rust compileCode)
    // can write arbitrary freopen output files (e.g. output.txt) without modifying subFolder or leaking state across batch runs.
    const execCwd = path.join(subFolder, `tc_io_${crypto.randomBytes(4).toString('hex')}`);
    let useIsolatedDir = false;
    try {
      fs.mkdirSync(execCwd, { recursive: true });
      if (process.platform === 'win32') {
        spawnSync('icacls.exe', [execCwd, '/setintegritylevel', '(OI)(CI)L'], {
          windowsHide: true,
          stdio: 'ignore',
          timeout: 3000
        });
      }
      useIsolatedDir = true;
    } catch {
      useIsolatedDir = false;
    }
    const runCwd = useIsolatedDir ? execCwd : subFolder;

    if (!useIsolatedDir) {
      try {
        const files = fs.readdirSync(runCwd);
        for (const f of files) {
          if (f.toLowerCase().endsWith('.out') || (safeOutputName && f.toLowerCase() === safeOutputName.toLowerCase())) {
            try { fs.unlinkSync(path.join(runCwd, f)); } catch {}
          }
        }
      } catch {}
      if (safeOutputName) {
        try { fs.unlinkSync(path.join(runCwd, safeOutputName)); } catch {}
      }
    }

    const createdInpPaths = [];
    const writeInp = (filename) => {
      try {
        const p = path.join(runCwd, filename);
        fs.writeFileSync(p, inputData, 'utf8');
        createdInpPaths.push(p);
      } catch {}
    };

    if (safeInputName) {
      writeInp(safeInputName);
    }
    writeInp('.inp');
    writeInp('.INP');
    writeInp('.in');
    writeInp('.IN');
    for (const name of candidateNames) {
      writeInp(`${name}.inp`);
      writeInp(`${name}.INP`);
      writeInp(`${name}.in`);
      writeInp(`${name}.IN`);
    }

    return new Promise((resolve) => {
      const startTime = process.hrtime.bigint();
      let stdout = '';
      let stderr = '';
      let isTimeout = false;
      let killed = false;
      let cleanedUp = false;

      const cleanupRunFiles = () => {
        if (cleanedUp) return;
        cleanedUp = true;
        if (useIsolatedDir) {
          try { fs.rmSync(execCwd, { recursive: true, force: true }); } catch {}
          return;
        }
        for (const p of createdInpPaths) {
          try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch {}
        }
        if (safeOutputName) {
          try { fs.unlinkSync(path.join(runCwd, safeOutputName)); } catch {}
        }
        try {
          const files = fs.readdirSync(runCwd);
          for (const f of files) {
            const fl = f.toLowerCase();
            if (
              fl.endsWith('.out') ||
              fl.endsWith('.inp') ||
              fl.endsWith('.in') ||
              fl === '.inp' ||
              fl === '.out' ||
              fl === '.in' ||
              (safeOutputName && fl === safeOutputName.toLowerCase())
            ) {
              try { fs.unlinkSync(path.join(runCwd, f)); } catch {}
            }
          }
        } catch {}
      };

      const compiler = this._getCompilerInfo().nativeGppPath || '';
      const compilerDir = compiler ? path.dirname(compiler) : '';
      const env = Object.assign({}, process.env, {
        PATH: compilerDir ? `${compilerDir};${process.env.PATH || ''}` : process.env.PATH
      });

      const child = spawn(binaryPath, [], {
        cwd: runCwd,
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
        } catch {}
      }, timeLimitMs + 500);

      try {
        child.stdin.write(inputData);
        child.stdin.end();
      } catch {}

      child.stdout.on('data', (chunk) => {
        if (stdout.length < OUTPUT_CAP_BYTES) stdout += chunk.toString();
      });

      child.stderr.on('data', (chunk) => {
        if (stderr.length < 16 * 1024) stderr += chunk.toString();
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        cleanupRunFiles();
        const durationMs = Number((process.hrtime.bigint() - startTime) / 1000000n);
        resolve({ status: 'RE', error: err.message, message: err.message, time: durationMs, memory: 0, output: stdout, stderr: stderr.slice(0, 16384) });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        const durationMs = Math.max(1, Number((process.hrtime.bigint() - startTime) / 1000000n));
        const capturedStderr = stderr.slice(0, 16384);

        let effectiveOutput = stdout;
        let foundOutFile = false;

        if (safeOutputName) {
          const exactOutPath = path.join(runCwd, safeOutputName);
          if (fs.existsSync(exactOutPath)) {
            try {
              if (fs.statSync(exactOutPath).isFile()) {
                const fc = this._readFileUtf8Capped(exactOutPath, 512 * 1024);
                foundOutFile = true;
                if (fc.length > 0 || !effectiveOutput.trim()) {
                  effectiveOutput = fc;
                }
              }
            } catch {}
          }
        }

        if (!foundOutFile) {
          try {
            const files = fs.readdirSync(runCwd);
            const outFiles = files.filter(f => f.toLowerCase().endsWith('.out'));
            for (const ofile of outFiles) {
              const outPath = path.join(runCwd, ofile);
              if (fs.existsSync(outPath) && fs.statSync(outPath).isFile()) {
                const fc = this._readFileUtf8Capped(outPath, 512 * 1024);
                foundOutFile = true;
                if (fc.length > 0 || !effectiveOutput.trim()) {
                  effectiveOutput = fc;
                  break;
                }
              }
            }
          } catch {}
        }

        cleanupRunFiles();

        if (requireFreopen && !foundOutFile) {
          return resolve({
            status: 'WA', time: durationMs, memory: 0, output: effectiveOutput,
            stderr: capturedStderr,
            message: `Quy chế thi bắt buộc dùng freopen. Không tìm thấy tệp đầu ra (.out).`
          });
        }

        if (isTimeout) {
          return resolve({
            status: 'TLE', time: timeLimitMs, memory: memoryLimitMb || 0,
            output: effectiveOutput,
            stderr: capturedStderr,
            message: `Chạy quá thời gian quy định (${timeLimitMs}ms)`
          });
        }

        if (code !== 0 && !killed) {
          return resolve({
            status: 'RE', time: durationMs, memory: 0, output: effectiveOutput,
            stderr: capturedStderr,
            exitCode: Number.isFinite(Number(code)) ? Number(code) : 1,
            message: `Runtime Error (exit ${code}): ${capturedStderr || 'Segmentation fault hoặc chia cho 0'}`
          });
        }

        resolve({ status: 'OK', time: durationMs, memory: 0, output: effectiveOutput, stderr: capturedStderr, exitCode: 0, message: null });
      });
    });
  }

  async runSingleTestDocker(
    binaryPath,
    subFolder,
    inputData,
    timeLimitMs,
    memoryLimitMb,
    problemCode = '',
    requireFreopen = false,
    inputFile = '',
    outputFile = ''
  ) {
    const memBytes = Math.min(memoryLimitMb * 1024 * 1024, DOCKER_MEMORY_BYTES);

    // Collect candidate problem/task names for file I/O (.inp / .in / .out)
    let srcContent = '';
    try {
      const srcPath = path.join(subFolder, 'solution.cpp');
      if (fs.existsSync(srcPath)) {
        srcContent = fs.readFileSync(srcPath, 'utf8');
      }
    } catch {}
    const candidateNames = this._collectFileIoCandidates(srcContent, problemCode, inputFile, outputFile);

    // Clean up any stale .out files in subFolder before running
    try {
      const files = fs.readdirSync(subFolder);
      for (const f of files) {
        if (f.toLowerCase().endsWith('.out')) {
          try { fs.unlinkSync(path.join(subFolder, f)); } catch {}
        }
      }
    } catch {}

    // Write .inp and .in files for all candidate names
    const createdInpPaths = [];
    const writeInp = (filename) => {
      try {
        const p = path.join(subFolder, filename);
        fs.writeFileSync(p, inputData, 'utf8');
        createdInpPaths.push(p);
      } catch {}
    };

    writeInp('.inp');
    writeInp('.INP');
    writeInp('.in');
    writeInp('.IN');
    for (const name of candidateNames) {
      writeInp(`${name}.inp`);
      writeInp(`${name}.INP`);
      writeInp(`${name}.in`);
      writeInp(`${name}.IN`);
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
        try { child.kill('SIGKILL'); } catch {}
        try { execSync(`docker rm -f ${containerName}`, { stdio: 'ignore', timeout: 3000 }); } catch {}
      }, timeLimitMs + 1000); // +1s for Docker overhead

      try {
        child.stdin.write(inputData);
        child.stdin.end();
      } catch {}

      child.stdout.on('data', (chunk) => {
        if (stdout.length < OUTPUT_CAP_BYTES) stdout += chunk.toString();
      });

      child.stderr.on('data', (chunk) => {
        if (stderr.length < 16 * 1024) stderr += chunk.toString();
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        const durationMs = Number((process.hrtime.bigint() - startTime) / 1000000n);
        resolve({ status: 'RE', error: err.message, message: err.message, time: durationMs, memory: 0, output: stdout, stderr: stderr.slice(0, 16384) });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        const durationMs = Math.max(1, Number((process.hrtime.bigint() - startTime) / 1000000n));
        const capturedStderr = stderr.slice(0, 16384);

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
        } catch {}

        // Cleanup all created inp and generated out files
        for (const p of createdInpPaths) {
          try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch {}
        }
        try {
          const files = fs.readdirSync(subFolder);
          for (const f of files) {
            const fl = f.toLowerCase();
            if (fl.endsWith('.out') || fl.endsWith('.inp') || fl.endsWith('.in') || fl === '.inp' || fl === '.out' || fl === '.in') {
              try { fs.unlinkSync(path.join(subFolder, f)); } catch {}
            }
          }
        } catch {}

        // Strict freopen check
        if (requireFreopen && !foundOutFile) {
          return resolve({
            status: 'WA', time: durationMs, memory: 0, output: effectiveOutput,
            stderr: capturedStderr,
            message: `Quy chế thi bắt buộc dùng freopen. Không tìm thấy tệp đầu ra (.out).`
          });
        }

        if (isTimeout) {
          return resolve({
            status: 'TLE', time: timeLimitMs, memory: memoryLimitMb || 0,
            output: effectiveOutput,
            stderr: capturedStderr,
            message: `Chạy quá thời gian quy định (${timeLimitMs}ms)`
          });
        }

        // OOM: Docker exits 137 on OOM kill
        if (code === 137 && !isTimeout) {
          return resolve({
            status: 'MLE', time: durationMs, memory: memoryLimitMb,
            output: '', stderr: capturedStderr, message: `Vượt giới hạn bộ nhớ (${memoryLimitMb} MiB)`
          });
        }

        if (code !== 0) {
          return resolve({
            status: 'RE', time: durationMs, memory: 0, output: effectiveOutput,
            stderr: capturedStderr,
            exitCode: Number.isFinite(Number(code)) ? Number(code) : 1,
            message: `Runtime Error (exit ${code}): ${capturedStderr || 'Segmentation fault hoặc chia cho 0'}`
          });
        }

        resolve({ status: 'OK', time: durationMs, memory: 0, output: effectiveOutput, stderr: capturedStderr, exitCode: 0, message: null });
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
    const modeLabel = info.mode === 'rust_sandbox'
      ? `Rust Win32 Sandbox (${path.basename(info.nativeGppPath || 'g++')})`
      : (info.mode === 'docker'
          ? 'Docker Sandbox'
          : `Trình biên dịch Native (${path.basename(info.nativeGppPath || 'g++')})`);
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

    const computeTestWeight = (tc) => {
      if (totalDefinedScore > 0) {
        const rawScore = (tc.score !== undefined && tc.score !== null && !isNaN(Number(tc.score)))
          ? Number(tc.score)
          : (totalDefinedScore / testCases.length);
        return (rawScore / totalDefinedScore) * maxProbPoints;
      }
      return testCases.length > 0 ? (maxProbPoints / testCases.length) : 0;
    };

    const canUseRustBatch =
      Boolean(nativeJudge && typeof nativeJudge.gradeBatch === 'function') &&
      process.platform === 'win32' &&
      !checkerInfo &&
      !submission.forceSequential;

    if (canUseRustBatch) {
      try {
        const requireFreopen = !!submission.requireFreopen;
        const batchInputs = testCases.map((tc, idx) => ({
          index: idx + 1,
          name: tc.name || `test${String(idx + 1).padStart(2, '0')}`,
          inputPath: tc.inputPath && fs.existsSync(tc.inputPath) ? tc.inputPath : undefined,
          inputData: tc.inputPath && fs.existsSync(tc.inputPath) ? undefined : (tc.input || ''),
          expectedPath: tc.expectedPath && fs.existsSync(tc.expectedPath) ? tc.expectedPath : undefined,
          expectedData: tc.expectedPath && fs.existsSync(tc.expectedPath) ? undefined : (tc.expectedOutput || ''),
          score: (tc.score !== undefined && tc.score !== null && !isNaN(Number(tc.score))) ? Number(tc.score) : undefined,
          isSample: !!tc.isSample,
          isTrap: !!tc.isTrap
        }));

        if (onProgress) {
          onProgress({
            status: 'TESTING',
            currentTest: 1,
            totalTests: testCases.length,
            message: `Đang chấm song song ${testCases.length} bộ test trên Rust Core Pool...`
          });
        }

        const liveDetailsMap = new Map();
        const progressCb = onProgress
          ? (itemRes) => {
              if (!itemRes || !itemRes.index) return;
              const memMb = Math.round((itemRes.memoryKb || 0) / 1024);
              liveDetailsMap.set(itemRes.index, {
                testIndex: itemRes.index,
                name: itemRes.name || `test${String(itemRes.index).padStart(2, '0')}`,
                status: itemRes.verdict,
                time: itemRes.cpuTimeMs || 0,
                memory: memMb
              });
              const sortedLive = Array.from(liveDetailsMap.values()).sort((a, b) => a.testIndex - b.testIndex);
              onProgress({
                status: 'TESTING',
                currentTest: sortedLive.length,
                totalTests: testCases.length,
                lastTestIndex: itemRes.index,
                lastTestStatus: itemRes.verdict,
                lastTestTime: itemRes.cpuTimeMs || 0,
                lastTestMemory: memMb,
                details: sortedLive,
                message: `Đã chấm ${sortedLive.length}/${testCases.length} test (Test #${itemRes.index}: ${itemRes.verdict})`
              });
            }
          : undefined;

        const batchProblemCode =
          this._extractFileIoBase(problem.inputFile) ||
          this._extractFileIoBase(problem.outputFile) ||
          (problem.code ? String(problem.code).trim() : '');
        const batchOpts = {
          executablePath: binaryPath,
          baseWorkDir: subFolder,
          problemCode: batchProblemCode || undefined,
          requireFreopen,
          timeLimitMs: Math.max(50, Number(timeLimit) || 1000),
          memoryLimitMb: Math.max(16, Number(memoryLimit) || 256),
          includeIoPreview: true,
          testcases: batchInputs
        };

        const batchResults = progressCb
          ? await nativeJudge.gradeBatch(batchOpts, progressCb)
          : await nativeJudge.gradeBatch(batchOpts);

        for (let i = 0; i < testCases.length; i++) {
          const tc = testCases[i];
          const tcWeight = computeTestWeight(tc);
          const item = batchResults[i] || batchResults.find(r => r.index === i + 1);
          const testStatus = item ? item.verdict : 'RE';
          const runTime = item ? (item.cpuTimeMs || 0) : 0;
          const runMem = item ? Math.round((item.memoryKb || 0) / 1024) : 0;

          maxTime = Math.max(maxTime, runTime);
          maxMem = Math.max(maxMem, runMem);

          if (testStatus === 'AC') {
            passedCount++;
            earnedScore += tcWeight;
          } else if (overallStatus === 'AC') {
            overallStatus = testStatus;
          }

          testResults.push({
            testIndex: i + 1,
            name: tc.name || (item && item.name) || `test${String(i + 1).padStart(2, '0')}`,
            status: testStatus,
            time: runTime,
            memory: runMem,
            isSample: tc.isSample,
            isTrap: tc.isTrap,
            scoreEarned: testStatus === 'AC' ? Math.round(tcWeight * 100) / 100 : 0,
            message: item && item.message ? item.message : null,
            input: (item && item.inputPreview !== undefined && item.inputPreview !== null) ? item.inputPreview : (tc.input || ''),
            userOutput: (item && item.outputPreview !== undefined && item.outputPreview !== null) ? item.outputPreview : '',
            expectedOutput: (item && item.expectedPreview !== undefined && item.expectedPreview !== null) ? item.expectedPreview : (tc.expectedOutput || ''),
            diff: item && Array.isArray(item.diff) ? item.diff : undefined,
            diffTruncated: item && item.diffTruncated !== undefined && item.diffTruncated !== null ? item.diffTruncated : undefined
          });
        }

        try { fs.rmSync(subFolder, { recursive: true, force: true }); } catch {}

        const finalScoreBatch = passedCount === testCases.length
          ? maxProbPoints
          : Math.min(maxProbPoints, Math.round(earnedScore * 10) / 10);

        return {
          status: overallStatus,
          score: finalScoreBatch,
          passedTests: passedCount,
          totalTests: testCases.length,
          executionTime: maxTime,
          memoryUsed: maxMem,
          details: testResults
        };
      } catch (batchErr) {
        console.error('[Judge gradeBatch error, falling back to sequential]:', batchErr);
        // Reset accumulators before sequential fallback
        testResults.length = 0;
        passedCount = 0;
        earnedScore = 0;
        maxTime = 0;
        maxMem = 0;
        overallStatus = 'AC';
      }
    }

    for (let i = 0; i < testCases.length; i++) {
      const tc = testCases[i];
      const tcWeight = computeTestWeight(tc);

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
        binaryPath,
        subFolder,
        tc.input,
        timeLimit,
        memoryLimit,
        problem.code,
        requireFreopen,
        problem.inputFile || '',
        problem.outputFile || ''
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

  // ── runCustomInput (student custom test — no score impact, up to 512 KB Large-IO) ──

  _countOutputLines(str) {
    if (!str || typeof str !== 'string') return 0;
    const normalized = str.replace(/\r\n/g, '\n');
    const trimmedTrailingNl = normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized;
    if (trimmedTrailingNl.length === 0) return normalized.length > 0 ? 1 : 0;
    let lines = 1;
    for (let i = 0; i < trimmedTrailingNl.length; i += 1) {
      if (trimmedTrailingNl.charCodeAt(i) === 10) lines += 1;
    }
    return lines;
  }

  _normalizeStressOutput(str) {
    if (!str || typeof str !== 'string') return '';
    const lines = str.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').map((l) => l.trimEnd());
    while (lines.length > 0 && lines[lines.length - 1] === '') {
      lines.pop();
    }
    return lines.join('\n');
  }

  async compileCheckOnly({
    code,
    fileName = 'main.cpp',
    memoryLimit = 256,
    extraHeaders = []
  } = {}) {
    const safeDisplayName = this._sanitizeDisplayFileName(fileName, 'main.cpp');
    const clampedMem = Math.min(256, Math.max(32, Number.isFinite(Number(memoryLimit)) ? Math.round(Number(memoryLimit)) : 256));

    const info = this._getCompilerInfo();
    if (info.mode === 'none') {
      const reason = 'Không tìm thấy trình biên dịch C++ (Docker hoặc MinGW/G++).';
      return {
        success: false,
        status: 'INFRASTRUCTURE_ERROR',
        compileTimeMs: 0,
        errorCount: 0,
        warningCount: 0,
        diagnostics: [],
        rawLog: reason
      };
    }

    const secViolation = this.checkCodeSecurity(code);
    if (secViolation) {
      return {
        success: false,
        status: 'CE',
        compileTimeMs: 0,
        errorCount: 1,
        warningCount: 0,
        diagnostics: [{
          file: safeDisplayName,
          line: 1,
          column: 1,
          severity: 'error',
          message: secViolation,
          raw: `${safeDisplayName}:1:1: error: ${secViolation}`
        }],
        rawLog: secViolation
      };
    }

    const headerCheck = this._sanitizeExtraHeaders(extraHeaders);
    if (!headerCheck.ok) {
      return {
        success: false,
        status: 'CE',
        compileTimeMs: 0,
        errorCount: 1,
        warningCount: 0,
        diagnostics: [{
          file: safeDisplayName,
          line: 1,
          column: 1,
          severity: 'error',
          message: headerCheck.error,
          raw: `${safeDisplayName}:1:1: error: ${headerCheck.error}`
        }],
        rawLog: headerCheck.error
      };
    }

    const startNs = process.hrtime.bigint();
    let compileRes = null;
    try {
      compileRes = await this.compileCode(
        `check_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        code,
        clampedMem,
        { extraHeaders: headerCheck.headers }
      );
    } finally {
      if (compileRes && compileRes.subFolder) {
        try { fs.rmSync(compileRes.subFolder, { recursive: true, force: true }); } catch {}
      }
    }

    const compileTimeMs = Math.max(1, Number((process.hrtime.bigint() - startNs) / 1000000n));
    const rawOutput = compileRes && compileRes.success
      ? (compileRes.warnings || '')
      : ((compileRes && compileRes.error) || 'Lỗi biên dịch');
    const cleanLog = this._sanitizeRawCompilerLog(rawOutput, safeDisplayName);
    const diagnostics = this.parseCompilerDiagnostics(rawOutput, safeDisplayName);

    let errorCount = diagnostics.filter((d) => d.severity === 'error').length;
    const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;
    if (!compileRes || !compileRes.success) {
      if (errorCount === 0) {
        const fallbackMsg = cleanLog || 'Lỗi biên dịch';
        diagnostics.push({
          file: safeDisplayName,
          line: 1,
          column: 1,
          severity: 'error',
          message: fallbackMsg,
          raw: fallbackMsg
        });
        errorCount = 1;
      }
    }

    return {
      success: Boolean(compileRes && compileRes.success),
      status: compileRes && compileRes.success ? 'OK' : 'CE',
      compileTimeMs,
      errorCount,
      warningCount,
      diagnostics,
      rawLog: cleanLog
    };
  }

  _stripCppCommentsForScan(src = '') {
    if (!src || typeof src !== 'string') return '';
    let out = '';
    let i = 0;
    const len = src.length;
    let inStr = false;
    let strQuote = '';
    while (i < len) {
      const ch = src[i];
      const next = i + 1 < len ? src[i + 1] : '';
      if (inStr) {
        out += ch;
        if (ch === '\\' && i + 1 < len) {
          out += next;
          i += 2;
          continue;
        }
        if (ch === strQuote) inStr = false;
        i += 1;
        continue;
      }
      if (ch === '/' && next === '/') {
        while (i < len && src[i] !== '\n') i += 1;
        continue;
      }
      if (ch === '/' && next === '*') {
        i += 2;
        while (i < len && !(src[i] === '*' && src[i + 1] === '/')) {
          if (src[i] === '\n') out += '\n';
          i += 1;
        }
        i += 2;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inStr = true;
        strQuote = ch;
        out += ch;
        i += 1;
        continue;
      }
      out += ch;
      i += 1;
    }
    return out;
  }

  _sanitizeDetectedIoFileName(rawName) {
    if (!rawName || typeof rawName !== 'string') return null;
    let s = rawName.trim();
    if (s.startsWith('./')) s = s.slice(2);
    if (!s || s.length > 64 || s.includes('..') || s.includes('/') || s.includes('\\')) return null;
    if (!/^[A-Za-z0-9._-]+$/.test(s)) return null;
    return s;
  }

  _detectFreopenPair(code = '') {
    if (!code || typeof code !== 'string') return null;
    const stripped = this._stripCppCommentsForScan(code);
    let inputFile = null;
    let outputFile = null;

    // 1. Direct freopen("NAME.INP", "r", stdin) / freopen("NAME.OUT", "w", stdout)
    const freopenRe = /\bfreopen\s*\(\s*"([^"\\]+)"\s*,\s*"([^"]*)"\s*,\s*(stdin|stdout)\s*\)/gi;
    let m;
    while ((m = freopenRe.exec(stripped)) !== null) {
      const cleanName = this._sanitizeDetectedIoFileName(m[1]);
      if (!cleanName) continue;
      const mode = String(m[2] || '').toLowerCase();
      const stream = String(m[3] || '').toLowerCase();
      if ((stream === 'stdin' || mode.startsWith('r')) && !inputFile) {
        inputFile = cleanName;
      } else if ((stream === 'stdout' || mode.startsWith('w') || mode.startsWith('a')) && !outputFile) {
        outputFile = cleanName;
      }
    }

    // 2. #define TASK "NAME" + freopen(TASK ".inp", ...) / freopen(TASK ".INP", ...)
    if (!inputFile || !outputFile) {
      const taskMatch = stripped.match(/#define\s+TASK\s+"([^"\\]+)"/i);
      if (taskMatch && taskMatch[1]) {
        const base = this._extractFileIoBase(taskMatch[1]);
        if (base) {
          if (!inputFile) {
            const inSuffixMatch = stripped.match(/\bfreopen\s*\(\s*TASK\s*"(\.[A-Za-z0-9]+)"[^)]*stdin/i);
            if (inSuffixMatch) {
              inputFile = `${base}${inSuffixMatch[1]}`;
            } else if (/\bfreopen\s*\(\s*TASK\b[^)]*stdin/i.test(stripped)) {
              inputFile = `${base}.inp`;
            }
          }
          if (!outputFile) {
            const outSuffixMatch = stripped.match(/\bfreopen\s*\(\s*TASK\s*"(\.[A-Za-z0-9]+)"[^)]*stdout/i);
            if (outSuffixMatch) {
              outputFile = `${base}${outSuffixMatch[1]}`;
            } else if (/\bfreopen\s*\(\s*TASK\b[^)]*stdout/i.test(stripped)) {
              outputFile = `${base}.out`;
            }
          }
        }
      }
    }

    // 3. ifstream / ofstream / .open("NAME.INP" | "NAME.OUT" | "input.txt" | "output.txt")
    if (!inputFile || !outputFile) {
      const streamRe = /\b(ifstream|ofstream|fstream)\s+\w+\s*\(\s*"([^"\\]+)"|\.\s*open\s*\(\s*"([^"\\]+)"/gi;
      while ((m = streamRe.exec(stripped)) !== null) {
        const streamKind = String(m[1] || '').toLowerCase();
        const raw = m[2] || m[3];
        const cleanName = this._sanitizeDetectedIoFileName(raw);
        if (!cleanName) continue;
        const lower = cleanName.toLowerCase();
        if ((lower.endsWith('.inp') || lower.endsWith('.in') || (streamKind === 'ifstream' && lower.endsWith('.txt'))) && !inputFile) {
          inputFile = cleanName;
        } else if ((lower.endsWith('.out') || (streamKind === 'ofstream' && lower.endsWith('.txt'))) && !outputFile) {
          outputFile = cleanName;
        }
      }
    }

    if (!inputFile && !outputFile) return null;
    return { inputFile, outputFile };
  }

  async runCustomInput(
    code,
    customInput,
    timeLimit = 2000,
    memoryLimit = 256,
    problemCode = '',
    inputFile = '',
    outputFile = '',
    options = {}
  ) {
    const maxOutputBytes = Math.min(512 * 1024, Math.max(4096, Number(options && options.maxOutputBytes) || 512 * 1024));
    const safeDisplayName = this._sanitizeDisplayFileName(options && options.fileName, 'main.cpp');
    const extraHeaders = options && options.extraHeaders;
    const detectedFreopen = this._detectFreopenPair(code);

    const info = this._getCompilerInfo();
    if (info.mode === 'none') {
      const reason = 'Không tìm thấy trình biên dịch C++ (Docker hoặc MinGW/G++).';
      return {
        status: 'INFRASTRUCTURE_ERROR',
        time: 0,
        memory: 0,
        stdout: '',
        stderr: reason,
        message: reason,
        stdoutTotalBytes: 0,
        stdoutTruncated: false,
        lineCount: 0,
        exitCode: null,
        diagnostics: [],
        detectedFreopen
      };
    }

    const compileRes = await this.compileCode(
      `custom_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      code,
      memoryLimit,
      { extraHeaders }
    );
    if (!compileRes.success) {
      const ceError = compileRes.error || 'Lỗi biên dịch';
      const cleanCe = this._sanitizeRawCompilerLog(ceError, safeDisplayName);
      const diagnostics = this.parseCompilerDiagnostics(ceError, safeDisplayName);
      return {
        status: 'CE',
        time: 0,
        memory: 0,
        stdout: '',
        stderr: cleanCe,
        message: cleanCe,
        stdoutTotalBytes: 0,
        stdoutTruncated: false,
        lineCount: 0,
        exitCode: null,
        diagnostics,
        detectedFreopen
      };
    }

    let targetCode =
      this._extractFileIoBase(inputFile) ||
      this._extractFileIoBase(outputFile) ||
      (detectedFreopen && (this._extractFileIoBase(detectedFreopen.inputFile) || this._extractFileIoBase(detectedFreopen.outputFile))) ||
      (problemCode ? String(problemCode).trim() : '');
    if (!targetCode && code) {
      const discovered = Array.from(this._collectFileIoCandidates(code, '', '', ''));
      if (discovered.length > 0) targetCode = discovered[0];
    }

    let result;
    try {
      result = await this.runSingleTest(
        compileRes.binaryPath,
        compileRes.subFolder,
        customInput || '',
        timeLimit,
        memoryLimit,
        targetCode,
        false,
        inputFile || (detectedFreopen && detectedFreopen.inputFile) || '',
        outputFile || (detectedFreopen && detectedFreopen.outputFile) || ''
      );
    } finally {
      try { fs.rmSync(compileRes.subFolder, { recursive: true, force: true }); } catch {}
    }

    const isOk = result.status === 'OK';
    const rawStdout = typeof result.output === 'string' ? result.output : '';
    const stdoutTotalBytes = Buffer.byteLength(rawStdout, 'utf8');
    const stdoutTruncated = stdoutTotalBytes > maxOutputBytes;
    const stdout = stdoutTruncated
      ? Buffer.from(rawStdout, 'utf8').subarray(0, maxOutputBytes).toString('utf8')
      : rawStdout;
    const lineCount = this._countOutputLines(stdout);
    const rawStderr = (result.stderr || '').slice(0, 16384);
    const detailMessage = result.message || result.error || '';
    let exitCode = null;
    if (isOk) {
      exitCode = 0;
    } else if (result.status === 'RE') {
      const parsedExit = Number(result.exitCode);
      exitCode = Number.isFinite(parsedExit) && parsedExit !== 0 ? parsedExit : 1;
    }
    return {
      status: result.status,
      time: result.time || 0,
      memory: result.memory || 0,
      stdout,
      stderr: isOk ? rawStderr : (detailMessage || rawStderr),
      message: isOk ? '' : detailMessage,
      stdoutTotalBytes,
      stdoutTruncated,
      lineCount,
      exitCode,
      diagnostics: [],
      detectedFreopen
    };
  }

  // ── runBatchCustomInputs (Compile ONCE, run up to 25 custom tests with line-diff) ──

  _compareBatchOutput(actualStr, expectedStr) {
    const normalizeLines = (raw) => {
      const lines = String(raw || '')
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .split('\n')
        .map((l) => l.replace(/[ \t]+$/g, ''));
      while (lines.length > 0 && lines[lines.length - 1] === '') {
        lines.pop();
      }
      return lines;
    };

    const actualLines = normalizeLines(actualStr);
    const expectedLines = normalizeLines(expectedStr);
    const maxLen = Math.max(actualLines.length, expectedLines.length);

    for (let i = 0; i < maxLen; i += 1) {
      const aLine = i < actualLines.length ? actualLines[i] : '';
      const eLine = i < expectedLines.length ? expectedLines[i] : '';
      if (aLine !== eLine) {
        return {
          match: false,
          diffLine: i + 1,
          actualLine: aLine,
          expectedLine: eLine
        };
      }
    }

    return {
      match: true,
      diffLine: null,
      actualLine: null,
      expectedLine: null
    };
  }

  async runBatchCustomInputs({
    code,
    fileName = 'main.cpp',
    extraHeaders = [],
    timeLimit = 1500,
    memoryLimit = 256,
    tests = [],
    problemCode = '',
    inputFile = '',
    outputFile = ''
  } = {}) {
    const MAX_ACTUAL_OUTPUT_BYTES = 64 * 1024;
    const clampedTime = Math.min(5000, Math.max(100, Number.isFinite(Number(timeLimit)) ? Math.round(Number(timeLimit)) : 1500));
    const clampedMem = Math.min(512, Math.max(32, Number.isFinite(Number(memoryLimit)) ? Math.round(Number(memoryLimit)) : 256));
    const safeDisplayName = this._sanitizeDisplayFileName(fileName, 'main.cpp');
    const safeTests = Array.isArray(tests) ? tests.slice(0, 25) : [];
    const detectedFreopen = this._detectFreopenPair(code);

    const info = this._getCompilerInfo();
    if (info.mode === 'none') {
      const reason = 'Không tìm thấy trình biên dịch C++ (Docker hoặc MinGW/G++).';
      return {
        compileOk: false,
        compileError: reason,
        diagnostics: [],
        compileTimeMs: 0,
        passed: 0,
        total: safeTests.length,
        results: [],
        detectedFreopen
      };
    }

    const compileStartNs = process.hrtime.bigint();
    const compileRes = await this.compileCode(
      `batch_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      code,
      clampedMem,
      { extraHeaders }
    );
    const compileTimeMs = Math.max(1, Number((process.hrtime.bigint() - compileStartNs) / 1000000n));

    if (!compileRes || !compileRes.success) {
      const rawErr = (compileRes && compileRes.error) || 'Lỗi biên dịch';
      const compileError = this._sanitizeRawCompilerLog(rawErr, safeDisplayName);
      const diagnostics = this.parseCompilerDiagnostics(rawErr, safeDisplayName);
      return {
        compileOk: false,
        compileError,
        diagnostics,
        compileTimeMs,
        passed: 0,
        total: safeTests.length,
        results: [],
        detectedFreopen
      };
    }

    let targetCode =
      this._extractFileIoBase(inputFile) ||
      this._extractFileIoBase(outputFile) ||
      (detectedFreopen && (this._extractFileIoBase(detectedFreopen.inputFile) || this._extractFileIoBase(detectedFreopen.outputFile))) ||
      (problemCode ? String(problemCode).trim() : '');
    if (!targetCode && code) {
      const discovered = Array.from(this._collectFileIoCandidates(code, '', '', ''));
      if (discovered.length > 0) targetCode = discovered[0];
    }

    const effectiveInputFile = inputFile || (detectedFreopen && detectedFreopen.inputFile) || '';
    const effectiveOutputFile = outputFile || (detectedFreopen && detectedFreopen.outputFile) || '';

    const results = [];
    let passed = 0;

    try {
      for (let i = 0; i < safeTests.length; i += 1) {
        const t = safeTests[i] || {};
        const testId = t.id !== undefined && t.id !== null && String(t.id).trim() ? String(t.id) : `t_${i + 1}`;
        const testName = typeof t.name === 'string' && t.name.trim() ? t.name.trim() : `Test #${i + 1}`;
        const inputData = typeof t.input === 'string' ? t.input : String(t.input ?? '');
        const hasExpected = typeof t.expectedOutput === 'string' && t.expectedOutput !== '';

        const runRes = await this.runSingleTest(
          compileRes.binaryPath,
          compileRes.subFolder,
          inputData,
          clampedTime,
          clampedMem,
          targetCode,
          false,
          effectiveInputFile,
          effectiveOutputFile
        );

        const rawStdout = typeof runRes.output === 'string' ? runRes.output : '';
        const outBytes = Buffer.byteLength(rawStdout, 'utf8');
        const outputTruncated = outBytes > MAX_ACTUAL_OUTPUT_BYTES;
        const actualOutput = outputTruncated
          ? Buffer.from(rawStdout, 'utf8').subarray(0, MAX_ACTUAL_OUTPUT_BYTES).toString('utf8')
          : rawStdout;
        const stderr = (runRes.stderr || '').slice(0, 8192);

        let exitCode = null;
        if (runRes.status === 'OK') {
          exitCode = 0;
        } else if (runRes.status === 'RE') {
          const parsedExit = Number(runRes.exitCode);
          exitCode = Number.isFinite(parsedExit) && parsedExit !== 0 ? parsedExit : 1;
        }

        let status = runRes.status;
        let diffLine = null;
        let actualLine = null;
        let expectedLine = null;
        let message = runRes.status === 'OK' ? '' : (runRes.message || runRes.error || '');

        if (runRes.status === 'OK') {
          if (hasExpected) {
            const cmp = this._compareBatchOutput(rawStdout, t.expectedOutput);
            if (cmp.match) {
              status = 'AC';
              passed += 1;
            } else {
              status = 'WA';
              diffLine = cmp.diffLine;
              actualLine = cmp.actualLine;
              expectedLine = cmp.expectedLine;
            }
          } else {
            status = 'RAN';
          }
        }

        results.push({
          id: testId,
          name: testName,
          status,
          timeMs: runRes.time || 0,
          memoryMb: runRes.memory || 0,
          exitCode,
          actualOutput,
          outputTruncated,
          stderr,
          message,
          diffLine,
          actualLine,
          expectedLine
        });
      }
    } finally {
      if (compileRes.subFolder) {
        try { fs.rmSync(compileRes.subFolder, { recursive: true, force: true }); } catch {}
      }
    }

    return {
      compileOk: true,
      compileTimeMs,
      passed,
      total: safeTests.length,
      results,
      detectedFreopen
    };
  }

  // ── Round 25: Step-by-Step C++17 Simulator & Hybrid Big-O Complexity Profiler ──

  async _runSingleTestForSimulation(binaryPath, subFolder, inputData, timeLimitMs, memoryLimitMb, targetCode = '') {
    if (nativeJudge && process.platform === 'win32') {
      const runOpts = {
        executablePath: binaryPath,
        workingDir: subFolder,
        inputData: inputData || '',
        timeLimitMs: Math.max(100, Number(timeLimitMs) || 1500),
        memoryLimitMb: Math.max(32, Number(memoryLimitMb) || 256),
        requireFreopen: false
      };
      if (targetCode) runOpts.problemCode = targetCode;
      const res = await nativeJudge.runTestcase(runOpts);
      const statusMap = { AC: 'OK', OK: 'OK', TLE: 'TLE', MLE: 'MLE', RE: 'RE', WA: 'WA' };
      const status = statusMap[res.verdict] || 'RE';
      return {
        status,
        timeMs: Number(res.cpuTimeMs) || 0,
        wallMs: Number(res.wallTimeMs) || 0,
        memoryKb: Number(res.memoryKb) || 0,
        exitCode: Number.isFinite(Number(res.exitCode)) ? Number(res.exitCode) : (status === 'OK' ? 0 : null),
        stdout: res.outputPreview || '',
        rawStderr: typeof res.stderr === 'string' ? res.stderr : ''
      };
    }

    // Fallback native runner with 1.2 MB stderr cap so trace JSONL is preserved without nativeJudge
    return new Promise((resolve) => {
      const startNs = process.hrtime.bigint();
      let stdout = '';
      let rawStderr = '';
      let isTimeout = false;
      const maxStderrCap = codeSimulator.MAX_TRACE_BYTES + 128 * 1024;
      const child = spawn(binaryPath, [], { cwd: subFolder, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
      const timer = setTimeout(() => {
        isTimeout = true;
        try { child.kill('SIGKILL'); } catch {}
      }, Math.max(100, Number(timeLimitMs) || 1500));

      try {
        child.stdin.write(inputData || '');
        child.stdin.end();
      } catch {}

      child.stdout.on('data', (chunk) => {
        if (stdout.length < 256 * 1024) stdout += chunk.toString();
      });
      child.stderr.on('data', (chunk) => {
        if (rawStderr.length < maxStderrCap) rawStderr += chunk.toString();
      });
      child.on('error', (err) => {
        clearTimeout(timer);
        const ms = Number((process.hrtime.bigint() - startNs) / 1000000n);
        resolve({ status: 'RE', timeMs: ms, wallMs: ms, memoryKb: 0, exitCode: 1, stdout, rawStderr: rawStderr || err.message });
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        const ms = Math.max(1, Number((process.hrtime.bigint() - startNs) / 1000000n));
        if (isTimeout) {
          return resolve({ status: 'TLE', timeMs: timeLimitMs, wallMs: ms, memoryKb: 0, exitCode: null, stdout, rawStderr });
        }
        if (code !== 0) {
          return resolve({ status: 'RE', timeMs: ms, wallMs: ms, memoryKb: 0, exitCode: Number(code) || 1, stdout, rawStderr });
        }
        resolve({ status: 'OK', timeMs: ms, wallMs: ms, memoryKb: 0, exitCode: 0, stdout, rawStderr });
      });
    });
  }

  async simulateCppExecution({
    code,
    input = '',
    extraHeaders = [],
    fileName = 'main.cpp',
    watchExpressions = [],
    timeLimit = codeSimulator.MAX_TIME_LIMIT_MS,
    memoryLimit = 256,
    problemCode = '',
    inputFile = '',
    outputFile = ''
  } = {}) {
    const clampedTime = Math.min(
      codeSimulator.MAX_TIME_LIMIT_MS,
      Math.max(100, Number.isFinite(Number(timeLimit)) ? Math.round(Number(timeLimit)) : codeSimulator.MAX_TIME_LIMIT_MS)
    );
    const clampedMem = Math.min(256, Math.max(32, Number.isFinite(Number(memoryLimit)) ? Math.round(Number(memoryLimit)) : 256));
    const safeDisplayName = this._sanitizeDisplayFileName(fileName, 'main.cpp');
    const detectedFreopen = this._detectFreopenPair(code);

    const makeErrorReply = (status, msg, diagnostics = [], compileTimeMs = 0, watchWarning = null) => ({
      ok: false,
      status,
      compileTimeMs,
      runTimeMs: 0,
      memoryKb: 0,
      exitCode: null,
      truncated: false,
      truncationReason: null,
      hint: null,
      watchWarning,
      stdout: '',
      stderr: msg,
      detectedFreopen,
      compileError: msg,
      diagnostics,
      steps: []
    });

    const info = this._getCompilerInfo();
    if (info.mode === 'none') {
      return makeErrorReply('INFRASTRUCTURE_ERROR', 'Không tìm thấy trình biên dịch C++ (Docker hoặc MinGW/G++).');
    }

    // Security check ORIGINAL student code BEFORE instrumentation
    const secViolation = this.checkCodeSecurity(code);
    if (secViolation) {
      return makeErrorReply('CE', secViolation, [{
        file: safeDisplayName,
        line: 1,
        column: 1,
        severity: 'error',
        message: secViolation,
        raw: `${safeDisplayName}:1:1: error: ${secViolation}`
      }]);
    }

    const headerCheck = this._sanitizeExtraHeaders(extraHeaders);
    if (!headerCheck.ok) {
      return makeErrorReply('CE', headerCheck.error, [{
        file: safeDisplayName,
        line: 1,
        column: 1,
        severity: 'error',
        message: headerCheck.error,
        raw: `${safeDisplayName}:1:1: error: ${headerCheck.error}`
      }]);
    }

    const sanitizedWatches = codeSimulator.sanitizeWatchExpressions(watchExpressions);
    const traceHeaderContent = codeSimulator.generateTraceHeader();
    let watchWarning = null;

    const compileStartNs = process.hrtime.bigint();
    let inst = codeSimulator.instrumentCppSource(code, { watchExpressions: sanitizedWatches });
    let compileRes = await this.compileCode(
      `sim_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      inst.instrumentedCode,
      clampedMem,
      {
        extraHeaders: headerCheck.headers,
        _internalSkipSecurity: true,
        _internalHeaders: [{ name: '__chaucao_trace.h', content: traceHeaderContent }]
      }
    );

    if ((!compileRes || !compileRes.success) && sanitizedWatches.length > 0) {
      // Retry cleanly once without watch expressions in case a watch expression had invalid C++ syntax
      inst = codeSimulator.instrumentCppSource(code, { watchExpressions: [] });
      compileRes = await this.compileCode(
        `sim_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        inst.instrumentedCode,
        clampedMem,
        {
          extraHeaders: headerCheck.headers,
          _internalSkipSecurity: true,
          _internalHeaders: [{ name: '__chaucao_trace.h', content: traceHeaderContent }]
        }
      );
      if (compileRes && compileRes.success) {
        watchWarning = 'Một số biểu thức theo dõi (Watch) không hợp lệ nên đã tạm bỏ qua.';
      }
    }

    const compileTimeMs = Math.max(1, Number((process.hrtime.bigint() - compileStartNs) / 1000000n));

    if (!compileRes || !compileRes.success) {
      const rawErr = (compileRes && compileRes.error) || 'Lỗi biên dịch mã nguồn mô phỏng';
      const cleanCe = this._sanitizeRawCompilerLog(rawErr, safeDisplayName);
      const diagnostics = this.parseCompilerDiagnostics(rawErr, safeDisplayName);
      return makeErrorReply('CE', cleanCe, diagnostics, compileTimeMs, watchWarning);
    }

    let targetCode =
      this._extractFileIoBase(inputFile) ||
      this._extractFileIoBase(outputFile) ||
      (detectedFreopen && (this._extractFileIoBase(detectedFreopen.inputFile) || this._extractFileIoBase(detectedFreopen.outputFile))) ||
      (problemCode ? String(problemCode).trim() : '');
    if (!targetCode && code) {
      const discovered = Array.from(this._collectFileIoCandidates(code, '', '', ''));
      if (discovered.length > 0) targetCode = discovered[0];
    }

    let runRes;
    try {
      runRes = await this._runSingleTestForSimulation(
        compileRes.binaryPath,
        compileRes.subFolder,
        typeof input === 'string' ? input : '',
        clampedTime,
        clampedMem,
        targetCode
      );
    } finally {
      if (compileRes.subFolder) {
        try { fs.rmSync(compileRes.subFolder, { recursive: true, force: true }); } catch {}
      }
    }

    const parsedTrace = codeSimulator.parseTraceJsonl(runRes.rawStderr || '');
    const truncated = Boolean(parsedTrace.truncated);
    const finalStatus = truncated && runRes.status === 'OK' ? 'OK' : runRes.status;
    const truncationReason = truncated
      ? `Đã đạt giới hạn ${codeSimulator.MAX_STEPS} bước mô phỏng (hoặc 1 MB dữ liệu trace).`
      : null;
    const hint = truncated
      ? 'Chương trình có nhiều bước thực thi hoặc vòng lặp vô hạn. Hãy thử với bộ test nhỏ (N <= 15) để theo dõi từng bước rõ ràng.'
      : (finalStatus === 'RE'
        ? 'Chương trình gặp lỗi thực thi (Runtime Error). Kéo thanh bước về ngay trước dòng báo đỏ để kiểm tra giá trị biến (chia 0, tràn mảng).'
        : null);

    const cappedStdout = Buffer.byteLength(runRes.stdout || '', 'utf8') > 64 * 1024
      ? Buffer.from(runRes.stdout || '', 'utf8').subarray(0, 64 * 1024).toString('utf8')
      : (runRes.stdout || '');

    return {
      ok: true,
      status: finalStatus,
      compileTimeMs,
      runTimeMs: runRes.timeMs || 0,
      memoryKb: runRes.memoryKb || 0,
      exitCode: runRes.exitCode,
      truncated,
      truncationReason,
      hint,
      watchWarning,
      stdout: cappedStdout,
      stderr: (parsedTrace.cleanStderr || '').slice(0, 8192),
      detectedFreopen,
      compileError: null,
      diagnostics: [],
      steps: parsedTrace.steps
    };
  }

  async profileCodeComplexity({
    code,
    extraHeaders = [],
    fileName = 'main.cpp',
    inputMode = 'auto',
    schemaType = '',
    genCode = '',
    customNs = null,
    timeLimitMs = 1000,
    memoryLimitMb = 256
  } = {}) {
    const clampedTl = Math.min(5000, Math.max(100, Number.isFinite(Number(timeLimitMs)) ? Math.round(Number(timeLimitMs)) : 1000));
    const clampedMem = Math.min(512, Math.max(32, Number.isFinite(Number(memoryLimitMb)) ? Math.round(Number(memoryLimitMb)) : 256));
    const safeDisplayName = this._sanitizeDisplayFileName(fileName, 'main.cpp');
    const mode = inputMode === 'generator' ? 'generator' : (inputMode === 'schema' ? 'schema' : 'auto');

    const staticAnalysis = complexityProfiler.analyzeStaticComplexity(code);
    const inferredSpec = complexityProfiler.inferInputSpecFromCode(code);

    const validSchema = mode === 'schema' && Object.prototype.hasOwnProperty.call(complexityProfiler.SCHEMA_N_LADDERS, schemaType)
      ? schemaType
      : (inferredSpec.inferredKind === 'no_input' ? 'no_input' : inferredSpec.inferredKind);
    const inferredInputKind = mode === 'generator' ? 'generator' : validSchema;
    const inferredInputDescription = mode === 'generator'
      ? 'Sử dụng trình sinh test (gen.cpp) do học sinh tự viết'
      : inferredSpec.description;

    const makeFail = (status, msg, diagnostics = [], compileTimeMs = 0) => ({
      ok: false,
      status,
      compileTimeMs,
      compileError: msg,
      diagnostics,
      timeLimitMs: clampedTl,
      inputMode: mode,
      schemaType: validSchema,
      inferredInputKind,
      inferredInputDescription,
      estimatedBigO: staticAnalysis.staticHintBigO,
      estimatedSpaceBigO: staticAnalysis.estimatedSpaceBigO || 'O(1)',
      confidence: 0,
      maxSafeN: null,
      measurements: [],
      subtaskPredictions: [],
      staticAnalysis
    });

    const info = this._getCompilerInfo();
    if (info.mode === 'none') {
      return makeFail('INFRASTRUCTURE_ERROR', 'Không tìm thấy trình biên dịch C++ (Docker hoặc MinGW/G++).');
    }

    const secSol = this.checkCodeSecurity(code);
    if (secSol) {
      return makeFail('CE', secSol, [{
        file: safeDisplayName, line: 1, column: 1, severity: 'error', message: secSol, raw: `${safeDisplayName}:1:1: error: ${secSol}`
      }]);
    }

    const headerCheck = this._sanitizeExtraHeaders(extraHeaders);
    if (!headerCheck.ok) {
      return makeFail('CE', headerCheck.error, [{
        file: safeDisplayName, line: 1, column: 1, severity: 'error', message: headerCheck.error, raw: `${safeDisplayName}:1:1: error: ${headerCheck.error}`
      }]);
    }

    if (mode === 'generator') {
      if (typeof genCode !== 'string' || !genCode.trim()) {
        return makeFail('GEN_CE', 'Mã sinh test (gen.cpp) không được để trống ở chế độ Generator.');
      }
      const secGen = this.checkCodeSecurity(genCode);
      if (secGen) {
        return makeFail('GEN_CE', secGen);
      }
    }

    const compileStartNs = process.hrtime.bigint();
    const solCompile = await this.compileCode(
      `bigo_sol_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      code,
      clampedMem,
      { extraHeaders: headerCheck.headers }
    );
    const compileTimeMs = Math.max(1, Number((process.hrtime.bigint() - compileStartNs) / 1000000n));

    if (!solCompile || !solCompile.success) {
      const rawErr = (solCompile && solCompile.error) || 'Lỗi biên dịch lời giải';
      return makeFail('CE', this._sanitizeRawCompilerLog(rawErr, safeDisplayName), this.parseCompilerDiagnostics(rawErr, safeDisplayName), compileTimeMs);
    }

    let genCompile = null;
    try {
      let targetCode = '';
      const detectedFreopen = this._detectFreopenPair(code);
      if (detectedFreopen) {
        targetCode = this._extractFileIoBase(detectedFreopen.inputFile) || this._extractFileIoBase(detectedFreopen.outputFile) || '';
      }

      const probeTimeLimitMs = Math.min(clampedTl, 800);

      // Pure code-driven no-input path: 1 baseline execution + symbolic Big-O & Space Big-O
      if (mode === 'auto' && inferredInputKind === 'no_input') {
        const t0 = process.hrtime.bigint();
        const runRes = await this.runSingleTest(
          solCompile.binaryPath,
          solCompile.subFolder,
          '',
          probeTimeLimitMs,
          clampedMem,
          targetCode
        );
        const wallMs = Math.round(Number(process.hrtime.bigint() - t0) / 100000) / 10;
        const memoryKb = Number.isFinite(Number(runRes.memoryKb)) && Number(runRes.memoryKb) > 0
          ? Number(runRes.memoryKb)
          : (Number(runRes.memory) || 0) * 1024;
        const measurements = [{
          n: 1,
          timeMs: Number(runRes.time) || 0,
          wallMs,
          memoryKb,
          status: runRes.status
        }];
        const fit = complexityProfiler.fitComplexityCurve(measurements, staticAnalysis, clampedTl);
        return {
          ok: true,
          status: 'OK',
          compileTimeMs,
          compileError: null,
          diagnostics: [],
          timeLimitMs: clampedTl,
          inputMode: mode,
          schemaType: validSchema,
          inferredInputKind,
          inferredInputDescription,
          estimatedBigO: fit.estimatedBigO,
          estimatedSpaceBigO: staticAnalysis.estimatedSpaceBigO || 'O(1)',
          confidence: fit.confidence,
          maxSafeN: fit.maxSafeN,
          measurements: fit.measurements,
          subtaskPredictions: fit.subtaskPredictions,
          staticAnalysis
        };
      }

      if (mode === 'generator') {
        const wrappedGen = complexityProfiler.wrapGeneratorCode(genCode);
        genCompile = await this.compileCode(
          `bigo_gen_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          wrappedGen,
          256,
          { _internalSkipSecurity: true }
        );
        if (!genCompile || !genCompile.success) {
          const rawErr = (genCompile && genCompile.error) || 'Lỗi biên dịch trình sinh test (gen.cpp)';
          return makeFail('GEN_CE', this._sanitizeRawCompilerLog(rawErr, 'gen.cpp'), this.parseCompilerDiagnostics(rawErr, 'gen.cpp'), compileTimeMs);
        }
      }

      let nsList = complexityProfiler.getDefaultNsForSchema(validSchema);
      if (Array.isArray(customNs) && customNs.length > 0) {
        const cleanedNs = Array.from(new Set(
          customNs
            .map((v) => Math.round(Number(v)))
            .filter((v) => Number.isFinite(v) && v >= 1 && v <= 200000)
        )).sort((a, b) => a - b).slice(0, 8);
        if (cleanedNs.length >= 2) {
          nsList = cleanedNs;
        }
      }

      const totalBudgetMs = 7000;
      const runStartNs = process.hrtime.bigint();

      const buildProbeInput = async (nVal) => {
        if (mode === 'generator' && genCompile) {
          const genRes = await this.runSingleTest(genCompile.binaryPath, genCompile.subFolder, `${nVal}\n`, 800, 256, '');
          if (genRes.status !== 'OK') {
            return { ok: false, error: genRes.message || `Generator lỗi (${genRes.status}) tại N=${nVal}` };
          }
          return { ok: true, input: genRes.output || '' };
        }
        return { ok: true, input: complexityProfiler.generateSchemaInput(validSchema, nVal, inferredSpec) };
      };

      // Short warm-up probe to avoid cold-start skew on first N point
      const warmN = mode === 'generator' ? nsList[0] : Math.min(20, nsList[0]);
      const warmInputRes = await buildProbeInput(warmN);
      if (warmInputRes.ok) {
        await this.runSingleTest(solCompile.binaryPath, solCompile.subFolder, warmInputRes.input, Math.min(400, probeTimeLimitMs), clampedMem, targetCode);
      }

      const measurements = [];
      for (const nVal of nsList) {
        const elapsedTotalMs = Number((process.hrtime.bigint() - runStartNs) / 1000000n);
        if (elapsedTotalMs >= totalBudgetMs) break;

        const inpRes = await buildProbeInput(nVal);
        if (!inpRes.ok) {
          return makeFail('GEN_CE', inpRes.error, [], compileTimeMs);
        }

        const t0 = process.hrtime.bigint();
        const runRes = await this.runSingleTest(
          solCompile.binaryPath,
          solCompile.subFolder,
          inpRes.input,
          probeTimeLimitMs,
          clampedMem,
          targetCode
        );
        const wallMs = Math.round(Number(process.hrtime.bigint() - t0) / 100000) / 10; // 0.1ms precision
        const memoryKb = Number.isFinite(Number(runRes.memoryKb)) && Number(runRes.memoryKb) > 0
          ? Number(runRes.memoryKb)
          : (Number(runRes.memory) || 0) * 1024;

        measurements.push({
          n: nVal,
          timeMs: Number(runRes.time) || 0,
          wallMs,
          memoryKb,
          status: runRes.status
        });

        // Stop escalating immediately on TLE / RE / MLE
        if (runRes.status !== 'OK') {
          break;
        }
      }

      const fit = complexityProfiler.fitComplexityCurve(measurements, staticAnalysis, clampedTl);

      return {
        ok: true,
        status: 'OK',
        compileTimeMs,
        compileError: null,
        diagnostics: [],
        timeLimitMs: clampedTl,
        inputMode: mode,
        schemaType: validSchema,
        inferredInputKind,
        inferredInputDescription,
        estimatedBigO: fit.estimatedBigO,
        estimatedSpaceBigO: staticAnalysis.estimatedSpaceBigO || 'O(1)',
        confidence: fit.confidence,
        maxSafeN: fit.maxSafeN,
        measurements: fit.measurements,
        subtaskPredictions: fit.subtaskPredictions,
        staticAnalysis
      };
    } finally {
      if (solCompile && solCompile.subFolder) {
        try { fs.rmSync(solCompile.subFolder, { recursive: true, force: true }); } catch {}
      }
      if (genCompile && genCompile.subFolder) {
        try { fs.rmSync(genCompile.subFolder, { recursive: true, force: true }); } catch {}
      }
    }
  }

  // ── previewStressGenerator (Run gen.cpp once with a chosen seed to preview input.inp) ──

  async previewStressGenerator({
    genCode,
    seed,
    timeLimit = 1000,
    memoryLimit = 256
  } = {}) {
    const clampedTime = Math.min(2000, Math.max(100, Number.isFinite(Number(timeLimit)) ? Math.round(Number(timeLimit)) : 1000));
    const clampedMem = Math.min(256, Math.max(32, Number.isFinite(Number(memoryLimit)) ? Math.round(Number(memoryLimit)) : 256));
    const resolvedSeed = Number.isFinite(Number(seed))
      ? Math.trunc(Number(seed))
      : Math.floor(Date.now() % 1000000000);

    const info = this._getCompilerInfo();
    if (info.mode === 'none') {
      return {
        status: 'INFRASTRUCTURE_ERROR',
        seed: resolvedSeed,
        error: 'Không tìm thấy trình biên dịch C++ (Docker hoặc MinGW/G++).',
        input: '',
        inputTotalBytes: 0,
        inputTruncated: false,
        timeMs: 0,
        stderr: ''
      };
    }

    const genSec = this.checkCodeSecurity(genCode);
    if (genSec) {
      return {
        status: 'GEN_CE',
        seed: resolvedSeed,
        error: genSec,
        input: '',
        inputTotalBytes: 0,
        inputTruncated: false,
        timeMs: 0,
        stderr: ''
      };
    }

    const runTag = `${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    let compileSubFolder = null;
    try {
      const compileRes = await this.compileCode(`stress_preview_${runTag}`, genCode, clampedMem);
      compileSubFolder = compileRes.subFolder || null;
      if (!compileRes.success) {
        return {
          status: 'GEN_CE',
          seed: resolvedSeed,
          error: compileRes.error || 'Lỗi biên dịch trình sinh test (gen.cpp)',
          input: '',
          inputTotalBytes: 0,
          inputTruncated: false,
          timeMs: 0,
          stderr: ''
        };
      }

      const runRes = await this.runSingleTest(
        compileRes.binaryPath,
        compileRes.subFolder,
        `${resolvedSeed}\n`,
        clampedTime,
        clampedMem,
        ''
      );

      const maxPreviewBytes = 512 * 1024;
      const rawOut = typeof runRes.output === 'string' ? runRes.output : '';
      const inputTotalBytes = Buffer.byteLength(rawOut, 'utf8');
      const inputTruncated = inputTotalBytes > maxPreviewBytes;
      const input = inputTruncated
        ? Buffer.from(rawOut, 'utf8').subarray(0, maxPreviewBytes).toString('utf8')
        : rawOut;

      return {
        status: runRes.status === 'OK' ? 'OK' : 'GEN_ERROR',
        seed: resolvedSeed,
        input,
        inputTotalBytes,
        inputTruncated,
        timeMs: Number(runRes.time) || 0,
        stderr: (runRes.stderr || '').slice(0, 16384),
        error: runRes.status === 'OK' ? '' : (runRes.message || runRes.stderr || `Lỗi chạy gen.cpp (${runRes.status})`)
      };
    } finally {
      if (compileSubFolder) {
        try { fs.rmSync(compileSubFolder, { recursive: true, force: true }); } catch {}
      }
    }
  }

  // ── runStressTest (Built-in Generator + Brute-Force vs Solution Counterexample Finder) ──

  async runStressTest({
    solutionCode,
    bruteCode,
    genCode,
    numTests = 25,
    baseSeed,
    timeLimit = 1000,
    memoryLimit = 256,
    stopOnFirstFail = true,
    problemCode = '',
    inputFile = '',
    outputFile = ''
  } = {}) {
    const info = this._getCompilerInfo();
    if (info.mode === 'none') {
      return {
        status: 'INFRASTRUCTURE_ERROR',
        error: 'Không tìm thấy trình biên dịch C++ (Docker hoặc MinGW/G++).',
        passedCount: 0,
        totalRun: 0,
        totalTimeMs: 0,
        maxSolTimeMs: 0,
        budgetExceeded: false,
        failures: []
      };
    }

    // Static security check on ALL 3 sources before compiling anything
    const genSec = this.checkCodeSecurity(genCode);
    if (genSec) {
      return { status: 'GEN_CE', error: genSec, passedCount: 0, totalRun: 0, totalTimeMs: 0, maxSolTimeMs: 0, budgetExceeded: false, failures: [] };
    }
    const bruteSec = this.checkCodeSecurity(bruteCode);
    if (bruteSec) {
      return { status: 'BRUTE_CE', error: bruteSec, passedCount: 0, totalRun: 0, totalTimeMs: 0, maxSolTimeMs: 0, budgetExceeded: false, failures: [] };
    }
    const solSec = this.checkCodeSecurity(solutionCode);
    if (solSec) {
      return { status: 'SOL_CE', error: solSec, passedCount: 0, totalRun: 0, totalTimeMs: 0, maxSolTimeMs: 0, budgetExceeded: false, failures: [] };
    }

    const clampedTests = Math.min(100, Math.max(1, Number.isFinite(Number(numTests)) ? Math.round(Number(numTests)) : 25));
    const clampedTime = Math.min(2000, Math.max(100, Number.isFinite(Number(timeLimit)) ? Math.round(Number(timeLimit)) : 1000));
    const clampedMem = Math.min(256, Math.max(32, Number.isFinite(Number(memoryLimit)) ? Math.round(Number(memoryLimit)) : 256));
    const seed = Number.isFinite(Number(baseSeed))
      ? Math.floor(Number(baseSeed))
      : Math.floor((Date.now() % 900000000) + 1000);
    const STRESS_BUDGET_MS = 15000;

    const cleanupDirs = [];
    const runTag = `${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const startedAt = Date.now();

    try {
      const genCompile = await this.compileCode(`stress_gen_${runTag}`, genCode, clampedMem);
      if (genCompile.subFolder) cleanupDirs.push(genCompile.subFolder);
      if (!genCompile.success) {
        return {
          status: 'GEN_CE',
          error: genCompile.error || 'Lỗi biên dịch trình sinh test (gen.cpp)',
          passedCount: 0,
          totalRun: 0,
          totalTimeMs: Date.now() - startedAt,
          maxSolTimeMs: 0,
          budgetExceeded: false,
          failures: []
        };
      }

      const bruteCompile = await this.compileCode(`stress_brute_${runTag}`, bruteCode, clampedMem);
      if (bruteCompile.subFolder) cleanupDirs.push(bruteCompile.subFolder);
      if (!bruteCompile.success) {
        return {
          status: 'BRUTE_CE',
          error: bruteCompile.error || 'Lỗi biên dịch code trâu (brute.cpp)',
          passedCount: 0,
          totalRun: 0,
          totalTimeMs: Date.now() - startedAt,
          maxSolTimeMs: 0,
          budgetExceeded: false,
          failures: []
        };
      }

      const solCompile = await this.compileCode(`stress_sol_${runTag}`, solutionCode, clampedMem);
      if (solCompile.subFolder) cleanupDirs.push(solCompile.subFolder);
      if (!solCompile.success) {
        return {
          status: 'SOL_CE',
          error: solCompile.error || 'Lỗi biên dịch lời giải của bạn (solution.cpp)',
          passedCount: 0,
          totalRun: 0,
          totalTimeMs: Date.now() - startedAt,
          maxSolTimeMs: 0,
          budgetExceeded: false,
          failures: []
        };
      }

      let solTargetCode =
        this._extractFileIoBase(inputFile) ||
        this._extractFileIoBase(outputFile) ||
        (problemCode ? String(problemCode).trim() : '');
      if (!solTargetCode && solutionCode) {
        const discovered = Array.from(this._collectFileIoCandidates(solutionCode, '', '', ''));
        if (discovered.length > 0) solTargetCode = discovered[0];
      }

      const failures = [];
      let passedCount = 0;
      let totalRun = 0;
      let maxSolTimeMs = 0;
      let budgetExceeded = false;
      const genTimeLimit = Math.min(clampedTime, 1500);
      const bruteTimeLimit = Math.min(2000, clampedTime * 2);

      for (let i = 1; i <= clampedTests; i += 1) {
        if (Date.now() - startedAt >= STRESS_BUDGET_MS) {
          budgetExceeded = true;
          break;
        }

        const currentSeed = seed + i;
        totalRun = i;

        const genRes = await this.runSingleTest(
          genCompile.binaryPath,
          genCompile.subFolder,
          `${currentSeed}\n`,
          genTimeLimit,
          clampedMem,
          ''
        );
        if (genRes.status !== 'OK') {
          return {
            status: 'GEN_ERROR',
            failedTest: i,
            seed: currentSeed,
            error: genRes.message || genRes.stderr || `Trình sinh test bị lỗi (${genRes.status})`,
            passedCount,
            totalRun,
            totalTimeMs: Date.now() - startedAt,
            maxSolTimeMs,
            budgetExceeded: false,
            failures
          };
        }
        const genInput = typeof genRes.output === 'string' ? genRes.output : '';

        const bruteRes = await this.runSingleTest(
          bruteCompile.binaryPath,
          bruteCompile.subFolder,
          genInput,
          bruteTimeLimit,
          clampedMem,
          solTargetCode,
          false,
          inputFile,
          outputFile
        );
        if (bruteRes.status !== 'OK') {
          return {
            status: 'BRUTE_ERROR',
            failedTest: i,
            seed: currentSeed,
            input: genInput.slice(0, 65536),
            error: bruteRes.message || bruteRes.stderr || `Code trâu bị lỗi (${bruteRes.status})`,
            passedCount,
            totalRun,
            totalTimeMs: Date.now() - startedAt,
            maxSolTimeMs,
            budgetExceeded: false,
            failures
          };
        }

        const solRes = await this.runSingleTest(
          solCompile.binaryPath,
          solCompile.subFolder,
          genInput,
          clampedTime,
          clampedMem,
          solTargetCode,
          false,
          inputFile,
          outputFile
        );
        maxSolTimeMs = Math.max(maxSolTimeMs, Number(solRes.time) || 0);

        const normBrute = this._normalizeStressOutput(bruteRes.output || '');
        const normSol = this._normalizeStressOutput(solRes.output || '');

        if (solRes.status !== 'OK' || normSol !== normBrute) {
          const failure = {
            testIndex: i,
            seed: currentSeed,
            status: solRes.status !== 'OK' ? solRes.status : 'WA',
            input: genInput.slice(0, 65536),
            expectedOutput: (bruteRes.output || '').slice(0, 65536),
            actualOutput: (solRes.output || '').slice(0, 65536),
            stderr: (solRes.stderr || solRes.message || '').slice(0, 16384),
            bruteTimeMs: Number(bruteRes.time) || 0,
            solutionTimeMs: Number(solRes.time) || 0
          };
          failures.push(failure);
          if (stopOnFirstFail) {
            return {
              status: 'COUNTEREXAMPLE_FOUND',
              passedCount,
              totalRun,
              totalTimeMs: Date.now() - startedAt,
              maxSolTimeMs,
              budgetExceeded: false,
              firstFailure: failure,
              failures
            };
          }
        } else {
          passedCount += 1;
        }
      }

      if (failures.length > 0) {
        return {
          status: 'COUNTEREXAMPLE_FOUND',
          passedCount,
          totalRun,
          totalTimeMs: Date.now() - startedAt,
          maxSolTimeMs,
          budgetExceeded,
          firstFailure: failures[0],
          failures
        };
      }

      return {
        status: 'ALL_PASSED',
        passedCount,
        totalRun,
        totalTimeMs: Date.now() - startedAt,
        maxSolTimeMs,
        budgetExceeded,
        failures: []
      };
    } finally {
      for (const dir of cleanupDirs) {
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
      }
    }
  }
}

module.exports = new JudgeEngine();
