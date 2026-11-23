import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { apiFetch } from '../../lib/api';

gsap.registerPlugin(useGSAP);
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';

// Configure Monaco locally bundled without CDN
loader.config({ monaco });

// Register Cozy Pastel Bento warm cream theme for Monaco Editor
let cozyMonacoThemeRegistered = false;
function ensureCozyMonacoTheme() {
  if (cozyMonacoThemeRegistered) return;
  try {
    monaco.editor.defineTheme('cozy-pastel', {
      base: 'vs',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '8C7E71', fontStyle: 'italic' },
        { token: 'keyword', foreground: '7250A3', fontStyle: 'bold' },
        { token: 'type', foreground: '1F6E50', fontStyle: 'bold' },
        { token: 'string', foreground: 'A5304D' },
        { token: 'number', foreground: '8A5A0C' },
        { token: 'delimiter', foreground: '5A5149' },
      ],
      colors: {
        'editor.background': '#FFFDF7',
        'editor.foreground': '#38322C',
        'editorLineNumber.foreground': '#9A8D80',
        'editorLineNumber.activeForeground': '#7250A3',
        'editor.lineHighlightBackground': '#FFF4D4',
        'editor.selectionBackground': '#E6D6F8',
        'editorCursor.foreground': '#7250A3',
        'editorIndentGuide.background1': '#EFE6D8',
        'editorGutter.background': '#FAF4E8',
      },
    });
    cozyMonacoThemeRegistered = true;
  } catch {
    // Fallback cleanly to 'light' if Monaco theme registration is unavailable
  }
}

function resolveMonacoTheme(appTheme?: string | null, customBase?: string | null): 'vs-dark' | 'light' | 'cozy-pastel' {
  const effective = appTheme === 'custom'
    ? (customBase || (typeof document !== 'undefined' ? document.documentElement.getAttribute('data-custom-base') : null) || 'dark')
    : appTheme;
  if (effective === 'cozy') {
    ensureCozyMonacoTheme();
    return cozyMonacoThemeRegistered ? 'cozy-pastel' : 'light';
  }
  if (effective === 'light') return 'light';
  return 'vs-dark';
}

import { triggerCelebration3D } from '../../components/Celebration3D';
import { isReducedMotionActive } from '../../context/ThemeContext';
import { Problem, Submission, Verdict, Contest } from '../../types';
import { registerCppSuggestions } from '../../lib/monacoCppSuggestions';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { VerdictBadge } from '../../components/VerdictBadge';
import { RollingNumber } from '../../components/RollingNumber';
import { StatementViewer } from '../../components/StatementViewer';
import { ResizableSplitPane } from '../../components/ResizableSplitPane';
import { ExamLockOverlay } from '../../components/ExamLockOverlay';
import { DiffViewer } from '../../components/DiffViewer';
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
  HelpCircle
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
  const { serverUrl, socket, isConnected } = useNetwork();

  // Storage key for auto-saving drafts per problem
  const storageKey = `schooljudge_draft_${contestId || 'free'}_${problem.id}`;

  const defaultTemplate = `#include <iostream>\nusing namespace std;\n\nint main() {\n    ios_base::sync_with_stdio(false);\n    cin.tie(NULL);\n    \n    // Viết code giải bài tập tại đây\n    \n    return 0;\n}\n`;

  const [code, setCode] = useState<string>(() => {
    const saved = localStorage.getItem(storageKey);
    return saved !== null ? saved : (problem.sampleCode || defaultTemplate);
  });

  const codeRef = useRef<string>(code);
  useEffect(() => {
    codeRef.current = code;
  }, [code]);

  const saveDraftTimerRef = useRef<any>(null);
  const [codeSaveStatus, setCodeSaveStatus] = useState<string>('Đã lưu nháp');
  const [splitPercent, setSplitPercent] = useState<number | null>(null);
  const [editorTheme, setEditorTheme] = useState<'vs-dark' | 'light' | 'cozy-pastel'>(() =>
    resolveMonacoTheme(
      document.documentElement.getAttribute('data-theme'),
      document.documentElement.getAttribute('data-custom-base')
    )
  );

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

  useEffect(() => {
    const onThemeChange = (e: any) => {
      const nextTheme = e?.detail?.theme || document.documentElement.getAttribute('data-theme');
      const nextBase = e?.detail?.baseMode || document.documentElement.getAttribute('data-custom-base');
      const resolved = resolveMonacoTheme(nextTheme, nextBase);
      setEditorTheme(resolved);
      try {
        monaco.editor.setTheme(resolved);
      } catch {
        // Editor will sync via theme prop
      }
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
      try { localStorage.setItem('schooljudge_editor_wordwrap', next); } catch (e) {}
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
  const runCustomShortcutRef = useRef<() => void>(() => {});
  const submitShortcutRef = useRef<() => void>(() => {});
  const userEditedCustomInputRef = useRef<boolean>(false);

  const handleEditorDidMount = (editor: any, monaco: any) => {
    editorRef.current = editor;
    if (monaco) {
      registerCppSuggestions(monaco);
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
        runCustomShortcutRef.current();
      });
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () => {
        submitShortcutRef.current();
      });
    }
    const model = editor.getModel();
    if (model) {
      model.updateOptions({
        tabSize: 4,
        insertSpaces: true,
        indentSize: 4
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

  // Immediate flush of draft code to localStorage (guarantees 0% draft loss on tab close, reload, or navigation)
  const flushCodeDraft = useCallback(() => {
    if (saveDraftTimerRef.current) {
      clearTimeout(saveDraftTimerRef.current);
      saveDraftTimerRef.current = null;
    }
    const val = codeRef.current;
    if (val !== undefined && val !== null) {
      try {
        const key = `schooljudge_draft_${contestId || 'free'}_${problem.id}`;
        localStorage.setItem(key, val);
        const now = new Date();
        const pad = (n: number) => n < 10 ? '0' + n : n;
        setCodeSaveStatus(`Đã lưu ${pad(now.getHours())}:${pad(now.getMinutes())}`);
      } catch (e) {}
    }
  }, [contestId, problem.id]);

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

  // When switching problem, load the appropriate draft
  useEffect(() => {
    // Record problem open for Anti-Rote metric
    apiFetch(`${serverUrl}/api/anti-rote/problems/${problem.id}/open`, { method: 'POST' }).catch(() => {});

    const saved = localStorage.getItem(`schooljudge_draft_${contestId || 'free'}_${problem.id}`);
    const defaultCode = (problem.loai_bai === 'tim_loi' && problem.code_loi)
      ? problem.code_loi
      : (problem.sampleCode || defaultTemplate);
    const initialCode = saved !== null ? saved : defaultCode;
    setCode(initialCode);
    codeRef.current = initialCode;
    // Reset custom run output
    setCustomOutput('');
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
  }, [problem.id, contestId]);

  // Auto-save code draft on change with 600ms debounce to eliminate typing lag
  const handleCodeChange = (newCode: string | undefined) => {
    const val = newCode || '';
    setCode(val);
    codeRef.current = val;
    setCodeSaveStatus('Đang lưu...');
    if (saveDraftTimerRef.current) {
      clearTimeout(saveDraftTimerRef.current);
    }
    saveDraftTimerRef.current = setTimeout(() => {
      try {
        localStorage.setItem(storageKey, val);
        const now = new Date();
        const pad = (n: number) => n < 10 ? '0' + n : n;
        setCodeSaveStatus(`Đã lưu ${pad(now.getHours())}:${pad(now.getMinutes())}`);
      } catch (e) {
        setCodeSaveStatus('Lỗi lưu nháp');
      }
    }, 600);
  };

  const [activeConsoleTab, setActiveConsoleTab] = useState<'custom' | 'result'>('custom');
  const [customInput, setCustomInput] = useState<string>(() => {
    return (problem.samples && problem.samples.length > 0) ? problem.samples[0].input : '';
  });
  const [customOutput, setCustomOutput] = useState<string>('');
  const [customStderr, setCustomStderr] = useState<string>('');
  const [customTime, setCustomTime] = useState<number | null>(null);
  const [customMemory, setCustomMemory] = useState<number | null>(null);
  const [isRunningCustom, setIsRunningCustom] = useState<boolean>(false);
  const [customError, setCustomError] = useState<string>('');
  const [copiedCustomOutput, setCopiedCustomOutput] = useState<boolean>(false);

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

  // Handle Custom Input Run (Runs user code with custom input, NO comparison with secret test cases)
  const handleRunCustom = useCallback(async (overrideInput?: string) => {
    flushCodeDraft();
    const inputToUse = typeof overrideInput === 'string' ? overrideInput : customInput;
    if (typeof overrideInput === 'string') {
      userEditedCustomInputRef.current = true;
      setCustomInput(overrideInput);
    }
    setIsConsoleCollapsed(false);
    setIsRunningCustom(true);
    setActiveConsoleTab('custom');
    setCustomOutput('');
    setCustomStderr('');
    setCustomError('');
    setCustomTime(null);
    setCustomMemory(null);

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
          code: codeRef.current,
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

      if (data.status === 'CE') {
        setCustomError(`COMPILATION ERROR (LỖI BIÊN DỊCH):\n${data.stderr || data.error || 'Lỗi cú pháp'}`);
      } else if (data.status === 'RE') {
        setCustomError(`RUNTIME ERROR (LỖI THỰC THI):\n${data.stderr || data.error || 'Chương trình dừng đột ngột (Segmentation fault / division by zero...)'}`);
        if (data.stdout) setCustomOutput(data.stdout);
      } else if (data.status === 'TLE') {
        setCustomError(`TIME LIMIT EXCEEDED (QUÁ THỜI GIAN):\nChương trình chạy vượt quá giới hạn thời gian (${effTimeLimit}ms).`);
        if (data.stdout) setCustomOutput(data.stdout);
      } else if (data.status === 'MLE') {
        setCustomError(`MEMORY LIMIT EXCEEDED (VƯỢT GIỚI HẠN BỘ NHỚ):\nChương trình sử dụng quá mức RAM (${effMemoryLimit}MB).`);
        if (data.stdout) setCustomOutput(data.stdout);
      } else if (data.status === 'INFRASTRUCTURE_ERROR') {
        setCustomError(`INFRASTRUCTURE ERROR (LỖI HỆ THỐNG CHẤM):\n${data.stderr || data.error || 'Không thể khởi chạy trình biên dịch trên máy chủ.'}`);
      } else if (data.status === 'WA') {
        setCustomError(`SAI ĐỊNH DẠNG / FILE I/O:\n${data.stderr || data.error || 'Chương trình chưa ghi đúng file output theo yêu cầu của đề bài.'}`);
        if (data.stdout) setCustomOutput(data.stdout);
      } else {
        setCustomOutput(data.stdout ? String(data.stdout) : '(Chương trình không in ra gì)');
        if (data.stderr && String(data.stderr).trim()) {
          setCustomStderr(String(data.stderr));
        }
        if (typeof data.time !== 'number' || !Number.isFinite(data.time)) {
          setCustomTime(0);
        }
      }
    } catch (e: any) {
      setIsRunningCustom(false);
      setCustomError('Không thể gửi lệnh chạy thử tới máy chủ: ' + (e?.message || String(e)));
    }
  }, [
    flushCodeDraft,
    customInput,
    serverUrl,
    activeProblem.code,
    activeProblem.inputFile,
    activeProblem.outputFile,
    activeProblem.timeLimit,
    activeProblem.memoryLimit,
  ]);

  // Handle Official Submission (Graded on server against secret test cases)
  const handleSubmitCode = useCallback(async () => {
    flushCodeDraft();
    if (!user) {
      alert('Vui lòng đăng nhập trước khi nộp bài');
      return;
    }

    setIsConsoleCollapsed(false);
    setIsSubmitting(true);
    setActiveConsoleTab('result');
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
        alert(errData.error || 'Lỗi khi gửi bài nộp');
      }
    } catch (e: any) {
      setIsSubmitting(false);
      setJudgeProgress(null);
      alert('Không thể kết nối máy chủ nộp bài: ' + e.message);
    }
  }, [flushCodeDraft, user, problem.testCount, problem.id, serverUrl, contestId, virtualSessionId, fetchProblemHistory]);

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
    if (codeRef.current && codeRef.current.trim() !== defaultTemplate.trim() && !window.confirm('Thay thế code hiện tại bằng khung chuẩn Competitive Programming (bits/stdc++.h)?')) {
      return;
    }
    handleCodeChange(cpCode);
  };

  const handleResetCode = () => {
    if (window.confirm('Khôi phục code về mặc định ban đầu? Code nháp hiện tại sẽ bị xóa.')) {
      const initial = (problem.loai_bai === 'tim_loi' && problem.code_loi)
        ? problem.code_loi
        : (problem.sampleCode || defaultTemplate);
      handleCodeChange(initial);
    }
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
    fetchHintInfo();
    setShowHintsModal(true);
  };

  const handleUnlockHint = async (muc: number, diemTru: number) => {
    if (!window.confirm(`Mở gợi ý mức ${muc} sẽ trừ ${diemTru} điểm tự lực của bài này. Bạn có chắc chắn muốn mở không?`)) {
      return;
    }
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
        alert(data.error || 'Không thể mở gợi ý');
      }
    } catch (err: any) {
      alert('Lỗi: ' + err.message);
    } finally {
      setUnlockingHintMuc(null);
    }
  };

  const handleCopyAllCode = () => {
    navigator.clipboard.writeText(codeRef.current || '');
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
  }, [handleRunCustom, handleSubmitCode, isRunningCustom, isSubmitting, isExamLocked]);

  // Global keyboard shortcuts: Ctrl+S (Save draft), Ctrl+Enter (Run custom), Ctrl+Shift+Enter (Submit)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleManualSave();
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'Enter') {
        e.preventDefault();
        if (!isSubmitting && !isRunningCustom && !isExamLocked) {
          handleSubmitCode();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        if (!isRunningCustom && !isSubmitting && !isExamLocked) {
          handleRunCustom();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleManualSave, handleRunCustom, handleSubmitCode, isSubmitting, isRunningCustom, isExamLocked]);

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

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', background: 'var(--bg-app)', position: 'relative' }}>
      {/* Remote Exam Lock Overlay */}
      <ExamLockOverlay 
        isLocked={isExamLocked} 
        reason={examLockReason} 
        lockedAt={examLockedAt} 
      />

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
            style={{ background: 'rgba(0,0,0,0.2)', border: 'none', color: '#fff', cursor: 'pointer', padding: '3px 10px', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 700 }}
          >
            Đã hiểu ✕
          </button>
        </div>
      )}

      {/* 1. TOP HEADER & CONTEST NAVIGATION BAR (Sticky Top, 44px) */}
      <div style={{ 
        height: '44px',
        minHeight: '44px',
        flexShrink: 0,
        background: 'var(--bg-surface)', 
        borderBottom: '1px solid var(--border-subtle)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 14px',
        gap: '8px',
        zIndex: 20
      }}>
        {/* Left Section: Back button, Contest title badge, Scoring badges */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0, minWidth: 0, maxWidth: contestProblems.length > 0 ? '28%' : '55%' }}>
          <button 
            type="button"
            className="btn btn-outline btn-sm" 
            onClick={onBack}
            style={{ fontSize: '0.74rem', padding: '3px 8px', display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 600, flexShrink: 0 }}
            title={backLabel || (contestId ? 'Danh sách bài thi' : 'Danh sách bài')}
          >
            <ChevronLeft size={13} /> 
            <span style={{ whiteSpace: 'nowrap' }}>{backLabel || (contestId ? 'Kỳ thi' : 'Danh sách')}</span>
          </button>

          {(contestTitle || contestInfo?.title || currentSubmission?.contestTitle) && (
            <span 
              style={{ 
                fontSize: '0.74rem', 
                fontWeight: 700, 
                color: 'var(--accent-cyan)', 
                background: 'rgba(56, 189, 248, 0.1)', 
                padding: '2px 7px', 
                borderRadius: '6px',
                border: '1px solid rgba(56, 189, 248, 0.25)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                maxWidth: '120px',
                flexShrink: 1
              }}
              title={contestTitle || contestInfo?.title || currentSubmission?.contestTitle}
            >
              <Trophy size={11} style={{ flexShrink: 0 }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {contestTitle || contestInfo?.title || currentSubmission?.contestTitle}
              </span>
            </span>
          )}

          {activeScoringMode === 'OLYMPIC_LATEST' ? (
            <span style={{ 
              fontSize: '0.68rem', 
              padding: '2px 5px', 
              borderRadius: '8px', 
              background: 'rgba(168, 85, 247, 0.16)', 
              color: '#c084fc', 
              fontWeight: 700, 
              border: '1px solid rgba(168, 85, 247, 0.35)', 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '2px',
              flexShrink: 0,
              whiteSpace: 'nowrap'
            }} title="Olympic: Kết quả tính theo lần nộp gần nhất của bài">
              🟣 OLYMPIC
            </span>
          ) : activeScoringMode === 'PRETEST' ? (
            <span style={{ 
              fontSize: '0.68rem', 
              padding: '2px 5px', 
              borderRadius: '8px', 
              background: 'rgba(234, 179, 8, 0.16)', 
              color: 'var(--accent-amber)', 
              fontWeight: 700, 
              border: '1px solid rgba(234, 179, 8, 0.35)', 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '2px',
              flexShrink: 0,
              whiteSpace: 'nowrap'
            }} title="Pretest: Bài kiểm tra thử, không tính điểm chính thức">
              🟡 PRETEST
            </span>
          ) : (
            <span style={{ 
              fontSize: '0.68rem', 
              padding: '2px 5px', 
              borderRadius: '8px', 
              background: 'rgba(59, 130, 246, 0.15)', 
              color: 'var(--primary-light)', 
              fontWeight: 700, 
              border: '1px solid rgba(59, 130, 246, 0.35)', 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '2px',
              flexShrink: 0,
              whiteSpace: 'nowrap'
            }} title="Vừa chấm vừa nộp: Kết quả tính theo bài có điểm cao nhất">
              🔵 ĐIỂM CAO
            </span>
          )}

          {isVirtualSession && (
            <span style={{ 
              fontSize: '0.68rem', 
              padding: '2px 5px', 
              borderRadius: '8px', 
              background: 'rgba(99, 102, 241, 0.2)', 
              color: 'var(--primary-light)', 
              fontWeight: 700, 
              border: '1px solid rgba(129, 140, 248, 0.35)', 
              display: 'inline-flex', 
              alignItems: 'center', 
              gap: '2px',
              flexShrink: 0,
              whiteSpace: 'nowrap'
            }}>
              <Sparkles size={10} /> VIRTUAL
            </span>
          )}

          {antiCheatWarning && (
            <span style={{ 
              fontSize: '0.68rem', 
              padding: '2px 5px', 
              borderRadius: '4px', 
              background: 'rgba(244,63,94,0.15)', 
              color: 'var(--accent-rose)', 
              fontWeight: 600,
              border: '1px solid rgba(244,63,94,0.3)',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}>
              {antiCheatWarning}
            </span>
          )}
        </div>

        {/* Center Section: Dedicated Problem Switcher Tabs with navigation arrows */}
        {contestProblems.length > 0 ? (
          <div style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0 4px',
            overflow: 'hidden',
            gap: '2px'
          }}>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => scrollTabs('left')}
              style={{ padding: '2px 4px', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}
              title="Cuộn danh sách bài sang trái"
            >
              <ChevronLeft size={13} />
            </button>
            <div 
              ref={tabsContainerRef}
              className="linear-tabs" 
              style={{ 
                maxWidth: '100%', 
                overflowX: 'auto', 
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                gap: '3px',
                padding: '2px 3px',
                scrollbarWidth: 'none'
              }}
            >
              {contestProblems.map((cp, idx) => {
                const isActive = cp.id === (activeProblem?.id || problem.id);
                return (
                  <button
                    key={cp.id}
                    ref={el => { tabButtonRefs.current[cp.id] = el; }}
                    type="button"
                    className={`linear-tab ${isActive ? 'active' : ''}`}
                    onClick={() => onSelectProblem && onSelectProblem(cp)}
                    style={{ 
                      padding: '3px 7px', 
                      fontSize: '0.73rem',
                      flexShrink: 0,
                      whiteSpace: 'nowrap',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontWeight: isActive ? 700 : 500
                    }}
                    title={`${cp.title || cp.name || cp.code} (${cp.points || 0}đ)`}
                  >
                    <span>Bài {idx + 1}</span>
                    {cp.code && (
                      <span style={{ 
                        opacity: isActive ? 0.95 : 0.75, 
                        fontSize: '0.67rem', 
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 600
                      }}>
                        {cp.code}
                      </span>
                    )}
                    <span style={{ 
                      fontSize: '0.64rem', 
                      opacity: isActive ? 0.95 : 0.7, 
                      background: isActive ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.06)',
                      padding: '0 4px',
                      borderRadius: '3px'
                    }}>
                      {cp.points || 0}đ
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => scrollTabs('right')}
              style={{ padding: '2px 4px', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}
              title="Cuộn danh sách bài sang phải"
            >
              <ChevronRight size={13} />
            </button>
          </div>
        ) : (
          <div style={{ flex: 1 }} />
        )}

        {/* Right: Presets, Timer & Finish Exam Button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
          {/* Quick Layout Presets */}
          <div className="linear-tabs" title="Tỉ lệ chia màn hình Đề / Code (nhấp đúp thanh ngăn để về 50/50)">
            <button type="button" className={`linear-tab ${splitPercent === 35 ? 'active' : ''}`} onClick={() => setSplitPercent(35)} style={{ padding: '2px 7px', fontSize: '0.7rem' }}>35/65</button>
            <button type="button" className={`linear-tab ${splitPercent === 45 || splitPercent === null ? 'active' : ''}`} onClick={() => setSplitPercent(45)} style={{ padding: '2px 7px', fontSize: '0.7rem' }}>45/55</button>
            <button type="button" className={`linear-tab ${splitPercent === 60 ? 'active' : ''}`} onClick={() => setSplitPercent(60)} style={{ padding: '2px 7px', fontSize: '0.7rem' }}>60/40</button>
          </div>

          {/* Contest Countdown Timer */}
          {remainingSeconds !== undefined && remainingSeconds !== null && (
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '3px 9px',
              borderRadius: '6px',
              background: remainingSeconds < 300 ? 'rgba(239, 68, 68, 0.15)' : 'rgba(56, 189, 248, 0.12)',
              border: `1px solid ${remainingSeconds < 300 ? 'rgba(239, 68, 68, 0.4)' : 'rgba(56, 189, 248, 0.3)'}`,
              color: remainingSeconds < 300 ? 'var(--accent-rose)' : 'var(--accent-cyan)',
              fontFamily: 'var(--font-mono)',
              fontWeight: 800,
              fontSize: '0.84rem'
            }}>
              <Clock size={13} />
              <span>{formatTime(remainingSeconds)}</span>
            </div>
          )}

          {onFinishExam ? (
            <button 
              type="button"
              className="btn btn-danger btn-sm"
              style={{ fontSize: '0.74rem', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700, background: '#e11d48', color: '#fff', border: 'none' }}
              onClick={onFinishExam}
              title="Nộp toàn bộ bài làm và kết thúc kỳ thi"
            >
              <LogOut size={12} /> NỘP BÀI & THOÁT
            </button>
          ) : isVirtualSession && onFinishVirtualSession ? (
            <button 
              type="button"
              className="btn btn-danger btn-sm"
              style={{ fontSize: '0.74rem', padding: '4px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}
              onClick={onFinishVirtualSession}
              title="Kết thúc Virtual Contest"
            >
              <LogOut size={12} /> KẾT THÚC THI
            </button>
          ) : null}
        </div>
      </div>

      {/* 2. MAIN SPLIT BODY: RESIZABLE SPLIT PANE */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative' }}>
        <ResizableSplitPane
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
              background: 'var(--bg-app)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            }}>
              {/* Left Pane Sticky Sub-Header (Tabs + Reading Controls) */}
              <div style={{
                minHeight: '40px',
                flexShrink: 0,
                background: 'var(--bg-surface-elevated)',
                borderBottom: '1px solid var(--border-subtle)',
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
                        fontWeight: 800,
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
                            fontWeight: 700,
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
                            fontWeight: 700,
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
                          fontWeight: 700,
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
                          background: 'var(--bg-surface)',
                          borderBottom: '1px solid var(--border-subtle)',
                          fontSize: '0.74rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                            {activeProblem.code || problem.code}
                          </span>
                          <span style={{ color: 'var(--primary-light)', fontWeight: 700 }}>
                            {effPoints}đ
                          </span>
                          <span style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                            ⏱ {effTimeLimit >= 1000 ? `${effTimeLimit / 1000}s` : `${effTimeLimit}ms`}
                          </span>
                          <span style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                            💾 {effMemoryLimit}MB
                          </span>
                          {isFreopenMode ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--accent-amber)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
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
                                  fontWeight: 700,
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
                                fontWeight: 700,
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
                                fontWeight: 700,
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
                            fontWeight: 800, 
                            fontSize: '0.95rem', 
                            color: 'var(--accent-cyan)',
                            background: 'rgba(56, 189, 248, 0.12)',
                            border: '1px solid rgba(56, 189, 248, 0.25)',
                            padding: '3px 9px',
                            borderRadius: '6px'
                          }}>
                            {activeProblem.code || problem.code}
                          </span>
                          <h2 style={{ fontSize: '1.22rem', fontWeight: 800, color: 'var(--text-main)', margin: 0, letterSpacing: '-0.01em' }}>
                            {activeProblem.title || problem.title}
                          </h2>
                        </div>

                        <span style={{
                          fontSize: '0.76rem',
                          fontWeight: 700,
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
                          background: 'var(--bg-surface-elevated)', 
                          padding: '4px 10px', 
                          borderRadius: '6px', 
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-secondary)'
                        }}>
                          <Clock size={12} style={{ color: 'var(--accent-amber)' }} />
                          <span>Giới hạn thời gian: <strong style={{ color: 'var(--text-main)', fontFamily: 'var(--font-mono)' }}>{effTimeLimit >= 1000 ? `${effTimeLimit / 1000}s` : `${effTimeLimit}ms`}</strong></span>
                        </div>

                        <div style={{ 
                          display: 'inline-flex', 
                          alignItems: 'center', 
                          gap: '5px', 
                          fontSize: '0.76rem', 
                          background: 'var(--bg-surface-elevated)', 
                          padding: '4px 10px', 
                          borderRadius: '6px', 
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-secondary)'
                        }}>
                          <Cpu size={12} style={{ color: 'var(--accent-cyan)' }} />
                          <span>Bộ nhớ: <strong style={{ color: 'var(--text-main)', fontFamily: 'var(--font-mono)' }}>{effMemoryLimit} MB</strong></span>
                        </div>

                        <div style={{ 
                          display: 'inline-flex', 
                          alignItems: 'center', 
                          gap: '5px', 
                          fontSize: '0.76rem', 
                          background: 'var(--bg-surface-elevated)', 
                          padding: '4px 10px', 
                          borderRadius: '6px', 
                          border: '1px solid var(--border-subtle)',
                          color: 'var(--text-secondary)'
                        }}>
                          <Shield size={12} style={{ color: 'var(--accent-emerald)' }} />
                          <span>Bộ test: <strong style={{ color: 'var(--text-main)' }}>{effTestCount} test</strong></span>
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
                                fontWeight: 700,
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
                        <h4 style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-cyan)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          📥 DỮ LIỆU VÀO (INPUT)
                        </h4>
                        <MathText
                          content={activeProblem.inputDescription || problem.inputDescription}
                          style={{ fontSize: '0.9em', color: 'var(--text-secondary)', lineHeight: 1.65 }}
                        />
                      </div>
                    )}

                    {(activeProblem.outputDescription || problem.outputDescription) && (
                      <div style={{ background: 'var(--bg-surface)', padding: '14px 18px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', marginBottom: '12px' }}>
                        <h4 style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-emerald)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          📤 DỮ LIỆU RA (OUTPUT)
                        </h4>
                        <MathText
                          content={activeProblem.outputDescription || problem.outputDescription}
                          style={{ fontSize: '0.9em', color: 'var(--text-secondary)', lineHeight: 1.65 }}
                        />
                      </div>
                    )}

                    {(activeProblem.constraints || problem.constraints) && (
                      <div style={{ background: 'var(--bg-surface)', padding: '14px 18px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', marginBottom: '16px' }}>
                        <h4 style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--accent-amber)', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                          ⚡ GIỚI HẠN / RÀNG BUỘC (CONSTRAINTS)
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
                            fontWeight: 800, 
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
                                <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-main)', fontFamily: 'var(--font-mono)' }}>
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
                                      fontWeight: 700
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
                                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--accent-cyan)', letterSpacing: '0.04em' }}>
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
                                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--accent-emerald)', letterSpacing: '0.04em' }}>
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
                        <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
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
                                    <span style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-main)' }}>
                                      {sub.score} / {problem.points || 100} điểm
                                    </span>
                                    <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                                      ({sub.passedTests}/{sub.totalTests} test)
                                    </span>
                                    {idx === 0 && (
                                      <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '1px 6px', borderRadius: '4px', background: 'rgba(99, 102, 241, 0.15)', color: 'var(--primary-light)' }}>
                                        Mới nhất
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: '2px' }}>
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
                                  <button
                                    type="button"
                                    className="btn btn-secondary btn-sm"
                                    style={{ fontSize: '0.72rem', padding: '3px 9px' }}
                                    onClick={() => {
                                      if (window.confirm('Nạp lại code của lần nộp này vào trình soạn thảo?')) {
                                        handleCodeChange(sub.code);
                                      }
                                    }}
                                  >
                                    <RotateCcw size={11} /> Nạp lại Code
                                  </button>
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
            /* RIGHT PANE: IDE TOOLBAR + MONACO EDITOR + CONSOLE DRAWER */
            /* ======================================================== */
            <div 
              ref={rightPaneRef}
              style={{ width: '100%', display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', position: 'relative' }}
            >
              {/* Invisible overlay while dragging console height */}
              {isDraggingConsole && (
                <div style={{ position: 'absolute', inset: 0, zIndex: 9999, cursor: 'row-resize', userSelect: 'none' }} />
              )}

              {/* 2A. PRO IDE HEADER TOOLBAR (38px) */}
              <div style={{
                height: '38px',
                minHeight: '38px',
                flexShrink: 0,
                background: 'var(--bg-surface-elevated)',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 12px',
                gap: '8px'
              }}>
                {/* Left: File Tab + Compiler Badge + Cursor Line/Col */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden' }}>
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '4px 10px',
                    background: 'var(--bg-code)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '5px',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    color: 'var(--text-main)',
                    fontFamily: 'var(--font-mono)'
                  }}>
                    <FileCode2 size={13} color="var(--accent-cyan)" />
                    <span>{(problem.code || 'solution').toLowerCase()}.cpp</span>
                  </div>

                  <span style={{
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    color: 'var(--text-muted)',
                    background: 'var(--bg-surface)',
                    padding: '2px 7px',
                    borderRadius: '4px',
                    border: '1px solid var(--border-subtle)',
                    whiteSpace: 'nowrap'
                  }}>
                    C++17 (g++ -O2)
                  </span>

                  <span style={{
                    fontSize: '0.7rem',
                    fontFamily: 'var(--font-mono)',
                    color: 'var(--text-muted)',
                    whiteSpace: 'nowrap'
                  }}>
                    Ln {cursorPos.line}, Col {cursorPos.col}
                  </span>
                </div>

                {/* Right: Quick Snippets & Editor Appearance Controls */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleInsertCpTemplate}
                    title="Khởi tạo nhanh khung chuẩn Competitive Programming (#include <bits/stdc++.h>, Fast I/O)"
                    style={{ fontSize: '0.72rem', padding: '2px 7px', height: '24px', color: 'var(--accent-cyan)' }}
                  >
                    <Wand2 size={12} /> Mẫu CP
                  </button>

                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleInsertFreopen}
                    title={`Chèn nhanh freopen("${effInputFile}", ...)`}
                    style={{ fontSize: '0.72rem', padding: '2px 7px', height: '24px', color: 'var(--accent-amber)' }}
                  >
                    + freopen
                  </button>

                  <div style={{ width: '1px', height: '14px', background: 'var(--border-subtle)', margin: '0 2px' }} />

                  {/* Font size controls */}
                  <div style={{ display: 'inline-flex', alignItems: 'center', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '4px', padding: '0 2px' }} title="Cỡ chữ trình soạn thảo Code">
                    <button
                      type="button"
                      onClick={() => updateEditorFontSize(-1)}
                      style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '1px 5px', fontSize: '0.72rem', fontWeight: 700 }}
                    >
                      −
                    </button>
                    <span style={{ fontSize: '0.7rem', fontFamily: 'var(--font-mono)', color: 'var(--text-main)', minWidth: '28px', textAlign: 'center' }}>
                      {editorFontSize}px
                    </span>
                    <button
                      type="button"
                      onClick={() => updateEditorFontSize(1)}
                      style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '1px 5px', fontSize: '0.72rem', fontWeight: 700 }}
                    >
                      +
                    </button>
                  </div>

                  {/* Word Wrap toggle */}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={toggleWordWrap}
                    title={wordWrap === 'on' ? 'Đang bật tự xuống dòng (Word Wrap)' : 'Bật tự xuống dòng (Word Wrap)'}
                    style={{
                      fontSize: '0.71rem',
                      padding: '2px 6px',
                      height: '24px',
                      color: wordWrap === 'on' ? 'var(--primary-light)' : 'var(--text-muted)',
                      background: wordWrap === 'on' ? 'rgba(99, 102, 241, 0.12)' : 'transparent'
                    }}
                  >
                    <WrapText size={12} />
                  </button>

                  {/* Copy Code */}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleCopyAllCode}
                    title="Sao chép toàn bộ code"
                    style={{ fontSize: '0.71rem', padding: '2px 6px', height: '24px' }}
                  >
                    {copiedCode ? <Check size={12} color="var(--accent-emerald)" /> : <Copy size={12} />}
                  </button>

                  {/* Reset Code */}
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleResetCode}
                    title="Khôi phục code về mặc định ban đầu"
                    style={{ fontSize: '0.71rem', padding: '2px 6px', height: '24px' }}
                  >
                    <RotateCcw size={12} />
                  </button>
                </div>
              </div>

              {/* 2B. MONACO EDITOR CONTAINER */}
              <div 
                ref={editorContainerRef}
                style={{ flex: 1, minHeight: '140px', background: 'var(--bg-code)', position: 'relative', overflow: 'hidden' }}
              >
                <Editor
                  height="100%"
                  defaultLanguage="cpp"
                  language="cpp"
                  theme={editorTheme}
                  value={code}
                  onChange={handleCodeChange}
                  onMount={handleEditorDidMount}
                  options={{
                    fontSize: editorFontSize,
                    fontFamily: "'JetBrains Mono', Consolas, 'Courier New', monospace",
                    fontLigatures: true,
                    wordWrap: wordWrap,
                    minimap: { enabled: false },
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
                    renderLineHighlight: 'all',
                    tabSize: 4,
                    insertSpaces: true,
                    detectIndentation: false,
                    autoIndent: 'full',
                    formatOnType: true,
                    formatOnPaste: true,
                    quickSuggestions: { other: true, comments: false, strings: true },
                    suggestOnTriggerCharacters: true,
                    acceptSuggestionOnCommitCharacter: false,
                    wordBasedSuggestions: 'allDocuments',
                    tabCompletion: 'on',
                    snippetSuggestions: 'top',
                    acceptSuggestionOnEnter: 'smart',
                    readOnly: isExamLocked
                  }}
                />
              </div>

              {/* 2C. VERTICAL DRAG RESIZER FOR CONSOLE */}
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

              {/* 2D. BOTTOM CONSOLE PANEL (Chạy Thử & Kết Quả Chấm) */}
              <div style={{ 
                height: isConsoleCollapsed ? '38px' : `${consoleHeightPx}px`,
                minHeight: isConsoleCollapsed ? '38px' : '150px',
                maxHeight: isConsoleCollapsed ? '38px' : '72%',
                flexShrink: 0,
                overflow: 'hidden',
                background: 'var(--bg-surface)', 
                display: 'flex',
                flexDirection: 'column',
                transition: isDraggingConsole ? 'none' : 'height 0.16s ease'
              }}>
                {/* Console Header Tabs */}
                <div style={{ 
                  height: '38px', 
                  minHeight: '38px',
                  background: 'var(--bg-surface-elevated)', 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'space-between',
                  padding: '0 12px',
                  borderBottom: isConsoleCollapsed ? 'none' : '1px solid var(--border-subtle)',
                  flexShrink: 0
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div className="linear-tabs">
                      <button 
                        type="button"
                        className={`linear-tab ${activeConsoleTab === 'custom' ? 'active' : ''}`}
                        onClick={() => {
                          setActiveConsoleTab('custom');
                          if (isConsoleCollapsed) setIsConsoleCollapsed(false);
                        }}
                        style={{ fontSize: '0.75rem', padding: '3px 10px' }}
                      >
                        <Terminal size={12} /> Chạy Thử (Custom Test)
                      </button>

                      <button 
                        type="button"
                        className={`linear-tab ${activeConsoleTab === 'result' ? 'active' : ''}`}
                        onClick={() => {
                          setActiveConsoleTab('result');
                          if (isConsoleCollapsed) setIsConsoleCollapsed(false);
                        }}
                        style={{ fontSize: '0.75rem', padding: '3px 10px' }}
                      >
                        <Sparkles size={12} /> Kết Quả Chấm Bài
                        {currentSubmission && (
                          <VerdictBadge status={currentSubmission.status} size="sm" showLabel={false} />
                        )}
                      </button>
                    </div>

                    {/* Quick Sample Input Selector Pills inside Console Header */}
                    {activeConsoleTab === 'custom' && !isConsoleCollapsed && samples.length > 0 && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginLeft: '4px' }}>
                        {samples.slice(0, 4).map((s, idx) => (
                          <button
                            key={s.id || idx}
                            type="button"
                            onClick={() => loadSampleToCustomRun(s.input)}
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 600,
                              padding: '2px 7px',
                              borderRadius: '4px',
                              border: '1px solid var(--border-subtle)',
                              background: customInput === s.input ? 'rgba(56, 189, 248, 0.14)' : 'var(--bg-surface)',
                              color: customInput === s.input ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                              cursor: 'pointer'
                            }}
                            title={`Nạp Input của Ví dụ ${idx + 1}`}
                          >
                            Ví dụ {idx + 1}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    {activeConsoleTab === 'custom' && (customTime !== null || customMemory !== null) && !isConsoleCollapsed && (
                      <div
                        data-testid="custom-run-metrics"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '10px', fontSize: '0.74rem', color: 'var(--accent-emerald)', fontFamily: 'var(--font-mono)' }}
                      >
                        {customTime !== null && <span>⏱ <strong>{customTime}ms</strong></span>}
                        {customMemory !== null && (
                          <span style={{ color: 'var(--accent-cyan)' }}>💾 <strong>{customMemory}MB</strong></span>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setIsConsoleCollapsed(prev => !prev)}
                      style={{ padding: '2px 7px', fontSize: '0.72rem', height: '24px' }}
                      title={isConsoleCollapsed ? 'Mở rộng khung Console' : 'Thu gọn khung Console để mở rộng vùng viết Code'}
                    >
                      {isConsoleCollapsed ? (
                        <><ChevronUp size={13} /> Mở Console</>
                      ) : (
                        <><ChevronDown size={13} /> Thu gọn</>
                      )}
                    </button>
                  </div>
                </div>

                {/* TAB 1: CHẠY THỬ (CUSTOM RUN) */}
                {!isConsoleCollapsed && activeConsoleTab === 'custom' && (
                  <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', padding: '10px 12px', overflow: 'hidden' }}>
                    {/* Left: Input Textarea */}
                    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '5px' }}>
                        <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', letterSpacing: '0.02em' }}>
                          📥 INPUT TÙY Ý (STDIN)
                        </label>
                        {customInput && (
                          <button
                            type="button"
                            onClick={() => {
                              userEditedCustomInputRef.current = true;
                              setCustomInput('');
                            }}
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer', padding: 0 }}
                          >
                            Xóa trắng
                          </button>
                        )}
                      </div>
                      <textarea
                        className="input-field"
                        style={{ 
                          flex: 1, 
                          minHeight: 0,
                          fontFamily: 'var(--font-mono)', 
                          fontSize: '0.84rem', 
                          resize: 'none',
                          background: 'var(--bg-code)',
                          borderColor: 'var(--border-subtle)',
                          lineHeight: 1.5,
                          padding: '8px 10px'
                        }}
                        value={customInput}
                        onChange={(e) => {
                          userEditedCustomInputRef.current = true;
                          setCustomInput(e.target.value);
                        }}
                        placeholder="Nhập dữ liệu đầu vào để kiểm tra chương trình (hoặc chọn Ví dụ ở thanh trên)..."
                      />
                    </div>

                    {/* Right: Actual Output Display */}
                    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '5px', gap: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <label style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', letterSpacing: '0.02em' }}>
                            📤 OUTPUT THỰC TẾ (STDOUT)
                          </label>
                          {matchedSampleCheck && (
                            <span style={{
                              fontSize: '0.68rem',
                              fontWeight: 700,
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

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {customOutput && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(customOutput);
                                setCopiedCustomOutput(true);
                                setTimeout(() => setCopiedCustomOutput(false), 1500);
                              }}
                              style={{ background: 'none', border: 'none', color: 'var(--text-muted)', fontSize: '0.7rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '3px', padding: 0 }}
                            >
                              {copiedCustomOutput ? <Check size={11} color="var(--accent-emerald)" /> : <Copy size={11} />}
                              {copiedCustomOutput ? 'Đã chép' : 'Chép'}
                            </button>
                          )}
                          <button 
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleRunCustom()}
                            disabled={isRunningCustom || isSubmitting}
                            style={{ fontSize: '0.71rem', padding: '2px 8px', height: '22px' }}
                          >
                            {isRunningCustom ? 'Đang chạy...' : (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                <Play size={10} fill="currentColor" /> Chạy (Ctrl+Enter)
                              </span>
                            )}
                          </button>
                        </div>
                      </div>
                      <div style={{ 
                        flex: 1, 
                        minHeight: 0,
                        background: 'var(--bg-code)', 
                        border: '1px solid var(--border-subtle)', 
                        borderRadius: 'var(--radius-sm)',
                        padding: '8px 10px',
                        fontFamily: 'var(--font-mono)',
                        fontSize: '0.84rem',
                        overflowY: 'auto'
                      }}>
                        {isRunningCustom ? (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-cyan)', padding: '10px 0' }}>
                            <RefreshCw size={15} className="animate-spin" />
                            <span>Đang biên dịch C++ và chạy thử...</span>
                          </div>
                        ) : customError ? (
                          <div>
                            <pre style={{ color: 'var(--accent-rose)', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                              {customError}
                            </pre>
                            {customOutput && (
                              <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed var(--border-medium)' }}>
                                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '3px' }}>
                                  STDOUT trước khi dừng:
                                </div>
                                <pre style={{ color: 'var(--text-main)', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.45, fontSize: '0.8rem' }}>
                                  {customOutput}
                                </pre>
                              </div>
                            )}
                          </div>
                        ) : (customOutput || customStderr) ? (
                          <div>
                            {customOutput && (
                              <pre style={{ color: 'var(--text-main)', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                                {customOutput}
                              </pre>
                            )}
                            {customStderr && (
                              <div
                                data-testid="custom-run-stderr"
                                style={{
                                  marginTop: customOutput ? '8px' : 0,
                                  padding: '6px 8px',
                                  borderRadius: '6px',
                                  background: 'rgba(245, 158, 11, 0.12)',
                                  border: '1px solid rgba(245, 158, 11, 0.35)',
                                }}
                              >
                                <div style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--accent-amber)', marginBottom: '3px', letterSpacing: '0.02em' }}>
                                  STDERR / DEBUG (cerr):
                                </div>
                                <pre style={{ color: 'var(--accent-amber)', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.45, fontSize: '0.8rem' }}>
                                  {customStderr}
                                </pre>
                              </div>
                            )}
                            {matchedSampleCheck && !matchedSampleCheck.isMatch && (
                              <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed var(--border-medium)' }}>
                                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--accent-emerald)', marginBottom: '3px' }}>
                                  Output mẫu của Ví dụ {matchedSampleCheck.sampleIndex}:
                                </div>
                                <pre style={{ color: 'var(--accent-emerald)', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.4, fontSize: '0.8rem' }}>
                                  {matchedSampleCheck.expectedOutput}
                                </pre>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                            Chưa có kết quả. Nhập dữ liệu ở cột trái hoặc nhấn <strong>Ctrl + Enter</strong> để chạy thử code.
                          </span>
                        )}
                      </div>
                    </div>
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
                            <span style={{ fontSize: '0.86rem', fontWeight: 700 }}>{judgeProgress.message}</span>
                          </div>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>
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
                              <div style={{ fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-main)' }}>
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

                          <div style={{ display: 'flex', gap: '16px', fontFamily: 'var(--font-mono)', fontSize: '0.82rem' }}>
                            <div>
                              <span style={{ color: 'var(--text-muted)' }}>Time: </span>
                              <RollingNumber value={Number(currentSubmission.executionTime) || 0} suffix="ms" style={{ color: 'var(--accent-cyan)', fontWeight: 700 }} />
                            </div>
                            <div>
                              <span style={{ color: 'var(--text-muted)' }}>RAM: </span>
                              <span style={{ color: 'var(--primary-light)', fontWeight: 700 }}>{currentSubmission.memoryUsed || 0} KB</span>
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
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--accent-rose)', fontWeight: 700, fontSize: '0.82rem', marginBottom: '6px' }}>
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
                              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span>CHI TIẾT TỪNG TEST CASE ({currentSubmission.passedTests}/{currentSubmission.totalTests})</span>
                                {currentSubmission.canViewDetails ? (
                                  <span style={{
                                    fontSize: '0.68rem',
                                    padding: '1px 7px',
                                    borderRadius: '12px',
                                    background: 'rgba(16, 185, 129, 0.15)',
                                    color: 'var(--accent-emerald)',
                                    fontWeight: 700,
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
                                    fontWeight: 700,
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
                                          fontWeight: 800,
                                          fontSize: '0.74rem',
                                          flexShrink: 0
                                        }}>
                                          {isPassed ? '✓' : '✗'}
                                        </span>
                                        <div style={{ minWidth: 0 }}>
                                          <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                                            <span>Test {String(testIndex).padStart(2, '0')}</span>
                                            {currentSubmission.canViewDetails ? (
                                              <Eye size={11} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
                                            ) : (
                                              <Lock size={10} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                                            )}
                                          </div>
                                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>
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
                                          fontWeight: 800,
                                          padding: '2px 8px',
                                          whiteSpace: 'nowrap',
                                          flexShrink: 0,
                                          letterSpacing: '0.03em'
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
                                        fontWeight: 800,
                                        fontSize: '0.9rem'
                                      }}>
                                        {isPassed ? '✓' : '✗'}
                                      </div>
                                      <div>
                                        <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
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
                                            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>
                                              📥 DỮ LIỆU ĐẦU VÀO (INPUT):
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
                                          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '4px' }}>
                                            📤 KẾT QUẢ BÀI LÀM (YOUR OUTPUT):
                                          </div>
                                          <pre style={{ margin: 0, background: 'var(--bg-code)', padding: '8px 10px', borderRadius: '4px', fontSize: '0.8rem', fontFamily: 'var(--font-mono)', maxHeight: '140px', overflowY: 'auto', whiteSpace: 'pre-wrap', color: isPassed ? 'var(--accent-emerald)' : 'var(--accent-rose)', border: '1px solid var(--border-subtle)' }}>
                                            {detail.userOutput || '(Trống)'}
                                          </pre>
                                        </div>

                                        <div>
                                          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--accent-emerald)', marginBottom: '4px' }}>
                                            🎯 ĐÁP ÁN ĐÚNG (EXPECTED OUTPUT):
                                          </div>
                                          <pre style={{ margin: 0, background: 'var(--bg-code)', padding: '8px 10px', borderRadius: '4px', fontSize: '0.8rem', fontFamily: 'var(--font-mono)', maxHeight: '140px', overflowY: 'auto', whiteSpace: 'pre-wrap', color: 'var(--accent-emerald)', border: '1px solid var(--border-subtle)' }}>
                                            {detail.expectedOutput || '(Trống)'}
                                          </pre>
                                        </div>
                                      </div>

                                      {detail.status === 'WA' && (detail.diff || detail.userOutput) && (
                                        <div style={{ marginTop: '4px' }}>
                                          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--accent-amber)', marginBottom: '4px' }}>
                                            🔍 SO SÁNH KHÁC BIẾT CHI TIẾT (DIFF WA):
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
                                      <div style={{ color: 'var(--accent-amber)', fontWeight: 700, fontSize: '0.86rem', marginBottom: '3px' }}>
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
          }
        />
      </div>

      {/* 3. STICKY BOTTOM ACTION BAR (48px) */}
      <div style={{
        height: '48px',
        minHeight: '48px',
        flexShrink: 0,
        background: 'var(--bg-surface-elevated)',
        borderTop: '1px solid var(--border-medium)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 16px',
        zIndex: 20
      }}>
        {/* Left: Save status & keyboard shortcuts */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', overflow: 'hidden' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.76rem',
            color: isConnected ? 'var(--text-secondary)' : 'var(--accent-amber)',
            background: 'var(--bg-surface)',
            padding: '4px 10px',
            borderRadius: '6px',
            border: '1px solid var(--border-subtle)',
            whiteSpace: 'nowrap'
          }}>
            <span style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              background: isConnected ? 'var(--accent-emerald)' : 'var(--accent-amber)',
              boxShadow: isConnected ? '0 0 6px rgba(16, 185, 129, 0.4)' : 'none'
            }} />
            <span>{isConnected ? codeSaveStatus : 'Offline (Đã lưu nháp)'}</span>
          </div>

          <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}>
            <kbd style={{ padding: '1px 5px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '3px', fontSize: '0.68rem', fontFamily: 'var(--font-mono)' }}>Ctrl+S</kbd> Lưu
            <span style={{ opacity: 0.35 }}>•</span>
            <kbd style={{ padding: '1px 5px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '3px', fontSize: '0.68rem', fontFamily: 'var(--font-mono)' }}>Ctrl+Enter</kbd> Chạy thử
            <span style={{ opacity: 0.35 }}>•</span>
            <kbd style={{ padding: '1px 5px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', borderRadius: '3px', fontSize: '0.68rem', fontFamily: 'var(--font-mono)' }}>Ctrl+Shift+Enter</kbd> Nộp bài
          </span>
        </div>

        {/* Right: Primary Coding Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleManualSave}
            title="Lưu lại bản nháp hiện tại của bài này (Ctrl+S)"
            style={{
              padding: '6px 12px',
              fontWeight: 600,
              fontSize: '0.78rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}
          >
            <Save size={13} /> Lưu Nháp
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleOpenHintModal}
            title="Xem các gợi ý giải pháp (mỗi mức trừ điểm tự lực tương ứng)"
            style={{
              padding: '6px 14px',
              fontWeight: 600,
              fontSize: '0.78rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              color: 'var(--medal-gold-text)',
              borderColor: 'rgba(245, 158, 11, 0.4)'
            }}
          >
            <HelpCircle size={13} /> Gợi Ý Giải Pháp
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => handleRunCustom()}
            disabled={isRunningCustom || isSubmitting || isExamLocked}
            title="Biên dịch và chạy thử với Input tùy ý (Ctrl + Enter)"
            style={{
              padding: '6px 14px',
              fontWeight: 600,
              fontSize: '0.78rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            {isRunningCustom ? <RefreshCw size={13} className="animate-spin" /> : <Play size={13} fill="currentColor" />}
            {isRunningCustom ? 'Đang chạy...' : 'Chạy Thử'}
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleSubmitCode}
            disabled={isSubmitting || isRunningCustom || isExamLocked}
            title="Nộp bài chấm điểm chính thức trên máy chủ (Ctrl + Shift + Enter)"
            style={{
              padding: '6px 16px',
              fontWeight: 700,
              fontSize: '0.8rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: 'linear-gradient(135deg, var(--primary) 0%, #4338ca 100%)',
              boxShadow: '0 2px 8px rgba(99, 102, 241, 0.35)'
            }}
          >
            {isSubmitting ? <RefreshCw size={14} className="animate-spin" /> : <Send size={14} />}
            {isSubmitting ? 'Đang Chấm...' : 'Nộp Bài Chấm Điểm'}
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* MODAL GỢI Ý CÓ "GIÁ" (ANTI-ROTE HINTS)                    */}
      {/* ======================================================== */}
      {showHintsModal && (
        <div 
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.75)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '20px'
          }}
          onClick={() => setShowHintsModal(false)}
        >
          <div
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
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                  Gợi Ý Giải Pháp - [{problem.code}]
                </h3>
              </div>
              <button
                className="btn btn-outline btn-xs"
                onClick={() => setShowHintsModal(false)}
                style={{ padding: '4px 8px' }}
              >
                <X size={14} />
              </button>
            </div>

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
                          <span style={{ fontWeight: 800, fontSize: '0.9rem', color: 'var(--text-main)' }}>
                            {getLvlTitle(lvl.muc)}
                          </span>
                          <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.15)', color: 'var(--status-wa-text)', fontSize: '0.72rem' }}>
                            Trừ {lvl.diemTru} điểm tự lực
                          </span>
                        </div>

                        {lvl.isOpened ? (
                          <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: 'var(--status-ac-text)', fontSize: '0.72rem' }}>
                            ✅ Đã mở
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
                          <button
                            className="btn btn-primary btn-xs"
                            disabled={!lvl.canUnlock || unlockingHintMuc === lvl.muc}
                            onClick={() => handleUnlockHint(lvl.muc, lvl.diemTru)}
                            style={{
                              background: '#d97706',
                              borderColor: '#b45309',
                              padding: '4px 12px',
                              fontWeight: 700
                            }}
                          >
                            {unlockingHintMuc === lvl.muc ? 'Đang mở...' : `Mở Mức ${lvl.muc} (-${lvl.diemTru}đ)`}
                          </button>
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
            backdropFilter: 'blur(6px)',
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
                <span style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-main)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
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
                style={{ fontSize: '0.76rem', fontWeight: 700, padding: '4px 12px' }}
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
    </div>
  );
};
