const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  getPlatform: () => process.platform,
  startHostServer: (port) => ipcRenderer.invoke('start-host-server', port),
  stopHostServer: () => ipcRenderer.invoke('stop-host-server'),
  getLocalIPs: () => ipcRenderer.invoke('get-local-ips'),
  startDiscovery: () => ipcRenderer.invoke('start-discovery'),
  onDiscoveredServer: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (event, data) => callback(data);
    ipcRenderer.on('server-discovered', listener);
    return () => ipcRenderer.removeListener('server-discovered', listener);
  },
  setAppRole: (role) => ipcRenderer.invoke('set-app-role', role),
  getAppRole: () => ipcRenderer.invoke('get-app-role'),

  // Auto-Update APIs
  getAppVersion: () => ipcRenderer.invoke('update:get-version'),
  checkForUpdate: (serverUrl) => ipcRenderer.invoke('update:check', serverUrl),
  downloadUpdate: (serverUrl) => ipcRenderer.invoke('update:download', serverUrl),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  openInstaller: () => ipcRenderer.invoke('update:open-installer'),
  checkJustUpdated: () => ipcRenderer.invoke('update:check-just-updated'),
  onUpdateProgress: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (event, data) => callback(data);
    ipcRenderer.on('update:download-progress', listener);
    return () => ipcRenderer.removeListener('update:download-progress', listener);
  },
  openUpdatesFolder: () => ipcRenderer.invoke('update:open-folder'),
  publishUpdateFile: () => ipcRenderer.invoke('update:publish-file'),

  // Screen Monitoring API (Zero-permission background capture)
  captureScreenThumbnail: (options) => ipcRenderer.invoke('screen:capture', options),

  // Device Fingerprinting API (SHA-256 hashed hardware and OS identifiers)
  getDeviceFingerprint: () => ipcRenderer.invoke('device:get-fingerprint'),

  // External IDE Plugin Bridge & Always-On-Top Companion HUD APIs
  detectIdes: () => ipcRenderer.invoke('ide:detect'),
  pickCustomIde: () => ipcRenderer.invoke('ide:pick-custom'),
  launchExternalIde: (opts) => ipcRenderer.invoke('ide:launch', opts),
  syncCodeToExternalIde: (opts) => ipcRenderer.invoke('ide:sync-code', opts),
  stopIdeWatch: () => ipcRenderer.invoke('ide:stop-watch'),
  openIdeWorkspaceFolder: (dirPath) => ipcRenderer.invoke('ide:open-folder', dirPath),
  installSublimePlugin: () => ipcRenderer.invoke('ide:install-sublime-plugin'),
  toggleIdeCompanion: (show, state) => ipcRenderer.invoke('ide:toggle-companion', { show, state }),
  updateIdeCompanionState: (state) => ipcRenderer.invoke('ide:update-companion-state', state),
  onIdeFileChanged: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('ide:file-changed', listener);
    return () => ipcRenderer.removeListener('ide:file-changed', listener);
  },
  onIdeCompanionAction: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('ide:companion-action', listener);
    return () => ipcRenderer.removeListener('ide:companion-action', listener);
  },

  // Custom Server Data Directory & Safe 1-Click Migration APIs (Host-only)
  getStorageInfo: () => ipcRenderer.invoke('storage:get-info'),
  pickDataDirectory: () => ipcRenderer.invoke('storage:pick-directory'),
  probeDataDirectory: (dirPath) => ipcRenderer.invoke('storage:probe-directory', dirPath),
  migrateDataDirectory: (targetDir) => ipcRenderer.invoke('storage:migrate-and-relaunch', targetDir),
  openDataDirectory: () => ipcRenderer.invoke('storage:open-data-dir'),

  // Olympic Real-PC Sandbox APIs (launch real installed Code::Blocks / Dev-C++ & Win32 docked split-screen)
  olympicInitSandbox: (opts) => ipcRenderer.invoke('olympic:init-sandbox', opts),
  olympicOpenExplorer: (opts) => ipcRenderer.invoke('olympic:open-explorer', opts),
  olympicLaunchRealIde: (opts) => ipcRenderer.invoke('olympic:launch-real-ide', opts),
  olympicScanSandbox: (opts) => ipcRenderer.invoke('olympic:scan-sandbox', opts),
  olympicEnterDockedMode: (opts) => ipcRenderer.invoke('olympic:enter-docked-mode', opts),
  olympicExitDockedMode: () => ipcRenderer.invoke('olympic:exit-docked-mode'),
  olympicLockRealIdes: () => ipcRenderer.invoke('olympic:lock-real-ides'),

  // Competitive Companion Listener & Official OJ Submit Window APIs
  startCompetitiveCompanion: (port) => ipcRenderer.invoke('oj:companion-start', port),
  stopCompetitiveCompanion: () => ipcRenderer.invoke('oj:companion-stop'),
  getCompetitiveCompanionStatus: () => ipcRenderer.invoke('oj:companion-status'),
  openExternalOjSubmit: (opts) => ipcRenderer.invoke('oj:open-submit-window', opts),
  onCompetitiveCompanionProblem: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('oj:companion-problem', listener);
    return () => ipcRenderer.removeListener('oj:companion-problem', listener);
  }
});
