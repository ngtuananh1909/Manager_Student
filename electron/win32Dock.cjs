'use strict';

const { execFile } = require('child_process');

/**
 * Lightweight zero-dependency Win32 Window Controller for Windows 10/11 lab PCs.
 * Docks real installed Code::Blocks / Dev-C++ windows pixel-perfectly beside the
 * Electron Exam Statement window without cross-process SetParent focus bugs.
 */

function runPowerShell(script, timeoutMs = 10000) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      return resolve({ ok: false, error: 'Win32 only' });
    }
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { timeout: timeoutMs, windowsHide: true },
      (err, stdout, stderr) => {
        if (err) {
          return resolve({ ok: false, error: (stderr || err.message || '').trim() });
        }
        resolve({ ok: true, stdout: String(stdout || '').trim() });
      }
    );
  });
}

/**
 * Waits up to maxWaitMs for a spawned IDE process (by PID or process name fallback)
 * to create its main top-level window, then restores and snaps it to { x, y, width, height }.
 */
async function dockIdeWindow({ pid, processName, x, y, width, height, maxWaitMs = 7000 }) {
  const safePid = Number.isFinite(Number(pid)) ? Math.floor(Number(pid)) : 0;
  const safeName = String(processName || '').replace(/[^A-Za-z0-9_.-]/g, '');
  const ix = Math.round(Number(x) || 0);
  const iy = Math.round(Number(y) || 0);
  const iw = Math.max(400, Math.round(Number(width) || 800));
  const ih = Math.max(300, Math.round(Number(height) || 600));
  const loops = Math.max(4, Math.floor(maxWaitMs / 250));

  const ps = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32Dock {
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr hWnd, int X, int Y, int nWidth, int nHeight, bool bRepaint);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool EnableWindow(IntPtr hWnd, bool bEnable);
}
"@
$targetHwnd = [IntPtr]::Zero
for ($i = 0; $i -lt ${loops}; $i++) {
  $p = $null
  if (${safePid} -gt 0) {
    $p = Get-Process -Id ${safePid} -ErrorAction SilentlyContinue
  }
  if ((-not $p -or $p.MainWindowHandle -eq [IntPtr]::Zero) -and '${safeName}' -ne '') {
    $p = Get-Process -Name '${safeName}' -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
  }
  if ($p -and $p.MainWindowHandle -ne [IntPtr]::Zero) {
    $targetHwnd = $p.MainWindowHandle
    break
  }
  Start-Sleep -Milliseconds 250
}
if ($targetHwnd -ne [IntPtr]::Zero) {
  [Win32Dock]::ShowWindow($targetHwnd, 9) | Out-Null
  [Win32Dock]::MoveWindow($targetHwnd, ${ix}, ${iy}, ${iw}, ${ih}, $true) | Out-Null
  [Win32Dock]::SetForegroundWindow($targetHwnd) | Out-Null
  Write-Output "DOCKED:$targetHwnd"
} else {
  Write-Output "NOT_FOUND"
}
`;
  const res = await runPowerShell(ps, maxWaitMs + 3000);
  return {
    ok: Boolean(res.ok && res.stdout && res.stdout.includes('DOCKED:')),
    detail: res.stdout || res.error || '',
  };
}

/**
 * Soft-closes or disables any tracked Olympic IDE process when exam time expires (00:00).
 */
async function lockOrMinimizeIdeProcesses(pids = []) {
  const validPids = (Array.isArray(pids) ? pids : [])
    .map((p) => Math.floor(Number(p)))
    .filter((p) => Number.isFinite(p) && p > 0);
  if (validPids.length === 0) return { ok: true };

  const pidList = validPids.join(',');
  const ps = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32Lock {
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool EnableWindow(IntPtr hWnd, bool bEnable);
}
"@
foreach ($id in @(${pidList})) {
  $p = Get-Process -Id $id -ErrorAction SilentlyContinue
  if ($p -and $p.MainWindowHandle -ne [IntPtr]::Zero) {
    [Win32Lock]::EnableWindow($p.MainWindowHandle, $false) | Out-Null
    [Win32Lock]::ShowWindow($p.MainWindowHandle, 6) | Out-Null
  }
}
Write-Output "LOCKED"
`;
  return runPowerShell(ps, 5000);
}

module.exports = {
  dockIdeWindow,
  lockOrMinimizeIdeProcesses,
};
