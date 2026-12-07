import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { apiFetch } from '../../lib/api';

gsap.registerPlugin(useGSAP);
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import '../../styles/ide-studio.css';
import {
  IdeSkinId,
  IdeStudioSettings,
  IdeWorkspaceViewMode,
  IDE_SKIN_PRESET_MAP,
  DEFAULT_IDE_STUDIO_SETTINGS,
  DEFAULT_IDE_QUICK_ACTIONS,
  loadIdeStudioSettings,
  saveIdeStudioSettings,
  applySkinPreset,
  getIdeSurfaceThemeKey,
  getIdeCompletionMonacoOptions,
  registerIdeMonacoThemes,
  resolveIdeMonacoTheme,
  formatContestFolderName,
} from '../../components/IdeStudio/ideStudioConfig';
import { IdeCustomizerModal } from '../../components/IdeStudio/IdeCustomizerModal';
import { IdeUnifiedTopBar } from '../../components/IdeStudio/IdeUnifiedTopBar';
import { QuickCreateFileModal } from '../../components/IdeStudio/QuickCreateFileModal';
import { QuickOpenModal } from '../../components/IdeStudio/QuickOpenModal';
import {
  ContestWorkspaceSidebar,
  type ContestProblemNode,
} from '../../components/IdeStudio/ContestWorkspaceSidebar';
import { StressTestGuideDrawer } from '../../components/IdeStudio/StressTestGuideDrawer';
import {
  ALLOWED_WORKSPACE_EXTENSIONS,
  ProblemWorkspaceState,
  WorkspaceFile,
  getMonacoLanguageForFile,
  loadProblemWorkspace,
  saveProblemWorkspace,
  addBlankWorkspaceFile,
  renameWorkspaceFile,
  deleteWorkspaceFile,
  setMainSubmissionFile,
} from '../../components/IdeStudio/workspaceFiles';
import {
  BuildMessagesPanel,
  CbConsoleRunnerFooter,
  CompilerDiagnostic,
} from '../../components/IdeStudio/BuildMessagesPanel';
import { ChauCaoComplexityPanel } from '../../components/IdeStudio/ChauCaoComplexityPanel';
import {
  ChauCaoSimulatorPanel,
  type SimulationStepDto,
} from '../../components/IdeStudio/ChauCaoSimulatorPanel';

// Configure Monaco locally bundled without CDN and register REA-extracted IDE skins
loader.config({ monaco });
registerIdeMonacoThemes(monaco);

import { triggerCelebration3D } from '../../components/Celebration3D';
import { EditorPowerModeOverlay } from '../../components/VfxStudio/EditorPowerModeOverlay';
import { openVfxStudioModal, triggerVfxCheer, updateVfxStreakCount } from '../../components/VfxStudio/vfxConfig';
import { isReducedMotionActive } from '../../context/ThemeContext';
import { Problem, Submission, Verdict, Contest } from '../../types';
import { attachSmartSuggestDismiss, registerCppSuggestions, setCppWorkspaceContextProvider } from '../../lib/monacoCppSuggestions';
import { scanCppSymbols, scanWorkspaceCppSymbols, CppWorkspaceSymbolIndex } from '../../lib/cppWorkspaceSymbols';
import { analyzeCppCpLint } from '../../lib/cppCpLint';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { VerdictBadge } from '../../components/VerdictBadge';
import { StatusBanner } from '../../components/ui';
import { RollingNumber } from '../../components/RollingNumber';
import { StatementViewer } from '../../components/StatementViewer';
import { ResizableSplitPane } from '../../components/ResizableSplitPane';
import { ExamLockOverlay } from '../../components/ExamLockOverlay';
import { DiffViewer } from '../../components/DiffViewer';
import { LargeOutputViewer } from '../../components/LargeOutputViewer';
import { ExternalIdeModal, ExternalIdeSyncSession } from '../../components/ExternalIdeModal';
import { MathText, renderMathInHtml } from '../../components/MathText';
import {
  Play,
  Send,
  Clock,
  Cpu,
  Copy,
  Check,
  Terminal,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Sparkles,
  RefreshCw,
  FileText,
  Zap,
  CheckCircle2,
  XCircle,
  Code2,
  FileCode2,
  Shield,
  ShieldAlert,
  Hourglass,
  Wrench,
  Save,
  LogOut,
  Eye,
  Lock,
  Trophy,
  X,
  RotateCcw,
  Maximize2,
  Minimize2,
  WrapText,
  History,
  BookOpen,
  Wand2,
  HelpCircle,
  Plug,
  FlaskConical,
  Gauge,
  SkipForward,
  FolderUp,
  Map as MapIcon,
  Download,
  Settings,
  PanelLeft,
  Dices,
  FileInput,
  FileOutput,
  Star,
  Pencil,
  Trash2,
  Plus,
  Cog,
  FolderTree,
  Braces,
  Search
} from 'lucide-react';

interface Props {
  problem: Problem;
  onBack: () => void;
  backLabel?: string;
  contestId?: string;
  virtualSessionId?: string;
  contestProblems?: Problem[];
  onSelectProblem?: (p: Problem) => void;
  contestTitle?: string;
  remainingSeconds?: number | null;
  contestDocUrl?: string;
  contestDocFileName?: string;
  contestStatementHtml?: string;
  isVirtualSession?: boolean;
  onFinishVirtualSession?: () => void;
  onFinishExam?: () => void;
  antiCheatWarning?: string | null;
  scoringMode?: 'LIVE_BEST' | 'OLYMPIC_LATEST' | 'PRETEST';
}

export const ProblemDetail: React.FC<Props> = ({
  problem,
  onBack,
  backLabel,
  contestId,
  virtualSessionId,
  contestProblems = [],
  onSelectProblem,
  contestTitle,
  remainingSeconds,
  contestDocUrl,
  contestDocFileName,
  contestStatementHtml,
  isVirtualSession = false,
  onFinishVirtualSession,
  onFinishExam,
  antiCheatWarning = null,
  scoringMode = 'LIVE_BEST'
}) => {
  const { user } = useAuth();
  const { serverUrl, socket, isConnected, testConnection } = useNetwork();
  const [offlineRetryCount, setOfflineRetryCount] = useState(0);
  const [isRetryingConnection, setIsRetryingConnection] = useState(false);

  useEffect(() => {
    if (isConnected) {
      setOfflineRetryCount(0);
      setIsRetryingConnection(false);
    }
  }, [isConnected]);

  const handleRetryConnection = useCallback(async () => {
    setOfflineRetryCount((prev) => prev + 1);
    setIsRetryingConnection(true);
    try {
      if (socket && !socket.connected) {
        socket.connect();
      }
      if (serverUrl) {
        await testConnection(serverUrl);
      }
    } finally {
      setIsRetryingConnection(false);
    }
  }, [socket, serverUrl, testConnection]);

  // Storage key for auto-saving drafts per problem
  const storageKey = `schooljudge_draft_${contestId || 'free'}_${problem.id}`;
  const defaultMainFileName = `${(problem.code || 'solution').toLowerCase()}.cpp`;

  const defaultTemplate = `#include <iostream>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false);\n    cin.tie(NULL);\n    \n    // Viết code giải bài tập tại đây\n    \n    return 0;\n}\n`;

  // Free Multi-File Problem Workspace (ONLY 1 initial main .cpp file — ZERO pre-created gen/brute templates!)
  const [workspace, setWorkspace] = useState<ProblemWorkspaceState>(() => {
    const saved = localStorage.getItem(storageKey);
    const fallbackCode =
      saved !== null
        ? saved
        : problem.loai_bai === 'tim_loi' && problem.code_loi
          ? problem.code_loi
          : problem.sampleCode || defaultTemplate;
    return loadProblemWorkspace(user?.id, problem.id, defaultMainFileName, fallbackCode);
  });

  // Live authoritative refs (updated synchronously in mutators — NEVER overwritten on render so debounced typing cannot lose keystrokes!)
  const workspaceRef = useRef<ProblemWorkspaceState>(workspace);

  const mainSubmissionFile: WorkspaceFile =
    workspace.files.find((f) => f.id === workspace.mainSubmissionFileId) || workspace.files[0];
  const activeWorkspaceFile: WorkspaceFile =
    workspace.files.find((f) => f.id === workspace.activeFileId) || mainSubmissionFile;
  const code = mainSubmissionFile?.content ?? '';

  const codeRef = useRef<string>(code);

  // Feed all workspace files to Code::Blocks-grade C++17 contextual IntelliSense provider
  useEffect(() => {
    setCppWorkspaceContextProvider(() =>
      workspaceRef.current.files.map((f) => ({ name: f.name, content: f.content }))
    );
    return () => {
      setCppWorkspaceContextProvider(null);
    };
  }, []);

  const saveDraftTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveStatusRef = useRef<string>('Đã lưu nháp');
  const [codeSaveStatus, setCodeSaveStatus] = useState<string>('Đã lưu nháp');
  const setSaveStatusSafe = useCallback((next: string) => {
    if (saveStatusRef.current === next) return;
    saveStatusRef.current = next;
    setCodeSaveStatus(next);
  }, []);
  const [splitPercent, setSplitPercent] = useState<number | null>(null);

  // In-App Pro IDE Studio Settings (Skins, Layouts, Color Schemes, Chrome Toggles)
  const [ideSettings, setIdeSettings] = useState<IdeStudioSettings>(() => loadIdeStudioSettings());
  const ideSkinRef = useRef<IdeSkinId>(ideSettings.skin);
  ideSkinRef.current = ideSettings.skin;

  const [isIdeCustomizerOpen, setIsIdeCustomizerOpen] = useState<boolean>(false);
  const [isStressGuideOpen, setIsStressGuideOpen] = useState<boolean>(false);
  const [isQuickCreateFileOpen, setIsQuickCreateFileOpen] = useState<boolean>(false);
  const [quickCreateDefaultExt, setQuickCreateDefaultExt] = useState<string>('.cpp');
  const [isQuickOpenModalOpen, setIsQuickOpenModalOpen] = useState<boolean>(false);
  const [quickOpenInitialMode, setQuickOpenInitialMode] = useState<'files' | 'search'>('files');

  // Real-IDE Workspace View Mode ('full-ide' | 'statement' | 'split') & 0ms Quick-Peek Drawer
  // Contest / exam / practice problem pages ALWAYS open as statement-left + IDE-right split view
  // (a previously persisted 'full-ide' / 'statement' preference must not hide the statement on entry).
  const [viewMode, setViewMode] = useState<IdeWorkspaceViewMode>('split');
  const [isPeekStatementOpen, setIsPeekStatementOpen] = useState<boolean>(false);

  // Full-Viewport IDE Shell Lifecycle (hides outer App Sidebar/Topbar/StatusBar while mounted)
  useEffect(() => {
    document.documentElement.setAttribute('data-ide-fullscreen', 'true');
    return () => {
      document.documentElement.removeAttribute('data-ide-fullscreen');
    };
  }, []);

  // Code::Blocks / Real-IDE Management Sidebar (Projects | Symbols) & Stress-Role Auto-Assign
  const [sidebarTab, setSidebarTab] = useState<'projects' | 'symbols'>('projects');
  const [symbolsViewMode, setSymbolsViewMode] = useState<'current' | 'workspace'>('current');
  const [symbolsSearch, setSymbolsSearch] = useState<string>('');
  const [pendingStressAssignRole, setPendingStressAssignRole] = useState<null | 'brute' | 'gen'>(null);

  const updateIdeSettings = useCallback((next: IdeStudioSettings) => {
    setIdeSettings(next);
    saveIdeStudioSettings(next);
    if (next.layout === 'focus-ide') {
      setViewMode('full-ide');
      setIsPeekStatementOpen(false);
    }
  }, []);

  const handleChangeViewMode = useCallback(
    (nextMode: IdeWorkspaceViewMode) => {
      setViewMode(nextMode);
      setIsPeekStatementOpen(false);
      if (nextMode === 'split' && ideSettings.layout === 'focus-ide') {
        const nextLayout = ideSettings.skin === 'sublime' ? 'sublime-3col' : 'split-bottom';
        setIdeSettings((prev) => {
          const updated = { ...prev, layout: nextLayout as IdeStudioSettings['layout'] };
          saveIdeStudioSettings(updated);
          return updated;
        });
      }
    },
    [ideSettings.layout, ideSettings.skin]
  );

  const handleTogglePeekStatement = useCallback(() => {
    setLeftTab('statement');
    setViewMode((prev) => {
      if (prev === 'statement') {
        setIsPeekStatementOpen(true);
        return 'full-ide';
      }
      if (prev === 'split') {
        setIsPeekStatementOpen(false);
        return 'statement';
      }
      setIsPeekStatementOpen((open) => !open);
      return prev;
    });
  }, []);

  const handleSelectSkin = useCallback((skinId: IdeSkinId) => {
    setIdeSettings(prev => {
      const next = applySkinPreset(prev, skinId);
      saveIdeStudioSettings(next);
      return next;
    });
    if (skinId === 'sublime') {
      setSplitPercent(30);
    } else {
      setSplitPercent(40);
    }
  }, []);

  const handleResetIdeDefaults = useCallback(() => {
    const defaults: IdeStudioSettings = {
      ...DEFAULT_IDE_STUDIO_SETTINGS,
      showQuickActions: { ...DEFAULT_IDE_QUICK_ACTIONS },
    };
    setIdeSettings(defaults);
    saveIdeStudioSettings(defaults);
  }, []);

  const [appThemeState, setAppThemeState] = useState<{ theme: string | null; baseMode: string | null }>(() => ({
    theme: typeof document !== 'undefined' ? document.documentElement.getAttribute('data-theme') : 'dark',
    baseMode: typeof document !== 'undefined' ? document.documentElement.getAttribute('data-custom-base') : null,
  }));

  const editorTheme = useMemo(
    () => resolveIdeMonacoTheme(ideSettings.colorScheme, appThemeState.theme, appThemeState.baseMode, monaco),
    [ideSettings.colorScheme, appThemeState.theme, appThemeState.baseMode]
  );

  // Apply Monaco theme in-place without remounting Editor
  useEffect(() => {
    try {
      registerIdeMonacoThemes(monaco);
      monaco.editor.setTheme(editorTheme);
    } catch {
      // Editor will sync via theme prop
    }
  }, [editorTheme]);

  // IDE Preferences & States (Persisted in localStorage)
  const [editorFontSize, setEditorFontSize] = useState<number>(() => {
    const saved = localStorage.getItem('schooljudge_editor_fontsize');
    const parsed = saved ? parseInt(saved, 10) : 14;
    return !isNaN(parsed) && parsed >= 12 && parsed <= 22 ? parsed : 14;
  });
  const [wordWrap, setWordWrap] = useState<'on' | 'off'>(() => {
    return localStorage.getItem('schooljudge_editor_wordwrap') === 'on' ? 'on' : 'off';
  });
  const [statementFontScale, setStatementFontScale] = useState<number>(100);
  const [cursorPos, setCursorPos] = useState<{ line: number; col: number }>({ line: 1, col: 1 });
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Left Pane Sub-Tab: Statement vs Submission History
  const [leftTab, setLeftTab] = useState<'statement' | 'history'>('statement');
  const [problemSubmissions, setProblemSubmissions] = useState<Submission[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(false);

  // Bottom Console Height & Collapse State
  const [isConsoleCollapsed, setIsConsoleCollapsed] = useState<boolean>(false);
  const [consoleHeightPx, setConsoleHeightPx] = useState<number>(() => {
    const saved = localStorage.getItem('schooljudge_console_height');
    const parsed = saved ? parseInt(saved, 10) : 255;
    return !isNaN(parsed) && parsed >= 150 && parsed <= 520 ? parsed : 255;
  });
  const [isDraggingConsole, setIsDraggingConsole] = useState<boolean>(false);
  const rightPaneRef = useRef<HTMLDivElement | null>(null);
  const customInputTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const onThemeChange = (e: any) => {
      const nextTheme = e?.detail?.theme || document.documentElement.getAttribute('data-theme');
      const nextBase = e?.detail?.baseMode || document.documentElement.getAttribute('data-custom-base');
      setAppThemeState({ theme: nextTheme, baseMode: nextBase });
    };
    window.addEventListener('schooljudge-theme-change', onThemeChange);
    return () => window.removeEventListener('schooljudge-theme-change', onThemeChange);
  }, []);

  const updateEditorFontSize = (delta: number) => {
    setEditorFontSize(prev => {
      const next = Math.max(12, Math.min(22, prev + delta));
      try { localStorage.setItem('schooljudge_editor_fontsize', String(next)); } catch (e) {}
      return next;
    });
  };

  const toggleWordWrap = () => {
    setWordWrap(prev => {
      const next = prev === 'on' ? 'off' : 'on';
      try { localStorage.setItem('schooljudge_editor_wordwrap', next); } catch {}
      return next;
    });
  };

  const [showMinimap, setShowMinimap] = useState<boolean>(() => {
    try { return localStorage.getItem('schooljudge_editor_minimap') === 'true'; } catch { return false; }
  });
  const toggleMinimap = () => {
    setShowMinimap(prev => {
      const next = !prev;
      try { localStorage.setItem('schooljudge_editor_minimap', String(next)); } catch {}
      return next;
    });
  };

  // Remote Lock & Teacher Alert states
  const [isExamLocked, setIsExamLocked] = useState(false);
  const [examLockReason, setExamLockReason] = useState<string | undefined>(undefined);
  const [examLockedAt, setExamLockedAt] = useState<number | undefined>(undefined);
  const [teacherAlert, setTeacherAlert] = useState<{ message: string; level: string; from: string; timestamp: number } | null>(null);

  // Anti-rote hints state
  const [showHintsModal, setShowHintsModal] = useState<boolean>(false);
  const [loadingHints, setLoadingHints] = useState<boolean>(false);
  const [hintInfo, setHintInfo] = useState<any>(null);
  const [unlockingHintMuc, setUnlockingHintMuc] = useState<number | null>(null);
  const [confirmHintMuc, setConfirmHintMuc] = useState<number | null>(null);
  const [hintError, setHintError] = useState<string>('');

  // In-app toast & inline confirmations (replaces native alert/confirm)
  const [uiToast, setUiToast] = useState<{ type: 'info' | 'error' | 'success'; message: string } | null>(null);
  const uiToastTimerRef = useRef<number | null>(null);
  const [confirmCpTemplate, setConfirmCpTemplate] = useState<boolean>(false);
  const [confirmResetCode, setConfirmResetCode] = useState<boolean>(false);
  const [confirmLoadHistorySubId, setConfirmLoadHistorySubId] = useState<string | null>(null);

  const showUiToast = useCallback((type: 'info' | 'error' | 'success', message: string) => {
    setUiToast({ type, message });
    if (uiToastTimerRef.current) {
      window.clearTimeout(uiToastTimerRef.current);
    }
    uiToastTimerRef.current = window.setTimeout(() => {
      setUiToast(null);
      uiToastTimerRef.current = null;
    }, 4500);
  }, []);

  // Check lock status on mount to prevent bypass on F5/reload
  useEffect(() => {
    let mounted = true;
    apiFetch(`${serverUrl}/api/student/exam-lock-status`)
      .then(res => res.json())
      .then(data => {
        if (!mounted) return;
        if (data && data.isLocked) {
          setIsExamLocked(true);
          setExamLockReason(data.reason);
          setExamLockedAt(data.lockedAt);
        }
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, [serverUrl]);

  // Listen to remote lock and alert events via Socket.IO
  useEffect(() => {
    if (!socket) return;

    const handleLockState = (data: any) => {
      if (data && data.isLocked) {
        setIsExamLocked(true);
        setExamLockReason(data.reason || 'Giáo viên tạm khóa bài làm.');
        setExamLockedAt(data.lockedAt || Date.now());
      } else {
        setIsExamLocked(false);
        setExamLockReason(undefined);
        setExamLockedAt(undefined);
      }
    };

    const handleAlert = (data: any) => {
      if (!data || !data.message) return;
      setTeacherAlert(data);
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(587.33, ctx.currentTime);
          osc.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
          gain.gain.setValueAtTime(0.25, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.45);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.45);
        }
      } catch (e) {}
    };

    socket.on('student:lock_state', handleLockState);
    socket.on('student:received_alert', handleAlert);

    return () => {
      socket.off('student:lock_state', handleLockState);
      socket.off('student:received_alert', handleAlert);
    };
  }, [socket]);

  // Sync live code activity to global StudentBroadcaster
  useEffect(() => {
    (window as any).__studentCodeActivity = {
      code: codeRef.current || code,
      problemTitle: problem.title,
      problemCode: problem.code
    };
    return () => {
      (window as any).__studentCodeActivity = null;
    };
  }, [problem, code]);

  // Editor instance and container ref for smooth zero-recreate resizing
  const editorRef = useRef<any>(null);
  const editorContainerRef = useRef<HTMLDivElement | null>(null);
  const monacoErrorDecorationsRef = useRef<string[]>([]);
  const runCustomShortcutRef = useRef<() => void>(() => {});
  const submitShortcutRef = useRef<() => void>(() => {});
  const buildCheckShortcutRef = useRef<() => void>(() => {});
  const prevErrorShortcutRef = useRef<() => void>(() => {});
  const nextErrorShortcutRef = useRef<() => void>(() => {});
  const userEditedCustomInputRef = useRef<boolean>(false);

  const handleEditorDidMount = (editor: any, monacoInstance: any) => {
    editorRef.current = editor;
    attachSmartSuggestDismiss(editor);
    if (monacoInstance) {
      registerIdeMonacoThemes(monacoInstance);
      registerCppSuggestions(monacoInstance);
      editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.Enter, () => {
        runCustomShortcutRef.current();
      });
      editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyMod.Shift | monacoInstance.KeyCode.Enter, () => {
        submitShortcutRef.current();
      });
      // Sublime Text CP shortcuts: Ctrl+B (Run) & Ctrl+Shift+B (Submit)
      editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.KeyB, () => {
        runCustomShortcutRef.current();
      });
      editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyMod.Shift | monacoInstance.KeyCode.KeyB, () => {
        submitShortcutRef.current();
      });
      // Code::Blocks authentic compiler shortcuts: Ctrl+F9 (Build), Ctrl+F10 (Run), F9 (Build & Run), Alt+F1 / Alt+F2 (Prev/Next Error)
      editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.F9, () => {
        buildCheckShortcutRef.current();
      });
      editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.F10, () => {
        runCustomShortcutRef.current();
      });
      editor.addCommand(monacoInstance.KeyCode.F9, () => {
        runCustomShortcutRef.current();
      });
      editor.addCommand(monacoInstance.KeyMod.Alt | monacoInstance.KeyCode.F1, () => {
        prevErrorShortcutRef.current();
      });
      editor.addCommand(monacoInstance.KeyMod.Alt | monacoInstance.KeyCode.F2, () => {
        nextErrorShortcutRef.current();
      });
      // Dev-C++ Compile & Run shortcut: F11 (only in Dev-C++ skin)
      editor.addCommand(monacoInstance.KeyCode.F11, () => {
        if (ideSkinRef.current === 'devcpp') {
          runCustomShortcutRef.current();
        }
      });
    }
    const model = editor.getModel();
    if (model) {
      model.updateOptions({
        tabSize: ideSettings.tabSize,
        insertSpaces: true,
        indentSize: ideSettings.tabSize
      });
    }
    editor.onDidChangeCursorPosition((e: any) => {
      if (e && e.position) {
        setCursorPos({ line: e.position.lineNumber, col: e.position.column });
      }
    });
    editor.onKeyDown((e: any) => {
      if (e && e.browserEvent && e.browserEvent.key === ';') {
        setTimeout(() => {
          try {
            editor.trigger('keyboard', 'hideSuggestWidget', {});
          } catch (_) {}
        }, 10);
      }
    });
  };

  // Sync tabSize cleanly onto the active Monaco ITextModel when switching files or settings (zero remount)
  useEffect(() => {
    const model = editorRef.current?.getModel?.();
    if (model) {
      model.updateOptions({
        tabSize: ideSettings.tabSize,
        insertSpaces: true,
        indentSize: ideSettings.tabSize,
      });
    }
  }, [workspace.activeFileId, ideSettings.tabSize]);

  // Re-layout Monaco smoothly when viewMode, peek drawer, layout, or sidebar visibility toggles
  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      editorRef.current?.layout?.();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [ideSettings.layout, ideSettings.showSidebar, ideSettings.skin, isConsoleCollapsed, viewMode, isPeekStatementOpen]);

  // Sync a Monaco ITextModel ONLY for explicit programmatic changes (NEVER during user typing!)
  const syncMonacoModelValue = useCallback((modelPath: string, nextContent: string) => {
    try {
      const targetUri = monaco.Uri.parse(modelPath);
      const normalizedPath = modelPath.startsWith('/') ? modelPath : `/${modelPath}`;
      const model =
        monaco.editor.getModel(targetUri) ||
        monaco.editor
          .getModels()
          .find(
            (m) =>
              m.uri.toString() === targetUri.toString() ||
              m.uri.path === targetUri.path ||
              m.uri.path === normalizedPath
          );
      if (model) {
        if (model.getValue() !== nextContent) {
          model.setValue(nextContent);
        }
        return;
      }
      const activeModel = editorRef.current?.getModel?.();
      if (
        activeModel &&
        (activeModel.uri.toString() === targetUri.toString() ||
          activeModel.uri.path === targetUri.path ||
          activeModel.uri.path === normalizedPath) &&
        activeModel.getValue() !== nextContent
      ) {
        activeModel.setValue(nextContent);
      }
    } catch {
      // Model not created yet; defaultValue will initialize it when opened
    }
  }, []);

  // Immediate flush of debounced typing state & localStorage draft (0% draft loss, zero stale reads)
  const flushCodeDraft = useCallback(() => {
    if (stateSyncTimerRef.current) {
      clearTimeout(stateSyncTimerRef.current);
      stateSyncTimerRef.current = null;
      setWorkspace(workspaceRef.current);
    }
    if (saveDraftTimerRef.current) {
      clearTimeout(saveDraftTimerRef.current);
      saveDraftTimerRef.current = null;
    }
    const ws = workspaceRef.current;
    saveProblemWorkspace(user?.id, problem.id, ws);
    const val = codeRef.current;
    if (val !== undefined && val !== null) {
      try {
        const key = `schooljudge_draft_${contestId || 'free'}_${problem.id}`;
        localStorage.setItem(key, val);
        const now = new Date();
        const pad = (n: number) => n < 10 ? '0' + n : n;
        setSaveStatusSafe(`Đã lưu ${pad(now.getHours())}:${pad(now.getMinutes())}`);
      } catch (e) {}
    }
  }, [user?.id, contestId, problem.id, setSaveStatusSafe]);

  // Flush draft immediately on beforeunload, pagehide, and component unmount / problem switch
  useEffect(() => {
    const handleBeforeUnload = () => {
      flushCodeDraft();
    };
    const handlePageHide = () => {
      flushCodeDraft();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handlePageHide);
      flushCodeDraft();
    };
  }, [flushCodeDraft]);

  // ResizeObserver on editor container: calls monaco.layout() without recreating Monaco, losing code or cursor
  useEffect(() => {
    if (!editorContainerRef.current) return;
    const ro = new ResizeObserver(() => {
      if (editorRef.current) {
        editorRef.current.layout();
      }
    });
    ro.observe(editorContainerRef.current);
    return () => {
      ro.disconnect();
    };
  }, []);

  // Fetch student's submission history for this problem
  const fetchProblemHistory = useCallback(async () => {
    if (!serverUrl || !user) return;
    setLoadingHistory(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/submissions`);
      if (res.ok) {
        const allSubs: Submission[] = await res.json();
        const filtered = allSubs
          .filter(s => s.problemId === problem.id || s.problemCode === problem.code)
          .sort((a, b) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime());
        setProblemSubmissions(filtered);
      }
    } catch (e) {
      // ignore error
    } finally {
      setLoadingHistory(false);
    }
  }, [serverUrl, user, problem.id, problem.code]);

  useEffect(() => {
    fetchProblemHistory();
  }, [fetchProblemHistory]);

  // When switching problem, load that problem's isolated Multi-File Workspace cleanly
  useEffect(() => {
    // Record problem open for Anti-Rote metric
    apiFetch(`${serverUrl}/api/anti-rote/problems/${problem.id}/open`, { method: 'POST' }).catch(() => {});

    if (stateSyncTimerRef.current) {
      clearTimeout(stateSyncTimerRef.current);
      stateSyncTimerRef.current = null;
    }
    if (saveDraftTimerRef.current) {
      clearTimeout(saveDraftTimerRef.current);
      saveDraftTimerRef.current = null;
    }
    const saved = localStorage.getItem(`schooljudge_draft_${contestId || 'free'}_${problem.id}`);
    const defaultCode = (problem.loai_bai === 'tim_loi' && problem.code_loi)
      ? problem.code_loi
      : (problem.sampleCode || defaultTemplate);
    const initialCode = saved !== null ? saved : defaultCode;
    const nextMainName = `${(problem.code || 'solution').toLowerCase()}.cpp`;
    const loadedWs = loadProblemWorkspace(user?.id, problem.id, nextMainName, initialCode);
    workspaceRef.current = loadedWs;
    setWorkspace(loadedWs);
    const loadedMain = loadedWs.files.find((f) => f.id === loadedWs.mainSubmissionFileId) || loadedWs.files[0];
    codeRef.current = loadedMain?.content ?? initialCode;
    const loadedActive = loadedWs.files.find((f) => f.id === loadedWs.activeFileId) || loadedMain;
    if (loadedActive) {
      const targetPath = `${problem.id || 'prob'}/${loadedActive.id}/${loadedActive.name}`;
      window.requestAnimationFrame(() => {
        syncMonacoModelValue(targetPath, loadedActive.content);
      });
    }

    // Reset build messages, stress selectors & custom run output
    setBuildStatus('IDLE');
    setBuildDiagnostics([]);
    setBuildCompileTimeMs(null);
    setBuildRawLog('');
    setActiveDiagIndex(-1);
    setBuiltFileName('');
    setRunTargetFileId('__active__');
    setWorkspaceInputFileId('');
    setStressSolutionFileId('');
    setStressBruteFileId('');
    setStressGenFileId('');
    setStressResult(null);
    setStressError('');
    setGenPreviewStatus(null);
    setCustomOutput('');
    setCustomOutputTotalBytes(undefined);
    setCustomOutputTruncated(false);
    setCustomExitCode(null);
    setCustomStderr('');
    setCustomError('');
    setCustomTime(null);
    setCustomMemory(null);
    userEditedCustomInputRef.current = false;
    setIsSubmitting(false);
    setJudgeProgress(null);
    // Populate customInput from first sample if available
    const firstSampleInput = (problem.samples && problem.samples.length > 0)
      ? problem.samples[0].input
      : '';
    setCustomInput(firstSampleInput);
  }, [problem.id, contestId, user?.id]);

  // Helper: persist workspace changes immediately (for structural actions: tab switch, create/rename/delete/setMain)
  const commitWorkspaceImmediate = useCallback(
    (nextWs: ProblemWorkspaceState) => {
      if (stateSyncTimerRef.current) {
        clearTimeout(stateSyncTimerRef.current);
        stateSyncTimerRef.current = null;
      }
      workspaceRef.current = nextWs;
      const nextMain = nextWs.files.find((f) => f.id === nextWs.mainSubmissionFileId) || nextWs.files[0];
      if (nextMain) codeRef.current = nextMain.content;
      setWorkspace(nextWs);
      saveProblemWorkspace(user?.id, problem.id, nextWs);
      if (nextMain) {
        try {
          localStorage.setItem(storageKey, nextMain.content);
        } catch {}
      }
    },
    [user?.id, problem.id, storageKey]
  );

  // Update a specific workspace file's content:
  // - fromEditor=true (user typing): ZERO synchronous React re-render (220ms debounced state sync, 500ms storage save) -> ZERO cursor jump!
  // - fromEditor=false (programmatic: Mẫu CP, + freopen, Reset, History, External IDE, Save Output): immediate state + explicit Monaco model.setValue sync!
  const updateWorkspaceFileContent = useCallback(
    (fileId: string, newContent: string, options?: { fromEditor?: boolean }) => {
      const now = Date.now();
      const prevWs = workspaceRef.current;
      const targetFile = prevWs.files.find((f) => f.id === fileId);
      const nextFiles = prevWs.files.map((f) =>
        f.id === fileId ? { ...f, content: newContent, updatedAt: now } : f
      );
      const nextWs: ProblemWorkspaceState = { ...prevWs, files: nextFiles };
      workspaceRef.current = nextWs;
      if (fileId === nextWs.mainSubmissionFileId) {
        codeRef.current = newContent;
      }

      if (options?.fromEditor) {
        if (stateSyncTimerRef.current) {
          clearTimeout(stateSyncTimerRef.current);
        }
        stateSyncTimerRef.current = setTimeout(() => {
          stateSyncTimerRef.current = null;
          setWorkspace(workspaceRef.current);
        }, 220);
      } else {
        if (stateSyncTimerRef.current) {
          clearTimeout(stateSyncTimerRef.current);
          stateSyncTimerRef.current = null;
        }
        setWorkspace(nextWs);
        if (targetFile) {
          const probId = problem.id || 'prob';
          const modelPath = `${probId}/${targetFile.id}/${targetFile.name}`;
          syncMonacoModelValue(modelPath, newContent);
          window.requestAnimationFrame(() => {
            syncMonacoModelValue(modelPath, newContent);
          });
        }
      }

      setSaveStatusSafe('Đang lưu...');
      if (saveDraftTimerRef.current) {
        clearTimeout(saveDraftTimerRef.current);
      }
      saveDraftTimerRef.current = setTimeout(() => {
        saveDraftTimerRef.current = null;
        try {
          saveProblemWorkspace(user?.id, problem.id, workspaceRef.current);
          localStorage.setItem(storageKey, codeRef.current);
          const d = new Date();
          const pad = (n: number) => (n < 10 ? '0' + n : n);
          setSaveStatusSafe(`Đã lưu ${pad(d.getHours())}:${pad(d.getMinutes())}`);
        } catch {
          setSaveStatusSafe('Lỗi lưu nháp');
        }
      }, 500);
    },
    [user?.id, problem.id, storageKey, syncMonacoModelValue, setSaveStatusSafe]
  );

  // Update ★ Main Submission File content programmatically (Mẫu CP, + freopen, Reset, History Load, External IDE)
  const handleCodeChange = useCallback(
    (newCode: string | undefined) => {
      const val = newCode ?? '';
      const mainId = workspaceRef.current.mainSubmissionFileId;
      updateWorkspaceFileContent(mainId, val, { fromEditor: false });
    },
    [updateWorkspaceFileContent]
  );

  // Active Monaco editor typing handler (uncontrolled model + debounced state -> ZERO cursor jump!)
  const simDecorationsRef = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const handleActiveEditorChange = useCallback(
    (nextVal: string | undefined) => {
      const val = nextVal ?? '';
      simDecorationsRef.current?.clear();
      updateWorkspaceFileContent(workspaceRef.current.activeFileId, val, { fromEditor: true });
    },
    [updateWorkspaceFileContent]
  );

  const [activeConsoleTab, setActiveConsoleTab] = useState<
    'custom' | 'build' | 'result' | 'stress' | 'simulate' | 'complexity'
  >('custom');
  const [customInput, setCustomInput] = useState<string>(() => {
    return (problem.samples && problem.samples.length > 0) ? problem.samples[0].input : '';
  });
  const [customInputFileName, setCustomInputFileName] = useState<string | null>(null);
  const [workspaceInputFileId, setWorkspaceInputFileId] = useState<string>('');
  const [runTargetFileId, setRunTargetFileId] = useState<string>('__active__');
  const [forceEditLargeInput, setForceEditLargeInput] = useState<boolean>(false);
  const inpFileInputRef = useRef<HTMLInputElement | null>(null);

  const [customOutput, setCustomOutput] = useState<string>('');
  const [customOutputTotalBytes, setCustomOutputTotalBytes] = useState<number | undefined>(undefined);
  const [customOutputTruncated, setCustomOutputTruncated] = useState<boolean>(false);
  const [customExitCode, setCustomExitCode] = useState<number | null>(null);
  const [customStderr, setCustomStderr] = useState<string>('');
  const [customTime, setCustomTime] = useState<number | null>(null);
  const [customMemory, setCustomMemory] = useState<number | null>(null);
  const [isRunningCustom, setIsRunningCustom] = useState<boolean>(false);
  const [customError, setCustomError] = useState<string>('');

  // Authentic Code::Blocks Build Messages & Monaco Diagnostics State
  const [buildStatus, setBuildStatus] = useState<'IDLE' | 'BUILDING' | 'OK' | 'CE' | 'ERROR'>('IDLE');
  const [buildDiagnostics, setBuildDiagnostics] = useState<CompilerDiagnostic[]>([]);
  const [buildCompileTimeMs, setBuildCompileTimeMs] = useState<number | null>(null);
  const [buildRawLog, setBuildRawLog] = useState<string>('');
  const [activeDiagIndex, setActiveDiagIndex] = useState<number>(-1);
  const [builtFileName, setBuiltFileName] = useState<string>('');

  // External IDE Bridge & Floating Companion HUD state
  const [isExternalIdeOpen, setIsExternalIdeOpen] = useState<boolean>(false);
  const [ideSyncSession, setIdeSyncSession] = useState<ExternalIdeSyncSession | null>(null);
  const ideIncomingEchoRef = useRef<boolean>(false);
  const ideSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Built-In Stress Test (100% Self-Written Workspace .cpp Pickers — ZERO Pre-Filled Templates!)
  const [stressSolutionFileId, setStressSolutionFileId] = useState<string>('');
  const [stressBruteFileId, setStressBruteFileId] = useState<string>('');
  const [stressGenFileId, setStressGenFileId] = useState<string>('');
  const [stressNumTests, setStressNumTests] = useState<number>(25);
  const [stressStopOnFirst, setStressStopOnFirst] = useState<boolean>(true);
  const [isRunningStress, setIsRunningStress] = useState<boolean>(false);
  const [stressResult, setStressResult] = useState<any | null>(null);
  const [stressError, setStressError] = useState<string>('');
  const [isPreviewingGen, setIsPreviewingGen] = useState<boolean>(false);
  const [genPreviewSeed, setGenPreviewSeed] = useState<number>(42);
  const [genPreviewStatus, setGenPreviewStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [currentSubmission, setCurrentSubmission] = useState<Submission | null>(null);
  const [judgeProgress, setJudgeProgress] = useState<{ current: number; total: number; message: string } | null>(null);
  const [liveProgressChips, setLiveProgressChips] = useState<Array<{ key: string; index: number; status?: Verdict }>>([]);
  const verdictStampScopeRef = useRef<HTMLDivElement | null>(null);
  const poppedTestKeysRef = useRef<Set<string>>(new Set());
  const spectacleMetaBySubRef = useRef<Map<string, { isFirstBlood: boolean; acStreak: number }>>(new Map());

  useEffect(() => {
    poppedTestKeysRef.current.clear();
    setLiveProgressChips([]);
  }, [currentSubmission?.id]);

  // GSAP 3D Verdict Stamp entrance for non-AC verdicts (transform + autoAlpha only, zero Monaco remount)
  useGSAP(
    () => {
      if (!currentSubmission || !verdictStampScopeRef.current) return;
      if (!['WA', 'TLE', 'RE', 'MLE', 'CE'].includes(currentSubmission.status)) return;
      const skip =
        isReducedMotionActive() ||
        document.documentElement.getAttribute('data-ui-3d') === 'off' ||
        document.documentElement.getAttribute('data-exam-focus') === 'true';
      if (skip) return;
      gsap.fromTo(
        '.pd-verdict-stamp',
        { autoAlpha: 0, scale: 1.2, rotation: -6, y: -6 },
        {
          autoAlpha: 1,
          scale: 1,
          rotation: 0,
          y: 0,
          duration: 0.3,
          ease: 'back.out(1.6)',
          clearProps: 'transform,opacity,visibility',
        }
      );
    },
    { scope: verdictStampScopeRef, dependencies: [currentSubmission?.id, currentSubmission?.status], revertOnUpdate: true }
  );
  const [copiedSampleIdx, setCopiedSampleIdx] = useState<{ type: 'in' | 'out'; idx: number } | null>(null);
  const [expandedTestIdx, setExpandedTestIdx] = useState<number | null>(null);
  const [loadingFullTestIdx, setLoadingFullTestIdx] = useState<number | null>(null);

  // Document view mode & Contest Resolution
  const [contestInfo, setContestInfo] = useState<Contest | null>(null);
  const [fullProblem, setFullProblem] = useState<Problem | null>(null);

  // Active problem object combining initial props and full fetched problem details
  const activeProblem = { ...problem, ...(fullProblem || {}) };

  const tabsContainerRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});

  useEffect(() => {
    const curId = activeProblem?.id || problem?.id;
    if (curId && tabButtonRefs.current[curId]) {
      tabButtonRefs.current[curId]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeProblem?.id, problem?.id]);

  const scrollTabs = (direction: 'left' | 'right') => {
    if (tabsContainerRef.current) {
      tabsContainerRef.current.scrollBy({ left: direction === 'left' ? -120 : 120, behavior: 'smooth' });
    }
  };

  const effectiveContestId = contestId || activeProblem.contestId;
  const isOfficialExamMode = Boolean(effectiveContestId && !isVirtualSession);

  // Enforce strict Exam Focus suppression (hides all VFX / Power Mode) ONLY during official contests
  useEffect(() => {
    if (!isOfficialExamMode) return;
    document.documentElement.setAttribute('data-exam-focus', 'true');
    return () => {
      document.documentElement.removeAttribute('data-exam-focus');
    };
  }, [isOfficialExamMode]);

  // Auto-fetch contest information if associated with a contest
  useEffect(() => {
    if (effectiveContestId && serverUrl) {
      apiFetch(`${serverUrl}/api/contests/${effectiveContestId}`)
        .then(res => res.json())
        .then(data => {
          if (data && !data.error) setContestInfo(data);
        })
        .catch(() => {});
    }
  }, [effectiveContestId, serverUrl]);

  // Auto-fetch full problem details to ensure complete statement & samples
  useEffect(() => {
    if (problem.id && serverUrl) {
      apiFetch(`${serverUrl}/api/problems/${problem.id}`)
        .then(res => res.json())
        .then(data => {
          if (data && !data.error) {
            setFullProblem(data);
            if (Array.isArray(data.samples) && data.samples.length > 0 && !userEditedCustomInputRef.current) {
              setCustomInput(prev => (prev === '' ? (data.samples[0]?.input || '') : prev));
            }
          }
        })
        .catch(() => {});
    }
  }, [problem.id, serverUrl]);

  const problemDocUrl = activeProblem.pdfUrl || '';
  const problemDocFileName = activeProblem.pdfFileName || '';
  const problemStatementPdf = activeProblem.statementPdf || '';

  const contestOriginalDocUrl = contestInfo?.pdfUrl || contestDocUrl || activeProblem.contestDocUrl || '';
  const contestOriginalDocFileName = contestInfo?.pdfFileName || contestDocFileName || activeProblem.contestDocFileName || '';
  const contestOriginalStatementPdf = contestInfo?.statementPdf || activeProblem.contestStatementPdf || '';

  const hasAnyOriginalDoc = Boolean(problemDocUrl || contestOriginalDocUrl);
  const hasBothDocSources = Boolean(problemDocUrl && contestOriginalDocUrl && problemDocUrl !== contestOriginalDocUrl);

  const [statementViewMode, setStatementViewMode] = useState<'original' | 'parsed'>(() =>
    (problem.pdfUrl || contestDocUrl || problem.contestDocUrl) ? 'original' : 'parsed'
  );
  const [docSourceMode, setDocSourceMode] = useState<'problem' | 'contest'>(() =>
    problem.pdfUrl ? 'problem' : 'contest'
  );
  const [isFullExamOpen, setIsFullExamOpen] = useState<boolean>(false);
  const userPickedStatementModeRef = useRef<boolean>(false);

  // Reset statement view mode defaults cleanly on problem switch
  useEffect(() => {
    userPickedStatementModeRef.current = false;
    setIsFullExamOpen(false);
    setDocSourceMode(problem.pdfUrl ? 'problem' : 'contest');
    setStatementViewMode((problem.pdfUrl || contestDocUrl || problem.contestDocUrl) ? 'original' : 'parsed');
  }, [problem.id]);

  // Auto-select 'original' mode as soon as async problem/contest doc URL arrives (unless user explicitly switched)
  useEffect(() => {
    if (hasAnyOriginalDoc && !userPickedStatementModeRef.current) {
      setStatementViewMode('original');
    } else if (!hasAnyOriginalDoc) {
      setStatementViewMode('parsed');
    }
  }, [hasAnyOriginalDoc]);

  useEffect(() => {
    if (problemDocUrl && !contestOriginalDocUrl) {
      setDocSourceMode('problem');
    } else if (!problemDocUrl && contestOriginalDocUrl) {
      setDocSourceMode('contest');
    }
  }, [problemDocUrl, contestOriginalDocUrl]);

  // ESC closes Full Original Exam Overlay without affecting Monaco Editor
  useEffect(() => {
    if (!isFullExamOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullExamOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullExamOpen]);

  const usingContestDoc = !problemDocUrl || (hasBothDocSources && docSourceMode === 'contest');
  const activeDocUrl = usingContestDoc ? contestOriginalDocUrl : problemDocUrl;
  const rawActiveDocFileName = usingContestDoc ? contestOriginalDocFileName : problemDocFileName;
  const activeStatementPdf = usingContestDoc ? contestOriginalStatementPdf : problemStatementPdf;
  const isLikelyDocx = (rawActiveDocFileName && /\.docx?$/i.test(rawActiveDocFileName)) ||
                       (contestOriginalDocFileName && usingContestDoc && /\.docx?$/i.test(contestOriginalDocFileName)) ||
                       (activeDocUrl && /\.docx?$/i.test(activeDocUrl));
  const activeDocFileName = rawActiveDocFileName || (isLikelyDocx
    ? `${activeProblem.title || 'de_thi'}.docx`
    : (activeProblem.title ? `${activeProblem.title}.pdf` : undefined));
  const hasDocFile = hasAnyOriginalDoc;
  const isOriginalDocMode = leftTab === 'statement' && statementViewMode === 'original' && Boolean(activeDocUrl);

  const effPoints = activeProblem.points ?? problem.points ?? 100;
  const effTimeLimit = activeProblem.timeLimit ?? problem.timeLimit ?? 1000;
  const effMemoryLimit = activeProblem.memoryLimit ?? problem.memoryLimit ?? 256;
  const effTestCount = activeProblem.testCount ?? problem.testCount ?? 0;
  const effIoMode = activeProblem.ioMode || problem.ioMode;
  const effCodeLower = (activeProblem.code || problem.code || 'solution').toLowerCase();
  const effInputFile = activeProblem.inputFile || problem.inputFile || `${effCodeLower}.inp`;
  const effOutputFile = activeProblem.outputFile || problem.outputFile || `${effCodeLower}.out`;
  const isFreopenMode = effIoMode === 'freopen' || Boolean(contestInfo?.requireFreopen);

  const rawStatementHtml = activeProblem.statementHtml || contestStatementHtml || activeProblem.contestStatementHtml || contestInfo?.statementHtml;
  const effectiveStatementHtml = useMemo(() => {
    return rawStatementHtml ? renderMathInHtml(rawStatementHtml) : '';
  }, [rawStatementHtml]);
  const effectiveContestTitle = contestTitle || contestInfo?.title || activeProblem.contestTitle || currentSubmission?.contestTitle;

  const activeScoringMode = contestInfo?.scoringMode || scoringMode || 'LIVE_BEST';

  // Capture server-enriched First Blood & AC Streak metadata from submission:finished
  useEffect(() => {
    if (!socket) return;
    const onFinished = (data: any) => {
      const id = data?.id || data?.submissionId;
      if (!id) return;
      spectacleMetaBySubRef.current.set(String(id), {
        isFirstBlood: Boolean(data.isFirstBlood),
        acStreak: typeof data.acStreak === 'number' ? data.acStreak : 0,
      });
      if (spectacleMetaBySubRef.current.size > 50) {
        const firstKey = spectacleMetaBySubRef.current.keys().next().value;
        if (firstKey) spectacleMetaBySubRef.current.delete(firstKey);
      }
    };
    socket.on('submission:finished', onFinished);
    return () => {
      socket.off('submission:finished', onFinished);
    };
  }, [socket]);

  // Live submission progress via Socket.io
  useEffect(() => {
    if (!socket || !currentSubmission) return;

    const subId = currentSubmission.id;

    socket.on(`submission:${subId}:status`, (data: { status: Verdict; message: string }) => {
      setCurrentSubmission(prev => prev ? { ...prev, status: data.status } : null);
    });

    socket.on(`submission:${subId}:progress`, (data: { currentTest: number; totalTests: number; message: string; status?: Verdict }) => {
      setJudgeProgress({ current: data.currentTest, total: data.totalTests, message: data.message });
      if (typeof data.currentTest === 'number' && data.currentTest > 0) {
        setLiveProgressChips(prev => {
          const chipKey = `${subId}:prog:${data.currentTest}`;
          if (prev.some(c => c.key === chipKey)) return prev;
          return [...prev, { key: chipKey, index: data.currentTest, status: data.status }];
        });
      }
    });

    socket.on(`submission:${subId}:result`, (sub: Submission) => {
      setCurrentSubmission(sub);
      setIsSubmitting(false);
      setJudgeProgress(null);
      setLiveProgressChips([]);
      fetchProblemHistory();

      // Trigger GPU 3D Celebration on AC (auto-mutes sound during official exams)
      if (sub.status === 'AC') {
        const subAny = sub as any;
        const memKb = typeof subAny.memoryUsed === 'number'
          ? subAny.memoryUsed
          : typeof subAny.maxMemory === 'number'
            ? subAny.maxMemory
            : undefined;
        // Brief 45ms settle allows sibling `submission:finished` Socket event to populate server First-Blood / Streak meta
        window.setTimeout(() => {
          const cachedMeta = spectacleMetaBySubRef.current.get(String(sub.id));
          const isFirstBlood = Boolean(subAny.isFirstBlood || cachedMeta?.isFirstBlood);
          let comboStreak =
            typeof subAny.acStreak === 'number' && subAny.acStreak > 0
              ? subAny.acStreak
              : cachedMeta?.acStreak || 0;
          if (comboStreak <= 0) {
            try {
              const raw = sessionStorage.getItem('schooljudge_ac_streak');
              const parsed = raw ? JSON.parse(raw) : { count: 0, lastProblemId: '' };
              const nextCount = parsed.lastProblemId === problem.id ? Math.max(1, parsed.count || 1) : (parsed.count || 0) + 1;
              comboStreak = nextCount;
              sessionStorage.setItem('schooljudge_ac_streak', JSON.stringify({ count: nextCount, lastProblemId: problem.id }));
            } catch {}
          } else {
            try {
              sessionStorage.setItem('schooljudge_ac_streak', JSON.stringify({ count: comboStreak, lastProblemId: problem.id }));
            } catch {}
          }
          triggerVfxCheer('ac');
          updateVfxStreakCount(comboStreak);
          triggerCelebration3D({
            title: activeProblem?.title || activeProblem?.code || problem.title,
            subtitle: effectiveContestTitle || 'Luyện tập thuật toán',
            score: sub.score,
            maxScore: activeProblem?.points || 100,
            timeMs: typeof sub.executionTime === 'number' ? Math.round(sub.executionTime) : undefined,
            memoryMb: typeof memKb === 'number' ? Number((memKb > 256 ? memKb / 1024 : memKb).toFixed(1)) : undefined,
            isOfficialExam: Boolean(effectiveContestId && !isVirtualSession),
            isFirstBlood,
            comboStreak: comboStreak >= 2 ? comboStreak : undefined,
            acEffectId: (user as any)?.equippedCosmetics?.ac_effect || null,
          });
        }, 45);
      } else if (sub.status && sub.status !== 'QUEUED' && sub.status !== 'COMPILING' && sub.status !== 'JUDGING') {
        updateVfxStreakCount(0);
        try {
          sessionStorage.setItem('schooljudge_ac_streak', JSON.stringify({ count: 0, lastProblemId: '' }));
        } catch {}
      }
    });

    return () => {
      socket.off(`submission:${subId}:status`);
      socket.off(`submission:${subId}:progress`);
      socket.off(`submission:${subId}:result`);
    };
  }, [socket, currentSubmission?.id, fetchProblemHistory]);

  // Collect workspace .h/.hpp headers for compile-check & custom-run (#include "helper.h")
  const getWorkspaceExtraHeaders = useCallback(() => {
    return workspaceRef.current.files
      .filter((f) => f.kind === 'header')
      .map((f) => ({ name: f.name, content: f.content }));
  }, []);

  // Resolve target .cpp file for Build / Run (default: active .cpp tab, fallback ★ Main Submission File)
  const resolveTargetCppFile = useCallback((): WorkspaceFile => {
    const ws = workspaceRef.current;
    const mainFile = ws.files.find((f) => f.id === ws.mainSubmissionFileId) || ws.files[0];
    if (runTargetFileId && runTargetFileId !== '__active__') {
      const explicit = ws.files.find((f) => f.id === runTargetFileId && f.kind === 'source');
      if (explicit) return explicit;
    }
    const active = ws.files.find((f) => f.id === ws.activeFileId);
    if (active && active.kind === 'source') return active;
    return mainFile;
  }, [runTargetFileId]);

  // Helper: reveal a line/col inside Monaco, switching tabs smoothly if needed (ZERO remount!)
  const focusWorkspaceFileLine = useCallback((fileId: string, lineNumber: number, column = 1) => {
    const ws = workspaceRef.current;
    const target = ws.files.find((f) => f.id === fileId);
    if (!target) return;
    const needSwitch = ws.activeFileId !== fileId || !ws.openTabIds.includes(fileId);
    if (needSwitch) {
      if (stateSyncTimerRef.current) {
        clearTimeout(stateSyncTimerRef.current);
        stateSyncTimerRef.current = null;
      }
      const nextTabs = ws.openTabIds.includes(fileId) ? ws.openTabIds : [...ws.openTabIds, fileId];
      const nextWs: ProblemWorkspaceState = { ...ws, activeFileId: fileId, openTabIds: nextTabs };
      workspaceRef.current = nextWs;
      setWorkspace(nextWs);
    }
    const safeLine = Math.max(1, Math.trunc(lineNumber || 1));
    const safeCol = Math.max(1, Math.trunc(column || 1));
    window.setTimeout(() => {
      const editor = editorRef.current;
      if (!editor) return;
      try {
        editor.revealLineInCenter(safeLine);
        editor.setPosition({ lineNumber: safeLine, column: safeCol });
        editor.focus();
      } catch {}
    }, needSwitch ? 40 : 0);
  }, []);

  // Authentic Code::Blocks Build (Compile-Only via POST /api/compile-check, Ctrl+F9)
  const handleBuildCheck = useCallback(async () => {
    if (isExamLocked || buildStatus === 'BUILDING' || isSubmitting) return;
    flushCodeDraft();
    const targetFile = resolveTargetCppFile();
    if (!targetFile || !targetFile.content.trim()) {
      setBuildStatus('ERROR');
      setBuildRawLog('Tệp mã nguồn đang trống — vui lòng viết code C++ trước khi Build.');
      setBuildDiagnostics([]);
      setIsConsoleCollapsed(false);
      setActiveConsoleTab('build');
      return;
    }
    setIsConsoleCollapsed(false);
    setActiveConsoleTab('build');
    setBuildStatus('BUILDING');
    triggerVfxCheer('run');
    setBuildDiagnostics([]);
    setActiveDiagIndex(-1);
    setBuiltFileName(targetFile.name);
    setBuildRawLog('');
    try {
      const res = await apiFetch(`${serverUrl}/api/compile-check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: targetFile.content,
          fileName: targetFile.name,
          memoryLimit: activeProblem.memoryLimit || 256,
          extraHeaders: getWorkspaceExtraHeaders(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBuildStatus('ERROR');
        setBuildRawLog(data?.error || data?.message || `Lỗi máy chủ (${res.status})`);
        setBuildDiagnostics([]);
        return;
      }
      const diags: CompilerDiagnostic[] = Array.isArray(data.diagnostics) ? data.diagnostics : [];
      setBuildDiagnostics(diags);
      setBuildCompileTimeMs(typeof data.compileTimeMs === 'number' ? data.compileTimeMs : null);
      setBuildRawLog(String(data.rawLog || ''));
      setBuildStatus(data.success ? 'OK' : 'CE');
      setActiveDiagIndex(diags.length > 0 ? 0 : -1);
    } catch (err: any) {
      setBuildStatus('ERROR');
      setBuildRawLog('Không thể kết nối máy chủ biên dịch: ' + (err?.message || String(err)));
    }
  }, [
    isExamLocked,
    buildStatus,
    isSubmitting,
    flushCodeDraft,
    resolveTargetCppFile,
    serverUrl,
    activeProblem.memoryLimit,
    getWorkspaceExtraHeaders,
  ]);

  const handleJumpToDiagnostic = useCallback(
    (diag: CompilerDiagnostic, index: number) => {
      setActiveDiagIndex(index);
      const ws = workspaceRef.current;
      const diagBase = (diag.file || '').split(/[\\/]/).pop()?.toLowerCase() || '';
      const matchedFile =
        ws.files.find((f) => f.name.toLowerCase() === diagBase) ||
        ws.files.find((f) => f.name.toLowerCase() === builtFileName.toLowerCase()) ||
        ws.files.find((f) => f.id === ws.mainSubmissionFileId) ||
        ws.files[0];
      if (matchedFile) {
        focusWorkspaceFileLine(matchedFile.id, diag.line || 1, diag.column || 1);
      }
    },
    [builtFileName, focusWorkspaceFileLine]
  );

  const handlePrevError = useCallback(() => {
    if (buildDiagnostics.length === 0) return;
    const nextIdx = activeDiagIndex <= 0 ? buildDiagnostics.length - 1 : activeDiagIndex - 1;
    handleJumpToDiagnostic(buildDiagnostics[nextIdx], nextIdx);
  }, [buildDiagnostics, activeDiagIndex, handleJumpToDiagnostic]);

  const handleNextError = useCallback(() => {
    if (buildDiagnostics.length === 0) return;
    const nextIdx = activeDiagIndex < 0 || activeDiagIndex >= buildDiagnostics.length - 1 ? 0 : activeDiagIndex + 1;
    handleJumpToDiagnostic(buildDiagnostics[nextIdx], nextIdx);
  }, [buildDiagnostics, activeDiagIndex, handleJumpToDiagnostic]);

  const handleClearBuildMessages = useCallback(() => {
    setBuildStatus('IDLE');
    setBuildDiagnostics([]);
    setBuildCompileTimeMs(null);
    setBuildRawLog('');
    setActiveDiagIndex(-1);
  }, []);

  // Apply real Monaco squiggly markers + Code::Blocks #FF8000 error line highlight & red gutter dot
  useEffect(() => {
    const editor = editorRef.current;
    const model = editor?.getModel?.();
    if (!editor || !model) return;
    const activeNameLower = (activeWorkspaceFile?.name || '').toLowerCase();
    const builtNameLower = (builtFileName || '').toLowerCase();
    const matching = buildDiagnostics.filter((d) => {
      const dBase = (d.file || '').split(/[\\/]/).pop()?.toLowerCase() || '';
      if (!dBase) return activeNameLower === builtNameLower;
      if (dBase === activeNameLower) return true;
      if ((dBase === 'main.cpp' || dBase === 'solution.cpp') && activeNameLower === builtNameLower) return true;
      return false;
    });

    const lineCount = Math.max(1, model.getLineCount());
    const markers = matching.map((d) => {
      const safeLine = Math.max(1, Math.min(lineCount, d.line || 1));
      const maxCol = Math.max(1, model.getLineMaxColumn(safeLine));
      const startCol = Math.max(1, Math.min(maxCol, d.column || 1));
      return {
        severity:
          d.severity === 'error'
            ? monaco.MarkerSeverity.Error
            : d.severity === 'warning'
              ? monaco.MarkerSeverity.Warning
              : monaco.MarkerSeverity.Info,
        message: d.message,
        startLineNumber: safeLine,
        startColumn: startCol,
        endLineNumber: safeLine,
        endColumn: maxCol,
        source: 'g++ (C++17)',
      };
    });

    try {
      monaco.editor.setModelMarkers(model, 'ccj-gpp', markers);
    } catch {}

    const decos = matching.map((d) => {
      const safeLine = Math.max(1, Math.min(lineCount, d.line || 1));
      const isErr = d.severity === 'error';
      return {
        range: new monaco.Range(safeLine, 1, safeLine, 1),
        options: {
          isWholeLine: true,
          className: isErr ? 'ide-cb-error-line' : 'ide-cb-warning-line',
          glyphMarginClassName: isErr ? 'ide-cb-error-glyph' : 'ide-cb-warning-glyph',
          glyphMarginHoverMessage: { value: `**${d.severity.toUpperCase()}**: ${d.message}` },
        },
      };
    });
    try {
      monacoErrorDecorationsRef.current = editor.deltaDecorations(monacoErrorDecorationsRef.current, decos);
    } catch {}
  }, [buildDiagnostics, activeWorkspaceFile?.id, activeWorkspaceFile?.name, builtFileName]);

  // Workspace File Operations (100% Blank New Files — ZERO templates!)
  // Subtle CP Static Lint markers outside official contests (zero server calls, cleared automatically in official contests)
  useEffect(() => {
    const ed = editorRef.current;
    const model = ed?.getModel?.();
    if (!model) return;
    if (isOfficialExamMode || (activeWorkspaceFile.kind !== 'source' && activeWorkspaceFile.kind !== 'header')) {
      try {
        monaco.editor.setModelMarkers(model, 'chaucao-cp-lint', []);
      } catch {
        // ignore disposed model
      }
      return;
    }
    const timer = window.setTimeout(() => {
      try {
        const curModel = editorRef.current?.getModel?.();
        if (!curModel || curModel.isDisposed?.()) return;
        const lintItems = analyzeCppCpLint(curModel.getValue());
        const lineCount = curModel.getLineCount();
        const markers: monaco.editor.IMarkerData[] = lintItems.map((item) => {
          const line = Math.max(1, Math.min(lineCount, item.line));
          const maxCol = curModel.getLineMaxColumn(line);
          return {
            severity:
              item.severity === 'warning'
                ? monaco.MarkerSeverity.Warning
                : monaco.MarkerSeverity.Info,
            message: `[ChauCao CP Lint] ${item.message}`,
            startLineNumber: line,
            startColumn: Math.max(1, Math.min(maxCol, item.startCol)),
            endLineNumber: line,
            endColumn: Math.max(2, Math.min(maxCol, item.endCol)),
            source: 'ChauCao CP Lint',
            code: item.code,
          };
        });
        monaco.editor.setModelMarkers(curModel, 'chaucao-cp-lint', markers);
      } catch {
        // ignore disposed model
      }
    }, 380);
    return () => window.clearTimeout(timer);
  }, [activeWorkspaceFile.id, activeWorkspaceFile.kind, activeWorkspaceFile.content, isOfficialExamMode]);

  // Step Simulator Monaco Live Decorations (Practice Mode ONLY, ZERO Monaco remount!)
  const handleSimActiveStepChange = useCallback(
    (step: SimulationStepDto | null, meta?: { status: string; isErrorStep: boolean }) => {
      const ed = editorRef.current;
      if (isOfficialExamMode || !step || !ed) {
        simDecorationsRef.current?.clear();
        return;
      }
      const model = ed.getModel?.();
      if (!model) {
        simDecorationsRef.current?.clear();
        return;
      }
      const col = simDecorationsRef.current || ed.createDecorationsCollection([]);
      simDecorationsRef.current = col;
      const maxLine = Math.max(1, model.getLineCount());
      const safeLine = Math.max(1, Math.min(maxLine, Math.round(step.line || 1)));
      const localsMap = step.locals || {};
      const hintParts = (step.changedLocals || [])
        .filter((k) => Object.prototype.hasOwnProperty.call(localsMap, k))
        .slice(0, 4)
        .map((k) => `${k}=${String(localsMap[k])}`);
      const hintText = hintParts.length > 0 ? `  // ${hintParts.join(', ')}` : '';
      col.set([
        {
          range: new monaco.Range(safeLine, 1, safeLine, model.getLineMaxColumn(safeLine)),
          options: {
            isWholeLine: true,
            className: meta?.isErrorStep ? 'cc-sim-error-line' : 'cc-sim-active-line',
            glyphMarginClassName: 'cc-sim-glyph',
            after: hintText
              ? { content: hintText, inlineClassName: 'cc-sim-inline-hint' }
              : undefined,
          },
        },
      ]);
      ed.revealLineInCenterIfOutsideViewport?.(safeLine);
    },
    [isOfficialExamMode]
  );

  useEffect(() => {
    if (isOfficialExamMode || activeConsoleTab !== 'simulate') {
      simDecorationsRef.current?.clear();
    }
    if (isOfficialExamMode && (activeConsoleTab === 'simulate' || activeConsoleTab === 'complexity')) {
      setActiveConsoleTab('custom');
    }
  }, [isOfficialExamMode, activeConsoleTab]);

  useEffect(() => {
    simDecorationsRef.current?.clear();
  }, [activeWorkspaceFile.id, problem.id]);

  useEffect(() => {
    return () => {
      simDecorationsRef.current?.clear();
      simDecorationsRef.current = null;
    };
  }, []);

  const practiceCppFiles = useMemo(
    () =>
      workspace.files
        .filter((f) => f.kind === 'source' || f.name.toLowerCase().endsWith('.cpp'))
        .map((f) => ({ id: f.id, name: f.name, content: f.content })),
    [workspace.files]
  );

  const activePracticeCppFile = useMemo(() => {
    if (activeWorkspaceFile.kind === 'source' || activeWorkspaceFile.name.toLowerCase().endsWith('.cpp')) {
      return {
        id: activeWorkspaceFile.id,
        name: activeWorkspaceFile.name,
        content: activeWorkspaceFile.content,
      };
    }
    return practiceCppFiles[0] || null;
  }, [activeWorkspaceFile, practiceCppFiles]);

  const handlePracticeComplexityJumpToLine = useCallback(
    (line: number) => {
      const ed = editorRef.current;
      if (!ed) return;
      const safeLine = Math.max(1, Math.round(line || 1));
      ed.revealLineInCenter?.(safeLine);
      ed.setPosition?.({ lineNumber: safeLine, column: 1 });
      ed.focus?.();
    },
    []
  );

  const handlePracticeSimDiagnostics = useCallback((diagnostics: any[], rawOutput: string) => {
    const list = Array.isArray(diagnostics) ? (diagnostics as CompilerDiagnostic[]) : [];
    setBuildDiagnostics(list);
    setBuildRawLog(rawOutput || '');
    setBuildStatus(list.length > 0 ? 'CE' : 'OK');
    setActiveDiagIndex(list.length > 0 ? 0 : -1);
  }, []);

  const handleOpenWorkspaceFile = useCallback((fileId: string) => {
    const ws = workspaceRef.current;
    if (!ws.files.some((f) => f.id === fileId)) return;
    const nextTabs = ws.openTabIds.includes(fileId) ? ws.openTabIds : [...ws.openTabIds, fileId];
    commitWorkspaceImmediate({ ...ws, activeFileId: fileId, openTabIds: nextTabs });
  }, [commitWorkspaceImmediate]);

  const handleCloseWorkspaceTab = useCallback((fileId: string) => {
    const ws = workspaceRef.current;
    if (ws.openTabIds.length <= 1) return;
    const nextTabs = ws.openTabIds.filter((id) => id !== fileId);
    const nextActive = ws.activeFileId === fileId ? nextTabs[nextTabs.length - 1] : ws.activeFileId;
    commitWorkspaceImmediate({ ...ws, openTabIds: nextTabs, activeFileId: nextActive });
  }, [commitWorkspaceImmediate]);

  const openInlineNewFileCreator = useCallback(
    (suggestedExt = '.cpp', assignRole: null | 'brute' | 'gen' = null) => {
      if (isExamLocked) return;
      setPendingStressAssignRole(assignRole);
      setQuickCreateDefaultExt(suggestedExt || '.cpp');
      setIsQuickCreateFileOpen(true);
    },
    [isExamLocked]
  );

  const openQuickOpenModal = useCallback(
    (mode: 'files' | 'search' = 'files') => {
      if (isExamLocked) return;
      setQuickOpenInitialMode(mode);
      setIsQuickOpenModalOpen(true);
    },
    [isExamLocked]
  );

  const handleQuickOpenSelect = useCallback(
    (fileId: string, line?: number) => {
      handleOpenWorkspaceFile(fileId);
      if (typeof line === 'number' && line >= 1) {
        window.setTimeout(() => {
          const ed = editorRef.current;
          if (ed) {
            ed.revealLineInCenter?.(line);
            ed.setPosition?.({ lineNumber: line, column: 1 });
            ed.focus?.();
          }
        }, 60);
      } else {
        requestAnimationFrame(() => editorRef.current?.focus?.());
      }
    },
    [handleOpenWorkspaceFile]
  );

  const handleSidebarAddBlankFile = useCallback(
    (name: string): { error?: string } | void => {
      const res = addBlankWorkspaceFile(workspaceRef.current, name);
      if ('error' in res) {
        return { error: res.error };
      }
      commitWorkspaceImmediate(res.state);
      if (pendingStressAssignRole === 'brute' && res.createdFile.kind === 'source') {
        setStressBruteFileId(res.createdFile.id);
      } else if (pendingStressAssignRole === 'gen' && res.createdFile.kind === 'source') {
        setStressGenFileId(res.createdFile.id);
      }
      setPendingStressAssignRole(null);
      requestAnimationFrame(() => editorRef.current?.focus?.());
    },
    [pendingStressAssignRole, commitWorkspaceImmediate]
  );

  // VS Code-style instant untitled tab creation without opening a modal popup
  const [renamingTabId, setRenamingTabId] = useState<string | null>(null);
  const [renamingTabValue, setRenamingTabValue] = useState<string>('');

  const handleCreateUntitledTab = useCallback(
    (ext = '.cpp') => {
      if (isExamLocked) return;
      const existingNames = new Set(workspaceRef.current.files.map((f) => f.name.toLowerCase()));
      let idx = 1;
      let candidate = `Untitled-${idx}${ext}`;
      while (existingNames.has(candidate.toLowerCase())) {
        idx += 1;
        candidate = `Untitled-${idx}${ext}`;
      }
      const res = addBlankWorkspaceFile(workspaceRef.current, candidate);
      if ('error' in res) return;
      commitWorkspaceImmediate(res.state);
      requestAnimationFrame(() => editorRef.current?.focus?.());
    },
    [isExamLocked, commitWorkspaceImmediate]
  );

  const handleSidebarRenameFile = useCallback(
    (fileId: string, newName: string): { error?: string } | void => {
      const res = renameWorkspaceFile(workspaceRef.current, fileId, newName);
      if ('error' in res) {
        return { error: res.error };
      }
      commitWorkspaceImmediate(res.state);
    },
    [commitWorkspaceImmediate]
  );

  const handleSidebarTogglePanel = useCallback(
    (panel: 'projects' | 'symbols') => {
      if (ideSettings.showSidebar && sidebarTab === panel) {
        updateIdeSettings({ ...ideSettings, showSidebar: false });
      } else {
        setSidebarTab(panel);
        if (!ideSettings.showSidebar) {
          updateIdeSettings({ ...ideSettings, showSidebar: true });
        }
      }
    },
    [ideSettings, sidebarTab, updateIdeSettings]
  );

  const handleDeleteWorkspaceFile = useCallback(
    (fileId: string) => {
      const res = deleteWorkspaceFile(workspaceRef.current, fileId);
      if ('error' in res) {
        return;
      }
      commitWorkspaceImmediate(res.state);
      if (runTargetFileId === fileId) setRunTargetFileId('__active__');
      if (workspaceInputFileId === fileId) setWorkspaceInputFileId('');
      if (stressSolutionFileId === fileId) setStressSolutionFileId('');
      if (stressBruteFileId === fileId) setStressBruteFileId('');
      if (stressGenFileId === fileId) setStressGenFileId('');
    },
    [commitWorkspaceImmediate, runTargetFileId, workspaceInputFileId, stressSolutionFileId, stressBruteFileId, stressGenFileId]
  );

  const handleSetMainWorkspaceFile = useCallback(
    (fileId: string) => {
      const res = setMainSubmissionFile(workspaceRef.current, fileId);
      if ('error' in res) {
        return;
      }
      commitWorkspaceImmediate(res.state);
    },
    [commitWorkspaceImmediate]
  );

  const handleSaveOutputToWorkspace = useCallback(
    (targetFileIdOrNew: string) => {
      if (!customOutput) return;
      const ws = workspaceRef.current;
      if (targetFileIdOrNew === '__new_out__') {
        const defaultOut = effOutputFile || 'output.out';
        const existing = ws.files.find((f) => f.name.toLowerCase() === defaultOut.toLowerCase());
        if (existing) {
          updateWorkspaceFileContent(existing.id, customOutput);
          return;
        }
        const created = addBlankWorkspaceFile(ws, defaultOut);
        if ('error' in created) {
          return;
        }
        const filled: ProblemWorkspaceState = {
          ...created.state,
          files: created.state.files.map((f) =>
            f.id === created.createdFile.id ? { ...f, content: customOutput } : f
          ),
        };
        commitWorkspaceImmediate(filled);
        return;
      }
      const target = ws.files.find((f) => f.id === targetFileIdOrNew);
      if (target) {
        updateWorkspaceFileContent(target.id, customOutput);
      }
    },
    [customOutput, effOutputFile, updateWorkspaceFileContent, commitWorkspaceImmediate]
  );

  const handleJumpToSymbol = useCallback(
    (fileName: string | undefined, line: number) => {
      const ws = workspaceRef.current;
      const target = fileName
        ? ws.files.find((f) => f.name.toLowerCase() === fileName.toLowerCase()) || activeWorkspaceFile
        : activeWorkspaceFile;
      if (target) {
        focusWorkspaceFileLine(target.id, line, 1);
      }
    },
    [activeWorkspaceFile, focusWorkspaceFileLine]
  );

  // Handle Custom Input Run (Runs target workspace .cpp file with custom/workspace input, NO comparison with secret test cases)
  const handleRunCustom = useCallback(async (overrideInput?: string) => {
    if (isExamLocked) return;
    flushCodeDraft();
    const targetFile = resolveTargetCppFile();
    const selectedWsInputFile = workspaceInputFileId
      ? workspaceRef.current.files.find((f) => f.id === workspaceInputFileId)
      : null;
    const inputToUse =
      typeof overrideInput === 'string'
        ? overrideInput
        : selectedWsInputFile
          ? selectedWsInputFile.content
          : customInput;
    if (typeof overrideInput === 'string') {
      userEditedCustomInputRef.current = true;
      setWorkspaceInputFileId('');
      setCustomInput(overrideInput);
    }
    setIsConsoleCollapsed(false);
    setIsRunningCustom(true);
    setActiveConsoleTab('custom');
    triggerVfxCheer('run');
    setCustomOutput('');
    setCustomOutputTotalBytes(undefined);
    setCustomOutputTruncated(false);
    setCustomExitCode(null);
    setCustomStderr('');
    setCustomError('');
    setCustomTime(null);
    setCustomMemory(null);
    setBuiltFileName(targetFile.name);

    const effCode = activeProblem.code;
    const effTimeLimit = activeProblem.timeLimit || 1000;
    const effMemoryLimit = activeProblem.memoryLimit || 256;
    const effInputFile = activeProblem.inputFile;
    const effOutputFile = activeProblem.outputFile;

    try {
      const res = await apiFetch(`${serverUrl}/api/custom-run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: targetFile.content,
          fileName: targetFile.name,
          extraHeaders: getWorkspaceExtraHeaders(),
          input: inputToUse,
          problemCode: effCode,
          inputFile: effInputFile,
          outputFile: effOutputFile,
          timeLimit: effTimeLimit,
          memoryLimit: effMemoryLimit,
        }),
      });

      const rawText = await res.text();
      let data: any = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }
      setIsRunningCustom(false);

      if (!res.ok) {
        setCustomError(data?.error || data?.message || `Lỗi máy chủ (${res.status})`);
        return;
      }

      if (!data || typeof data !== 'object') {
        setCustomError('Máy chủ trả về phản hồi không hợp lệ.');
        return;
      }

      if (typeof data.time === 'number' && Number.isFinite(data.time)) {
        setCustomTime(data.time);
      }
      if (typeof data.memory === 'number' && Number.isFinite(data.memory)) {
        setCustomMemory(data.memory);
      }
      if (typeof data.stdoutTotalBytes === 'number' && Number.isFinite(data.stdoutTotalBytes)) {
        setCustomOutputTotalBytes(data.stdoutTotalBytes);
      }
      setCustomOutputTruncated(Boolean(data.stdoutTruncated));

      if (data.status === 'CE') {
        const rawErr = data.stderr || data.error || 'Lỗi cú pháp';
        setCustomError(`COMPILATION ERROR (LỖI BIÊN DỊCH):\n${rawErr}`);
        setCustomExitCode(null);
        const ceDiags: CompilerDiagnostic[] = Array.isArray(data.diagnostics) ? data.diagnostics : [];
        setBuildStatus('CE');
        setBuildDiagnostics(ceDiags);
        setBuildRawLog(String(rawErr));
        setActiveDiagIndex(ceDiags.length > 0 ? 0 : -1);
      } else if (data.status === 'RE') {
        setCustomError(`RUNTIME ERROR (LỖI THỰC THI):\n${data.stderr || data.error || 'Chương trình dừng đột ngột (Segmentation fault / division by zero...)'}`);
        setCustomExitCode(typeof data.exitCode === 'number' ? data.exitCode : 1);
        setBuildStatus('OK');
        setBuildDiagnostics([]);
        if (data.stdout) setCustomOutput(data.stdout);
      } else if (data.status === 'TLE') {
        setCustomError(`TIME LIMIT EXCEEDED (QUÁ THỜI GIAN):\nChương trình chạy vượt quá giới hạn thời gian (${effTimeLimit}ms).`);
        setCustomExitCode(null);
        if (data.stdout) setCustomOutput(data.stdout);
      } else if (data.status === 'MLE') {
        setCustomError(`MEMORY LIMIT EXCEEDED (VƯỢT GIỚI HẠN BỘ NHỚ):\nChương trình sử dụng quá mức RAM (${effMemoryLimit}MB).`);
        setCustomExitCode(null);
        if (data.stdout) setCustomOutput(data.stdout);
      } else if (data.status === 'INFRASTRUCTURE_ERROR') {
        setCustomError(`INFRASTRUCTURE ERROR (LỖI HỆ THỐNG CHẤM):\n${data.stderr || data.error || 'Không thể khởi chạy trình biên dịch trên máy chủ.'}`);
        setCustomExitCode(null);
      } else if (data.status === 'WA') {
        setCustomError(`SAI ĐỊNH DẠNG / FILE I/O:\n${data.stderr || data.error || 'Chương trình chưa ghi đúng file output theo yêu cầu của đề bài.'}`);
        setCustomExitCode(typeof data.exitCode === 'number' ? data.exitCode : 0);
        if (data.stdout) setCustomOutput(data.stdout);
      } else {
        setCustomOutput(data.stdout ? String(data.stdout) : '(Chương trình không in ra gì)');
        setCustomExitCode(typeof data.exitCode === 'number' ? data.exitCode : 0);
        setBuildStatus('OK');
        setBuildDiagnostics([]);
        if (data.stderr && String(data.stderr).trim()) {
          setCustomStderr(String(data.stderr));
        }
        if (typeof data.time !== 'number' || !Number.isFinite(data.time)) {
          setCustomTime(0);
        }
        // Live freopen -> Workspace .out Auto-Writeback (syncs Monaco model if open!)
        const freopenOutName =
          typeof data.detectedFreopen?.outputFile === 'string'
            ? data.detectedFreopen.outputFile.split(/[/\\]/).pop()?.trim() || ''
            : '';
        if (!isExamLocked && freopenOutName) {
          const outText = typeof data.stdout === 'string' ? data.stdout : '';
          const curWs = workspaceRef.current;
          const existingOut = curWs.files.find(
            (f) => f.name.toLowerCase() === freopenOutName.toLowerCase()
          );
          if (existingOut) {
            updateWorkspaceFileContent(existingOut.id, outText, { fromEditor: false });
          } else {
            const added = addBlankWorkspaceFile(curWs, freopenOutName);
            if ('state' in added && added.createdFile) {
              const withContent: ProblemWorkspaceState = {
                ...added.state,
                activeFileId: curWs.activeFileId,
                files: added.state.files.map((f) =>
                  f.id === added.createdFile.id ? { ...f, content: outText } : f
                ),
              };
              commitWorkspaceImmediate(withContent);
            }
          }
        }
      }
    } catch (e: any) {
      setIsRunningCustom(false);
      setCustomError('Không thể gửi lệnh chạy thử tới máy chủ: ' + (e?.message || String(e)));
    }
  }, [
    flushCodeDraft,
    resolveTargetCppFile,
    getWorkspaceExtraHeaders,
    workspaceInputFileId,
    customInput,
    serverUrl,
    activeProblem.code,
    activeProblem.inputFile,
    activeProblem.outputFile,
    activeProblem.timeLimit,
    activeProblem.memoryLimit,
    isExamLocked,
    updateWorkspaceFileContent,
    commitWorkspaceImmediate,
  ]);

  // Handle Official Submission (Graded on server against secret test cases)
  const handleSubmitCode = useCallback(async () => {
    if (isExamLocked) return;
    flushCodeDraft();
    if (!user) {
      showUiToast('error', 'Vui lòng đăng nhập trước khi nộp bài');
      return;
    }

    // Chế độ Olympic Truyền Thống: không nộp lẻ từng bài giữa giờ — lưu nháp và nộp tập trung cuối giờ
    if (contestId && !virtualSessionId && activeScoringMode === 'OLYMPIC_LATEST') {
      showUiToast(
        'info',
        'Đã lưu bài làm cục bộ! Trong chế độ Olympic Truyền Thống, bạn sẽ nộp tập trung toàn bộ bài thi qua giao diện Thu Bài khi bấm "Thu Bài & Nộp Thi" hoặc khi hết giờ.'
      );
      return;
    }

    setIsConsoleCollapsed(false);
    setIsSubmitting(true);
    setActiveConsoleTab('result');
    triggerVfxCheer('submit');
    const totalExpectedTests = problem.testCount || 1;
    setJudgeProgress({ current: 0, total: totalExpectedTests, message: 'Đang gửi code lên máy chủ chấm...' });

    try {
      const res = await apiFetch(`${serverUrl}/api/submissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemId: problem.id,
          code: codeRef.current,
          contestId: contestId || undefined,
          virtualSessionId: virtualSessionId || undefined
        })
      });

      if (res.ok) {
        const sub = await res.json();
        setCurrentSubmission(sub);
        fetchProblemHistory();
        if (sub.mode === 'batch') {
          setIsSubmitting(false);
          setJudgeProgress(null);
        } else {
          // Non-blocking submission: 2s cooldown prevents accidental double-click,
          // while judge progress updates live in the background without locking student
          setTimeout(() => {
            setIsSubmitting(false);
          }, 2000);
        }
      } else {
        const errData = await res.json().catch(() => ({}));
        setIsSubmitting(false);
        setJudgeProgress(null);
        showUiToast('error', errData.error || 'Lỗi khi gửi bài nộp');
      }
    } catch (e: any) {
      setIsSubmitting(false);
      setJudgeProgress(null);
      showUiToast('error', 'Không thể kết nối máy chủ nộp bài: ' + e.message);
    }
  }, [isExamLocked, flushCodeDraft, user, problem.testCount, problem.id, serverUrl, contestId, virtualSessionId, fetchProblemHistory, showUiToast]);

  const handleToggleTestDetail = async (idx: number, detail: any) => {
    if (expandedTestIdx === idx) {
      setExpandedTestIdx(null);
      return;
    }
    setExpandedTestIdx(idx);

    if (currentSubmission?.canViewDetails && detail.input === undefined && currentSubmission.id) {
      const testIndex = detail.testIndex || (idx + 1);
      setLoadingFullTestIdx(idx);
      try {
        const res = await apiFetch(`${serverUrl}/api/submissions/${currentSubmission.id}/full-test/${testIndex}`);
        const data = await res.json();
        if (data && !data.error && data.test) {
          setCurrentSubmission(prev => {
            if (!prev || !prev.details) return prev;
            const newDetails = [...prev.details];
            newDetails[idx] = {
              ...newDetails[idx],
              input: data.test.input,
              userOutput: data.test.userOutput,
              expectedOutput: data.test.expectedOutput,
              diff: data.test.diff,
              diffTruncated: data.test.diffTruncated
            };
            return { ...prev, details: newDetails };
          });
        }
      } catch (err) {
        console.error('Failed to fetch full test details:', err);
      } finally {
        setLoadingFullTestIdx(null);
      }
    }
  };

  const copyToClipboard = (text: string, type: 'in' | 'out', idx: number) => {
    navigator.clipboard.writeText(text);
    setCopiedSampleIdx({ type, idx });
    setTimeout(() => setCopiedSampleIdx(null), 1500);
  };

  const loadSampleToCustomRun = (sampleInput: string) => {
    setCustomInput(sampleInput);
    setIsConsoleCollapsed(false);
    setActiveConsoleTab('custom');
  };

  // Developer Snippet Helpers (Insert Freopen / CP Template / Reset)
  const handleInsertFreopen = () => {
    const inpFile = problem.inputFile || `${problem.code.toLowerCase()}.inp`;
    const outFile = problem.outputFile || `${problem.code.toLowerCase()}.out`;
    const freopenLines = `    freopen("${inpFile}", "r", stdin);\n    freopen("${outFile}", "w", stdout);\n`;
    const current = codeRef.current || '';
    if (current.includes(inpFile)) return;
    const mainMatch = current.match(/int\s+main\s*\([^)]*\)\s*\{/);
    let updated = current;
    if (mainMatch && mainMatch.index !== undefined) {
      const insertPos = mainMatch.index + mainMatch[0].length;
      updated = current.slice(0, insertPos) + '\n' + freopenLines + current.slice(insertPos);
    } else {
      updated = `// ${inpFile} -> ${outFile}\n` + freopenLines + current;
    }
    handleOpenWorkspaceFile(workspaceRef.current.mainSubmissionFileId);
    handleCodeChange(updated);
  };

  const handleInsertCpTemplate = () => {
    const inpFile = problem.inputFile || `${problem.code.toLowerCase()}.inp`;
    const outFile = problem.outputFile || `${problem.code.toLowerCase()}.out`;
    const needFreopen = problem.ioMode === 'freopen' || contestInfo?.requireFreopen;
    const cpCode = `#include <bits/stdc++.h>
using namespace std;

#define ll long long
#define endl '\\n'

void solve() {
    // Viết thuật toán giải bài ${problem.code} tại đây

}

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);
${needFreopen ? `    freopen("${inpFile}", "r", stdin);\n    freopen("${outFile}", "w", stdout);\n` : ''}    solve();
    return 0;
}
`;
    if (!confirmCpTemplate && codeRef.current && codeRef.current.trim() !== defaultTemplate.trim()) {
      setConfirmCpTemplate(true);
      return;
    }
    setConfirmCpTemplate(false);
    handleOpenWorkspaceFile(workspaceRef.current.mainSubmissionFileId);
    handleCodeChange(cpCode);
    showUiToast('success', 'Đã chèn khung chuẩn Competitive Programming.');
  };

  const handleResetCode = () => {
    if (!confirmResetCode) {
      setConfirmResetCode(true);
      return;
    }
    setConfirmResetCode(false);
    const initial = (problem.loai_bai === 'tim_loi' && problem.code_loi)
      ? problem.code_loi
      : (problem.sampleCode || defaultTemplate);
    handleOpenWorkspaceFile(workspaceRef.current.mainSubmissionFileId);
    handleCodeChange(initial);
    showUiToast('info', 'Đã khôi phục code về mặc định ban đầu.');
  };

  const fetchHintInfo = async () => {
    setLoadingHints(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/anti-rote/problems/${problem.id}/hint-info`);
      if (res.ok) {
        setHintInfo(await res.json());
      }
    } catch (e) {} finally {
      setLoadingHints(false);
    }
  };

  const handleOpenHintModal = () => {
    setHintError('');
    setConfirmHintMuc(null);
    fetchHintInfo();
    setShowHintsModal(true);
  };

  const handleUnlockHint = async (muc: number) => {
    setConfirmHintMuc(null);
    setHintError('');
    setUnlockingHintMuc(muc);
    try {
      const res = await apiFetch(`${serverUrl}/api/anti-rote/problems/${problem.id}/hints`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ muc })
      });
      const data = await res.json();
      if (res.ok) {
        fetchHintInfo();
      } else {
        setHintError(data.error || 'Không thể mở gợi ý');
      }
    } catch (err: any) {
      setHintError('Lỗi: ' + err.message);
    } finally {
      setUnlockingHintMuc(null);
    }
  };

  const handleCopyAllCode = () => {
    const active = workspaceRef.current.files.find((f) => f.id === workspaceRef.current.activeFileId);
    navigator.clipboard.writeText(active?.content ?? codeRef.current ?? '');
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  // Vertical resize handler for Bottom Console Drawer
  const handleConsoleDragStart = (e: React.PointerEvent) => {
    e.preventDefault();
    setIsDraggingConsole(true);
    if (isConsoleCollapsed) setIsConsoleCollapsed(false);

    const onPointerMove = (moveEvent: PointerEvent) => {
      if (!rightPaneRef.current) return;
      const rect = rightPaneRef.current.getBoundingClientRect();
      const newHeight = Math.round(rect.bottom - moveEvent.clientY);
      const maxAllowed = Math.max(240, Math.floor(rect.height * 0.72));
      const clamped = Math.max(150, Math.min(maxAllowed, newHeight));
      setConsoleHeightPx(clamped);
      try { localStorage.setItem('schooljudge_console_height', String(clamped)); } catch (err) {}
    };

    const onPointerUp = () => {
      setIsDraggingConsole(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  // Format seconds to HH:MM:SS
  const formatTime = (secs: number | null | undefined) => {
    if (secs === null || secs === undefined || secs < 0) return '00:00:00';
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleManualSave = useCallback(() => {
    flushCodeDraft();
    const now = new Date();
    const pad = (n: number) => n < 10 ? '0' + n : n;
    setCodeSaveStatus(`Đã lưu thành công ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`);
  }, [flushCodeDraft]);

  // Load large .inp / .txt file (up to 5 MB) into Custom Input without freezing DOM
  const handleLoadInpFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setCustomError('File input quá lớn (tối đa 5 MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const txt = String(reader.result ?? '');
      userEditedCustomInputRef.current = true;
      setCustomInput(txt);
      setCustomInputFileName(file.name);
      setForceEditLargeInput(false);
      setCustomError('');
    };
    reader.readAsText(file, 'utf-8');
  };

  // Built-In Stress Test Engine (100% Self-Written Workspace .cpp Files — ZERO Pre-Filled Templates!)
  const handleRunStressTest = useCallback(async () => {
    if (isExamLocked) return;
    flushCodeDraft();
    const ws = workspaceRef.current;
    const solFile =
      ws.files.find((f) => f.id === (stressSolutionFileId || ws.mainSubmissionFileId)) ||
      ws.files.find((f) => f.id === ws.mainSubmissionFileId);
    const bruteFile = ws.files.find((f) => f.id === stressBruteFileId);
    const genFile = ws.files.find((f) => f.id === stressGenFileId);

    if (!solFile || !solFile.content.trim()) {
      setStressError('File lời giải (Solution) đang trống — vui lòng viết code trước khi đối chứng.');
      return;
    }
    if (!bruteFile || !bruteFile.content.trim()) {
      setStressError('Vui lòng tự tạo & chọn File code trâu (.cpp) có nội dung trước khi đối chứng.');
      return;
    }
    if (!genFile || !genFile.content.trim()) {
      setStressError('Vui lòng tự tạo & chọn File sinh test (.cpp) có nội dung trước khi đối chứng.');
      return;
    }
    setIsConsoleCollapsed(false);
    setActiveConsoleTab('stress');
    setIsRunningStress(true);
    setStressError('');
    setStressResult(null);

    try {
      const res = await apiFetch(`${serverUrl}/api/stress-test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          solutionCode: solFile.content,
          bruteCode: bruteFile.content,
          genCode: genFile.content,
          numTests: stressNumTests,
          stopOnFirstFail: stressStopOnFirst,
          timeLimit: Math.min(2000, activeProblem.timeLimit || 1000),
          memoryLimit: Math.min(256, activeProblem.memoryLimit || 256),
          problemCode: activeProblem.code,
          inputFile: activeProblem.inputFile,
          outputFile: activeProblem.outputFile,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStressError(data?.error || data?.message || `Lỗi máy chủ (${res.status})`);
      } else {
        setStressResult(data);
      }
    } catch (err: any) {
      setStressError(err?.message || 'Không thể kết nối máy chủ để chạy Sinh Test.');
    } finally {
      setIsRunningStress(false);
    }
  }, [
    isExamLocked,
    flushCodeDraft,
    stressSolutionFileId,
    stressBruteFileId,
    stressGenFileId,
    stressNumTests,
    stressStopOnFirst,
    serverUrl,
    activeProblem.timeLimit,
    activeProblem.memoryLimit,
    activeProblem.code,
    activeProblem.inputFile,
    activeProblem.outputFile,
  ]);

  const handleLoadCounterexampleToCustomRun = (inputText: string) => {
    userEditedCustomInputRef.current = true;
    setWorkspaceInputFileId('');
    setCustomInput(inputText);
    setCustomInputFileName('counterexample.inp');
    setForceEditLargeInput(false);
    setActiveConsoleTab('custom');
    setIsConsoleCollapsed(false);
  };

  // Single-Input Live Generator Preview (POST /api/stress-test/preview-gen using student's self-written Generator file)
  const handlePreviewGenerator = useCallback(async () => {
    if (isExamLocked) return;
    flushCodeDraft();
    const ws = workspaceRef.current;
    const genFile = ws.files.find((f) => f.id === stressGenFileId);
    if (!genFile || !genFile.content.trim()) {
      const msg = 'Vui lòng tự tạo & chọn File sinh test (.cpp) có code trước khi sinh thử Input.';
      setStressError(msg);
      setGenPreviewStatus({ type: 'err', text: `✗ ${msg}` });
      return;
    }
    setIsPreviewingGen(true);
    setStressError('');
    setGenPreviewStatus(null);
    const seedToUse = Number.isFinite(genPreviewSeed) ? Math.trunc(genPreviewSeed) : 42;
    try {
      const res = await apiFetch(`${serverUrl}/api/stress-test/preview-gen`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          genCode: genFile.content,
          seed: seedToUse,
          timeLimit: Math.min(2000, activeProblem.timeLimit || 1000),
          memoryLimit: Math.min(256, activeProblem.memoryLimit || 256),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const errMsg = data?.error || data?.message || `Lỗi máy chủ (${res.status})`;
        setStressError(errMsg);
        setGenPreviewStatus({ type: 'err', text: `✗ ${errMsg}` });
        return;
      }
      if (data?.status === 'OK') {
        const resolvedSeed = typeof data.seed === 'number' ? data.seed : seedToUse;
        userEditedCustomInputRef.current = true;
        setWorkspaceInputFileId('');
        setCustomInput(String(data.input ?? ''));
        setCustomInputFileName(`gen_seed_${resolvedSeed}.inp`);
        setForceEditLargeInput(false);
        setIsConsoleCollapsed(false);
        setActiveConsoleTab('custom');
        setGenPreviewSeed(resolvedSeed + 1);
        setGenPreviewStatus({
          type: 'ok',
          text: `✓ Đã sinh Input Seed #${resolvedSeed}${typeof data.timeMs === 'number' ? ` (${data.timeMs}ms)` : ''}`,
        });
      } else {
        const errMsg = data?.error || data?.stderr || `Lỗi chạy ${genFile.name} (${data?.status || 'GEN_ERROR'})`;
        setStressError(errMsg);
        setGenPreviewStatus({ type: 'err', text: `✗ ${errMsg}` });
      }
    } catch (err: any) {
      const errMsg = err?.message || 'Không thể kết nối máy chủ để sinh thử Input.';
      setStressError(errMsg);
      setGenPreviewStatus({ type: 'err', text: `✗ ${errMsg}` });
    } finally {
      setIsPreviewingGen(false);
    }
  }, [isExamLocked, stressGenFileId, genPreviewSeed, serverUrl, activeProblem.timeLimit, activeProblem.memoryLimit]);

  // External IDE Policy Guard
  const isExternalIdeBlockedByPolicy = Boolean(
    isExamLocked || (effectiveContestId && !isVirtualSession && (contestInfo as any)?.allowExternalIde === false)
  );

  // Bidirectional Electron IDE Bridge: listen to Ctrl+S from Sublime / Code::Blocks / Dev-C++ / VS Code
  useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api?.onIdeFileChanged) return;
    const unsub = api.onIdeFileChanged((ev: { fileKind: string; content: string; problemCode?: string }) => {
      if (!ev || typeof ev.content !== 'string') return;
      if (ev.fileKind === 'solution') {
        ideIncomingEchoRef.current = true;
        handleCodeChange(ev.content);
        window.setTimeout(() => {
          ideIncomingEchoRef.current = false;
        }, 250);
      } else if (ev.fileKind === 'gen' && stressGenFileId) {
        updateWorkspaceFileContent(stressGenFileId, ev.content);
      } else if (ev.fileKind === 'brute' && stressBruteFileId) {
        updateWorkspaceFileContent(stressBruteFileId, ev.content);
      }
      setIdeSyncSession((prev) => (prev ? { ...prev, lastSyncedAt: new Date().toLocaleTimeString() } : prev));
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [handleCodeChange, updateWorkspaceFileContent, stressGenFileId, stressBruteFileId]);

  // Bidirectional Electron IDE Bridge: listen to Floating Companion HUD buttons & Sublime Ctrl+B plugin!
  useEffect(() => {
    const api = (window as any).electronAPI;
    if (!api?.onIdeCompanionAction) return;
    const unsub = api.onIdeCompanionAction((ev: { action: string }) => {
      if (!ev?.action || isExamLocked) return;
      if (ev.action === 'submit') {
        if (!isSubmitting && !isRunningCustom) {
          void handleSubmitCode();
        }
      } else if (ev.action === 'run') {
        if (!isSubmitting && !isRunningCustom) {
          void handleRunCustom();
        }
      } else if (ev.action === 'stress') {
        setActiveConsoleTab('stress');
        setIsConsoleCollapsed(false);
        if (!isRunningStress) {
          void handleRunStressTest();
        }
      }
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [isExamLocked, isSubmitting, isRunningCustom, isRunningStress, handleSubmitCode, handleRunCustom, handleRunStressTest]);

  // Sync Monaco edits back to external IDE workspace (debounced 400ms, echo-guarded)
  useEffect(() => {
    if (!ideSyncSession?.active || ideIncomingEchoRef.current) return;
    const api = (window as any).electronAPI;
    if (!api?.syncCodeToExternalIde) return;
    if (ideSyncTimerRef.current) clearTimeout(ideSyncTimerRef.current);
    ideSyncTimerRef.current = setTimeout(() => {
      void api.syncCodeToExternalIde({ fileKind: 'solution', content: code }).catch(() => {});
    }, 400);
    return () => {
      if (ideSyncTimerRef.current) clearTimeout(ideSyncTimerRef.current);
    };
  }, [code, ideSyncSession?.active]);

  // Keep Always-On-Top Floating Companion HUD updated with live grading progress & verdict!
  useEffect(() => {
    if (!ideSyncSession?.active) return;
    const api = (window as any).electronAPI;
    if (!api?.updateIdeCompanionState) return;
    let statusText = ideSyncSession.lastSyncedAt ? `Đã đồng bộ ${ideSyncSession.lastSyncedAt}` : 'Đang đồng bộ 2 chiều';
    let tone: 'idle' | 'ac' | 'wa' | 'busy' = 'idle';
    if (isSubmitting || judgeProgress) {
      statusText = judgeProgress?.message || 'Đang chấm bài...';
      tone = 'busy';
    } else if (isRunningCustom) {
      statusText = 'Đang chạy thử...';
      tone = 'busy';
    } else if (isRunningStress) {
      statusText = 'Đang sinh test...';
      tone = 'busy';
    } else if (currentSubmission) {
      if (currentSubmission.status === 'AC') {
        statusText = `✓ AC ${currentSubmission.score}đ (${currentSubmission.executionTime}ms)`;
        tone = 'ac';
      } else if (['WA', 'TLE', 'MLE', 'RE', 'CE'].includes(currentSubmission.status)) {
        statusText = `✗ ${currentSubmission.status} (${currentSubmission.score}đ)`;
        tone = 'wa';
      }
    }
    void api.updateIdeCompanionState({
      problemCode: activeProblem.code || problem.code,
      statusText,
      tone,
    });
  }, [
    ideSyncSession?.active,
    ideSyncSession?.lastSyncedAt,
    isSubmitting,
    isRunningCustom,
    isRunningStress,
    judgeProgress,
    currentSubmission,
    activeProblem.code,
    problem.code,
  ]);

  // Keep Monaco command refs synced to latest handlers & busy/lock guards
  useEffect(() => {
    runCustomShortcutRef.current = () => {
      if (!isRunningCustom && !isSubmitting && !isExamLocked) {
        void handleRunCustom();
      }
    };
    submitShortcutRef.current = () => {
      if (!isSubmitting && !isRunningCustom && !isExamLocked) {
        void handleSubmitCode();
      }
    };
    buildCheckShortcutRef.current = () => {
      if (!isSubmitting && buildStatus !== 'BUILDING' && !isExamLocked) {
        void handleBuildCheck();
      }
    };
    prevErrorShortcutRef.current = () => {
      if (!isExamLocked) handlePrevError();
    };
    nextErrorShortcutRef.current = () => {
      if (!isExamLocked) handleNextError();
    };
  }, [
    handleRunCustom,
    handleSubmitCode,
    handleBuildCheck,
    handlePrevError,
    handleNextError,
    isRunningCustom,
    isSubmitting,
    buildStatus,
    isExamLocked,
  ]);

  // Global Real-IDE shortcuts: Ctrl+S (Save), Ctrl+F9 (Build), Ctrl+F10 / Ctrl+Enter / Ctrl+B / F9 (Run),
  // Ctrl+Shift+Enter / Ctrl+Shift+B (Submit), Alt+F1 / Alt+F2 (Prev/Next Error), F11 (Dev-C++ only),
  // Alt+1/2/3 (Statement / Full IDE / Split), Alt+Q (Quick-Peek Statement), Ctrl+` (Console), Ctrl+Shift+E (Sidebar), Esc (Close Peek)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Allow Escape to dismiss local modals before skipping IDE shortcuts
      if (e.key === 'Escape') {
        if (showHintsModal) {
          e.preventDefault();
          setShowHintsModal(false);
          setConfirmHintMuc(null);
          return;
        }
        if (isFullExamOpen) {
          e.preventDefault();
          setIsFullExamOpen(false);
          return;
        }
      }
      // Skip IDE shortcuts while any modal/drawer overlay is open
      if (
        isIdeCustomizerOpen ||
        isQuickCreateFileOpen ||
        isQuickOpenModalOpen ||
        isStressGuideOpen ||
        isExternalIdeOpen ||
        isFullExamOpen ||
        showHintsModal
      ) {
        return;
      }
      const keyLower = e.key.toLowerCase();
      if (e.key === 'Escape' && isPeekStatementOpen) {
        e.preventDefault();
        setIsPeekStatementOpen(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && keyLower === 's') {
        e.preventDefault();
        handleManualSave();
        return;
      }
      // Skip non-Ctrl+S shortcuts when typing inside non-Monaco form controls
      const targetEl = e.target instanceof HTMLElement ? e.target : null;
      if (targetEl && !targetEl.closest('.monaco-editor')) {
        const tag = targetEl.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || targetEl.isContentEditable) {
          return;
        }
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === '1') {
        e.preventDefault();
        handleChangeViewMode('statement');
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === '2') {
        e.preventDefault();
        handleChangeViewMode('full-ide');
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key === '3') {
        e.preventDefault();
        handleChangeViewMode('split');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && keyLower === 'p') {
        e.preventDefault();
        openQuickOpenModal('files');
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && keyLower === 'f') {
        e.preventDefault();
        openQuickOpenModal('search');
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && keyLower === 'q') {
        e.preventDefault();
        handleTogglePeekStatement();
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && keyLower === 'n') {
        e.preventDefault();
        if (!isExamLocked) {
          openInlineNewFileCreator('.cpp', null);
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.code === 'Backquote' || e.key === '`')) {
        e.preventDefault();
        setIsConsoleCollapsed((prev) => !prev);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && keyLower === 'e') {
        e.preventDefault();
        updateIdeSettings({ ...ideSettings, showSidebar: !ideSettings.showSidebar });
        return;
      }
      if (e.altKey && e.key === 'F1') {
        e.preventDefault();
        if (!isExamLocked) handlePrevError();
      } else if (e.altKey && e.key === 'F2') {
        e.preventDefault();
        if (!isExamLocked) handleNextError();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'F9') {
        e.preventDefault();
        if (!isSubmitting && buildStatus !== 'BUILDING' && !isExamLocked) {
          void handleBuildCheck();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'F10') {
        e.preventDefault();
        if (!isRunningCustom && !isSubmitting && !isExamLocked) {
          void handleRunCustom();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'Enter' || keyLower === 'b')) {
        e.preventDefault();
        if (!isSubmitting && !isRunningCustom && !isExamLocked) {
          handleSubmitCode();
        }
      } else if (((e.ctrlKey || e.metaKey) && (e.key === 'Enter' || keyLower === 'b')) || e.key === 'F9' || (ideSettings.skin === 'devcpp' && e.key === 'F11')) {
        e.preventDefault();
        if (!isRunningCustom && !isSubmitting && !isExamLocked) {
          handleRunCustom();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleManualSave,
    handleBuildCheck,
    handleRunCustom,
    handleSubmitCode,
    handlePrevError,
    handleNextError,
    handleChangeViewMode,
    handleTogglePeekStatement,
    updateIdeSettings,
    ideSettings,
    isPeekStatementOpen,
    isSubmitting,
    isRunningCustom,
    buildStatus,
    isExamLocked,
    isIdeCustomizerOpen,
    isQuickCreateFileOpen,
    isQuickOpenModalOpen,
    isStressGuideOpen,
    isExternalIdeOpen,
    isFullExamOpen,
    showHintsModal,
    openInlineNewFileCreator,
    openQuickOpenModal,
  ]);

  // Safe sample list (strictly from problem.samples, NEVER raw testcases)
  const samples = activeProblem.samples || problem.samples || [];

  // Automatic Sample Verification when running custom input that matches a public sample input
  const matchedSampleCheck = useMemo(() => {
    if (!customOutput || customOutput === '(Chương trình không in ra gì)' || customError || isRunningCustom) return null;
    const normalizeLines = (s: string) =>
      s.replace(/\r\n/g, '\n').split('\n').map(l => l.trimEnd()).join('\n').trim();
    const normalizedInput = normalizeLines(customInput);
    if (!normalizedInput) return null;
    const idx = samples.findIndex(s => normalizeLines(s.input || '') === normalizedInput);
    if (idx === -1) return null;
    const expected = normalizeLines(samples[idx].output || '');
    const actual = normalizeLines(customOutput);
    return {
      sampleIndex: idx + 1,
      isMatch: expected === actual,
      expectedOutput: samples[idx].output || ''
    };
  }, [customInput, customOutput, customError, isRunningCustom, samples]);

  // Best score achieved by student on this problem
  const bestSubmissionScore = useMemo(() => {
    if (problemSubmissions.length === 0) return null;
    return Math.max(...problemSubmissions.map(s => s.score || 0));
  }, [problemSubmissions]);

  // Derived In-App Pro IDE Studio chrome tokens, layout flags & live C++17 Symbol Index
  const activeSkinPreset = IDE_SKIN_PRESET_MAP[ideSettings.skin] || IDE_SKIN_PRESET_MAP.modern;
  const ideSurfaceTheme = getIdeSurfaceThemeKey(ideSettings.skin, ideSettings.colorScheme);
  const isLightSurface =
    ideSurfaceTheme === 'codeblocks-classic' ||
    ideSurfaceTheme === 'devcpp-classic' ||
    ideSurfaceTheme === 'cozy-pastel' ||
    ideSurfaceTheme === 'light';
  const isLightChrome = ideSurfaceTheme === 'auto' ? activeSkinPreset.chrome.isLightChrome : isLightSurface;
  const isSublime3Col = ideSettings.layout === 'sublime-3col';
  const solutionFileName = mainSubmissionFile?.name || `${(activeProblem.code || problem.code || 'solution').toLowerCase()}.cpp`;
  const activeFileName = activeWorkspaceFile?.name || solutionFileName;
  const activeCppFileName = resolveTargetCppFile()?.name || solutionFileName;
  const resolvedContestTitle = contestTitle || contestInfo?.title || currentSubmission?.contestTitle;
  const contestFolderName = useMemo(
    () => formatContestFolderName(resolvedContestTitle, activeProblem.code || problem.code),
    [resolvedContestTitle, activeProblem.code, problem.code]
  );
  const contestProblemNodes: ContestProblemNode[] = useMemo(() => {
    return contestProblems.map((cp) => {
      const cpId = cp.id;
      const isActive = cpId === (activeProblem?.id || problem.id);
      const maxPts = typeof cp.points === 'number' ? cp.points : isActive ? effPoints : 100;
      let best: number | null = typeof (cp as any).bestScore === 'number' ? (cp as any).bestScore : null;
      let solved = Boolean((cp as any).isSolved || (cp as any).solved);
      if (isActive && bestSubmissionScore !== null) {
        best = best !== null ? Math.max(best, bestSubmissionScore) : bestSubmissionScore;
      }
      if (best !== null && maxPts > 0 && best >= maxPts) {
        solved = true;
      }
      return {
        id: cpId,
        code: cp.code || cp.name || 'PROB',
        title: cp.title || cp.name || cp.code || 'Bài tập',
        points: maxPts,
        bestScore: best,
        isSolved: solved,
      };
    });
  }, [contestProblems, activeProblem?.id, problem.id, effPoints, bestSubmissionScore]);

  const splitViewClassName =
    viewMode === 'full-ide'
      ? isPeekStatementOpen
        ? 'ide-view-full-ide ide-peek-open'
        : 'ide-view-full-ide'
      : viewMode === 'statement'
        ? 'ide-view-statement'
        : 'ide-view-split';

  const workspaceCppFiles = useMemo(() => workspace.files.filter((f) => f.kind === 'source'), [workspace.files]);
  const workspaceSourceAndHeaderFiles = useMemo(
    () => workspace.files.filter((f) => f.kind === 'source' || f.kind === 'header'),
    [workspace.files]
  );
  const workspaceDataFiles = useMemo(
    () => workspace.files.filter((f) => f.kind === 'input' || f.kind === 'output' || f.kind === 'text'),
    [workspace.files]
  );
  const openTabFiles = useMemo(
    () =>
      workspace.openTabIds
        .map((id) => workspace.files.find((f) => f.id === id))
        .filter((f): f is WorkspaceFile => Boolean(f)),
    [workspace.openTabIds, workspace.files]
  );
  const symbolIndex: CppWorkspaceSymbolIndex = useMemo(() => {
    if (symbolsViewMode === 'current') {
      if (activeWorkspaceFile.kind !== 'source' && activeWorkspaceFile.kind !== 'header') {
        return { structs: [], functions: [], globals: [], locals: [], macros: [], typeAliases: {} };
      }
      return scanCppSymbols(activeWorkspaceFile.content, activeWorkspaceFile.name);
    }
    return scanWorkspaceCppSymbols(
      workspaceSourceAndHeaderFiles.map((f) => ({ name: f.name, content: f.content }))
    );
  }, [symbolsViewMode, activeWorkspaceFile, workspaceSourceAndHeaderFiles]);

  const buildErrorCount = useMemo(
    () => buildDiagnostics.filter((d) => d.severity === 'error').length,
    [buildDiagnostics]
  );
  const buildWarningCount = useMemo(
    () => buildDiagnostics.filter((d) => d.severity === 'warning').length,
    [buildDiagnostics]
  );

  const hasPolarityOverride =
    ideSurfaceTheme !== 'auto' && isLightSurface !== activeSkinPreset.chrome.isLightChrome;

  const ideChromeStyle = useMemo(
    () =>
      (hasPolarityOverride
        ? {
            '--ide-bg': 'var(--ccj-surface-container-lowest, var(--bg-code))',
            '--ide-toolbar-bg': 'var(--ccj-surface-container, var(--bg-surface-elevated))',
            '--ide-sidebar-bg': 'var(--ccj-surface-container-low, var(--bg-surface))',
            '--ide-sidebar-text': 'var(--ccj-on-surface, var(--text-main))',
            '--ide-sidebar-active-bg': 'var(--primary-subtle)',
            '--ide-sidebar-active-text': 'var(--ccj-primary, var(--primary))',
            '--ide-tab-bg': 'var(--ccj-surface-container, var(--bg-surface-elevated))',
            '--ide-tab-active-bg': 'var(--ccj-surface-container-lowest, var(--bg-code))',
            '--ide-accent': 'var(--ccj-primary, var(--primary))',
            '--ide-accent-secondary': 'var(--ccj-secondary, var(--accent-cyan))',
            '--ide-fg': 'var(--ccj-on-surface, var(--text-main))',
            '--ide-border': 'var(--ccj-outline-variant, var(--border-subtle))',
            '--ide-statusbar-bg': 'var(--ccj-surface-container, var(--bg-surface-elevated))',
            '--ide-statusbar-fg': 'var(--ccj-on-surface-variant, var(--text-secondary))',
          }
        : {
            '--ide-bg': activeSkinPreset.chrome.editorBg,
            '--ide-toolbar-bg': activeSkinPreset.chrome.toolbarBg,
            '--ide-sidebar-bg': activeSkinPreset.chrome.sidebarBg,
            '--ide-sidebar-text': activeSkinPreset.chrome.sidebarText,
            '--ide-sidebar-active-bg': activeSkinPreset.chrome.sidebarActiveBg,
            '--ide-sidebar-active-text': activeSkinPreset.chrome.sidebarActiveText,
            '--ide-tab-bg': activeSkinPreset.chrome.toolbarBg,
            '--ide-tab-active-bg': activeSkinPreset.chrome.editorBg,
            '--ide-accent': activeSkinPreset.chrome.accent,
            '--ide-accent-secondary': activeSkinPreset.chrome.accentSecondary,
            '--ide-fg': activeSkinPreset.chrome.toolbarText,
            '--ide-border': activeSkinPreset.chrome.toolbarBorder,
            '--ide-statusbar-bg': activeSkinPreset.chrome.statusBarBg,
            '--ide-statusbar-fg': activeSkinPreset.chrome.statusBarText,
          }) as React.CSSProperties,
    [activeSkinPreset, hasPolarityOverride]
  );

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: 'var(--ccj-surface, var(--bg-app))', color: 'var(--ccj-on-surface, var(--text-main))', fontFamily: "var(--ccj-font-sans, 'Instrument Sans', var(--font-sans))", position: 'relative' }}>
      {/* Remote Exam Lock Overlay */}
      <ExamLockOverlay
        isLocked={isExamLocked}
        reason={examLockReason}
        lockedAt={examLockedAt}
      />

      {/* Offline / Disconnected Reconnect Banner */}
      {!isConnected && (
        <div style={{ padding: '6px 12px 0', flexShrink: 0, zIndex: 31 }}>
          <StatusBanner
            variant="error"
            title={`Mất kết nối tới máy chủ${serverUrl ? ` (${serverUrl})` : ''}`}
            message={
              codeSaveStatus
                ? `Bản nháp cục bộ vẫn được lưu an toàn (${codeSaveStatus}).`
                : 'Bản nháp cục bộ vẫn được lưu trên máy của bạn.'
            }
            retryCount={offlineRetryCount}
            isRetrying={isRetryingConnection}
            actionLabel="Thử kết nối lại"
            onAction={() => void handleRetryConnection()}
          />
        </div>
      )}

      {/* Teacher Remote Alert Banner */}
      {teacherAlert && (
        <div style={{
          background: teacherAlert.level === 'urgent' ? 'linear-gradient(90deg, #ef4444 0%, #b91c1c 100%)' : 'linear-gradient(90deg, #f59e0b 0%, #d97706 100%)',
          color: '#fff',
          padding: '8px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.88rem',
          fontWeight: 600,
          zIndex: 30,
          boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
          animation: 'slideDown 0.2s ease-out'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={18} />
            <span><strong>[{teacherAlert.from}]:</strong> {teacherAlert.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setTeacherAlert(null)}
            style={{ background: 'rgba(0,0,0,0.2)', border: 'none', color: '#fff', cursor: 'pointer', padding: '3px 10px', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 600 }}
          >
            Đã hiểu ✕
          </button>
        </div>
      )}

      {/* 1. UNIFIED 40px REAL-IDE COMMAND BAR */}
      <IdeUnifiedTopBar
        onBack={onBack}
        backLabel={backLabel || (contestId ? 'Quay lại Kỳ thi' : 'Quay lại Danh sách')}
        isOfficialContest={isOfficialExamMode}
        isVirtualSession={Boolean(isVirtualSession)}
        contestTitle={resolvedContestTitle}
        contestFolderName={contestFolderName}
        problemCode={activeProblem.code || problem.code || 'PROB'}
        problemTitle={activeProblem.title || problem.title || ''}
        remainingSeconds={remainingSeconds}
        viewMode={viewMode}
        onChangeViewMode={handleChangeViewMode}
        isPeekStatementOpen={isPeekStatementOpen}
        onTogglePeekStatement={handleTogglePeekStatement}
        skin={ideSettings.skin}
        onSelectSkin={handleSelectSkin}
        mainSubmissionFileName={solutionFileName}
        activeCppFileName={activeCppFileName}
        isBuilding={buildStatus === 'BUILDING'}
        isRunningCustom={isRunningCustom}
        isSubmitting={isSubmitting}
        isExamLocked={isExamLocked}
        buildErrorCount={buildErrorCount}
        onBuild={() => void handleBuildCheck()}
        onRun={() => void handleRunCustom()}
        onSubmit={() => void handleSubmitCode()}
        onManualSave={handleManualSave}
        onOpenHints={!isOfficialExamMode ? handleOpenHintModal : undefined}
        onOpenCustomizer={() => setIsIdeCustomizerOpen(true)}
        onOpenVfxStudio={!isOfficialExamMode ? openVfxStudioModal : undefined}
        onFinishExam={onFinishExam}
        onFinishVirtualSession={onFinishVirtualSession}
      />

      {antiCheatWarning && (
        <div
          style={{
            padding: '4px 14px',
            background: 'rgba(244, 63, 94, 0.16)',
            borderBottom: '1px solid rgba(244, 63, 94, 0.35)',
            color: 'var(--accent-rose)',
            fontSize: '0.73rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            flexShrink: 0,
          }}
        >
          <ShieldAlert size={13} />
          <span>{antiCheatWarning}</span>
        </div>
      )}

      {/* 2. MAIN SPLIT BODY: ZERO-REMOUNT 3-MODE SPLIT + 0ms QUICK-PEEK DRAWER */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative' }}>
        {viewMode === 'full-ide' && isPeekStatementOpen && (
          <div
            className="ide-peek-backdrop"
            data-testid="ide-peek-backdrop"
            onClick={() => setIsPeekStatementOpen(false)}
          />
        )}
        <ResizableSplitPane
          className={splitViewClassName}
          controlledPercent={splitPercent}
          onPercentChange={() => setSplitPercent(null)}
          storageKey="schooljudge_exam_split_ratio"
          left={
            /* ======================================================== */
            /* LEFT PANE: SUB-HEADER + STATEMENT / SUBMISSION HISTORY   */
            /* ======================================================== */
            <div style={{
              flex: 1,
              minHeight: 0,
              width: '100%',
              height: '100%',
              background: 'var(--ccj-surface-container-low, var(--bg-app))',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            }}>
              {/* Left Pane Sticky Sub-Header (Tabs + Reading Controls) */}
              <div style={{
                minHeight: '40px',
                flexShrink: 0,
                background: 'var(--ccj-surface-container, var(--bg-surface-elevated))',
                borderBottom: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                padding: '6px 12px',
                gap: '6px 10px'
              }}>
                <div className="linear-tabs" style={{ flexShrink: 0 }}>
                  <button
                    type="button"
                    className={`linear-tab ${leftTab === 'statement' ? 'active' : ''}`}
                    onClick={() => setLeftTab('statement')}
                    style={{ fontSize: '0.74rem', padding: '3px 9px', whiteSpace: 'nowrap' }}
                  >
                    <BookOpen size={13} /> Đề Bài
                  </button>
                  <button
                    type="button"
                    className={`linear-tab ${leftTab === 'history' ? 'active' : ''}`}
                    onClick={() => setLeftTab('history')}
                    style={{ fontSize: '0.74rem', padding: '3px 9px', whiteSpace: 'nowrap' }}
                  >
                    <History size={13} /> Lịch Sử Nộp ({problemSubmissions.length})
                    {bestSubmissionScore !== null && (
                      <span style={{
                        marginLeft: '4px',
                        padding: '0px 5px',
                        borderRadius: '8px',
                        fontSize: '0.68rem',
                        fontWeight: 600,
                        background: bestSubmissionScore >= effPoints ? 'rgba(16, 185, 129, 0.2)' : 'rgba(56, 189, 248, 0.15)',
                        color: bestSubmissionScore >= effPoints ? 'var(--accent-emerald)' : 'var(--accent-cyan)'
                      }}>
                        {bestSubmissionScore}đ
                      </span>
                    )}
                  </button>
                </div>

                {/* Right Controls: Original Exam <-> Parsed Toggle OR Reading Font Scale */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  {leftTab === 'statement' && hasAnyOriginalDoc && (
                    <>
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '2px',
                          borderRadius: '999px',
                          background: 'var(--bg-surface-elevated)',
                          border: '1px solid var(--border-subtle)',
                          gap: '2px',
                        }}
                      >
                        <button
                          type="button"
                          data-testid="btn-statement-mode-original"
                          onClick={() => {
                            userPickedStatementModeRef.current = true;
                            setStatementViewMode('original');
                          }}
                          style={{
                            border: 'none',
                            borderRadius: '999px',
                            padding: '3px 9px',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            background: statementViewMode === 'original' ? 'var(--primary)' : 'transparent',
                            color: statementViewMode === 'original' ? '#ffffff' : 'var(--text-secondary)',
                            whiteSpace: 'nowrap',
                          }}
                          title="Xem đúng file đề gốc đã upload (giữ nguyên 100% định dạng Word/PDF)"
                        >
                          📑 Full Đề Gốc
                        </button>
                        <button
                          type="button"
                          data-testid="btn-statement-mode-parsed"
                          onClick={() => {
                            userPickedStatementModeRef.current = true;
                            setStatementViewMode('parsed');
                          }}
                          style={{
                            border: 'none',
                            borderRadius: '999px',
                            padding: '3px 9px',
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            background: statementViewMode === 'parsed' ? 'var(--primary)' : 'transparent',
                            color: statementViewMode === 'parsed' ? '#ffffff' : 'var(--text-secondary)',
                            whiteSpace: 'nowrap',
                          }}
                          title="Xem bản tóm tắt đề, công thức KaTeX và danh sách Ví dụ mẫu"
                        >
                          📝 Tóm tắt & Ví dụ
                        </button>
                      </div>

                      <button
                        type="button"
                        data-testid="btn-open-full-exam"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setIsFullExamOpen(true)}
                        style={{
                          padding: '3px 8px',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          height: '24px',
                          border: '1px solid var(--border-subtle)',
                          whiteSpace: 'nowrap',
                        }}
                        title="Mở toàn bộ đề gốc toàn màn hình (không mất code đang viết)"
                      >
                        ⛶ Toàn màn hình
                      </button>
                    </>
                  )}

                  {leftTab === 'statement' && (!hasDocFile || statementViewMode === 'parsed') && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }} title="Chỉnh cỡ chữ đề bài">
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginRight: '2px' }}>Cỡ chữ:</span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setStatementFontScale(s => Math.max(85, s - 10))}
                        style={{ padding: '1px 6px', fontSize: '0.72rem', height: '22px' }}
                      >
                        A-
                      </button>
                      <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)', minWidth: '34px', textAlign: 'center' }}>
                        {statementFontScale}%
                      </span>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setStatementFontScale(s => Math.min(135, s + 10))}
                        style={{ padding: '1px 6px', fontSize: '0.72rem', height: '22px' }}
                      >
                        A+
                      </button>
                    </div>
                  )}

                  {viewMode === 'statement' && (
                    <button
                      type="button"
                      data-testid="btn-statement-start-coding"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleChangeViewMode('full-ide')}
                      style={{ padding: '3px 10px', fontSize: '0.74rem', fontWeight: 600, height: '26px', whiteSpace: 'nowrap' }}
                      title="Chuyển sang toàn màn hình Code IDE (Alt+2)"
                    >
                      💻 Bắt đầu Code →
                    </button>
                  )}

                  {viewMode === 'full-ide' && isPeekStatementOpen && (
                    <button
                      type="button"
                      data-testid="btn-close-peek-statement"
                      className="btn btn-outline btn-sm"
                      onClick={() => setIsPeekStatementOpen(false)}
                      style={{ padding: '3px 9px', fontSize: '0.72rem', fontWeight: 600, height: '26px', whiteSpace: 'nowrap' }}
                      title="Đóng bảng xem nhanh Đề bài (Esc / Alt+Q)"
                    >
                      ✕ Đóng (Esc)
                    </button>
                  )}
                </div>
              </div>

              {/* Left Pane Content Area (Zero double scrollbar in Original Document mode!) */}
              <div
                data-testid="problem-left-pane-body"
                data-statement-mode={isOriginalDocMode ? 'original' : 'parsed'}
                style={
                  isOriginalDocMode
                    ? {
                        flex: 1,
                        minHeight: 0,
                        height: '100%',
                        overflow: 'hidden',
                        padding: 0,
                        display: 'flex',
                        flexDirection: 'column',
                      }
                    : {
                        flex: 1,
                        minHeight: 0,
                        height: '100%',
                        overflowY: 'auto',
                        overflowX: 'hidden',
                        padding: '20px 24px 40px 24px',
                        display: 'block',
                      }
                }
              >
                {leftTab === 'statement' ? (
                  isOriginalDocMode ? (
                    <>
                      {/* Compact 1-Line Info & Quick-Sample Strip above Full Original Exam */}
                      <div
                        data-testid="compact-original-info-strip"
                        style={{
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '6px 10px',
                          padding: '7px 12px',
                          background: 'var(--ccj-surface-container-low, var(--bg-surface))',
                          borderBottom: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
                          fontSize: '0.74rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontFamily: "var(--ccj-font-mono, 'Source Code Pro', var(--font-mono))", fontWeight: 600, color: 'var(--ccj-secondary, var(--accent-cyan))' }}>
                            {activeProblem.code || problem.code}
                          </span>
                          <span style={{ color: 'var(--ccj-primary, var(--primary-light))', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                            {effPoints}đ
                          </span>
                          <span style={{ color: 'var(--ccj-on-surface-variant, var(--text-secondary))', fontFamily: "var(--ccj-font-mono, 'Source Code Pro', var(--font-mono))", fontVariantNumeric: 'tabular-nums' }}>
                            ⏱ {effTimeLimit >= 1000 ? `${effTimeLimit / 1000}s` : `${effTimeLimit}ms`}
                          </span>
                          <span style={{ color: 'var(--ccj-on-surface-variant, var(--text-secondary))', fontFamily: "var(--ccj-font-mono, 'Source Code Pro', var(--font-mono))", fontVariantNumeric: 'tabular-nums' }}>
                            {effMemoryLimit}MB
                          </span>
                          {isFreopenMode ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--accent-amber)', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
                              File: {effInputFile} → {effOutputFile}
                              <button
                                type="button"
                                onClick={handleInsertFreopen}
                                style={{
                                  padding: '1px 6px',
                                  borderRadius: '4px',
                                  background: 'rgba(245, 158, 11, 0.2)',
                                  border: '1px solid rgba(245, 158, 11, 0.4)',
                                  color: 'var(--accent-amber)',
                                  fontSize: '0.68rem',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                              >
                                + Chèn freopen
                              </button>
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                              cin / cout
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                          {samples.slice(0, 4).map((sample, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleRunCustom(sample.input)}
                              disabled={isRunningCustom || isSubmitting || isExamLocked}
                              style={{
                                padding: '2px 7px',
                                borderRadius: '999px',
                                border: '1px solid rgba(56, 189, 248, 0.35)',
                                background: 'rgba(56, 189, 248, 0.12)',
                                color: 'var(--accent-cyan)',
                                fontSize: '0.7rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                              title={`Chạy thử ngay với Ví dụ ${idx + 1}`}
                            >
                              ▶ Ví dụ {idx + 1}
                            </button>
                          ))}
                          {hasBothDocSources && (
                            <button
                              type="button"
                              data-testid="btn-toggle-doc-source"
                              onClick={() => setDocSourceMode(prev => (prev === 'problem' ? 'contest' : 'problem'))}
                              style={{
                                padding: '2px 8px',
                                borderRadius: '999px',
                                border: '1px solid var(--border-medium)',
                                background: 'var(--bg-surface-elevated)',
                                color: 'var(--text-main)',
                                fontSize: '0.7rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                              }}
                              title="Chuyển giữa file riêng của bài này và Full Đề Cả Kỳ Thi"
                            >
                              {docSourceMode === 'problem' ? '📚 Xem Full đề kỳ thi' : '📄 Về file bài này'}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* 100%-Height Original Document Viewer (single clean inner scroll!) */}
                      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                        <StatementViewer
                          url={activeDocUrl}
                          fileName={activeDocFileName}
                          statementPdf={activeStatementPdf}
                          title={activeProblem.title || problem.title}
                          serverUrl={serverUrl}
                          height="100%"
                          fallbackHtml={effectiveStatementHtml}
                          style={{ borderRadius: 0, border: 'none', boxShadow: 'none' }}
                        />
                      </div>
                    </>
                  ) : (
                  <div style={{ fontSize: `${statementFontScale}%` }}>
                    {/* Problem Title & Metadata Card */}
                    <div style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '16px 18px',
                      marginBottom: '18px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                          <span style={{
                            fontFamily: 'var(--font-mono)',
                            fontWeight: 600,
                            fontSize: '0.95rem',
                            color: 'var(--accent-cyan)',
                            background: 'rgba(56, 189, 248, 0.12)',
                            border: '1px solid rgba(56, 189, 248, 0.25)',
                            padding: '3px 9px',
                            borderRadius: '6px'
                          }}>
                            {activeProblem.code || problem.code}
                          </span>
                          <h2 style={{ fontSize: '1.22rem', fontWeight: 600, color: 'var(--text-main)', margin: 0, letterSpacing: '0em' }}>
                            {activeProblem.title || problem.title}
                          </h2>
                        </div>

                        <span style={{
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          padding: '3px 10px',
                          borderRadius: '999px',
                          background: 'rgba(99, 102, 241, 0.12)',
                          color: 'var(--primary-light)',
                          border: '1px solid rgba(99, 102, 241, 0.25)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px'
                        }}>
                          <Sparkles size={12} /> {effPoints} điểm
                        </span>
                      </div>

                      {/* Compact Technical Constraints Strip */}
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <div style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontSize: '0.76rem',
                          background: 'var(--ccj-surface-container-high, var(--bg-surface-elevated))',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          border: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
                          color: 'var(--ccj-on-surface-variant, var(--text-secondary))'
                        }}>
                          <Clock size={12} style={{ color: 'var(--ccj-warning, var(--accent-amber))' }} />
                          <span>Giới hạn thời gian: <strong style={{ color: 'var(--ccj-on-surface, var(--text-main))', fontFamily: "var(--ccj-font-mono, 'Source Code Pro', var(--font-mono))", fontVariantNumeric: 'tabular-nums' }}>{effTimeLimit >= 1000 ? `${effTimeLimit / 1000}s` : `${effTimeLimit}ms`}</strong></span>
                        </div>

                        <div style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontSize: '0.76rem',
                          background: 'var(--ccj-surface-container-high, var(--bg-surface-elevated))',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          border: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
                          color: 'var(--ccj-on-surface-variant, var(--text-secondary))'
                        }}>
                          <Cpu size={12} style={{ color: 'var(--ccj-secondary, var(--accent-cyan))' }} />
                          <span>Bộ nhớ: <strong style={{ color: 'var(--ccj-on-surface, var(--text-main))', fontFamily: "var(--ccj-font-mono, 'Source Code Pro', var(--font-mono))", fontVariantNumeric: 'tabular-nums' }}>{effMemoryLimit} MB</strong></span>
                        </div>

                        <div style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontSize: '0.76rem',
                          background: 'var(--ccj-surface-container-high, var(--bg-surface-elevated))',
                          padding: '4px 10px',
                          borderRadius: '6px',
                          border: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
                          color: 'var(--ccj-on-surface-variant, var(--text-secondary))'
                        }}>
                          <Shield size={12} style={{ color: 'var(--ccj-success, var(--accent-emerald))' }} />
                          <span>Bộ test: <strong style={{ color: 'var(--ccj-on-surface, var(--text-main))', fontVariantNumeric: 'tabular-nums' }}>{effTestCount} test</strong></span>
                        </div>

                        {/* IO Mode Badge */}
                        {isFreopenMode ? (
                          <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '0.76rem',
                            background: 'rgba(245, 158, 11, 0.1)',
                            border: '1px solid rgba(245, 158, 11, 0.35)',
                            color: 'var(--accent-amber)',
                            padding: '4px 10px',
                            borderRadius: '6px',
                            fontWeight: 600
                          }}>
                            <FileCode2 size={13} />
                            <span>File I/O: <strong style={{ fontFamily: 'var(--font-mono)' }}>{effInputFile}</strong> → <strong style={{ fontFamily: 'var(--font-mono)' }}>{effOutputFile}</strong></span>
                            <button
                              type="button"
                              onClick={handleInsertFreopen}
                              style={{
                                marginLeft: '4px',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                background: 'rgba(245, 158, 11, 0.2)',
                                border: '1px solid rgba(245, 158, 11, 0.4)',
                                color: 'var(--accent-amber)',
                                fontSize: '0.68rem',
                                fontWeight: 600,
                                cursor: 'pointer'
                              }}
                              title="Chèn tự động lệnh freopen vào hàm main()"
                            >
                              + Chèn freopen
                            </button>
                          </div>
                        ) : (
                          <div style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            fontSize: '0.76rem',
                            background: 'rgba(59, 130, 246, 0.1)',
                            border: '1px solid rgba(59, 130, 246, 0.3)',
                            color: 'var(--primary-light)',
                            padding: '4px 10px',
                            borderRadius: '6px',
                            fontWeight: 600
                          }}>
                            <Code2 size={12} />
                            <span>Vào/Ra chuẩn: <strong>cin / cout (stdin / stdout)</strong></span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Statement Content Body: Parsed Text / HTML + KaTeX */}
                    <div style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-lg)',
                      padding: '18px 20px',
                      marginBottom: '16px'
                    }}>
                      {effectiveStatementHtml ? (
                        <div
                          className="problem-statement-html"
                          style={{
                            fontSize: '0.94em',
                            lineHeight: 1.75,
                            color: 'var(--text-main)'
                          }}
                          dangerouslySetInnerHTML={{ __html: effectiveStatementHtml }}
                        />
                      ) : (activeProblem.statement || problem.statement) ? (
                        <MathText
                          content={activeProblem.statement || problem.statement}
                          style={{
                            fontSize: '0.94em',
                            lineHeight: 1.78,
                            color: 'var(--text-main)',
                            fontFamily: 'var(--font-sans)'
                          }}
                        />
                      ) : (
                        <MathText
                          content={activeProblem.description || problem.description || '(Đề bài chưa có mô tả chi tiết — bạn có thể chuyển sang tab "Full Đề Gốc" ở trên)'}
                          style={{
                            fontSize: '0.94em',
                            lineHeight: 1.78,
                            color: 'var(--text-main)'
                          }}
                        />
                      )}
                    </div>

                    {/* Input / Output / Constraints sections if structured */}
                    {(activeProblem.inputDescription || problem.inputDescription) && (
                      <div style={{ background: 'var(--bg-surface)', padding: '14px 18px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', marginBottom: '12px' }}>
                        <h4 style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent-cyan)', marginBottom: '6px', textTransform: 'none', letterSpacing: '0em' }}>
                          DỮ LIỆU VÀO (INPUT)
                        </h4>
                        <MathText
                          content={activeProblem.inputDescription || problem.inputDescription}
                          style={{ fontSize: '0.9em', color: 'var(--text-secondary)', lineHeight: 1.65 }}
                        />
                      </div>
                    )}

                    {(activeProblem.outputDescription || problem.outputDescription) && (
                      <div style={{ background: 'var(--bg-surface)', padding: '14px 18px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', marginBottom: '12px' }}>
                        <h4 style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent-emerald)', marginBottom: '6px', textTransform: 'none', letterSpacing: '0em' }}>
                          DỮ LIỆU RA (OUTPUT)
                        </h4>
                        <MathText
                          content={activeProblem.outputDescription || problem.outputDescription}
                          style={{ fontSize: '0.9em', color: 'var(--text-secondary)', lineHeight: 1.65 }}
                        />
                      </div>
                    )}

                    {(activeProblem.constraints || problem.constraints) && (
                      <div style={{ background: 'var(--bg-surface)', padding: '14px 18px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', marginBottom: '16px' }}>
                        <h4 style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent-amber)', marginBottom: '6px', textTransform: 'none', letterSpacing: '0em' }}>
                          GIỚI HẠN / RÀNG BUỘC (CONSTRAINTS)
                        </h4>
                        <MathText
                          content={activeProblem.constraints || problem.constraints}
                          style={{ fontSize: '0.9em', color: 'var(--text-secondary)', lineHeight: 1.65 }}
                        />
                      </div>
                    )}

                    {/* VÍ DỤ MINH HỌA (SAMPLES) */}
                    {samples.length > 0 && (
                      <div style={{ marginTop: '16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', flexWrap: 'wrap', gap: '6px' }}>
                          <h3 style={{
                            fontSize: '0.92rem',
                            fontWeight: 600,
                            color: 'var(--text-main)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            margin: 0,
                            letterSpacing: '0.02em'
                          }}>
                            <Code2 size={16} color="var(--primary-light)" /> VÍ DỤ MINH HỌA (SAMPLE TESTS)
                          </h3>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            Bấm "Chạy thử ngay" để kiểm tra code với từng ví dụ
                          </span>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                          {samples.map((sample, idx) => (
                            <div
                              key={sample.id || idx}
                              style={{
                                background: 'var(--bg-surface)',
                                border: '1px solid var(--border-medium)',
                                borderRadius: 'var(--radius-md)',
                                overflow: 'hidden'
                              }}
                            >
                              {/* Sample Card Header */}
                              <div style={{
                                background: 'var(--bg-surface-elevated)',
                                padding: '8px 14px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                borderBottom: '1px solid var(--border-subtle)',
                                gap: '8px',
                                flexWrap: 'wrap'
                              }}>
                                <span style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--text-main)', fontFamily: 'var(--font-mono)' }}>
                                  #{idx + 1} • {sample.name || `Ví dụ ${idx + 1}`}
                                </span>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    style={{
                                      fontSize: '0.72rem',
                                      padding: '2px 8px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px'
                                    }}
                                    onClick={() => loadSampleToCustomRun(sample.input)}
                                    title="Chỉ nạp dữ liệu vào ô Input"
                                  >
                                    <Zap size={11} /> Nạp Input
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    style={{
                                      fontSize: '0.72rem',
                                      padding: '2px 9px',
                                      borderColor: 'var(--primary)',
                                      color: 'var(--primary-light)',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      fontWeight: 600
                                    }}
                                    disabled={isRunningCustom || isSubmitting || isExamLocked}
                                    onClick={() => handleRunCustom(sample.input)}
                                    title="Nạp dữ liệu này và chạy thử code ngay lập tức"
                                  >
                                    <Play size={10} fill="currentColor" /> Chạy thử ngay
                                  </button>
                                </div>
                              </div>

                              {/* Input & Output Blocks */}
                              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1px', background: 'var(--border-subtle)' }}>
                                {/* Sample Input */}
                                <div style={{ background: 'var(--bg-surface)', padding: '10px 12px', display: 'flex', flexDirection: 'column' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                                    <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--accent-cyan)', letterSpacing: '0em' }}>
                                      INPUT
                                    </span>
                                    <button
                                      type="button"
                                      style={{
                                        background: 'none',
                                        border: 'none',
                                        color: 'var(--text-muted)',
                                        cursor: 'pointer',
                                        fontSize: '0.72rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '3px',
                                        padding: 0
                                      }}
                                      onClick={() => copyToClipboard(sample.input, 'in', idx)}
                                      title="Chép dữ liệu Input"
                                    >
                                      {copiedSampleIdx?.type === 'in' && copiedSampleIdx?.idx === idx ? (
                                        <>
                                          <Check size={12} color="var(--accent-emerald)" />
                                          <span style={{ color: 'var(--accent-emerald)' }}>Đã chép</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy size={12} />
                                          <span>Chép</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                  <pre style={{
                                    margin: 0,
                                    fontFamily: 'var(--font-mono)',
                                    fontSize: '0.84rem',
                                    color: 'var(--text-main)',
                                    whiteSpace: 'pre-wrap',
                                    background: 'var(--bg-code)',
                                    padding: '8px 10px',
                                    borderRadius: '4px',
                                    border: '1px solid var(--border-subtle)',
                                    maxHeight: '160px',
                                    overflowY: 'auto'
                                  }}>
                                    {sample.input || '(Trống)'}
                                  </pre>
                                </div>

                                {/* Sample Output */}
                                <div style={{ background: 'var(--bg-surface)', padding: '10px 12px', display: 'flex', flexDirection: 'column' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                                    <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--accent-emerald)', letterSpacing: '0em' }}>
                                      OUTPUT MẪU
                                    </span>
                                    <button
                                      type="button"
                                      style={{
                                        background: 'none',
                                        border: 'none',
                                        color: 'var(--text-muted)',
                                        cursor: 'pointer',
                                        fontSize: '0.72rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '3px',
                                        padding: 0
                                      }}
                                      onClick={() => copyToClipboard(sample.output, 'out', idx)}
                                      title="Chép kết quả Output"
                                    >
                                      {copiedSampleIdx?.type === 'out' && copiedSampleIdx?.idx === idx ? (
                                        <>
                                          <Check size={12} color="var(--accent-emerald)" />
                                          <span style={{ color: 'var(--accent-emerald)' }}>Đã chép</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy size={12} />
                                          <span>Chép</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                  <pre style={{
                                    margin: 0,
                                    fontFamily: 'var(--font-mono)',
                                    fontSize: '0.84rem',
                                    color: 'var(--accent-emerald)',
                                    whiteSpace: 'pre-wrap',
                                    background: 'var(--bg-code)',
                                    padding: '8px 10px',
                                    borderRadius: '4px',
                                    border: '1px solid var(--border-subtle)',
                                    maxHeight: '160px',
                                    overflowY: 'auto'
                                  }}>
                                    {sample.output || '(Trống)'}
                                  </pre>
                                </div>
                              </div>

                              {/* Explanation if any */}
                              {sample.explanation && (
                                <div style={{ background: 'var(--bg-surface-elevated)', padding: '8px 12px', fontSize: '0.78rem', color: 'var(--text-secondary)', borderTop: '1px solid var(--border-subtle)' }}>
                                  <strong>Giải thích: </strong><MathText content={sample.explanation} style={{ display: 'inline' }} />
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  )
                ) : (
                  /* ======================================================== */
                  /* LEFT PANE TAB 2: SUBMISSION HISTORY FOR THIS PROBLEM     */
                  /* ======================================================== */
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                      <div>
                        <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-main)', margin: 0 }}>
                          Lịch Sử Nộp Bài — {activeProblem.code || problem.code}
                        </h3>
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                          Xem lại các lần nộp trước hoặc nạp lại code cũ vào trình soạn thảo
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={fetchProblemHistory}
                        disabled={loadingHistory}
                        style={{ fontSize: '0.74rem', padding: '4px 10px' }}
                      >
                        <RefreshCw size={12} className={loadingHistory ? 'animate-spin' : ''} /> Làm mới
                      </button>
                    </div>

                    {loadingHistory ? (
                      <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                        Đang tải lịch sử nộp bài...
                      </div>
                    ) : problemSubmissions.length === 0 ? (
                      <div style={{
                        background: 'var(--bg-surface)',
                        border: '1px dashed var(--border-medium)',
                        borderRadius: 'var(--radius-lg)',
                        padding: '36px 20px',
                        textAlign: 'center',
                        color: 'var(--text-muted)'
                      }}>
                        <History size={28} style={{ margin: '0 auto 8px auto', opacity: 0.5 }} />
                        <div style={{ fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                          Chưa có lần nộp nào cho bài tập này
                        </div>
                        <div style={{ fontSize: '0.78rem' }}>
                          Hãy viết code ở khung bên phải và nhấn <strong>Nộp Bài Chấm Điểm</strong>.
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {problemSubmissions.map((sub, idx) => {
                          const isCurrent = currentSubmission?.id === sub.id;
                          return (
                            <div
                              key={sub.id}
                              style={{
                                background: isCurrent ? 'var(--bg-surface-elevated)' : 'var(--bg-surface)',
                                border: isCurrent ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                                borderRadius: 'var(--radius-md)',
                                padding: '12px 14px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '10px',
                                flexWrap: 'wrap'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <VerdictBadge status={sub.status} size="md" />
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--ccj-on-surface, var(--text-main))', fontVariantNumeric: 'tabular-nums' }}>
                                      {sub.score} / {problem.points || 100} điểm
                                    </span>
                                    <span style={{ fontSize: '0.74rem', color: 'var(--ccj-on-surface-variant, var(--text-secondary))', fontFamily: "var(--ccj-font-mono, 'Source Code Pro', var(--font-mono))", fontVariantNumeric: 'tabular-nums' }}>
                                      ({sub.passedTests}/{sub.totalTests} test)
                                    </span>
                                    {idx === 0 && (
                                      <span style={{ fontSize: '0.66rem', fontWeight: 600, padding: '1px 6px', borderRadius: '4px', background: 'rgba(99, 102, 241, 0.15)', color: 'var(--ccj-primary, var(--primary-light))' }}>
                                        Mới nhất
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: '0.74rem', color: 'var(--ccj-on-surface-variant, var(--text-muted))', fontFamily: "var(--ccj-font-mono, 'Source Code Pro', var(--font-mono))", fontVariantNumeric: 'tabular-nums', marginTop: '2px' }}>
                                    {sub.executionTime || 0}ms • {sub.memoryUsed || 0} KB • {sub.submittedAt ? new Date(sub.submittedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''}
                                  </div>
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  style={{ fontSize: '0.72rem', padding: '3px 8px' }}
                                  onClick={() => {
                                    setCurrentSubmission(sub);
                                    setIsConsoleCollapsed(false);
                                    setActiveConsoleTab('result');
                                  }}
                                >
                                  <Eye size={12} /> Xem chấm
                                </button>
                                {sub.code && (
                                  confirmLoadHistorySubId === String(sub.id) ? (
                                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                      <button
                                        type="button"
                                        className="btn btn-primary btn-sm"
                                        style={{ fontSize: '0.7rem', padding: '2px 8px' }}
                                        onClick={() => {
                                          setConfirmLoadHistorySubId(null);
                                          handleCodeChange(sub.code);
                                          showUiToast('info', 'Đã nạp lại code của lần nộp đã chọn.');
                                        }}
                                      >
                                        Xác nhận nạp
                                      </button>
                                      <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        style={{ fontSize: '0.7rem', padding: '2px 8px' }}
                                        onClick={() => setConfirmLoadHistorySubId(null)}
                                      >
                                        Hủy
                                      </button>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      style={{ fontSize: '0.72rem', padding: '3px 9px' }}
                                      onClick={() => setConfirmLoadHistorySubId(String(sub.id))}
                                    >
                                      <RotateCcw size={11} /> Nạp lại Code
                                    </button>
                                  )
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          }
          right={
            /* ======================================================== */
            /* RIGHT PANE: IN-APP PRO IDE STUDIO + MONACO + CONSOLE     */
            /* ======================================================== */
            <div
              ref={rightPaneRef}
              className="ide-studio-shell"
              data-ide-skin={ideSettings.skin}
              data-ide-theme-surface={ideSurfaceTheme}
              data-ide-light={isLightChrome ? 'true' : 'false'}
              style={ideChromeStyle}
            >
              {/* Invisible overlay while dragging console height */}
              {isDraggingConsole && (
                <div style={{ position: 'absolute', inset: 0, zIndex: 9999, cursor: 'row-resize', userSelect: 'none' }} />
              )}

              {/* 2A. SINGLE COMPACT 32px EDITOR FILE TAB BAR (+ Quick Editor Tools) */}
              <div
                className="ide-studio-header"
                data-testid="ide-editor-tab-bar"
                style={{ minHeight: '32px', padding: '2px 8px', flexWrap: 'nowrap', gap: '6px' }}
              >
                {/* Left: Multi-File Tab Strip (free workspace tabs; swaps Monaco ITextModel in-place, ZERO remount!) */}
                <div className="ide-studio-header-left" style={{ flex: 1, minWidth: 0, flexWrap: 'nowrap', overflow: 'hidden' }}>
                  <div className="ide-file-tabs" role="tablist" aria-label="Tệp mã nguồn trong Workspace">
                    {openTabFiles.map((wf) => {
                      const isActive = wf.id === activeWorkspaceFile.id;
                      const isMain = wf.id === workspace.mainSubmissionFileId;
                      const dotColor =
                        wf.kind === 'source'
                          ? '#38bdf8'
                          : wf.kind === 'header'
                            ? '#c084fc'
                            : wf.kind === 'input'
                              ? '#f59e0b'
                              : wf.kind === 'output'
                                ? '#10b981'
                                : '#94a3b8';
                      return (
                        <div
                          key={wf.id}
                          role="tab"
                          aria-selected={isActive}
                          data-testid={`ide-tab-${wf.name}`}
                          className={`ide-file-tab ${isActive ? 'active' : ''}`}
                          onClick={() => handleOpenWorkspaceFile(wf.id)}
                          onDoubleClick={(e) => {
                            if (isMain || isExamLocked) return;
                            e.stopPropagation();
                            setRenamingTabId(wf.id);
                            setRenamingTabValue(wf.name);
                          }}
                          title={
                            isMain
                              ? `${wf.name} ★ File Nộp Bài chính`
                              : `${wf.name} (${wf.kind}) — Nhấp đúp để đổi tên`
                          }
                        >
                          <span className="ide-file-dot" style={{ background: dotColor }} />
                          {renamingTabId === wf.id ? (
                            <input
                              type="text"
                              autoFocus
                              value={renamingTabValue}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setRenamingTabValue(e.target.value)}
                              onKeyDown={(e) => {
                                e.stopPropagation();
                                if (e.key === 'Enter') {
                                  const trimmed = renamingTabValue.trim();
                                  if (trimmed && trimmed !== wf.name) {
                                    handleSidebarRenameFile(wf.id, trimmed);
                                  }
                                  setRenamingTabId(null);
                                  requestAnimationFrame(() => editorRef.current?.focus?.());
                                } else if (e.key === 'Escape') {
                                  setRenamingTabId(null);
                                  requestAnimationFrame(() => editorRef.current?.focus?.());
                                }
                              }}
                              onBlur={() => {
                                const trimmed = renamingTabValue.trim();
                                if (trimmed && trimmed !== wf.name) {
                                  handleSidebarRenameFile(wf.id, trimmed);
                                }
                                setRenamingTabId(null);
                              }}
                              style={{
                                width: '110px',
                                fontSize: 'inherit',
                                fontFamily: 'inherit',
                                background: 'var(--bg-code)',
                                color: 'var(--text-main)',
                                border: '1px solid var(--primary)',
                                borderRadius: '4px',
                                padding: '0 4px',
                                outline: 'none'
                              }}
                            />
                          ) : (
                            <span>{wf.name}</span>
                          )}
                          {isMain && (
                            <Star
                              size={11}
                              fill="#f59e0b"
                              color="#f59e0b"
                              aria-label="File nộp bài chính"
                              style={{ flexShrink: 0 }}
                            />
                          )}
                          {openTabFiles.length > 1 && (
                            <button
                              type="button"
                              className="ide-file-tab-close"
                              aria-label={`Đóng tab ${wf.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCloseWorkspaceTab(wf.id);
                              }}
                            >
                              <X size={10} />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      data-testid="btn-new-workspace-file-tab"
                      className="ide-file-tab-add"
                      onClick={() => handleCreateUntitledTab('.cpp')}
                      title="Tạo nhanh tệp trắng mới kiểu VS Code (Untitled.cpp — nhấp đúp tab để đổi tên)"
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </div>

                {/* Right: Compact Quick Editor Tools (Snippets, Font Size, Wrap, Minimap, Copy, Reset, External IDE) */}
                <div className="ide-studio-header-right" style={{ flexWrap: 'nowrap' }}>
                  {ideSettings.showQuickActions.externalIde && (
                    <button
                      type="button"
                      data-testid="btn-open-external-ide"
                      className="ide-tool-btn ccj-pressable"
                      disabled={isExternalIdeBlockedByPolicy}
                      onClick={() => setIsExternalIdeOpen(true)}
                      title={
                        isExternalIdeBlockedByPolicy
                          ? 'Kỳ thi hiện tại khóa tính năng mở IDE ngoài'
                          : ideSyncSession?.active
                            ? `Đang đồng bộ 2 chiều với ${ideSyncSession.ideName} — bấm để quản lý`
                            : 'Mở bài làm bằng Sublime Text, Code::Blocks, Dev-C++, VS Code + Thanh Nổi Submit'
                      }
                      style={{
                        color: ideSyncSession?.active ? 'var(--accent-emerald)' : undefined,
                        borderColor: ideSyncSession?.active ? 'rgba(16, 185, 129, 0.5)' : undefined,
                      }}
                    >
                      {ideSyncSession?.active ? (
                        <>
                          <span
                            style={{
                              width: '7px',
                              height: '7px',
                              borderRadius: '50%',
                              background: '#10b981',
                              boxShadow: '0 0 8px #10b981',
                              display: 'inline-block',
                            }}
                          />
                          Sync IDE
                        </>
                      ) : (
                        <>
                          <Plug size={12} /> IDE Ngoài
                        </>
                      )}
                    </button>
                  )}

                  {ideSettings.showQuickActions.cpTemplate && (
                    confirmCpTemplate ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <button
                          type="button"
                          className="ide-tool-btn"
                          onClick={handleInsertCpTemplate}
                          style={{ color: 'var(--accent-amber)', borderColor: 'rgba(245, 158, 11, 0.45)' }}
                          title="Xác nhận thay thế code hiện tại bằng Mẫu CP"
                        >
                          <Check size={12} /> Thay thế Mẫu CP
                        </button>
                        <button
                          type="button"
                          className="ide-tool-btn"
                          onClick={() => setConfirmCpTemplate(false)}
                          aria-label="Hủy chèn Mẫu CP"
                          title="Hủy"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="ide-tool-btn"
                        onClick={handleInsertCpTemplate}
                        title="Khởi tạo nhanh khung chuẩn Competitive Programming (#include <bits/stdc++.h>, Fast I/O)"
                      >
                        <Wand2 size={12} /> Mẫu CP
                      </button>
                    )
                  )}

                  {ideSettings.showQuickActions.freopen && (
                    <button
                      type="button"
                      className="ide-tool-btn"
                      onClick={handleInsertFreopen}
                      title={`Chèn nhanh freopen("${effInputFile}", ...)`}
                    >
                      + freopen
                    </button>
                  )}

                  {/* Font size controls */}
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      border: '1px solid var(--ide-border, var(--border-subtle))',
                      borderRadius: '5px',
                      height: '24px',
                      padding: '0 2px',
                    }}
                    title="Cỡ chữ trình soạn thảo Code"
                  >
                    <button
                      type="button"
                      onClick={() => updateEditorFontSize(-1)}
                      style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '0 5px', fontSize: '0.72rem', fontWeight: 600 }}
                    >
                      −
                    </button>
                    <span style={{ fontSize: '0.69rem', fontFamily: 'var(--font-mono)', minWidth: '28px', textAlign: 'center' }}>
                      {editorFontSize}px
                    </span>
                    <button
                      type="button"
                      onClick={() => updateEditorFontSize(1)}
                      style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '0 5px', fontSize: '0.72rem', fontWeight: 600 }}
                    >
                      +
                    </button>
                  </div>

                  {/* Word Wrap toggle */}
                  <button
                    type="button"
                    data-testid="btn-toggle-wordwrap"
                    className={`ide-tool-btn ccj-pressable ${wordWrap === 'on' ? 'active-toggle' : ''}`}
                    onClick={toggleWordWrap}
                    title={wordWrap === 'on' ? 'Đang bật Ngắt dòng (Word Wrap)' : 'Bật Ngắt dòng (Word Wrap)'}
                  >
                    <WrapText size={12} />
                  </button>

                  {/* Minimap toggle */}
                  <button
                    type="button"
                    data-testid="btn-toggle-minimap"
                    className={`ide-tool-btn ccj-pressable ${showMinimap ? 'active-toggle' : ''}`}
                    onClick={toggleMinimap}
                    title={showMinimap ? 'Đang bật Minimap — bấm để ẩn' : 'Bật Minimap điều hướng nhanh file dài'}
                  >
                    <MapIcon size={12} />
                  </button>

                  {/* Copy Code */}
                  <button
                    type="button"
                    className="ide-tool-btn"
                    onClick={handleCopyAllCode}
                    title={`Sao chép toàn bộ nội dung ${activeFileName}`}
                  >
                    {copiedCode ? <Check size={12} color="var(--accent-emerald)" /> : <Copy size={12} />}
                  </button>

                  {/* Reset Code */}
                  {confirmResetCode ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <button
                        type="button"
                        className="ide-tool-btn"
                        onClick={handleResetCode}
                        style={{ color: 'var(--accent-rose)', borderColor: 'rgba(244, 63, 94, 0.45)' }}
                        title="Xác nhận khôi phục code về mặc định ban đầu"
                      >
                        <Check size={12} /> Khôi phục
                      </button>
                      <button
                        type="button"
                        className="ide-tool-btn"
                        onClick={() => setConfirmResetCode(false)}
                        aria-label="Hủy khôi phục code"
                        title="Hủy"
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="ide-tool-btn"
                      onClick={handleResetCode}
                      title="Khôi phục code bài làm về mặc định ban đầu"
                    >
                      <RotateCcw size={12} />
                    </button>
                  )}
                </div>
              </div>

              {/* 2B. IDE BODY: 38px ACTIVITY RAIL + CONTEST WORKSPACE SIDEBAR + WORKSPACE (EDITOR + CONSOLE DOCK) */}
              <div key="ide-studio-body" className="ide-studio-body">
                <ContestWorkspaceSidebar
                  isOpen={ideSettings.showSidebar}
                  activePanel={sidebarTab}
                  onTogglePanel={handleSidebarTogglePanel}
                  onOpenPeekStatement={() => {
                    setLeftTab('statement');
                    if (hasAnyOriginalDoc && !userPickedStatementModeRef.current) {
                      setStatementViewMode('original');
                    }
                    handleTogglePeekStatement();
                  }}
                  onOpenQuickOpen={openQuickOpenModal}
                  isContestMode={Boolean(effectiveContestId && contestProblems.length > 0)}
                  isOfficialContest={isOfficialExamMode}
                  contestFolderName={contestFolderName}
                  hasOriginalContestDoc={Boolean(hasAnyOriginalDoc)}
                  contestProblems={contestProblemNodes}
                  activeProblemId={activeProblem.id || problem.id}
                  onSelectProblem={(pid) => {
                    const found = contestProblems.find((cp) => cp.id === pid);
                    if (found && onSelectProblem) onSelectProblem(found);
                  }}
                  workspace={workspace}
                  isExamLocked={isExamLocked}
                  onSelectFile={handleOpenWorkspaceFile}
                  onAddBlankFile={handleSidebarAddBlankFile}
                  onOpenQuickCreateFile={(ext) => openInlineNewFileCreator(ext || '.cpp', null)}
                  onRenameFile={handleSidebarRenameFile}
                  onDeleteFile={handleDeleteWorkspaceFile}
                  onSetMainFile={handleSetMainWorkspaceFile}
                  symbolViewScope={symbolsViewMode}
                  onChangeSymbolViewScope={setSymbolsViewMode}
                  symbolSearch={symbolsSearch}
                  onChangeSymbolSearch={setSymbolsSearch}
                  symbolIndex={symbolIndex}
                  onJumpToSymbol={(line, fileName) => handleJumpToSymbol(fileName, line)}
                />

                {/* WORKSPACE CONTAINER — permanent key guarantees ZERO Monaco remount across sidebar & layout switches */}
                <div
                  key="ide-studio-workspace"
                  className={`ide-studio-workspace ${isSublime3Col ? 'layout-sublime-3col' : ''}`}
                >
                  {/* PERMANENT SINGLE MONACO EDITOR HOST */}
                  <div key="ide-studio-editor-wrap" className="ide-studio-editor-wrap">
                    {/* Subtle context bar when editing a non-main file (ALWAYS mounted via CSS visibility to preserve React child index!) */}
                    <div
                      key="editor-file-context-bar"
                      className={`ide-editor-context-bar ${activeWorkspaceFile.id === workspace.mainSubmissionFileId ? 'is-hidden' : ''}`}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600, color: 'var(--ide-accent, var(--primary))' }}>
                          📄 Đang mở {activeWorkspaceFile.name}
                        </span>
                        <span style={{ opacity: 0.78 }}>
                          (File nộp bài chính vẫn là <strong>★ {solutionFileName}</strong>)
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                        {activeWorkspaceFile.kind === 'source' && (
                          <button
                            type="button"
                            className="ide-tool-btn"
                            onClick={() => handleSetMainWorkspaceFile(activeWorkspaceFile.id)}
                          >
                            <Star size={11} /> Đặt làm file nộp ★
                          </button>
                        )}
                        {(activeWorkspaceFile.kind === 'input' || activeWorkspaceFile.kind === 'text') && (
                          <button
                            type="button"
                            className="ide-tool-btn accent-primary"
                            onClick={() => {
                              setWorkspaceInputFileId(activeWorkspaceFile.id);
                              setActiveConsoleTab('custom');
                              setIsConsoleCollapsed(false);
                            }}
                          >
                            <FileInput size={11} /> Dùng làm Input chạy thử
                          </button>
                        )}
                      </div>
                    </div>

                    <div
                      key="monaco-editor-host"
                      data-testid="monaco-editor-host"
                      data-editor-surface={
                        editorTheme === 'codeblocks-classic' ||
                        editorTheme === 'devcpp-classic' ||
                        editorTheme === 'light' ||
                        editorTheme === 'cozy-pastel'
                          ? 'light'
                          : 'dark'
                      }
                      ref={editorContainerRef}
                      style={{ flex: 1, minHeight: 0, background: 'var(--ide-bg, var(--bg-code))', position: 'relative', overflow: 'hidden' }}
                    >
                      <Editor
                        height="100%"
                        path={`${activeProblem.id || problem.id || 'prob'}/${activeWorkspaceFile.id}/${activeWorkspaceFile.name}`}
                        keepCurrentModel={true}
                        defaultLanguage="cpp"
                        language={getMonacoLanguageForFile(activeWorkspaceFile.name)}
                        theme={editorTheme}
                        defaultValue={activeWorkspaceFile.content}
                        onChange={handleActiveEditorChange}
                        onMount={handleEditorDidMount}
                        options={{
                          fontSize: editorFontSize,
                          fontFamily: "'JetBrains Mono', Consolas, 'Courier New', monospace",
                          fontLigatures: true,
                          glyphMargin: true,
                          wordWrap: wordWrap,
                          minimap: { enabled: showMinimap },
                          largeFileOptimizations: true,
                          maxTokenizationLineLength: 20000,
                          scrollBeyondLastLine: false,
                          lineNumbers: 'on',
                          roundedSelection: true,
                          automaticLayout: true,
                          padding: { top: 12, bottom: 12 },
                          bracketPairColorization: { enabled: true },
                          guides: { indentation: true, bracketPairs: true },
                          smoothScrolling: true,
                          cursorBlinking: 'smooth',
                          cursorSmoothCaretAnimation: 'on',
                          cursorWidth: 2,
                          renderLineHighlight: 'all',
                          tabSize: ideSettings.tabSize,
                          insertSpaces: true,
                          detectIndentation: false,
                          autoIndent: 'brackets',
                          formatOnType: false,
                          formatOnPaste: true,
                          ...getIdeCompletionMonacoOptions(ideSettings.codeCompletion !== false),
                          readOnly: isExamLocked
                        }}
                      />
                      <EditorPowerModeOverlay editorRef={editorRef} containerRef={editorContainerRef} />
                    </div>
                  </div>

                  {/* 2C. VERTICAL DRAG RESIZER FOR CONSOLE (bottom-drawer mode only) */}
                  {!isSublime3Col && (
                    <div
                      onPointerDown={handleConsoleDragStart}
                      onDoubleClick={() => setIsConsoleCollapsed(prev => !prev)}
                      title="Kéo lên/xuống để thay đổi chiều cao Console (Nhấp đúp để Thu gọn / Mở rộng)"
                      style={{
                        height: '5px',
                        cursor: 'row-resize',
                        background: isDraggingConsole ? 'var(--primary)' : 'var(--border-medium)',
                        flexShrink: 0,
                        transition: isDraggingConsole ? 'none' : 'background 0.15s ease',
                        zIndex: 25
                      }}
                    />
                  )}

                  {/* 2D. CONSOLE / I/O DOCK (Bottom Drawer OR Sublime 3-Col Right Dock) */}
                  <div
                    className={`ide-studio-console-dock ${isConsoleCollapsed ? 'is-collapsed' : ''}`}
                    style={
                      isSublime3Col
                        ? undefined
                        : {
                            height: isConsoleCollapsed ? '38px' : `${consoleHeightPx}px`,
                            minHeight: isConsoleCollapsed ? '38px' : '150px',
                            maxHeight: isConsoleCollapsed ? '38px' : '72%',
                            transition: isDraggingConsole ? 'none' : 'height 0.16s ease',
                          }
                    }
                  >
                {/* Console Header Tabs */}
                {isSublime3Col && isConsoleCollapsed ? (
                  <div
                    style={{
                      flex: 1,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      paddingTop: '10px',
                      gap: '10px',
                      background: 'var(--bg-surface-elevated)',
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setIsConsoleCollapsed(false)}
                      style={{ padding: '4px', width: '28px', height: '28px' }}
                      title="Mở lại cột I/O & Console"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <span
                      style={{
                        writingMode: 'vertical-rl',
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        color: 'var(--text-muted)',
                        letterSpacing: '0em',
                      }}
                    >
                      I/O · CONSOLE
                    </span>
                  </div>
                ) : (
                <div style={{
                  minHeight: '38px',
                  background: 'var(--bg-surface-elevated)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  padding: '4px 10px',
                  gap: '6px',
                  borderBottom: isConsoleCollapsed ? 'none' : '1px solid var(--border-subtle)',
                  flexShrink: 0
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', minWidth: 0 }}>
                    <div className="linear-tabs">
                      <button
                        type="button"
                        className={`linear-tab ${activeConsoleTab === 'custom' ? 'active' : ''}`}
                        onClick={() => {
                          setActiveConsoleTab('custom');
                          if (isConsoleCollapsed) setIsConsoleCollapsed(false);
                        }}
                        style={{ fontSize: '0.72rem', padding: isSublime3Col ? '3px 6px' : '3px 8px', whiteSpace: 'nowrap' }}
                      >
                        <Terminal size={12} /> {isSublime3Col ? 'I/O' : 'Chạy Thử'}
                      </button>

                      <button
                        type="button"
                        data-testid="tab-build-messages"
                        className={`linear-tab ${activeConsoleTab === 'build' ? 'active' : ''}`}
                        onClick={() => {
                          setActiveConsoleTab('build');
                          if (isConsoleCollapsed) setIsConsoleCollapsed(false);
                        }}
                        style={{ fontSize: '0.72rem', padding: isSublime3Col ? '3px 6px' : '3px 8px', whiteSpace: 'nowrap' }}
                      >
                        <Cog size={12} /> {isSublime3Col ? 'Build' : 'Build messages'}
                        {buildErrorCount > 0 ? (
                          <span
                            style={{
                              marginLeft: '3px',
                              padding: '0 5px',
                              borderRadius: '999px',
                              fontSize: '0.65rem',
                              fontWeight: 600,
                              background: 'rgba(239, 68, 68, 0.22)',
                              color: '#f87171',
                            }}
                          >
                            {buildErrorCount} lỗi
                          </span>
                        ) : buildStatus === 'OK' ? (
                          <span
                            style={{
                              marginLeft: '3px',
                              padding: '0 5px',
                              borderRadius: '999px',
                              fontSize: '0.65rem',
                              fontWeight: 600,
                              background: 'rgba(16, 185, 129, 0.2)',
                              color: '#10b981',
                            }}
                          >
                            {buildWarningCount > 0 ? `${buildWarningCount}w` : '0'}
                          </span>
                        ) : null}
                      </button>

                      <button
                        type="button"
                        className={`linear-tab ${activeConsoleTab === 'result' ? 'active' : ''}`}
                        onClick={() => {
                          setActiveConsoleTab('result');
                          if (isConsoleCollapsed) setIsConsoleCollapsed(false);
                        }}
                        style={{ fontSize: '0.72rem', padding: isSublime3Col ? '3px 6px' : '3px 8px', whiteSpace: 'nowrap' }}
                      >
                        <Sparkles size={12} /> {isSublime3Col ? 'Chấm' : 'Kết Quả'}
                        {currentSubmission && (
                          <VerdictBadge status={currentSubmission.status} size="sm" showLabel={false} />
                        )}
                      </button>

                      <button
                        type="button"
                        data-testid="tab-stress-test"
                        className={`linear-tab ${activeConsoleTab === 'stress' ? 'active' : ''}`}
                        onClick={() => {
                          setActiveConsoleTab('stress');
                          if (isConsoleCollapsed) setIsConsoleCollapsed(false);
                        }}
                        style={{ fontSize: '0.72rem', padding: isSublime3Col ? '3px 6px' : '3px 8px', whiteSpace: 'nowrap' }}
                      >
                        <FlaskConical size={12} /> Sinh Test
                      </button>

                      {!isOfficialExamMode && (
                        <>
                          <button
                            type="button"
                            data-testid="problem-tab-simulate"
                            title="Mô phỏng từng bước (Step Simulator — trực quan biến, mảng 1D/2D & call stack)"
                            className={`linear-tab ${activeConsoleTab === 'simulate' ? 'active' : ''}`}
                            onClick={() => {
                              setActiveConsoleTab('simulate');
                              if (isConsoleCollapsed) setIsConsoleCollapsed(false);
                            }}
                            style={{ fontSize: '0.72rem', padding: isSublime3Col ? '3px 6px' : '3px 8px', whiteSpace: 'nowrap' }}
                          >
                            <SkipForward size={12} /> {isSublime3Col ? 'Step' : 'Mô phỏng'}
                          </button>

                          <button
                            type="button"
                            data-testid="problem-tab-complexity"
                            title="Đo Big-O — Phân tích độ phức tạp, biểu đồ mở rộng N & dự đoán Subtask HSG"
                            className={`linear-tab ${activeConsoleTab === 'complexity' ? 'active' : ''}`}
                            onClick={() => {
                              setActiveConsoleTab('complexity');
                              if (isConsoleCollapsed) setIsConsoleCollapsed(false);
                            }}
                            style={{ fontSize: '0.72rem', padding: isSublime3Col ? '3px 6px' : '3px 8px', whiteSpace: 'nowrap' }}
                          >
                            <Gauge size={12} /> {isSublime3Col ? 'Big-O' : 'Đo Big-O'}
                          </button>
                        </>
                      )}
                    </div>

                    {/* Quick Sample Input Selector Pills inside Console Header */}
                    {activeConsoleTab === 'custom' && !isConsoleCollapsed && samples.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                        {samples.slice(0, isSublime3Col ? 2 : 4).map((s, idx) => (
                          <button
                            key={s.id || idx}
                            type="button"
                            onClick={() => loadSampleToCustomRun(s.input)}
                            style={{
                              fontSize: '0.67rem',
                              fontWeight: 600,
                              padding: '2px 6px',
                              borderRadius: '4px',
                              border: '1px solid var(--border-subtle)',
                              background: customInput === s.input ? 'rgba(56, 189, 248, 0.14)' : 'var(--bg-surface)',
                              color: customInput === s.input ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                            title={`Nạp Input của Ví dụ ${idx + 1}`}
                          >
                            VD {idx + 1}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                    {activeConsoleTab === 'custom' && (customTime !== null || customMemory !== null) && !isConsoleCollapsed && (
                      <div
                        data-testid="custom-run-metrics"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.72rem', color: 'var(--accent-emerald)', fontFamily: 'var(--font-mono)' }}
                      >
                        {customTime !== null && <span>⏱ <strong>{customTime}ms</strong></span>}
                        {customMemory !== null && (
                          <span style={{ color: 'var(--accent-cyan)' }}><strong>{customMemory}MB</strong></span>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setIsConsoleCollapsed(prev => !prev)}
                      style={{ padding: '2px 7px', fontSize: '0.71rem', height: '24px', whiteSpace: 'nowrap' }}
                      title={isConsoleCollapsed ? 'Mở rộng khung Console' : 'Thu gọn khung Console để mở rộng vùng viết Code'}
                    >
                      {isSublime3Col ? (
                        <><ChevronRight size={13} /></>
                      ) : isConsoleCollapsed ? (
                        <><ChevronUp size={13} /> Mở Console</>
                      ) : (
                        <><ChevronDown size={13} /> Thu gọn</>
                      )}
                    </button>
                  </div>
                </div>
                )}

                {/* TAB 2: CODE::BLOCKS BUILD MESSAGES & RAW G++ LOG */}
                {!isConsoleCollapsed && activeConsoleTab === 'build' && (
                  <div style={{ flex: 1, minHeight: 0, padding: '8px 10px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                    <BuildMessagesPanel
                      diagnostics={buildDiagnostics}
                      status={buildStatus}
                      compileTimeMs={buildCompileTimeMs}
                      rawLog={buildRawLog}
                      activeIndex={activeDiagIndex}
                      onJumpToDiagnostic={handleJumpToDiagnostic}
                      onPrevError={handlePrevError}
                      onNextError={handleNextError}
                      onClear={handleClearBuildMessages}
                    />
                  </div>
                )}

                {/* PRACTICE-ONLY TAB: ZERO-GDB STEP-BY-STEP SIMULATOR */}
                {!isConsoleCollapsed && !isOfficialExamMode && activeConsoleTab === 'simulate' && (
                  <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                    <ChauCaoSimulatorPanel
                      serverUrl={serverUrl || ''}
                      activeCppFile={activePracticeCppFile}
                      extraHeaders={getWorkspaceExtraHeaders()}
                      defaultInput={customInput}
                      onActiveStepChange={handleSimActiveStepChange}
                      onDiagnostics={handlePracticeSimDiagnostics}
                    />
                  </div>
                )}

                {/* PRACTICE-ONLY TAB: HYBRID BIG-O COMPLEXITY PROFILER */}
                {!isConsoleCollapsed && !isOfficialExamMode && activeConsoleTab === 'complexity' && (
                  <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                    <ChauCaoComplexityPanel
                      serverUrl={serverUrl || ''}
                      activeCppFile={activePracticeCppFile}
                      cppFiles={practiceCppFiles}
                      extraHeaders={getWorkspaceExtraHeaders()}
                      defaultTimeLimitMs={effTimeLimit}
                      onJumpToLine={handlePracticeComplexityJumpToLine}
                      onDiagnostics={handlePracticeSimDiagnostics}
                    />
                  </div>
                )}

                {/* TAB 1: CHẠY THỬ (CUSTOM RUN) */}
                {!isConsoleCollapsed && activeConsoleTab === 'custom' && (
                  <div className="ide-custom-io-grid">
                    {/* Left (or Top in Sublime 3-Col): Input Textarea / Workspace .inp Selector / Large Input Banner */}
                    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '5px', gap: '5px', flexWrap: 'wrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', minWidth: 0, flexWrap: 'wrap' }}>
                          <label style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-secondary)', letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>
                            {isSublime3Col ? 'input.inp' : 'INPUT'}
                          </label>
                          {/* Run Target .cpp Selector */}
                          {workspaceCppFiles.length > 1 && (
                            <select
                              data-testid="custom-run-target-select"
                              value={runTargetFileId}
                              onChange={(e) => setRunTargetFileId(e.target.value)}
                              title="Chọn tệp .cpp cần chạy thử (Nộp bài vẫn luôn nộp ★ File chính)"
                              style={{
                                height: '21px',
                                fontSize: '0.67rem',
                                fontFamily: 'var(--font-mono)',
                                fontWeight: 600,
                                padding: '0 4px',
                                borderRadius: '4px',
                                border: '1px solid var(--border-subtle)',
                                background: 'var(--bg-surface-elevated)',
                                color: 'var(--text-main)',
                                maxWidth: '126px',
                              }}
                            >
                              <option value="__active__">Chạy: tab đang mở</option>
                              {workspaceCppFiles.map((f) => (
                                <option key={f.id} value={f.id}>
                                  Chạy: {f.name}{f.id === workspace.mainSubmissionFileId ? ' ★' : ''}
                                </option>
                              ))}
                            </select>
                          )}
                          {/* Workspace Data File Input Picker */}
                          {workspaceDataFiles.length > 0 && (
                            <select
                              data-testid="custom-input-source-select"
                              value={workspaceInputFileId}
                              onChange={(e) => {
                                setWorkspaceInputFileId(e.target.value);
                                setForceEditLargeInput(false);
                              }}
                              title="Chọn nguồn dữ liệu đầu vào: nhập tay hoặc lấy trực tiếp từ file trong Workspace"
                              style={{
                                height: '21px',
                                fontSize: '0.67rem',
                                fontFamily: 'var(--font-mono)',
                                fontWeight: 600,
                                padding: '0 4px',
                                borderRadius: '4px',
                                border: '1px solid var(--border-subtle)',
                                background: 'var(--bg-surface-elevated)',
                                color: workspaceInputFileId ? 'var(--accent-amber)' : 'var(--text-secondary)',
                                maxWidth: '126px',
                              }}
                            >
                              <option value="">Nguồn: Nhập tay</option>
                              {workspaceDataFiles.map((f) => (
                                <option key={f.id} value={f.id}>
                                  File: {f.name}
                                </option>
                              ))}
                            </select>
                          )}
                          {genPreviewStatus && genPreviewStatus.type === 'ok' && (
                            <span
                              data-testid="gen-preview-status-badge"
                              title={genPreviewStatus.text}
                              style={{
                                fontSize: '0.67rem',
                                fontWeight: 600,
                                padding: '1px 7px',
                                borderRadius: '999px',
                                background: 'rgba(16, 185, 129, 0.15)',
                                color: 'var(--accent-emerald)',
                                border: '1px solid rgba(16, 185, 129, 0.35)',
                                whiteSpace: 'nowrap',
                                maxWidth: '100%',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {genPreviewStatus.text}
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <input
                            ref={inpFileInputRef}
                            type="file"
                            accept=".inp,.in,.txt,.dat"
                            onChange={handleLoadInpFile}
                            style={{ display: 'none' }}
                          />
                          <button
                            type="button"
                            data-testid="btn-load-inp-file"
                            onClick={() => inpFileInputRef.current?.click()}
                            className="ccj-pressable"
                            style={{
                              background: 'rgba(56, 189, 248, 0.12)',
                              border: '1px solid rgba(56, 189, 248, 0.35)',
                              color: 'var(--accent-cyan)',
                              fontSize: '0.69rem',
                              fontWeight: 600,
                              borderRadius: '5px',
                              padding: '1px 7px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                            }}
                            title="Nạp tệp dữ liệu thử (.inp / .txt tối đa 5 MB)"
                          >
                            <FolderUp size={11} /> Nạp file .inp / .txt
                          </button>
                          {customInput && !workspaceInputFileId && (
                            <button
                              type="button"
                              onClick={() => {
                                userEditedCustomInputRef.current = true;
                                setCustomInput('');
                                setCustomInputFileName(null);
                                setForceEditLargeInput(false);
                              }}
                              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer', padding: 0 }}
                            >
                              Xóa trắng
                            </button>
                          )}
                        </div>
                      </div>

                      {workspaceInputFileId && (() => {
                        const wsFile = workspace.files.find((f) => f.id === workspaceInputFileId);
                        if (!wsFile) return null;
                        const isLargeWsInput = wsFile.content.length > 200_000 && !forceEditLargeInput;
                        const kb = (new Blob([wsFile.content]).size / 1024).toFixed(1);
                        return (
                          <div
                            style={{
                              flex: 1,
                              minHeight: 0,
                              display: 'flex',
                              flexDirection: 'column',
                              background: 'var(--bg-code)',
                              border: '1px solid rgba(245, 158, 11, 0.45)',
                              borderRadius: 'var(--radius-sm)',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                padding: '4px 8px',
                                background: 'rgba(245, 158, 11, 0.12)',
                                borderBottom: '1px solid rgba(245, 158, 11, 0.3)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '6px',
                                fontSize: '0.69rem',
                                fontWeight: 600,
                                color: 'var(--accent-amber)',
                              }}
                            >
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                📄 Chỉnh trực tiếp: {wsFile.name}
                              </span>
                              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
                                {!isExamLocked && wsFile.content.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => updateWorkspaceFileContent(wsFile.id, '', { fromEditor: false })}
                                    style={{
                                      background: 'transparent',
                                      border: 'none',
                                      color: 'var(--text-muted)',
                                      fontSize: '0.66rem',
                                      cursor: 'pointer',
                                      padding: '1px 4px',
                                    }}
                                    title={`Xóa trắng nội dung ${wsFile.name}`}
                                  >
                                    Xóa trắng
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenWorkspaceFile(wsFile.id)}
                                  style={{
                                    background: 'var(--bg-surface)',
                                    border: '1px solid var(--border-subtle)',
                                    color: 'var(--text-main)',
                                    fontSize: '0.66rem',
                                    borderRadius: '4px',
                                    padding: '1px 6px',
                                    cursor: 'pointer',
                                  }}
                                  title={`Mở ${wsFile.name} trên trình soạn thảo chính`}
                                >
                                  Mở tab
                                </button>
                              </div>
                            </div>
                            {isLargeWsInput ? (
                              <div
                                style={{
                                  flex: 1,
                                  minHeight: 0,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  padding: '8px 10px',
                                  gap: '6px',
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                                  <span>Tệp lớn ({kb} KB) — hiển thị 50 dòng đầu để giữ mượt</span>
                                  <button
                                    type="button"
                                    disabled={isExamLocked}
                                    onClick={() => setForceEditLargeInput(true)}
                                    style={{
                                      background: 'var(--bg-surface)',
                                      border: '1px solid var(--border-subtle)',
                                      color: 'var(--text-main)',
                                      fontSize: '0.67rem',
                                      borderRadius: '4px',
                                      padding: '2px 7px',
                                      cursor: isExamLocked ? 'not-allowed' : 'pointer',
                                    }}
                                  >
                                    Mở sửa trực tiếp
                                  </button>
                                </div>
                                <pre
                                  style={{
                                    flex: 1,
                                    minHeight: 0,
                                    margin: 0,
                                    overflowY: 'auto',
                                    fontFamily: 'var(--font-mono)',
                                    fontSize: '0.78rem',
                                    color: 'var(--text-main)',
                                    whiteSpace: 'pre-wrap',
                                  }}
                                >
                                  {wsFile.content.split(/\r?\n/).slice(0, 50).join('\n')}
                                </pre>
                              </div>
                            ) : (
                              <textarea
                                data-testid="workspace-input-file-textarea"
                                value={wsFile.content}
                                readOnly={isExamLocked}
                                disabled={isExamLocked}
                                onChange={(e) => updateWorkspaceFileContent(wsFile.id, e.target.value, { fromEditor: false })}
                                placeholder={`Nhập hoặc chỉnh sửa trực tiếp dữ liệu cho ${wsFile.name}...`}
                                spellCheck={false}
                                style={{
                                  flex: 1,
                                  minHeight: 0,
                                  width: '100%',
                                  resize: 'none',
                                  border: 'none',
                                  background: 'transparent',
                                  color: 'var(--text-main)',
                                  fontFamily: 'var(--font-mono)',
                                  fontSize: '0.79rem',
                                  lineHeight: 1.45,
                                  padding: '8px 10px',
                                  outline: 'none',
                                }}
                              />
                            )}
                          </div>
                        );
                      })()}

                      {!workspaceInputFileId && (customInput.length > 50_000 && !forceEditLargeInput ? (() => {
                        const kb = (new Blob([customInput]).size / 1024).toFixed(1);
                        const allLines = customInput.split(/\r?\n/);
                        const preview50 = allLines.slice(0, 50).join('\n');
                        return (
                          <div
                            data-testid="large-input-banner"
                            style={{
                              flex: 1,
                              minHeight: 0,
                              display: 'flex',
                              flexDirection: 'column',
                              background: 'var(--bg-code)',
                              border: '1px solid rgba(56, 189, 248, 0.4)',
                              borderRadius: 'var(--radius-sm)',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                padding: '6px 10px',
                                background: 'rgba(56, 189, 248, 0.12)',
                                borderBottom: '1px solid rgba(56, 189, 248, 0.3)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '8px',
                                flexWrap: 'wrap',
                                fontSize: '0.71rem',
                                fontWeight: 600,
                                color: 'var(--accent-cyan)',
                              }}
                            >
                              <span>
                                📄 Đã nạp file input lớn ({customInputFileName ? `${customInputFileName} · ` : ''}{kb} KB, {allLines.length.toLocaleString('vi-VN')} dòng) — hiển thị 50 dòng đầu
                              </span>
                              <button
                                type="button"
                                onClick={() => setForceEditLargeInput(true)}
                                style={{
                                  background: 'var(--bg-surface)',
                                  border: '1px solid var(--border-subtle)',
                                  color: 'var(--text-secondary)',
                                  fontSize: '0.67rem',
                                  borderRadius: '4px',
                                  padding: '1px 6px',
                                  cursor: 'pointer',
                                }}
                              >
                                Sửa trực tiếp
                              </button>
                            </div>
                            <pre
                              style={{
                                flex: 1,
                                minHeight: 0,
                                margin: 0,
                                padding: '8px 10px',
                                overflowY: 'auto',
                                overscrollBehavior: 'contain',
                                fontFamily: 'var(--font-mono)',
                                fontSize: '0.78rem',
                                color: 'var(--text-main)',
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-all',
                              }}
                            >
                              {preview50}
                              {allLines.length > 50 ? `\n... (còn ${(allLines.length - 50).toLocaleString('vi-VN')} dòng ẩn để giữ 60fps — sẽ gửi đầy đủ khi chạy)` : ''}
                            </pre>
                          </div>
                        );
                      })() : (
                        <textarea
                          ref={customInputTextareaRef}
                          data-testid="custom-input-textarea"
                          className="input-field"
                          style={{
                            flex: 1,
                            minHeight: 0,
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.84rem',
                            resize: 'none',
                            background: 'var(--bg-code)',
                            color: 'var(--text-main)',
                            borderColor: 'var(--border-subtle)',
                            lineHeight: 1.5,
                            padding: '8px 10px'
                          }}
                          value={customInput}
                          onChange={(e) => {
                            userEditedCustomInputRef.current = true;
                            setCustomInput(e.target.value);
                          }}
                          placeholder="Nhập dữ liệu đầu vào để kiểm tra chương trình (hoặc chọn Ví dụ / Nạp file .inp ở thanh trên)"
                        />
                      ))}
                    </div>

                    {/* Right: Actual Output Display (Zero-Lag LargeOutputViewer + cb_console_runner Footer + Save to Workspace) */}
                    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: '5px', gap: '4px 6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                          <label style={{ fontSize: '0.73rem', fontWeight: 600, color: 'var(--text-secondary)', letterSpacing: '0.02em', whiteSpace: 'nowrap' }}>
                            {isSublime3Col ? 'output.out (STDOUT)' : 'OUTPUT (STDOUT)'}
                          </label>
                          {matchedSampleCheck && (
                            <span style={{
                              fontSize: '0.68rem',
                              fontWeight: 600,
                              padding: '1px 7px',
                              borderRadius: '999px',
                              background: matchedSampleCheck.isMatch ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.16)',
                              color: matchedSampleCheck.isMatch ? 'var(--accent-emerald)' : 'var(--accent-amber)',
                              border: `1px solid ${matchedSampleCheck.isMatch ? 'rgba(16, 185, 129, 0.35)' : 'rgba(245, 158, 11, 0.35)'}`
                            }}>
                              {matchedSampleCheck.isMatch ? `✓ Khớp Ví dụ ${matchedSampleCheck.sampleIndex}` : `⚠ Khác Ví dụ ${matchedSampleCheck.sampleIndex}`}
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0, maxWidth: '100%', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            data-testid="btn-toggle-cb-console-footer"
                            onClick={() =>
                              updateIdeSettings({
                                ...ideSettings,
                                showConsoleRunnerFooter: ideSettings.showConsoleRunnerFooter === false,
                              })
                            }
                            title="Bật / Tắt chân trang cb_console_runner (Process returned 0 ...)"
                            style={{
                              fontSize: '0.62rem',
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 600,
                              padding: '1px 4px',
                              borderRadius: '4px',
                              border: '1px solid var(--border-subtle)',
                              background:
                                ideSettings.showConsoleRunnerFooter !== false
                                  ? 'rgba(16, 185, 129, 0.14)'
                                  : 'transparent',
                              color:
                                ideSettings.showConsoleRunnerFooter !== false
                                  ? 'var(--accent-emerald)'
                                  : 'var(--text-muted)',
                              cursor: 'pointer',
                            }}
                          >
                            [cb_console]
                          </button>
                          {customOutput && (
                            <select
                              data-testid="select-save-stdout-workspace"
                              value=""
                              onChange={(e) => {
                                if (e.target.value) handleSaveOutputToWorkspace(e.target.value);
                              }}
                              title="Lưu trực tiếp Output ra tệp trong Workspace"
                              style={{
                                height: '21px',
                                maxWidth: '84px',
                                fontSize: '0.65rem',
                                fontWeight: 600,
                                padding: '0 3px',
                                borderRadius: '4px',
                                border: '1px solid var(--border-subtle)',
                                background: 'var(--bg-surface-elevated)',
                                color: 'var(--text-secondary)',
                                cursor: 'pointer',
                              }}
                            >
                              <option value="">Lưu...</option>
                              <option value="__new_out__">+ Lưu vào {effOutputFile || 'output.out'}</option>
                              {workspaceDataFiles.map((f) => (
                                <option key={f.id} value={f.id}>
                                  Ghi đè {f.name}
                                </option>
                              ))}
                            </select>
                          )}
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm ccj-pressable"
                            onClick={() => handleRunCustom()}
                            disabled={isRunningCustom || isSubmitting || isExamLocked}
                            title="Biên dịch & chạy thử (F9 / Ctrl+Enter)"
                            style={{ fontSize: '0.68rem', padding: '1px 6px', height: '21px', whiteSpace: 'nowrap' }}
                          >
                            {isRunningCustom ? 'Đang chạy...' : (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                <Play size={9} fill="currentColor" /> Chạy
                              </span>
                            )}
                          </button>
                        </div>
                      </div>
                      <div style={{
                        flex: 1,
                        minHeight: 0,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        overflow: 'hidden',
                      }}>
                        {isRunningCustom ? (
                          <div style={{ flex: 1, background: 'var(--bg-code)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '12px', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-cyan)' }}>
                            <RefreshCw size={15} className="animate-spin" />
                            <span>Đang biên dịch C++ và chạy thử (hỗ trợ output lớn đến 512 KB)...</span>
                          </div>
                        ) : customError ? (
                          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', overscrollBehavior: 'contain', background: 'var(--bg-code)', border: '1px solid rgba(244, 63, 94, 0.35)', borderRadius: 'var(--radius-sm)', padding: '8px 10px' }}>
                            <pre style={{ color: 'var(--accent-rose)', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.5, fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>
                              {customError}
                            </pre>
                            {customOutput && (
                              <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed var(--border-medium)' }}>
                                <LargeOutputViewer
                                  text={customOutput}
                                  title="STDOUT trước khi dừng"
                                  maxInlineHeight="150px"
                                  totalBytes={customOutputTotalBytes}
                                  truncated={customOutputTruncated}
                                  fileName={`${(activeProblem.code || 'solution').toLowerCase()}.out`}
                                  testId="custom-error-stdout-viewer"
                                />
                              </div>
                            )}
                          </div>
                        ) : (
                          <>
                            <div style={{ flex: 1, minHeight: '62px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                              <LargeOutputViewer
                                text={customOutput}
                                maxInlineHeight="100%"
                                totalBytes={customOutputTotalBytes}
                                truncated={customOutputTruncated}
                                fileName={`${(activeProblem.code || 'solution').toLowerCase()}.out`}
                                emptyPlaceholder="Chưa có kết quả. Nhập dữ liệu ở cột trái hoặc nhấn F9 / Ctrl+Enter để chạy thử."
                                compact={isSublime3Col || consoleHeightPx < 340}
                                testId="custom-output-viewer"
                              />
                            </div>
                            {customStderr && (
                              <div
                                data-testid="custom-run-stderr"
                                style={{
                                  maxHeight: '34%',
                                  overflowY: 'auto',
                                  overscrollBehavior: 'contain',
                                  padding: '6px 8px',
                                  borderRadius: '6px',
                                  background: 'rgba(245, 158, 11, 0.12)',
                                  border: '1px solid rgba(245, 158, 11, 0.35)',
                                  flexShrink: 0,
                                }}
                              >
                                <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--accent-amber)', marginBottom: '3px', letterSpacing: '0.02em' }}>
                                  Debug (cerr)
                                </div>
                                <pre style={{ color: 'var(--accent-amber)', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.45, fontSize: '0.8rem', fontFamily: 'var(--font-mono)' }}>
                                  {customStderr}
                                </pre>
                              </div>
                            )}
                            {matchedSampleCheck && !matchedSampleCheck.isMatch && (
                              <div style={{ maxHeight: '28%', overflowY: 'auto', padding: '6px 8px', borderRadius: '6px', background: 'rgba(16, 185, 129, 0.08)', border: '1px dashed rgba(16, 185, 129, 0.4)', flexShrink: 0 }}>
                                <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--accent-emerald)', marginBottom: '3px' }}>
                                  Output mẫu của Ví dụ {matchedSampleCheck.sampleIndex}:
                                </div>
                                <pre style={{ color: 'var(--accent-emerald)', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.4, fontSize: '0.8rem', fontFamily: 'var(--font-mono)' }}>
                                  {matchedSampleCheck.expectedOutput}
                                </pre>
                              </div>
                            )}
                            <div style={{ flexShrink: 0 }}>
                              <CbConsoleRunnerFooter
                                exitCode={customExitCode}
                                timeMs={customTime}
                                visible={ideSettings.showConsoleRunnerFooter !== false}
                              />
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 4: SINH TEST & ĐỐI CHỨNG (100% SELF-WRITTEN WORKSPACE FILES — ZERO PRE-FILLED TEMPLATES!) */}
                {!isConsoleCollapsed && activeConsoleTab === 'stress' && (
                  <div
                    data-testid="stress-test-panel"
                    style={{
                      flex: 1,
                      minHeight: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      padding: '6px 10px',
                      overflowY: 'auto',
                      overscrollBehavior: 'contain',
                    }}
                  >
                    {/* 3 Self-Written Workspace .cpp File Pickers (ZERO pre-filled templates!) */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: isSublime3Col ? '1fr' : 'repeat(3, minmax(0, 1fr))',
                        gap: '6px',
                        padding: '6px 8px',
                        borderRadius: '8px',
                        background: 'var(--bg-surface-elevated)',
                        border: '1px solid var(--border-subtle)',
                        flexShrink: 0,
                      }}
                    >
                      {/* Picker 1: Solution */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <label style={{ fontSize: '0.68rem', fontWeight: 600, color: '#38bdf8' }}>
                          1. Lời giải (Solution ★)
                        </label>
                        <select
                          data-testid="stress-select-solution"
                          className="input-field"
                          value={stressSolutionFileId || workspace.mainSubmissionFileId}
                          onChange={(e) => setStressSolutionFileId(e.target.value)}
                          style={{ height: '25px', padding: '1px 6px', fontSize: '0.71rem', fontFamily: 'var(--font-mono)' }}
                        >
                          {workspaceCppFiles.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}{f.id === workspace.mainSubmissionFileId ? ' ★' : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Picker 2: Brute Force */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                          <label style={{ fontSize: '0.68rem', fontWeight: 600, color: '#10b981' }}>
                            2. Code trâu (Brute)
                          </label>
                          <button
                            type="button"
                            data-testid="btn-create-blank-brute"
                            className="btn btn-outline btn-xs"
                            onClick={() => openInlineNewFileCreator('.cpp', 'brute')}
                            title="Tạo 1 tệp .cpp TRẮNG mới để tự viết Code Trâu (không chèn sẵn code mẫu)"
                            style={{ whiteSpace: 'nowrap', fontSize: '0.62rem', padding: '0 4px', height: '18px' }}
                          >
                            + .cpp trắng
                          </button>
                        </div>
                        <select
                          data-testid="stress-select-brute"
                          className="input-field"
                          value={stressBruteFileId}
                          onChange={(e) => setStressBruteFileId(e.target.value)}
                          style={{ width: '100%', height: '25px', padding: '1px 6px', fontSize: '0.71rem', fontFamily: 'var(--font-mono)' }}
                        >
                          <option value="">-- Chọn file tự viết --</option>
                          {workspaceCppFiles.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Picker 3: Generator */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                          <label style={{ fontSize: '0.68rem', fontWeight: 600, color: '#f59e0b' }}>
                            3. Sinh test (Gen)
                          </label>
                          <button
                            type="button"
                            data-testid="btn-create-blank-gen"
                            className="btn btn-outline btn-xs"
                            onClick={() => openInlineNewFileCreator('.cpp', 'gen')}
                            title="Tạo 1 tệp .cpp TRẮNG mới để tự viết Trình Sinh Test (không chèn sẵn code mẫu)"
                            style={{ whiteSpace: 'nowrap', fontSize: '0.62rem', padding: '0 4px', height: '18px' }}
                          >
                            + .cpp trắng
                          </button>
                        </div>
                        <select
                          data-testid="stress-select-gen"
                          className="input-field"
                          value={stressGenFileId}
                          onChange={(e) => setStressGenFileId(e.target.value)}
                          style={{ width: '100%', height: '25px', padding: '1px 6px', fontSize: '0.71rem', fontFamily: 'var(--font-mono)' }}
                        >
                          <option value="">-- Chọn file tự viết --</option>
                          {workspaceCppFiles.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Stress Test Control Bar — single compact wrapping row so ▶ Chạy Đối Chứng is 100% visible above fold */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '5px 8px',
                        padding: '6px 9px',
                        borderRadius: '8px',
                        background: 'var(--bg-surface-elevated)',
                        border: '1px solid var(--border-subtle)',
                        flexShrink: 0,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                        <select
                          data-testid="stress-num-tests"
                          className="input-field"
                          value={stressNumTests}
                          onChange={(e) => setStressNumTests(Number(e.target.value))}
                          title="Số test ngẫu nhiên"
                          style={{ width: 'auto', padding: '1px 6px', height: '24px', fontSize: '0.71rem', fontWeight: 600 }}
                        >
                          <option value={10}>10 test</option>
                          <option value={25}>25 test</option>
                          <option value={50}>50 test</option>
                          <option value={100}>100 test</option>
                        </select>

                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-secondary)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                          <input
                            type="checkbox"
                            checked={stressStopOnFirst}
                            onChange={(e) => setStressStopOnFirst(e.target.checked)}
                          />
                          Dừng khi sai
                        </label>

                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.69rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                          <span>Seed:</span>
                          <input
                            type="number"
                            value={genPreviewSeed}
                            onChange={(e) => setGenPreviewSeed(Number(e.target.value) || 1)}
                            style={{
                              width: '48px',
                              height: '23px',
                              padding: '0 4px',
                              borderRadius: '4px',
                              border: '1px solid var(--border-subtle)',
                              background: 'var(--bg-surface)',
                              color: 'var(--text-main)',
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.7rem',
                            }}
                          />
                        </label>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          data-testid="btn-preview-gen-input"
                          className="btn btn-secondary btn-xs ccj-pressable"
                          disabled={isPreviewingGen || isRunningStress || isExamLocked || !stressGenFileId}
                          onClick={() => void handlePreviewGenerator()}
                          title="Chạy file Generator bạn tự viết 1 lần với Seed này để nạp vào Input chạy thử"
                          style={{
                            fontSize: '0.69rem',
                            fontWeight: 600,
                            padding: '2px 7px',
                            height: '24px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            borderColor: 'rgba(56, 189, 248, 0.45)',
                            color: 'var(--accent-cyan)',
                          }}
                        >
                          {isPreviewingGen ? <RefreshCw size={11} className="animate-spin" /> : <Dices size={11} />}
                          {isPreviewingGen ? 'Đang sinh...' : 'Sinh thử'}
                        </button>
                        <button
                          type="button"
                          data-testid="btn-stress-tab-guide"
                          className="btn btn-outline btn-xs ccj-pressable"
                          onClick={() => setIsStressGuideOpen(true)}
                          title="Mở Cẩm Nang Tư Duy Tự Viết Stress-Test"
                          style={{ fontSize: '0.69rem', padding: '2px 7px', height: '24px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                        >
                          <BookOpen size={11} /> 📖 HD
                        </button>
                        <button
                          type="button"
                          data-testid="btn-run-stress-test"
                          className="btn btn-primary btn-xs ccj-pressable"
                          disabled={isRunningStress || isSubmitting || isRunningCustom || isExamLocked || !stressBruteFileId || !stressGenFileId}
                          onClick={() => void handleRunStressTest()}
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            padding: '2px 10px',
                            height: '24px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          {isRunningStress ? (
                            <>
                              <RefreshCw size={11} className="animate-spin" /> Đang đối chứng...
                            </>
                          ) : (
                            <>
                              <Play size={10} fill="currentColor" /> Chạy Đối Chứng
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {(!stressBruteFileId || !stressGenFileId) && (
                      <div
                        data-testid="stress-self-written-notice"
                        style={{
                          padding: '9px 12px',
                          borderRadius: '9px',
                          background: 'rgba(56, 189, 248, 0.08)',
                          border: '1px dashed rgba(56, 189, 248, 0.4)',
                          fontSize: '0.76rem',
                          color: 'var(--text-secondary)',
                          lineHeight: 1.5,
                        }}
                      >
                        <strong>Tự rèn luyện kỹ năng Sinh Test:</strong> Hãy tự tạo tệp <code style={{ fontFamily: 'var(--font-mono)' }}>.cpp</code> trắng trong Workspace (bấm <strong>+ Tạo .cpp trắng</strong> hoặc <strong>+ File mới</strong> ở thanh Projects), tự viết code trâu và trình sinh test nhận <code style={{ fontFamily: 'var(--font-mono)' }}>seed</code> từ <code style={{ fontFamily: 'var(--font-mono)' }}>cin</code>, rồi chọn 3 tệp ở trên để đối chứng!
                      </div>
                    )}

                    {genPreviewStatus && (
                      <div
                        data-testid="stress-gen-preview-feedback"
                        style={{
                          padding: '7px 11px',
                          borderRadius: '8px',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          background: genPreviewStatus.type === 'ok' ? 'rgba(16, 185, 129, 0.13)' : 'rgba(244, 63, 94, 0.12)',
                          border: `1px solid ${genPreviewStatus.type === 'ok' ? 'rgba(16, 185, 129, 0.4)' : 'rgba(244, 63, 94, 0.4)'}`,
                          color: genPreviewStatus.type === 'ok' ? 'var(--accent-emerald)' : 'var(--accent-rose)',
                        }}
                      >
                        {genPreviewStatus.text}
                      </div>
                    )}

                    {/* Stress Result Banner / Side-by-Side Counterexample Inspector */}
                    {stressError && (
                      <div
                        data-testid="stress-test-result"
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          background: 'rgba(244, 63, 94, 0.12)',
                          border: '1px solid rgba(244, 63, 94, 0.4)',
                          color: 'var(--accent-rose)',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                        }}
                      >
                        ✗ {stressError}
                      </div>
                    )}

                    {stressResult && (
                      <div data-testid="stress-test-result">
                        {stressResult.status === 'ALL_PASSED' ? (
                          <div
                            style={{
                              padding: '11px 14px',
                              borderRadius: '11px',
                              background: 'rgba(16, 185, 129, 0.14)',
                              border: '1.5px solid rgba(16, 185, 129, 0.45)',
                              color: 'var(--accent-emerald)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: '8px',
                              fontSize: '0.84rem',
                              fontWeight: 600,
                            }}
                          >
                            <span>
                              ✓ Vượt qua {stressResult.passedCount}/{stressResult.totalRun} test ngẫu nhiên (Max: {stressResult.maxSolTimeMs ?? 0} ms)
                            </span>
                            <span style={{ fontSize: '0.73rem', fontFamily: 'var(--font-mono)', opacity: 0.9 }}>
                              Tổng thời gian: {stressResult.totalTimeMs ?? 0} ms
                              {stressResult.budgetExceeded ? ' (Chạm trần 15s)' : ''}
                            </span>
                          </div>
                        ) : stressResult.status === 'COUNTEREXAMPLE_FOUND' && stressResult.firstFailure ? (
                          <div
                            style={{
                              padding: '11px 14px',
                              borderRadius: '12px',
                              background: 'rgba(244, 63, 94, 0.1)',
                              border: '1.5px solid rgba(244, 63, 94, 0.45)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '10px',
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                              <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--accent-rose)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span>
                                  ✗ Tìm thấy Test Sai tại Test #{stressResult.firstFailure.testIndex} (Seed {stressResult.firstFailure.seed} · {stressResult.firstFailure.status})
                                </span>
                                <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                                  Pass {stressResult.passedCount}/{stressResult.totalRun}
                                </span>
                              </div>
                              <button
                                type="button"
                                data-testid="btn-load-counterexample"
                                className="btn btn-secondary btn-xs ccj-pressable"
                                onClick={() => handleLoadCounterexampleToCustomRun(stressResult.firstFailure.input || '')}
                                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600, fontSize: '0.74rem', padding: '4px 10px' }}
                              >
                                <Download size={12} /> Nạp Test Sai vào Chạy Thử
                              </button>
                            </div>

                            <div className="ide-stress-counter-grid">
                              <LargeOutputViewer
                                text={stressResult.firstFailure.input || ''}
                                title="Input sinh ra (gen.cpp)"
                                maxInlineHeight="185px"
                                fileName={`counterexample_test${stressResult.firstFailure.testIndex}.inp`}
                                accentColor="#38bdf8"
                                compact={true}
                                testId="stress-counter-input"
                              />
                              <LargeOutputViewer
                                text={stressResult.firstFailure.expectedOutput || ''}
                                title="Code Trâu (Đúng)"
                                maxInlineHeight="185px"
                                fileName="brute_expected.out"
                                accentColor="#10b981"
                                compact={true}
                                testId="stress-counter-expected"
                              />
                              <LargeOutputViewer
                                text={stressResult.firstFailure.actualOutput || stressResult.firstFailure.stderr || '(Trống)'}
                                title={`Code Bạn (${stressResult.firstFailure.status})`}
                                maxInlineHeight="185px"
                                fileName="solution_actual.out"
                                accentColor="#f43f5e"
                                compact={true}
                                testId="stress-counter-actual"
                              />
                            </div>
                          </div>
                        ) : (
                          <div
                            style={{
                              padding: '10px 12px',
                              borderRadius: '10px',
                              background: 'rgba(244, 63, 94, 0.12)',
                              border: '1px solid rgba(244, 63, 94, 0.42)',
                              color: 'var(--accent-rose)',
                            }}
                          >
                            <div style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '4px' }}>
                              ✗ Lỗi Sinh Test ({stressResult.status})
                              {stressResult.failedTest ? ` — tại Test #${stressResult.failedTest}` : ''}
                            </div>
                            <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.76rem', whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>
                              {stressResult.error || 'Không thể hoàn tất quá trình sinh test.'}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: KẾT QUẢ CHẤM BÀI (OFFICIAL SUBMISSION ONLY) */}
                {!isConsoleCollapsed && activeConsoleTab === 'result' && (
                  <div style={{ flex: 1, minHeight: 0, padding: '12px 16px', overflowY: 'auto' }}>
                    {judgeProgress && (
                      <div
                        data-testid="pd-live-plasma-bar"
                        style={{ marginBottom: '12px', background: 'rgba(99, 102, 241, 0.1)', padding: '10px 14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-glow)' }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '7px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <RefreshCw size={15} className="animate-spin" style={{ color: 'var(--primary-light)' }} />
                            <span style={{ fontSize: '0.86rem', fontWeight: 600 }}>{judgeProgress.message}</span>
                          </div>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', fontWeight: 600, color: 'var(--accent-cyan)' }}>
                            {judgeProgress.total
                              ? `${Math.min(100, Math.round((judgeProgress.current / judgeProgress.total) * 100))}%`
                              : '...'}
                          </span>
                        </div>
                        <div className="pd-plasma-track">
                          <div
                            className="pd-plasma-fill"
                            style={{
                              width: `${judgeProgress.total ? Math.max(8, Math.min(100, (judgeProgress.current / judgeProgress.total) * 100)) : 32}%`,
                            }}
                          />
                        </div>
                        {liveProgressChips.length > 0 && (() => {
                          const isStrictHiddenExam = Boolean(
                            effectiveContestId && !isVirtualSession && contestInfo?.hideTestDetailsForStudents
                          );
                          const canFlipLive =
                            !isStrictHiddenExam &&
                            !isReducedMotionActive() &&
                            document.documentElement.getAttribute('data-ui-3d') !== 'off';

                          return (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '8px' }}>
                              {liveProgressChips.map(chip => {
                                const verdictToneClass =
                                  chip.status === 'AC'
                                    ? 'tc3d-verdict-ac'
                                    : chip.status === 'TLE' || chip.status === 'MLE'
                                      ? 'tc3d-verdict-tle'
                                      : chip.status === 'RE'
                                        ? 'tc3d-verdict-re'
                                        : chip.status
                                          ? 'tc3d-verdict-wa'
                                          : 'badge-primary';

                                return canFlipLive ? (
                                  <span key={chip.key} className="tc3d-live-chip-scene">
                                    <span className={`tc3d-live-chip ${verdictToneClass}`}>
                                      T{String(chip.index).padStart(2, '0')}
                                      {chip.status ? ` ${chip.status}` : ''}
                                    </span>
                                  </span>
                                ) : (
                                  <span
                                    key={chip.key}
                                    className={`badge ${chip.status === 'AC' ? 'badge-ac' : chip.status ? 'badge-wa' : 'badge-primary'}`}
                                    style={{ fontSize: '0.68rem', padding: '2px 8px' }}
                                  >
                                    T{String(chip.index).padStart(2, '0')}
                                  </span>
                                );
                              })}
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {currentSubmission ? (
                      <div>
                        {/* Verdict Summary Header */}
                        <div
                          ref={verdictStampScopeRef}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            background: 'var(--bg-surface-elevated)',
                            padding: '10px 14px',
                            borderRadius: 'var(--radius-md)',
                            marginBottom: '12px',
                            border: '1px solid var(--border-subtle)',
                            flexWrap: 'wrap',
                            gap: '10px'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                            <VerdictBadge
                              key={`${currentSubmission.id}-${currentSubmission.status}`}
                              status={currentSubmission.status}
                              size="lg"
                              animate={true}
                            />
                            {(['WA', 'TLE', 'RE', 'MLE', 'CE'] as const).includes(currentSubmission.status as any) && (() => {
                              const stampMap: Record<string, { color: string; label: string; icon: React.ReactNode }> = {
                                WA: { color: '#f59e0b', label: 'SAI KẾT QUẢ · WA', icon: <ShieldAlert size={16} /> },
                                TLE: { color: '#a855f7', label: 'QUÁ THỜI GIAN · TLE', icon: <Hourglass size={16} /> },
                                RE: { color: '#f43f5e', label: 'LỖI THỰC THI · RE', icon: <Zap size={16} /> },
                                MLE: { color: '#fb923c', label: 'QUÁ BỘ NHỚ · MLE', icon: <Cpu size={16} /> },
                                CE: { color: '#ef4444', label: 'LỖI BIÊN DỊCH · CE', icon: <Wrench size={16} /> },
                              };
                              const st = stampMap[currentSubmission.status];
                              return st ? (
                                <div
                                  data-testid="pd-verdict-stamp"
                                  data-verdict={currentSubmission.status}
                                  className="pd-verdict-stamp"
                                  style={{ '--stamp-color': st.color } as React.CSSProperties}
                                >
                                  {st.icon}
                                  <span>{st.label}</span>
                                </div>
                              ) : null;
                            })()}
                            <div>
                              <div style={{ fontSize: '1.08rem', fontWeight: 600, color: 'var(--text-main)' }}>
                                Điểm: <RollingNumber value={Number(currentSubmission.score) || 0} style={{ color: 'var(--accent-emerald)' }} /> / {problem.points || 100} điểm
                              </div>
                              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span>Đạt: <strong>{currentSubmission.passedTests}/{currentSubmission.totalTests}</strong> test</span>
                                {(currentSubmission.contestTitle || contestTitle || contestInfo?.title) && (
                                  <span style={{ color: 'var(--primary-light)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    • <Trophy size={12} /> {currentSubmission.contestTitle || contestTitle || contestInfo?.title}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: '16px', fontFamily: "var(--ccj-font-mono, 'Source Code Pro', var(--font-mono))", fontVariantNumeric: 'tabular-nums', fontSize: '0.82rem' }}>
                            <div>
                              <span style={{ color: 'var(--ccj-on-surface-variant, var(--text-muted))' }}>Time: </span>
                              <RollingNumber value={Number(currentSubmission.executionTime) || 0} suffix="ms" style={{ color: 'var(--ccj-secondary, var(--accent-cyan))', fontWeight: 600 }} />
                            </div>
                            <div>
                              <span style={{ color: 'var(--ccj-on-surface-variant, var(--text-muted))' }}>RAM: </span>
                              <span style={{ color: 'var(--ccj-primary, var(--primary-light))', fontWeight: 600 }}>{currentSubmission.memoryUsed || 0} KB</span>
                            </div>
                          </div>
                        </div>

                        {/* Compilation Error Display */}
                        {currentSubmission.compileError && (
                          <div style={{
                            background: 'rgba(244, 63, 94, 0.08)',
                            border: '1px solid rgba(244, 63, 94, 0.3)',
                            borderRadius: 'var(--radius-md)',
                            padding: '12px',
                            marginBottom: '12px'
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--accent-rose)', fontWeight: 600, fontSize: '0.82rem', marginBottom: '6px' }}>
                              <AlertCircle size={15} /> THÔNG BÁO LỖI BIÊN DỊCH (COMPILATION ERROR)
                            </div>
                            <pre style={{
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.8rem',
                              color: 'var(--accent-rose)',
                              whiteSpace: 'pre-wrap',
                              margin: 0,
                              maxHeight: '160px',
                              overflowY: 'auto'
                            }}>
                              {currentSubmission.compileError}
                            </pre>
                          </div>
                        )}

                        {/* Test Case Status Grid */}
                        {currentSubmission.details && currentSubmission.details.length > 0 && (
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span>CHI TIẾT TỪNG TEST CASE ({currentSubmission.passedTests}/{currentSubmission.totalTests})</span>
                                {currentSubmission.canViewDetails ? (
                                  <span style={{
                                    fontSize: '0.68rem',
                                    padding: '1px 7px',
                                    borderRadius: '12px',
                                    background: 'rgba(16, 185, 129, 0.15)',
                                    color: 'var(--accent-emerald)',
                                    fontWeight: 600,
                                    border: '1px solid rgba(16, 185, 129, 0.3)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}>
                                    <Check size={10} /> Mở khóa xem test
                                  </span>
                                ) : (
                                  <span style={{
                                    fontSize: '0.68rem',
                                    padding: '1px 7px',
                                    borderRadius: '12px',
                                    background: 'rgba(245, 158, 11, 0.15)',
                                    color: 'var(--accent-amber)',
                                    fontWeight: 600,
                                    border: '1px solid rgba(245, 158, 11, 0.3)',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}>
                                    <Lock size={10} /> Bảo mật trong giờ thi
                                  </span>
                                )}
                              </div>
                            </div>

                            <div style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))',
                              gap: '8px'
                            }}>
                              {(() => {
                                const isStrictHiddenExam = Boolean(
                                  effectiveContestId &&
                                  !isVirtualSession &&
                                  (contestInfo?.hideTestDetailsForStudents || currentSubmission.canViewDetails === false)
                                );
                                const allow3dFlip =
                                  !isStrictHiddenExam &&
                                  !isReducedMotionActive() &&
                                  document.documentElement.getAttribute('data-ui-3d') !== 'off';

                                return currentSubmission.details.map((detail, idx) => {
                                  const isPassed = detail.status === 'AC';
                                  const isTleMle = detail.status === 'TLE' || detail.status === 'MLE';
                                  const isRe = detail.status === 'RE';
                                  const accentVar = isPassed
                                    ? 'var(--status-ac-text)'
                                    : isTleMle
                                      ? 'var(--status-tle-text)'
                                      : isRe
                                        ? 'var(--status-re-text)'
                                        : 'var(--status-wa-text)';
                                  const borderColor = isPassed
                                    ? 'var(--status-ac-border)'
                                    : isTleMle
                                      ? 'var(--status-tle-border)'
                                      : isRe
                                        ? 'var(--status-re-border)'
                                        : 'var(--status-wa-border)';
                                  const tintBg = isPassed
                                    ? 'var(--status-ac-bg)'
                                    : isTleMle
                                      ? 'var(--status-tle-bg)'
                                      : isRe
                                        ? 'var(--status-re-bg)'
                                        : 'var(--status-wa-bg)';

                                  const testIndex = detail.testIndex || (idx + 1);
                                  const isSelected = expandedTestIdx === idx;
                                  const chipKey = `${currentSubmission.id}:tc:${testIndex}`;
                                  const shouldFlip = !poppedTestKeysRef.current.has(chipKey);
                                  if (shouldFlip) poppedTestKeysRef.current.add(chipKey);

                                  const cardInner = (
                                    <div
                                      onClick={() => handleToggleTestDetail(idx, detail)}
                                      style={{
                                        background: isSelected ? 'var(--bg-surface-elevated)' : 'var(--bg-app)',
                                        border: isSelected ? `2px solid ${accentVar}` : `1px solid ${borderColor}`,
                                        borderRadius: '6px',
                                        padding: '6px 10px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '6px',
                                        cursor: 'pointer',
                                        transition: 'border-color 0.15s ease, background-color 0.15s ease',
                                      }}
                                      title={currentSubmission.canViewDetails ? `Bấm để xem chi tiết Test ${testIndex}` : `Test ${testIndex}`}
                                    >
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                        <span style={{
                                          display: 'inline-flex',
                                          alignItems: 'center',
                                          justifyContent: 'center',
                                          width: '20px',
                                          height: '20px',
                                          borderRadius: '50%',
                                          background: tintBg,
                                          color: accentVar,
                                          fontWeight: 600,
                                          fontSize: '0.74rem',
                                          flexShrink: 0
                                        }}>
                                          {isPassed ? '✓' : '✗'}
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                                            <span>Test {String(testIndex).padStart(2, '0')}</span>
                                            {currentSubmission.canViewDetails ? (
                                              <Eye size={11} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
                                            ) : (
                                              <Lock size={10} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                                            )}
                                          </div>
                                          <div style={{ fontSize: '0.68rem', color: 'var(--ccj-on-surface-variant, var(--text-muted))', fontFamily: "var(--ccj-font-mono, 'Source Code Pro', var(--font-mono))", fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                                            {detail.time || 0}ms • {detail.scoreEarned || 0}đ
                                          </div>
                                        </div>
                                      </div>

                                      <span
                                        className="badge"
                                        title={`Trạng thái Test ${testIndex}: ${detail.status}`}
                                        style={{
                                          background: tintBg,
                                          color: accentVar,
                                          border: `1px solid ${borderColor}`,
                                          fontSize: '0.7rem',
                                          fontWeight: 600,
                                          padding: '2px 8px',
                                          whiteSpace: 'nowrap',
                                          flexShrink: 0,
                                          letterSpacing: '0em'
                                        }}
                                      >
                                        {detail.status}
                                      </span>
                                    </div>
                                  );

                                  if (!allow3dFlip) {
                                    return <div key={chipKey}>{cardInner}</div>;
                                  }

                                  return (
                                    <div key={chipKey} className="tc3d-flip-scene" data-testid={`tc3d-tile-${testIndex}`}>
                                      <div
                                        className={`tc3d-flip-inner ${shouldFlip ? 'is-flipping' : ''}`}
                                        style={{ animationDelay: shouldFlip ? `${Math.min(idx, 12) * 18}ms` : undefined }}
                                      >
                                        <div className="tc3d-flip-front" aria-hidden="true">
                                          Test #{String(testIndex).padStart(2, '0')}
                                        </div>
                                        <div className="tc3d-flip-back">
                                          {cardInner}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                });
                              })()}
                            </div>

                            {/* Selected Test Detail Panel */}
                            {expandedTestIdx !== null && currentSubmission.details[expandedTestIdx] && (() => {
                              const detail = currentSubmission.details[expandedTestIdx];
                              const testIndex = detail.testIndex || (expandedTestIdx + 1);
                              const isPassed = detail.status === 'AC';

                              return (
                                <div style={{
                                  marginTop: '12px',
                                  background: 'var(--bg-surface-elevated)',
                                  border: `1px solid ${isPassed ? 'rgba(16, 185, 129, 0.4)' : 'rgba(244, 63, 94, 0.4)'}`,
                                  borderRadius: 'var(--radius-md)',
                                  padding: '14px',
                                  animation: 'fadeIn 0.2s ease-out'
                                }}>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                      <div style={{
                                        width: '26px',
                                        height: '26px',
                                        borderRadius: '6px',
                                        background: isPassed ? 'rgba(16, 185, 129, 0.2)' : 'rgba(244, 63, 94, 0.2)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: isPassed ? 'var(--accent-emerald)' : 'var(--accent-rose)',
                                        fontWeight: 600,
                                        fontSize: '0.9rem'
                                      }}>
                                        {isPassed ? '✓' : '✗'}
                                      </div>
                                      <div>
                                        <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                          <span>Chi Tiết Test {String(testIndex).padStart(2, '0')}</span>
                                          <VerdictBadge status={detail.status} size="sm" />
                                        </div>
                                        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: '2px' }}>
                                          Thời gian: <strong>{detail.time || 0}ms</strong> • Bộ nhớ: <strong>{detail.memory || 0} KB</strong> • Điểm: <strong>{detail.scoreEarned || 0}đ</strong>
                                        </div>
                                      </div>
                                    </div>

                                    <button
                                      type="button"
                                      className="btn btn-outline btn-sm"
                                      onClick={() => setExpandedTestIdx(null)}
                                      style={{ padding: '2px 8px', fontSize: '0.73rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                    >
                                      <X size={12} /> Đóng
                                    </button>
                                  </div>

                                  {loadingFullTestIdx === expandedTestIdx ? (
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', padding: '20px', color: 'var(--accent-cyan)' }}>
                                      <RefreshCw size={16} className="animate-spin" />
                                      <span>Đang tải nội dung test case từ máy chủ...</span>
                                    </div>
                                  ) : (currentSubmission.canViewDetails || detail.input !== undefined) ? (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                      {detail.input !== undefined && (
                                        <div>
                                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                                            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--accent-cyan)' }}>
                                              DỮ LIỆU ĐẦU VÀO (INPUT):
                                            </span>
                                            <button
                                              type="button"
                                              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '3px', padding: 0 }}
                                              onClick={() => copyToClipboard(detail.input || '', 'in', 999)}
                                            >
                                              <Copy size={11} /> Chép Input
                                            </button>
                                          </div>
                                          <pre style={{ margin: 0, background: 'var(--bg-code)', padding: '8px 10px', borderRadius: '4px', fontSize: '0.8rem', fontFamily: 'var(--font-mono)', maxHeight: '140px', overflowY: 'auto', whiteSpace: 'pre-wrap', color: 'var(--text-main)', border: '1px solid var(--border-subtle)' }}>
                                            {detail.input || '(Trống)'}
                                          </pre>
                                        </div>
                                      )}

                                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                                        <div>
                                          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                                            KẾT QUẢ BÀI LÀM (YOUR OUTPUT):
                                          </div>
                                          <pre style={{ margin: 0, background: 'var(--bg-code)', padding: '8px 10px', borderRadius: '4px', fontSize: '0.8rem', fontFamily: 'var(--font-mono)', maxHeight: '140px', overflowY: 'auto', whiteSpace: 'pre-wrap', color: isPassed ? 'var(--accent-emerald)' : 'var(--accent-rose)', border: '1px solid var(--border-subtle)' }}>
                                            {detail.userOutput || '(Trống)'}
                                          </pre>
                                        </div>

                                        <div>
                                          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--accent-emerald)', marginBottom: '4px' }}>
                                            ĐÁP ÁN ĐÚNG (EXPECTED OUTPUT):
                                          </div>
                                          <pre style={{ margin: 0, background: 'var(--bg-code)', padding: '8px 10px', borderRadius: '4px', fontSize: '0.8rem', fontFamily: 'var(--font-mono)', maxHeight: '140px', overflowY: 'auto', whiteSpace: 'pre-wrap', color: 'var(--accent-emerald)', border: '1px solid var(--border-subtle)' }}>
                                            {detail.expectedOutput || '(Trống)'}
                                          </pre>
                                        </div>
                                      </div>

                                      {detail.status === 'WA' && (detail.diff || detail.userOutput) && (
                                        <div style={{ marginTop: '4px' }}>
                                          <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--accent-amber)', marginBottom: '4px' }}>
                                            SO SÁNH KHÁC BIẾT CHI TIẾT (DIFF WA):
                                          </div>
                                          <DiffViewer
                                            diff={detail.diff || []}
                                            truncated={detail.diffTruncated}
                                            userOutput={detail.userOutput}
                                            expectedOutput={detail.expectedOutput}
                                            showRawFallback={true}
                                          />
                                        </div>
                                      )}
                                    </div>
                                  ) : (
                                    <div style={{
                                      background: 'rgba(245, 158, 11, 0.08)',
                                      border: '1px solid rgba(245, 158, 11, 0.3)',
                                      borderRadius: '6px',
                                      padding: '14px',
                                      textAlign: 'center'
                                    }}>
                                      <Lock size={22} style={{ color: 'var(--accent-amber)', margin: '0 auto 6px auto' }} />
                                      <div style={{ color: 'var(--accent-amber)', fontWeight: 600, fontSize: '0.86rem', marginBottom: '3px' }}>
                                        Test Case Đang Được Bảo Mật Trong Kỳ Thi
                                      </div>
                                      <p style={{ color: 'var(--text-secondary)', fontSize: '0.78rem', margin: 0, lineHeight: 1.5 }}>
                                        Nội dung chi tiết Input và Đáp án sẽ được mở sau khi thời gian thi chính thức kết thúc.
                                      </p>
                                    </div>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        )}

                        {/* Batch mode message */}
                        {currentSubmission.status === 'QUEUED' && (
                          <div style={{ marginTop: '12px', background: 'rgba(56,189,248,0.1)', border: '1px solid rgba(56,189,248,0.3)', borderRadius: 'var(--radius-md)', padding: '10px 14px' }}>
                            <strong style={{ color: 'var(--accent-cyan)', display: 'block', fontSize: '0.84rem', marginBottom: '2px' }}>
                              Đã thu bài thành công
                            </strong>
                            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                              Hệ thống đang hoạt động ở chế độ thu bài. Kết quả chính thức sẽ được công bố khi giáo viên kết thúc thời gian thi.
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div style={{ textAlign: 'center', padding: '26px', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                        Chưa có bài nộp nào trong phiên này. Nhấn <strong>"Nộp Bài Chấm Điểm"</strong> (Ctrl+Shift+Enter) để chấm với bộ test chính thức!
                      </div>
                    )}
                  </div>
                )}
                  </div>
                </div>
              </div>

              {/* 2E. ALWAYS-ON COMPACT 24px REAL-IDE STATUS BAR (Save Dot + Cursor + Shortcuts) */}
              <div className="ide-studio-statusbar" data-testid="ide-status-bar">
                <div
                  className="ide-statusbar-left"
                  style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', flex: '1 1 auto' }}
                >
                  <span
                    data-testid="ide-save-status"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      color: isConnected ? 'inherit' : 'var(--accent-amber)',
                      fontWeight: 600,
                      minWidth: 0,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    <span
                      style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '50%',
                        background: isConnected ? '#10b981' : '#f59e0b',
                        boxShadow: isConnected ? '0 0 6px rgba(16, 185, 129, 0.5)' : 'none',
                        display: 'inline-block',
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {isConnected ? codeSaveStatus : 'Offline (Đã lưu nháp)'}
                    </span>
                  </span>
                  <span style={{ opacity: 0.45, flexShrink: 0 }}>•</span>
                  <span style={{ fontWeight: 600, flexShrink: 0 }}>{activeSkinPreset.shortName}</span>
                  <span style={{ opacity: 0.45, flexShrink: 0 }}>•</span>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>
                    {activeFileName}
                  </span>
                  <span style={{ opacity: 0.45, flexShrink: 0 }}>•</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>Ln {cursorPos.line}, Col {cursorPos.col}</span>
                  <span style={{ opacity: 0.45, flexShrink: 0 }}>•</span>
                  <span style={{ fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>Spaces: {ideSettings.tabSize}</span>
                  <span style={{ opacity: 0.45, flexShrink: 0 }}>•</span>
                  <button
                    type="button"
                    data-testid="statusbar-toggle-code-completion"
                    onClick={() =>
                      updateIdeSettings({
                        ...ideSettings,
                        codeCompletion: ideSettings.codeCompletion === false,
                      })
                    }
                    title={
                      ideSettings.codeCompletion !== false
                        ? 'Đang bật gợi ý code (Code Completion) — Nhấn để tắt'
                        : 'Đang tắt gợi ý code (Code Completion) — Nhấn để bật'
                    }
                    style={{
                      background: 'transparent',
                      border: 'none',
                      padding: '0 4px',
                      margin: 0,
                      color: 'inherit',
                      font: 'inherit',
                      fontWeight: 600,
                      cursor: 'pointer',
                      flexShrink: 0,
                      opacity: ideSettings.codeCompletion !== false ? 0.95 : 0.65,
                      textDecoration: ideSettings.codeCompletion !== false ? 'none' : 'line-through',
                    }}
                  >
                    Gợi ý: {ideSettings.codeCompletion !== false ? 'Bật' : 'Tắt'}
                  </button>
                  <span style={{ opacity: 0.45, flexShrink: 0 }}>•</span>
                  <span style={{ flexShrink: 0 }}>C++17 (g++ -O2)</span>
                </div>
                <div
                  className="ide-statusbar-right"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', minWidth: 0, flexShrink: 1, overflow: 'hidden' }}
                >
                  <span style={{ opacity: 0.78, fontSize: '0.67rem', whiteSpace: 'nowrap', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    Ctrl+S · Ctrl+F9 Build · F9 Run · Alt+Q Đề · Ctrl+` Console
                  </span>
                  <span className="ide-statusbar-shield" style={{ flexShrink: 0 }}>
                    🛡️ IDE Nội Bộ
                  </span>
                </div>
              </div>
            </div>
          }
        />
      </div>

      {/* In-App Feedback Toast (positioned below top toolbar to avoid overlap) */}
      {uiToast && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            top: '52px',
            right: '16px',
            zIndex: 1200,
            maxWidth: '380px',
            padding: '10px 14px',
            borderRadius: '10px',
            background: uiToast.type === 'error'
              ? 'rgba(185, 28, 28, 0.96)'
              : uiToast.type === 'success'
                ? 'rgba(4, 120, 87, 0.96)'
                : 'rgba(15, 23, 42, 0.96)',
            color: '#ffffff',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            boxShadow: '0 12px 30px rgba(0, 0, 0, 0.35)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.82rem',
            fontWeight: 600,
          }}
        >
          <span style={{ flex: 1 }}>{uiToast.message}</span>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => setUiToast(null)}
            style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer', padding: '2px', display: 'flex' }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL GỢI Ý CÓ "GIÁ" (ANTI-ROTE HINTS)                    */}
      {/* ======================================================== */}
      {showHintsModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px'
          }}
          onClick={() => {
            setShowHintsModal(false);
            setConfirmHintMuc(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Gợi Ý Giải Pháp - ${problem.code}`}
            className="glass-card"
            style={{
              width: '100%',
              maxWidth: '620px',
              maxHeight: '85vh',
              overflowY: 'auto',
              padding: '24px',
              border: '1.5px solid rgba(245, 158, 11, 0.4)',
              background: 'var(--bg-surface-elevated)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <HelpCircle size={22} style={{ color: 'var(--medal-gold-text)' }} />
                <h3 style={{ fontSize: '1.15rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                  Gợi Ý Giải Pháp - [{problem.code}]
                </h3>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                className="btn btn-outline btn-xs"
                onClick={() => {
                  setShowHintsModal(false);
                  setConfirmHintMuc(null);
                }}
                style={{ padding: '4px 8px' }}
              >
                <X size={14} />
              </button>
            </div>

            {hintError && (
              <div style={{ marginBottom: '14px' }}>
                <StatusBanner variant="error" title="Không thể mở gợi ý" message={hintError} />
              </div>
            )}

            <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginBottom: '18px', lineHeight: 1.5 }}>
              Hệ thống cung cấp 3 mức gợi ý tăng dần. Mở gợi ý sẽ trừ điểm tự lực của bài tập này để đánh giá trung thực mức độ tự giải của học sinh.
            </p>

            {loadingHints ? (
              <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                <RefreshCw size={20} className="spin" style={{ marginBottom: '8px' }} />
                <div>Đang tải thông tin gợi ý...</div>
              </div>
            ) : !hintInfo || !hintInfo.levels || hintInfo.levels.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                Bài tập này hiện chưa có gợi ý từ giáo viên.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {hintInfo.levels.map((lvl: any) => {
                  const getLvlTitle = (m: number) => {
                    switch (m) {
                      case 1: return 'Mức 1: Hướng suy nghĩ ban đầu';
                      case 2: return 'Mức 2: Ý tưởng thuật toán chi tiết';
                      case 3: return 'Mức 3: Khung code mẫu (Template)';
                      default: return `Mức ${m}`;
                    }
                  };

                  return (
                    <div
                      key={lvl.muc}
                      style={{
                        padding: '14px 18px',
                        borderRadius: '8px',
                        background: 'var(--bg-app)',
                        border: `1px solid ${lvl.isOpened ? 'rgba(16, 185, 129, 0.4)' : 'var(--border-subtle)'}`
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                            {getLvlTitle(lvl.muc)}
                          </span>
                          <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.15)', color: 'var(--status-wa-text)', fontSize: '0.72rem' }}>
                            Trừ {lvl.diemTru} điểm tự lực
                          </span>
                        </div>

                        {lvl.isOpened ? (
                          <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: 'var(--status-ac-text)', fontSize: '0.72rem' }}>
                            Đã mở
                          </span>
                        ) : !lvl.canUnlock ? (
                          <span style={{ fontSize: '0.72rem', color: 'var(--status-wa-text)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Lock size={12} /> Cần nộp sai ≥ 3 lần
                          </span>
                        ) : null}
                      </div>

                      {lvl.isOpened ? (
                        <div style={{
                          background: 'var(--bg-code)',
                          padding: '12px 14px',
                          borderRadius: '6px',
                          fontSize: '0.84rem',
                          color: 'var(--text-main)',
                          whiteSpace: 'pre-wrap',
                          fontFamily: lvl.muc === 3 ? 'var(--font-mono)' : 'inherit',
                          border: '1px solid rgba(16, 185, 129, 0.25)'
                        }}>
                          {lvl.noiDung}
                        </div>
                      ) : (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '10px' }}>
                          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                            {lvl.lockReason || 'Nội dung đang được ẩn.'}
                          </span>
                          {confirmHintMuc === lvl.muc ? (
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                type="button"
                                className="btn btn-primary btn-xs"
                                disabled={unlockingHintMuc === lvl.muc}
                                onClick={() => handleUnlockHint(lvl.muc)}
                                style={{
                                  background: '#d97706',
                                  borderColor: '#b45309',
                                  padding: '4px 10px',
                                  fontWeight: 600
                                }}
                              >
                                {unlockingHintMuc === lvl.muc ? 'Đang mở...' : `Xác nhận trừ ${lvl.diemTru}đ`}
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-xs"
                                onClick={() => setConfirmHintMuc(null)}
                                style={{ padding: '4px 10px' }}
                              >
                                Hủy
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-primary btn-xs"
                              disabled={!lvl.canUnlock || unlockingHintMuc === lvl.muc}
                              onClick={() => setConfirmHintMuc(lvl.muc)}
                              style={{
                                background: '#d97706',
                                borderColor: '#b45309',
                                padding: '4px 12px',
                                fontWeight: 600
                              }}
                            >
                              {unlockingHintMuc === lvl.muc ? 'Đang mở...' : `Mở Mức ${lvl.muc} (-${lvl.diemTru}đ)`}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full Original Exam Overlay (96vw x 94vh, Esc to close — NEVER touches/remounts Monaco Editor!) */}
      {isFullExamOpen && activeDocUrl && (
        <div
          data-testid="full-exam-modal"
          onClick={() => setIsFullExamOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 2300,
            background: 'rgba(8, 12, 24, 0.78)',
            backdropFilter: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2vh 2vw',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '96vw',
              height: '94vh',
              borderRadius: '14px',
              overflow: 'hidden',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-medium)',
              boxShadow: '0 28px 80px rgba(0, 0, 0, 0.55)',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '10px 16px',
                background: 'var(--bg-surface-elevated)',
                borderBottom: '1px solid var(--border-subtle)',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <span style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  📑 Full Đề Gốc — {activeDocFileName || activeProblem.title || problem.title}
                </span>
                {hasBothDocSources && (
                  <button
                    type="button"
                    onClick={() => setDocSourceMode(prev => (prev === 'problem' ? 'contest' : 'problem'))}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.74rem', padding: '3px 10px', height: '26px' }}
                  >
                    {docSourceMode === 'problem' ? '📚 Chuyển sang Full Đề Kỳ Thi' : '📄 Chuyển sang File Bài Này'}
                  </button>
                )}
              </div>
              <button
                type="button"
                data-testid="btn-close-full-exam"
                className="btn btn-secondary btn-sm"
                onClick={() => setIsFullExamOpen(false)}
                style={{ fontSize: '0.76rem', fontWeight: 600, padding: '4px 12px' }}
              >
                ✕ Đóng (Esc)
              </button>
            </div>

            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
              <StatementViewer
                url={activeDocUrl}
                fileName={activeDocFileName}
                statementPdf={activeStatementPdf}
                title={activeProblem.title || problem.title}
                serverUrl={serverUrl}
                height="100%"
                fallbackHtml={effectiveStatementHtml}
                style={{ borderRadius: 0, border: 'none', boxShadow: 'none' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* External IDE Plugin & Bridge Studio Modal */}
      <ExternalIdeModal
        isOpen={isExternalIdeOpen}
        onClose={() => setIsExternalIdeOpen(false)}
        problemCode={activeProblem.code || problem.code || 'SOLUTION'}
        problemTitle={activeProblem.title || problem.title || ''}
        code={code}
        sampleInput={customInput || samples[0]?.input || ''}
        inputFileName={effInputFile}
        genCode={workspace.files.find((f) => f.id === stressGenFileId)?.content || ''}
        bruteCode={workspace.files.find((f) => f.id === stressBruteFileId)?.content || ''}
        syncSession={ideSyncSession}
        onSyncSessionChange={setIdeSyncSession}
        onImportLocalCode={(newCode) => {
          handleCodeChange(newCode);
        }}
      />

      {/* In-App Pro IDE Studio Customizer Modal */}
      <IdeCustomizerModal
        isOpen={isIdeCustomizerOpen}
        onClose={() => setIsIdeCustomizerOpen(false)}
        settings={ideSettings}
        onChange={updateIdeSettings}
        onSelectSkin={handleSelectSkin}
        onResetDefaults={handleResetIdeDefaults}
        editorFontSize={editorFontSize}
        onChangeFontSize={updateEditorFontSize}
        wordWrap={wordWrap}
        onToggleWordWrap={toggleWordWrap}
        showMinimap={showMinimap}
        onToggleMinimap={toggleMinimap}
      />

      {/* Interactive Vietnamese Stress-Test Handbook (Concept-Only — ZERO pre-filled templates!) */}
      <StressTestGuideDrawer
        isOpen={isStressGuideOpen}
        onClose={() => setIsStressGuideOpen(false)}
        problemCode={activeProblem.code || problem.code || 'SOLUTION'}
        inputFile={effInputFile}
        outputFile={effOutputFile}
      />

      {/* Quick Create Blank File Modal (Extension Chips + Live Preview, ZERO templates) */}
      <QuickCreateFileModal
        isOpen={isQuickCreateFileOpen}
        onClose={() => {
          setIsQuickCreateFileOpen(false);
          setPendingStressAssignRole(null);
        }}
        existingFileNames={workspace.files.map((f) => f.name)}
        allowedExtensions={ALLOWED_WORKSPACE_EXTENSIONS}
        defaultExtension={quickCreateDefaultExt}
        projectLabel={activeProblem.code || problem.code || 'Workspace'}
        onCreateFile={handleSidebarAddBlankFile}
      />

      {/* Quick Open (Ctrl+P) & Project Text Search (Ctrl+Shift+F) */}
      <QuickOpenModal
        isOpen={isQuickOpenModalOpen}
        initialMode={quickOpenInitialMode}
        files={workspace.files.map((f) => ({
          id: f.id,
          name: f.name,
          content: f.content,
        }))}
        activeFileId={activeWorkspaceFile.id}
        onClose={() => setIsQuickOpenModalOpen(false)}
        onSelectFile={(fileId, line) => handleQuickOpenSelect(fileId, line)}
      />
    </div>
  );
};
