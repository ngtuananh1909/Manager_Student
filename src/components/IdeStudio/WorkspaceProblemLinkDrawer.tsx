import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileCode2,
  FilePlus2,
  FileText,
  FlaskConical,
  Globe,
  Link2Off,
  Loader2,
  Radio,
  RefreshCw,
  Rocket,
  Search,
  Terminal,
  X,
} from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useNetwork } from '../../context/NetworkContext';
import { MathText, renderMathInHtml } from '../MathText';
import { StatementViewer } from '../StatementViewer';
import '../../styles/ide-studio.css';

export interface LinkedProblemMeta {
  id: string;
  code: string;
  title: string;
  timeLimit?: number;
  memoryLimit?: number;
}

export interface ExternalWebProblem {
  source: 'web';
  platform: 'codeforces' | 'vnoj' | 'lqdoj' | 'atcoder' | 'cses' | 'spoj' | 'kattis' | 'dmoj' | 'other';
  platformLabel: string;
  url: string;
  submitUrl: string;
  code: string;
  title: string;
  group?: string;
  timeLimit: number;
  memoryLimit: number;
  inputFile?: string;
  outputFile?: string;
  statementHtml?: string;
  description?: string;
  inputDescription?: string;
  outputDescription?: string;
  constraints?: string;
  samples: Array<{ input: string; output: string; explanation?: string }>;
  cfMeta?: { contestId: string; index: string } | null;
  importedAt: number;
}

export interface WorkspaceProblemLinkDrawerProps {
  isOpen: boolean;
  serverUrl: string;
  linkedProblemId: string | null;
  onChangeLinkedProblem: (problemId: string | null) => void;
  linkedWebProblem?: ExternalWebProblem | null;
  onChangeLinkedWebProblem?: (problem: ExternalWebProblem | null) => void;
  activeCppFile: { id: string; name: string; content: string } | null;
  getLatestCppContent?: () => string | undefined;
  onClose: () => void;
  renderMode?: 'drawer' | 'docked';
  onProblemLoaded?: (meta: LinkedProblemMeta) => void;
  onLoadSampleToStdin?: (sampleInput: string) => void;
  onCreateSampleTestPair?: (name: string, input: string, expected: string) => void;
  onLoadAllSamples?: (samples: Array<{ input: string; output: string }>, baseName?: string) => void;
  onNotify?: (type: 'ok' | 'err', text: string) => void;
}

interface ProblemSummaryItem {
  id: string;
  code: string;
  title: string;
  difficulty?: string;
  points?: number;
  solved?: boolean;
  isSolved?: boolean;
}

interface ProblemSampleItem {
  input: string;
  output: string;
  explanation?: string;
}

interface LinkedProblemDetail {
  id: string;
  code: string;
  title: string;
  description?: string;
  statement?: string;
  statementHtml?: string;
  pdfUrl?: string;
  pdfFileName?: string;
  statementPdf?: string;
  inputDescription?: string;
  outputDescription?: string;
  constraints?: string;
  inputFile?: string;
  outputFile?: string;
  difficulty?: string;
  points?: number;
  timeLimit?: number;
  memoryLimit?: number;
  testCount?: number;
  samples?: ProblemSampleItem[];
}

interface LiveTestCaseDetail {
  testIndex?: number;
  status: string;
  time?: number;
  score?: number;
}

interface LiveSubmissionFeedback {
  id: string;
  status: string;
  phaseMessage?: string;
  currentTest?: number;
  totalTests?: number;
  passedTests?: number;
  score?: number;
  maxScore?: number;
  executionTime?: number;
  memoryUsed?: number;
  compileError?: string;
  details?: LiveTestCaseDetail[];
  message?: string;
}

function isInFlightJudgeStatus(status?: string): boolean {
  const s = String(status || '').trim().toUpperCase();
  return (
    s === 'PENDING' ||
    s === 'QUEUED' ||
    s === 'COMPILING' ||
    s === 'JUDGING' ||
    s === 'RUNNING' ||
    s === 'SUBMITTING' ||
    s === 'ĐANG GỬI BÀI...'
  );
}

function normalizePhaseMessage(
  status: string,
  currentTest?: number,
  totalTests?: number,
  explicitMessage?: string
): string {
  if (explicitMessage && explicitMessage.trim()) return explicitMessage.trim();
  const upper = String(status || '').toUpperCase();
  if (upper === 'COMPILING') return 'Đang biên dịch mã nguồn C++...';
  if (upper === 'JUDGING' || upper === 'RUNNING') {
    if (typeof currentTest === 'number' && typeof totalTests === 'number' && totalTests > 0) {
      return `Đang chấm test ${currentTest}/${totalTests}...`;
    }
    return 'Đang chấm các bộ test...';
  }
  if (upper === 'QUEUED' || upper === 'PENDING') return 'Đang xếp hàng chờ chấm...';
  return status;
}

function parseSubmissionDetails(raw: unknown): LiveTestCaseDetail[] | undefined {
  let arr: unknown = raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      arr = JSON.parse(raw);
    } catch {
      return undefined;
    }
  }
  if (!Array.isArray(arr) || arr.length === 0) return undefined;
  return arr
    .filter((item): item is Record<string, any> => Boolean(item) && typeof item === 'object')
    .map((item, idx) => ({
      testIndex:
        typeof item.testIndex === 'number'
          ? item.testIndex
          : typeof item.test === 'number'
            ? item.test
            : typeof item.index === 'number'
              ? item.index
              : idx + 1,
      status: String(item.status || item.verdict || 'RUN').toUpperCase(),
      time:
        typeof item.time === 'number'
          ? item.time
          : typeof item.timeMs === 'number'
            ? item.timeMs
            : undefined,
      score: typeof item.score === 'number' ? item.score : undefined,
    }));
}

function getJudgeChipClass(status: string): string {
  const s = String(status || '').toUpperCase();
  if (s === 'AC' || s === 'OK' || s === 'PASSED') return 'is-ac';
  if (s === 'WA' || s === 'CE' || s === 'WRONG_ANSWER') return 'is-wa';
  if (s === 'TLE' || s === 'TIME_LIMIT_EXCEEDED') return 'is-tle';
  if (s === 'MLE' || s === 'RE' || s === 'RUNTIME_ERROR') return 'is-re';
  return 'is-pending';
}

function formatMemoryUsedMb(payload: Record<string, any>): number | undefined {
  if (typeof payload.memoryUsed === 'number' && Number.isFinite(payload.memoryUsed) && payload.memoryUsed > 0) {
    // Server may report KB (e.g., 3500) or MB (e.g., 3.5)
    return payload.memoryUsed > 512 ? Number((payload.memoryUsed / 1024).toFixed(1)) : Number(payload.memoryUsed.toFixed(1));
  }
  if (typeof payload.memoryMb === 'number' && Number.isFinite(payload.memoryMb) && payload.memoryMb > 0) {
    return Number(payload.memoryMb.toFixed(1));
  }
  if (typeof payload.memoryKb === 'number' && Number.isFinite(payload.memoryKb) && payload.memoryKb > 0) {
    return Number((payload.memoryKb / 1024).toFixed(1));
  }
  return undefined;
}

interface AntiBotNoticeState {
  url: string;
  platformLabel: string;
  message: string;
}

interface CompanionStatusState {
  listening: boolean;
  port: number | null;
  receivedCount: number;
}

interface CfVerdictResult {
  found: boolean;
  verdict?: string;
  passedTestCount?: number;
  timeConsumedMillis?: number;
  memoryConsumedBytes?: number;
  programmingLanguage?: string;
  message?: string;
}

interface OjElectronBridge {
  startCompetitiveCompanion?: (port?: number) => Promise<{
    success?: boolean;
    listening?: boolean;
    port?: number | null;
    receivedCount?: number;
    error?: string;
  }>;
  stopCompetitiveCompanion?: () => Promise<{
    success?: boolean;
    listening?: boolean;
    port?: number | null;
    receivedCount?: number;
    error?: string;
  }>;
  getCompetitiveCompanionStatus?: () => Promise<{
    success?: boolean;
    listening?: boolean;
    port?: number | null;
    receivedCount?: number;
  }>;
  openExternalOjSubmit?: (opts: { submitUrl: string; code: string }) => Promise<{
    success?: boolean;
    copied?: boolean;
    error?: string;
  }>;
}

const MIN_FONT_SIZE = 12;
const MAX_FONT_SIZE = 18;
const DEFAULT_FONT_SIZE = 14;
const CF_HANDLE_STORAGE_KEY = 'ccj_cf_handle';
const SUPPORTED_OJ_HINTS = ['VNOJ', 'LQDOJ', 'AtCoder', 'CSES', 'Codeforces'];

function getOjElectronBridge(): OjElectronBridge | null {
  if (typeof window === 'undefined') return null;
  const api = (window as unknown as { electronAPI?: OjElectronBridge }).electronAPI;
  return api && typeof api === 'object' ? api : null;
}

function getSafeHttpsUrl(raw?: string): string | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:') return parsed.toString();
    return null;
  } catch {
    return null;
  }
}

function formatCfVerdictBadge(verdict?: string): { label: string; toneClass: string } {
  const v = String(verdict || '').toUpperCase();
  if (v === 'OK') return { label: 'AC', toneClass: 'is-ac' };
  if (v === 'WRONG_ANSWER') return { label: 'WA', toneClass: 'is-wa' };
  if (v === 'TIME_LIMIT_EXCEEDED' || v === 'IDLENESS_LIMIT_EXCEEDED') return { label: 'TLE', toneClass: 'is-tle' };
  if (v === 'MEMORY_LIMIT_EXCEEDED') return { label: 'MLE', toneClass: 'is-mle' };
  if (v === 'RUNTIME_ERROR') return { label: 'RE', toneClass: 'is-re' };
  if (v === 'COMPILATION_ERROR') return { label: 'CE', toneClass: 'is-wa' };
  if (!v || v === 'TESTING' || v === 'IN_QUEUE') return { label: 'TESTING', toneClass: 'is-testing' };
  return { label: v.replace(/_/g, ' '), toneClass: 'is-mle' };
}

function formatTimeLimit(ms?: number): string {
  const safeMs = typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? ms : 1000;
  const sec = safeMs / 1000;
  const secText = Number.isInteger(sec) ? `${sec}.0s` : `${Number(sec.toFixed(2))}s`;
  return `${secText} (${safeMs} ms)`;
}

export const WorkspaceProblemLinkDrawer: React.FC<WorkspaceProblemLinkDrawerProps> = ({
  isOpen,
  serverUrl,
  linkedProblemId,
  onChangeLinkedProblem,
  linkedWebProblem = null,
  onChangeLinkedWebProblem,
  activeCppFile,
  getLatestCppContent,
  onClose,
  renderMode = 'drawer',
  onProblemLoaded,
  onLoadSampleToStdin,
  onCreateSampleTestPair,
  onLoadAllSamples,
  onNotify,
}) => {
  const { socket } = useNetwork();
  const [isPicking, setIsPicking] = useState(!linkedProblemId && !linkedWebProblem);
  const [pickerSourceTab, setPickerSourceTab] = useState<'internal' | 'web'>(
    linkedWebProblem && !linkedProblemId ? 'web' : 'internal'
  );
  const [problemsList, setProblemsList] = useState<ProblemSummaryItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // External Web OJ import state
  const [webUrlInput, setWebUrlInput] = useState('');
  const [fetchingWebProblem, setFetchingWebProblem] = useState(false);
  const [webImportError, setWebImportError] = useState<string | null>(null);
  const [antiBotNotice, setAntiBotNotice] = useState<AntiBotNoticeState | null>(null);
  const [showCompanionPaste, setShowCompanionPaste] = useState(false);
  const [companionJsonDraft, setCompanionJsonDraft] = useState('');
  const [importingCompanionJson, setImportingCompanionJson] = useState(false);
  const [companionStatus, setCompanionStatus] = useState<CompanionStatusState>({
    listening: false,
    port: null,
    receivedCount: 0,
  });
  const [togglingCompanion, setTogglingCompanion] = useState(false);

  // Codeforces live verdict state
  const [cfHandle, setCfHandle] = useState<string>(() => {
    try {
      return window.localStorage.getItem(CF_HANDLE_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [checkingCfVerdict, setCheckingCfVerdict] = useState(false);
  const [cfVerdict, setCfVerdict] = useState<CfVerdictResult | null>(null);
  const [cfVerdictError, setCfVerdictError] = useState<string | null>(null);
  const [submittingExternal, setSubmittingExternal] = useState(false);

  const [detail, setDetail] = useState<LinkedProblemDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const [readingFontSize, setReadingFontSize] = useState<number>(DEFAULT_FONT_SIZE);
  const [statementTab, setStatementTab] = useState<'parsed' | 'original'>('parsed');
  const [copiedSampleKey, setCopiedSampleKey] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeSubId, setActiveSubId] = useState<string | null>(null);
  const [submissionFeedback, setSubmissionFeedback] = useState<LiveSubmissionFeedback | null>(null);
  const activeSubIdRef = useRef<string | null>(null);
  const onProblemLoadedRef = useRef(onProblemLoaded);
  onProblemLoadedRef.current = onProblemLoaded;

  const electronBridge = getOjElectronBridge();
  const hasDesktopCompanion = Boolean(electronBridge?.startCompetitiveCompanion);

  // Sync picker mode when linkedProblemId or linkedWebProblem changes externally
  useEffect(() => {
    if (!linkedProblemId && !linkedWebProblem) {
      setIsPicking(true);
      setDetail(null);
    } else {
      setIsPicking(false);
      if (linkedWebProblem && !linkedProblemId) {
        setDetail(null);
        setCfVerdict(null);
        setCfVerdictError(null);
        onProblemLoadedRef.current?.({
          id: `web:${linkedWebProblem.platform}:${linkedWebProblem.code}`,
          code: linkedWebProblem.code,
          title: linkedWebProblem.title,
          timeLimit: linkedWebProblem.timeLimit,
          memoryLimit: linkedWebProblem.memoryLimit,
        });
      }
    }
  }, [linkedProblemId, linkedWebProblem]);

  // Query Electron Competitive Companion listener status when Web OJ tab is visible
  useEffect(() => {
    if (!isOpen || !isPicking || pickerSourceTab !== 'web') return;
    const bridge = getOjElectronBridge();
    if (!bridge?.getCompetitiveCompanionStatus) return;
    let cancelled = false;
    bridge
      .getCompetitiveCompanionStatus()
      .then((res) => {
        if (cancelled || !res) return;
        setCompanionStatus({
          listening: Boolean(res.listening),
          port: typeof res.port === 'number' ? res.port : null,
          receivedCount: typeof res.receivedCount === 'number' ? res.receivedCount : 0,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, isPicking, pickerSourceTab]);

  // Escape key dismiss (drawer overlay mode only — never hijack Escape in docked side-pane while coding in Monaco)
  useEffect(() => {
    if (!isOpen || renderMode !== 'drawer') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, renderMode, onClose]);

  // Fetch practice problems list when picking
  useEffect(() => {
    if (!isOpen || !isPicking) return;
    let cancelled = false;
    setLoadingList(true);

    apiFetch(`${serverUrl}/api/problems`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        if (cancelled) return;
        const arr = Array.isArray(data) ? data : Array.isArray(data?.problems) ? data.problems : [];
        setProblemsList(arr);
      })
      .catch(() => {
        if (!cancelled) setProblemsList([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, isPicking, serverUrl]);

  // Fetch linked problem full details
  useEffect(() => {
    if (!isOpen || !linkedProblemId || isPicking) return;
    let cancelled = false;
    setLoadingDetail(true);
    setDetailError(null);

    apiFetch(`${serverUrl}/api/problems/${encodeURIComponent(linkedProblemId)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => {
        if (cancelled) return;
        const loaded = data as LinkedProblemDetail;
        setDetail(loaded);

        const hasOriginal = Boolean(loaded.pdfUrl || loaded.statementPdf);
        const hasParsed = Boolean(
          (loaded.statementHtml || loaded.statement || loaded.description || '').trim()
        );
        setStatementTab(hasOriginal && !hasParsed ? 'original' : 'parsed');

        onProblemLoadedRef.current?.({
          id: String(loaded.id || linkedProblemId),
          code: String(loaded.code || ''),
          title: String(loaded.title || ''),
          timeLimit: typeof loaded.timeLimit === 'number' ? loaded.timeLimit : undefined,
          memoryLimit: typeof loaded.memoryLimit === 'number' ? loaded.memoryLimit : undefined,
        });
      })
      .catch((err: any) => {
        if (!cancelled) {
          setDetail(null);
          setDetailError(err?.message || 'Không thể tải đề bài đã liên kết.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, linkedProblemId, isPicking, serverUrl]);

  // Listen to ALL real server Socket.IO judging events for the active submission
  // (`submission:${subId}:status`, `:progress`, `:result`, plus global `submission:progress`, `submission:update`, `submission:finished`)
  useEffect(() => {
    if (!socket || !activeSubId) return;
    const subId = activeSubId;

    const matchesSub = (payload: any): boolean => {
      if (!payload || typeof payload !== 'object') return false;
      const incomingId = payload.id ?? payload.submissionId;
      return !incomingId || String(incomingId) === String(subId);
    };

    const applyStatusPayload = (payload: any) => {
      if (!payload || typeof payload !== 'object') return;
      const nextStatus = String(payload.status || payload.verdict || 'COMPILING');
      setSubmissionFeedback((prev) => ({
        ...(prev || { id: subId, status: nextStatus }),
        id: subId,
        status: nextStatus,
        phaseMessage: normalizePhaseMessage(
          nextStatus,
          prev?.currentTest,
          prev?.totalTests,
          payload.message || payload.phaseMessage
        ),
        compileError:
          typeof payload.compileError === 'string' && payload.compileError
            ? payload.compileError
            : prev?.compileError,
      }));
    };

    const applyProgressPayload = (payload: any) => {
      if (!matchesSub(payload)) return;
      const currentTest =
        typeof payload.currentTest === 'number'
          ? payload.currentTest
          : typeof payload.testIndex === 'number'
            ? payload.testIndex
            : typeof payload.completedTests === 'number'
              ? payload.completedTests
              : undefined;
      const totalTests =
        typeof payload.totalTests === 'number'
          ? payload.totalTests
          : typeof payload.total === 'number'
            ? payload.total
            : undefined;
      const parsedDetails = parseSubmissionDetails(payload.details ?? payload.testResults);
      const singleTestStatus = payload.testStatus || payload.caseStatus;

      setSubmissionFeedback((prev) => {
        const nextTotal = totalTests ?? prev?.totalTests;
        const nextCurrent = currentTest ?? prev?.currentTest;
        let nextDetails = parsedDetails ?? prev?.details;
        if (!parsedDetails && singleTestStatus && typeof nextCurrent === 'number' && nextCurrent > 0) {
          const existing = Array.isArray(prev?.details) ? [...prev.details] : [];
          const chip: LiveTestCaseDetail = {
            testIndex: nextCurrent,
            status: String(singleTestStatus).toUpperCase(),
            time: typeof payload.time === 'number' ? payload.time : undefined,
          };
          const pos = existing.findIndex((d) => d.testIndex === nextCurrent);
          if (pos >= 0) existing[pos] = chip;
          else existing.push(chip);
          nextDetails = existing;
        }
        const nextStatus = isInFlightJudgeStatus(payload.status) ? String(payload.status) : 'JUDGING';
        return {
          ...(prev || { id: subId, status: nextStatus }),
          id: subId,
          status: nextStatus,
          currentTest: nextCurrent,
          totalTests: nextTotal,
          passedTests: typeof payload.passedTests === 'number' ? payload.passedTests : prev?.passedTests,
          details: nextDetails,
          phaseMessage: normalizePhaseMessage(
            nextStatus,
            nextCurrent,
            nextTotal,
            payload.message || payload.phaseMessage
          ),
        };
      });
    };

    const applyFinalResultPayload = (payload: any) => {
      if (!matchesSub(payload)) return;
      const status = String(payload.status || payload.verdict || 'AC');
      const parsedDetails = parseSubmissionDetails(payload.details ?? payload.testResults);
      const execTime =
        typeof payload.executionTime === 'number'
          ? payload.executionTime
          : typeof payload.timeMs === 'number'
            ? payload.timeMs
            : typeof payload.time === 'number'
              ? payload.time
              : undefined;
      const memMb = formatMemoryUsedMb(payload);

      setSubmissionFeedback((prev) => ({
        ...(prev || { id: subId, status }),
        id: subId,
        status,
        phaseMessage: isInFlightJudgeStatus(status)
          ? normalizePhaseMessage(status, prev?.currentTest, prev?.totalTests, payload.message)
          : undefined,
        score: typeof payload.score === 'number' ? payload.score : prev?.score,
        maxScore: typeof payload.maxScore === 'number' ? payload.maxScore : prev?.maxScore,
        passedTests: typeof payload.passedTests === 'number' ? payload.passedTests : prev?.passedTests,
        totalTests: typeof payload.totalTests === 'number' ? payload.totalTests : prev?.totalTests,
        executionTime: execTime ?? prev?.executionTime,
        memoryUsed: memMb ?? prev?.memoryUsed,
        compileError:
          typeof payload.compileError === 'string' && payload.compileError
            ? payload.compileError
            : typeof payload.compilerOutput === 'string' && payload.compilerOutput
              ? payload.compilerOutput
              : prev?.compileError,
        details: parsedDetails ?? prev?.details,
        message: typeof payload.message === 'string' ? payload.message : prev?.message,
      }));
    };

    const statusEvent = `submission:${subId}:status`;
    const progressEvent = `submission:${subId}:progress`;
    const resultEvent = `submission:${subId}:result`;

    socket.on(statusEvent, applyStatusPayload);
    socket.on(progressEvent, applyProgressPayload);
    socket.on(resultEvent, applyFinalResultPayload);
    socket.on('submission:progress', applyProgressPayload);
    socket.on('submission:update', applyFinalResultPayload);
    socket.on('submission:updated', applyFinalResultPayload);
    socket.on('submission:finished', applyFinalResultPayload);

    return () => {
      socket.off(statusEvent, applyStatusPayload);
      socket.off(progressEvent, applyProgressPayload);
      socket.off(resultEvent, applyFinalResultPayload);
      socket.off('submission:progress', applyProgressPayload);
      socket.off('submission:update', applyFinalResultPayload);
      socket.off('submission:updated', applyFinalResultPayload);
      socket.off('submission:finished', applyFinalResultPayload);
    };
  }, [socket, activeSubId]);

  // Lightweight safety polling fallback while submission is still in-flight (1200ms, max 25s)
  // so fast verdicts never remain stuck on Pending even if a Socket event raced listener attachment
  const isFeedbackInFlight = Boolean(
    activeSubId && submissionFeedback && isInFlightJudgeStatus(submissionFeedback.status)
  );
  useEffect(() => {
    if (!activeSubId || !isFeedbackInFlight) return;
    let cancelled = false;
    const startedAt = Date.now();
    const subId = activeSubId;

    const pollOnce = async () => {
      if (cancelled || Date.now() - startedAt > 25_000) return;
      try {
        const res = await apiFetch(`${serverUrl}/api/submissions/${encodeURIComponent(subId)}`);
        if (!res.ok || cancelled) return;
        const data = await res.json().catch(() => null);
        if (!data || typeof data !== 'object' || cancelled) return;
        const status = String(data.status || data.verdict || '');
        if (!status) return;
        const parsedDetails = parseSubmissionDetails(data.details ?? data.testResults);
        const execTime =
          typeof data.executionTime === 'number'
            ? data.executionTime
            : typeof data.timeMs === 'number'
              ? data.timeMs
              : undefined;
        const memMb = formatMemoryUsedMb(data);

        setSubmissionFeedback((prev) => {
          if (!prev || prev.id !== subId) return prev;
          return {
            ...prev,
            status,
            phaseMessage: isInFlightJudgeStatus(status)
              ? normalizePhaseMessage(status, prev.currentTest, data.totalTests ?? prev.totalTests)
              : undefined,
            score: typeof data.score === 'number' ? data.score : prev.score,
            maxScore: typeof data.maxScore === 'number' ? data.maxScore : prev.maxScore,
            passedTests: typeof data.passedTests === 'number' ? data.passedTests : prev.passedTests,
            totalTests: typeof data.totalTests === 'number' ? data.totalTests : prev.totalTests,
            executionTime: execTime ?? prev.executionTime,
            memoryUsed: memMb ?? prev.memoryUsed,
            compileError:
              typeof data.compileError === 'string' && data.compileError
                ? data.compileError
                : prev.compileError,
            details: parsedDetails ?? prev.details,
          };
        });
      } catch {
        // ignore transient poll errors
      }
    };

    const timer = window.setInterval(() => {
      if (Date.now() - startedAt > 25_000) {
        window.clearInterval(timer);
        return;
      }
      void pollOnce();
    }, 1200);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeSubId, isFeedbackInFlight, serverUrl]);

  const filteredProblems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return problemsList;
    return problemsList.filter(
      (p) =>
        (p.code || '').toLowerCase().includes(q) ||
        (p.title || '').toLowerCase().includes(q) ||
        (p.difficulty || '').toLowerCase().includes(q)
    );
  }, [problemsList, searchQuery]);

  const effectiveStatementHtml = useMemo(() => {
    const rawHtml = detail?.statementHtml?.trim();
    if (!rawHtml) return '';
    return renderMathInHtml(rawHtml);
  }, [detail?.statementHtml]);

  const effectiveWebStatementHtml = useMemo(() => {
    const rawHtml = linkedWebProblem?.statementHtml?.trim();
    if (!rawHtml) return '';
    return renderMathInHtml(rawHtml);
  }, [linkedWebProblem?.statementHtml]);

  const isCppActive = Boolean(
    activeCppFile && activeCppFile.name.toLowerCase().endsWith('.cpp')
  );

  const applyImportedWebProblem = useCallback(
    (problem: ExternalWebProblem) => {
      onChangeLinkedProblem(null);
      onChangeLinkedWebProblem?.(problem);
      setSubmissionFeedback(null);
      setCfVerdict(null);
      setCfVerdictError(null);
      setWebImportError(null);
      setAntiBotNotice(null);
      setIsPicking(false);
      onNotify?.('ok', `Đã nạp bài ${problem.code} (${problem.platformLabel}) vào ChauCao IDE!`);
    },
    [onChangeLinkedProblem, onChangeLinkedWebProblem, onNotify]
  );

  const handleFetchWebProblem = useCallback(async () => {
    const trimmedUrl = webUrlInput.trim();
    if (!trimmedUrl) {
      setWebImportError('Vui lòng dán đường dẫn bài tập (https://...) từ OJ được hỗ trợ.');
      return;
    }

    setFetchingWebProblem(true);
    setWebImportError(null);
    setAntiBotNotice(null);

    try {
      const res = await apiFetch(`${serverUrl}/api/ide/import-web-problem`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmedUrl }),
      });
      const data = await res.json().catch(() => ({}));

      if (data?.blockedByAntiBot) {
        setAntiBotNotice({
          url: data.url || trimmedUrl,
          platformLabel: data.platformLabel || 'Web OJ',
          message:
            data.message ||
            'Trang này đang bật bảo vệ chống bot (Cloudflare). Hãy bấm vào extension Competitive Companion trên trình duyệt đang mở bài để gửi thẳng vào ChauCao IDE!',
        });
        return;
      }

      if (!res.ok || !data?.ok || !data?.problem) {
        setWebImportError(
          data?.message || data?.error || `Không thể tải đề bài từ đường dẫn này (HTTP ${res.status}).`
        );
        return;
      }

      applyImportedWebProblem(data.problem as ExternalWebProblem);
    } catch (err: any) {
      setWebImportError(err?.message || 'Không thể kết nối máy chủ để tải đề bài.');
    } finally {
      setFetchingWebProblem(false);
    }
  }, [webUrlInput, serverUrl, applyImportedWebProblem]);

  const handleImportCompanionJson = useCallback(async () => {
    const raw = companionJsonDraft.trim();
    if (!raw) {
      setWebImportError('Vui lòng dán nội dung JSON từ Competitive Companion.');
      return;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      setWebImportError('Nội dung JSON Competitive Companion không hợp lệ — vui lòng kiểm tra lại.');
      return;
    }

    setImportingCompanionJson(true);
    setWebImportError(null);
    setAntiBotNotice(null);

    try {
      const res = await apiFetch(`${serverUrl}/api/ide/import-web-problem`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ companionJson: parsedJson }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.problem) {
        setWebImportError(data?.message || data?.error || `Không thể nạp JSON Competitive Companion (HTTP ${res.status}).`);
        return;
      }
      setCompanionJsonDraft('');
      setShowCompanionPaste(false);
      applyImportedWebProblem(data.problem as ExternalWebProblem);
    } catch (err: any) {
      setWebImportError(err?.message || 'Không thể kết nối máy chủ để nạp JSON.');
    } finally {
      setImportingCompanionJson(false);
    }
  }, [companionJsonDraft, serverUrl, applyImportedWebProblem]);

  const handleToggleCompanion = useCallback(async () => {
    const bridge = getOjElectronBridge();
    if (!bridge?.startCompetitiveCompanion || !bridge?.stopCompetitiveCompanion) return;
    setTogglingCompanion(true);
    try {
      const res = companionStatus.listening
        ? await bridge.stopCompetitiveCompanion()
        : await bridge.startCompetitiveCompanion();
      if (res) {
        setCompanionStatus({
          listening: Boolean(res.listening),
          port: typeof res.port === 'number' ? res.port : null,
          receivedCount: typeof res.receivedCount === 'number' ? res.receivedCount : companionStatus.receivedCount,
        });
        try {
          localStorage.setItem('ccj_companion_enabled', res.listening ? '1' : '0');
        } catch {
          // ignore storage quota / private mode
        }
        if (!companionStatus.listening && res.listening) {
          onNotify?.('ok', `Competitive Companion đang lắng nghe trên 127.0.0.1:${res.port}`);
        } else if (companionStatus.listening && !res.listening) {
          onNotify?.('ok', 'Đã tắt cổng lắng nghe Competitive Companion.');
        } else if (res.error) {
          onNotify?.('err', res.error);
        }
      }
    } catch (err: any) {
      onNotify?.('err', err?.message || 'Không thể bật/tắt Competitive Companion.');
    } finally {
      setTogglingCompanion(false);
    }
  }, [companionStatus.listening, companionStatus.receivedCount, onNotify]);

  const handleSubmitExternalOj = useCallback(async () => {
    if (!linkedWebProblem || submittingExternal) return;
    if (!activeCppFile || !isCppActive) {
      onNotify?.('err', 'Hãy chọn một tệp .cpp đang mở để sao chép và nộp.');
      return;
    }
    if (!activeCppFile.content.trim()) {
      onNotify?.('err', `Tệp ${activeCppFile.name} đang trống — vui lòng viết code trước khi nộp.`);
      return;
    }

    const safeSubmitUrl = getSafeHttpsUrl(linkedWebProblem.submitUrl) || getSafeHttpsUrl(linkedWebProblem.url);
    if (!safeSubmitUrl) {
      onNotify?.('err', 'Đường dẫn nộp bài không hợp lệ (chỉ hỗ trợ https://).');
      return;
    }

    setSubmittingExternal(true);
    try {
      const bridge = getOjElectronBridge();
      if (bridge?.openExternalOjSubmit) {
        const res = await bridge.openExternalOjSubmit({
          submitUrl: safeSubmitUrl,
          code: activeCppFile.content,
        });
        if (res && res.success === false) {
          onNotify?.('err', res.error || 'Không thể mở cửa sổ nộp bài.');
          return;
        }
        onNotify?.(
          'ok',
          `Đã chép ${activeCppFile.name} vào clipboard và mở cửa sổ nộp bài ${linkedWebProblem.platformLabel}!`
        );
      } else {
        try {
          await navigator.clipboard.writeText(activeCppFile.content);
        } catch {
          // Clipboard may require direct gesture in restricted browsers; still open submit page
        }
        window.open(safeSubmitUrl, '_blank', 'noopener,noreferrer');
        onNotify?.(
          'ok',
          `Đã sao chép ${activeCppFile.name} và mở trang nộp ${linkedWebProblem.platformLabel} trong tab mới!`
        );
      }
    } catch (err: any) {
      onNotify?.('err', err?.message || 'Không thể mở trang nộp bài.');
    } finally {
      setSubmittingExternal(false);
    }
  }, [linkedWebProblem, submittingExternal, activeCppFile, isCppActive, onNotify]);

  const handleCheckCfVerdict = useCallback(async () => {
    if (!linkedWebProblem?.cfMeta || checkingCfVerdict) return;
    const handle = cfHandle.trim();
    if (!handle) {
      setCfVerdictError('Nhập Handle Codeforces trước khi kiểm tra kết quả.');
      return;
    }
    try {
      window.localStorage.setItem(CF_HANDLE_STORAGE_KEY, handle);
    } catch {
      // ignore storage errors
    }

    setCheckingCfVerdict(true);
    setCfVerdictError(null);
    try {
      const qs = new URLSearchParams({
        handle,
        contestId: linkedWebProblem.cfMeta.contestId,
        index: linkedWebProblem.cfMeta.index,
      });
      const res = await apiFetch(`${serverUrl}/api/ide/cf-status?${qs.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data?.ok === false) {
        setCfVerdict(null);
        setCfVerdictError(data?.message || data?.error || `Không kiểm tra được kết quả CF (HTTP ${res.status}).`);
        return;
      }
      setCfVerdict({
        found: Boolean(data.found),
        verdict: data.verdict,
        passedTestCount: typeof data.passedTestCount === 'number' ? data.passedTestCount : undefined,
        timeConsumedMillis: typeof data.timeConsumedMillis === 'number' ? data.timeConsumedMillis : undefined,
        memoryConsumedBytes: typeof data.memoryConsumedBytes === 'number' ? data.memoryConsumedBytes : undefined,
        programmingLanguage: data.programmingLanguage,
        message: data.message,
      });
    } catch (err: any) {
      setCfVerdict(null);
      setCfVerdictError(err?.message || 'Không thể kết nối máy chủ kiểm tra Codeforces.');
    } finally {
      setCheckingCfVerdict(false);
    }
  }, [linkedWebProblem, checkingCfVerdict, cfHandle, serverUrl]);

  const handleLoadAllSamplesClick = useCallback(
    (sampleList: Array<{ input: string; output: string }>, baseName?: string) => {
      if (!sampleList.length) return;
      if (onLoadAllSamples) {
        onLoadAllSamples(sampleList, baseName);
        onNotify?.('ok', `Đã nạp ${sampleList.length} test mẫu vào ChauCao IDE!`);
        return;
      }
      if (onCreateSampleTestPair) {
        sampleList.forEach((s, i) => {
          onCreateSampleTestPair(`sample${i + 1}`, s.input || '', s.output || '');
        });
        onNotify?.('ok', `Đã lưu ${sampleList.length} cặp tệp test mẫu (.inp/.out)!`);
      }
    },
    [onLoadAllSamples, onCreateSampleTestPair, onNotify]
  );

  const handleCopySampleText = useCallback(async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSampleKey(key);
      window.setTimeout(() => {
        setCopiedSampleKey((prev) => (prev === key ? null : prev));
      }, 1400);
    } catch {
      onNotify?.('err', 'Không thể sao chép vào clipboard.');
    }
  }, [onNotify]);

  const handleSubmitLinked = useCallback(async () => {
    if (isSubmitting || !linkedProblemId) return;
    if (!activeCppFile || !isCppActive) {
      onNotify?.('err', 'Hãy chọn một tệp .cpp đang mở để nộp lên bài tập này.');
      return;
    }
    const liveCode = getLatestCppContent?.() ?? activeCppFile.content;
    if (!liveCode.trim()) {
      onNotify?.('err', `Tệp ${activeCppFile.name} đang trống — vui lòng viết code trước khi nộp.`);
      return;
    }

    setIsSubmitting(true);
    setActiveSubId(null);
    activeSubIdRef.current = null;
    setSubmissionFeedback({
      id: 'pending',
      status: 'COMPILING',
      phaseMessage: 'Đang gửi bài & biên dịch mã nguồn C++...',
    });

    try {
      const res = await apiFetch(`${serverUrl}/api/submissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemId: linkedProblemId,
          code: liveCode,
          language: 'cpp',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.error || data?.message || `Lỗi nộp bài (${res.status})`;
        setSubmissionFeedback({ id: 'error', status: 'ERROR', message: msg });
        onNotify?.('err', msg);
        return;
      }

      const subId = String(data.id || '');
      activeSubIdRef.current = subId || null;
      setActiveSubId(subId || null);
      const initialStatus = String(data.status || data.verdict || 'Pending');
      const parsedDetails = parseSubmissionDetails(data.details ?? data.testResults);
      const execTime =
        typeof data.executionTime === 'number'
          ? data.executionTime
          : typeof data.timeMs === 'number'
            ? data.timeMs
            : undefined;
      const memMb = formatMemoryUsedMb(data);

      setSubmissionFeedback({
        id: subId || 'pending',
        status: initialStatus,
        phaseMessage: isInFlightJudgeStatus(initialStatus)
          ? normalizePhaseMessage(initialStatus, undefined, data.totalTests)
          : undefined,
        score: typeof data.score === 'number' ? data.score : undefined,
        maxScore: typeof data.maxScore === 'number' ? data.maxScore : undefined,
        passedTests: typeof data.passedTests === 'number' ? data.passedTests : undefined,
        totalTests: typeof data.totalTests === 'number' ? data.totalTests : undefined,
        executionTime: execTime,
        memoryUsed: memMb,
        compileError: typeof data.compileError === 'string' ? data.compileError : undefined,
        details: parsedDetails,
      });
      onNotify?.('ok', `Đã nộp ${activeCppFile.name} cho bài ${detail?.code || linkedProblemId}!`);
    } catch (err: any) {
      const msg = 'Không thể kết nối máy chủ nộp bài: ' + (err?.message || String(err));
      setSubmissionFeedback({ id: 'error', status: 'ERROR', message: msg });
      onNotify?.('err', msg);
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting, linkedProblemId, activeCppFile, isCppActive, getLatestCppContent, serverUrl, detail?.code, onNotify]);

  if (!isOpen) return null;

  const isDocked = renderMode === 'docked';
  const isShowingWebProblem = Boolean(!isPicking && !linkedProblemId && linkedWebProblem);
  const isShowingInternalProblem = Boolean(!isPicking && linkedProblemId && detail);
  const hasAnyLinkedProblem = Boolean(linkedProblemId || linkedWebProblem);
  const samples = Array.isArray(detail?.samples) ? detail.samples : [];
  const webSamples = Array.isArray(linkedWebProblem?.samples) ? linkedWebProblem.samples : [];
  const plainStatementText = (detail?.statement || detail?.description || '').trim();
  const webPlainText = (linkedWebProblem?.description || '').trim();
  const hasOriginalDoc = Boolean(detail?.pdfUrl || detail?.statementPdf);
  const hasFileIo = Boolean(detail?.inputFile?.trim() || detail?.outputFile?.trim());
  const webHasFileIo = Boolean(linkedWebProblem?.inputFile?.trim() || linkedWebProblem?.outputFile?.trim());
  const webSafeOriginalUrl = getSafeHttpsUrl(linkedWebProblem?.url);
  const resolvedTestCount =
    typeof detail?.testCount === 'number' && detail.testCount > 0 ? detail.testCount : null;

  const innerContent = (
    <>
      {/* Compact Top Bar */}
      <div
        className="ide-problem-link-header cc-problem-sheet-topbar"
        style={{
          background: 'var(--bg-surface-elevated)',
          borderBottom: '1px solid var(--border-subtle)',
          color: 'var(--text-main)',
        }}
      >
        <div className="ide-problem-link-title-wrap">
          {isShowingWebProblem ? (
            <Globe size={15} style={{ color: 'var(--primary)', flexShrink: 0 }} />
          ) : (
            <BookOpen size={15} style={{ color: 'var(--primary)', flexShrink: 0 }} />
          )}
          <div style={{ minWidth: 0 }}>
            <h3 className="ide-problem-link-title" style={{ color: 'var(--text-main)' }}>
              {isShowingWebProblem && linkedWebProblem
                ? `${linkedWebProblem.code} · ${linkedWebProblem.title}`
                : isShowingInternalProblem && detail
                ? `${detail.code} · ${detail.title}`
                : isDocked
                ? 'Chọn bài tập để gắn'
                : 'Liên kết Bài Tập'}
            </h3>
            <div className="ide-problem-link-sub" style={{ color: 'var(--text-secondary)' }}>
              {isShowingWebProblem && linkedWebProblem
                ? `${linkedWebProblem.platformLabel}${linkedWebProblem.group ? ` · ${linkedWebProblem.group}` : ' · Bài từ Web OJ'}`
                : isShowingInternalProblem && detail
                ? 'Đề bài chuẩn · Đọc trực tiếp bên cạnh trình soạn thảo'
                : 'Chọn bài từ Kho bài trường hoặc dán link từ Web OJ'}
            </div>
          </div>
        </div>

        <div className="ide-problem-link-head-actions">
          {(isShowingInternalProblem || isShowingWebProblem) && (
            <div
              className="cc-problem-sheet-font-ctrl"
              role="group"
              aria-label="Cỡ chữ đọc đề"
            >
              <button
                type="button"
                data-testid="btn-problem-font-dec"
                className="cc-problem-sheet-font-btn"
                disabled={readingFontSize <= MIN_FONT_SIZE}
                title="Giảm cỡ chữ đọc đề"
                onClick={() => setReadingFontSize((s) => Math.max(MIN_FONT_SIZE, s - 1))}
              >
                A-
              </button>
              <button
                type="button"
                data-testid="btn-problem-font-inc"
                className="cc-problem-sheet-font-btn"
                disabled={readingFontSize >= MAX_FONT_SIZE}
                title="Tăng cỡ chữ đọc đề"
                onClick={() => setReadingFontSize((s) => Math.min(MAX_FONT_SIZE, s + 1))}
              >
                A+
              </button>
            </div>
          )}

          {hasAnyLinkedProblem && !isPicking && (
            <>
              <button
                type="button"
                data-testid="btn-drawer-change-problem"
                className="ide-tool-btn"
                onClick={() => {
                  setPickerSourceTab(linkedWebProblem && !linkedProblemId ? 'web' : 'internal');
                  setIsPicking(true);
                }}
              >
                <ArrowLeftRight size={12} />
                <span>Đổi bài</span>
              </button>
              <button
                type="button"
                data-testid="btn-drawer-unlink-problem"
                className="ide-tool-btn"
                title="Bỏ gắn bài tập"
                onClick={() => {
                  onChangeLinkedProblem(null);
                  onChangeLinkedWebProblem?.(null);
                  activeSubIdRef.current = null;
                  setActiveSubId(null);
                  setSubmissionFeedback(null);
                  setCfVerdict(null);
                  setCfVerdictError(null);
                  setIsPicking(true);
                }}
              >
                <Link2Off size={12} />
                <span>Bỏ gắn</span>
              </button>
            </>
          )}
          <button
            type="button"
            data-testid="btn-drawer-close-problem"
            className="ide-quickfile-close"
            aria-label="Đóng ngăn bài tập"
            onClick={onClose}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div
        className="ide-problem-link-body cc-problem-sheet-scroll"
        style={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          background: 'var(--bg-surface)',
          color: 'var(--text-main)',
        }}
      >
        {isPicking ? (
          <div className="ide-problem-link-picker">
            {/* 2-Tab Source Switcher: Kho bài trường vs Bài từ Web OJ */}
            <div className="cc-web-oj-source-tabs" role="tablist" aria-label="Nguồn bài tập">
              <button
                type="button"
                role="tab"
                aria-selected={pickerSourceTab === 'internal'}
                data-testid="tab-problem-source-internal"
                className={`cc-web-oj-source-tab ${pickerSourceTab === 'internal' ? 'is-active' : ''}`}
                onClick={() => setPickerSourceTab('internal')}
              >
                <BookOpen size={13} />
                <span>Kho bài trường</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pickerSourceTab === 'web'}
                data-testid="tab-problem-source-web"
                className={`cc-web-oj-source-tab ${pickerSourceTab === 'web' ? 'is-active' : ''}`}
                onClick={() => setPickerSourceTab('web')}
              >
                <Globe size={13} />
                <span>Bài từ Web OJ</span>
              </button>
            </div>

            {pickerSourceTab === 'internal' ? (
              <>
                <div
                  className="ide-quickopen-search-bar"
                  style={{
                    borderRadius: '9px',
                    border: '1px solid var(--border-medium)',
                    background: 'var(--bg-code, var(--bg-surface-elevated))',
                  }}
                >
                  <Search size={14} className="ide-quickopen-search-icon" />
                  <input
                    type="text"
                    data-testid="drawer-problem-search"
                    className="ide-quickopen-input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm theo mã bài (SUMAB) hoặc tên bài..."
                    autoFocus={!isDocked}
                  />
                </div>

                {loadingList ? (
                  <div className="ide-problem-link-loading">
                    <Loader2 size={16} className="animate-spin" />
                    <span>Đang tải danh sách bài tập...</span>
                  </div>
                ) : filteredProblems.length === 0 ? (
                  <div className="ide-quickopen-empty">Không tìm thấy bài tập nào phù hợp.</div>
                ) : (
                  <div className="ide-problem-link-list">
                    {filteredProblems.map((p) => {
                      const solved = Boolean(p.solved || p.isSolved);
                      const isCurrent = p.id === linkedProblemId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          data-testid={`drawer-problem-item-${p.code}`}
                          className={`ide-problem-link-item ${isCurrent ? 'is-active' : ''}`}
                          onClick={() => {
                            onChangeLinkedWebProblem?.(null);
                            onChangeLinkedProblem(p.id);
                            activeSubIdRef.current = null;
                            setActiveSubId(null);
                            setSubmissionFeedback(null);
                            setCfVerdict(null);
                            setIsPicking(false);
                          }}
                        >
                          <div className="ide-problem-link-item-main">
                            <span className="ide-problem-link-code">{p.code}</span>
                            <span className="ide-problem-link-name">{p.title}</span>
                          </div>
                          <div className="ide-problem-link-item-meta">
                            {p.difficulty && (
                              <span className="ide-batch-muted-pill">{p.difficulty}</span>
                            )}
                            {typeof p.points === 'number' && (
                              <span className="ide-batch-muted-pill">{p.points}đ</span>
                            )}
                            {solved && (
                              <span className="ide-batch-verdict-pill v-ac">
                                <CheckCircle2 size={11} /> AC
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div className="cc-web-oj-import-wrap">
                {/* 1. Direct URL Import Form */}
                <div className="cc-web-oj-card">
                  <div className="cc-web-oj-card-title">
                    <Globe size={13} />
                    <span>Nhập đề trực tiếp từ đường dẫn OJ</span>
                  </div>

                  <div className="cc-web-oj-url-row">
                    <input
                      type="url"
                      data-testid="input-web-problem-url"
                      className="cc-web-oj-url-input"
                      value={webUrlInput}
                      onChange={(e) => {
                        setWebUrlInput(e.target.value);
                        if (webImportError) setWebImportError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleFetchWebProblem();
                        }
                      }}
                      placeholder="Dán link VNOJ, LQDOJ, AtCoder, CSES, Codeforces..."
                      disabled={fetchingWebProblem}
                    />
                    <button
                      type="button"
                      data-testid="btn-fetch-web-problem"
                      className="cc-web-oj-fetch-btn"
                      disabled={fetchingWebProblem || !webUrlInput.trim()}
                      onClick={() => void handleFetchWebProblem()}
                    >
                      {fetchingWebProblem ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Download size={13} />
                      )}
                      <span>{fetchingWebProblem ? 'Đang tải...' : 'Tải đề'}</span>
                    </button>
                  </div>

                  <div className="cc-web-oj-hint-pills" aria-label="Các trang OJ hỗ trợ">
                    {SUPPORTED_OJ_HINTS.map((oj) => (
                      <span key={oj} className="cc-web-oj-hint-pill">
                        {oj}
                      </span>
                    ))}
                  </div>

                  {/* Cloudflare / Anti-bot calm notice */}
                  {antiBotNotice && (
                    <div className="cc-web-oj-antibot-notice" data-testid="web-oj-antibot-notice">
                      <div className="cc-web-oj-antibot-head">
                        <AlertTriangle size={14} />
                        <span>{antiBotNotice.platformLabel} đang bật bảo vệ Cloudflare</span>
                      </div>
                      <p className="cc-web-oj-antibot-text">{antiBotNotice.message}</p>
                      <div className="cc-web-oj-antibot-actions">
                        {getSafeHttpsUrl(antiBotNotice.url) && (
                          <button
                            type="button"
                            className="ide-tool-btn"
                            onClick={() => {
                              const safe = getSafeHttpsUrl(antiBotNotice.url);
                              if (safe) window.open(safe, '_blank', 'noopener,noreferrer');
                            }}
                          >
                            <ExternalLink size={11} />
                            <span>Mở đề trên trình duyệt</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="ide-tool-btn"
                          onClick={() => setShowCompanionPaste(true)}
                        >
                          <FileCode2 size={11} />
                          <span>Dán JSON Companion</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {webImportError && (
                    <div className="ide-batch-error-banner">{webImportError}</div>
                  )}
                </div>

                {/* 2. Competitive Companion Live Listener & Manual JSON Import Card */}
                <div className="cc-web-oj-card" data-testid="companion-status-card">
                  <div className="cc-web-oj-companion-head">
                    <div className="cc-web-oj-card-title">
                      <Radio size={13} />
                      <span>Competitive Companion</span>
                    </div>

                    {hasDesktopCompanion && (
                      <div className="cc-web-oj-companion-ctrl">
                        <span
                          className={`cc-web-oj-status-pill ${
                            companionStatus.listening ? 'is-online' : 'is-offline'
                          }`}
                        >
                          <span className="cc-web-oj-status-dot" />
                          <span>
                            {companionStatus.listening && companionStatus.port
                              ? `Đang lắng nghe 127.0.0.1:${companionStatus.port}`
                              : 'Đã tắt'}
                          </span>
                        </span>
                        <button
                          type="button"
                          data-testid="btn-toggle-companion"
                          className="ide-tool-btn"
                          disabled={togglingCompanion}
                          onClick={() => void handleToggleCompanion()}
                        >
                          {togglingCompanion ? (
                            <Loader2 size={11} className="animate-spin" />
                          ) : null}
                          <span>{companionStatus.listening ? 'Tắt' : 'Bật'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="cc-web-oj-companion-desc">
                    {hasDesktopCompanion
                      ? 'Mở bài tập trên Chrome/Edge rồi bấm 1 cái vào tiện ích Competitive Companion để tự động nạp đề & toàn bộ test mẫu vào ChauCao IDE.'
                      : 'Dán JSON từ tiện ích Competitive Companion để nạp nhanh bất kỳ bài tập nào (kể cả trang có Cloudflare) cùng đầy đủ test mẫu.'}
                  </p>

                  <button
                    type="button"
                    className="cc-web-oj-collapse-btn"
                    onClick={() => setShowCompanionPaste((v) => !v)}
                    aria-expanded={showCompanionPaste}
                  >
                    {showCompanionPaste ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    <span>Dán JSON Competitive Companion</span>
                  </button>

                  {showCompanionPaste && (
                    <div className="cc-web-oj-json-box">
                      <textarea
                        data-testid="input-companion-json"
                        className="cc-web-oj-json-textarea"
                        rows={5}
                        spellCheck={false}
                        value={companionJsonDraft}
                        onChange={(e) => setCompanionJsonDraft(e.target.value)}
                        placeholder='{"name": "A. Watermelon", "group": "Codeforces", "url": "https://codeforces.com/problemset/problem/4/A", "timeLimit": 1000, "memoryLimit": 64, "tests": [{"input": "8\n", "output": "YES\n"}]}'
                      />
                      <div className="cc-web-oj-json-actions">
                        <button
                          type="button"
                          data-testid="btn-import-companion-json"
                          className="cc-web-oj-fetch-btn"
                          disabled={importingCompanionJson || !companionJsonDraft.trim()}
                          onClick={() => void handleImportCompanionJson()}
                        >
                          {importingCompanionJson ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <Download size={13} />
                          )}
                          <span>{importingCompanionJson ? 'Đang nạp...' : 'Nạp JSON'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : isShowingWebProblem && linkedWebProblem ? (
          <article
            className="cc-problem-sheet"
            data-testid="problem-exam-sheet"
            style={{ fontSize: `${readingFontSize}px` }}
          >
            {/* 1. Authentic Exam Paper Header & Spec Grid for External Web OJ */}
            <header className="cc-problem-sheet-header">
              <div className="cc-problem-sheet-badges">
                <span className={`cc-web-oj-platform-badge is-${linkedWebProblem.platform}`}>
                  {linkedWebProblem.platformLabel}
                </span>
                <span className="cc-problem-sheet-code">{linkedWebProblem.code}</span>
                {webSafeOriginalUrl && (
                  <a
                    href={webSafeOriginalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cc-web-oj-origin-link"
                    title="Mở trang đề bài gốc trên trình duyệt"
                  >
                    <ExternalLink size={11} />
                    <span>Trang gốc</span>
                  </a>
                )}
              </div>

              <h2 className="cc-problem-sheet-title">{linkedWebProblem.title}</h2>
              {linkedWebProblem.group && (
                <div className="cc-web-oj-group-sub">{linkedWebProblem.group}</div>
              )}

              <div className="cc-problem-sheet-specs" data-testid="problem-spec-grid">
                <div className="cc-problem-sheet-spec-cell">
                  <span className="cc-problem-sheet-spec-label">
                    <Clock size={11} /> Thời gian
                  </span>
                  <span className="cc-problem-sheet-spec-val">
                    {formatTimeLimit(linkedWebProblem.timeLimit)}
                  </span>
                </div>

                <div className="cc-problem-sheet-spec-cell">
                  <span className="cc-problem-sheet-spec-label">
                    <Cpu size={11} /> Bộ nhớ
                  </span>
                  <span className="cc-problem-sheet-spec-val">
                    {linkedWebProblem.memoryLimit || 256} MB
                  </span>
                </div>

                <div className="cc-problem-sheet-spec-cell">
                  <span className="cc-problem-sheet-spec-label">
                    {webHasFileIo ? <FileCode2 size={11} /> : <Terminal size={11} />}{' '}
                    {webHasFileIo ? 'Vào / Ra (File)' : 'Vào / Ra'}
                  </span>
                  {webHasFileIo ? (
                    <span
                      className="cc-problem-sheet-io-badge is-file"
                      data-testid="problem-io-badge"
                      title={`File I/O: ${linkedWebProblem.inputFile || 'input.inp'} → ${linkedWebProblem.outputFile || 'output.out'}`}
                    >
                      {linkedWebProblem.inputFile || 'input.inp'} → {linkedWebProblem.outputFile || 'output.out'}
                    </span>
                  ) : (
                    <span
                      className="cc-problem-sheet-io-badge is-stdio"
                      data-testid="problem-io-badge"
                      title="Standard I/O: stdin / stdout (cin / cout)"
                    >
                      stdin / stdout
                    </span>
                  )}
                </div>

                <div className="cc-problem-sheet-spec-cell">
                  <span className="cc-problem-sheet-spec-label">
                    <FlaskConical size={11} /> Test mẫu
                  </span>
                  <span className="cc-problem-sheet-spec-val">{webSamples.length} ví dụ</span>
                </div>
              </div>
            </header>

            <div className="cc-problem-sheet-sections">
              {/* Statement Body */}
              {effectiveWebStatementHtml || webPlainText ? (
                <section className="cc-problem-sheet-section">
                  <div className="cc-problem-sheet-section-title">Đề bài</div>
                  {effectiveWebStatementHtml ? (
                    <div
                      className="problem-statement-html cc-problem-sheet-prose"
                      style={{ fontSize: 'inherit', lineHeight: 1.75 }}
                      dangerouslySetInnerHTML={{ __html: effectiveWebStatementHtml }}
                    />
                  ) : (
                    <div className="cc-problem-sheet-prose">
                      <MathText
                        content={webPlainText}
                        style={{ fontSize: 'inherit', lineHeight: 1.75 }}
                      />
                    </div>
                  )}
                </section>
              ) : (
                <div className="cc-web-oj-meta-only-note">
                  <span>
                    Bài tập được nạp từ <strong>{linkedWebProblem.platformLabel}</strong> kèm thông số giới hạn &amp; test mẫu.
                  </span>
                  {webSafeOriginalUrl && (
                    <a
                      href={webSafeOriginalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cc-web-oj-origin-link"
                    >
                      <ExternalLink size={11} />
                      <span>Đọc nội dung đầy đủ trên {linkedWebProblem.platformLabel}</span>
                    </a>
                  )}
                </div>
              )}

              {linkedWebProblem.inputDescription && linkedWebProblem.inputDescription.trim() && (
                <section className="cc-problem-sheet-card" data-testid="problem-section-input">
                  <div className="cc-problem-sheet-card-title">Dữ liệu vào (Input)</div>
                  <MathText
                    content={linkedWebProblem.inputDescription}
                    style={{ fontSize: 'inherit', lineHeight: 1.7 }}
                  />
                </section>
              )}

              {linkedWebProblem.outputDescription && linkedWebProblem.outputDescription.trim() && (
                <section className="cc-problem-sheet-card" data-testid="problem-section-output">
                  <div className="cc-problem-sheet-card-title">Dữ liệu ra (Output)</div>
                  <MathText
                    content={linkedWebProblem.outputDescription}
                    style={{ fontSize: 'inherit', lineHeight: 1.7 }}
                  />
                </section>
              )}

              {linkedWebProblem.constraints && linkedWebProblem.constraints.trim() && (
                <section
                  className="cc-problem-sheet-card is-constraints"
                  data-testid="problem-section-constraints"
                >
                  <div className="cc-problem-sheet-card-title">Giới hạn &amp; Ràng buộc</div>
                  <MathText
                    content={linkedWebProblem.constraints}
                    style={{ fontSize: 'inherit', lineHeight: 1.7 }}
                  />
                </section>
              )}

              {/* Samples Table + Load All Samples CTA */}
              {webSamples.length > 0 && (
                <section className="cc-problem-sheet-samples" data-testid="problem-samples-section">
                  <div className="cc-web-oj-samples-head">
                    <div className="cc-problem-sheet-section-title">
                      Ví dụ minh họa ({webSamples.length})
                    </div>
                    {(onLoadAllSamples || onCreateSampleTestPair) && (
                      <button
                        type="button"
                        data-testid="btn-load-all-samples"
                        className="cc-web-oj-load-all-btn"
                        onClick={() => handleLoadAllSamplesClick(webSamples, linkedWebProblem.code)}
                      >
                        <FilePlus2 size={12} />
                        <span>Nạp tất cả test mẫu</span>
                      </button>
                    )}
                  </div>

                  {webSamples.map((sample, idx) => {
                    const inKey = `web-in-${idx}`;
                    const outKey = `web-out-${idx}`;
                    return (
                      <div key={idx} className="cc-problem-sample-block">
                        <div className="cc-problem-sample-bar">
                          <span className="cc-problem-sample-label">Ví dụ #{idx + 1}</span>
                          <div className="cc-problem-sample-actions">
                            {onLoadSampleToStdin && (
                              <button
                                type="button"
                                data-testid={`btn-sample-load-stdin-${idx}`}
                                className="ide-tool-btn"
                                onClick={() => {
                                  onLoadSampleToStdin(sample.input || '');
                                  onNotify?.('ok', `Đã nạp Input ví dụ #${idx + 1} vào khung Chạy Thử`);
                                }}
                              >
                                <Download size={11} />
                                <span>Nạp vào Input</span>
                              </button>
                            )}
                            {onCreateSampleTestPair && (
                              <button
                                type="button"
                                data-testid={`btn-sample-save-pair-${idx}`}
                                className="ide-tool-btn"
                                onClick={() => {
                                  onCreateSampleTestPair(
                                    `sample${idx + 1}`,
                                    sample.input || '',
                                    sample.output || ''
                                  );
                                  onNotify?.('ok', `Đã lưu sample${idx + 1}.inp & sample${idx + 1}.out`);
                                }}
                              >
                                <FilePlus2 size={11} />
                                <span>Lưu .inp/.out</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <table className="cc-problem-sample-table">
                          <thead>
                            <tr>
                              <th>
                                <div className="cc-problem-sample-th">
                                  <span>{linkedWebProblem.inputFile || 'Input'}</span>
                                  <button
                                    type="button"
                                    data-testid={`btn-copy-sample-in-${idx}`}
                                    className="cc-problem-sample-copy"
                                    title="Sao chép Input"
                                    onClick={() => void handleCopySampleText(inKey, sample.input || '')}
                                  >
                                    {copiedSampleKey === inKey ? (
                                      <>
                                        <Check size={11} />
                                        <span>Đã chép</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy size={11} />
                                        <span>Chép</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </th>
                              <th>
                                <div className="cc-problem-sample-th">
                                  <span>{linkedWebProblem.outputFile || 'Output'}</span>
                                  <button
                                    type="button"
                                    data-testid={`btn-copy-sample-out-${idx}`}
                                    className="cc-problem-sample-copy"
                                    title="Sao chép Output"
                                    onClick={() => void handleCopySampleText(outKey, sample.output || '')}
                                  >
                                    {copiedSampleKey === outKey ? (
                                      <>
                                        <Check size={11} />
                                        <span>Đã chép</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy size={11} />
                                        <span>Chép</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            <tr>
                              <td>
                                <pre className="cc-problem-sample-pre">{sample.input || ''}</pre>
                              </td>
                              <td>
                                <pre className="cc-problem-sample-pre">{sample.output || ''}</pre>
                              </td>
                            </tr>
                          </tbody>
                        </table>

                        {sample.explanation && sample.explanation.trim() && (
                          <div
                            className="cc-problem-sample-explain"
                            data-testid={`problem-sample-explain-${idx}`}
                          >
                            <div className="cc-problem-sample-explain-label">Giải thích:</div>
                            <MathText
                              content={sample.explanation}
                              style={{ fontSize: '0.92em', lineHeight: 1.65 }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </section>
              )}
            </div>
          </article>
        ) : loadingDetail ? (
          <div className="ide-problem-link-loading">
            <Loader2 size={18} className="animate-spin" />
            <span>Đang tải đề bài...</span>
          </div>
        ) : detailError ? (
          <div className="ide-batch-error-banner">{detailError}</div>
        ) : detail ? (
          <article
            className="cc-problem-sheet"
            data-testid="problem-exam-sheet"
            style={{ fontSize: `${readingFontSize}px` }}
          >
            {/* 1. Real Exam Paper Header & Spec Grid */}
            <header className="cc-problem-sheet-header">
              <div className="cc-problem-sheet-badges">
                <span className="cc-problem-sheet-code">{detail.code}</span>
                {detail.difficulty && (
                  <span className="cc-problem-sheet-pill">{detail.difficulty}</span>
                )}
                {typeof detail.points === 'number' && detail.points > 0 && (
                  <span className="cc-problem-sheet-pill is-points">
                    <Award size={11} />
                    <span>{detail.points} điểm</span>
                  </span>
                )}
              </div>

              <h2 className="cc-problem-sheet-title">{detail.title}</h2>

              <div className="cc-problem-sheet-specs" data-testid="problem-spec-grid">
                <div className="cc-problem-sheet-spec-cell">
                  <span className="cc-problem-sheet-spec-label">
                    <Clock size={11} /> Thời gian
                  </span>
                  <span className="cc-problem-sheet-spec-val">{formatTimeLimit(detail.timeLimit)}</span>
                </div>

                <div className="cc-problem-sheet-spec-cell">
                  <span className="cc-problem-sheet-spec-label">
                    <Cpu size={11} /> Bộ nhớ
                  </span>
                  <span className="cc-problem-sheet-spec-val">{detail.memoryLimit || 256} MB</span>
                </div>

                <div className="cc-problem-sheet-spec-cell">
                  <span className="cc-problem-sheet-spec-label">
                    {hasFileIo ? <FileCode2 size={11} /> : <Terminal size={11} />}{' '}
                    {hasFileIo ? 'Vào / Ra (File)' : 'Vào / Ra'}
                  </span>
                  {hasFileIo ? (
                    <span
                      className="cc-problem-sheet-io-badge is-file"
                      data-testid="problem-io-badge"
                      title={`File I/O: ${detail.inputFile || 'input.inp'} → ${detail.outputFile || 'output.out'}`}
                    >
                      {detail.inputFile || 'input.inp'} → {detail.outputFile || 'output.out'}
                    </span>
                  ) : (
                    <span
                      className="cc-problem-sheet-io-badge is-stdio"
                      data-testid="problem-io-badge"
                      title="Standard I/O: stdin / stdout (cin / cout)"
                    >
                      stdin / stdout
                    </span>
                  )}
                </div>

                {resolvedTestCount !== null && (
                  <div className="cc-problem-sheet-spec-cell">
                    <span className="cc-problem-sheet-spec-label">
                      <FlaskConical size={11} /> Bộ test
                    </span>
                    <span className="cc-problem-sheet-spec-val">{resolvedTestCount} test</span>
                  </div>
                )}
              </div>
            </header>

            {/* 2. Original PDF/DOCX vs Parsed Exam Switcher */}
            {hasOriginalDoc && (
              <div className="cc-problem-sheet-doc-tabs" role="tablist" aria-label="Chế độ xem đề bài">
                <button
                  type="button"
                  role="tab"
                  aria-selected={statementTab === 'original'}
                  data-testid="btn-problem-tab-original"
                  className={`cc-problem-sheet-doc-tab ${statementTab === 'original' ? 'is-active' : ''}`}
                  onClick={() => setStatementTab('original')}
                >
                  <FileText size={13} />
                  <span>Đề gốc (PDF/DOCX)</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={statementTab === 'parsed'}
                  data-testid="btn-problem-tab-parsed"
                  className={`cc-problem-sheet-doc-tab ${statementTab === 'parsed' ? 'is-active' : ''}`}
                  onClick={() => setStatementTab('parsed')}
                >
                  <BookOpen size={13} />
                  <span>Bản đọc đề</span>
                </button>
              </div>
            )}

            {hasOriginalDoc && statementTab === 'original' ? (
              <div className="cc-problem-sheet-original-wrap" data-testid="problem-original-doc-viewer">
                <StatementViewer
                  url={detail.pdfUrl}
                  fileName={detail.pdfFileName}
                  statementPdf={detail.statementPdf}
                  serverUrl={serverUrl}
                  fallbackHtml={effectiveStatementHtml}
                  height="520px"
                />
              </div>
            ) : (
              <div className="cc-problem-sheet-sections">
                {/* 3. Main Problem Statement */}
                {(effectiveStatementHtml || plainStatementText) && (
                  <section className="cc-problem-sheet-section">
                    <div className="cc-problem-sheet-section-title">Đề bài</div>
                    {effectiveStatementHtml ? (
                      <div
                        className="problem-statement-html cc-problem-sheet-prose"
                        style={{ fontSize: 'inherit', lineHeight: 1.75 }}
                        dangerouslySetInnerHTML={{ __html: effectiveStatementHtml }}
                      />
                    ) : (
                      <div className="cc-problem-sheet-prose">
                        <MathText
                          content={plainStatementText}
                          style={{ fontSize: 'inherit', lineHeight: 1.75 }}
                        />
                      </div>
                    )}
                  </section>
                )}

                {/* 4. Input Description */}
                {detail.inputDescription && detail.inputDescription.trim() && (
                  <section className="cc-problem-sheet-card" data-testid="problem-section-input">
                    <div className="cc-problem-sheet-card-title">Dữ liệu vào (Input)</div>
                    <MathText
                      content={detail.inputDescription}
                      style={{ fontSize: 'inherit', lineHeight: 1.7 }}
                    />
                  </section>
                )}

                {/* 5. Output Description */}
                {detail.outputDescription && detail.outputDescription.trim() && (
                  <section className="cc-problem-sheet-card" data-testid="problem-section-output">
                    <div className="cc-problem-sheet-card-title">Dữ liệu ra (Output)</div>
                    <MathText
                      content={detail.outputDescription}
                      style={{ fontSize: 'inherit', lineHeight: 1.7 }}
                    />
                  </section>
                )}

                {/* 6. Constraints */}
                {detail.constraints && detail.constraints.trim() && (
                  <section
                    className="cc-problem-sheet-card is-constraints"
                    data-testid="problem-section-constraints"
                  >
                    <div className="cc-problem-sheet-card-title">Giới hạn &amp; Ràng buộc</div>
                    <MathText
                      content={detail.constraints}
                      style={{ fontSize: 'inherit', lineHeight: 1.7 }}
                    />
                  </section>
                )}

                {/* 7. Authentic 2-Column Exam Samples Table */}
                {samples.length > 0 && (
                  <section className="cc-problem-sheet-samples" data-testid="problem-samples-section">
                    <div className="cc-problem-sheet-section-title">
                      Ví dụ minh họa ({samples.length})
                    </div>
                    {samples.map((sample, idx) => {
                      const inKey = `in-${idx}`;
                      const outKey = `out-${idx}`;
                      return (
                        <div key={idx} className="cc-problem-sample-block">
                          <div className="cc-problem-sample-bar">
                            <span className="cc-problem-sample-label">Ví dụ #{idx + 1}</span>
                            <div className="cc-problem-sample-actions">
                              {onLoadSampleToStdin && (
                                <button
                                  type="button"
                                  data-testid={`btn-sample-load-stdin-${idx}`}
                                  className="ide-tool-btn"
                                  onClick={() => {
                                    onLoadSampleToStdin(sample.input || '');
                                    onNotify?.('ok', `Đã nạp Input ví dụ #${idx + 1} vào khung Chạy Thử`);
                                  }}
                                >
                                  <Download size={11} />
                                  <span>Nạp vào Input</span>
                                </button>
                              )}
                              {onCreateSampleTestPair && (
                                <button
                                  type="button"
                                  data-testid={`btn-sample-save-pair-${idx}`}
                                  className="ide-tool-btn"
                                  onClick={() => {
                                    onCreateSampleTestPair(
                                      `sample${idx + 1}`,
                                      sample.input || '',
                                      sample.output || ''
                                    );
                                    onNotify?.('ok', `Đã lưu sample${idx + 1}.inp & sample${idx + 1}.out`);
                                  }}
                                >
                                  <FilePlus2 size={11} />
                                  <span>Lưu .inp/.out</span>
                                </button>
                              )}
                            </div>
                          </div>

                          <table className="cc-problem-sample-table">
                            <thead>
                              <tr>
                                <th>
                                  <div className="cc-problem-sample-th">
                                    <span>{detail.inputFile || 'Input'}</span>
                                    <button
                                      type="button"
                                      data-testid={`btn-copy-sample-in-${idx}`}
                                      className="cc-problem-sample-copy"
                                      title="Sao chép Input"
                                      onClick={() => void handleCopySampleText(inKey, sample.input || '')}
                                    >
                                      {copiedSampleKey === inKey ? (
                                        <>
                                          <Check size={11} />
                                          <span>Đã chép</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy size={11} />
                                          <span>Chép</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </th>
                                <th>
                                  <div className="cc-problem-sample-th">
                                    <span>{detail.outputFile || 'Output'}</span>
                                    <button
                                      type="button"
                                      data-testid={`btn-copy-sample-out-${idx}`}
                                      className="cc-problem-sample-copy"
                                      title="Sao chép Output"
                                      onClick={() => void handleCopySampleText(outKey, sample.output || '')}
                                    >
                                      {copiedSampleKey === outKey ? (
                                        <>
                                          <Check size={11} />
                                          <span>Đã chép</span>
                                        </>
                                      ) : (
                                        <>
                                          <Copy size={11} />
                                          <span>Chép</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                <td>
                                  <pre className="cc-problem-sample-pre">{sample.input || ''}</pre>
                                </td>
                                <td>
                                  <pre className="cc-problem-sample-pre">{sample.output || ''}</pre>
                                </td>
                              </tr>
                            </tbody>
                          </table>

                          {sample.explanation && sample.explanation.trim() && (
                            <div
                              className="cc-problem-sample-explain"
                              data-testid={`problem-sample-explain-${idx}`}
                            >
                              <div className="cc-problem-sample-explain-label">Giải thích:</div>
                              <MathText
                                content={sample.explanation}
                                style={{ fontSize: '0.92em', lineHeight: 1.65 }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </section>
                )}
              </div>
            )}
          </article>
        ) : null}
      </div>

      {/* Sticky Submit Footer (Internal ChauCaoJudge Problem) */}
      {!isPicking && linkedProblemId && (
        <div
          className="ide-problem-link-footer cc-judge-footer"
          style={{
            background: 'var(--bg-surface-elevated)',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          {submissionFeedback && (() => {
            const inFlight = isInFlightJudgeStatus(submissionFeedback.status);
            const upperStatus = String(submissionFeedback.status || '').toUpperCase();
            const progressPct =
              inFlight
                ? upperStatus === 'COMPILING'
                  ? 22
                  : typeof submissionFeedback.currentTest === 'number' &&
                      typeof submissionFeedback.totalTests === 'number' &&
                      submissionFeedback.totalTests > 0
                    ? Math.max(
                        25,
                        Math.min(
                          96,
                          Math.round((submissionFeedback.currentTest / submissionFeedback.totalTests) * 100)
                        )
                      )
                    : 15
                : 100;

            return (
              <div
                className={`cc-judge-feedback-card ${inFlight ? 'is-running' : `is-done is-${upperStatus.toLowerCase()}`}`}
                data-testid="drawer-submission-feedback"
              >
                {inFlight ? (
                  <>
                    <div className="cc-judge-phase-row">
                      <span className="cc-judge-phase-label">
                        <Loader2 size={13} className="animate-spin" />
                        <span>
                          {submissionFeedback.phaseMessage ||
                            normalizePhaseMessage(
                              submissionFeedback.status,
                              submissionFeedback.currentTest,
                              submissionFeedback.totalTests
                            )}
                        </span>
                      </span>
                      {typeof submissionFeedback.currentTest === 'number' &&
                        typeof submissionFeedback.totalTests === 'number' &&
                        submissionFeedback.totalTests > 0 && (
                          <span className="cc-judge-phase-count">
                            {submissionFeedback.currentTest}/{submissionFeedback.totalTests}
                          </span>
                        )}
                    </div>
                    <div className="cc-judge-progress-track" role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100}>
                      <div
                        className="cc-judge-progress-fill"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </>
                ) : (
                  <div className="cc-judge-summary-row">
                    <span
                      className={`ide-batch-verdict-pill v-${upperStatus.toLowerCase()}`}
                      data-testid="drawer-submission-verdict"
                    >
                      {submissionFeedback.status}
                    </span>
                    {typeof submissionFeedback.score === 'number' && (
                      <span className="cc-judge-metric">
                        Điểm: <strong>{submissionFeedback.score}</strong>
                        {typeof submissionFeedback.maxScore === 'number'
                          ? `/${submissionFeedback.maxScore}`
                          : ''}
                      </span>
                    )}
                    {typeof submissionFeedback.passedTests === 'number' &&
                      typeof submissionFeedback.totalTests === 'number' && (
                        <span className="cc-judge-metric">
                          {submissionFeedback.passedTests}/{submissionFeedback.totalTests} test
                        </span>
                      )}
                    {typeof submissionFeedback.executionTime === 'number' && (
                      <span className="cc-judge-metric">{submissionFeedback.executionTime} ms</span>
                    )}
                    {typeof submissionFeedback.memoryUsed === 'number' && (
                      <span className="cc-judge-metric">{submissionFeedback.memoryUsed} MB</span>
                    )}
                    {submissionFeedback.message && !submissionFeedback.compileError && (
                      <span className="cc-judge-msg">{submissionFeedback.message}</span>
                    )}
                  </div>
                )}

                {/* Per-Test Verdict Chips (live during judging & final summary) */}
                {Array.isArray(submissionFeedback.details) && submissionFeedback.details.length > 0 && (
                  <div className="cc-judge-chips" data-testid="drawer-submission-test-chips">
                    {submissionFeedback.details.slice(0, 30).map((t, idx) => {
                      const num = t.testIndex ?? idx + 1;
                      const label = `T${String(num).padStart(2, '0')}`;
                      return (
                        <span
                          key={`${num}-${idx}`}
                          className={`cc-judge-chip ${getJudgeChipClass(t.status)}`}
                          title={`Test ${num}: ${t.status}${typeof t.time === 'number' ? ` (${t.time}ms)` : ''}`}
                        >
                          {label}
                        </span>
                      );
                    })}
                    {submissionFeedback.details.length > 30 && (
                      <span className="cc-judge-chip is-pending">
                        +{submissionFeedback.details.length - 30}
                      </span>
                    )}
                  </div>
                )}

                {/* Compile Error Output Block when CE */}
                {(upperStatus === 'CE' || Boolean(submissionFeedback.compileError)) &&
                  submissionFeedback.compileError && (
                    <pre className="cc-judge-ce-pre" data-testid="drawer-submission-ce-pre">
                      {submissionFeedback.compileError.slice(0, 1200)}
                    </pre>
                  )}
              </div>
            );
          })()}

          <button
            type="button"
            data-testid="btn-drawer-submit-linked"
            className="ide-quickfile-btn-confirm"
            disabled={
              isSubmitting ||
              !isCppActive ||
              !(getLatestCppContent?.() ?? activeCppFile?.content ?? '').trim()
            }
            onClick={() => void handleSubmitLinked()}
            style={{ width: '100%', justifyContent: 'center', height: '36px' }}
            title={
              isCppActive && activeCppFile
                ? `Nộp tệp ${activeCppFile.name} lên máy chấm`
                : 'Mở một tệp .cpp có mã nguồn để nộp'
            }
          >
            {isSubmitting ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />}
            <span>
              Nộp {activeCppFile ? activeCppFile.name : 'file .cpp'}
            </span>
          </button>
        </div>
      )}

      {/* Sticky External Submit & Live Codeforces Verdict Footer */}
      {isShowingWebProblem && linkedWebProblem && (
        <div
          className="ide-problem-link-footer cc-web-oj-footer"
          style={{
            background: 'var(--bg-surface-elevated)',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          {linkedWebProblem.platform === 'codeforces' && linkedWebProblem.cfMeta && (
            <div className="cc-web-oj-cf-box">
              <div className="cc-web-oj-cf-row">
                <input
                  type="text"
                  data-testid="input-cf-handle"
                  className="cc-web-oj-cf-input"
                  value={cfHandle}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCfHandle(next);
                    if (cfVerdictError) setCfVerdictError(null);
                    try {
                      window.localStorage.setItem(CF_HANDLE_STORAGE_KEY, next);
                    } catch {
                      // ignore storage errors
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleCheckCfVerdict();
                    }
                  }}
                  placeholder="Handle Codeforces..."
                  maxLength={32}
                />
                <button
                  type="button"
                  data-testid="btn-check-cf-verdict"
                  className="cc-web-oj-cf-btn"
                  disabled={checkingCfVerdict || !cfHandle.trim()}
                  onClick={() => void handleCheckCfVerdict()}
                >
                  {checkingCfVerdict ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <RefreshCw size={12} />
                  )}
                  <span>Kiểm tra kết quả</span>
                </button>
              </div>

              {cfVerdictError && (
                <div className="cc-web-oj-cf-error">{cfVerdictError}</div>
              )}

              {cfVerdict && (
                <div className="cc-web-oj-cf-result">
                  {cfVerdict.found ? (
                    (() => {
                      const badge = formatCfVerdictBadge(cfVerdict.verdict);
                      const memMb =
                        typeof cfVerdict.memoryConsumedBytes === 'number'
                          ? (cfVerdict.memoryConsumedBytes / (1024 * 1024)).toFixed(1)
                          : null;
                      return (
                        <>
                          <span
                            data-testid="cf-verdict-badge"
                            className={`cc-web-oj-cf-badge ${badge.toneClass}`}
                          >
                            {badge.label}
                          </span>
                          {typeof cfVerdict.passedTestCount === 'number' && (
                            <span className="cc-web-oj-cf-metric">
                              {cfVerdict.passedTestCount} test
                            </span>
                          )}
                          {typeof cfVerdict.timeConsumedMillis === 'number' && (
                            <span className="cc-web-oj-cf-metric">
                              {cfVerdict.timeConsumedMillis} ms
                            </span>
                          )}
                          {memMb !== null && (
                            <span className="cc-web-oj-cf-metric">{memMb} MB</span>
                          )}
                        </>
                      );
                    })()
                  ) : (
                    <span className="cc-web-oj-cf-empty">
                      Chưa thấy bài nộp nào cho {linkedWebProblem.code} với handle này.
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            data-testid="btn-submit-external-oj"
            className="ide-quickfile-btn-confirm"
            disabled={submittingExternal || !isCppActive || !activeCppFile?.content.trim()}
            onClick={() => void handleSubmitExternalOj()}
            style={{ width: '100%', justifyContent: 'center', height: '36px' }}
            title={
              isCppActive && activeCppFile
                ? `Sao chép ${activeCppFile.name} và mở trang nộp ${linkedWebProblem.platformLabel}`
                : 'Mở một tệp .cpp có mã nguồn để nộp'
            }
          >
            {submittingExternal ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <ExternalLink size={14} />
            )}
            <span>Chép code &amp; Nộp lên {linkedWebProblem.platformLabel}</span>
          </button>
        </div>
      )}
    </>
  );

  // Non-blocking Docked Side Pane inside ChauCao IDE (no backdrop, no portal!)
  if (isDocked) {
    return (
      <aside
        data-testid="workspace-problem-side-pane"
        className="ide-problem-link-docked"
        aria-label="Đề bài tập đã liên kết"
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          minHeight: 0,
          overflow: 'hidden',
          background: 'var(--bg-surface)',
          color: 'var(--text-main)',
        }}
      >
        {innerContent}
      </aside>
    );
  }

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="ide-problem-link-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside
        className="ide-problem-link-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Liên kết Bài Tập Luyện Tập"
        data-testid="workspace-problem-link-drawer"
      >
        {innerContent}
      </aside>
    </div>,
    document.body
  );
};

export default WorkspaceProblemLinkDrawer;
