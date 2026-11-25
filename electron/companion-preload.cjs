'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function sendAction(action) {
  ipcRenderer.send('ide:companion-trigger', { action: String(action || '') });
}

contextBridge.exposeInMainWorld('companionAPI', {
  sendAction,
  onState: (cb) => {
    if (typeof cb !== 'function') return () => {};
    const handler = (_ev, state) => cb(state);
    ipcRenderer.on('ide:companion-state', handler);
    return () => ipcRenderer.removeListener('ide:companion-state', handler);
  }
});

// Self-contained zero-inline-script HUD renderer (100% CSP script-src 'self' & sandbox: true safe!)
window.addEventListener('DOMContentLoaded', () => {
  const style = document.createElement('style');
  style.textContent = `
    * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; }
    html, body {
      width: 100%; height: 100%; overflow: hidden;
      background: transparent;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
    }
    .hud-bar {
      width: 100%; height: 100%;
      display: flex; align-items: center; gap: 6px;
      padding: 6px 10px;
      border-radius: 14px;
      background: rgba(15, 23, 42, 0.94);
      border: 1.5px solid rgba(99, 102, 241, 0.55);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
      color: #f8fafc;
      -webkit-app-region: drag;
    }
    .grip {
      display: flex; align-items: center; gap: 5px;
      padding-right: 4px;
      color: #94a3b8; font-size: 11px; font-weight: 800;
      white-space: nowrap;
    }
    .sync-dot {
      width: 8px; height: 8px; border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 8px rgba(16, 185, 129, 0.85);
      flex-shrink: 0;
    }
    .code-name {
      font-family: Consolas, 'JetBrains Mono', monospace;
      font-size: 12px; font-weight: 800; color: #38bdf8;
      max-width: 90px; overflow: hidden; text-overflow: ellipsis;
    }
    .hud-btn {
      -webkit-app-region: no-drag;
      border: 1px solid rgba(148, 163, 184, 0.28);
      background: rgba(30, 41, 59, 0.9);
      color: #f8fafc;
      border-radius: 8px;
      padding: 5px 8px;
      font-size: 11px; font-weight: 700;
      cursor: pointer;
      display: inline-flex; align-items: center; gap: 3px;
      white-space: nowrap;
      transition: transform 140ms ease-out, background 140ms ease;
    }
    .hud-btn:hover { background: rgba(51, 65, 85, 0.95); }
    .hud-btn:active { transform: scale(0.95); }
    .hud-btn-submit {
      background: linear-gradient(135deg, #4f46e5, #6366f1);
      border-color: rgba(129, 140, 248, 0.7);
      color: #ffffff;
    }
    .hud-btn-submit:hover { background: linear-gradient(135deg, #4338ca, #4f46e5); }
    .hud-status {
      font-size: 10.5px; font-weight: 800;
      padding: 3px 7px; border-radius: 999px;
      background: rgba(148, 163, 184, 0.16);
      color: #cbd5e1;
      max-width: 96px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
      margin-left: auto;
    }
    .hud-status.ac { background: rgba(16, 185, 129, 0.22); color: #6ee7b7; }
    .hud-status.wa { background: rgba(244, 63, 94, 0.22); color: #fda4af; }
    .hud-status.busy { background: rgba(245, 158, 11, 0.22); color: #fde68a; }
    .hud-btn-close {
      padding: 4px 6px; color: #94a3b8;
    }
    .hud-btn-close:hover { color: #fda4af; border-color: rgba(244, 63, 94, 0.5); }
  `;
  document.head.appendChild(style);

  const bar = document.createElement('div');
  bar.className = 'hud-bar';

  const grip = document.createElement('div');
  grip.className = 'grip';
  const dot = document.createElement('span');
  dot.className = 'sync-dot';
  const codeEl = document.createElement('span');
  codeEl.className = 'code-name';
  codeEl.textContent = 'SOLUTION.cpp';
  grip.append(dot, codeEl);

  const mkBtn = (label, action, extraClass = '', title = '') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `hud-btn ${extraClass}`.trim();
    b.textContent = label;
    if (title) b.title = title;
    b.addEventListener('click', () => sendAction(action));
    return b;
  };

  const btnRun = mkBtn('▶ Chạy', 'run', '', 'Chạy thử Custom Test');
  const btnSubmit = mkBtn('🚀 Nộp', 'submit', 'hud-btn-submit', 'Nộp bài lên ChauCaoJudge');
  const btnStress = mkBtn('🧪 Test', 'stress', '', 'Mở trình Sinh Test (Stress Test)');
  const btnFolder = mkBtn('📂', 'open-folder', '', 'Mở thư mục bài làm');

  const statusEl = document.createElement('span');
  statusEl.className = 'hud-status';
  statusEl.textContent = 'Đã đồng bộ';

  const btnFocus = mkBtn('↩ App', 'focus', '', 'Quay lại cửa sổ ChauCaoJudge');
  const btnClose = mkBtn('×', 'close', 'hud-btn-close', 'Đóng thanh nổi');

  bar.append(grip, btnRun, btnSubmit, btnStress, btnFolder, statusEl, btnFocus, btnClose);
  document.body.appendChild(bar);

  ipcRenderer.on('ide:companion-state', (_ev, state) => {
    if (!state || typeof state !== 'object') return;
    if (state.problemCode) {
      codeEl.textContent = `${state.problemCode}.cpp`;
    }
    if (state.statusText) {
      statusEl.textContent = String(state.statusText);
    }
    statusEl.className = 'hud-status';
    if (state.tone === 'ac') statusEl.classList.add('ac');
    else if (state.tone === 'wa') statusEl.classList.add('wa');
    else if (state.tone === 'busy') statusEl.classList.add('busy');
  });
});
