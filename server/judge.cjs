'use strict';

const fs = require('fs');
const path = require('path');
const { execSync, spawn, spawnSync } = require('child_process');
const os = require('os');
const crypto = require('crypto');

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

  async compileCode(subId, code, memoryLimitMb = 256) {
    // 🛡️ BẢO MẬT: Kiểm tra chính sách an toàn tĩnh trước khi biên dịch (bảo vệ máy chủ giáo viên)
    const secViolation = this.checkCodeSecurity(code);
    if (secViolation) {
      return { success: false, error: secViolation };
    }

    if (nativeJudge && this._getCompilerInfo().hasNativeGpp) {
      let subFolder = null;
      try {
        subFolder = path.join(this.tempDir, `sub_${subId}_${crypto.randomBytes(4).toString('hex')}`);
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
    if (nativeJudge && process.platform === 'win32') {
      try {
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
          output: res.outputPreview || '',
          stderr: capturedStderr,
          message,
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

    try {
      const files = fs.readdirSync(subFolder);
      for (const f of files) {
        if (f.toLowerCase().endsWith('.out')) {
          try { fs.unlinkSync(path.join(subFolder, f)); } catch {}
        }
      }
    } catch {}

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
        const durationMs = Number((process.hrtime.bigint() - startTime) / 1000000n);
        resolve({ status: 'RE', error: err.message, message: err.message, time: durationMs, memory: 0, output: stdout, stderr: stderr.slice(0, 16384) });
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        const durationMs = Math.max(1, Number((process.hrtime.bigint() - startTime) / 1000000n));
        const capturedStderr = stderr.slice(0, 16384);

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
            message: `Runtime Error (exit ${code}): ${capturedStderr || 'Segmentation fault hoặc chia cho 0'}`
          });
        }

        resolve({ status: 'OK', time: durationMs, memory: 0, output: effectiveOutput, stderr: capturedStderr, message: null });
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
            message: `Runtime Error (exit ${code}): ${capturedStderr || 'Segmentation fault hoặc chia cho 0'}`
          });
        }

        resolve({ status: 'OK', time: durationMs, memory: 0, output: effectiveOutput, stderr: capturedStderr, message: null });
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

  // ── runCustomInput (student custom test — no score impact) ────────────────

  async runCustomInput(code, customInput, timeLimit = 2000, memoryLimit = 256, problemCode = '', inputFile = '', outputFile = '') {
    const info = this._getCompilerInfo();
    if (info.mode === 'none') {
      const reason = 'Không tìm thấy trình biên dịch C++ (Docker hoặc MinGW/G++).';
      return { status: 'INFRASTRUCTURE_ERROR', time: 0, memory: 0, stdout: '', stderr: reason, message: reason };
    }

    const compileRes = await this.compileCode(`custom_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`, code, memoryLimit);
    if (!compileRes.success) {
      const ceError = compileRes.error || 'Lỗi biên dịch';
      return { status: 'CE', time: 0, memory: 0, stdout: '', stderr: ceError, message: ceError };
    }

    let targetCode =
      this._extractFileIoBase(inputFile) ||
      this._extractFileIoBase(outputFile) ||
      (problemCode ? String(problemCode).trim() : '');
    if (!targetCode && code) {
      const discovered = Array.from(this._collectFileIoCandidates(code, '', '', ''));
      if (discovered.length > 0) targetCode = discovered[0];
    }

    const result = await this.runSingleTest(
      compileRes.binaryPath,
      compileRes.subFolder,
      customInput || '',
      timeLimit,
      memoryLimit,
      targetCode,
      false,
      inputFile,
      outputFile
    );

    try { fs.rmSync(compileRes.subFolder, { recursive: true, force: true }); } catch {}

    const isOk = result.status === 'OK';
    const rawStderr = (result.stderr || '').slice(0, 16384);
    const detailMessage = result.message || result.error || '';
    return {
      status: result.status,
      time: result.time || 0,
      memory: result.memory || 0,
      stdout: result.output || '',
      stderr: isOk ? rawStderr : (detailMessage || rawStderr),
      message: isOk ? '' : detailMessage
    };
  }
}

module.exports = new JudgeEngine();
