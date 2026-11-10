import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { apiFetch } from '../../lib/api';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';

// Configure Monaco locally bundled without CDN
loader.config({ monaco });

import confetti from 'canvas-confetti';
import { Problem, Submission, Verdict, Contest } from '../../types';
import { registerCppSuggestions } from '../../lib/monacoCppSuggestions';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { VerdictBadge } from '../../components/VerdictBadge';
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
  const [editorTheme, setEditorTheme] = useState<'vs-dark' | 'light'>(() =>
    document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'vs-dark'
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
      setEditorTheme(nextTheme === 'light' ? 'light' : 'vs-dark');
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

  const handleEditorDidMount = (editor: any, monaco: any) => {
    editorRef.current = editor;
    if (monaco) {
      registerCppSuggestions(monaco);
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
    setCustomError('');
    setCustomTime(null);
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
  const [customTime, setCustomTime] = useState<number | null>(null);
  const [isRunningCustom, setIsRunningCustom] = useState<boolean>(false);
  const [customError, setCustomError] = useState<string>('');
  const [copiedCustomOutput, setCopiedCustomOutput] = useState<boolean>(false);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [currentSubmission, setCurrentSubmission] = useState<Submission | null>(null);
  const [judgeProgress, setJudgeProgress] = useState<{ current: number; total: number; message: string } | null>(null);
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
          }
        })
        .catch(() => {});
    }
  }, [problem.id, serverUrl]);

  const docFileUrl = activeProblem.pdfUrl || contestDocUrl || activeProblem.contestDocUrl || contestInfo?.pdfUrl;
  const rawDocFileName = activeProblem.pdfFileName || contestDocFileName || activeProblem.contestDocFileName || contestInfo?.pdfFileName;
  const isLikelyDocx = (rawDocFileName && /\.docx?$/i.test(rawDocFileName)) ||
                       (contestDocFileName && /\.docx?$/i.test(contestDocFileName)) ||
                       (docFileUrl && /\.docx?$/i.test(docFileUrl));
  const docFileName = rawDocFileName || (isLikelyDocx
    ? `${activeProblem.title || 'de_thi'}.docx`
    : (activeProblem.title ? `${activeProblem.title}.pdf` : undefined));
  const hasDocFile = !!docFileUrl;

  const rawStatementHtml = activeProblem.statementHtml || contestStatementHtml || activeProblem.contestStatementHtml || contestInfo?.statementHtml;
  const effectiveStatementHtml = useMemo(() => {
    return rawStatementHtml ? renderMathInHtml(rawStatementHtml) : '';
  }, [rawStatementHtml]);
  const effectiveContestTitle = contestTitle || contestInfo?.title || activeProblem.contestTitle || currentSubmission?.contestTitle;

  const activeScoringMode = contestInfo?.scoringMode || scoringMode || 'LIVE_BEST';

  // Live submission progress via Socket.io
  useEffect(() => {
    if (!socket || !currentSubmission) return;

    const subId = currentSubmission.id;

    socket.on(`submission:${subId}:status`, (data: { status: Verdict; message: string }) => {
      setCurrentSubmission(prev => prev ? { ...prev, status: data.status } : null);
    });

    socket.on(`submission:${subId}:progress`, (data: { currentTest: number; totalTests: number; message: string }) => {
      setJudgeProgress({ current: data.currentTest, total: data.totalTests, message: data.message });
    });

    socket.on(`submission:${subId}:result`, (sub: Submission) => {
      setCurrentSubmission(sub);
      setIsSubmitting(false);
      setJudgeProgress(null);
      fetchProblemHistory();

      // Trigger celebratory confetti if AC!
      if (sub.status === 'AC') {
        confetti({
          particleCount: 100,
          spread: 70,
          origin: { y: 0.6 }
        });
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
      setCustomInput(overrideInput);
    }
    setIsConsoleCollapsed(false);
    setIsRunningCustom(true);
    setActiveConsoleTab('custom');
    setCustomOutput('');
    setCustomError('');
    setCustomTime(null);

    try {
      const res = await apiFetch(`${serverUrl}/api/custom-run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          code: codeRef.current, 
          input: inputToUse, 
          problemCode: problem.code,
          timeLimit: problem.timeLimit || 1000,
          memoryLimit: problem.memoryLimit || 256
        })
      });

      const data = await res.json();
      setIsRunningCustom(false);

      if (data.status === 'CE') {
        setCustomError(`COMPILATION ERROR (LỖI BIÊN DỊCH):\n${data.stderr || 'Lỗi cú pháp'}`);
      } else if (data.status === 'RE') {
        setCustomError(`RUNTIME ERROR (LỖI THỰC THI):\n${data.stderr || 'Chương trình dừng đột ngột (Segmentation fault / division by zero...)'}`);
        if (data.stdout) setCustomOutput(data.stdout);
      } else if (data.status === 'TLE') {
        setCustomError(`TIME LIMIT EXCEEDED (QUÁ THỜI GIAN):\nChương trình chạy vượt quá giới hạn thời gian (${problem.timeLimit || 1000}ms).`);
      } else if (data.status === 'MLE') {
        setCustomError(`MEMORY LIMIT EXCEEDED (VƯỢT GIỚI HẠN BỘ NHỚ):\nChương trình sử dụng quá mức RAM (${problem.memoryLimit || 256}MB).`);
      } else {
        setCustomOutput(data.stdout || '(Chương trình không in ra gì)');
        setCustomTime(data.time || 0);
      }
    } catch (e: any) {
      setIsRunningCustom(false);
      setCustomError('Không thể gửi lệnh chạy thử tới máy chủ: ' + e.message);
    }
  }, [flushCodeDraft, customInput, serverUrl, problem.code, problem.timeLimit, problem.memoryLimit]);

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
    const normalizedInput = customInput.trim().replace(/\r\n/g, '\n');
    if (!normalizedInput) return null;
    const idx = samples.findIndex(s => (s.input || '').trim().replace(/\r\n/g, '\n') === normalizedInput);
    if (idx === -1) return null;
    const expected = (samples[idx].output || '').trim().replace(/\r\n/g, '\n');
    const actual = customOutput.trim().replace(/\r\n/g, '\n');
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
                height: '38px',
                minHeight: '38px',
                flexShrink: 0,
                background: 'var(--bg-surface-elevated)',
                borderBottom: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 14px',
                gap: '8px'
              }}>
                <div className="linear-tabs">
                  <button
                    type="button"
                    className={`linear-tab ${leftTab === 'statement' ? 'active' : ''}`}
                    onClick={() => setLeftTab('statement')}
                    style={{ fontSize: '0.75rem', padding: '3px 10px' }}
                  >
                    <BookOpen size={13} /> Đề Bài
                  </button>
                  <button
                    type="button"
                    className={`linear-tab ${leftTab === 'history' ? 'active' : ''}`}
                    onClick={() => setLeftTab('history')}
                    style={{ fontSize: '0.75rem', padding: '3px 10px' }}
                  >
                    <History size={13} /> Lịch Sử Nộp ({problemSubmissions.length})
                    {bestSubmissionScore !== null && (
                      <span style={{
                        marginLeft: '4px',
                        padding: '0px 5px',
                        borderRadius: '8px',
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        background: bestSubmissionScore >= (problem.points || 100) ? 'rgba(16, 185, 129, 0.2)' : 'rgba(56, 189, 248, 0.15)',
                        color: bestSubmissionScore >= (problem.points || 100) ? 'var(--accent-emerald)' : 'var(--accent-cyan)'
                      }}>
                        {bestSubmissionScore}đ
                      </span>
                    )}
                  </button>
                </div>

                {/* Font Scale Controls for Reading Comfort */}
                {leftTab === 'statement' && !hasDocFile && (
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

              {/* Left Pane Scrollable Content Area */}
              <div style={{
                flex: 1,
                minHeight: 0,
                height: '100%',
                overflowY: 'auto',
                overflowX: 'hidden',
                padding: '20px 24px 40px 24px',
                display: 'block'
              }}>
                {leftTab === 'statement' ? (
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
                          <Sparkles size={12} /> {problem.points || 100} điểm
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
                          <span>Giới hạn thời gian: <strong style={{ color: 'var(--text-main)', fontFamily: 'var(--font-mono)' }}>{(problem.timeLimit || 1000) >= 1000 ? `${(problem.timeLimit || 1000) / 1000}s` : `${problem.timeLimit || 1000}ms`}</strong></span>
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
                          <span>Bộ nhớ: <strong style={{ color: 'var(--text-main)', fontFamily: 'var(--font-mono)' }}>{problem.memoryLimit || 256} MB</strong></span>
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
                          <span>Bộ test: <strong style={{ color: 'var(--text-main)' }}>{problem.testCount || 0} test</strong></span>
                        </div>

                        {/* IO Mode Badge */}
                        {(problem.ioMode === 'freopen' || contestInfo?.requireFreopen) ? (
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
                            <span>File I/O: <strong style={{ fontFamily: 'var(--font-mono)' }}>{problem.inputFile || `${problem.code.toLowerCase()}.inp`}</strong> → <strong style={{ fontFamily: 'var(--font-mono)' }}>{problem.outputFile || `${problem.code.toLowerCase()}.out`}</strong></span>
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

                    {/* Statement Content Body: Original Document or Formatted Text */}
                    {hasDocFile && docFileUrl ? (
                      <div style={{ minHeight: '520px', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border-subtle)', marginBottom: '18px' }}>
                        <StatementViewer 
                          url={docFileUrl}
                          fileName={docFileName}
                          statementPdf={activeProblem.statementPdf || activeProblem.contestStatementPdf || contestInfo?.statementPdf}
                          title={activeProblem.title || problem.title}
                          serverUrl={serverUrl}
                          height="620px"
                          fallbackHtml={effectiveStatementHtml}
                        />
                      </div>
                    ) : (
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
                            content={activeProblem.description || problem.description || '(Đề bài chưa có mô tả chi tiết)'}
                            style={{ 
                              fontSize: '0.94em', 
                              lineHeight: 1.78, 
                              color: 'var(--text-main)'
                            }}
                          />
                        )}
                      </div>
                    )}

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
                    title={`Chèn nhanh freopen("${problem.inputFile || problem.code.toLowerCase() + '.inp'}", ...)`}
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
                    {activeConsoleTab === 'custom' && customTime !== null && !isConsoleCollapsed && (
                      <div style={{ fontSize: '0.74rem', color: 'var(--accent-emerald)', fontFamily: 'var(--font-mono)' }}>
                        ⏱ <strong>{customTime}ms</strong>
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
                            onClick={() => setCustomInput('')}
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
                        onChange={(e) => setCustomInput(e.target.value)}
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
                          <pre style={{ color: 'var(--accent-rose)', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                            {customError}
                          </pre>
                        ) : customOutput ? (
                          <div>
                            <pre style={{ color: 'var(--text-main)', margin: 0, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                              {customOutput}
                            </pre>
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
                      <div style={{ marginBottom: '12px', background: 'rgba(99, 102, 241, 0.1)', padding: '10px 14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-glow)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
                          <RefreshCw size={15} className="animate-spin" style={{ color: 'var(--primary-light)' }} />
                          <span style={{ fontSize: '0.86rem', fontWeight: 600 }}>{judgeProgress.message}</span>
                        </div>
                        <div style={{ height: '6px', background: 'var(--bg-surface-elevated)', borderRadius: '4px', overflow: 'hidden' }}>
                          <div style={{ 
                            height: '100%', 
                            width: `${judgeProgress.total ? (judgeProgress.current / judgeProgress.total) * 100 : 30}%`, 
                            background: 'linear-gradient(90deg, var(--primary) 0%, var(--accent-cyan) 100%)',
                            transition: 'width 200ms ease'
                          }} />
                        </div>
                      </div>
                    )}

                    {currentSubmission ? (
                      <div>
                        {/* Verdict Summary Header */}
                        <div style={{ 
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
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <VerdictBadge status={currentSubmission.status} size="lg" />
                            <div>
                              <div style={{ fontSize: '1.08rem', fontWeight: 800, color: 'var(--text-main)' }}>
                                Điểm: <span style={{ color: 'var(--accent-emerald)' }}>{currentSubmission.score}</span> / {problem.points || 100} điểm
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
                              <span style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>{currentSubmission.executionTime || 0}ms</span>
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
                              gridTemplateColumns: 'repeat(auto-fill, minmax(165px, 1fr))', 
                              gap: '6px' 
                            }}>
                              {currentSubmission.details.map((detail, idx) => {
                                const isPassed = detail.status === 'AC';
                                const testIndex = detail.testIndex || (idx + 1);
                                const isSelected = expandedTestIdx === idx;
                                return (
                                  <div
                                    key={idx}
                                    onClick={() => handleToggleTestDetail(idx, detail)}
                                    style={{
                                      background: isSelected ? 'var(--bg-surface-elevated)' : 'var(--bg-app)',
                                      border: isSelected 
                                        ? `2px solid ${isPassed ? 'var(--accent-emerald)' : 'var(--accent-rose)'}`
                                        : `1px solid ${isPassed ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.35)'}`,
                                      borderRadius: '6px',
                                      padding: '6px 10px',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      gap: '6px',
                                      cursor: 'pointer',
                                      transition: 'all 0.15s ease'
                                    }}
                                    title={currentSubmission.canViewDetails ? `Bấm để xem chi tiết Test ${testIndex}` : `Test ${testIndex}`}
                                  >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                                      <span style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: '18px',
                                        height: '18px',
                                        borderRadius: '50%',
                                        background: isPassed ? 'rgba(16, 185, 129, 0.15)' : 'rgba(244, 63, 94, 0.15)',
                                        color: isPassed ? 'var(--accent-emerald)' : 'var(--accent-rose)',
                                        fontWeight: 800,
                                        fontSize: '0.74rem'
                                      }}>
                                        {isPassed ? '✓' : '✗'}
                                      </span>
                                      <div>
                                        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                          <span>Test {String(testIndex).padStart(2, '0')}</span>
                                          {currentSubmission.canViewDetails ? (
                                            <Eye size={11} style={{ color: 'var(--accent-cyan)' }} />
                                          ) : (
                                            <Lock size={10} style={{ color: 'var(--text-muted)' }} />
                                          )}
                                        </div>
                                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                                          {detail.time || 0}ms • {detail.scoreEarned || 0}đ
                                        </div>
                                      </div>
                                    </div>

                                    <VerdictBadge status={detail.status} size="sm" />
                                  </div>
                                );
                              })}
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
              color: '#fbbf24',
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
                <HelpCircle size={22} color="#fbbf24" />
                <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: 0, color: '#f8fafc' }}>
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
                          <span style={{ fontWeight: 800, fontSize: '0.9rem', color: '#f8fafc' }}>
                            {getLvlTitle(lvl.muc)}
                          </span>
                          <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', fontSize: '0.72rem' }}>
                            Trừ {lvl.diemTru} điểm tự lực
                          </span>
                        </div>

                        {lvl.isOpened ? (
                          <span className="badge" style={{ background: 'rgba(16, 185, 129, 0.15)', color: '#10b981', fontSize: '0.72rem' }}>
                            ✅ Đã mở
                          </span>
                        ) : !lvl.canUnlock ? (
                          <span style={{ fontSize: '0.72rem', color: '#f87171', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Lock size={12} /> Cần nộp sai ≥ 3 lần
                          </span>
                        ) : null}
                      </div>

                      {lvl.isOpened ? (
                        <div style={{
                          background: 'rgba(0,0,0,0.3)',
                          padding: '12px 14px',
                          borderRadius: '6px',
                          fontSize: '0.84rem',
                          color: '#cbd5e1',
                          whiteSpace: 'pre-wrap',
                          fontFamily: lvl.muc === 3 ? 'var(--font-mono)' : 'inherit',
                          border: '1px solid rgba(16, 185, 129, 0.2)'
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
    </div>
  );
};
