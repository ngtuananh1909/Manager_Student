import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Editor, { OnMount } from '@monaco-editor/react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Columns,
  Copy,
  Edit3,
  FileCode2,
  FilePlus2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Lock,
  LogOut,
  Maximize2,
  Minimize2,
  Minus,
  Monitor,
  Moon,
  PanelLeft,
  PanelRight,
  Play,
  Redo2,
  Apple,
  RotateCw,
  Save,
  SaveAll,
  Scissors,
  Search,
  Settings,
  Square,
  Bug,
  Replace,
  Sun,
  Terminal,
  Timer,
  Trash2,
  Undo2,
  Usb,
  Wifi,
  Volume2,
  WrapText,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Contest, Problem } from '../types';
import { apiFetch } from '../lib/api';
import { StatementViewer } from './StatementViewer';
import { ProblemStatementReader } from './shared/ProblemStatementReader';
import { AppModal, ConfirmModal } from './ui';
import { stripExamplesSection } from '../lib/mathRepair';
import { OlympicLiveConsole } from './OlympicLiveConsole';
import { registerIdeMonacoThemes } from './IdeStudio/ideStudioConfig';
import { parseSymbols, registerCppCompletion, setCppCompletionEnabled } from '../lib/ideSupport';
import { useEscapeClose } from '../hooks/useEscapeClose';
import '../styles/olympic-sandbox.css';
import '../styles/olympic-ide.css';

export interface OlympicVirtualFile {
  id: string;
  name: string;
  folder: string; // "" (root C:\ThiSinh\) or "Minh_L6"
  content: string;
  dirty?: boolean;
  isUntitled?: boolean;
}

interface OlympicCodeBlocksWorkbenchProps {
  contest: Contest;
  problems?: Problem[];
  userId: string;
  studentLabel: string;
  serverUrl: string;
  remainingSeconds: number | null;
  isLocked: boolean;
  antiCheatWarning?: string | null;
  onCallProctorUsb: (files: OlympicVirtualFile[]) => void;
  onLeaveTemporarily: () => void;
  onFilesChange?: (files: OlympicVirtualFile[]) => void;
}

type OsTheme = 'win11' | 'macos';
type WinAppId = 'codeblocks' | 'devcpp' | 'exam' | 'explorer';

interface WinWindowState {
  open: boolean;
  minimized: boolean;
  maximized: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
}

interface ConsolePopupState {
  open: boolean;
  ideKind: 'codeblocks' | 'devcpp';
  sourceFileId: string;
  exePath: string;
  output: string;
  stdin: string;
  live: boolean;
  liveCode: string;
  sessionKey: number;
  inputFile: string;
  outputFile: string;
  missingInputFile: string;
  targetFolder: string;
  exitCode: number;
  execSec: string;
  isRunning: boolean;
  x: number;
  y: number;
}

type BottomTabId = 'ide_log' | 'search' | 'build_log' | 'build_messages' | 'debugger' | 'resource' | 'console';

interface IdeMenuItem {
  label?: string;
  shortcut?: string;
  action?: () => void;
  disabled?: boolean;
  checked?: boolean;
  sep?: boolean;
  children?: IdeMenuItem[];
}

interface IdeMenu {
  id: string;
  label: string;
  items: IdeMenuItem[];
}

function logLineClass(line: string): string {
  if (/\berror\b|\[RUNTIME ERROR\]|fatal/i.test(line) && !/^0 error/i.test(line)) return 'l-err';
  if (/\bwarning\b|\[CẢNH BÁO\]/i.test(line) && !/0 warning/i.test(line)) return 'l-warn';
  if (/^Process terminated|^0 error|Đã ghi kết quả/i.test(line)) return 'l-ok';
  if (/^-{5,}/.test(line)) return 'l-dim';
  return '';
}

interface ContextMenuState {
  x: number;
  y: number;
  kind: 'desktop' | 'folder' | 'file';
  folderName?: string;
  file?: OlympicVirtualFile;
}

function getStorageKey(contestId: string, userId: string): string {
  return `schooljudge_olympic_cb_vfs_${contestId}_${userId}`;
}

function formatTimer(totalSeconds: number | null): string {
  if (totalSeconds === null) return '--:--';
  if (totalSeconds <= 0) return '00:00';
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function getExpectedFileName(prob: Problem): string {
  if (prob.inputFile) {
    const base = prob.inputFile.replace(/\.[^.]+$/, '').trim();
    if (base) return `${base.toUpperCase()}.CPP`;
  }
  const code = (prob.code || prob.id || 'SOLUTION').trim();
  return `${code.toUpperCase()}.CPP`;
}

function getMonacoLanguage(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (
    lower.endsWith('.cpp') ||
    lower.endsWith('.cc') ||
    lower.endsWith('.cxx') ||
    lower.endsWith('.h') ||
    lower.endsWith('.hpp') ||
    lower.endsWith('.c') ||
    lower.startsWith('untitled')
  ) {
    return 'cpp';
  }
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.pas')) return 'pascal';
  if (lower.endsWith('.java')) return 'java';
  return 'plaintext';
}

function detectFreopenFiles(code: string): { inputFile: string; outputFile: string } {
  // Resolve #define TASK "WOOD" / const string TASK = "WOOD" macros commonly used by Vietnamese HSG students
  const macros: Record<string, string> = {};
  const macroRe = /#define\s+([A-Za-z_][A-Za-z0-9_]*)\s+["']([^"']+)["']/g;
  let mm: RegExpExecArray | null;
  while ((mm = macroRe.exec(code)) !== null) {
    macros[mm[1]] = mm[2].trim();
  }
  const constStrRe = /\bconst\s+(?:std::)?string\s+([A-Za-z_][A-Za-z0-9_]*)\s*=\s*["']([^"']+)["']/g;
  while ((mm = constStrRe.exec(code)) !== null) {
    if (!macros[mm[1]]) macros[mm[1]] = mm[2].trim();
  }

  let inputFile = '';
  let outputFile = '';

  // 1. Direct literal freopen("WOOD.INP", "r", stdin) / freopen("WOOD.OUT", "w", stdout)
  const inpMatch = code.match(/freopen\s*\(\s*["']([^"']+)["']\s*,\s*["']r["']\s*,\s*stdin\s*\)/i);
  const outMatch = code.match(/freopen\s*\(\s*["']([^"']+)["']\s*,\s*["']w["']\s*,\s*stdout\s*\)/i);
  if (inpMatch) inputFile = inpMatch[1].trim();
  if (outMatch) outputFile = outMatch[1].trim();

  // 2. Macro-concatenated freopen(TASK ".inp", "r", stdin) or freopen((TASK + ".inp").c_str(), "r", stdin)
  if (!inputFile) {
    const mInp = code.match(/freopen\s*\(\s*\(?\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?:\+\s*)?["'](\.[^"']+)["'][^,]*,\s*["']r["']\s*,\s*stdin\s*\)/i);
    if (mInp && macros[mInp[1]]) inputFile = `${macros[mInp[1]]}${mInp[2]}`;
  }
  if (!outputFile) {
    const mOut = code.match(/freopen\s*\(\s*\(?\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?:\+\s*)?["'](\.[^"']+)["'][^,]*,\s*["']w["']\s*,\s*stdout\s*\)/i);
    if (mOut && macros[mOut[1]]) outputFile = `${macros[mOut[1]]}${mOut[2]}`;
  }

  // 3. C++ ifstream / ofstream constructors & .open("...")
  if (!inputFile) {
    const ifs =
      code.match(/\b(?:std::)?ifstream\s+[A-Za-z_][A-Za-z0-9_]*\s*\(\s*["']([^"']+)["']/i) ||
      code.match(/\b[A-Za-z_][A-Za-z0-9_]*\.open\s*\(\s*["']([^"']+\.inp)["']/i);
    if (ifs) inputFile = ifs[1].trim();
    else {
      const mIfs = code.match(/\b(?:std::)?ifstream\s+[A-Za-z_][A-Za-z0-9_]*\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?:\+\s*)?["'](\.[^"']+)["']/i);
      if (mIfs && macros[mIfs[1]]) inputFile = `${macros[mIfs[1]]}${mIfs[2]}`;
    }
  }
  if (!outputFile) {
    const ofs =
      code.match(/\b(?:std::)?ofstream\s+[A-Za-z_][A-Za-z0-9_]*\s*\(\s*["']([^"']+)["']/i) ||
      code.match(/\b[A-Za-z_][A-Za-z0-9_]*\.open\s*\(\s*["']([^"']+\.out)["']/i);
    if (ofs) outputFile = ofs[1].trim();
    else {
      const mOfs = code.match(/\b(?:std::)?ofstream\s+[A-Za-z_][A-Za-z0-9_]*\s*\(\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?:\+\s*)?["'](\.[^"']+)["']/i);
      if (mOfs && macros[mOfs[1]]) outputFile = `${macros[mOfs[1]]}${mOfs[2]}`;
    }
  }

  return { inputFile, outputFile };
}

// Strip stray PDF extraction artifacts (page numbers, dot leaders, PUA tofu glyphs like \ue12c)
function cleanStatementText(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/\ue12c/g, '')
    .replace(/[\uE000-\uEFFF]/g, '')
    .replace(/\.{5,}/g, ' ')
    .replace(/…{2,}/g, ' ')
    .replace(/^[ \t]*(?:Trang|Page)\s+\d+(?:\s*(?:\/|of)\s*\d+)?[ \t]*$/gim, '')
    .replace(/^[ \t]*[-–—]\s*\d{1,3}\s*[-–—][ \t]*$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export const OlympicCodeBlocksWorkbench: React.FC<OlympicCodeBlocksWorkbenchProps> = ({
  contest,
  problems: propProblems,
  userId,
  studentLabel,
  serverUrl,
  remainingSeconds,
  isLocked,
  antiCheatWarning,
  onCallProctorUsb,
  onLeaveTemporarily,
  onFilesChange,
}) => {
  // Deduplicate problems by prob.id so duplicate contest entries never render duplicate tabs/pills
  const effectiveProblems = useMemo(() => {
    const raw = propProblems && propProblems.length > 0 ? propProblems : contest.problems || [];
    const seen = new Set<string>();
    return raw.filter((p) => {
      if (!p?.id || seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [propProblems, contest.problems]);

  // Support both Dark Crisp and Light Classroom themes synced with app data-theme
  const [sandboxTheme, setSandboxTheme] = useState<'dark' | 'light'>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    }
    return 'dark';
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncFromDom = () => {
      const attr = document.documentElement.getAttribute('data-theme');
      if (attr === 'light') setSandboxTheme('light');
      else if (attr === 'dark') setSandboxTheme('dark');
    };
    const observer = new MutationObserver(syncFromDom);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  // Responsive mobile layout (< 768px)
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [mobileTab, setMobileTab] = useState<'exam' | 'ide' | 'files' | 'usb'>('exam');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = () => setIsMobile(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Dual OS Desktop Theme: Authentic Windows 11 vs macOS Sequoia/Sonoma
  const [osTheme, setOsTheme] = useState<OsTheme>(() => {
    try {
      const saved = localStorage.getItem('ccj_olympic_os_theme');
      if (saved === 'macos' || saved === 'win11') return saved;
    } catch {}
    return 'win11';
  });

  const switchOsTheme = useCallback((next: OsTheme) => {
    setOsTheme(next);
    setStartMenuOpen(false);
    try {
      localStorage.setItem('ccj_olympic_os_theme', next);
    } catch {}
    if (next === 'macos') {
      const rect = desktopRef.current?.getBoundingClientRect();
      const desktopH = rect ? rect.height : window.innerHeight - 30;
      const maxBottom = Math.max(340, desktopH - 88);
      setWindows((prev) => {
        const nextWins = { ...prev };
        (Object.keys(nextWins) as WinAppId[]).forEach((k) => {
          const w = nextWins[k];
          if (w && w.y + w.h > maxBottom) {
            nextWins[k] = { ...w, h: Math.max(300, maxBottom - w.y) };
          }
        });
        return nextWins;
      });
    }
  }, []);

  // Selected problem tab in Exam Window (used if contest has no single combined PDF/Word)
  const [selectedStatementProbId, setSelectedStatementProbId] = useState<string>('');
  const [statementReloadKey, setStatementReloadKey] = useState<number>(0);

  const resolveApiUrl = useCallback(
    (raw?: string) => {
      if (!raw) return '';
      if (raw.startsWith('http://') || raw.startsWith('https://') || raw.startsWith('data:') || raw.startsWith('blob:')) {
        return raw;
      }
      return serverUrl ? `${serverUrl}${raw.startsWith('/') ? '' : '/'}${raw}` : raw;
    },
    [serverUrl]
  );

  const dateText = useMemo(() => {
    const d = new Date();
    return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }, []);
  // ── SANDBOX FILESYSTEM STATE (C:\ThiSinh\) ──
  const [folders, setFolders] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(getStorageKey(contest.id, userId));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.folders)) return parsed.folders;
      }
    } catch {}
    return [];
  });

  const [files, setFiles] = useState<OlympicVirtualFile[]>(() => {
    try {
      const raw = localStorage.getItem(getStorageKey(contest.id, userId));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.files)) return parsed.files;
      }
    } catch {}
    return [];
  });

  const [openTabIds, setOpenTabIds] = useState<string[]>(() => files.map((f) => f.id));
  const [activeFileId, setActiveFileId] = useState<string | null>(() => (files[0] ? files[0].id : null));
  const [selectedFolder, setSelectedFolder] = useState<string>('');
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [explorerFolder, setExplorerFolder] = useState<string>('');
  const [activeIdeKind, setActiveIdeKind] = useState<'codeblocks' | 'devcpp'>('codeblocks');
  const untitledCounterRef = useRef<number>(1);

  // ── EDITOR QOL SETTINGS ──
  const [editorFontSize, setEditorFontSize] = useState<number>(14);
  const [wordWrapEnabled, setWordWrapEnabled] = useState<boolean>(false);
  const [logsHeight, setLogsHeight] = useState<number>(148);
  const [logsCollapsed, setLogsCollapsed] = useState<boolean>(false);

  // ── WINDOWS 11 DESKTOP WINDOW MANAGER ──
  const desktopRef = useRef<HTMLDivElement | null>(null);
  const zCounterRef = useRef<number>(20);
  const [startMenuOpen, setStartMenuOpen] = useState(false);
  const [selectedDesktopIcon, setSelectedDesktopIcon] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [clockText, setClockText] = useState(() => {
    const d = new Date();
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  });

  const [windows, setWindows] = useState<Record<WinAppId, WinWindowState>>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1366;
    const dockReserve = osTheme === 'macos' ? 88 : 0;
    const vh = (typeof window !== 'undefined' ? window.innerHeight - 48 : 720) - dockReserve;
    const gap = 10;
    const leftOffset = 108;
    const usableW = Math.max(820, vw - leftOffset - gap * 2);
    const examW = Math.round(usableW * 0.41);
    const ideW = usableW - examW - gap;
    const winH = Math.max(360, vh - gap * 2);
    return {
      exam: { open: true, minimized: false, maximized: false, x: leftOffset, y: gap, w: examW, h: winH, z: 10 },
      codeblocks: { open: true, minimized: false, maximized: false, x: leftOffset + examW + gap, y: gap, w: ideW, h: winH, z: 12 },
      devcpp: { open: false, minimized: false, maximized: false, x: leftOffset + examW + gap, y: gap, w: ideW, h: winH, z: 13 },
      explorer: { open: false, minimized: false, maximized: false, x: 148, y: 54, w: 780, h: 500, z: 14 },
    };
  });

  // Determine which visible window currently has focus (highest z)
  const focusedApp = useMemo<WinAppId | null>(() => {
    let best: WinAppId | null = null;
    let bestZ = -1;
    (Object.keys(windows) as WinAppId[]).forEach((k) => {
      const w = windows[k];
      if (w.open && !w.minimized && w.z > bestZ) {
        bestZ = w.z;
        best = k;
      }
    });
    return best;
  }, [windows]);

  const interactionRef = useRef<{
    type: 'drag' | 'resize-r' | 'resize-b' | 'resize-br' | 'logs-resize' | 'console-drag';
    app?: WinAppId;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  useEffect(() => {
    const t = setInterval(() => {
      const d = new Date();
      setClockText(d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
    }, 15000);
    return () => clearInterval(t);
  }, []);

  const focusWindow = useCallback((app: WinAppId) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    if (app === 'codeblocks' || app === 'devcpp') {
      setActiveIdeKind(app);
    }
    setWindows((prev) => ({
      ...prev,
      [app]: { ...prev[app], open: true, minimized: false, z: nextZ },
    }));
  }, []);

  // Fixed Taskbar click behavior: focus if hidden/behind; minimize ONLY if already the frontmost window!
  const handleTaskbarAppClick = useCallback(
    (app: WinAppId) => {
      if (app === 'codeblocks' || app === 'devcpp') {
        setActiveIdeKind(app);
      }
      setWindows((prev) => {
        const cur = prev[app];
        if (!cur.open || cur.minimized || focusedApp !== app) {
          zCounterRef.current += 1;
          return { ...prev, [app]: { ...cur, open: true, minimized: false, z: zCounterRef.current } };
        }
        return { ...prev, [app]: { ...cur, minimized: true } };
      });
    },
    [focusedApp]
  );

  const minimizeWindow = useCallback((app: WinAppId) => {
    setWindows((prev) => ({ ...prev, [app]: { ...prev[app], minimized: true } }));
  }, []);

  const toggleMaximizeWindow = useCallback((app: WinAppId) => {
    zCounterRef.current += 1;
    const nextZ = zCounterRef.current;
    setWindows((prev) => ({
      ...prev,
      [app]: { ...prev[app], maximized: !prev[app].maximized, minimized: false, z: nextZ },
    }));
  }, []);

  const closeWindow = useCallback((app: WinAppId) => {
    setWindows((prev) => ({ ...prev, [app]: { ...prev[app], open: false, minimized: false } }));
  }, []);

  const snapWindowHalf = useCallback((app: WinAppId, side: 'left' | 'right') => {
    const rect = desktopRef.current?.getBoundingClientRect();
    const dockReserve = osTheme === 'macos' ? 88 : 0;
    const vw = rect ? rect.width : window.innerWidth;
    const vh = (rect ? rect.height : window.innerHeight - 48) - dockReserve;
    const gap = 6;
    const halfW = Math.round((vw - gap * 3) / 2);
    zCounterRef.current += 1;
    setWindows((prev) => ({
      ...prev,
      [app]: {
        open: true,
        minimized: false,
        maximized: false,
        x: side === 'left' ? gap : halfW + gap * 2,
        y: gap,
        w: halfW,
        h: Math.max(320, vh - gap * 2),
        z: zCounterRef.current,
      },
    }));
  }, [osTheme]);

  const handleSnapSplit = useCallback(() => {
    const rect = desktopRef.current?.getBoundingClientRect();
    const dockReserve = osTheme === 'macos' ? 88 : 0;
    const vw = rect ? rect.width : window.innerWidth;
    const vh = (rect ? rect.height : window.innerHeight - 48) - dockReserve;
    const gap = 8;
    const leftW = Math.round((vw - gap * 3) * 0.42);
    const rightW = vw - leftW - gap * 3;
    const ideTarget: WinAppId = activeIdeKind;
    zCounterRef.current += 2;
    setWindows((prev) => ({
      ...prev,
      exam: { open: true, minimized: false, maximized: false, x: gap, y: gap, w: leftW, h: Math.max(320, vh - gap * 2), z: zCounterRef.current - 1 },
      [ideTarget]: { open: true, minimized: false, maximized: false, x: leftW + gap * 2, y: gap, w: rightW, h: Math.max(320, vh - gap * 2), z: zCounterRef.current },
    }));
  }, [activeIdeKind, osTheme]);

  const handleShowDesktop = useCallback(() => {
    setWindows((prev) => ({
      exam: { ...prev.exam, minimized: true },
      codeblocks: { ...prev.codeblocks, minimized: true },
      devcpp: { ...prev.devcpp, minimized: true },
      explorer: { ...prev.explorer, minimized: true },
    }));
  }, []);

  const startDragWindow = (app: WinAppId, e: React.MouseEvent) => {
    if (e.button !== 0) return;
    focusWindow(app);
    const cur = windows[app];
    if (cur.maximized) return;
    interactionRef.current = {
      type: 'drag',
      app,
      startX: e.clientX,
      startY: e.clientY,
      origX: cur.x,
      origY: cur.y,
      origW: cur.w,
      origH: cur.h,
    };
  };

  const startResizeWindow = (app: WinAppId, type: 'resize-r' | 'resize-b' | 'resize-br', e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    focusWindow(app);
    const cur = windows[app];
    if (cur.maximized) return;
    interactionRef.current = {
      type,
      app,
      startX: e.clientX,
      startY: e.clientY,
      origX: cur.x,
      origY: cur.y,
      origW: cur.w,
      origH: cur.h,
    };
  };

  // Drag-to-edge Snap Assist preview ('left' | 'right' | 'top')
  const [snapPreview, setSnapPreview] = useState<'left' | 'right' | 'top' | null>(null);
  const snapPreviewRef = useRef<'left' | 'right' | 'top' | null>(null);

  // ── SHARED BUILT-IN IDE STATE ──
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [bottomTab, setBottomTab] = useState<BottomTabId>('build_log');
  const [leftTab, setLeftTab] = useState<'files' | 'symbols'>('files');
  const [leftPanelOpen, setLeftPanelOpen] = useState(true);
  const [symbolFilter, setSymbolFilter] = useState('');
  const [completionOn, setCompletionOn] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [ideLog, setIdeLog] = useState<string[]>([]);
  const [editorStats, setEditorStats] = useState({ pos: 0, sel: 0, lines: 1, length: 0 });
  const pendingJumpRef = useRef<{ fileId: string; line: number } | null>(null);
  const menuHoverOpenedRef = useRef(false);
  useEffect(() => {
    setCppCompletionEnabled(completionOn);
  }, [completionOn]);
  const [buildLogLines, setBuildLogLines] = useState<string[]>([
    'Code::Blocks 20.03 / Dev-C++ 6.3 — GNU GCC Compiler (MinGW64 g++ -std=c++17 -O2)',
    'Thư mục làm việc: C:\\ThiSinh\\ (Máy thi trắng — chưa có tệp nào)',
    'Phím tắt: Ctrl+Shift+N (Tệp mới) • Ctrl+S (Lưu / Save As) • F9 / F11 (Biên dịch & Chạy) • Ctrl +/- (Phóng to chữ)',
  ]);
  const [buildMessages, setBuildMessages] = useState<
    Array<{ file: string; line: number; col: number; message: string; severity: 'error' | 'warning' }>
  >([]);
  const [isBuilding, setIsBuilding] = useState(false);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });

  // Draggable Pop-out Win32 CMD Console Runner Window
  const [consolePopup, setConsolePopup] = useState<ConsolePopupState>({
    open: false,
    ideKind: 'codeblocks',
    sourceFileId: '',
    exePath: '',
    output: '',
    stdin: '',
    live: false,
    liveCode: '',
    sessionKey: 0,
    inputFile: '',
    outputFile: '',
    missingInputFile: '',
    targetFolder: '',
    exitCode: 0,
    execSec: '0.000',
    isRunning: false,
    x: typeof window !== 'undefined' ? Math.max(24, window.innerWidth - 690) : 340,
    y: typeof window !== 'undefined' ? Math.max(44, Math.round((window.innerHeight - 480) * 0.25)) : 80,
  });

  // Mouse drag/resize loop with strict viewport clamping
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const it = interactionRef.current;
      if (!it) return;
      const rect = desktopRef.current?.getBoundingClientRect();
      const maxW = rect ? rect.width : window.innerWidth;
      const maxH = rect ? rect.height : window.innerHeight - 48;

      if (it.type === 'logs-resize') {
        const nextH = Math.min(340, Math.max(84, it.origH - (e.clientY - it.startY)));
        setLogsHeight(nextH);
        return;
      }

      if (it.type === 'console-drag') {
        const nx = Math.min(maxW - 140, Math.max(0, it.origX + (e.clientX - it.startX)));
        const ny = Math.min(maxH - 40, Math.max(0, it.origY + (e.clientY - it.startY)));
        setConsolePopup((prev) => ({ ...prev, x: nx, y: ny }));
        return;
      }

      if (!it.app) return;
      const app = it.app;
      if (it.type === 'drag') {
        const nx = Math.min(maxW - 140, Math.max(-it.origW + 140, it.origX + (e.clientX - it.startX)));
        const ny = Math.min(maxH - 36, Math.max(0, it.origY + (e.clientY - it.startY)));
        setWindows((prev) => ({ ...prev, [app]: { ...prev[app], x: nx, y: ny } }));
        // Detect drag-to-edge Snap Assist zone
        if (rect) {
          const relX = e.clientX - rect.left;
          const relY = e.clientY - rect.top;
          const nextSnap = relX < 18 ? 'left' : relX > rect.width - 18 ? 'right' : relY < 10 ? 'top' : null;
          if (snapPreviewRef.current !== nextSnap) {
            snapPreviewRef.current = nextSnap;
            setSnapPreview(nextSnap);
          }
        }
      } else {
        const dockReserve = osTheme === 'macos' ? 88 : 0;
        const nw = it.type === 'resize-b' ? it.origW : Math.max(440, it.origW + (e.clientX - it.startX));
        const rawNh = it.type === 'resize-r' ? it.origH : Math.max(300, it.origH + (e.clientY - it.startY));
        setWindows((prev) => {
          const curY = prev[app]?.y ?? 0;
          const nh = Math.min(rawNh, Math.max(300, maxH - dockReserve - curY));
          return { ...prev, [app]: { ...prev[app], w: nw, h: nh } };
        });
      }
    };
    const onUp = () => {
      const it = interactionRef.current;
      const pendingSnap = snapPreviewRef.current;
      if (it?.type === 'drag' && it.app && pendingSnap) {
        if (pendingSnap === 'top') {
          setWindows((prev) => ({ ...prev, [it.app!]: { ...prev[it.app!], maximized: true } }));
        } else {
          snapWindowHalf(it.app, pendingSnap);
        }
      }
      snapPreviewRef.current = null;
      setSnapPreview(null);
      interactionRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [osTheme, snapWindowHalf]);

  // Win32 Save As / Open File Dialog
  const [fileDialog, setFileDialog] = useState<{
    mode: 'save-as' | 'open';
    targetFileId?: string;
    afterSaveAction?: { type: 'build' | 'run'; ideKind: 'codeblocks' | 'devcpp' };
    currentFolder: string;
    fileNameInput: string;
    error: string;
  } | null>(null);

  // Prompt dialog (New Folder / Rename Folder / Rename File / New Named File)
  const [promptDialog, setPromptDialog] = useState<{
    mode: 'new-folder' | 'rename-folder' | 'rename-file' | 'new-named-file';
    title: string;
    placeholder: string;
    targetId?: string;
    targetFolder?: string;
  } | null>(null);
  const [promptInput, setPromptInput] = useState('');
  const [promptError, setPromptError] = useState('');

  // In-app styled confirmation dialog replacing native window.confirm
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    cancelLabel?: string;
    danger?: boolean;
    onConfirm: () => void;
  } | null>(null);

  useEscapeClose(Boolean(fileDialog), () => setFileDialog(null));

  // Store separate Monaco editor + monaco namespace refs per IDE window
  const editorRefs = useRef<{ codeblocks: any; devcpp: any }>({ codeblocks: null, devcpp: null });
  const monacoNsRef = useRef<any>(null);

  const getActiveEditor = useCallback(() => {
    return editorRefs.current[activeIdeKind] || editorRefs.current.codeblocks || editorRefs.current.devcpp;
  }, [activeIdeKind]);

  // Apply/clear real inline red squiggles in Monaco when compile errors change
  const applyEditorMarkers = useCallback(
    (targetFileName: string, msgs: Array<{ file: string; line: number; col: number; message: string; severity: 'error' | 'warning' }>) => {
      const monaco = monacoNsRef.current;
      if (!monaco) return;
      const editors = [editorRefs.current.codeblocks, editorRefs.current.devcpp].filter(Boolean);
      for (const ed of editors) {
        const model = ed.getModel?.();
        if (!model) continue;
        const markers = msgs
          .filter((m) => m.line > 0 && (!targetFileName || m.file.toLowerCase() === targetFileName.toLowerCase()))
          .map((m) => ({
            severity: m.severity === 'warning' ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Error,
            startLineNumber: m.line,
            startColumn: Math.max(1, m.col || 1),
            endLineNumber: m.line,
            endColumn: Math.max(2, model.getLineMaxColumn(Math.min(m.line, model.getLineCount()))),
            message: m.message,
          }));
        monaco.editor.setModelMarkers(model, 'olympic-gcc', markers);
      }
    },
    []
  );

  useEffect(() => {
    const savedFiles = files.filter((f) => !f.isUntitled);
    try {
      localStorage.setItem(getStorageKey(contest.id, userId), JSON.stringify({ folders, files: savedFiles }));
    } catch {}
    onFilesChange?.(savedFiles);
  }, [contest.id, userId, folders, files, onFilesChange]);

  const activeFile = useMemo(() => files.find((f) => f.id === activeFileId) || null, [files, activeFileId]);

  const activeFullPath = activeFile
    ? activeFile.isUntitled
      ? `${activeFile.name} (Chưa lưu)`
      : `C:\\ThiSinh\\${activeFile.folder ? `${activeFile.folder}\\` : ''}${activeFile.name}`
    : 'C:\\ThiSinh\\';

  const savedDiskFiles = useMemo(() => files.filter((f) => !f.isUntitled), [files]);

  // Live checklist of required contest filenames (purely status pills, no templates!)
  const expectedFileChecklist = useMemo(() => {
    const existingSet = new Set(savedDiskFiles.map((f) => f.name.trim().toLowerCase()));
    return effectiveProblems.map((p) => {
      const exp = getExpectedFileName(p);
      return {
        id: p.id,
        expected: exp,
        ready: existingSet.has(exp.toLowerCase()),
      };
    });
  }, [effectiveProblems, savedDiskFiles]);

  // Auto-flush dirty saved files before opening USB Collector so latest code is always copied!
  const flushAndOpenUsb = useCallback(() => {
    const flushed = files
      .filter((f) => !f.isUntitled)
      .map((f) => ({ ...f, dirty: false }));
    setFiles((prev) => prev.map((f) => (f.isUntitled ? f : { ...f, dirty: false })));
    onCallProctorUsb(flushed);
  }, [files, onCallProctorUsb]);

  const handleTriggerProctorUsb = useCallback(() => {
    const untitledCount = files.filter((f) => f.isUntitled && f.content.trim().length > 0).length;
    if (untitledCount > 0 && !isLocked) {
      setConfirmDialog({
        title: 'Chú ý tab chưa đặt tên',
        message: `Bạn còn ${untitledCount} tab chưa đặt tên (Untitled) đang có code. Các tab chưa lưu sẽ không có trong C:\\ThiSinh\\ để chép sang USB. Quay lại bấm Ctrl+S để lưu tệp trước hoặc tiếp tục mở USB?`,
        cancelLabel: 'Quay lại lưu tệp',
        confirmLabel: 'Tiếp tục mở USB',
        onConfirm: () => {
          setConfirmDialog(null);
          flushAndOpenUsb();
        },
      });
      return;
    }
    flushAndOpenUsb();
  }, [files, isLocked, flushAndOpenUsb]);

  const requestLeaveTemporarily = useCallback(() => {
    setStartMenuOpen(false);
    setConfirmDialog({
      title: 'Tạm rời máy thi?',
      message: 'Bài làm đã lưu trong C:\\ThiSinh\\ vẫn được giữ nguyên trên máy. Bạn có thể quay lại tiếp tục làm bài bất cứ lúc nào.',
      cancelLabel: 'Ở lại làm bài',
      confirmLabel: 'Tạm rời máy thi',
      danger: true,
      onConfirm: () => {
        setConfirmDialog(null);
        onLeaveTemporarily();
      },
    });
  }, [onLeaveTemporarily]);

  const handleCreateUntitledFile = useCallback(() => {
    if (isLocked) return;
    setActiveMenu(null);
    const num = untitledCounterRef.current;
    untitledCounterRef.current += 1;
    const newFile: OlympicVirtualFile = {
      id: `vf_untitled_${Date.now()}_${num}`,
      name: `Untitled${num}`,
      folder: selectedFolder,
      content: '',
      dirty: true,
      isUntitled: true,
    };
    setFiles((prev) => [...prev, newFile]);
    setOpenTabIds((prev) => [...prev, newFile.id]);
    setActiveFileId(newFile.id);
    focusWindow(activeIdeKind);
  }, [isLocked, selectedFolder, activeIdeKind, focusWindow]);

  const openSaveAsDialog = useCallback(
    (file: OlympicVirtualFile, afterSaveAction?: { type: 'build' | 'run'; ideKind: 'codeblocks' | 'devcpp' }) => {
      if (isLocked) return;
      setActiveMenu(null);
      setFileDialog({
        mode: 'save-as',
        targetFileId: file.id,
        afterSaveAction,
        currentFolder: file.folder || selectedFolder || '',
        fileNameInput: file.isUntitled ? '' : file.name,
        error: '',
      });
    },
    [isLocked, selectedFolder]
  );

  const openOpenFileDialog = useCallback(() => {
    setActiveMenu(null);
    setFileDialog({ mode: 'open', currentFolder: selectedFolder || '', fileNameInput: '', error: '' });
  }, [selectedFolder]);

  const openNewFolderDialog = useCallback(() => {
    if (isLocked) return;
    setActiveMenu(null);
    setPromptError('');
    setPromptInput('');
    setPromptDialog({
      mode: 'new-folder',
      title: 'Tạo thư mục bài làm mới trong C:\\ThiSinh\\',
      placeholder: 'Ví dụ: Minh_L6 hoặc SBD_012',
    });
  }, [isLocked]);

  const openRenameFolderDialog = useCallback(
    (folderName: string) => {
      if (isLocked) return;
      setPromptError('');
      setPromptInput(folderName);
      setPromptDialog({
        mode: 'rename-folder',
        title: `Đổi tên thư mục "${folderName}"`,
        placeholder: 'Ví dụ: Minh_L6',
        targetFolder: folderName,
      });
    },
    [isLocked]
  );

  const handleDeleteFolder = useCallback(
    (folderName: string) => {
      if (isLocked) return;
      const countInside = files.filter((f) => f.folder === folderName).length;
      const msg =
        countInside > 0
          ? `Xóa thư mục "${folderName}" cùng toàn bộ ${countInside} tệp bên trong?`
          : `Xóa thư mục trống "${folderName}"?`;
      setConfirmDialog({
        title: 'Xác nhận xóa thư mục',
        message: msg,
        cancelLabel: 'Hủy',
        confirmLabel: 'Xóa thư mục',
        danger: true,
        onConfirm: () => {
          setConfirmDialog(null);
          const removedIds = new Set(files.filter((f) => f.folder === folderName).map((f) => f.id));
          setFolders((prev) => prev.filter((x) => x !== folderName));
          setFiles((prev) => prev.filter((f) => f.folder !== folderName));
          setOpenTabIds((prev) => prev.filter((id) => !removedIds.has(id)));
          if (activeFileId && removedIds.has(activeFileId)) setActiveFileId(null);
          if (selectedFolder === folderName) setSelectedFolder('');
          if (explorerFolder === folderName) setExplorerFolder('');
        },
      });
    },
    [isLocked, files, activeFileId, selectedFolder, explorerFolder]
  );

  const openNewNamedFileDialog = useCallback(
    (folder = selectedFolder, defaultVal = '') => {
      if (isLocked) return;
      setActiveMenu(null);
      setPromptError('');
      setPromptInput(defaultVal);
      setPromptDialog({
        mode: 'new-named-file',
        title: folder ? `Tạo tệp mới trong C:\\ThiSinh\\${folder}\\` : 'Tạo tệp mới trong C:\\ThiSinh\\',
        placeholder: 'Ví dụ: ORANGE.CPP hoặc ORANGE.INP',
        targetFolder: folder,
      });
    },
    [isLocked, selectedFolder]
  );

  const openRenameFileDialog = useCallback(
    (file: OlympicVirtualFile) => {
      if (isLocked) return;
      setPromptError('');
      setPromptInput(file.name);
      setPromptDialog({
        mode: 'rename-file',
        title: `Đổi tên tệp "${file.name}"`,
        placeholder: 'Ví dụ: ORANGE.CPP',
        targetId: file.id,
        targetFolder: file.folder,
      });
    },
    [isLocked]
  );

  const handleDuplicateFile = useCallback(
    (file: OlympicVirtualFile) => {
      if (isLocked) return;
      const dot = file.name.lastIndexOf('.');
      const base = dot > 0 ? file.name.slice(0, dot) : file.name;
      const ext = dot > 0 ? file.name.slice(dot) : '';
      let copyName = `${base}_copy${ext}`;
      let idx = 2;
      while (files.some((f) => f.folder === file.folder && f.name.toLowerCase() === copyName.toLowerCase())) {
        copyName = `${base}_copy${idx}${ext}`;
        idx += 1;
      }
      const dup: OlympicVirtualFile = {
        id: `vf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: copyName,
        folder: file.folder,
        content: file.content,
        dirty: false,
        isUntitled: false,
      };
      setFiles((prev) => [...prev, dup]);
      setOpenTabIds((prev) => [...prev, dup.id]);
      setActiveFileId(dup.id);
    },
    [isLocked, files]
  );

  const handleSaveActive = useCallback(() => {
    if (!activeFile || isLocked) return;
    if (activeFile.isUntitled) {
      openSaveAsDialog(activeFile);
      return;
    }
    setFiles((prev) => prev.map((f) => (f.id === activeFile.id ? { ...f, dirty: false } : f)));
  }, [activeFile, isLocked, openSaveAsDialog]);

  const handleSaveAll = useCallback(() => {
    if (isLocked) return;
    const firstUntitled = files.find((f) => f.isUntitled);
    if (firstUntitled) {
      openSaveAsDialog(firstUntitled);
      return;
    }
    setFiles((prev) => prev.map((f) => ({ ...f, dirty: false })));
  }, [files, isLocked, openSaveAsDialog]);

  const handleDeleteFile = (file: OlympicVirtualFile) => {
    if (isLocked) return;
    setConfirmDialog({
      title: 'Xác nhận xóa tệp',
      message: `Xóa tệp "${file.name}" khỏi C:\\ThiSinh\\?`,
      cancelLabel: 'Hủy',
      confirmLabel: 'Xóa tệp',
      danger: true,
      onConfirm: () => {
        setConfirmDialog(null);
        setFiles((prev) => prev.filter((f) => f.id !== file.id));
        setOpenTabIds((prev) => prev.filter((id) => id !== file.id));
        if (activeFileId === file.id) {
          const remaining = openTabIds.filter((id) => id !== file.id);
          setActiveFileId(remaining[remaining.length - 1] || null);
        }
      },
    });
  };

  const closeTabImmediate = useCallback(
    (id: string) => {
      const f = files.find((x) => x.id === id);
      if (f?.isUntitled) {
        setFiles((prev) => prev.filter((x) => x.id !== id));
      }
      setOpenTabIds((prev) => {
        const next = prev.filter((x) => x !== id);
        if (activeFileId === id) {
          setActiveFileId(next[next.length - 1] || null);
        }
        return next;
      });
    },
    [files, activeFileId]
  );

  const handleCloseTab = useCallback(
    (id: string) => {
      const f = files.find((x) => x.id === id);
      if (f?.dirty && f.content.trim().length > 0 && !isLocked) {
        setConfirmDialog({
          title: 'Đóng tab chưa lưu?',
          message: `Tệp "${f.name}" có thay đổi chưa lưu. Bạn có chắc muốn đóng tab này?`,
          cancelLabel: 'Quay lại',
          confirmLabel: 'Đóng tab',
          danger: true,
          onConfirm: () => {
            setConfirmDialog(null);
            closeTabImmediate(id);
          },
        });
        return;
      }
      closeTabImmediate(id);
    },
    [files, isLocked, closeTabImmediate]
  );

  // Quick helper to create a missing .INP file directly from Console Popup
  const handleQuickCreateInputFile = useCallback(
    (inputFileName: string, folder: string) => {
      if (isLocked || !inputFileName) return;
      const existing = files.find(
        (f) => !f.isUntitled && f.folder.toLowerCase() === folder.toLowerCase() && f.name.toLowerCase() === inputFileName.toLowerCase()
      );
      if (existing) {
        setOpenTabIds((prev) => (prev.includes(existing.id) ? prev : [...prev, existing.id]));
        setActiveFileId(existing.id);
        setConsolePopup((prev) => ({ ...prev, open: false }));
        focusWindow(activeIdeKind);
        return;
      }
      const created: OlympicVirtualFile = {
        id: `vf_inp_${Date.now()}`,
        name: inputFileName,
        folder,
        content: '',
        dirty: false,
        isUntitled: false,
      };
      setFiles((prev) => [...prev, created]);
      setOpenTabIds((prev) => [...prev, created.id]);
      setActiveFileId(created.id);
      if (folder) setExpandedFolders((prev) => ({ ...prev, [folder]: true }));
      setConsolePopup((prev) => ({ ...prev, open: false }));
      focusWindow(activeIdeKind);
    },
    [isLocked, files, activeIdeKind, focusWindow]
  );

  const handleQuickOpenFileByName = useCallback(
    (fileName: string, folder: string) => {
      const target =
        files.find(
          (f) => !f.isUntitled && f.folder.toLowerCase() === folder.toLowerCase() && f.name.toLowerCase() === fileName.toLowerCase()
        ) || files.find((f) => !f.isUntitled && f.name.toLowerCase() === fileName.toLowerCase());
      if (!target) return;
      setOpenTabIds((prev) => (prev.includes(target.id) ? prev : [...prev, target.id]));
      setActiveFileId(target.id);
      setConsolePopup((prev) => ({ ...prev, open: false }));
      focusWindow(activeIdeKind);
    },
    [files, activeIdeKind, focusWindow]
  );

  const parseCompilerMessages = (rawText: string, fileName: string) => {
    return rawText
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(0, 30)
      .map((l) => {
        const m = l.match(/:(\d+):(?:(\d+):)?\s*(error|warning|fatal error):\s*(.+)$/i);
        return {
          file: fileName,
          line: m ? Number(m[1]) : 0,
          col: m && m[2] ? Number(m[2]) : 1,
          severity: (m && m[3].toLowerCase() === 'warning' ? 'warning' : 'error') as 'error' | 'warning',
          message: m ? m[4] : l,
        };
      });
  };

  const runCompileForFile = useCallback(
    async (targetFile: OlympicVirtualFile, ideMode: 'codeblocks' | 'devcpp') => {
      if (isLocked || isBuilding) return;
      if (!/\.(cpp|cc|cxx|c)$/i.test(targetFile.name)) {
        setLogsCollapsed(false);
        setBottomTab('build_log');
        setBuildLogLines((prev) => [...prev, `[Compile] Tệp "${targetFile.name}" không phải mã nguồn C/C++ (.CPP).`]);
        return;
      }
      if (!targetFile.content || !targetFile.content.trim()) {
        setLogsCollapsed(false);
        setBottomTab('build_log');
        setBuildLogLines([`[Compile] Tệp "${targetFile.name}" đang trống. Vui lòng viết mã nguồn C++ trước khi biên dịch.`]);
        return;
      }
      const fullPath = `C:\\ThiSinh\\${targetFile.folder ? `${targetFile.folder}\\` : ''}${targetFile.name}`;
      setIsBuilding(true);
      setLogsCollapsed(false);
      setBottomTab('build_log');
      const startedAt = Date.now();
      setBuildLogLines(
        ideMode === 'devcpp'
          ? [
              `Compiling single file...`,
              `--------`,
              `- Filename: ${fullPath}`,
              `- Compiler Name: TDM-GCC / MinGW64 (C++17)`,
              `g++.exe "${fullPath}" -o "${targetFile.name.replace(/\.[^.]+$/, '')}.exe" -O2 -std=c++17`,
            ]
          : [
              `-------------- Build file: "no target" in "no project" (compiler: GNU GCC Compiler) ---------------`,
              `g++.exe -Wall -O2 -std=c++17 -c "${fullPath}" -o "${targetFile.name.replace(/\.[^.]+$/, '')}.o"`,
            ]
      );
      setBuildMessages([]);
      applyEditorMarkers(targetFile.name, []);

      try {
        const res = await apiFetch(`${serverUrl}/api/compile-check`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: targetFile.content, fileName: targetFile.name }),
        });
        const data = await res.json().catch(() => ({}));
        const elapsedSec =
          typeof data.compileTimeMs === 'number'
            ? (data.compileTimeMs / 1000).toFixed(2)
            : ((Date.now() - startedAt) / 1000).toFixed(2);

        const serverDiags: Array<{ file: string; line: number; col: number; message: string; severity: 'error' | 'warning' }> =
          Array.isArray(data.diagnostics) && data.diagnostics.length > 0
            ? data.diagnostics.map((d: any) => ({
                file: d.file || targetFile.name,
                line: Number(d.line) || 0,
                col: Number(d.column) || 1,
                severity: d.severity === 'warning' ? 'warning' : 'error',
                message: String(d.message || d.raw || 'Lỗi biên dịch'),
              }))
            : [];

        if (res.ok && data.success === true) {
          const warnCount = Number(data.warningCount) || serverDiags.filter((d) => d.severity === 'warning').length;
          const warnLines = data.rawLog ? String(data.rawLog).split(/\r?\n/).filter(Boolean) : [];
          setBuildLogLines((prev) =>
            ideMode === 'devcpp'
              ? [
                  ...prev,
                  ...warnLines,
                  `Compilation results...`,
                  `--------`,
                  `- Errors: 0`,
                  `- Warnings: ${warnCount}`,
                  `- Output Filename: ${fullPath.replace(/\.[^.]+$/, '.exe')}`,
                  `- Compilation Time: ${elapsedSec}s`,
                ]
              : [
                  ...prev,
                  ...warnLines,
                  `g++.exe -o "${targetFile.name.replace(/\.[^.]+$/, '')}.exe" "${targetFile.name.replace(/\.[^.]+$/, '')}.o"`,
                  `Output file is ${targetFile.name.replace(/\.[^.]+$/, '')}.exe`,
                  `Process terminated with status 0 (0 minute(s), ${elapsedSec} second(s))`,
                  `0 error(s), ${warnCount} warning(s) (0 minute(s), ${elapsedSec} second(s))`,
                ]
          );
          if (serverDiags.length > 0) {
            setBuildMessages(serverDiags);
            applyEditorMarkers(targetFile.name, serverDiags);
          }
        } else if (res.status === 429 || res.status >= 500) {
          const msg = String(data.error || data.message || `Máy chủ biên dịch đang bận (HTTP ${res.status}). Vui lòng thử lại sau vài giây.`);
          setBuildLogLines((prev) => [...prev, `[Hệ thống] ${msg}`]);
          setBottomTab('build_log');
        } else {
          const errLog = String(data.rawLog || data.error || data.stderr || data.message || `Biên dịch thất bại (HTTP ${res.status}).`);
          const parsedMsgs = serverDiags.length > 0 ? serverDiags : parseCompilerMessages(errLog, targetFile.name);
          const errCount = parsedMsgs.filter((m) => m.severity === 'error').length || 1;
          const warnCount = parsedMsgs.filter((m) => m.severity === 'warning').length;
          setBuildLogLines((prev) => [
            ...prev,
            ...errLog.split(/\r?\n/).filter(Boolean),
            `Process terminated with status 1 (0 minute(s), ${elapsedSec} second(s))`,
            `${errCount} error(s), ${warnCount} warning(s)`,
          ]);
          setBuildMessages(parsedMsgs);
          applyEditorMarkers(targetFile.name, parsedMsgs);
          setBottomTab('build_messages');
        }
      } catch (err: any) {
        setBuildLogLines((prev) => [...prev, `Lỗi kết nối trình biên dịch: ${err?.message || 'Network error'}`]);
      } finally {
        setIsBuilding(false);
      }
    },
    [isLocked, isBuilding, serverUrl, applyEditorMarkers]
  );

  const runExecuteForFile = useCallback(
    async (targetFile: OlympicVirtualFile, ideMode: 'codeblocks' | 'devcpp', customStdinOverride?: string) => {
      if (isLocked || isBuilding) return;
      if (!/\.(cpp|cc|cxx|c)$/i.test(targetFile.name)) {
        setLogsCollapsed(false);
        setBottomTab('build_log');
        setBuildLogLines((prev) => [...prev, `[Run] Tệp "${targetFile.name}" không phải mã nguồn C/C++ (.CPP).`]);
        return;
      }
      if (!targetFile.content || !targetFile.content.trim()) {
        setLogsCollapsed(false);
        setBottomTab('build_log');
        setBuildLogLines([`[Run] Tệp "${targetFile.name}" đang trống. Vui lòng viết mã nguồn C++ trước khi chạy.`]);
        return;
      }

      const fullPath = `C:\\ThiSinh\\${targetFile.folder ? `${targetFile.folder}\\` : ''}${targetFile.name}`;
      const exePath = fullPath.replace(/\.[^.]+$/, '.exe');
      const { inputFile, outputFile } = detectFreopenFiles(targetFile.content);

      // Real console behaviour: a program that reads the keyboard waits for the student to TYPE input
      // inside the console window first, and only then runs and prints its result.
      const readsKeyboard =
        !inputFile &&
        /\bcin\b|\bscanf(?:_s)?\s*\(|\bgets\s*\(|\bgetchar\s*\(|\bfgets\s*\([^;]*\bstdin\b/.test(targetFile.content);
      if (readsKeyboard && customStdinOverride === undefined) {
        setBuildLogLines([
          ideMode === 'devcpp' ? `Dev-C++ Compile & Run: "${fullPath}"` : `-------------- Run: "${fullPath}" (console tương tác) ---------------`,
          'Chương trình đọc dữ liệu từ bàn phím — nhập trực tiếp trong cửa sổ console.',
        ]);
        applyEditorMarkers(targetFile.name, []);
        setConsolePopup((prev) => ({
          ...prev,
          open: true,
          live: true,
          liveCode: targetFile.content,
          sessionKey: prev.sessionKey + 1,
          ideKind: ideMode,
          sourceFileId: targetFile.id,
          exePath,
          inputFile: '',
          outputFile,
          missingInputFile: '',
          targetFolder: targetFile.folder,
          output: '',
          isRunning: false,
        }));
        return;
      }

      const stdinToUse = customStdinOverride !== undefined ? customStdinOverride : consolePopup.stdin;
      let effectiveInput = stdinToUse;
      let usedVirtualInpName = '';
      let missingInputFile = '';
      if (inputFile) {
        const matchedInp =
          files.find(
            (f) =>
              !f.isUntitled &&
              f.folder.toLowerCase() === targetFile.folder.toLowerCase() &&
              f.name.toLowerCase() === inputFile.toLowerCase()
          ) || files.find((f) => !f.isUntitled && f.name.toLowerCase() === inputFile.toLowerCase());
        if (matchedInp) {
          effectiveInput = matchedInp.content;
          usedVirtualInpName = matchedInp.name;
        } else {
          effectiveInput = '';
          missingInputFile = inputFile;
        }
      }

      const startedAt = Date.now();
      setIsBuilding(true);
      setBuildLogLines([
        ideMode === 'devcpp'
          ? `Dev-C++ Compile & Run: "${fullPath}"`
          : `-------------- Build & Run: "${fullPath}" (compiler: GNU GCC Compiler) ---------------`,
        `g++.exe -Wall -O2 -std=c++17 "${fullPath}" -o "${targetFile.name.replace(/\.[^.]+$/, '')}.exe"`,
        ...(inputFile
          ? [
              usedVirtualInpName
                ? `[File I/O] Đọc dữ liệu từ: C:\\ThiSinh\\${targetFile.folder ? `${targetFile.folder}\\` : ''}${usedVirtualInpName}`
                : `[File I/O] Cảnh báo: Chưa có tệp "${inputFile}" trong C:\\ThiSinh\\ — đang chạy với dữ liệu rỗng.`,
            ]
          : []),
      ]);
      setBuildMessages([]);
      applyEditorMarkers(targetFile.name, []);

      setConsolePopup((prev) => ({
        ...prev,
        open: true,
        ideKind: ideMode,
        sourceFileId: targetFile.id,
        exePath,
        inputFile,
        outputFile,
        missingInputFile,
        targetFolder: targetFile.folder,
        output: 'Đang biên dịch và thực thi chương trình...',
        live: false,
        isRunning: true,
      }));

      try {
        const res = await apiFetch(`${serverUrl}/api/custom-run`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: targetFile.content,
            input: effectiveInput,
            inputFile,
            outputFile,
            fileName: targetFile.name,
            timeLimit: 2000,
            memoryLimit: 256,
          }),
        });
        const data = await res.json().catch(() => ({}));
        const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(3);
        const runStatus = String(data.status || data.verdict || '').toUpperCase();

        // Handle rate-limit / server-busy cleanly without fake CE markers
        if (res.status === 429 || res.status >= 500) {
          const busyMsg = String(data.error || data.message || `Máy chủ chạy thử đang bận (HTTP ${res.status}). Vui lòng đợi vài giây rồi chạy lại.`);
          setBuildLogLines((prev) => [...prev, `[Hệ thống] ${busyMsg}`]);
          setLogsCollapsed(false);
          setBottomTab('build_log');
          setConsolePopup((prev) => ({ ...prev, open: false, isRunning: false }));
          return;
        }

        // Real server/judge.cjs returns status === 'CE' or 'INFRASTRUCTURE_ERROR' on compile failure!
        if (!res.ok || runStatus === 'CE' || runStatus === 'INFRASTRUCTURE_ERROR' || data.compileError) {
          const errText = String(data.stderr || data.message || data.compileError || data.error || `Biên dịch thất bại (HTTP ${res.status}).`);
          const serverDiags: Array<{ file: string; line: number; col: number; message: string; severity: 'error' | 'warning' }> =
            Array.isArray(data.diagnostics) && data.diagnostics.length > 0
              ? data.diagnostics.map((d: any) => ({
                  file: d.file || targetFile.name,
                  line: Number(d.line) || 0,
                  col: Number(d.column) || 1,
                  severity: d.severity === 'warning' ? 'warning' : 'error',
                  message: String(d.message || d.raw || 'Lỗi biên dịch'),
                }))
              : parseCompilerMessages(errText, targetFile.name);
          const errCount = serverDiags.filter((m) => m.severity === 'error').length || 1;
          const warnCount = serverDiags.filter((m) => m.severity === 'warning').length;

          setBuildLogLines((prev) => [
            ...prev,
            ...errText.split(/\r?\n/).filter(Boolean),
            `Process terminated with status 1 (${elapsedSec}s)`,
            `${errCount} error(s), ${warnCount} warning(s)`,
          ]);
          setBuildMessages(serverDiags);
          applyEditorMarkers(targetFile.name, serverDiags);
          setLogsCollapsed(false);
          setBottomTab('build_messages');
          setConsolePopup((prev) => ({ ...prev, open: false, isRunning: false }));
          return;
        }

        const stdout = String(data.stdout ?? data.output ?? '');
        const stderr = String(data.stderr ?? '');
        const runtimeMs = typeof data.time === 'number' ? data.time : typeof data.timeMs === 'number' ? data.timeMs : null;
        const execSec = runtimeMs !== null ? (runtimeMs / 1000).toFixed(3) : elapsedSec;
        const exitCode =
          typeof data.exitCode === 'number'
            ? data.exitCode
            : runStatus === 'OK'
              ? 0
              : 1;

        if (outputFile && runStatus === 'OK') {
          setFiles((prev) => {
            const existingIdx = prev.findIndex(
              (f) =>
                !f.isUntitled &&
                f.folder.toLowerCase() === targetFile.folder.toLowerCase() &&
                f.name.toLowerCase() === outputFile.toLowerCase()
            );
            if (existingIdx >= 0) {
              return prev.map((f, idx) => (idx === existingIdx ? { ...f, content: stdout, dirty: false } : f));
            }
            return [
              ...prev,
              {
                id: `vf_out_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                name: outputFile,
                folder: targetFile.folder,
                content: stdout,
                dirty: false,
                isUntitled: false,
              },
            ];
          });
        }

        const statusNote =
          runStatus === 'TLE'
            ? '[CẢNH BÁO] Quá giới hạn thời gian chạy thử (TLE > 2.0s)'
            : runStatus === 'MLE'
              ? '[CẢNH BÁO] Quá giới hạn bộ nhớ (MLE)'
              : runStatus === 'RE'
                ? `[RUNTIME ERROR] Chương trình kết thúc bất thường (exit code ${exitCode})`
                : '';

        setBuildLogLines((prev) => [
          ...prev,
          `Process terminated with status ${exitCode} (0 minute(s), ${execSec} second(s))`,
          `0 error(s), 0 warning(s)`,
          ...(statusNote ? [statusNote] : []),
          ...(outputFile && runStatus === 'OK' ? [`[File I/O] Đã ghi kết quả ra tệp: ${outputFile}`] : []),
        ]);

        const outBody = [
          ...(statusNote ? [statusNote, ''] : []),
          ...(outputFile
            ? [
                `[freopen] Input: ${inputFile || '(stdin)'}${missingInputFile ? ' (CHƯA TẠO TỆP)' : ''}  -->  Output: ${outputFile}`,
                '------------------------------------------------------------',
              ]
            : []),
          stdout || (outputFile ? `(Tệp ${outputFile} đang rỗng)` : '(Không có dữ liệu xuất ra màn hình)'),
          ...(stderr ? ['', '[stderr]', stderr] : []),
        ].join('\n');

        setConsolePopup((prev) => ({
          ...prev,
          open: true,
          output: (!inputFile && effectiveInput.trim() ? `${effectiveInput.replace(/\n+$/, '')}\n` : '') + outBody,
          exitCode,
          execSec,
          isRunning: false,
        }));
      } catch (err: any) {
        setConsolePopup((prev) => ({
          ...prev,
          open: true,
          output: `Lỗi kết nối máy chủ biên dịch: ${err?.message || 'Network error'}`,
          exitCode: 1,
          isRunning: false,
        }));
      } finally {
        setIsBuilding(false);
      }
    },
    [isLocked, isBuilding, files, consolePopup.stdin, serverUrl, applyEditorMarkers]
  );

  const handleBuildOnly = useCallback(
    async (ideMode: 'codeblocks' | 'devcpp' = activeIdeKind) => {
      if (!activeFile) return;
      if (activeFile.isUntitled) {
        openSaveAsDialog(activeFile, { type: 'build', ideKind: ideMode });
        return;
      }
      setFiles((prev) => prev.map((f) => (f.id === activeFile.id ? { ...f, dirty: false } : f)));
      await runCompileForFile(activeFile, ideMode);
    },
    [activeFile, activeIdeKind, openSaveAsDialog, runCompileForFile]
  );

  const handleBuildAndRun = useCallback(
    async (ideMode: 'codeblocks' | 'devcpp' = activeIdeKind) => {
      if (!activeFile) return;
      if (activeFile.isUntitled) {
        openSaveAsDialog(activeFile, { type: 'run', ideKind: ideMode });
        return;
      }
      setFiles((prev) => prev.map((f) => (f.id === activeFile.id ? { ...f, dirty: false } : f)));
      await runExecuteForFile(activeFile, ideMode);
    },
    [activeFile, activeIdeKind, openSaveAsDialog, runExecuteForFile]
  );

  const handleConfirmFileDialog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileDialog) return;

    if (fileDialog.mode === 'save-as' && fileDialog.targetFileId) {
      const cleanName = fileDialog.fileNameInput.trim().replace(/[\\/:*?"<>|]/g, '');
      if (!cleanName) {
        setFileDialog((prev) => (prev ? { ...prev, error: 'Vui lòng nhập tên tệp (ví dụ: ORANGE.CPP).' } : null));
        return;
      }
      const finalName = cleanName.includes('.') ? cleanName : `${cleanName}.cpp`;
      const targetFolder = fileDialog.currentFolder || '';
      const conflict = files.find(
        (f) =>
          f.id !== fileDialog.targetFileId &&
          !f.isUntitled &&
          f.folder.toLowerCase() === targetFolder.toLowerCase() &&
          f.name.toLowerCase() === finalName.toLowerCase()
      );
      if (conflict) {
        setFileDialog((prev) => (prev ? { ...prev, error: `Tệp "${finalName}" đã tồn tại trong thư mục này.` } : null));
        return;
      }

      const currentObj = files.find((f) => f.id === fileDialog.targetFileId);
      const updatedFile: OlympicVirtualFile | null = currentObj
        ? { ...currentObj, name: finalName, folder: targetFolder, dirty: false, isUntitled: false }
        : null;

      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileDialog.targetFileId
            ? { ...f, name: finalName, folder: targetFolder, dirty: false, isUntitled: false }
            : f
        )
      );
      if (targetFolder) setExpandedFolders((prev) => ({ ...prev, [targetFolder]: true }));
      const nextAction = fileDialog.afterSaveAction;
      setFileDialog(null);

      if (updatedFile && nextAction) {
        if (nextAction.type === 'build') void runCompileForFile(updatedFile, nextAction.ideKind);
        else void runExecuteForFile(updatedFile, nextAction.ideKind);
      }
    }
  };

  const handleConfirmPrompt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptDialog) return;
    const raw = promptInput.trim().replace(/[\\/:*?"<>|]/g, '');
    if (!raw) {
      setPromptError('Tên không được để trống và không chứa ký tự đặc biệt.');
      return;
    }

    if (promptDialog.mode === 'new-folder') {
      if (folders.some((f) => f.toLowerCase() === raw.toLowerCase())) {
        setPromptError(`Thư mục "${raw}" đã tồn tại.`);
        return;
      }
      setFolders((prev) => [...prev, raw]);
      setSelectedFolder(raw);
      setExpandedFolders((prev) => ({ ...prev, [raw]: true }));
      if (fileDialog) setFileDialog((prev) => (prev ? { ...prev, currentFolder: raw } : null));
      setPromptDialog(null);
      return;
    }

    if (promptDialog.mode === 'rename-folder' && promptDialog.targetFolder) {
      const oldName = promptDialog.targetFolder;
      if (oldName.toLowerCase() !== raw.toLowerCase() && folders.some((f) => f.toLowerCase() === raw.toLowerCase())) {
        setPromptError(`Thư mục "${raw}" đã tồn tại.`);
        return;
      }
      setFolders((prev) => prev.map((f) => (f === oldName ? raw : f)));
      setFiles((prev) => prev.map((f) => (f.folder === oldName ? { ...f, folder: raw } : f)));
      if (selectedFolder === oldName) setSelectedFolder(raw);
      if (explorerFolder === oldName) setExplorerFolder(raw);
      setPromptDialog(null);
      return;
    }

    if (promptDialog.mode === 'new-named-file') {
      const folder = promptDialog.targetFolder || '';
      if (files.some((f) => !f.isUntitled && f.folder.toLowerCase() === folder.toLowerCase() && f.name.toLowerCase() === raw.toLowerCase())) {
        setPromptError(`Tệp "${raw}" đã tồn tại trong thư mục này.`);
        return;
      }
      const newFile: OlympicVirtualFile = {
        id: `vf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: raw,
        folder,
        content: '',
        dirty: false,
        isUntitled: false,
      };
      setFiles((prev) => [...prev, newFile]);
      setOpenTabIds((prev) => (prev.includes(newFile.id) ? prev : [...prev, newFile.id]));
      setActiveFileId(newFile.id);
      if (folder) setExpandedFolders((prev) => ({ ...prev, [folder]: true }));
      focusWindow(activeIdeKind);
      setPromptDialog(null);
      return;
    }

    if (promptDialog.mode === 'rename-file' && promptDialog.targetId) {
      const folder = promptDialog.targetFolder || '';
      if (
        files.some(
          (f) =>
            f.id !== promptDialog.targetId &&
            !f.isUntitled &&
            f.folder.toLowerCase() === folder.toLowerCase() &&
            f.name.toLowerCase() === raw.toLowerCase()
        )
      ) {
        setPromptError(`Tệp "${raw}" đã tồn tại trong thư mục này.`);
        return;
      }
      setFiles((prev) => prev.map((f) => (f.id === promptDialog.targetId ? { ...f, name: raw, isUntitled: false } : f)));
      setPromptDialog(null);
    }
  };

  const restartLiveConsole = () => {
    const target = files.find((f) => f.id === consolePopup.sourceFileId) || activeFile;
    if (!target) return;
    setConsolePopup((prev) => ({ ...prev, liveCode: target.content, sessionKey: prev.sessionKey + 1 }));
  };

  // Global Keyboard Shortcuts (IDE ergonomics — scoped to active IDE & cross-OS Ctrl/Cmd)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement)?.tagName || '';
      const isTextControl = targetTag === 'TEXTAREA' || targetTag === 'INPUT' || targetTag === 'BUTTON';
      const mod = e.ctrlKey || e.metaKey;

      if (consolePopup.open && !consolePopup.isRunning) {
        if (e.key === 'Escape' || (e.key === 'Enter' && !isTextControl && !consolePopup.live)) {
          e.preventDefault();
          setConsolePopup((prev) => ({ ...prev, open: false }));
          return;
        }
      }
      if (e.key === 'Escape') {
        if (promptDialog) {
          setPromptDialog(null);
          return;
        }
        if (fileDialog) {
          setFileDialog(null);
          return;
        }
        setContextMenu(null);
        setActiveMenu(null);
        setStartMenuOpen(false);
        return;
      }

      const activeIdeOpen = windows[activeIdeKind].open && !windows[activeIdeKind].minimized;
      const modalBlocking = Boolean(fileDialog || promptDialog);

      // OS Window Snap Shortcuts (Alt + ArrowLeft / ArrowRight / ArrowUp)
      if (!modalBlocking && e.altKey && !mod && !e.shiftKey && focusedApp) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          snapWindowHalf(focusedApp, 'left');
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          snapWindowHalf(focusedApp, 'right');
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          toggleMaximizeWindow(focusedApp);
          return;
        }
      }

      // Font size zoom (Ctrl/Cmd + = / - / 0)
      if (activeIdeOpen && !modalBlocking && mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        setEditorFontSize((s) => Math.min(24, s + 1));
        return;
      }
      if (activeIdeOpen && !modalBlocking && mod && e.key === '-') {
        e.preventDefault();
        setEditorFontSize((s) => Math.max(11, s - 1));
        return;
      }
      if (activeIdeOpen && !modalBlocking && mod && e.key === '0') {
        e.preventDefault();
        setEditorFontSize(14);
        return;
      }
      if (isLocked || modalBlocking || !activeIdeOpen || e.repeat) return;

      if (mod && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleCreateUntitledFile();
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        openOpenFileDialog();
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveActive();
      } else if (mod && !e.shiftKey && e.key.toLowerCase() === 'w' && activeFileId) {
        e.preventDefault();
        handleCloseTab(activeFileId);
      } else if (mod && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSaveAll();
      } else if (mod && e.key === 'F10') {
        e.preventDefault();
        void handleBuildAndRun(activeIdeKind);
      } else if (mod && e.key === 'F11' && activeIdeKind === 'codeblocks') {
        e.preventDefault();
        void handleBuildOnly('codeblocks');
      } else if (!mod && e.key === 'F12' && activeIdeKind === 'devcpp') {
        e.preventDefault();
        void handleBuildOnly('devcpp');
      } else if (mod && e.key === 'F9') {
        e.preventDefault();
        void handleBuildOnly(activeIdeKind);
      } else if (!mod && e.key === 'F9') {
        e.preventDefault();
        if (activeIdeKind === 'devcpp') void handleBuildOnly('devcpp');
        else void handleBuildAndRun('codeblocks');
      } else if (!mod && e.key === 'F10') {
        e.preventDefault();
        void handleBuildAndRun(activeIdeKind);
      } else if (!mod && e.key === 'F11' && activeIdeKind === 'devcpp') {
        e.preventDefault();
        void handleBuildAndRun('devcpp');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isLocked,
    activeIdeKind,
    activeFileId,
    windows,
    fileDialog,
    promptDialog,
    consolePopup.open,
    consolePopup.isRunning,
    handleCreateUntitledFile,
    openOpenFileDialog,
    handleSaveActive,
    handleCloseTab,
    handleBuildOnly,
    handleBuildAndRun,
    handleSaveAll,
  ]);

  const makeEditorMount = (kind: 'codeblocks' | 'devcpp', themeName: 'codeblocks-classic' | 'devcpp-classic'): OnMount => (editor, monaco) => {
    editorRefs.current[kind] = editor;
    monacoNsRef.current = monaco;
    registerIdeMonacoThemes(monaco);
    monaco.editor.setTheme(themeName);
    registerCppCompletion(monaco);
    const sync = () => {
      const model = editor.getModel();
      const p = editor.getPosition();
      if (!model || !p) return;
      const sel = editor.getSelection();
      setCursorPos({ line: p.lineNumber, col: p.column });
      setEditorStats({
        pos: model.getOffsetAt(p),
        sel: sel ? model.getValueInRange(sel).length : 0,
        lines: model.getLineCount(),
        length: model.getValueLength(),
      });
    };
    editor.onDidChangeCursorPosition(sync);
    editor.onDidChangeCursorSelection(sync);
    editor.onDidChangeModelContent(sync);
    sync();
    const pj = pendingJumpRef.current;
    if (pj && activeFile && pj.fileId === activeFile.id) {
      pendingJumpRef.current = null;
      editor.revealLineInCenter(pj.line);
      editor.setPosition({ lineNumber: pj.line, column: 1 });
      editor.focus();
    }
  };

  const rootFiles = savedDiskFiles.filter((f) => !f.folder);
  const cppFileCount = savedDiskFiles.filter((f) => /\.(cpp|cc|cxx|c|py|pas|java)$/i.test(f.name)).length;

  const getWinStyle = (win: WinWindowState): React.CSSProperties =>
    win.maximized
      ? { zIndex: win.z }
      : { left: `${win.x}px`, top: `${win.y}px`, width: `${win.w}px`, height: `${win.h}px`, zIndex: win.z };

  // ── AUTHENTIC BUILT-IN CODE::BLOCKS 20.03 & DEV-C++ 6.3 WINDOW RENDERER ──
  const renderIdeWindow = (kind: 'codeblocks' | 'devcpp') => {
    const win = windows[kind];
    if (!win.open || win.minimized) return null;
    const isDev = kind === 'devcpp';
    const ideName = isDev ? 'Embarcadero Dev-C++ 6.3' : 'Code::Blocks 20.03';
    const monacoTheme = isDev ? 'devcpp-classic' : 'codeblocks-classic';

    const runEd = (actionId: string) => {
      const ed = getActiveEditor();
      if (!ed) return;
      ed.focus();
      void ed.getAction(actionId)?.run();
    };
    const trigEd = (cmd: string) => {
      const ed = getActiveEditor();
      if (!ed) return;
      ed.focus();
      ed.trigger(kind, cmd, null);
    };
    const noFile = !activeFile;
    const na = (label: string, shortcut = ''): IdeMenuItem => ({ label, shortcut, disabled: true });
    const SEP: IdeMenuItem = { sep: true };
    const reformatAll = () => {
      const ed = getActiveEditor();
      if (!ed) return;
      ed.focus();
      ed.trigger(kind, 'editor.action.selectAll', null);
      void ed.getAction('editor.action.reindentselectedlines')?.run();
      ed.setPosition({ lineNumber: 1, column: 1 });
    };
    const cycleTab = (dir: 1 | -1) => {
      if (openTabIds.length < 2) return;
      const idx = Math.max(0, openTabIds.indexOf(activeFileId ?? ''));
      setActiveFileId(openTabIds[(idx + dir + openTabIds.length) % openTabIds.length]);
    };
    const jumpFirstError = () => {
      const m = buildMessages.find((x) => x.severity === 'error' && x.line > 0) || buildMessages.find((x) => x.line > 0);
      const ed = editorRefs.current[kind];
      if (m && ed) {
        ed.revealLineInCenter(m.line);
        ed.setPosition({ lineNumber: m.line, column: m.col || 1 });
        ed.focus();
      } else {
        setBottomTab('build_messages');
        setLogsCollapsed(false);
      }
    };
    const showAbout = () => {
      setIdeLog((prev) => [
        ...prev,
        `${ideName} — môi trường lập trình mô phỏng cho phòng thi Olympic ChauCaoJudge.`,
        'Trình biên dịch: GNU GCC (g++ -std=c++17 -O2). Chạy thử và chấm bằng máy chủ giám thị.',
      ]);
      setBottomTab('ide_log');
      setLogsCollapsed(false);
    };
    const goTo = (fileId: string, line: number) => {
      const same = fileId === activeFileId;
      setOpenTabIds((prev) => (prev.includes(fileId) ? prev : [...prev, fileId]));
      setActiveFileId(fileId);
      if (same) {
        const ed = editorRefs.current[kind];
        if (ed) {
          ed.revealLineInCenter(line);
          ed.setPosition({ lineNumber: line, column: 1 });
          ed.focus();
        }
      } else {
        pendingJumpRef.current = { fileId, line };
      }
    };

    const editMenu: IdeMenuItem[] = [
      { label: 'Undo', shortcut: 'Ctrl+Z', action: () => trigEd('undo'), disabled: noFile },
      { label: 'Redo', shortcut: 'Ctrl+Y', action: () => trigEd('redo'), disabled: noFile },
      SEP,
      { label: 'Cut', shortcut: 'Ctrl+X', action: () => trigEd('editor.action.clipboardCutAction'), disabled: noFile || isLocked },
      { label: 'Copy', shortcut: 'Ctrl+C', action: () => trigEd('editor.action.clipboardCopyAction'), disabled: noFile },
      { label: 'Paste', shortcut: 'Ctrl+V', action: () => trigEd('editor.action.clipboardPasteAction'), disabled: noFile || isLocked },
      SEP,
      { label: 'Select all', shortcut: 'Ctrl+A', action: () => trigEd('editor.action.selectAll'), disabled: noFile },
      SEP,
      { label: 'Toggle line comment', shortcut: 'Ctrl+/', action: () => runEd('editor.action.commentLine'), disabled: noFile || isLocked },
      { label: 'Toggle block comment', shortcut: 'Shift+Alt+A', action: () => runEd('editor.action.blockComment'), disabled: noFile || isLocked },
      SEP,
      { label: 'Duplicate line', shortcut: 'Shift+Alt+↓', action: () => runEd('editor.action.copyLinesDownAction'), disabled: noFile || isLocked },
      { label: 'Delete line', shortcut: 'Ctrl+Shift+K', action: () => runEd('editor.action.deleteLines'), disabled: noFile || isLocked },
      { label: 'Indent', shortcut: 'Ctrl+]', action: () => runEd('editor.action.indentLines'), disabled: noFile || isLocked },
      { label: 'Unindent', shortcut: 'Ctrl+[', action: () => runEd('editor.action.outdentLines'), disabled: noFile || isLocked },
      SEP,
      { label: 'Fold all', shortcut: 'Ctrl+K Ctrl+0', action: () => runEd('editor.foldAll'), disabled: noFile },
      { label: 'Unfold all', shortcut: 'Ctrl+K Ctrl+J', action: () => runEd('editor.unfoldAll'), disabled: noFile },
    ];
    const searchMenu: IdeMenuItem[] = [
      { label: 'Find...', shortcut: 'Ctrl+F', action: () => runEd('actions.find'), disabled: noFile },
      { label: isDev ? 'Find Next' : 'Find next', shortcut: 'F3', action: () => runEd('editor.action.nextMatchFindAction'), disabled: noFile },
      { label: isDev ? 'Find Previous' : 'Find previous', shortcut: 'Shift+F3', action: () => runEd('editor.action.previousMatchFindAction'), disabled: noFile },
      { label: 'Replace...', shortcut: 'Ctrl+H', action: () => runEd('editor.action.startFindReplaceAction'), disabled: noFile || isLocked },
      {
        label: isDev ? 'Find in Files...' : 'Find in files...',
        shortcut: '',
        action: () => {
          setBottomTab('search');
          setLogsCollapsed(false);
        },
      },
      SEP,
      { label: isDev ? 'Go to Line...' : 'Jump to line...', shortcut: 'Ctrl+G', action: () => runEd('editor.action.gotoLine'), disabled: noFile },
      { label: 'Goto matching brace', shortcut: 'Ctrl+Shift+\\', action: () => runEd('editor.action.jumpToBracket'), disabled: noFile },
    ];
    const viewMenu: IdeMenuItem[] = [
      { label: isDev ? 'Project / Class Browser' : 'Management', checked: leftPanelOpen, action: () => setLeftPanelOpen((v) => !v) },
      { label: isDev ? 'Compiler Output' : 'Logs & others', checked: !logsCollapsed, action: () => setLogsCollapsed((c) => !c) },
      SEP,
      { label: 'Word wrap', checked: wordWrapEnabled, action: () => setWordWrapEnabled((w) => !w) },
      { label: 'Zoom in', shortcut: 'Ctrl++', action: () => setEditorFontSize((z) => Math.min(24, z + 1)) },
      { label: 'Zoom out', shortcut: 'Ctrl+-', action: () => setEditorFontSize((z) => Math.max(11, z - 1)) },
      { label: 'Reset zoom', shortcut: 'Ctrl+0', action: () => setEditorFontSize(14) },
      SEP,
      { label: 'Full screen', checked: win.maximized, action: () => toggleMaximizeWindow(kind) },
    ];
    const projectMenu: IdeMenuItem[] = [
      na(isDev ? 'New Project...' : 'New project...'),
      na(isDev ? 'Add to Project...' : 'Add files...'),
      na(isDev ? 'Project Options...' : 'Properties...', 'Alt+P'),
    ];
    const buildMenu: IdeMenuItem[] = isDev
      ? [
          { label: 'Compile', shortcut: 'F9', action: () => void handleBuildOnly(kind), disabled: isBuilding },
          { label: 'Run', shortcut: 'F10', action: () => void handleBuildAndRun(kind), disabled: isBuilding },
          { label: 'Compile & Run', shortcut: 'F11', action: () => void handleBuildAndRun(kind), disabled: isBuilding },
          { label: 'Rebuild All', shortcut: 'F12', action: () => void handleBuildOnly(kind), disabled: isBuilding },
          SEP,
          { label: 'Syntax Check', shortcut: '', action: () => void handleBuildOnly(kind), disabled: isBuilding },
          { label: 'Next Compiler Error', shortcut: '', action: jumpFirstError },
          SEP,
          na('Parameters...'),
        ]
      : [
          { label: 'Build', shortcut: 'Ctrl+F9', action: () => void handleBuildOnly(kind), disabled: isBuilding },
          { label: 'Run', shortcut: 'Ctrl+F10', action: () => void handleBuildAndRun(kind), disabled: isBuilding },
          { label: 'Build and run', shortcut: 'F9', action: () => void handleBuildAndRun(kind), disabled: isBuilding },
          { label: 'Rebuild', shortcut: 'Ctrl+F11', action: () => void handleBuildOnly(kind), disabled: isBuilding },
          SEP,
          na('Abort'),
          { label: 'Jump to first error', shortcut: 'Alt+F1', action: jumpFirstError },
          SEP,
          na('Select target'),
        ];
    const helpMenu: IdeMenuItem[] = [{ label: isDev ? 'About Dev-C++' : 'About...', action: showAbout }];
    const completionItem: IdeMenuItem = { label: 'Code completion', checked: completionOn, action: () => setCompletionOn((v) => !v) };

    const menus: IdeMenu[] = isDev
      ? [
          {
            id: 'File',
            label: 'File',
            items: [
              {
                label: 'New',
                children: [
                  { label: 'Source File', shortcut: 'Ctrl+Shift+N', action: handleCreateUntitledFile, disabled: isLocked },
                  { label: 'Folder (Thư mục bài làm)', action: openNewFolderDialog, disabled: isLocked },
                  na('Project...'),
                  na('Class...'),
                ],
              },
              { label: 'Open...', shortcut: 'Ctrl+O', action: openOpenFileDialog },
              SEP,
              { label: 'Save Unit', shortcut: 'Ctrl+S', action: handleSaveActive, disabled: noFile || isLocked },
              { label: 'Save As...', action: () => activeFile && openSaveAsDialog(activeFile), disabled: noFile || isLocked },
              { label: 'Save All', shortcut: 'Ctrl+Shift+S', action: handleSaveAll, disabled: isLocked },
              SEP,
              { label: 'Close', shortcut: 'Ctrl+W', action: () => activeFileId && handleCloseTab(activeFileId), disabled: noFile },
              SEP,
              { label: 'Thu bài qua USB giám thị...', action: handleTriggerProctorUsb },
              SEP,
              { label: 'Exit', shortcut: 'Alt+F4', action: () => closeWindow(kind) },
            ],
          },
          { id: 'Edit', label: 'Edit', items: editMenu },
          { id: 'Search', label: 'Search', items: searchMenu },
          { id: 'View', label: 'View', items: viewMenu },
          { id: 'Project', label: 'Project', items: projectMenu },
          { id: 'Execute', label: 'Execute', items: buildMenu },
          {
            id: 'Tools',
            label: 'Tools',
            items: [
              na('Compiler Options...'),
              na('Environment Options...'),
              { label: 'Editor Options', children: [completionItem, { label: 'Word wrap', checked: wordWrapEnabled, action: () => setWordWrapEnabled((w) => !w) }] },
              na('Package Manager...'),
            ],
          },
          {
            id: 'AStyle',
            label: 'AStyle',
            items: [{ label: 'Format current file', shortcut: 'Ctrl+Shift+A', action: reformatAll, disabled: noFile || isLocked }, na('Format Options...')],
          },
          {
            id: 'Window',
            label: 'Window',
            items: [
              { label: 'Next', shortcut: 'Ctrl+Tab', action: () => cycleTab(1), disabled: openTabIds.length < 2 },
              { label: 'Previous', shortcut: 'Ctrl+Shift+Tab', action: () => cycleTab(-1), disabled: openTabIds.length < 2 },
              { label: 'Full screen', checked: win.maximized, action: () => toggleMaximizeWindow(kind) },
            ],
          },
          { id: 'Help', label: 'Help', items: helpMenu },
        ]
      : [
          {
            id: 'File',
            label: 'File',
            items: [
              {
                label: 'New',
                children: [
                  { label: 'Empty file', shortcut: 'Ctrl+Shift+N', action: handleCreateUntitledFile, disabled: isLocked },
                  { label: 'Folder (Thư mục bài làm)', action: openNewFolderDialog, disabled: isLocked },
                  na('Project...'),
                ],
              },
              { label: 'Open...', shortcut: 'Ctrl+O', action: openOpenFileDialog },
              SEP,
              { label: 'Save file', shortcut: 'Ctrl+S', action: handleSaveActive, disabled: noFile || isLocked },
              { label: 'Save file as...', action: () => activeFile && openSaveAsDialog(activeFile), disabled: noFile || isLocked },
              { label: 'Save all files', shortcut: 'Ctrl+Shift+S', action: handleSaveAll, disabled: isLocked },
              SEP,
              { label: 'Close file', shortcut: 'Ctrl+W', action: () => activeFileId && handleCloseTab(activeFileId), disabled: noFile },
              SEP,
              { label: 'Thu bài qua USB giám thị...', action: handleTriggerProctorUsb },
              SEP,
              { label: 'Quit', shortcut: 'Ctrl+Q', action: () => closeWindow(kind) },
            ],
          },
          { id: 'Edit', label: 'Edit', items: editMenu },
          { id: 'View', label: 'View', items: viewMenu },
          { id: 'Search', label: 'Search', items: searchMenu },
          { id: 'Project', label: 'Project', items: projectMenu },
          { id: 'Build', label: 'Build', items: buildMenu },
          { id: 'Debug', label: 'Debug', items: [na('Start / Continue', 'F8'), na('Stop debugger', 'Shift+F8'), na('Next line', 'F7'), na('Step into', 'Shift+F7'), na('Toggle breakpoint', 'F5')] },
          { id: 'Fortran', label: 'Fortran', items: [na('Không khả dụng trong phòng thi')] },
          { id: 'wxSmith', label: 'wxSmith', items: [na('Không khả dụng trong phòng thi')] },
          { id: 'Tools', label: 'Tools', items: [na('Configure tools...'), { label: 'Format current file', action: reformatAll, disabled: noFile || isLocked }] },
          { id: 'Plugins', label: 'Plugins', items: [na('Manage plugins...')] },
          { id: 'DoxyBlocks', label: 'DoxyBlocks', items: [na('Không khả dụng trong phòng thi')] },
          {
            id: 'Settings',
            label: 'Settings',
            items: [na('Environment...'), { label: 'Editor', children: [completionItem, { label: 'Word wrap', checked: wordWrapEnabled, action: () => setWordWrapEnabled((w) => !w) }] }, na('Compiler...'), na('Debugger...')],
          },
          { id: 'Help', label: 'Help', items: helpMenu },
        ];

    const renderMenuItems = (items: IdeMenuItem[]) =>
      items.map((item, idx) =>
        item.sep ? (
          <div key={`sep${idx}`} className="ide-menu-sep" role="separator" />
        ) : (
          <div key={`${item.label}${idx}`} className="ide-menu-row">
            <button
              type="button"
              disabled={item.disabled}
              className="ide-menu-item"
              onClick={() => {
                if (item.children) return;
                setActiveMenu(null);
                item.action?.();
              }}
            >
              <span className="ide-menu-check">{item.checked ? '✓' : ''}</span>
              <span>{item.label}</span>
              <span className="ide-menu-key">{item.shortcut}</span>
              <span className="ide-menu-arrow">{item.children ? '▶' : ''}</span>
            </button>
            {item.children && <div className="ide-submenu">{renderMenuItems(item.children)}</div>}
          </div>
        )
      );

    const tbBtn = (key: string, title: string, icon: React.ReactNode, onClick: () => void, disabled = false, on = false) => (
      <button key={key} type="button" className={`ide-tb-btn ${on ? 'is-on' : ''}`} title={title} aria-label={title} disabled={disabled} onClick={onClick}>
        {icon}
      </button>
    );
    const buildDisabled = isLocked || isBuilding;
    const gear = <Settings size={16} color="#d97706" />;
    const playIcon = <Play size={16} color="#16a34a" fill="#16a34a" />;

    const symbols = leftTab === 'symbols' && activeFile ? parseSymbols(activeFile.content) : [];
    const filteredSymbols = symbolFilter.trim()
      ? symbols.filter((sy) => sy.name.toLowerCase().includes(symbolFilter.trim().toLowerCase()))
      : symbols;
    const searchHits =
      bottomTab === 'search' && searchQuery.trim()
        ? files
            .filter((f) => !f.isUntitled || f.content)
            .flatMap((f) =>
              f.content
                .split(/\r?\n/)
                .map((text, i) => ({ f, line: i + 1, text }))
                .filter((r) => r.text.toLowerCase().includes(searchQuery.trim().toLowerCase()))
            )
            .slice(0, 400)
        : [];
    const errorCount = buildMessages.filter((m) => m.severity === 'error').length;

    return (
      <div
        key={kind}
        onMouseDown={() => focusWindow(kind)}
        className={`win-window ide-win ${isDev ? 'is-dev' : 'is-cb'} ${focusedApp === kind ? 'is-focused' : ''} ${win.maximized ? 'is-maximized' : ''}`}
        style={{ ...getWinStyle(win), background: '#f0f0f0' }}
      >
        {/* Title Bar (adapts automatically to Windows 11 vs macOS Traffic Lights!) */}
        <div
          onMouseDown={(e) => startDragWindow(kind, e)}
          onDoubleClick={() => toggleMaximizeWindow(kind)}
          className={`win-titlebar ${isDev ? 'is-devcpp' : 'is-cb'}`}
        >
          {osTheme === 'macos' && (
            <MacTrafficLights
              onClose={() => closeWindow(kind)}
              onMinimize={() => minimizeWindow(kind)}
              onMaximize={() => toggleMaximizeWindow(kind)}
            />
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: osTheme === 'macos' ? 1 : undefined, justifyContent: osTheme === 'macos' ? 'center' : 'flex-start' }}>
            {osTheme === 'macos' ? null : isDev ? (
              <span className="win-ide-badge-cpp" style={{ padding: '1px 5px', borderRadius: '3px', background: '#FFFFFF', color: '#1D4ED8', fontWeight: 800, fontSize: '10px', fontFamily: 'Consolas, monospace', flexShrink: 0 }}>
                C++
              </span>
            ) : (
              <span style={{ display: 'inline-grid', gridTemplateColumns: '6px 6px', gap: '1px', padding: '2px', background: '#FFFFFF', borderRadius: '2px', flexShrink: 0 }}>
                <span style={{ width: '6px', height: '6px', background: '#D93829' }} />
                <span style={{ width: '6px', height: '6px', background: '#2E9E44' }} />
                <span style={{ width: '6px', height: '6px', background: '#EAB308' }} />
                <span style={{ width: '6px', height: '6px', background: '#2563EB' }} />
              </span>
            )}
            <span style={{ fontWeight: 600, fontSize: '12px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {activeFile ? `${activeFile.name} [${activeFullPath}] - ` : ''}
              {ideName}
            </span>
            {isLocked && (
              <span style={{ background: '#DC2626', color: '#FFFFFF', padding: '1px 6px', borderRadius: '3px', fontSize: '10.5px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                <Lock size={10} /> ĐÃ KHÓA
              </span>
            )}
          </div>

          {osTheme === 'win11' ? (
            <WinCaptionButtons
              maximized={win.maximized}
              onSnapLeft={() => snapWindowHalf(kind, 'left')}
              onSnapRight={() => snapWindowHalf(kind, 'right')}
              onMinimize={() => minimizeWindow(kind)}
              onMaximize={() => toggleMaximizeWindow(kind)}
              onClose={() => closeWindow(kind)}
            />
          ) : (
            <div style={{ width: '52px', flexShrink: 0 }} />
          )}
        </div>

        {/* Menu bar */}
        <div className="ide-menubar" role="menubar">
          {menus.map((menu) => (
            <div key={menu.id} className="ide-menu-wrap">
              <button
                type="button"
                role="menuitem"
                className={`ide-menu-trigger ${activeMenu === `${kind}_${menu.id}` ? 'is-open' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  const id = `${kind}_${menu.id}`;
                  if (menuHoverOpenedRef.current) {
                    menuHoverOpenedRef.current = false;
                    setActiveMenu(id);
                    return;
                  }
                  setActiveMenu(activeMenu === id ? null : id);
                }}
                onMouseEnter={() => {
                  if (activeMenu && activeMenu.startsWith(`${kind}_`) && activeMenu !== `${kind}_${menu.id}`) {
                    menuHoverOpenedRef.current = true;
                    setActiveMenu(`${kind}_${menu.id}`);
                  }
                }}
              >
                {menu.label}
              </button>
              {activeMenu === `${kind}_${menu.id}` && <div className="ide-menu-dropdown">{renderMenuItems(menu.items)}</div>}
            </div>
          ))}
        </div>

        {/* Toolbars */}
        <div className="ide-toolbar">
          <span className="ide-tb-grip" aria-hidden />
          {tbBtn('new', isDev ? 'New source file (Ctrl+Shift+N)' : 'New file (Ctrl+Shift+N)', <FilePlus2 size={16} color="#2563eb" />, handleCreateUntitledFile, isLocked)}
          {tbBtn('open', 'Open (Ctrl+O)', <FolderOpen size={16} color="#d97706" />, openOpenFileDialog)}
          {tbBtn('save', 'Save (Ctrl+S)', <Save size={16} color="#0284c7" />, handleSaveActive, isLocked || !activeFile)}
          {tbBtn('saveall', isDev ? 'Save All (Ctrl+Shift+S)' : 'Save all files (Ctrl+Shift+S)', <SaveAll size={16} color="#0369a1" />, handleSaveAll, isLocked)}
          <span className="ide-tb-sep" />
          {tbBtn('undo', 'Undo (Ctrl+Z)', <Undo2 size={15} />, () => trigEd('undo'), isLocked || noFile)}
          {tbBtn('redo', 'Redo (Ctrl+Y)', <Redo2 size={15} />, () => trigEd('redo'), isLocked || noFile)}
          {tbBtn('cut', 'Cut (Ctrl+X)', <Scissors size={15} />, () => trigEd('editor.action.clipboardCutAction'), isLocked || noFile)}
          {tbBtn('copy', 'Copy (Ctrl+C)', <Copy size={15} />, () => trigEd('editor.action.clipboardCopyAction'), noFile)}
          {tbBtn('paste', 'Paste (Ctrl+V)', <ClipboardPaste size={15} />, () => trigEd('editor.action.clipboardPasteAction'), isLocked || noFile)}
          <span className="ide-tb-sep" />
          {tbBtn('find', 'Find (Ctrl+F)', <Search size={15} />, () => runEd('actions.find'), noFile)}
          {tbBtn('replace', 'Replace (Ctrl+H)', <Replace size={15} />, () => runEd('editor.action.startFindReplaceAction'), isLocked || noFile)}
          <span className="ide-tb-grip" aria-hidden />
          {tbBtn('build', isDev ? 'Compile (F9)' : 'Build (Ctrl+F9)', gear, () => void handleBuildOnly(kind), buildDisabled)}
          {tbBtn('run', isDev ? 'Run (F10)' : 'Run (Ctrl+F10)', playIcon, () => void handleBuildAndRun(kind), buildDisabled)}
          <button
            type="button"
            className="ide-tb-btn"
            style={{ width: 40 }}
            title={isDev ? 'Compile & Run (F11)' : 'Build and run (F9)'}
            aria-label={isDev ? 'Compile and run' : 'Build and run'}
            disabled={buildDisabled}
            onClick={() => void handleBuildAndRun(kind)}
          >
            <span className="ide-tb-duo">
              <Settings size={14} color="#d97706" />
              <Play size={14} color="#16a34a" fill="#16a34a" />
            </span>
          </button>
          {tbBtn('rebuild', isDev ? 'Rebuild all (F12)' : 'Rebuild (Ctrl+F11)', <RotateCw size={15} color="#d97706" />, () => void handleBuildOnly(kind), buildDisabled)}
          {tbBtn('abort', 'Abort', <Square size={13} color="#dc2626" fill="#dc2626" />, () => undefined, true)}
          <span className="ide-tb-sep" />
          {tbBtn('debug', 'Debug không khả dụng trong phòng thi', <Bug size={15} color="#7c3aed" />, () => undefined, true)}
          <span className="ide-tb-spacer" />
          {tbBtn('zout', 'Giảm cỡ chữ (Ctrl+-)', <ZoomOut size={15} />, () => setEditorFontSize((z) => Math.max(11, z - 1)))}
          <span className="ide-tb-label">{editorFontSize}px</span>
          {tbBtn('zin', 'Tăng cỡ chữ (Ctrl++)', <ZoomIn size={15} />, () => setEditorFontSize((z) => Math.min(24, z + 1)))}
          {tbBtn('wrap', 'Tự xuống dòng (Word wrap)', <WrapText size={15} />, () => setWordWrapEnabled((w) => !w), false, wordWrapEnabled)}
        </div>

        {/* Left Dock + Center Editor */}
        <div style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
          {/* Left Panel (Management / Project) */}
          {leftPanelOpen && (
          <div className="ide-side" style={{ width: '214px' }}>
            <div className="ide-pane-title">
              <span>{isDev ? 'Project / Classes' : 'Management'}</span>
              <div style={{ display: 'flex', gap: '4px' }}>
                <button type="button" disabled={isLocked} onClick={openNewFolderDialog} title="Tạo thư mục mới" style={{ background: 'transparent', border: 'none', cursor: 'default', padding: '1px' }}>
                  <FolderPlus size={13} color="#b45309" />
                </button>
                <button type="button" disabled={isLocked} onClick={() => openNewNamedFileDialog()} title="Tạo tệp đặt tên sẵn (.CPP / .INP)" style={{ background: 'transparent', border: 'none', cursor: 'default', padding: '1px' }}>
                  <FilePlus2 size={13} color="#2563eb" />
                </button>
              </div>
            </div>
            <div className="ide-side-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={leftTab === 'files'} className={`ide-side-tab ${leftTab === 'files' ? 'is-active' : ''}`} onClick={() => setLeftTab('files')}>
                {isDev ? 'Project' : 'Projects'}
              </button>
              <button type="button" role="tab" aria-selected={leftTab === 'symbols'} className={`ide-side-tab ${leftTab === 'symbols' ? 'is-active' : ''}`} onClick={() => setLeftTab('symbols')}>
                {isDev ? 'Classes' : 'Symbols'}
              </button>
            </div>

            {leftTab === 'symbols' && (
              <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', background: '#fff' }}>
                <input
                  className="ide-symbol-filter"
                  style={{ width: 'calc(100% - 8px)' }}
                  placeholder="Tìm ký hiệu…"
                  value={symbolFilter}
                  onChange={(e) => setSymbolFilter(e.target.value)}
                  aria-label="Lọc ký hiệu"
                />
                {!activeFile ? (
                  <div className="ide-sym-empty">Mở một tệp .CPP để xem danh sách hàm, struct và biến toàn cục.</div>
                ) : filteredSymbols.length === 0 ? (
                  <div className="ide-sym-empty">Không tìm thấy ký hiệu nào trong {activeFile.name}.</div>
                ) : (
                  (['function', 'struct', 'variable', 'macro'] as const).map((kindName) => {
                    const group = filteredSymbols.filter((sy) => sy.kind === kindName);
                    if (group.length === 0) return null;
                    const title = { function: 'Functions', struct: 'Structs / Types', variable: 'Global variables', macro: 'Macros' }[kindName];
                    const badge = { function: 'ƒ', struct: 'S', variable: 'V', macro: '#' }[kindName];
                    return (
                      <div key={kindName}>
                        <div className="ide-sym-group">{title}</div>
                        {group.map((sy) => (
                          <button key={`${sy.kind}${sy.name}${sy.line}`} type="button" className="ide-sym-row" title={sy.detail} onClick={() => goTo(activeFile.id, sy.line)}>
                            <span className={`ide-sym-kind k-${sy.kind}`}>{badge}</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sy.name}</span>
                            <span className="ide-sym-line">{sy.line}</span>
                          </button>
                        ))}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            <div style={{ flex: 1, overflowY: 'auto', padding: '6px 5px', fontSize: '12px', background: '#FFFFFF', display: leftTab === 'files' ? 'block' : 'none' }}>
              <div
                onClick={() => setSelectedFolder('')}
                className={`win-tree-row ${selectedFolder === '' ? 'is-active' : ''}`}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 700 }}>
                  <HardDrive size={13} color="#2563EB" />
                  <span>C:\ThiSinh\</span>
                </div>
              </div>

              {folders.length === 0 && savedDiskFiles.length === 0 && (
                <div style={{ padding: '14px 8px', color: '#64748B', fontSize: '11.5px', lineHeight: 1.5, textAlign: 'center' }}>
                  Máy thi đang trống.
                  <br />
                  Chuột phải hoặc bấm nút <strong>+</strong> để tạo thư mục &amp; tệp <strong>.CPP</strong> / <strong>.INP</strong>.
                </div>
              )}

              {folders.map((folder) => {
                const isExp = expandedFolders[folder] !== false;
                const folderFiles = savedDiskFiles.filter((f) => f.folder === folder);
                return (
                  <div key={folder} style={{ marginLeft: '10px' }}>
                    <div
                      onClick={() => {
                        setSelectedFolder(folder);
                        setExpandedFolders((prev) => ({ ...prev, [folder]: !isExp }));
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setContextMenu({ x: e.clientX, y: e.clientY, kind: 'folder', folderName: folder });
                      }}
                      className={`win-tree-row ${selectedFolder === folder ? 'is-active' : ''}`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0 }}>
                        {isExp ? <ChevronDown size={12} color="#475569" /> : <ChevronRight size={12} color="#475569" />}
                        {isExp ? <FolderOpen size={13} color="#D97706" /> : <Folder size={13} color="#D97706" />}
                        <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{folder}</span>
                      </div>
                      {!isLocked && (
                        <div className="win-tree-actions">
                          <button type="button" onClick={(e) => { e.stopPropagation(); openNewNamedFileDialog(folder); }} title="Thêm tệp vào thư mục" style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '1px' }}>
                            <FilePlus2 size={11} color="#2563EB" />
                          </button>
                          <button type="button" onClick={(e) => { e.stopPropagation(); openRenameFolderDialog(folder); }} title="Đổi tên thư mục" style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '1px' }}>
                            <Edit3 size={11} color="#475569" />
                          </button>
                          <button type="button" onClick={(e) => { e.stopPropagation(); handleDeleteFolder(folder); }} title="Xóa thư mục" style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '1px' }}>
                            <Trash2 size={11} color="#DC2626" />
                          </button>
                        </div>
                      )}
                    </div>
                    {isExp &&
                      folderFiles.map((file) => (
                        <FileTreeRow
                          key={file.id}
                          file={file}
                          isActive={activeFileId === file.id}
                          isLocked={isLocked}
                          indent={16}
                          onSelect={() => {
                            setOpenTabIds((prev) => (prev.includes(file.id) ? prev : [...prev, file.id]));
                            setActiveFileId(file.id);
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setContextMenu({ x: e.clientX, y: e.clientY, kind: 'file', file });
                          }}
                          onRename={() => openRenameFileDialog(file)}
                          onDelete={() => handleDeleteFile(file)}
                        />
                      ))}
                  </div>
                );
              })}

              {rootFiles.map((file) => (
                <FileTreeRow
                  key={file.id}
                  file={file}
                  isActive={activeFileId === file.id}
                  isLocked={isLocked}
                  indent={12}
                  onSelect={() => {
                    setOpenTabIds((prev) => (prev.includes(file.id) ? prev : [...prev, file.id]));
                    setActiveFileId(file.id);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setContextMenu({ x: e.clientX, y: e.clientY, kind: 'file', file });
                  }}
                  onRename={() => openRenameFileDialog(file)}
                  onDelete={() => handleDeleteFile(file)}
                />
              ))}
            </div>
          </div>
          )}

          {/* Center Editor */}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', background: '#FFFFFF' }}>
            <div className="win-tabbar">
              {openTabIds.map((id) => {
                const f = files.find((x) => x.id === id);
                if (!f) return null;
                const isAct = f.id === activeFileId;
                return (
                  <div key={f.id} onClick={() => setActiveFileId(f.id)} className={`win-editor-tab ${isAct ? 'is-active' : ''}`}>
                    <span>
                      {f.dirty ? '*' : ''}
                      {f.name}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCloseTab(f.id);
                      }}
                      title="Đóng tab (Ctrl+W)"
                      style={{ background: 'transparent', border: 'none', color: '#475569', cursor: 'pointer', padding: 0, fontSize: '13px', lineHeight: 1 }}
                    >
                      ×
                    </button>
                  </div>
                );
              })}
            </div>

            <div style={{ flex: 1, minHeight: 0, position: 'relative', background: '#FFFFFF' }}>
              {activeFile ? (
                <Editor
                  key={`${kind}_${activeFile.id}`}
                  height="100%"
                  language={getMonacoLanguage(activeFile.name)}
                  theme={monacoTheme}
                  value={activeFile.content}
                  onMount={makeEditorMount(kind, monacoTheme)}
                  onChange={(val) => {
                    if (isLocked) return;
                    const nextVal = val ?? '';
                    setFiles((prev) => prev.map((f) => (f.id === activeFile.id ? { ...f, content: nextVal, dirty: true } : f)));
                  }}
                  options={{
                    readOnly: isLocked,
                    fontFamily: 'Consolas, "Courier New", monospace',
                    fontSize: editorFontSize,
                    lineHeight: Math.round(editorFontSize * 1.45),
                    wordWrap: wordWrapEnabled ? 'on' : 'off',
                    minimap: { enabled: false },
                    quickSuggestions: completionOn ? { other: true, comments: false, strings: false } : false,
                    suggestOnTriggerCharacters: completionOn,
                    acceptSuggestionOnEnter: 'on',
                    suggest: { showWords: false, showSnippets: false },
                    wordBasedSuggestions: 'off',
                    snippetSuggestions: 'none',
                    parameterHints: { enabled: false },
                    hover: { enabled: 'off' },
                    lightbulb: { enabled: 'off' as any },
                    autoClosingBrackets: 'always',
                    autoClosingQuotes: 'always',
                    matchBrackets: 'always',
                    autoIndent: 'full',
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    tabSize: 4,
                    insertSpaces: true,
                    renderLineHighlight: 'line',
                    lineNumbersMinChars: 4,
                    folding: true,
                    showFoldingControls: 'mouseover',
                    glyphMargin: true,
                    bracketPairColorization: { enabled: false },
                    guides: { indentation: true, bracketPairs: false },
                    fontLigatures: false,
                    mouseWheelZoom: true,
                    smoothScrolling: false,
                  }}
                />
              ) : (
                <div style={{ width: '100%', height: '100%', background: '#FFFFFF', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', textAlign: 'center', color: '#1E293B' }}>
                  <div style={{ fontSize: '19px', fontWeight: 800, color: isDev ? '#1D4ED8' : '#1E3A8A', marginBottom: '6px' }}>
                    {ideName} — Start Here
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#475569', maxWidth: '430px', lineHeight: 1.6, marginBottom: '18px' }}>
                    Môi trường thi Olympic tích hợp hoàn toàn trong Sandbox (không template sẵn, không gợi ý AI).
                    <br />
                    Bấm <strong>Ctrl+Shift+N</strong> mở tệp trống mới, <strong>Ctrl+S</strong> lưu đúng tên bài vào <code style={{ background: '#F1F5F9', padding: '1px 5px', borderRadius: '3px' }}>C:\ThiSinh\</code>, và <strong>{isDev ? 'F11' : 'F9'}</strong> để biên dịch &amp; chạy thật.
                  </div>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button type="button" disabled={isLocked} onClick={openNewFolderDialog} className="win-btn-secondary">
                      1. Tạo Thư Mục Bài Làm
                    </button>
                    <button type="button" disabled={isLocked} onClick={handleCreateUntitledFile} className="win-btn-primary">
                      2. {isDev ? 'New Source File (Ctrl+Shift+N)' : 'Create a new empty file (Ctrl+Shift+N)'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Resizable Horizontal Splitter (Editor <-> Logs) */}
        {!logsCollapsed && (
          <div
            className="win-h-splitter"
            title="Kéo lên/xuống để chỉnh độ cao khung Logs"
            onMouseDown={(e) => {
              e.preventDefault();
              interactionRef.current = {
                type: 'logs-resize',
                startX: e.clientX,
                startY: e.clientY,
                origX: 0,
                origY: 0,
                origW: 0,
                origH: logsHeight,
              };
            }}
          />
        )}

        {/* Bottom dock: Logs & others (Code::Blocks) / Compiler tabs (Dev-C++) */}
        {(() => {
          const dockTabs: { id: BottomTabId; label: string; dot?: boolean }[] = isDev
            ? [
                { id: 'build_messages', label: 'Compiler', dot: errorCount > 0 },
                { id: 'resource', label: 'Resource' },
                { id: 'build_log', label: 'Compile Log' },
                { id: 'debugger', label: 'Debug' },
                { id: 'search', label: 'Find Results' },
                { id: 'console', label: 'Console' },
              ]
            : [
                { id: 'ide_log', label: 'Code::Blocks' },
                { id: 'search', label: 'Search results' },
                { id: 'build_log', label: 'Build log' },
                { id: 'build_messages', label: `Build messages${buildMessages.length ? ` (${buildMessages.length})` : ''}`, dot: errorCount > 0 },
                { id: 'debugger', label: 'Debugger' },
              ];
          const effTab: BottomTabId = dockTabs.some((tb) => tb.id === bottomTab) ? bottomTab : 'build_log';
          const tabStrip = (
            <div className={`ide-dock-tabs ${isDev ? 'is-bottom' : 'is-top'}`} role="tablist">
              {dockTabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={effTab === t.id && !logsCollapsed}
                  className={`ide-dock-tab ${effTab === t.id && !logsCollapsed ? 'is-active' : ''}`}
                  onClick={() => {
                    setBottomTab(t.id);
                    setLogsCollapsed(false);
                  }}
                >
                  {t.label}
                  {t.dot && <span className="ide-tab-dot" aria-label="có lỗi" />}
                </button>
              ))}
              {isDev && (
                <button type="button" className="ide-dock-tab" onClick={() => setLogsCollapsed((c) => !c)} title={logsCollapsed ? 'Mở khung kết quả' : 'Đóng khung kết quả'}>
                  {logsCollapsed ? 'Open' : 'Close'}
                </button>
              )}
              {!isDev && (
                <button type="button" className="ide-dock-title" style={{ background: 'transparent', border: 'none', cursor: 'default' }} onClick={() => setLogsCollapsed((c) => !c)} title={logsCollapsed ? 'Mở rộng Logs' : 'Thu gọn Logs'}>
                  Logs &amp; others {logsCollapsed ? '▲' : '▼'}
                </button>
              )}
            </div>
          );
          const body = !logsCollapsed && (
            <div className="ide-dock-body">
              {effTab === 'ide_log' && (
                <pre className="ide-log">
                  {[
                    'Code::Blocks Version 20.03 (rev 11983)',
                    'Running on Windows 10 (64-bit) — chế độ phòng thi Olympic',
                    'Compiler: GNU GCC Compiler (g++ -Wall -O2 -std=c++17)',
                    'Thư mục làm việc: C:\\ThiSinh\\',
                    ...ideLog,
                  ].join('\n')}
                </pre>
              )}
              {effTab === 'build_log' && (
                <pre className="ide-log">
                  {buildLogLines.length === 0 ? (
                    <span className="l-dim">{isDev ? 'Chưa biên dịch. Nhấn F9 để Compile, F11 để Compile & Run.' : 'Chưa build. Nhấn Ctrl+F9 để Build, F9 để Build and run.'}</span>
                  ) : (
                    buildLogLines.map((ln, i) => (
                      <div key={i} className={logLineClass(ln)}>
                        {ln}
                      </div>
                    ))
                  )}
                </pre>
              )}
              {effTab === 'build_messages' && (
                <div className="ide-table-wrap">
                  <table className="ide-table">
                    <thead>
                      <tr>
                        <th style={{ width: 130 }}>{isDev ? 'Unit' : 'File'}</th>
                        <th style={{ width: 56 }}>Line</th>
                        <th>Message</th>
                      </tr>
                    </thead>
                    <tbody>
                      {buildMessages.length === 0 ? (
                        <tr>
                          <td colSpan={3} style={{ fontFamily: 'inherit', color: '#6d6d6d' }}>
                            0 error(s), 0 warning(s).
                          </td>
                        </tr>
                      ) : (
                        buildMessages.map((m, i) => (
                          <tr
                            key={i}
                            className={`is-clickable sev-${m.severity}`}
                            onClick={() => {
                              const ed = editorRefs.current[kind];
                              if (m.line > 0 && ed) {
                                ed.revealLineInCenter(m.line);
                                ed.setPosition({ lineNumber: m.line, column: m.col || 1 });
                                ed.focus();
                              }
                            }}
                          >
                            <td>{m.file}</td>
                            <td style={{ fontWeight: 700 }}>{m.line || '-'}</td>
                            <td style={{ userSelect: 'text' }}>{m.message}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              )}
              {effTab === 'search' && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, minHeight: 0, overflow: 'hidden' }}>
                  <div className="ide-search-bar">
                    <span>{isDev ? 'Find in all open files:' : 'Search in open files:'}</span>
                    <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Nhập từ khóa…" aria-label="Tìm trong các tệp" />
                    <span style={{ color: '#6d6d6d' }}>{searchQuery.trim() ? `${searchHits.length} kết quả` : ''}</span>
                  </div>
                  <div className="ide-table-wrap">
                    <table className="ide-table">
                      <thead>
                        <tr>
                          <th style={{ width: 130 }}>File</th>
                          <th style={{ width: 56 }}>Line</th>
                          <th>Text</th>
                        </tr>
                      </thead>
                      <tbody>
                        {searchHits.map((r, i) => (
                          <tr key={i} className="is-clickable" onClick={() => goTo(r.f.id, r.line)}>
                            <td>{r.f.name}</td>
                            <td style={{ fontWeight: 700 }}>{r.line}</td>
                            <td>{r.text.trim().slice(0, 160)}</td>
                          </tr>
                        ))}
                        {searchQuery.trim() && searchHits.length === 0 && (
                          <tr>
                            <td colSpan={3} style={{ fontFamily: 'inherit', color: '#6d6d6d' }}>
                              Không tìm thấy “{searchQuery.trim()}”.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {effTab === 'debugger' && (
                <pre className="ide-log">
                  <span className="l-dim">{isDev ? 'Debug (gdb) không khả dụng trong phòng thi.' : 'Debugger (gdb) không được bật trong phòng thi. Hãy dùng cout/printf để kiểm tra giá trị.'}</span>
                </pre>
              )}
              {effTab === 'resource' && (
                <pre className="ide-log">
                  <span className="l-dim">Không có tệp tài nguyên (.rc) nào trong bài làm.</span>
                </pre>
              )}
              {effTab === 'console' && (
                <pre className="ide-log">
                  <span className="l-dim">Chạy chương trình bằng Execute → Run (F10) hoặc Compile &amp; Run (F11). Cửa sổ console sẽ mở riêng để nhập/xuất dữ liệu.</span>
                </pre>
              )}
            </div>
          );
          return (
            <div className="ide-dock" style={{ height: logsCollapsed ? 'auto' : `${logsHeight}px` }}>
              {!isDev && tabStrip}
              {body}
              {isDev && tabStrip}
            </div>
          );
        })()}

        {/* Status Bar */}
        <div className="ide-status">
          {isDev ? (
            <>
              <div className="ide-status-cell" style={{ minWidth: 330 }}>
                Line: {cursorPos.line}&nbsp;&nbsp;Col: {cursorPos.col}&nbsp;&nbsp;Sel: {editorStats.sel}&nbsp;&nbsp;Lines: {editorStats.lines}&nbsp;&nbsp;Length: {editorStats.length}
              </div>
              <div className={`ide-status-cell ${isLocked ? 'is-lock' : ''}`}>{isLocked ? 'ĐÃ KHÓA' : 'Insert'}</div>
              <div className="ide-status-cell ide-status-grow">{isBuilding ? 'Compiling…' : 'Done parsing in 0.016 seconds'}</div>
            </>
          ) : (
            <>
              <div className="ide-status-cell ide-status-grow">{activeFullPath || 'C:\\ThiSinh\\'}</div>
              <div className="ide-status-cell">C/C++</div>
              <div className="ide-status-cell">WINDOWS-1252</div>
              <div className="ide-status-cell">
                Line {cursorPos.line}, Col {cursorPos.col}, Pos {editorStats.pos}
              </div>
              <div className={`ide-status-cell ${isLocked ? 'is-lock' : ''}`}>{isLocked ? 'ĐÃ KHÓA' : 'Insert'}</div>
              <div className="ide-status-cell">{isLocked ? 'Read only' : 'Read/Write'}</div>
              <div className="ide-status-cell">default</div>
            </>
          )}
        </div>

        {/* 3-edge Resize Handles */}
        {!win.maximized && (
          <>
            <div className="win-resize-r" onMouseDown={(e) => startResizeWindow(kind, 'resize-r', e)} />
            <div className="win-resize-b" onMouseDown={(e) => startResizeWindow(kind, 'resize-b', e)} />
            <div className="win-resize-br" onMouseDown={(e) => startResizeWindow(kind, 'resize-br', e)} />
          </>
        )}
      </div>
    );
  };

  const activeAppDisplayName =
    focusedApp === 'codeblocks'
      ? 'Code::Blocks'
      : focusedApp === 'devcpp'
        ? 'Dev-C++'
        : focusedApp === 'exam'
          ? 'Preview (Đề Thi)'
          : 'Finder';

  // Shared Exam Statement body used by both Desktop Exam Window and Mobile "Đề thi" tab
  const renderExamStatementBody = () => {
    const hasCombinedDoc = Boolean(contest.pdfUrl || contest.statementPdf || contest.statementHtml);
    const showingCombinedDoc =
      hasCombinedDoc && (!selectedStatementProbId || selectedStatementProbId === '__COMBINED__');
    const activeProb = showingCombinedDoc
      ? null
      : effectiveProblems.find((p) => p.id === selectedStatementProbId) || effectiveProblems[0] || null;
    const showTabBar = effectiveProblems.length > 0;
    const readyMap = new Map(expectedFileChecklist.map((item) => [item.id, item.ready]));

    return (
      <div className="win-exam-body-shell">
        {showTabBar && (
          <div className="win-exam-header-tabs" role="tablist" aria-label="Danh sách bài thi">
            {hasCombinedDoc && (
              <button
                type="button"
                role="tab"
                aria-selected={showingCombinedDoc}
                onClick={() => setSelectedStatementProbId('__COMBINED__')}
                className={`win-exam-tab ${showingCombinedDoc ? 'is-active' : ''}`}
              >
                <FileText size={13} />
                <span>Đề gốc PDF</span>
              </button>
            )}
            {effectiveProblems.map((p, idx) => {
              const isSel = !showingCombinedDoc && activeProb?.id === p.id;
              const isReady = readyMap.get(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={isSel}
                  onClick={() => setSelectedStatementProbId(p.id)}
                  className={`win-exam-tab ${isSel ? 'is-active' : ''}`}
                  title={isReady ? `Đã tạo ${getExpectedFileName(p)} trong C:\\ThiSinh\\` : `Chưa tạo ${getExpectedFileName(p)}`}
                >
                  <span>Câu {idx + 1}:</span>
                  <span className="win-exam-tab-file">{getExpectedFileName(p)}</span>
                  {isReady && (
                    <span className="win-exam-tab-ready" aria-label="Đã tạo tệp">
                      <CheckCircle2 size={12} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {showingCombinedDoc ? (
          <div style={{ flex: 1, minHeight: 0, overflow: 'auto', background: 'var(--sb-bg)' }}>
            <StatementViewer
              key={`contest_stmt_${contest.id}_${statementReloadKey}`}
              url={resolveApiUrl(contest.pdfUrl || contest.statementPdf)}
              statementPdf={contest.statementPdf ? resolveApiUrl(contest.statementPdf) : undefined}
              serverUrl={serverUrl}
              fileName={contest.pdfFileName || `${contest.title}.pdf`}
              title={contest.title}
              height="100%"
              fallbackHtml={cleanStatementText(contest.statementHtml)}
            />
          </div>
        ) : activeProb ? (
          <div style={{ flex: 1, minHeight: 0, overflow: 'hidden' }}>
            <ProblemStatementReader
              key={`prob_reader_${activeProb.id}_${statementReloadKey}`}
              title={activeProb.title}
              code={getExpectedFileName(activeProb)}
              description={
                Array.isArray(activeProb.samples) && activeProb.samples.length > 0
                  ? stripExamplesSection(activeProb.description || activeProb.statement || '')
                  : activeProb.description || activeProb.statement || ''
              }
              inputFormat={activeProb.inputDescription}
              outputFormat={activeProb.outputDescription}
              constraints={activeProb.constraints}
              samples={activeProb.samples?.map((s) => ({
                input: s.input,
                output: s.output,
                explanation: s.explanation,
              }))}
              timeLimitMs={activeProb.timeLimit >= 100 ? activeProb.timeLimit : activeProb.timeLimit * 1000}
              memoryLimitMb={activeProb.memoryLimit}
              documentUrl={
                activeProb.pdfUrl || activeProb.statementPdf
                  ? resolveApiUrl(activeProb.pdfUrl || activeProb.statementPdf)
                  : undefined
              }
              documentFileName={activeProb.pdfFileName || `${activeProb.code}.pdf`}
              serverUrl={serverUrl}
              fallbackHtml={cleanStatementText(activeProb.statementHtml || activeProb.description)}
              viewerHeight="100%"
            />
          </div>
        ) : (
          <div className="win-problem-sheet">
            <strong>Đề thi không đính kèm tệp PDF/Word trên hệ thống.</strong>
            <p>Danh sách bài thi cần tạo tệp mã nguồn:</p>
            <ul>
              {effectiveProblems.map((p, idx) => (
                <li key={p.id}>
                  Câu {idx + 1}: <strong style={{ fontFamily: 'var(--font-mono, monospace)' }}>{getExpectedFileName(p)}</strong> — {p.title} ({p.points} điểm)
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  };

  return createPortal(
    <div
      className="win-olympic-sandbox"
      data-os={osTheme}
      data-sandbox-theme={sandboxTheme}
      onClick={() => {
        if (activeMenu) setActiveMenu(null);
        if (startMenuOpen) setStartMenuOpen(false);
        if (contextMenu) setContextMenu(null);
      }}
    >
      {isMobile ? (
        <div className="olympic-mobile-shell">
          <header className="olympic-mobile-topbar">
            <div className="olympic-mobile-title" title={contest.title}>
              {contest.title}
            </div>
            <div className="olympic-mobile-actions">
              <button
                type="button"
                className="olympic-copy-btn"
                onClick={() => setSandboxTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                title={sandboxTheme === 'dark' ? 'Chuyển giao diện sáng' : 'Chuyển giao diện tối'}
                aria-label="Đổi giao diện sáng tối"
              >
                {sandboxTheme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              </button>
              <div className={`olympic-mobile-timer ${remainingSeconds !== null && remainingSeconds < 300 ? 'is-urgent' : ''}`}>
                <Timer size={12} />
                <span>{formatTimer(remainingSeconds)}</span>
              </div>
              <button type="button" onClick={handleTriggerProctorUsb} className="olympic-mobile-usb-pill">
                <Usb size={12} />
                <span>USB Thu Bài</span>
              </button>
            </div>
          </header>

          <nav className="olympic-mobile-tabbar" aria-label="Điều hướng phòng thi">
            {(
              [
                { id: 'exam', label: 'Đề thi', icon: <BookOpen size={14} /> },
                { id: 'ide', label: 'Code', icon: <FileCode2 size={14} /> },
                { id: 'files', label: 'Files', icon: <FolderOpen size={14} /> },
                { id: 'usb', label: 'Nộp USB', icon: <Usb size={14} /> },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMobileTab(t.id)}
                className={`olympic-mobile-tab ${mobileTab === t.id ? 'is-active' : ''}`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            ))}
          </nav>

          <div className="olympic-mobile-body">
            {mobileTab === 'exam' && renderExamStatementBody()}

            {mobileTab === 'ide' && (
              <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', padding: '6px 10px', background: 'var(--sb-surface)', borderBottom: '1px solid var(--sb-border)', flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '12px', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '52vw' }}>
                    {activeFile ? `${activeFile.dirty ? '*' : ''}${activeFile.name}` : 'Chưa mở tệp'}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button type="button" disabled={isLocked} onClick={() => openNewNamedFileDialog()} className="olympic-btn-secondary" style={{ padding: '5px 8px', fontSize: '12px' }}>
                      <FilePlus2 size={13} /> Mới
                    </button>
                    <button type="button" disabled={isLocked || !activeFile} onClick={handleSaveActive} className="olympic-btn-secondary" style={{ padding: '5px 8px', fontSize: '12px' }}>
                      <Save size={13} /> Lưu
                    </button>
                    <button type="button" disabled={isLocked || isBuilding || !activeFile} onClick={() => void handleBuildAndRun('codeblocks')} className="olympic-btn-primary" style={{ padding: '5px 10px', fontSize: '12px' }}>
                      <Play size={13} /> Chạy
                    </button>
                  </div>
                </div>
                <div style={{ flex: 1, minHeight: '260px', position: 'relative' }}>
                  {activeFile ? (
                    <Editor
                      key={`mobile_${activeFile.id}`}
                      height="100%"
                      language={getMonacoLanguage(activeFile.name)}
                      theme={sandboxTheme === 'dark' ? 'vs-dark' : 'light'}
                      value={activeFile.content}
                      onChange={(val) => {
                        if (isLocked) return;
                        const nextVal = val ?? '';
                        setFiles((prev) => prev.map((f) => (f.id === activeFile.id ? { ...f, content: nextVal, dirty: true } : f)));
                      }}
                      options={{
                        readOnly: isLocked,
                        fontSize: 13,
                        minimap: { enabled: false },
                        wordWrap: 'on',
                        scrollBeyondLastLine: false,
                        automaticLayout: true,
                      }}
                    />
                  ) : (
                    <div className="olympic-mobile-panel">
                      <div className="olympic-mobile-card" style={{ textAlign: 'center', color: 'var(--sb-muted)' }}>
                        <p style={{ margin: '0 0 10px' }}>Chưa có tệp mã nguồn nào đang mở.</p>
                        <button type="button" disabled={isLocked} onClick={() => openNewNamedFileDialog()} className="olympic-btn-primary">
                          <FilePlus2 size={14} /> Tạo tệp .CPP mới
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                <div style={{ maxHeight: '130px', overflow: 'auto', borderTop: '1px solid var(--sb-border)', background: 'var(--sb-surface)', padding: '6px 10px', fontFamily: 'var(--font-mono, monospace)', fontSize: '11.5px' }}>
                  {buildLogLines.slice(-4).map((line, i) => (
                    <div key={i} style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{line}</div>
                  ))}
                </div>
              </div>
            )}

            {mobileTab === 'files' && (
              <div className="olympic-mobile-panel">
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button type="button" disabled={isLocked} onClick={() => openNewNamedFileDialog()} className="olympic-btn-primary">
                    <FilePlus2 size={14} /> Tạo tệp .CPP / .INP
                  </button>
                  <button type="button" disabled={isLocked} onClick={openNewFolderDialog} className="olympic-btn-secondary">
                    <FolderPlus size={14} /> Tạo thư mục
                  </button>
                </div>

                {savedDiskFiles.length === 0 ? (
                  <div className="olympic-mobile-card" style={{ color: 'var(--sb-muted)', fontSize: '13px' }}>
                    Thư mục C:\ThiSinh\ hiện đang trống. Bấm "Tạo tệp .CPP / .INP" để bắt đầu làm bài.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {savedDiskFiles.map((f) => (
                      <div key={f.id} className={`olympic-mobile-file-row ${activeFileId === f.id ? 'is-active' : ''}`}>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenTabIds((prev) => (prev.includes(f.id) ? prev : [...prev, f.id]));
                            setActiveFileId(f.id);
                            setMobileTab('ide');
                          }}
                          style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: '8px', background: 'transparent', border: 'none', color: 'inherit', textAlign: 'left', padding: 0, cursor: 'pointer' }}
                        >
                          <FileCode2 size={16} color="#4f46e5" />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: '13px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {f.folder ? `${f.folder}\\` : ''}{f.name}
                            </div>
                            <div style={{ fontSize: '11.5px', color: 'var(--sb-muted)' }}>
                              {f.content.length} ký tự{f.dirty ? ' • Chưa lưu' : ''}
                            </div>
                          </div>
                        </button>
                        {!isLocked && (
                          <button
                            type="button"
                            onClick={() => handleDeleteFile(f)}
                            className="olympic-btn-secondary"
                            style={{ padding: '5px 8px', color: '#dc2626' }}
                            title="Xóa tệp"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {mobileTab === 'usb' && (
              <div className="olympic-mobile-panel">
                <div className="olympic-mobile-card">
                  <h4 style={{ margin: '0 0 8px', fontSize: '14px', fontWeight: 700 }}>Danh sách tệp cần nộp</h4>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {expectedFileChecklist.map((item) => (
                      <span
                        key={item.id}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '4px 9px',
                          borderRadius: '6px',
                          fontFamily: 'var(--font-mono, monospace)',
                          fontSize: '12px',
                          fontWeight: 600,
                          background: item.ready ? 'var(--sb-ready-bg)' : 'var(--sb-surface-2)',
                          border: `1px solid ${item.ready ? 'var(--sb-ready-border)' : 'var(--sb-border)'}`,
                          color: item.ready ? 'var(--sb-ready-text)' : 'var(--sb-muted)',
                        }}
                      >
                        {item.ready && <CheckCircle2 size={12} />}
                        {item.expected}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="olympic-mobile-card" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontSize: '13px', color: 'var(--sb-muted)' }}>
                    Thí sinh: <strong style={{ color: 'var(--sb-text)' }}>{studentLabel}</strong> • {savedDiskFiles.length} tệp đã lưu trong C:\ThiSinh\
                  </div>
                  <button type="button" onClick={handleTriggerProctorUsb} className="olympic-btn-primary" style={{ justifyContent: 'center' }}>
                    <Usb size={15} /> Cắm USB Thu Bài &amp; Nộp
                  </button>
                  <button type="button" onClick={requestLeaveTemporarily} className="olympic-btn-danger" style={{ justifyContent: 'center' }}>
                    <LogOut size={15} /> Tạm Rời Máy Thi
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
      <>
      {/* ════════════════════════════════════════════════════════════════
          MACOS TOP MENU BAR (shown only when osTheme === 'macos')
         ════════════════════════════════════════════════════════════════ */}
      {osTheme === 'macos' && (
        <div className="macos-menubar win-dark-chrome">
          <div className="macos-menubar-left">
            <button
              type="button"
              className="macos-menu-pill is-app-name"
              onClick={(e) => {
                e.stopPropagation();
                setStartMenuOpen((prev) => !prev);
              }}
              title="Menu hệ thống macOS"
              aria-label="Menu hệ thống macOS"
            >
              <Apple size={14} fill="currentColor" aria-hidden />
            </button>
            <span className="macos-menu-pill is-app-name">{activeAppDisplayName}</span>
            <button type="button" className="macos-menu-pill" onClick={handleCreateUntitledFile}>File</button>
            <button type="button" className="macos-menu-pill" onClick={handleSnapSplit}>Window</button>
            <button type="button" className="macos-menu-pill" onClick={handleShowDesktop}>Desktop</button>
            <button type="button" className="macos-menu-pill" onClick={requestLeaveTemporarily}>Tạm rời</button>
          </div>

          <div className="macos-menubar-right">
            <div className="os-switcher-pill">
              <button type="button" onClick={() => switchOsTheme('win11')} className="os-switcher-btn">Win 11</button>
              <button type="button" onClick={() => switchOsTheme('macos')} className="os-switcher-btn is-active">macOS</button>
            </div>
            <div
              className={`win-timer-chip ${remainingSeconds !== null && remainingSeconds < 300 ? 'is-urgent' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '1px 8px', borderRadius: '4px', background: remainingSeconds !== null && remainingSeconds < 300 ? '#991B1B' : 'rgba(0,0,0,0.35)', fontFamily: 'Consolas, monospace', fontWeight: 700, fontSize: '12px' }}
            >
              <Timer size={12} /> <span>{formatTimer(remainingSeconds)}</span>
            </div>
            <button
              type="button"
              onClick={handleTriggerProctorUsb}
              style={{ padding: '2px 9px', borderRadius: '4px', background: '#DC2626', border: 'none', fontSize: '11px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              <Usb size={12} /> <span>USB Thu Bài</span>
            </button>
            <Wifi size={13} />
            <span style={{ fontWeight: 600, fontSize: '11.5px' }}>{clockText}</span>
          </div>
        </div>
      )}
      {/* ════════════════════════════════════════════════════════════════
          WINDOWS 11 SELF-CONTAINED EXAM ROOM DESKTOP
         ════════════════════════════════════════════════════════════════ */}
      <div
        ref={desktopRef}
        className="win-desktop-surface"
        onClick={() => setSelectedDesktopIcon(null)}
        onContextMenu={(e) => {
          if (e.target !== e.currentTarget) return;
          e.preventDefault();
          setContextMenu({ x: e.clientX, y: e.clientY, kind: 'desktop' });
        }}
      >
        {/* Subtle Windows Exam PC Watermark */}
        <div style={{ position: 'absolute', right: '16px', bottom: '12px', textAlign: 'right', color: 'rgba(255,255,255,0.52)', fontSize: '11.5px', lineHeight: 1.45, pointerEvents: 'none' }}>
          <div style={{ fontWeight: 600 }}>Windows Exam Sandbox — Phòng Thi HSG / Olympic</div>
          <div>
            Thí sinh: {studentLabel} • {contest.title}
          </div>
        </div>

        {/* Desktop Icons */}
        <div className="win-desktop-icons">
          {[
            { id: 'icon-explorer', label: 'This PC\n(C:\\ThiSinh)', icon: <Monitor size={28} color="#60A5FA" />, onOpen: () => focusWindow('explorer') },
            {
              id: 'icon-cb',
              label: 'Code::Blocks\n20.03',
              icon: (
                <span style={{ display: 'inline-grid', gridTemplateColumns: '12px 12px', gap: '2px', padding: '3px', background: '#FFFFFF', borderRadius: '3px', boxShadow: '0 2px 6px rgba(0,0,0,0.4)' }}>
                  <span style={{ width: '12px', height: '12px', background: '#D93829' }} />
                  <span style={{ width: '12px', height: '12px', background: '#2E9E44' }} />
                  <span style={{ width: '12px', height: '12px', background: '#EAB308' }} />
                  <span style={{ width: '12px', height: '12px', background: '#2563EB' }} />
                </span>
              ),
              onOpen: () => focusWindow('codeblocks'),
            },
            {
              id: 'icon-devcpp',
              label: 'Dev-C++\n6.3',
              icon: (
                <span style={{ width: '32px', height: '32px', borderRadius: '6px', background: 'linear-gradient(135deg, #2563EB 0%, #1E40AF 100%)', border: '2px solid #93C5FD', color: '#FFFFFF', fontWeight: 800, fontSize: '12px', fontFamily: 'Consolas, monospace', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 6px rgba(0,0,0,0.4)' }}>
                  C++
                </span>
              ),
              onOpen: () => focusWindow('devcpp'),
            },
            { id: 'icon-exam', label: 'De_Thi\n(PDF / Word)', icon: <FileText size={28} color="#F87171" />, onOpen: () => focusWindow('exam') },
            { id: 'icon-usb', label: 'USB Giám Thị\n(Nộp Bài)', icon: <Usb size={28} color="#C084FC" />, onOpen: handleTriggerProctorUsb },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              className={`win-desktop-icon ${selectedDesktopIcon === item.id ? 'is-selected' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedDesktopIcon(item.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                item.onOpen();
              }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {/* Drag-to-edge Snap Assist Ghost Preview */}
        {snapPreview && (
          <div
            style={{
              position: 'absolute',
              top: 6,
              left: snapPreview === 'right' ? 'calc(50% + 3px)' : 6,
              width: snapPreview === 'top' ? 'calc(100% - 12px)' : 'calc(50% - 9px)',
              height: osTheme === 'macos' ? 'calc(100% - 96px)' : 'calc(100% - 12px)',
              borderRadius: '10px',
              background: 'rgba(59, 130, 246, 0.16)',
              border: '2px dashed rgba(96, 165, 250, 0.78)',
              boxShadow: '0 0 24px rgba(59, 130, 246, 0.25)',
              pointerEvents: 'none',
              zIndex: 9998,
              transition: 'all 120ms ease-out',
            }}
          />
        )}

        {/* ── WINDOW 1: ĐỀ THI CHÍNH THỨC (PDF / WORD + FILENAME CHECKLIST) ── */}
        {windows.exam.open && !windows.exam.minimized && (
          <div
            onMouseDown={() => focusWindow('exam')}
            className={`win-window ${focusedApp === 'exam' ? 'is-focused' : ''} ${windows.exam.maximized ? 'is-maximized' : ''}`}
            style={getWinStyle(windows.exam)}
          >
            <div onMouseDown={(e) => startDragWindow('exam', e)} onDoubleClick={() => toggleMaximizeWindow('exam')} className="win-titlebar is-light">
              {osTheme === 'macos' && (
                <MacTrafficLights
                  onClose={() => closeWindow('exam')}
                  onMinimize={() => minimizeWindow('exam')}
                  onMaximize={() => toggleMaximizeWindow('exam')}
                />
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 600, overflow: 'hidden', flex: osTheme === 'macos' ? 1 : undefined, justifyContent: osTheme === 'macos' ? 'center' : 'flex-start' }}>
                <BookOpen size={14} color="#DC2626" />
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {osTheme === 'macos' ? `Preview — ${contest.title}` : `Đề Thi Chính Thức — ${contest.title}`}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: osTheme === 'macos' ? 0 : 'auto', marginRight: '6px', flexShrink: 0 }} onMouseDown={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => setSandboxTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                  className="win-tool-btn"
                  style={{ height: '22px', fontSize: '11px', padding: '1px 6px', flexShrink: 0, whiteSpace: 'nowrap' }}
                  title={sandboxTheme === 'dark' ? 'Chuyển sang Light Classroom' : 'Chuyển sang Dark Crisp'}
                >
                  {sandboxTheme === 'dark' ? <Sun size={12} /> : <Moon size={12} />}
                </button>
                <button
                  type="button"
                  onClick={() => setStatementReloadKey((k) => k + 1)}
                  className="win-tool-btn"
                  style={{ height: '22px', fontSize: '11px', padding: '1px 7px', flexShrink: 0, whiteSpace: 'nowrap' }}
                  title="Tải lại tệp đề thi"
                >
                  <RotateCw size={11} /> Tải lại đề
                </button>
              </div>
              {osTheme === 'win11' ? (
                <WinCaptionButtons
                  light
                  maximized={windows.exam.maximized}
                  onSnapLeft={() => snapWindowHalf('exam', 'left')}
                  onSnapRight={() => snapWindowHalf('exam', 'right')}
                  onMinimize={() => minimizeWindow('exam')}
                  onMaximize={() => toggleMaximizeWindow('exam')}
                  onClose={() => closeWindow('exam')}
                />
              ) : (
                <div style={{ width: '12px', flexShrink: 0 }} />
              )}
            </div>

            <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              {renderExamStatementBody()}
            </div>

            {!windows.exam.maximized && (
              <>
                <div className="win-resize-r" onMouseDown={(e) => startResizeWindow('exam', 'resize-r', e)} />
                <div className="win-resize-b" onMouseDown={(e) => startResizeWindow('exam', 'resize-b', e)} />
                <div className="win-resize-br" onMouseDown={(e) => startResizeWindow('exam', 'resize-br', e)} />
              </>
            )}
          </div>
        )}

        {/* ── WINDOW 2: WINDOWS 11 MINIMAL FILE EXPLORER ── */}
        {windows.explorer.open && !windows.explorer.minimized && (
          <div
            onMouseDown={() => focusWindow('explorer')}
            className={`win-window ${focusedApp === 'explorer' ? 'is-focused' : ''} ${windows.explorer.maximized ? 'is-maximized' : ''}`}
            style={getWinStyle(windows.explorer)}
          >
            <div onMouseDown={(e) => startDragWindow('explorer', e)} onDoubleClick={() => toggleMaximizeWindow('explorer')} className="win-titlebar is-light">
              {osTheme === 'macos' && (
                <MacTrafficLights
                  onClose={() => closeWindow('explorer')}
                  onMinimize={() => minimizeWindow('explorer')}
                  onMaximize={() => toggleMaximizeWindow('explorer')}
                />
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', fontWeight: 600, flex: osTheme === 'macos' ? 1 : undefined, justifyContent: osTheme === 'macos' ? 'center' : 'flex-start' }}>
                <FolderOpen size={15} color="#D97706" />
                <span>
                  {osTheme === 'macos'
                    ? `Finder — Macintosh HD / ThiSinh${explorerFolder ? ` / ${explorerFolder}` : ''}`
                    : `File Explorer — C:\\ThiSinh\\${explorerFolder ? `${explorerFolder}\\` : ''}`}
                </span>
              </div>
              {osTheme === 'win11' ? (
                <WinCaptionButtons
                  light
                  maximized={windows.explorer.maximized}
                  onSnapLeft={() => snapWindowHalf('explorer', 'left')}
                  onSnapRight={() => snapWindowHalf('explorer', 'right')}
                  onMinimize={() => minimizeWindow('explorer')}
                  onMaximize={() => toggleMaximizeWindow('explorer')}
                  onClose={() => closeWindow('explorer')}
                />
              ) : (
                <div style={{ width: '52px', flexShrink: 0 }} />
              )}
            </div>

            <div style={{ padding: '8px 12px', background: '#FFFFFF', borderBottom: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button type="button" disabled={!explorerFolder} onClick={() => setExplorerFolder('')} className="win-btn-secondary" style={{ padding: '4px 10px' }}>
                ↑ Lên
              </button>
              <div style={{ flex: 1, padding: '5px 10px', borderRadius: '6px', background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: '12px', color: '#334155', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <span style={{ color: '#64748B' }}>This PC › Local Disk (C:) ›</span>
                <strong style={{ color: '#0F172A' }}>ThiSinh</strong>
                {explorerFolder && (
                  <>
                    <span style={{ color: '#64748B' }}>›</span>
                    <strong style={{ color: '#2563EB' }}>{explorerFolder}</strong>
                  </>
                )}
              </div>
              <button type="button" disabled={isLocked} onClick={openNewFolderDialog} className="win-btn-secondary" style={{ padding: '5px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <FolderPlus size={13} color="#D97706" /> New Folder
              </button>
              <button type="button" disabled={isLocked} onClick={() => openNewNamedFileDialog(explorerFolder)} className="win-btn-primary" style={{ padding: '5px 10px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <FilePlus2 size={13} color="#FFFFFF" /> New File
              </button>
            </div>

            <div style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
              <div style={{ width: '185px', flexShrink: 0, background: '#F8FAFC', borderRight: '1px solid #E2E8F0', padding: '8px 6px', display: 'flex', flexDirection: 'column', gap: '2px', fontSize: '12px' }}>
                <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#64748B', padding: '4px 8px' }}>QUICK ACCESS</div>
                <button type="button" onClick={() => setExplorerFolder('')} className={`win-tree-row ${explorerFolder === '' ? 'is-active' : ''}`} style={{ border: 'none', width: '100%' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '7px' }}><HardDrive size={14} color="#2563EB" /> C:\ThiSinh\</span>
                </button>
                {folders.map((fld) => (
                  <button
                    key={fld}
                    type="button"
                    onClick={() => setExplorerFolder(fld)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setContextMenu({ x: e.clientX, y: e.clientY, kind: 'folder', folderName: fld });
                    }}
                    className={`win-tree-row ${explorerFolder === fld ? 'is-active' : ''}`}
                    style={{ border: 'none', width: '100%', paddingLeft: '18px' }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '7px', overflow: 'hidden' }}>
                      <Folder size={13} color="#D97706" />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fld}</span>
                    </span>
                  </button>
                ))}
                <div style={{ height: '1px', background: '#E2E8F0', margin: '6px 4px' }} />
                <button type="button" onClick={handleTriggerProctorUsb} className="win-tree-row" style={{ border: 'none', width: '100%', color: '#1D4ED8', fontWeight: 700 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '7px' }}><Usb size={14} color="#2563EB" /> USB Giám Thị (E:)</span>
                </button>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', padding: '10px', background: '#FFFFFF' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', color: '#0F172A' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #E2E8F0', color: '#64748B', textAlign: 'left' }}>
                      <th style={{ padding: '5px 8px' }}>Name</th>
                      <th style={{ padding: '5px 8px', width: '105px' }}>Type</th>
                      <th style={{ padding: '5px 8px', width: '80px' }}>Size</th>
                      <th style={{ padding: '5px 8px', width: '150px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {!explorerFolder &&
                      folders.map((fld) => (
                        <tr
                          key={fld}
                          className="win-explorer-row"
                          onDoubleClick={() => setExplorerFolder(fld)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setContextMenu({ x: e.clientX, y: e.clientY, kind: 'folder', folderName: fld });
                          }}
                        >
                          <td style={{ padding: '7px 8px', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600 }}>
                            <Folder size={15} color="#D97706" /> {fld}
                          </td>
                          <td style={{ padding: '7px 8px', color: '#64748B' }}>File folder</td>
                          <td style={{ padding: '7px 8px', color: '#64748B' }}>—</td>
                          <td style={{ padding: '7px 8px', textAlign: 'right' }}>
                            <button type="button" onClick={() => setExplorerFolder(fld)} className="win-tool-btn" style={{ marginRight: '4px' }}>Mở</button>
                            {!isLocked && (
                              <>
                                <button type="button" onClick={() => openRenameFolderDialog(fld)} className="win-tool-btn" style={{ marginRight: '4px' }}>Đổi tên</button>
                                <button type="button" onClick={() => handleDeleteFolder(fld)} className="win-tool-btn" style={{ color: '#DC2626' }}>Xóa</button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    {savedDiskFiles
                      .filter((f) => f.folder === explorerFolder)
                      .map((f) => (
                        <tr
                          key={f.id}
                          className="win-explorer-row"
                          onDoubleClick={() => {
                            setOpenTabIds((prev) => (prev.includes(f.id) ? prev : [...prev, f.id]));
                            setActiveFileId(f.id);
                            focusWindow(activeIdeKind);
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setContextMenu({ x: e.clientX, y: e.clientY, kind: 'file', file: f });
                          }}
                        >
                          <td style={{ padding: '7px 8px', display: 'flex', alignItems: 'center', gap: '8px', fontFamily: 'Consolas, monospace' }}>
                            <FileCode2 size={14} color="#2563EB" /> {f.name}
                          </td>
                          <td style={{ padding: '7px 8px', color: '#64748B' }}>{/\.(cpp|c|cc|cxx)$/i.test(f.name) ? 'C++ Source' : 'Text File'}</td>
                          <td style={{ padding: '7px 8px', color: '#64748B' }}>{(new Blob([f.content]).size / 1024).toFixed(1)} KB</td>
                          <td style={{ padding: '7px 8px', textAlign: 'right' }}>
                            <button type="button" disabled={isLocked} onClick={() => openRenameFileDialog(f)} className="win-tool-btn" style={{ marginRight: '4px' }}>Đổi tên</button>
                            <button type="button" disabled={isLocked} onClick={() => handleDeleteFile(f)} className="win-tool-btn" style={{ color: '#DC2626' }}>Xóa</button>
                          </td>
                        </tr>
                      ))}
                    {(!explorerFolder ? folders.length === 0 : true) &&
                      savedDiskFiles.filter((f) => f.folder === explorerFolder).length === 0 && (
                        <tr>
                          <td colSpan={4} style={{ padding: '28px', textAlign: 'center', color: '#64748B' }}>
                            Thư mục này đang trống. Bấm <strong>New Folder</strong> hoặc <strong>New File</strong> để bắt đầu.
                          </td>
                        </tr>
                      )}
                  </tbody>
                </table>
              </div>
            </div>

            {!windows.explorer.maximized && (
              <>
                <div className="win-resize-r" onMouseDown={(e) => startResizeWindow('explorer', 'resize-r', e)} />
                <div className="win-resize-b" onMouseDown={(e) => startResizeWindow('explorer', 'resize-b', e)} />
                <div className="win-resize-br" onMouseDown={(e) => startResizeWindow('explorer', 'resize-br', e)} />
              </>
            )}
          </div>
        )}

        {/* ── WINDOW 3 & 4: BUILT-IN CODE::BLOCKS 20.03 & DEV-C++ 6.3 ── */}
        {renderIdeWindow('codeblocks')}
        {renderIdeWindow('devcpp')}

        {/* ── AUTHENTIC WINDOWS 11 CENTERED START MENU ── */}
        {startMenuOpen && (
          <div className="win11-start-menu win-dark-chrome" onClick={(e) => e.stopPropagation()}>
            <div style={{ padding: '14px 18px 8px', borderBottom: '1px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '13px' }}>
                  {osTheme === 'macos' ? 'macOS Exam Control Center' : 'Pinned — Máy Thi Olympic'}
                </div>
                <div className="win-muted-label" style={{ fontSize: '11px' }}>
                  {contest.title}
                </div>
              </div>
              <div className="os-switcher-pill">
                <button type="button" onClick={() => switchOsTheme('win11')} className={`os-switcher-btn ${osTheme === 'win11' ? 'is-active' : ''}`}>Win 11</button>
                <button type="button" onClick={() => switchOsTheme('macos')} className={`os-switcher-btn ${osTheme === 'macos' ? 'is-active' : ''}`}>macOS</button>
              </div>
            </div>

            <div className="win11-start-grid">
              {[
                { label: 'Code::Blocks 20.03', icon: <FileCode2 size={24} color="#60A5FA" />, onClick: () => focusWindow('codeblocks') },
                { label: 'Dev-C++ 6.3', icon: <FileCode2 size={24} color="#38BDF8" />, onClick: () => focusWindow('devcpp') },
                { label: osTheme === 'macos' ? 'Finder' : 'File Explorer', icon: <FolderOpen size={24} color="#FBBF24" />, onClick: () => focusWindow('explorer') },
                { label: 'Đề Thi (PDF/Word)', icon: <BookOpen size={24} color="#F87171" />, onClick: () => focusWindow('exam') },
                { label: 'Chia Đôi Đề + IDE', icon: <Columns size={24} color="#34D399" />, onClick: handleSnapSplit },
                { label: 'USB Giám Thị', icon: <Usb size={24} color="#C084FC" />, onClick: handleTriggerProctorUsb },
              ].map((tile) => (
                <button
                  key={tile.label}
                  type="button"
                  className="win11-start-tile"
                  onClick={() => {
                    setStartMenuOpen(false);
                    tile.onClick();
                  }}
                >
                  {tile.icon}
                  <span>{tile.label}</span>
                </button>
              ))}
            </div>

            <div style={{ padding: '10px 18px', background: 'rgba(0,0,0,0.28)', borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, fontSize: '12px' }}>
                <span style={{ width: '26px', height: '26px', borderRadius: '50%', background: '#2563EB', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>
                  {(studentLabel || 'T').charAt(0).toUpperCase()}
                </span>
                <span>{studentLabel}</span>
              </div>
              <button
                type="button"
                className="win-leave-btn"
                onClick={requestLeaveTemporarily}
                style={{ padding: '5px 12px', background: 'rgba(239, 68, 68, 0.2)', border: '1px solid rgba(239, 68, 68, 0.45)', borderRadius: '6px', fontSize: '11.5px', fontWeight: 600, cursor: 'pointer' }}
              >
                Tạm Rời Máy Thi
              </button>
            </div>
          </div>
        )}

        {/* ── MACOS FLOATING GLASS DOCK (shown when osTheme === 'macos') ── */}
        {osTheme === 'macos' && (
          <div className="macos-dock-wrap win-dark-chrome">
            <div className="macos-dock">
              <button
                type="button"
                title="Finder (C:\ThiSinh)"
                onClick={() => handleTaskbarAppClick('explorer')}
                className={`macos-dock-item is-finder ${windows.explorer.open ? 'is-open' : ''}`}
              >
                <FolderOpen size={22} color="#FFFFFF" />
              </button>
              <button
                type="button"
                title="Preview (Đề Thi)"
                onClick={() => handleTaskbarAppClick('exam')}
                className={`macos-dock-item is-preview ${windows.exam.open ? 'is-open' : ''}`}
              >
                <BookOpen size={22} color="#FFFFFF" />
              </button>
              <button
                type="button"
                title="Code::Blocks 20.03"
                onClick={() => handleTaskbarAppClick('codeblocks')}
                className={`macos-dock-item is-cb ${windows.codeblocks.open ? 'is-open' : ''}`}
              >
                <span style={{ display: 'inline-grid', gridTemplateColumns: '10px 10px', gap: '2px' }}>
                  <span style={{ width: '10px', height: '10px', background: '#D93829', borderRadius: '1px' }} />
                  <span style={{ width: '10px', height: '10px', background: '#2E9E44', borderRadius: '1px' }} />
                  <span style={{ width: '10px', height: '10px', background: '#EAB308', borderRadius: '1px' }} />
                  <span style={{ width: '10px', height: '10px', background: '#2563EB', borderRadius: '1px' }} />
                </span>
              </button>
              <button
                type="button"
                title="Dev-C++ 6.3"
                onClick={() => handleTaskbarAppClick('devcpp')}
                className={`macos-dock-item is-devcpp ${windows.devcpp.open ? 'is-open' : ''}`}
              >
                <span style={{ fontFamily: 'Consolas, monospace', fontWeight: 800, fontSize: '13px', color: '#FFFFFF' }}>C++</span>
              </button>
              <div className="macos-dock-sep" />
              <button type="button" title="Chia đôi Đề Thi + IDE" onClick={handleSnapSplit} className="macos-dock-item is-split">
                <Columns size={20} color="#FFFFFF" />
              </button>
              <button type="button" title="Cắm USB Giám Thị Thu Bài" onClick={handleTriggerProctorUsb} className="macos-dock-item is-usb">
                <Usb size={21} color="#FFFFFF" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ════════════════════════════════════════════════════════════════
          WINDOWS 11 CENTERED TASKBAR (shown when osTheme === 'win11')
         ════════════════════════════════════════════════════════════════ */}
      {osTheme === 'win11' && (
        <div className="win11-taskbar win-dark-chrome">
          {/* Left: OS Theme Switcher + Snap Split */}
          <div className="win11-taskbar-left">
            <div className="os-switcher-pill" title="Chuyển giao diện Windows 11 / macOS">
              <button type="button" onClick={() => switchOsTheme('win11')} className="os-switcher-btn is-active">Win 11</button>
              <button type="button" onClick={() => switchOsTheme('macos')} className="os-switcher-btn">macOS</button>
            </div>
            <button
              type="button"
              onClick={handleSnapSplit}
              title="Xếp gọn Đề Thi bên trái & IDE bên phải"
              className="win-taskbar-btn"
              style={{ height: '30px', fontSize: '11px', padding: '0 8px' }}
            >
              <Columns size={13} /> <span>Chia đôi</span>
            </button>
          </div>

          {/* Center: Iconic Windows 11 Centered Start + Pinned Apps */}
          <div className="win11-taskbar-center">
            <button
              type="button"
              className={`win-taskbar-btn ${startMenuOpen ? 'is-active' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                setStartMenuOpen((prev) => !prev);
              }}
              title="Start"
            >
              <span style={{ display: 'inline-grid', gridTemplateColumns: '8px 8px', gap: '1.5px' }}>
                <span style={{ width: '8px', height: '8px', background: '#60A5FA', borderRadius: '1px' }} />
                <span style={{ width: '8px', height: '8px', background: '#38BDF8', borderRadius: '1px' }} />
                <span style={{ width: '8px', height: '8px', background: '#3B82F6', borderRadius: '1px' }} />
                <span style={{ width: '8px', height: '8px', background: '#2563EB', borderRadius: '1px' }} />
              </span>
            </button>

            {(
              [
                { id: 'explorer' as WinAppId, label: `Explorer (${cppFileCount})`, icon: <FolderOpen size={16} color="#FBBF24" /> },
                { id: 'exam' as WinAppId, label: 'Đề Thi', icon: <BookOpen size={15} color="#F87171" /> },
                { id: 'codeblocks' as WinAppId, label: 'Code::Blocks', icon: <FileCode2 size={15} color="#60A5FA" /> },
                { id: 'devcpp' as WinAppId, label: 'Dev-C++', icon: <FileCode2 size={15} color="#38BDF8" /> },
              ] as const
            ).map((app) => {
              const st = windows[app.id];
              const isActive = focusedApp === app.id;
              return (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => handleTaskbarAppClick(app.id)}
                  className={`win-taskbar-btn ${st.open ? 'is-open' : ''} ${isActive ? 'is-active' : ''}`}
                >
                  {app.icon}
                  <span>{app.label}</span>
                </button>
              );
            })}
          </div>

          {/* Right: Windows 11 System Tray (Timer, USB, Wifi, Volume, Time/Date, Show Desktop) */}
          <div className="win11-taskbar-right">
            {antiCheatWarning && (
              <span style={{ background: 'rgba(220,38,38,0.28)', border: '1px solid #F87171', padding: '2px 7px', borderRadius: '4px', fontSize: '11px', fontWeight: 600 }}>
                {antiCheatWarning}
              </span>
            )}

            <div
              className={`win-timer-chip ${remainingSeconds !== null && remainingSeconds < 300 ? 'is-urgent' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', background: remainingSeconds !== null && remainingSeconds < 300 ? '#991B1B' : 'rgba(15, 23, 42, 0.9)', border: '1px solid rgba(255,255,255,0.22)', padding: '4px 10px', borderRadius: '5px', fontFamily: 'Consolas, monospace', fontSize: '12.5px', fontWeight: 700 }}
              title="Thời gian làm bài Olympic còn lại"
            >
              <Timer size={13} />
              <span>{formatTimer(remainingSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={handleTriggerProctorUsb}
              style={{ height: '32px', padding: '0 12px', borderRadius: '6px', background: '#DC2626', border: '1px solid #FCA5A5', fontSize: '11.5px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              title="Cắm USB Giám Thị để nộp bài và kết thúc kỳ thi"
            >
              <Usb size={13} /> <span>USB Thu Bài</span>
            </button>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '0 4px', opacity: 0.88 }}>
              <Wifi size={13} />
              <Volume2 size={13} />
            </div>

            <div style={{ padding: '0 6px', textAlign: 'right', fontSize: '11px', lineHeight: 1.25 }}>
              <div style={{ fontWeight: 600 }}>{clockText}</div>
              <div className="win-muted-label" style={{ fontSize: '10px' }}>{dateText}</div>
            </div>

            <button
              type="button"
              onClick={handleShowDesktop}
              title="Show Desktop (Thu nhỏ tất cả cửa sổ)"
              style={{ width: '8px', height: '38px', background: 'transparent', border: 'none', borderLeft: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', padding: 0, marginRight: '-6px' }}
            />
          </div>
        </div>
      )}

      {/* ── RIGHT-CLICK CONTEXT MENU (DESKTOP / FOLDER / FILE) ── */}
      {contextMenu && (
        <div
          className="win-context-menu"
          style={{
            left: `${Math.min(window.innerWidth - 230, contextMenu.x)}px`,
            top: `${Math.min(window.innerHeight - 230, contextMenu.y)}px`,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {contextMenu.kind === 'desktop' && (
            <>
              <button type="button" disabled={isLocked} className="win-context-item" onClick={() => { setContextMenu(null); openNewFolderDialog(); }}>
                <FolderPlus size={14} color="#D97706" /> Tạo thư mục mới trong C:\ThiSinh\
              </button>
              <button type="button" className="win-context-item" onClick={() => { setContextMenu(null); focusWindow('explorer'); }}>
                <FolderOpen size={14} color="#D97706" /> Mở File Explorer
              </button>
              <div className="win-menu-sep" />
              <button type="button" className="win-context-item" onClick={() => { setContextMenu(null); focusWindow('codeblocks'); }}>
                <FileCode2 size={14} color="#2563EB" /> Mở Code::Blocks 20.03
              </button>
              <button type="button" className="win-context-item" onClick={() => { setContextMenu(null); focusWindow('devcpp'); }}>
                <FileCode2 size={14} color="#0284C7" /> Mở Dev-C++ 6.3
              </button>
              <div className="win-menu-sep" />
              <button type="button" className="win-context-item" onClick={() => { setContextMenu(null); handleSnapSplit(); }}>
                <Columns size={14} color="#16A34A" /> Xếp gọn Đề Thi + IDE
              </button>
            </>
          )}

          {contextMenu.kind === 'folder' && contextMenu.folderName && (
            <>
              <button type="button" disabled={isLocked} className="win-context-item" onClick={() => { const fn = contextMenu.folderName!; setContextMenu(null); openNewNamedFileDialog(fn, '.CPP'); }}>
                <FilePlus2 size={14} color="#2563EB" /> Tạo tệp .CPP mới
              </button>
              <button type="button" disabled={isLocked} className="win-context-item" onClick={() => { const fn = contextMenu.folderName!; setContextMenu(null); openNewNamedFileDialog(fn, '.INP'); }}>
                <FileText size={14} color="#64748B" /> Tạo tệp .INP mới
              </button>
              <div className="win-menu-sep" />
              <button type="button" disabled={isLocked} className="win-context-item" onClick={() => { const fn = contextMenu.folderName!; setContextMenu(null); openRenameFolderDialog(fn); }}>
                <Edit3 size={14} color="#475569" /> Đổi tên thư mục
              </button>
              <button type="button" disabled={isLocked} className="win-context-item is-danger" onClick={() => { const fn = contextMenu.folderName!; setContextMenu(null); handleDeleteFolder(fn); }}>
                <Trash2 size={14} /> Xóa thư mục
              </button>
            </>
          )}

          {contextMenu.kind === 'file' && contextMenu.file && (
            <>
              <button
                type="button"
                className="win-context-item"
                onClick={() => {
                  const f = contextMenu.file!;
                  setContextMenu(null);
                  setOpenTabIds((prev) => (prev.includes(f.id) ? prev : [...prev, f.id]));
                  setActiveFileId(f.id);
                  focusWindow('codeblocks');
                }}
              >
                <FileCode2 size={14} color="#2563EB" /> Mở bằng Code::Blocks
              </button>
              <button
                type="button"
                className="win-context-item"
                onClick={() => {
                  const f = contextMenu.file!;
                  setContextMenu(null);
                  setOpenTabIds((prev) => (prev.includes(f.id) ? prev : [...prev, f.id]));
                  setActiveFileId(f.id);
                  focusWindow('devcpp');
                }}
              >
                <FileCode2 size={14} color="#0284C7" /> Mở bằng Dev-C++
              </button>
              <div className="win-menu-sep" />
              <button type="button" disabled={isLocked} className="win-context-item" onClick={() => { const f = contextMenu.file!; setContextMenu(null); handleDuplicateFile(f); }}>
                <Copy size={14} color="#475569" /> Nhân bản tệp
              </button>
              <button type="button" disabled={isLocked} className="win-context-item" onClick={() => { const f = contextMenu.file!; setContextMenu(null); openRenameFileDialog(f); }}>
                <Edit3 size={14} color="#475569" /> Đổi tên tệp
              </button>
              <button type="button" disabled={isLocked} className="win-context-item is-danger" onClick={() => { const f = contextMenu.file!; setContextMenu(null); handleDeleteFile(f); }}>
                <Trash2 size={14} /> Xóa tệp
              </button>
            </>
          )}
        </div>
      )}
      </>
      )}

      {/* ── DRAGGABLE POP-OUT CMD CONSOLE (shared across Desktop & Mobile) ── */}
      {consolePopup.open && consolePopup.live && (
        <OlympicLiveConsole
          key={`live_${consolePopup.sourceFileId}`}
          code={consolePopup.liveCode}
          fileName={files.find((f) => f.id === consolePopup.sourceFileId)?.name || 'main.cpp'}
          exePath={consolePopup.exePath}
          ideKind={consolePopup.ideKind}
          osTheme={osTheme}
          x={isMobile ? 8 : consolePopup.x}
          y={isMobile ? 56 : consolePopup.y}
          sessionKey={consolePopup.sessionKey}
          onTitleMouseDown={(e) => {
            if (e.button !== 0 || isMobile) return;
            interactionRef.current = {
              type: 'console-drag',
              startX: e.clientX,
              startY: e.clientY,
              origX: consolePopup.x,
              origY: consolePopup.y,
              origW: 700,
              origH: 440,
            };
          }}
          onRestart={restartLiveConsole}
          onClose={() => setConsolePopup((prev) => ({ ...prev, open: false }))}
        />
      )}
      {consolePopup.open && !consolePopup.live && (
        <div
          style={{
            position: 'fixed',
            left: isMobile ? '8px' : `${consolePopup.x}px`,
            top: isMobile ? '56px' : `${Math.min(consolePopup.y, Math.max(36, (typeof window !== 'undefined' ? window.innerHeight : 768) - 520))}px`,
            width: isMobile ? 'calc(100vw - 16px)' : '660px',
            maxWidth: 'calc(100vw - 16px)',
            height: isMobile ? 'calc(100vh - 110px)' : '400px',
            maxHeight: 'calc(100vh - 160px)',
            zIndex: 9700,
            background: '#0C0C0C',
            border: '1px solid #475569',
            borderRadius: '8px',
            boxShadow: '0 24px 64px rgba(0,0,0,0.75)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            color: '#CCCCCC',
          }}
        >
          <div
            onMouseDown={(e) => {
              if (e.button !== 0 || isMobile) return;
              interactionRef.current = {
                type: 'console-drag',
                startX: e.clientX,
                startY: e.clientY,
                origX: consolePopup.x,
                origY: consolePopup.y,
                origW: 660,
                origH: 400,
              };
            }}
            style={{
              height: '32px',
              background: '#FFFFFF',
              color: '#0F172A',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 8px 0 11px',
              borderBottom: '1px solid #CBD5E1',
              cursor: isMobile ? 'default' : 'move',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '12px', fontWeight: 600, overflow: 'hidden' }}>
              <Terminal size={14} color="#0F172A" />
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontFamily: 'Consolas, monospace' }}>
                {consolePopup.exePath || 'cb_console_runner.exe'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setConsolePopup((prev) => ({ ...prev, open: false }))}
              className="win-caption-btn is-light is-close"
              title="Đóng cửa sổ Console (Esc / Enter)"
            >
              <X size={14} />
            </button>
          </div>

          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', background: '#000000' }}>
            <pre
              style={{
                flex: 1,
                margin: 0,
                padding: '10px 12px',
                overflow: 'auto',
                background: '#000000',
                color: '#D4D4D4',
                fontFamily: 'Consolas, "Courier New", monospace',
                fontSize: '13px',
                lineHeight: 1.45,
                userSelect: 'text',
              }}
            >
              {consolePopup.output}
              {!consolePopup.isRunning && (
                <>
                  {'\n\n'}
                  {consolePopup.ideKind === 'devcpp'
                    ? `--------------------------------\nProcess exited after ${consolePopup.execSec} seconds with return value ${consolePopup.exitCode}\nPress any key to continue . . .`
                    : `Process returned ${consolePopup.exitCode} (0x${(consolePopup.exitCode >>> 0).toString(16)})   execution time : ${consolePopup.execSec} s\nPress any key to continue.`}
                </>
              )}
            </pre>

            {consolePopup.inputFile || consolePopup.outputFile ? (
              <div style={{ borderTop: '1px solid #262626', background: '#111827', padding: '8px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '11.5px', color: '#CBD5E1' }}>
                  Chế độ đọc/ghi tệp <code style={{ color: '#93C5FD' }}>freopen</code>
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {consolePopup.missingInputFile && !isLocked && (
                    <button
                      type="button"
                      onClick={() => handleQuickCreateInputFile(consolePopup.missingInputFile, consolePopup.targetFolder)}
                      className="win-btn-primary"
                      style={{ padding: '5px 10px', fontSize: '11.5px' }}
                    >
                      + Tạo ngay {consolePopup.missingInputFile}
                    </button>
                  )}
                  {consolePopup.inputFile && !consolePopup.missingInputFile && (
                    <button
                      type="button"
                      onClick={() => handleQuickOpenFileByName(consolePopup.inputFile, consolePopup.targetFolder)}
                      className="win-btn-secondary"
                      style={{ padding: '5px 10px', fontSize: '11.5px' }}
                    >
                      Sửa {consolePopup.inputFile}
                    </button>
                  )}
                  {consolePopup.outputFile && !consolePopup.isRunning && (
                    <button
                      type="button"
                      onClick={() => handleQuickOpenFileByName(consolePopup.outputFile, consolePopup.targetFolder)}
                      className="win-btn-secondary"
                      style={{ padding: '5px 10px', fontSize: '11.5px' }}
                    >
                      Mở {consolePopup.outputFile}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="olympic-console-stdin-bar">
                <label htmlFor="olympic-console-stdin-textarea" style={{ fontSize: '11.5px', fontWeight: 600, color: '#CBD5E1' }}>
                  Dữ liệu vào (Stdin)
                </label>
                <div className="olympic-console-stdin-row">
                  <textarea
                    id="olympic-console-stdin-textarea"
                    className="olympic-console-stdin-input"
                    value={consolePopup.stdin}
                    onChange={(e) => setConsolePopup((prev) => ({ ...prev, stdin: e.target.value }))}
                    placeholder="Nhập dữ liệu test cho cin / scanf..."
                    rows={2}
                  />
                  <button
                    type="button"
                    disabled={consolePopup.isRunning || !(files.find((f) => f.id === consolePopup.sourceFileId) || activeFile)}
                    onClick={() => {
                      const target = files.find((f) => f.id === consolePopup.sourceFileId) || activeFile;
                      if (target) void runExecuteForFile(target, consolePopup.ideKind, consolePopup.stdin);
                    }}
                    style={{ padding: '8px 14px', borderRadius: '6px', border: 'none', background: '#16A34A', color: '#FFFFFF', fontSize: '12px', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}
                  >
                    <RotateCw size={13} /> Chạy lại
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── WIN32 SAVE AS / OPEN FILE DIALOG ── */}
      {fileDialog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="olympic-file-dialog-title"
          style={{ position: 'fixed', inset: 0, zIndex: 99995, background: 'rgba(15, 23, 42, 0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={() => setFileDialog(null)}
        >
          <form
            onSubmit={handleConfirmFileDialog}
            onClick={(e) => e.stopPropagation()}
            style={{ width: '560px', maxWidth: '94vw', background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '10px', boxShadow: '0 20px 54px rgba(0,0,0,0.42)', color: '#0F172A', overflow: 'hidden' }}
          >
            <div style={{ padding: '10px 14px', background: '#F3F4F6', borderBottom: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span id="olympic-file-dialog-title" style={{ fontWeight: 700, fontSize: '13px', color: '#0F172A' }}>
                {fileDialog.mode === 'save-as' ? 'Save file as... (Lưu vào C:\\ThiSinh\\)' : 'Open file... (Mở từ C:\\ThiSinh\\)'}
              </span>
              <button type="button" onClick={() => setFileDialog(null)} className="win-caption-btn is-light is-close">
                <X size={15} />
              </button>
            </div>

            <div style={{ padding: '8px 14px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button type="button" disabled={!fileDialog.currentFolder} onClick={() => setFileDialog((prev) => (prev ? { ...prev, currentFolder: '' } : null))} className="win-btn-secondary" style={{ padding: '4px 10px' }}>
                ↑ Lên
              </button>
              <div style={{ flex: 1, padding: '4px 9px', background: '#FFFFFF', border: '1px solid #CBD5E1', borderRadius: '5px', fontFamily: 'Consolas, monospace', fontSize: '12px' }}>
                C:\ThiSinh\{fileDialog.currentFolder ? `${fileDialog.currentFolder}\\` : ''}
              </div>
              {fileDialog.mode === 'save-as' && (
                <button type="button" onClick={openNewFolderDialog} className="win-btn-secondary" style={{ padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <FolderPlus size={13} color="#D97706" /> New Folder
                </button>
              )}
            </div>

            <div style={{ height: '190px', overflowY: 'auto', padding: '8px 12px', background: '#FFFFFF', borderBottom: '1px solid #E2E8F0' }}>
              {!fileDialog.currentFolder &&
                folders.map((fld) => (
                  <div
                    key={fld}
                    className="win-tree-row"
                    onClick={() => setFileDialog((prev) => (prev ? { ...prev, currentFolder: fld, error: '' } : null))}
                    style={{ fontWeight: 600 }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Folder size={15} color="#D97706" /> {fld}</span>
                  </div>
                ))}
              {savedDiskFiles
                .filter((f) => f.folder === fileDialog.currentFolder)
                .map((f) => (
                  <div
                    key={f.id}
                    className="win-tree-row"
                    onClick={() => {
                      if (fileDialog.mode === 'open') {
                        setOpenTabIds((prev) => (prev.includes(f.id) ? prev : [...prev, f.id]));
                        setActiveFileId(f.id);
                        setFileDialog(null);
                      } else {
                        setFileDialog((prev) => (prev ? { ...prev, fileNameInput: f.name, error: '' } : null));
                      }
                    }}
                    style={{ fontFamily: 'Consolas, monospace' }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><FileCode2 size={14} color="#2563EB" /> {f.name}</span>
                  </div>
                ))}
              {(!fileDialog.currentFolder ? folders.length === 0 : true) &&
                savedDiskFiles.filter((f) => f.folder === fileDialog.currentFolder).length === 0 && (
                  <div style={{ padding: '32px', textAlign: 'center', color: '#64748B', fontSize: '12px' }}>Thư mục trống.</div>
                )}
            </div>

            {fileDialog.mode === 'save-as' && (
              <div style={{ padding: '12px 14px', background: '#F8FAFC' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 600, color: '#334155', width: '74px' }}>File name:</label>
                  <input
                    autoFocus
                    type="text"
                    value={fileDialog.fileNameInput}
                    onChange={(e) => setFileDialog((prev) => (prev ? { ...prev, fileNameInput: e.target.value, error: '' } : null))}
                    placeholder="Ví dụ: ORANGE.CPP"
                    style={{ flex: 1, padding: '6px 10px', borderRadius: '6px', border: '1px solid #94A3B8', background: '#FFFFFF', color: '#0F172A', fontFamily: 'Consolas, monospace', fontSize: '13px' }}
                  />
                </div>
                {fileDialog.error && (
                  <div style={{ marginTop: '6px', color: '#DC2626', fontSize: '11.5px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <AlertTriangle size={12} /> {fileDialog.error}
                  </div>
                )}
                <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button type="button" onClick={() => setFileDialog(null)} className="win-btn-secondary">Cancel</button>
                  <button type="submit" className="win-btn-primary">Save</button>
                </div>
              </div>
            )}
          </form>
        </div>
      )}

      {/* Shared AppModal for New File / New Folder / Rename */}
      {promptDialog && (
        <div className="olympic-ui-modal-layer">
          <AppModal
            isOpen={Boolean(promptDialog)}
            onClose={() => setPromptDialog(null)}
            title={promptDialog.title}
            maxWidth={440}
            footer={
              <>
                <button type="button" onClick={() => setPromptDialog(null)} className="olympic-btn-secondary">
                  Hủy
                </button>
                <button type="submit" form="olympic-prompt-dialog-form" className="olympic-btn-primary">
                  OK
                </button>
              </>
            }
          >
            <form id="olympic-prompt-dialog-form" onSubmit={handleConfirmPrompt}>
              <input
                autoFocus
                type="text"
                value={promptInput}
                onChange={(e) => {
                  setPromptInput(e.target.value);
                  setPromptError('');
                }}
                placeholder={promptDialog.placeholder}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  border: '1px solid var(--sb-border, #94A3B8)',
                  background: 'var(--sb-bg, #FFFFFF)',
                  color: 'var(--sb-text, #0F172A)',
                  fontFamily: 'var(--font-mono, Consolas, monospace)',
                  fontSize: '13px',
                }}
              />
              {promptError && (
                <div style={{ marginTop: '6px', color: '#DC2626', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <AlertTriangle size={13} /> {promptError}
                </div>
              )}
            </form>
          </AppModal>
        </div>
      )}

      {/* Shared ConfirmModal for Leave Exam, Delete, and Unsaved USB warnings */}
      {confirmDialog && (
        <div className="olympic-ui-modal-layer">
          <ConfirmModal
            isOpen={Boolean(confirmDialog)}
            title={confirmDialog.title}
            description={confirmDialog.message}
            cancelLabel={confirmDialog.cancelLabel || 'Hủy'}
            confirmLabel={confirmDialog.confirmLabel}
            variant={confirmDialog.danger ? 'danger' : 'primary'}
            onCancel={() => setConfirmDialog(null)}
            onConfirm={confirmDialog.onConfirm}
          />
        </div>
      )}
    </div>,
    document.body
  );
};

const MacTrafficLights: React.FC<{
  onClose: () => void;
  onMinimize: () => void;
  onMaximize: () => void;
}> = ({ onClose, onMinimize, onMaximize }) => (
  <div className="macos-traffic-lights" onMouseDown={(e) => e.stopPropagation()}>
    <button type="button" onClick={onClose} className="macos-dot is-red" title="Đóng">×</button>
    <button type="button" onClick={onMinimize} className="macos-dot is-yellow" title="Thu nhỏ">−</button>
    <button type="button" onClick={onMaximize} className="macos-dot is-green" title="Phóng to">+</button>
  </div>
);

const WinCaptionButtons: React.FC<{
  light?: boolean;
  maximized: boolean;
  onSnapLeft: () => void;
  onSnapRight: () => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onClose: () => void;
}> = ({ light, maximized, onSnapLeft, onSnapRight, onMinimize, onMaximize, onClose }) => {
  const cls = light ? 'win-caption-btn is-light' : 'win-caption-btn is-dark';
  return (
    <div className="win-caption-group" onMouseDown={(e) => e.stopPropagation()}>
      <button type="button" onClick={onSnapLeft} className={`${cls} is-snap`} title="Ghim nửa trái màn hình">
        <PanelLeft size={12} />
      </button>
      <button type="button" onClick={onSnapRight} className={`${cls} is-snap`} title="Ghim nửa phải màn hình">
        <PanelRight size={12} />
      </button>
      <button type="button" onClick={onMinimize} className={cls} title="Thu nhỏ xuống Taskbar">
        <Minus size={13} />
      </button>
      <button type="button" onClick={onMaximize} className={cls} title={maximized ? 'Khôi phục' : 'Phóng to'}>
        {maximized ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
      </button>
      <button type="button" onClick={onClose} className={`${cls} is-close`} title="Đóng cửa sổ">
        <X size={14} />
      </button>
    </div>
  );
};

const FileTreeRow: React.FC<{
  file: OlympicVirtualFile;
  isActive: boolean;
  isLocked: boolean;
  indent: number;
  onSelect: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onRename: () => void;
  onDelete: () => void;
}> = ({ file, isActive, isLocked, indent, onSelect, onContextMenu, onRename, onDelete }) => {
  const isCpp = /\.(cpp|cc|cxx|c|py|pas|java)$/i.test(file.name);
  return (
    <div
      onClick={onSelect}
      onContextMenu={onContextMenu}
      className={`win-tree-row ${isActive ? 'is-active' : ''}`}
      style={{ paddingLeft: `${indent}px` }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', minWidth: 0 }}>
        {isCpp ? <FileCode2 size={13} color="#2563EB" /> : <FileText size={13} color="#64748B" />}
        <span style={{ fontFamily: 'Consolas, monospace', fontSize: '12px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {file.dirty ? '*' : ''}
          {file.name}
        </span>
      </div>
      {!isLocked && (
        <div className="win-tree-actions">
          <button type="button" onClick={(e) => { e.stopPropagation(); onRename(); }} title="Đổi tên tệp" style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '1px', color: '#475569' }}>
            <Edit3 size={11} />
          </button>
          <button type="button" onClick={(e) => { e.stopPropagation(); onDelete(); }} title="Xóa tệp" style={{ background: 'transparent', border: 'none', cursor: 'pointer', padding: '1px', color: '#DC2626' }}>
            <Trash2 size={11} />
          </button>
        </div>
      )}
    </div>
  );
};
