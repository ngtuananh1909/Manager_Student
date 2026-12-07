const { app, BrowserWindow, ipcMain, dialog, shell, session, desktopCapturer, screen, clipboard } = require('electron');

// Bỏ qua hạn chế AppArmor sandbox trên Ubuntu 22.04 / 24.04
if (process.platform === 'linux') {
  app.commandLine.appendSwitch('no-sandbox');
  app.commandLine.appendSwitch('disable-gpu-sandbox');
}
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const http = require('http');
const { pathToFileURL } = require('url');
const { spawn, execFile } = require('child_process');
const lan = require('../server/lanDiscovery.cjs');
const ideBridge = require('./ideBridge.cjs');
const win32Dock = require('./win32Dock.cjs');
const dataDirManager = require('./dataDirManager.cjs');
const competitiveCompanion = require('./competitiveCompanion.cjs');
const {
  VerifiedUpdateState,
  downloadWithResumeAndVerify,
  hashFileSha256,
  isTrustedRendererUrl,
  requestJsonWithRedirects,
  safeMoveFile
} = require('../server/updateSecurity.cjs');
let serverModule = null;
let hostServerBootPromise = null;
let resolvedDataDirState = null;
let storageMigrationInFlight = false;
let ojCompanionServer = null;
let ojSubmitWindow = null;
const MAX_EXTERNAL_SUBMIT_CODE_BYTES = 256 * 1024;

function getDefaultDataDir() {
  return app && app.isPackaged
    ? path.join(app.getPath('userData'), 'data')
    : path.join(__dirname, '..', 'data');
}

function getLegacyUpdatesDir() {
  const appDataDir = process.env.APPDATA || process.env.HOME || process.cwd();
  return path.join(appDataDir, 'SchoolJudge LAN', 'updates');
}

function getEffectiveUpdatesDir() {
  if (process.env.SCHOOLJUDGE_UPDATES_DIR && process.env.SCHOOLJUDGE_UPDATES_DIR.trim()) {
    return path.resolve(process.env.SCHOOLJUDGE_UPDATES_DIR.trim());
  }
  if (resolvedDataDirState && resolvedDataDirState.isCustomActive && resolvedDataDirState.dataDir) {
    return path.join(resolvedDataDirState.dataDir, 'updates');
  }
  return getLegacyUpdatesDir();
}

function ensureServerRuntimeEnv() {
  const defaultDataDir = getDefaultDataDir();
  const resolved = dataDirManager.resolveEffectiveDataDir({
    configPath: getConfigPath(),
    defaultDataDir,
    envDataDir: process.env.SCHOOLJUDGE_DATA_DIR
  });
  resolvedDataDirState = resolved;
  process.env.SCHOOLJUDGE_DATA_DIR = resolved.dataDir;

  try {
    if (!fs.existsSync(resolved.dataDir)) {
      fs.mkdirSync(resolved.dataDir, { recursive: true });
    }
    for (const sub of dataDirManager.MANAGED_SUBDIRS) {
      const subDir = path.join(resolved.dataDir, sub);
      if (!fs.existsSync(subDir)) {
        fs.mkdirSync(subDir, { recursive: true });
      }
    }
  } catch {}

  if (resolved.isCustomActive && !process.env.SCHOOLJUDGE_UPDATES_DIR) {
    process.env.SCHOOLJUDGE_UPDATES_DIR = path.join(resolved.dataDir, 'updates');
    process.env.SCHOOLJUDGE_UNIFIED_DATA_DIR = '1';
  }

  if (app && app.isPackaged) {
    if (!process.env.SCHOOLJUDGE_SEED_SQL_PATH && process.resourcesPath) {
      const packagedSeedPath = path.join(process.resourcesPath, 'data', 'seed.sql');
      if (fs.existsSync(packagedSeedPath)) {
        process.env.SCHOOLJUDGE_SEED_SQL_PATH = packagedSeedPath;
      }
    }
  }

  return resolved;
}

function getOrLoadServerModule() {
  ensureServerRuntimeEnv();
  if (!serverModule) {
    serverModule = require('../server/index.cjs');
  }
  return serverModule;
}

async function shutdownHostServer({ closeDb = true } = {}) {
  try {
    lan.stopHostBeacon();
    if (closeDb) lan.stopDiscoveryListener();
  } catch (e) {}

  if (serverModule) {
    try {
      if (typeof serverModule.stopServer === 'function') {
        await serverModule.stopServer({ closeDb });
      } else {
        if (closeDb && typeof serverModule.flushAndCloseDatabaseSync === 'function') {
          serverModule.flushAndCloseDatabaseSync(true);
        }
        if (serverModule.server) {
          if (typeof serverModule.server.closeAllConnections === 'function') {
            serverModule.server.closeAllConnections();
          }
          serverModule.server.close();
        }
      }
    } catch (e) {}
  }
  isServerRunning = false;
}

let mainWindow = null;
let isServerRunning = false;
let checkedUpdate = null;
let latestDownloadedInstaller = null;
const verifiedUpdateState = new VerifiedUpdateState();
const updatePublicKey = fs.readFileSync(path.join(__dirname, '..', 'config', 'update-public-key.pem'), 'utf8');
const packagedEntryUrl = pathToFileURL(path.join(__dirname, '..', 'dist', 'index.html')).href;
const resolvedWindowIcon = fs.existsSync(path.join(__dirname, '..', 'build', 'icon.ico'))
  ? path.join(__dirname, '..', 'build', 'icon.ico')
  : path.join(__dirname, '..', 'build', 'icon.png');

// Kiểm tra xem ứng dụng vừa mới được cập nhật và khởi động lại
function consumeJustUpdated() {
  let justUpdated = false;
  let targetVersion = '';
  if (process.argv.includes('--just-updated')) {
    justUpdated = true;
  }
  try {
    const p = path.join(app.getPath('userData'), 'pending_update.json');
    if (fs.existsSync(p)) {
      const data = JSON.parse(fs.readFileSync(p, 'utf8'));
      justUpdated = true;
      targetVersion = data.targetVersion || '';
      try { fs.unlinkSync(p); } catch {}
    }
  } catch (e) {}
  return { justUpdated, version: getAppVersion(), targetVersion };
}
let justUpdatedState = consumeJustUpdated();

// Read app version from Electron app or package.json
function getAppVersion() {
  try {
    if (typeof app?.getVersion === 'function') {
      const v = app.getVersion();
      if (v) return v;
    }
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
    return pkg.version || '1.0.0';
  } catch (e) {
    return '1.0.0';
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 700,
    show: true,
    title: "ChauCaoJudge - C++ Online Judge Trường Học",
    backgroundColor: '#090b10',
    icon: resolvedWindowIcon,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    },
    autoHideMenuBar: true
  });

  const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged;

  if (isDev) {
    const devUrl = process.env.VITE_DEV_SERVER_URL || 'http://localhost:5173';
    const loadDev = () => {
      mainWindow.loadURL(devUrl).catch(() => {
        setTimeout(loadDev, 1000);
      });
    };
    loadDev();
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    if (!isTrustedRendererUrl(targetUrl, { packaged: app.isPackaged, packagedEntryUrl })) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        shell.openExternal(parsed.toString()).catch(() => {});
      }
    } catch {
      // deny invalid or empty URLs
    }
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function isTrustedIpcEvent(event) {
  const senderUrl = event?.senderFrame?.url || event?.sender?.getURL?.() || '';
  return isTrustedRendererUrl(senderUrl, { packaged: app.isPackaged, packagedEntryUrl });
}

function rejectUntrustedIpc(event) {
  return !isTrustedIpcEvent(event)
    ? { success: false, error: 'Nguồn IPC không được tin cậy.' }
    : null;
}

function getConfigPath() {
  return path.join(app.getPath('userData'), 'app_config.json');
}

function getSavedRole() {
  try {
    const p = getConfigPath();
    if (fs.existsSync(p)) {
      const cfg = JSON.parse(fs.readFileSync(p, 'utf8'));
      return cfg.role || null;
    }
  } catch (e) {}
  return null;
}

function saveAppRole(role) {
  try {
    dataDirManager.writeAppConfigAtomic(getConfigPath(), {
      role: (role === 'host' || role === 'student') ? role : null
    });
  } catch {}
}

// ========================================
// AUTO-UPDATE SYSTEM
// ========================================

// Get the download temp dir
function getUpdateTempDir() {
  const dir = path.join(app.getPath('temp'), 'SchoolJudge_Update');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function validateUpdateUrl(serverUrl) {
  try {
    let raw = String(serverUrl || '').trim();
    if (!raw.startsWith('http://') && !raw.startsWith('https://')) {
      raw = `http://${raw}`;
    }
    const url = new URL(raw);
    return url.origin;
  } catch {
    throw new Error('Địa chỉ máy chủ cập nhật không hợp lệ.');
  }
}

// Check for update from the server (supports LAN & Cloudflare Tunnel with HTTP->HTTPS redirects)
async function checkForUpdate(serverUrl) {
  const currentVersion = getAppVersion();
  const trustedServerUrl = validateUpdateUrl(serverUrl);
  const platform = process.platform;
  const url = `${trustedServerUrl}/api/update/check?version=${encodeURIComponent(currentVersion)}&platform=${encodeURIComponent(platform)}`;
  const userAgent = `ChauCaoJudge/${currentVersion} (${platform}; ${process.arch})`;

  try {
    const response = await requestJsonWithRedirects(url, {
      maxRedirects: 5,
      timeoutMs: 15000,
      userAgent
    });
    if (!response.ok || response.statusCode !== 200 || !response.json) {
      checkedUpdate = null;
      return { success: false, updateAvailable: false, error: `HTTP ${response.statusCode}` };
    }
    const result = response.json;
    if (result.updateAvailable && result.manifest) {
      checkedUpdate = {
        serverUrl: response.finalOrigin || trustedServerUrl,
        manifest: result.manifest
      };
    } else {
      checkedUpdate = null;
    }
    return { success: true, ...result };
  } catch (err) {
    checkedUpdate = null;
    return { success: false, updateAvailable: false, error: err.message || 'Lỗi kết nối máy chủ cập nhật' };
  }
}

// Download update file with redirects, idle socket timeout, HTTP Range resume (3 attempts), and SHA-256 verification
async function downloadUpdate(serverUrl, manifest, destPath, onProgress) {
  const baseOrigin = checkedUpdate?.serverUrl || validateUpdateUrl(serverUrl);
  const platform = process.platform;
  const url = `${baseOrigin}/api/update/download?platform=${encodeURIComponent(platform)}`;
  const userAgent = `ChauCaoJudge/${getAppVersion()} (${platform}; ${process.arch})`;
  const idleTimeoutMs = Number(process.env.SCHOOLJUDGE_UPDATE_IDLE_TIMEOUT_MS) || 60000;

  const result = await downloadWithResumeAndVerify({
    url,
    manifest,
    destPath,
    onProgress,
    userAgent,
    maxRedirects: 5,
    maxAttempts: 3,
    idleTimeoutMs,
    retryDelayMs: 1000,
    publicKey: manifest?.signature ? updatePublicKey : null
  });

  latestDownloadedInstaller = destPath;
  try {
    verifiedUpdateState.markVerified(destPath, manifest || {
      version: result.version || 'latest',
      size: result.size,
      sha256: result.sha256
    });
  } catch (e) {}

  return result;
}

// Lưu trạng thái trước khi thoát ứng dụng để cài đặt
function markPendingUpdate(installerPath) {
  try {
    const versionMatch = path.basename(installerPath).match(/(\d+\.\d+\.\d+)/);
    const targetVersion = versionMatch ? versionMatch[1] : (checkedUpdate?.manifest?.version || 'latest');
    const p = path.join(app.getPath('userData'), 'pending_update.json');
    fs.writeFileSync(p, JSON.stringify({ targetVersion, timestamp: Date.now() }), 'utf8');
  } catch (e) {}
}

// Install update (run the NSIS installer on Windows, or deb/AppImage on Linux, and quit)
function installUpdate(installerPath) {
  markPendingUpdate(installerPath);
  try {
    if (serverModule && typeof serverModule.flushAndCloseDatabaseSync === 'function') {
      serverModule.flushAndCloseDatabaseSync(true);
    }
  } catch (e) {}

  if (process.platform === 'win32') {
    const pid = process.pid;
    let targetExe = process.execPath;
    let installDir = path.dirname(process.execPath);

    if (!app.isPackaged || targetExe.toLowerCase().includes('node_modules') || targetExe.toLowerCase().includes('electron')) {
      const customDExe = 'D:\\Software\\ChauCaoJudge\\ChauCaoJudge.exe';
      const localAppExe = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'ChauCaoJudge', 'ChauCaoJudge.exe');
      const progFilesExe = path.join(process.env.ProgramFiles || '', 'ChauCaoJudge', 'ChauCaoJudge.exe');
      if (fs.existsSync(customDExe)) {
        targetExe = customDExe;
        installDir = path.dirname(customDExe);
      } else if (fs.existsSync(localAppExe)) {
        targetExe = localAppExe;
        installDir = path.dirname(localAppExe);
      } else if (fs.existsSync(progFilesExe)) {
        targetExe = progFilesExe;
        installDir = path.dirname(progFilesExe);
      } else {
        installDir = path.join(process.env.LOCALAPPDATA || '', 'Programs', 'ChauCaoJudge');
        targetExe = path.join(installDir, 'ChauCaoJudge.exe');
      }
    }

    const tempDir = path.dirname(installerPath);
    const vbsPath = path.join(tempDir, `chaucaojudge_update_${Date.now()}.vbs`);

    // Kịch bản nâng cấp Windows hoàn toàn ẩn (Zero CMD / Console Window) dùng wscript.exe:
    // 1. Chạy ngầm 100%, tuyệt đối không mở cửa sổ cmd đen
    // 2. Chờ ứng dụng ChauCaoJudge cũ đóng hoàn toàn (qua WMI)
    // 3. Chạy NSIS installer im lặng (/S) cài đè chính xác vào thư mục hiện tại (/D=<installDir>)
    // 4. Nếu cài im lặng gặp sự cố (ví dụ quyền Administrator), tự mở installer có giao diện
    // 5. Tự động khởi chạy lại ứng dụng kèm cờ --just-updated
    const vbsContent = [
      'Set WshShell = CreateObject("WScript.Shell")',
      'Set fso = CreateObject("Scripting.FileSystemObject")',
      '',
      `targetPid = ${pid}`,
      `installer = "${installerPath.replace(/"/g, '""')}"`,
      `installDir = "${installDir.replace(/"/g, '""')}"`,
      `targetExe = "${targetExe.replace(/"/g, '""')}"`,
      '',
      '\' 1. Cho ung dung cu dong hoan toan (toi da 15 giay)',
      'Set wmi = GetObject("winmgmts:")',
      'For i = 1 To 30',
      '    Set procs = wmi.ExecQuery("Select * from Win32_Process where ProcessId = " & targetPid)',
      '    If procs.Count = 0 Then Exit For',
      '    WScript.Sleep 500',
      'Next',
      '',
      '\' Dam bao tat sach tien trinh ChauCaoJudge de tranh lock file',
      'WshShell.Run "taskkill /f /im ChauCaoJudge.exe", 0, True',
      'WScript.Sleep 1000',
      '',
      '\' 2. Cai dat im lang vao dung thu muc cai dat hien tai (/D phai o cuoi va khong co dau ngoac kep)',
      'cmdSilent = """" & installer & """ /S /D=" & installDir',
      'errCode = WshShell.Run(cmdSilent, 0, True)',
      '',
      '\' 3. Neu cai im lang that bai, mo trinh cai dat co giao dien',
      'If errCode <> 0 Then',
      '    cmdGui = """" & installer & """ /D=" & installDir',
      '    WshShell.Run cmdGui, 1, True',
      'End If',
      '',
      'WScript.Sleep 1000',
      '',
      '\' 4. Tu dong khoi chay lai ChauCaoJudge da cap nhat kem co --just-updated',
      'If fso.FileExists(targetExe) Then',
      '    WshShell.Run """" & targetExe & """ --just-updated", 1, False',
      'End If',
      '',
      '\' Xoa script tam',
      'On Error Resume Next',
      'fso.DeleteFile WScript.ScriptFullName, True'
    ].join('\r\n');

    try {
      fs.writeFileSync(vbsPath, vbsContent, 'utf8');
      const child = spawn('wscript.exe', [vbsPath], {
        detached: true,
        stdio: 'ignore'
      });
      child.unref();
      setTimeout(() => app.quit(), 500);
      return;
    } catch (err) {
      console.error('Lỗi khi chạy wscript update script, fallback mở installer:', err);
      try {
        spawn(installerPath, [`/D=${installDir}`], { detached: true, stdio: 'ignore' }).unref();
      } catch (e) {
        shell.openPath(installerPath);
      }
      setTimeout(() => app.quit(), 500);
      return;
    }
  }
  if (process.platform === 'linux') {
    const pid = process.pid;
    const scriptPath = path.join(app.getPath('temp'), 'chaucaojudge-updater.sh');

    // 1. Nếu là file gói cài đặt Debian/Ubuntu .deb
    if (installerPath.endsWith('.deb')) {
      const scriptContent = `#!/bin/bash
# Đợi ứng dụng cũ tắt hoàn toàn để tránh lỗi Text file busy (ETXTBSY)
while kill -0 ${pid} 2>/dev/null; do
  sleep 0.3
done
sleep 0.5

INSTALLED=0
# 1. Ưu tiên pkexec để cập nhật hệ thống
if command -v pkexec >/dev/null 2>&1; then
  pkexec dpkg -i "${installerPath}" && INSTALLED=1
fi

# 2. Nếu pkexec thất bại hoặc không có, thử sudo (nếu có quyền nopasswd)
if [ $INSTALLED -eq 0 ] && command -v sudo >/dev/null 2>&1; then
  sudo dpkg -i "${installerPath}" 2>/dev/null && INSTALLED=1
fi

# 3. Nếu không có root, giải nén trực tiếp vào thư mục cài đặt (/opt/ChauCaoJudge)
if [ $INSTALLED -eq 0 ] && command -v dpkg-deb >/dev/null 2>&1; then
  dpkg-deb -x "${installerPath}" / 2>/dev/null && INSTALLED=1
fi

# Đảm bảo quyền thực thi sau khi cập nhật
chmod 755 /opt/ChauCaoJudge/chaucaojudge 2>/dev/null || true
chmod 755 /usr/bin/chaucaojudge 2>/dev/null || true

# Tự động khởi động lại ứng dụng kèm cờ --just-updated
sleep 0.5
if [ -x /usr/bin/chaucaojudge ]; then
  nohup /usr/bin/chaucaojudge --no-sandbox --just-updated >/dev/null 2>&1 &
elif [ -x /opt/ChauCaoJudge/chaucaojudge ]; then
  nohup /opt/ChauCaoJudge/chaucaojudge --no-sandbox --just-updated >/dev/null 2>&1 &
fi
exit 0
`;
      try {
        fs.writeFileSync(scriptPath, scriptContent.replace(/\r\n/g, '\n'), { mode: 0o755 });
      } catch (e) {
        fs.writeFileSync(scriptPath, scriptContent.replace(/\r\n/g, '\n'), 'utf8');
      }

      const child = spawn('/bin/bash', [scriptPath], {
        detached: true,
        stdio: 'ignore'
      });
      child.unref();
      setTimeout(() => app.quit(), 500);
      return;
    }

    // 2. Nếu là file AppImage hoặc tệp thực thi độc lập
    try { fs.chmodSync(installerPath, 0o755); } catch {}
    const scriptContent = `#!/bin/bash
while kill -0 ${pid} 2>/dev/null; do
  sleep 0.3
done
sleep 0.5
nohup "${installerPath}" --no-sandbox >/dev/null 2>&1 &
exit 0
`;
    try {
      fs.writeFileSync(scriptPath, scriptContent.replace(/\r\n/g, '\n'), { mode: 0o755 });
    } catch (e) {
      fs.writeFileSync(scriptPath, scriptContent.replace(/\r\n/g, '\n'), 'utf8');
    }
    const child = spawn('/bin/bash', [scriptPath], {
      detached: true,
      stdio: 'ignore'
    });
    child.unref();
    setTimeout(() => app.quit(), 500);
    return;
  }

  throw new Error('Cài đặt tự động chỉ hỗ trợ Windows và Linux.');
}


function execFileTextAsync(file, args, timeoutMs) {
  return new Promise((resolve) => {
    try {
      execFile(file, args, {
        encoding: 'utf8',
        windowsHide: true,
        timeout: timeoutMs
      }, (err, stdout) => {
        if (err || !stdout) return resolve('');
        resolve(String(stdout));
      });
    } catch {
      resolve('');
    }
  });
}

let cachedDeviceFingerprintPromise = null;

// Thu thập mã định danh phần cứng và MachineGuid trên Windows bất đồng bộ (không bao giờ khóa luồng UI), lưu cache RAM
async function computeDeviceFingerprintAsync() {
  if (process.platform !== 'win32') {
    return { hwHash: null, osHash: null };
  }

  const psScript = '$b = (Get-CimInstance Win32_BaseBoard -ErrorAction SilentlyContinue).SerialNumber; $d = (Get-CimInstance Win32_DiskDrive -ErrorAction SilentlyContinue | Select-Object -First 1).SerialNumber; $u = (Get-CimInstance Win32_ComputerSystemProduct -ErrorAction SilentlyContinue).UUID; "$b::$d::$u"';

  const [regOut, hwOut] = await Promise.all([
    execFileTextAsync('reg.exe', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Cryptography', '/v', 'MachineGuid'], 3000),
    execFileTextAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], 5000)
  ]);

  let machineGuid = '';
  if (regOut) {
    const match = regOut.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
    if (match) machineGuid = match[1].trim();
  }
  const hwRaw = hwOut ? hwOut.trim() : '';

  let isHardwareUnreliable = false;
  let unreliableDetails = null;

  if (hwRaw) {
    const parts = hwRaw.split('::');
    const boardSerial = (parts[0] || '').trim();
    const diskSerial = (parts[1] || '').trim();
    const systemUuid = (parts[2] || '').trim();

    const isGeneric = (val) => {
      if (!val) return true;
      const s = val.toLowerCase();
      const genericKeywords = [
        'default string',
        'to be filled by o.e.m.',
        'to be filled by oem',
        'none',
        'null',
        'system serial number',
        'not applicable',
        'n/a',
        'unknown',
        '00000000',
        '12345678',
        '123456789',
        'ffffffff-ffff-ffff-ffff-ffffffffffff',
        '03000200-0400-0500-0006-000700080009'
      ];
      if (genericKeywords.includes(s)) return true;
      if (/^[0\-]+$/.test(s)) return true;
      if (/^[f\-]+$/i.test(s)) return true;
      return false;
    };

    const unreliableList = [];
    if (isGeneric(boardSerial)) unreliableList.push(`Mainboard (${boardSerial || 'rỗng'})`);
    if (isGeneric(diskSerial)) unreliableList.push(`Ổ đĩa (${diskSerial || 'rỗng'})`);
    if (isGeneric(systemUuid)) unreliableList.push(`UUID (${systemUuid || 'rỗng'})`);

    if (unreliableList.length > 0) {
      isHardwareUnreliable = true;
      unreliableDetails = `Thành phần không tin cậy: ${unreliableList.join(', ')}`;
    }
  }

  const hwHash = hwRaw ? crypto.createHash('sha256').update(hwRaw).digest('hex') : null;
  const osHash = machineGuid ? crypto.createHash('sha256').update(machineGuid).digest('hex') : null;
  return { hwHash, osHash, isHardwareUnreliable, unreliableDetails };
}

function getDeviceFingerprint() {
  if (!cachedDeviceFingerprintPromise) {
    cachedDeviceFingerprintPromise = computeDeviceFingerprintAsync().catch(() => ({ hwHash: null, osHash: null }));
  }
  return cachedDeviceFingerprintPromise;
}

// IPC Handlers
ipcMain.handle('device:get-fingerprint', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return { hwHash: null, osHash: null };
  return getDeviceFingerprint();
});

ipcMain.handle('get-local-ips', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  return lan.getLocalIPs();
});

ipcMain.handle('get-app-role', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return null;
  return getSavedRole();
});

ipcMain.handle('set-app-role', async (event, role) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  if (role !== 'host' && role !== 'student' && role !== null && role !== undefined && role !== '') {
    return { success: false, error: 'Vai trò thiết bị không hợp lệ.' };
  }
  const targetRole = (role === 'host' || role === 'student') ? role : null;
  saveAppRole(targetRole);

  if (targetRole === 'host') {
    if (hostServerBootPromise) {
      try { await hostServerBootPromise; } catch (e) {}
    }
    if (!isServerRunning) {
      try {
        const srv = getOrLoadServerModule();
        await srv.startServer(4000);
        isServerRunning = true;
      } catch (err) {
        return { success: false, error: err.message };
      }
    }
  } else {
    if (hostServerBootPromise) {
      try { await hostServerBootPromise; } catch (e) {}
    }
    // If student or null (reset), stop the host server if it was running
    if (isServerRunning) {
      await shutdownHostServer({ closeDb: false });
    }
  }
  return { success: true, role: targetRole };
});

ipcMain.handle('start-host-server', async (event, port = 4000) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  if (!Number.isInteger(port) || port !== 4000) {
    return { success: false, error: 'Chỉ hỗ trợ cổng máy chủ 4000.' };
  }
  if (hostServerBootPromise) {
    try { await hostServerBootPromise; } catch (e) {}
  }
  if (isServerRunning) return { success: true, message: 'Server already running' };
  try {
    const srv = getOrLoadServerModule();
    await srv.startServer(port);
    isServerRunning = true;
    return { success: true, port };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('stop-host-server', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  if (isServerRunning) {
    await shutdownHostServer({ closeDb: false });
  }
  return { success: true };
});

ipcMain.handle('start-discovery', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  lan.startDiscoveryListener((serverInfo) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('server-discovered', serverInfo);
    }
  });
  return { listening: true };
});

// ========================================
// AUTO-UPDATE IPC Handlers
// ========================================

ipcMain.handle('update:get-version', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return '';
  return getAppVersion();
});

ipcMain.handle('update:check', async (event, serverUrl) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    verifiedUpdateState.clear();
    checkedUpdate = null;
    const result = await checkForUpdate(serverUrl);
    return { success: true, ...result };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('update:download', async (event, serverUrl) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const trustedServerUrl = validateUpdateUrl(serverUrl);
    const tempDir = getUpdateTempDir();
    const defaultName = process.platform === 'linux' ? 'ChauCaoJudge.deb' : 'ChauCaoJudge_Setup.exe';
    const fileName = checkedUpdate?.manifest?.fileName || defaultName;
    const destPath = path.join(tempDir, fileName);

    // Clean up previous download if exists
    if (fs.existsSync(destPath)) {
      try { fs.unlinkSync(destPath); } catch {}
    }

    const result = await downloadUpdate(trustedServerUrl, checkedUpdate?.manifest, destPath, (progress) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('update:download-progress', progress);
      }
    });

    return { success: true, ...result };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

function resolveDownloadedInstaller() {
  let installerPath = latestDownloadedInstaller;
  if (installerPath && fs.existsSync(installerPath)) return installerPath;
  try {
    const verified = verifiedUpdateState.consume();
    if (verified?.installerPath && fs.existsSync(verified.installerPath)) {
      return verified.installerPath;
    }
  } catch (e) {}
  try {
    const tempDir = getUpdateTempDir();
    if (fs.existsSync(tempDir)) {
      const files = fs.readdirSync(tempDir)
        .filter(f => f.endsWith('.exe') || f.endsWith('.deb') || f.endsWith('.AppImage'))
        .map(f => path.join(tempDir, f))
        .filter(f => fs.existsSync(f));
      if (files.length > 0) {
        files.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
        return files[0];
      }
    }
  } catch (e) {}
  return null;
}

ipcMain.handle('update:install', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const installerPath = resolveDownloadedInstaller();
    if (!installerPath) {
      return { success: false, error: 'Không tìm thấy file cài đặt đã tải về để cài đặt.' };
    }
    await shutdownHostServer({ closeDb: true });
    installUpdate(installerPath);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('update:open-installer', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const installerPath = resolveDownloadedInstaller();
    if (!installerPath) {
      return { success: false, error: 'Không tìm thấy file cài đặt đã tải về.' };
    }
    let installDir = path.dirname(process.execPath);
    if (!app.isPackaged || installDir.toLowerCase().includes('electron')) {
      const customDExe = 'D:\\Software\\ChauCaoJudge';
      if (fs.existsSync(customDExe)) installDir = customDExe;
    }
    if (process.platform === 'win32') {
      try {
        spawn(installerPath, [`/D=${installDir}`], { detached: true, stdio: 'ignore' }).unref();
      } catch {
        await shell.openPath(installerPath);
      }
    } else {
      await shell.openPath(installerPath);
    }
    return { success: true, path: installerPath };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('update:check-just-updated', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  const res = { ...justUpdatedState };
  // Báo 1 lần duy nhất sau khi khởi động
  justUpdatedState.justUpdated = false;
  return res;
});

ipcMain.handle('update:open-folder', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  if (getSavedRole() !== 'host') return { success: false, error: 'Chỉ máy Host được mở thư mục cập nhật.' };
  try {
    if (!resolvedDataDirState) ensureServerRuntimeEnv();
    const dir = getEffectiveUpdatesDir();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    await shell.openPath(dir);
    return { success: true, path: dir };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('update:publish-file', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  if (getSavedRole() !== 'host') return { success: false, error: 'Chỉ máy Host được phát hành cập nhật.' };
  try {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Chọn file cài đặt ChauCaoJudge (exe, deb, AppImage, pacman, tar.gz) để phát hành',
      filters: [
        { name: 'ChauCaoJudge Packages', extensions: ['exe', 'deb', 'AppImage', 'tar.gz', 'pacman', 'pkg.tar.zst', 'rpm'] },
        { name: 'Tất cả các file', extensions: ['*'] }
      ],
      properties: ['openFile']
    });

    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return { canceled: true };
    }

    const installerSource = result.filePaths[0];
    const fileName = path.basename(installerSource);

    // Tự trích version từ tên file (ví dụ: ChauCaoJudge_Setup_1.4.2.exe hoặc ChauCaoJudge-1.4.2.AppImage → 1.4.2)
    const versionMatch = fileName.match(/(\d+\.\d+\.\d+)/);
    if (!versionMatch) {
      return { success: false, error: 'Không tìm thấy phiên bản dạng x.y.z trong tên file (ví dụ: ChauCaoJudge-1.4.2.AppImage hoặc ChauCaoJudge_Setup_1.4.2.exe hoặc ChauCaoJudge_1.4.2_amd64.deb).' };
    }
    const version = versionMatch[1];

    const stat = fs.statSync(installerSource);
    if (stat.size <= 0 || stat.size > 500 * 1024 * 1024) {
      return { success: false, error: 'File installer không hợp lệ hoặc quá lớn (tối đa 500MB).' };
    }

    // Tính SHA256 hash theo luồng chunk 1MB để không khóa bộ nhớ khi file lớn
    const sha256 = hashFileSha256(installerSource);

    // Tạo manifest chuẩn tương thích ngược 100% với client v1.8.4+
    const manifest = {
      schemaVersion: 1,
      appId: 'com.chaucaojudge.lan',
      version,
      fileName,
      url: `updates/${fileName}`,
      size: stat.size,
      sha256,
      publishedAt: new Date().toISOString()
    };

    if (!resolvedDataDirState) ensureServerRuntimeEnv();
    const targetDir = getEffectiveUpdatesDir();
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }

    const targetPath = path.join(targetDir, fileName);
    const installerTempPath = `${targetPath}.tmp`;
    const isLinuxPackage = /\.(deb|AppImage|tar\.gz|pacman|pkg\.tar\.zst|rpm)$/i.test(fileName);
    const manifestName = isLinuxPackage ? 'update-manifest-linux.json' : 'update-manifest.json';
    const manifestPath = path.join(targetDir, manifestName);
    const manifestTempPath = `${manifestPath}.tmp`;

    fs.copyFileSync(installerSource, installerTempPath);
    fs.writeFileSync(manifestTempPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    safeMoveFile(installerTempPath, targetPath);
    safeMoveFile(manifestTempPath, manifestPath);

    return {
      success: true,
      fileName,
      sizeMB: (stat.size / (1024 * 1024)).toFixed(1),
      version,
      signed: false
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// Screen Monitoring - Zero-permission Desktop OS & Window capture returning binary JPEG Buffer
ipcMain.handle('screen:capture', async (event, options = {}) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const isFocus = Boolean(options && options.isFocus);
    const width = Math.max(160, Math.min(1920, Number(options && options.width) || (isFocus ? 960 : 320)));
    const height = Math.max(90, Math.min(1080, Number(options && options.height) || (isFocus ? 540 : 180)));
    const rawQuality = Number(options && options.quality);
    const quality = Number.isFinite(rawQuality)
      ? Math.max(10, Math.min(95, rawQuality <= 1 ? Math.round(rawQuality * 100) : Math.round(rawQuality)))
      : (isFocus ? 70 : 50);
    const format = (options && options.format) ? String(options.format) : 'jpeg-binary';
    let capturedImage = null;

    // 1. On Windows, attempt Full OS Desktop capture without user prompts
    // On Linux (especially Wayland) and macOS, desktopCapturer invokes system portal dialogs/permission prompts,
    // so we skip desktopCapturer on non-Windows to prevent infinite prompt spam.
    if (process.platform === 'win32') {
      try {
        const capturePromise = desktopCapturer.getSources({
          types: ['screen'],
          thumbnailSize: { width, height }
        });
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('desktopCapturer timeout')), 1200));
        const sources = await Promise.race([capturePromise, timeoutPromise]);
        if (sources && sources.length > 0) {
          const primary = sources.find(s => s.id.includes('screen:0') || s.name.toLowerCase().includes('entire') || s.name.toLowerCase().includes('screen 1') || s.name.toLowerCase().includes('màn hình')) || sources[0];
          if (primary && primary.thumbnail && !primary.thumbnail.isEmpty()) {
            capturedImage = primary.thumbnail;
          }
        }
      } catch (e) {}
    }

    // 2. Direct BrowserWindow capture (Silent, zero-permission, ultra-fast on Linux/Mac/Win fallback)
    if (!capturedImage) {
      const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
      if (win && !win.isDestroyed()) {
        try {
          const image = await win.webContents.capturePage();
          if (image && !image.isEmpty()) {
            capturedImage = image.resize({ width, height });
          }
        } catch (e) {}
      }
    }

    if (capturedImage && !capturedImage.isEmpty()) {
      const actualSize = capturedImage.getSize ? capturedImage.getSize() : { width, height };
      if (format === 'data-url') {
        const jpegBuf = capturedImage.toJPEG(quality);
        if (jpegBuf && jpegBuf.length > 32) {
          return {
            success: true,
            frame: `data:image/jpeg;base64,${jpegBuf.toString('base64')}`,
            mime: 'image/jpeg',
            width: actualSize.width || width,
            height: actualSize.height || height,
            bytes: jpegBuf.length
          };
        }
      }
      const jpegBuf = capturedImage.toJPEG(quality);
      if (jpegBuf && jpegBuf.length > 32) {
        return {
          success: true,
          buffer: jpegBuf,
          mime: 'image/jpeg',
          width: actualSize.width || width,
          height: actualSize.height || height,
          bytes: jpegBuf.length
        };
      }
    }
    return { success: false, error: 'Không thể tạo hình chụp màn hình.' };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// ========================================
// EXTERNAL IDE PLUGIN BRIDGE & FLOATING COMPANION HUD
// ========================================
let ideLoopbackServer = null;
let ideLoopbackStartPromise = null;
let activeIdeWorkspace = null;
let activeIdeWatcher = null;
let companionWindow = null;
let lastCompanionState = { problemCode: 'SOLUTION', statusText: 'Đã đồng bộ', tone: 'idle' };

function getIdePrefsPath() {
  return path.join(app.getPath('userData'), 'ide_prefs.json');
}

function loadIdePrefs() {
  try {
    const p = getIdePrefsPath();
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      return parsed && typeof parsed === 'object' ? parsed : {};
    }
  } catch {}
  return {};
}

function saveIdePrefs(patch) {
  try {
    const next = { ...loadIdePrefs(), ...patch };
    fs.writeFileSync(getIdePrefsPath(), JSON.stringify(next, null, 2), 'utf8');
    return next;
  } catch {
    return patch || {};
  }
}

function pushCompanionState(state) {
  if (state && typeof state === 'object') {
    lastCompanionState = { ...lastCompanionState, ...state };
  }
  if (companionWindow && !companionWindow.isDestroyed()) {
    try {
      companionWindow.webContents.send('ide:companion-state', lastCompanionState);
    } catch {}
  }
}

function dispatchIdeActionToRenderer(payload) {
  if (!payload || !payload.action) return;
  const action = String(payload.action);

  if (action === 'close') {
    if (companionWindow && !companionWindow.isDestroyed()) {
      companionWindow.close();
      companionWindow = null;
    }
    return;
  }

  if (action === 'open-folder') {
    const dir = activeIdeWorkspace?.workspaceDir;
    if (dir && fs.existsSync(dir)) {
      void shell.openPath(dir);
    }
    return;
  }

  if (payload.content !== null && payload.content !== undefined && mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send('ide:file-changed', {
        fileKind: 'solution',
        problemCode: payload.problemCode || activeIdeWorkspace?.problemCode || 'SOLUTION',
        filePath: payload.filePath || activeIdeWorkspace?.solutionPath || '',
        content: payload.content,
        bytes: Buffer.byteLength(String(payload.content), 'utf8'),
        updatedAt: new Date().toISOString()
      });
    } catch {}
  }

  if (action === 'focus' && mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send('ide:companion-action', {
        action,
        problemCode: payload.problemCode || activeIdeWorkspace?.problemCode || null,
        source: payload.source || 'companion-hud'
      });
    } catch {}
  }
}

async function ensureIdeLoopbackBridge() {
  if (ideLoopbackServer) return ideLoopbackServer;
  if (ideLoopbackStartPromise) return ideLoopbackStartPromise;
  ideLoopbackStartPromise = ideBridge
    .startLoopbackBridge(
      (payload) => dispatchIdeActionToRenderer(payload),
      { getActiveWorkspace: () => activeIdeWorkspace }
    )
    .then((srv) => {
      ideLoopbackServer = srv;
      return srv;
    })
    .finally(() => {
      ideLoopbackStartPromise = null;
    });
  return ideLoopbackStartPromise;
}

function createCompanionWindow(initialState) {
  if (initialState && typeof initialState === 'object') {
    lastCompanionState = { ...lastCompanionState, ...initialState };
  }
  if (companionWindow && !companionWindow.isDestroyed()) {
    companionWindow.showInactive();
    pushCompanionState(lastCompanionState);
    return companionWindow;
  }

  const primary = screen.getPrimaryDisplay();
  const workArea = primary?.workArea || { x: 0, y: 0, width: 1280, height: 720 };
  const hudWidth = 520;
  const hudHeight = 58;
  const x = Math.max(workArea.x + 12, workArea.x + workArea.width - hudWidth - 20);
  const y = workArea.y + 14;

  companionWindow = new BrowserWindow({
    width: hudWidth,
    height: hudHeight,
    x,
    y,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    skipTaskbar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'companion-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  companionWindow.setAlwaysOnTop(true, 'floating');
  companionWindow.once('ready-to-show', () => {
    if (companionWindow && !companionWindow.isDestroyed()) {
      companionWindow.showInactive();
      pushCompanionState(lastCompanionState);
    }
  });
  companionWindow.on('closed', () => {
    companionWindow = null;
  });

  const blankShell = 'data:text/html;charset=utf-8,' + encodeURIComponent('<!doctype html><html><head><meta charset="utf-8"><title>ChauCaoJudge HUD</title></head><body></body></html>');
  void companionWindow.loadURL(blankShell);
  return companionWindow;
}

function cleanupIdeBridgeResources() {
  if (activeIdeWatcher) {
    try { activeIdeWatcher.close(); } catch {}
    activeIdeWatcher = null;
  }
  if (companionWindow && !companionWindow.isDestroyed()) {
    try { companionWindow.close(); } catch {}
    companionWindow = null;
  }
  if (ideLoopbackServer) {
    try { void ideLoopbackServer.close(); } catch {}
    ideLoopbackServer = null;
  }
}

ipcMain.on('ide:companion-trigger', (event, payload) => {
  if (!companionWindow || companionWindow.isDestroyed() || event.sender !== companionWindow.webContents) {
    return;
  }
  dispatchIdeActionToRenderer({
    action: payload?.action,
    problemCode: activeIdeWorkspace?.problemCode || null,
    source: 'companion-hud'
  });
});

ipcMain.handle('ide:detect', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const prefs = loadIdePrefs();
    const ides = ideBridge.detectInstalledIdes(prefs.customPaths || {});
    return { ok: true, ides, workspaceRoot: ideBridge.DEFAULT_WORKSPACE_ROOT };
  } catch (err) {
    return { ok: false, error: err.message, ides: [] };
  }
});

ipcMain.handle('ide:pick-custom', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const res = await dialog.showOpenDialog(mainWindow || undefined, {
      title: 'Chọn file thực thi IDE C++ (.exe)',
      properties: ['openFile'],
      filters: process.platform === 'win32'
        ? [{ name: 'Executable Files', extensions: ['exe'] }, { name: 'All Files', extensions: ['*'] }]
        : [{ name: 'All Files', extensions: ['*'] }]
    });
    if (res.canceled || !res.filePaths || res.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const exePath = res.filePaths[0];
    const prefs = loadIdePrefs();
    const customPaths = { ...prefs.customPaths, custom: exePath };
    saveIdePrefs({ customPaths });
    const ides = ideBridge.detectInstalledIdes(customPaths);
    return { ok: true, exePath, ides };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('ide:launch', async (event, opts = {}) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const bridge = await ensureIdeLoopbackBridge();
    const prefs = loadIdePrefs();
    const ides = ideBridge.detectInstalledIdes(prefs.customPaths || {});
    const chosenId = String(opts.ideId || 'sublime');
    const ideEntry = ides.find(i => i.id === chosenId);
    // Security: NEVER accept renderer-supplied exePath; launch strictly verified/detected IDE paths or native-dialog custom IDE.
    const exePath = ideEntry?.exePath || null;

    if (!exePath || !fs.existsSync(exePath)) {
      return { ok: false, error: 'IDE chưa được cài đặt hoặc đường dẫn .exe không hợp lệ.' };
    }

    const ws = ideBridge.prepareProblemWorkspace({
      problemCode: opts.problemCode,
      code: opts.code,
      sampleInput: opts.sampleInput,
      inputFileName: opts.inputFileName,
      outputFileName: opts.outputFileName,
      genCode: opts.genCode,
      bruteCode: opts.bruteCode,
      overwriteSolution: opts.overwriteSolution !== false,
      bridgePort: bridge.port,
      bridgeToken: bridge.token
    });

    if (activeIdeWatcher) {
      try { activeIdeWatcher.close(); } catch {}
      activeIdeWatcher = null;
    }

    activeIdeWorkspace = ws;
    activeIdeWatcher = ideBridge.watchProblemWorkspace({
      workspaceDir: ws.workspaceDir,
      problemCode: ws.problemCode,
      solutionFileName: ws.solutionFileName,
      outputFileName: ws.outputFileName,
      lastWrittenHashes: ws.lastWrittenHashes,
      debounceMs: 180,
      onChange: (change) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          try { mainWindow.webContents.send('ide:file-changed', change); } catch {}
        }
        pushCompanionState({
          problemCode: change.problemCode,
          statusText: '✓ Đã đồng bộ',
          tone: 'ac'
        });
      }
    });

    ideBridge.spawnExternalIde({
      exePath,
      workspaceDir: ws.workspaceDir,
      solutionPath: ws.solutionPath,
      ideId: chosenId
    });

    if (opts.openCompanion !== false) {
      createCompanionWindow({
        problemCode: ws.problemCode,
        statusText: 'Đã đồng bộ',
        tone: 'idle'
      });
    }

    return {
      ok: true,
      ideId: chosenId,
      problemCode: ws.problemCode,
      workspaceDir: ws.workspaceDir,
      solutionPath: ws.solutionPath,
      bridgePort: bridge.port
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('ide:sync-code', async (event, opts = {}) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    if (!activeIdeWorkspace) {
      return { ok: false, error: 'Chưa có thư mục IDE đang hoạt động.' };
    }
    const fileKind = String(opts.fileKind || 'solution');
    const targetPath =
      fileKind === 'gen'
        ? activeIdeWorkspace.genPath
        : fileKind === 'brute'
        ? activeIdeWorkspace.brutePath
        : activeIdeWorkspace.solutionPath;

    const synced = ideBridge.syncFileToWorkspace({
      filePath: targetPath,
      content: opts.content ?? opts.code ?? '',
      lastWrittenHashes: activeIdeWorkspace.lastWrittenHashes,
      workspaceDir: activeIdeWorkspace.workspaceDir
    });
    return { ok: true, ...synced };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('ide:stop-watch', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  if (activeIdeWatcher) {
    try { activeIdeWatcher.close(); } catch {}
    activeIdeWatcher = null;
  }
  activeIdeWorkspace = null;
  return { ok: true };
});

ipcMain.handle('ide:open-folder', async (event, dirPath) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const rawTarget = (typeof dirPath === 'string' && dirPath.trim()) || activeIdeWorkspace?.workspaceDir || ideBridge.DEFAULT_WORKSPACE_ROOT;
    const target = path.resolve(rawTarget);
    if (!ideBridge.isPathInsideDir(target, ideBridge.DEFAULT_WORKSPACE_ROOT)) {
      return { ok: false, error: 'Từ chối mở thư mục nằm ngoài ChauCaoJudge_Workspace.' };
    }
    if (!fs.existsSync(target)) {
      fs.mkdirSync(target, { recursive: true });
    }
    const stat = fs.statSync(target);
    if (!stat.isDirectory()) {
      return { ok: false, error: 'Đường dẫn mục tiêu không phải là thư mục hợp lệ.' };
    }
    await shell.openPath(target);
    return { ok: true, path: target };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('ide:install-sublime-plugin', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const bridge = await ensureIdeLoopbackBridge();
    return ideBridge.installSublimePlugin({ port: bridge.port, token: bridge.token });
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('ide:toggle-companion', async (event, payload = {}) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const show = Boolean(payload?.show);
    if (show) {
      createCompanionWindow(payload?.state || lastCompanionState);
    } else if (companionWindow && !companionWindow.isDestroyed()) {
      companionWindow.close();
      companionWindow = null;
    }
    return { ok: true, visible: Boolean(companionWindow && !companionWindow.isDestroyed()) };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('ide:update-companion-state', async (event, state = {}) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  pushCompanionState(state);
  return { ok: true };
});

// ========================================
// OLYMPIC REAL-PC SANDBOX IPC (Launch real installed Code::Blocks / Dev-C++
// + real Windows Explorer scoped strictly to Documents/ChauCaoJudge_Olympic)
// ========================================
const OLYMPIC_SANDBOX_ROOT = path.join(require('os').homedir(), 'Documents', 'ChauCaoJudge_Olympic');
const activeOlympicIdePids = new Set();
let savedPreDockBounds = null;
let savedPreDockMaximized = false;

function getOlympicSplitBounds(leftRatio = 0.42) {
  const { screen } = require('electron');
  const display = screen.getPrimaryDisplay();
  const wa = display.workArea;
  const scale = display.scaleFactor || 1;
  const clamped = Math.min(0.55, Math.max(0.32, Number(leftRatio) || 0.42));
  const leftW = Math.round(wa.width * clamped);
  const rightW = wa.width - leftW;
  return {
    leftDip: { x: wa.x, y: wa.y, width: leftW, height: wa.height },
    rightPhysical: {
      x: Math.round((wa.x + leftW) * scale),
      y: Math.round(wa.y * scale),
      width: Math.round(rightW * scale),
      height: Math.round(wa.height * scale),
    },
  };
}

ipcMain.handle('olympic:enter-docked-mode', async (event, opts = {}) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    if (!mainWindow || mainWindow.isDestroyed()) return { ok: false, error: 'Main window unavailable' };
    if (!savedPreDockBounds) {
      savedPreDockMaximized = mainWindow.isMaximized();
      savedPreDockBounds = mainWindow.getBounds();
    }
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    const { leftDip, rightPhysical } = getOlympicSplitBounds(opts.leftRatio);
    mainWindow.setBounds(leftDip, true);
    return { ok: true, leftDip, rightPhysical };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('olympic:exit-docked-mode', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    if (!mainWindow || mainWindow.isDestroyed()) return { ok: false };
    if (savedPreDockMaximized) {
      mainWindow.maximize();
    } else if (savedPreDockBounds) {
      mainWindow.setBounds(savedPreDockBounds, true);
    } else {
      mainWindow.maximize();
    }
    savedPreDockBounds = null;
    savedPreDockMaximized = false;
    mainWindow.focus();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('olympic:lock-real-ides', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const pids = Array.from(activeOlympicIdePids);
    activeOlympicIdePids.clear();
    if (pids.length > 0) {
      await win32Dock.lockOrMinimizeIdeProcesses(pids);
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.maximize();
      mainWindow.show();
      mainWindow.focus();
    }
    savedPreDockBounds = null;
    savedPreDockMaximized = false;
    return { ok: true, lockedCount: pids.length };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

function resolveOlympicSandboxDir(opts = {}) {
  const safeContest = ideBridge.sanitizeProblemCode(String(opts.contestId || 'OLYMPIC'));
  const safeStudent = ideBridge.sanitizeProblemCode(String(opts.studentLabel || 'THISINH'));
  const dir = path.join(OLYMPIC_SANDBOX_ROOT, `${safeContest}_${safeStudent}`);
  if (!ideBridge.isPathInsideDir(dir, OLYMPIC_SANDBOX_ROOT)) {
    throw new Error('Đường dẫn thư mục sandbox Olympic không hợp lệ.');
  }
  return dir;
}

ipcMain.handle('olympic:init-sandbox', async (event, opts = {}) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const sandboxDir = resolveOlympicSandboxDir(opts);
    fs.mkdirSync(sandboxDir, { recursive: true });
    const prefs = loadIdePrefs();
    const ides = ideBridge.detectInstalledIdes(prefs.customPaths || {});
    return { ok: true, sandboxDir, ides };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('olympic:open-explorer', async (event, opts = {}) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const sandboxDir = resolveOlympicSandboxDir(opts);
    fs.mkdirSync(sandboxDir, { recursive: true });
    await shell.openPath(sandboxDir);
    return { ok: true, sandboxDir };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('olympic:launch-real-ide', async (event, opts = {}) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const sandboxDir = resolveOlympicSandboxDir(opts);
    fs.mkdirSync(sandboxDir, { recursive: true });
    const prefs = loadIdePrefs();
    const ides = ideBridge.detectInstalledIdes(prefs.customPaths || {});
    const chosenId = String(opts.ideId || 'codeblocks');
    const ideEntry = ides.find(i => i.id === chosenId && i.installed && i.exePath);
    if (!ideEntry) {
      return { ok: false, notInstalled: true, error: `Chưa tìm thấy ${chosenId} được cài đặt trên máy này.` };
    }
    const { spawn } = require('child_process');
    const child = spawn(ideEntry.exePath, [], {
      cwd: sandboxDir,
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    });
    child.unref();
    if (child.pid) activeOlympicIdePids.add(child.pid);

    let docked = false;
    if (opts.dockRight && process.platform === 'win32') {
      const { rightPhysical } = getOlympicSplitBounds(opts.leftRatio);
      const procName = path.basename(ideEntry.exePath, path.extname(ideEntry.exePath));
      const dockRes = await win32Dock.dockIdeWindow({
        pid: child.pid,
        processName: procName,
        x: rightPhysical.x,
        y: rightPhysical.y,
        width: rightPhysical.width,
        height: rightPhysical.height,
      });
      docked = dockRes.ok;
    }
    return { ok: true, ideId: chosenId, exePath: ideEntry.exePath, sandboxDir, docked };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

ipcMain.handle('olympic:scan-sandbox', async (event, opts = {}) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    const sandboxDir = resolveOlympicSandboxDir(opts);
    if (!fs.existsSync(sandboxDir)) return { ok: true, sandboxDir, files: [] };
    const collected = [];
    const ALLOWED_EXT = /\.(cpp|cc|cxx|c|py|pas|java|inp|out|txt)$/i;

    const walk = (dir, relFolder, depth) => {
      if (depth > 4 || collected.length >= 60) return;
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (collected.length >= 60) break;
        const full = path.join(dir, entry.name);
        if (!ideBridge.isPathInsideDir(full, sandboxDir)) continue;
        if (entry.isDirectory()) {
          if (entry.name.startsWith('.') || entry.name === 'bin' || entry.name === 'obj') continue;
          walk(full, relFolder ? `${relFolder}\\${entry.name}` : entry.name, depth + 1);
        } else if (entry.isFile() && ALLOWED_EXT.test(entry.name)) {
          try {
            const stat = fs.statSync(full);
            if (stat.size <= 256 * 1024) {
              const content = fs.readFileSync(full, 'utf8');
              collected.push({
                id: `disk_${relFolder}_${entry.name}`,
                name: entry.name,
                folder: relFolder,
                content,
                dirty: false
              });
            }
          } catch {}
        }
      }
    };

    walk(sandboxDir, '', 0);
    return { ok: true, sandboxDir, files: collected };
  } catch (err) {
    return { ok: false, error: err.message, files: [] };
  }
});

// ========================================
// CUSTOM SERVER DATA DIRECTORY & SAFE MIGRATION (HOST-ONLY IPC)
// ========================================

ipcMain.handle('storage:get-info', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  if (getSavedRole() !== 'host') {
    return { success: false, error: 'Chỉ máy Host được xem thông tin thư mục lưu trữ.' };
  }
  try {
    const resolved = resolvedDataDirState || ensureServerRuntimeEnv();
    const probe = dataDirManager.probeDirectoryWritable(resolved.dataDir, { createIfMissing: false });
    const breakdown = dataDirManager.measureDataDirBreakdown(resolved.dataDir);
    return {
      success: true,
      dataDir: resolved.dataDir,
      defaultDataDir: resolved.defaultDataDir,
      customDataDir: resolved.customDataDir,
      isCustomActive: resolved.isCustomActive,
      fallbackWarning: resolved.fallbackWarning,
      disk: {
        freeBytes: probe.freeBytes,
        totalBytes: probe.totalBytes,
        writable: probe.writable
      },
      breakdown
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('storage:pick-directory', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  if (getSavedRole() !== 'host') {
    return { success: false, error: 'Chỉ máy Host được chọn thư mục lưu dữ liệu.' };
  }
  try {
    const resolved = resolvedDataDirState || ensureServerRuntimeEnv();
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Chọn thư mục lưu dữ liệu máy chủ ChauCaoJudge (vd: D:\\ChauCaoJudge_Data)',
      properties: ['openDirectory', 'createDirectory']
    });
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return { success: true, canceled: true };
    }
    const picked = result.filePaths[0];
    const targetCheck = dataDirManager.validateMigrationTarget(resolved.dataDir, picked);
    const probe = dataDirManager.probeDirectoryWritable(picked, { createIfMissing: false });
    const validTarget = Boolean(targetCheck.ok && probe.writable);
    return {
      success: true,
      canceled: false,
      path: probe.normalizedPath || picked,
      writable: probe.writable,
      freeBytes: probe.freeBytes,
      totalBytes: probe.totalBytes,
      validTarget,
      error: !targetCheck.ok ? targetCheck.error : (probe.error || null)
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('storage:probe-directory', async (event, dirPath) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  if (getSavedRole() !== 'host') {
    return { success: false, error: 'Chỉ máy Host được kiểm tra thư mục lưu dữ liệu.' };
  }
  try {
    const resolved = resolvedDataDirState || ensureServerRuntimeEnv();
    const targetCheck = dataDirManager.validateMigrationTarget(resolved.dataDir, dirPath);
    const probe = dataDirManager.probeDirectoryWritable(dirPath, { createIfMissing: false });
    const validTarget = Boolean(targetCheck.ok && probe.writable);
    return {
      success: true,
      path: probe.normalizedPath || (typeof dirPath === 'string' ? dirPath.trim() : ''),
      writable: probe.writable,
      exists: probe.exists,
      freeBytes: probe.freeBytes,
      totalBytes: probe.totalBytes,
      validTarget,
      error: !targetCheck.ok ? targetCheck.error : (probe.error || null)
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('storage:migrate-and-relaunch', async (event, targetDir) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  if (getSavedRole() !== 'host') {
    return { success: false, error: 'Chỉ máy Host được di chuyển thư mục dữ liệu.' };
  }
  if (storageMigrationInFlight) {
    return { success: false, error: 'Đang thực hiện di chuyển dữ liệu, vui lòng chờ hoàn tất.' };
  }
  storageMigrationInFlight = true;
  try {
    const resolved = resolvedDataDirState || ensureServerRuntimeEnv();
    const res = await dataDirManager.migrateDataDirectorySafely({
      sourceDir: resolved.dataDir,
      targetDir,
      legacyUpdatesDir: getLegacyUpdatesDir(),
      configPath: getConfigPath(),
      beforeCopy: async () => {
        if (hostServerBootPromise) {
          try { await hostServerBootPromise; } catch {}
        }
        try {
          const sqliteHandle = serverModule && serverModule.pool && serverModule.pool.dbInstance;
          if (sqliteHandle && sqliteHandle.open) {
            sqliteHandle.pragma('wal_checkpoint(TRUNCATE)');
          }
        } catch {}
        await shutdownHostServer({ closeDb: true });
      }
    });

    if (!res.success) {
      storageMigrationInFlight = false;
      return res;
    }

    setTimeout(() => {
      app.relaunch();
      app.exit(0);
    }, 400);

    return { ...res, relaunching: true };
  } catch (err) {
    storageMigrationInFlight = false;
    return { success: false, error: err.message };
  }
});

ipcMain.handle('storage:open-data-dir', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  if (getSavedRole() !== 'host') {
    return { success: false, error: 'Chỉ máy Host được mở thư mục dữ liệu.' };
  }
  try {
    const resolved = resolvedDataDirState || ensureServerRuntimeEnv();
    if (!fs.existsSync(resolved.dataDir)) {
      fs.mkdirSync(resolved.dataDir, { recursive: true });
    }
    await shell.openPath(resolved.dataDir);
    return { success: true, path: resolved.dataDir };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// ========================================
// COMPETITIVE COMPANION & EXTERNAL OJ SUBMIT IPC
// ========================================

function getOrCreateOjCompanionServer() {
  if (!ojCompanionServer) {
    ojCompanionServer = competitiveCompanion.createCompetitiveCompanionServer({
      onProblem: (problem) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('oj:companion-problem', problem);
        }
      }
    });
  }
  return ojCompanionServer;
}

function cleanupOjCompanionResources() {
  if (ojCompanionServer) {
    ojCompanionServer.stop().catch(() => {});
  }
  if (ojSubmitWindow && !ojSubmitWindow.isDestroyed()) {
    try {
      ojSubmitWindow.destroy();
    } catch {}
    ojSubmitWindow = null;
  }
}

ipcMain.handle('oj:companion-start', async (event, port) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    let targetPort;
    if (port !== undefined && port !== null && port !== '') {
      const parsedPort = Number(port);
      if (!Number.isInteger(parsedPort) || parsedPort < 1024 || parsedPort > 65535) {
        return { success: false, error: 'Cổng Competitive Companion phải nằm trong khoảng 1024–65535.' };
      }
      targetPort = parsedPort;
    }
    const srv = getOrCreateOjCompanionServer();
    const status = await srv.start(targetPort);
    return { success: true, ...status };
  } catch (err) {
    return { success: false, error: err?.message || 'Không thể khởi động Competitive Companion.' };
  }
});

ipcMain.handle('oj:companion-stop', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  try {
    if (!ojCompanionServer) {
      return {
        success: true,
        listening: false,
        port: null,
        receivedCount: 0,
        lastReceivedAt: null
      };
    }
    const status = await ojCompanionServer.stop();
    return { success: true, ...status };
  } catch (err) {
    return { success: false, error: err?.message || 'Không thể dừng Competitive Companion.' };
  }
});

ipcMain.handle('oj:companion-status', async (event) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;
  const status = ojCompanionServer
    ? ojCompanionServer.getStatus()
    : { listening: false, port: null, receivedCount: 0, lastReceivedAt: null };
  return { success: true, ...status };
});

ipcMain.handle('oj:open-submit-window', async (event, opts) => {
  const rejection = rejectUntrustedIpc(event);
  if (rejection) return rejection;

  const payload = opts && typeof opts === 'object' ? opts : {};
  const urlCheck = competitiveCompanion.validateExternalSubmitUrl(payload.submitUrl);
  if (!urlCheck.ok) {
    return { success: false, error: urlCheck.error };
  }

  let copiedToClipboard = false;
  if (payload.code !== undefined && payload.code !== null) {
    if (typeof payload.code !== 'string') {
      return { success: false, error: 'Mã nguồn gửi lên không hợp lệ.' };
    }
    if (Buffer.byteLength(payload.code, 'utf8') > MAX_EXTERNAL_SUBMIT_CODE_BYTES) {
      return { success: false, error: 'Mã nguồn vượt quá giới hạn tối đa 256 KB.' };
    }
    if (payload.code.length > 0) {
      clipboard.writeText(payload.code);
      copiedToClipboard = true;
    }
  }

  try {
    if (!ojSubmitWindow || ojSubmitWindow.isDestroyed()) {
      ojSubmitWindow = new BrowserWindow({
        width: 1100,
        height: 780,
        minWidth: 760,
        minHeight: 540,
        title: 'Nộp bài Online Judge — ChauCao IDE',
        autoHideMenuBar: true,
        parent: mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined,
        webPreferences: {
          partition: 'persist:oj_sessions',
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true
        }
      });

      // Allow legitimate HTTPS OAuth/login navigation inside the submit window,
      // while strictly blocking unsafe protocols (file:, javascript:, data:, http:).
      ojSubmitWindow.webContents.on('will-navigate', (navEvent, targetUrl) => {
        try {
          const parsed = new URL(targetUrl);
          if (parsed.protocol !== 'https:') {
            navEvent.preventDefault();
          }
        } catch {
          navEvent.preventDefault();
        }
      });

      // Open external HTTPS popups in default browser; strictly deny unsafe protocols.
      ojSubmitWindow.webContents.setWindowOpenHandler(({ url }) => {
        try {
          const parsed = new URL(url);
          if (parsed.protocol === 'https:') {
            shell.openExternal(parsed.toString()).catch(() => {});
          }
        } catch {
          // deny invalid URLs
        }
        return { action: 'deny' };
      });

      ojSubmitWindow.on('closed', () => {
        ojSubmitWindow = null;
      });
    }

    if (ojSubmitWindow.isMinimized()) {
      ojSubmitWindow.restore();
    }
    ojSubmitWindow.show();
    ojSubmitWindow.focus();
    await ojSubmitWindow.loadURL(urlCheck.url);

    return {
      success: true,
      submitUrl: urlCheck.url,
      copiedToClipboard
    };
  } catch (err) {
    return {
      success: false,
      error: err?.message || 'Không thể mở cửa sổ nộp bài Online Judge.'
    };
  }
});

// ========================================
// APP LIFECYCLE
// ========================================

app.whenReady().then(() => {
  const isDev = !app.isPackaged;

  // Content-Security-Policy — defense-in-depth against XSS (thiết lập ngay trước khi tạo cửa sổ)
  const cspPolicy = [
    "default-src 'self'",
    isDev
      ? "script-src 'self' 'unsafe-inline' http://localhost:5173 http://127.0.0.1:5173"
      : "script-src 'self'",
    isDev
      ? "style-src 'self' 'unsafe-inline' http://localhost:5173 http://127.0.0.1:5173"
      : "style-src 'self' 'unsafe-inline'",
    "connect-src 'self' http: https: ws: wss:",
    "img-src 'self' data: blob: http: https:",
    "media-src 'self' http: https: blob:",
    isDev
      ? "font-src 'self' data: http://localhost:5173 http://127.0.0.1:5173"
      : "font-src 'self' data:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'self'"
  ].join('; ');

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [cspPolicy]
      }
    });
  });

  // Handle WebRTC DisplayMedia Screen Sharing requests in Electron
  if (session.defaultSession && typeof session.defaultSession.setDisplayMediaRequestHandler === 'function') {
    session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
      desktopCapturer.getSources({ types: ['screen'] })
        .then((sources) => {
          if (sources && sources.length > 0) {
            callback({ video: sources[0] });
          } else {
            callback({});
          }
        })
        .catch(() => callback({}));
    });
  }

  // 1. Hiển thị cửa sổ giao diện NGAY LẬP TỨC (0ms chờ nạp backend/SQLite)
  createWindow();

  // 2. Làm ấm mã định danh phần cứng bất đồng bộ trong nền để khi bấm Đăng nhập phản hồi <1ms
  if (process.platform === 'win32') {
    const warmTimer = setTimeout(() => {
      getDeviceFingerprint();
    }, 600);
    if (typeof warmTimer.unref === 'function') warmTimer.unref();
  }

  // 3. Khởi chạy máy chủ Host nội bộ bất đồng bộ sau khi cửa sổ đã tạo xong
  setImmediate(() => {
    ensureServerRuntimeEnv();
    const role = getSavedRole();
    const isHost = role === 'host' || process.argv.includes('--host');
    if (!isHost) return;

    const targetPort = Number(process.env.PORT) || 4000;
    const bootLocalHost = async () => {
      try {
        const srv = getOrLoadServerModule();
        await srv.startServer(targetPort);
        isServerRunning = true;
      } catch (err) {
        console.error('Could not auto-start local server:', err);
      } finally {
        hostServerBootPromise = null;
      }
    };

    if (isDev) {
      const req = http.get(`http://127.0.0.1:${targetPort}/api/ping`, (res) => {
        res.resume();
        isServerRunning = true;
      });
      req.setTimeout(600, () => req.destroy());
      req.on('error', () => {
        hostServerBootPromise = bootLocalHost();
      });
    } else {
      hostServerBootPromise = bootLocalHost();
    }
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  cleanupIdeBridgeResources();
  cleanupOjCompanionResources();
  try {
    if (serverModule && typeof serverModule.flushAndCloseDatabaseSync === 'function') {
      serverModule.flushAndCloseDatabaseSync(true);
    }
  } catch (e) {}
  shutdownHostServer({ closeDb: true }).catch(() => {});
});

app.on('window-all-closed', () => {
  cleanupIdeBridgeResources();
  cleanupOjCompanionResources();
  lan.stopHostBeacon();
  lan.stopDiscoveryListener();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
