import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import Editor from '@monaco-editor/react';
import { apiFetch } from '../../lib/api';
import { StudentCustomContest, CustomTestCase, Problem, Contest } from '../../types';
import { useNetwork } from '../../context/NetworkContext';
import { useAuth } from '../../context/AuthContext';
import { OlympicCodeBlocksWorkbench, OlympicVirtualFile } from '../../components/OlympicCodeBlocksWorkbench';
import { isReducedMotionActive } from '../../context/ThemeContext';
import { VerdictBadge } from '../../components/VerdictBadge';
import { DiffViewer } from '../../components/DiffViewer';
import { ProblemStatementReader, SubmissionResultPanel } from '../../components/shared';
import { triggerCelebration3D } from '../../components/Celebration3D';
import { attachSmartSuggestDismiss, registerCppSuggestions } from '../../lib/monacoCppSuggestions';
import {
  FlaskConical,
  Plus,
  Trash2,
  Play,
  Pause,
  RotateCcw,
  Save,
  Edit3,
  X,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  CheckCircle2,
  Code,
  FileText,
  GitCompare,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Clock,
  Layers,
  Check,
  Lock,
  Search,
  Upload,
  Trophy,
  Flag,
  BookOpen,
  Sliders,
  Zap,
  ShieldCheck,
  Monitor
} from 'lucide-react';

gsap.registerPlugin(useGSAP);

interface PersonalSample {
  name?: string;
  input: string;
  output: string;
}

interface PersonalProblem {
  id: string;
  code: string;
  title: string;
  description: string;
  statementHtml?: string;
  timeLimit: number;
  memoryLimit: number;
  points: number;
  ioMode: 'stdio' | 'freopen';
  inputFile?: string;
  outputFile?: string;
  samples: PersonalSample[];
  testCases: CustomTestCase[];
  sourceProblemId?: string | null;
  lastCode?: string;
  bestScore?: number;
  bestStatus?: string;
  attempts?: number;
  lastRunResult?: any;
}

interface PersonalContest extends StudentCustomContest {
  updatedAt?: string;
  durationMinutes: number;
  scoringMode: 'IOI' | 'ACM' | 'LIVE_BEST';
  requireFreopen: boolean;
  status: 'draft' | 'running' | 'finished';
  startedAt?: string | null;
  finishedAt?: string | null;
  problems: PersonalProblem[];
}

const DEFAULT_SAMPLE_CPP = `#include <iostream>
using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    long long a, b;
    if (cin >> a >> b) {
        cout << (a + b) << "\\n";
    }
    return 0;
}
`;

function makeDefaultCustomProblem(index: number, useFreopen = false): PersonalProblem {
  const num = index + 1;
  const code = `BAI${num}`;
  return {
    id: `pp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    code,
    title: num === 1 ? 'Tổng Hai Số Nguyên (Mẫu)' : `Bài tập tự luyện #${num}`,
    description:
      num === 1
        ? 'Cho hai số nguyên A và B. Tính và in ra tổng A + B.'
        : 'Nhập đề bài và các bộ test mẫu cho bài tập cá nhân của bạn.',
    timeLimit: 1000,
    memoryLimit: 256,
    points: 100,
    ioMode: useFreopen ? 'freopen' : 'stdio',
    inputFile: useFreopen ? `${code}.INP` : '',
    outputFile: useFreopen ? `${code}.OUT` : '',
    samples: [{ name: 'Ví dụ 1', input: '3 5', output: '8' }],
    testCases: [
      { id: `tc-${Date.now()}-1`, name: 'Test 01', input: '3 5', expectedOutput: '8', score: 50 },
      { id: `tc-${Date.now()}-2`, name: 'Test 02 (Số lớn)', input: '1000000000 2000000000', expectedOutput: '3000000000', score: 50 }
    ],
    sourceProblemId: null,
    lastCode: DEFAULT_SAMPLE_CPP,
    bestScore: 0,
    bestStatus: '',
    attempts: 0,
    lastRunResult: null
  };
}

function normalizePersonalContest(raw: any): PersonalContest {
  const requireFreopen = Boolean(raw?.requireFreopen);
  let problems: PersonalProblem[] = [];

  if (Array.isArray(raw?.problems) && raw.problems.length > 0) {
    problems = raw.problems.map((p: any, idx: number) => {
      const tcs: CustomTestCase[] = Array.isArray(p.testCases)
        ? p.testCases.map((tc: any, tIdx: number) => ({
            id: tc.id || `tc-${idx}-${tIdx}`,
            name: tc.name || `Test ${String(tIdx + 1).padStart(2, '0')}`,
            input: String(tc.input ?? ''),
            expectedOutput: String(tc.expectedOutput ?? tc.output ?? ''),
            score: Number(tc.score) || 0
          }))
        : [];
      const samples: PersonalSample[] = Array.isArray(p.samples) && p.samples.length > 0
        ? p.samples.map((s: any, sIdx: number) => ({
            name: s.name || `Ví dụ ${sIdx + 1}`,
            input: String(s.input ?? ''),
            output: String(s.output ?? s.expectedOutput ?? '')
          }))
        : tcs.slice(0, 2).map((tc, sIdx) => ({
            name: tc.name || `Ví dụ ${sIdx + 1}`,
            input: tc.input,
            output: tc.expectedOutput
          }));
      const code = String(p.code || `BAI${idx + 1}`).toUpperCase();
      return {
        id: String(p.id || `pp-${idx + 1}`),
        code,
        title: String(p.title || `Bài ${idx + 1}`),
        description: String(p.description || ''),
        statementHtml: typeof p.statementHtml === 'string' ? p.statementHtml : undefined,
        timeLimit: Number(p.timeLimit) || 1000,
        memoryLimit: Number(p.memoryLimit) || 256,
        points: Number(p.points) || 100,
        ioMode: p.ioMode === 'freopen' ? 'freopen' : requireFreopen ? 'freopen' : 'stdio',
        inputFile: String(p.inputFile || (requireFreopen ? `${code}.INP` : '')),
        outputFile: String(p.outputFile || (requireFreopen ? `${code}.OUT` : '')),
        samples,
        testCases: tcs,
        sourceProblemId: p.sourceProblemId || null,
        lastCode: typeof p.lastCode === 'string' ? p.lastCode : DEFAULT_SAMPLE_CPP,
        bestScore: Number(p.bestScore ?? p.lastRunResult?.score ?? 0) || 0,
        bestStatus: String(p.bestStatus ?? p.lastRunResult?.status ?? ''),
        attempts: Number(p.attempts) || 0,
        lastRunResult: p.lastRunResult || null
      };
    });
  } else {
    // Legacy single-problem custom contest backward compatibility!
    const legacyTcs: CustomTestCase[] = Array.isArray(raw?.testCases) ? raw.testCases : [];
    const legacyScore = Number(raw?.lastRunResult?.score || 0);
    problems = [
      {
        id: `legacy-${raw?.id || '1'}`,
        code: 'BAI1',
        title: String(raw?.title || 'Bài tự luyện'),
        description: String(raw?.description || ''),
        timeLimit: Number(raw?.timeLimit) || 1000,
        memoryLimit: Number(raw?.memoryLimit) || 256,
        points: 100,
        ioMode: requireFreopen ? 'freopen' : 'stdio',
        inputFile: requireFreopen ? 'BAI1.INP' : '',
        outputFile: requireFreopen ? 'BAI1.OUT' : '',
        samples: legacyTcs.slice(0, 2).map((tc, i) => ({
          name: tc.name || `Ví dụ ${i + 1}`,
          input: tc.input,
          expectedOutput: tc.expectedOutput,
          output: tc.expectedOutput
        })),
        testCases: legacyTcs,
        sourceProblemId: null,
        lastCode: typeof raw?.lastCode === 'string' ? raw.lastCode : DEFAULT_SAMPLE_CPP,
        bestScore: legacyScore,
        bestStatus: String(raw?.lastRunResult?.status || ''),
        attempts: raw?.lastRunResult ? 1 : 0,
        lastRunResult: raw?.lastRunResult || null
      }
    ];
  }

  const validScoring = raw?.scoringMode === 'ACM' || raw?.scoringMode === 'LIVE_BEST' ? raw.scoringMode : 'IOI';
  const validStatus = raw?.status === 'running' || raw?.status === 'finished' ? raw.status : 'draft';

  return {
    id: String(raw?.id || ''),
    userId: String(raw?.userId || ''),
    title: String(raw?.title || 'Kỳ thi cá nhân'),
    description: String(raw?.description || ''),
    timeLimit: Number(raw?.timeLimit) || problems[0]?.timeLimit || 1000,
    memoryLimit: Number(raw?.memoryLimit) || problems[0]?.memoryLimit || 256,
    testCases: problems[0]?.testCases || [],
    lastCode: raw?.lastCode || problems[0]?.lastCode || DEFAULT_SAMPLE_CPP,
    lastRunResult: raw?.lastRunResult || problems[0]?.lastRunResult || undefined,
    createdAt: String(raw?.createdAt || new Date().toISOString()),
    updatedAt: String(raw?.updatedAt || new Date().toISOString()),
    durationMinutes: Math.max(5, Math.min(360, Number(raw?.durationMinutes) || 45)),
    scoringMode: validScoring,
    requireFreopen,
    status: validStatus,
    startedAt: raw?.startedAt || null,
    finishedAt: raw?.finishedAt || null,
    problems
  };
}

function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function getContestScoreSummary(c: PersonalContest) {
  const maxPoints = c.problems.reduce((sum, p) => sum + (Number(p.points) || 100), 0);
  const earnedPoints = c.problems.reduce((sum, p) => sum + Math.min(Number(p.points) || 100, Number(p.bestScore) || 0), 0);
  const acCount = c.problems.filter(p => p.bestStatus === 'AC' || (Number(p.bestScore) || 0) >= (Number(p.points) || 100)).length;
  return { maxPoints, earnedPoints: Math.round(earnedPoints * 10) / 10, acCount };
}

const isMotionDisabled = () =>
  typeof document !== 'undefined' &&
  (isReducedMotionActive() || document.documentElement.getAttribute('data-ui-3d') === 'off');

export const CustomContestSandbox: React.FC = () => {
  const { serverUrl } = useNetwork();
  const { user } = useAuth();
  const [arenaMode, setArenaMode] = useState<'standard' | 'olympic'>('standard');
  const [contests, setContests] = useState<PersonalContest[]>([]);
  const [loading, setLoading] = useState(true);

  // Active Personal Contest Arena state
  const [activeContest, setActiveContest] = useState<PersonalContest | null>(null);
  const [activeProblemId, setActiveProblemId] = useState<string>('');
  const [codeByProblem, setCodeByProblem] = useState<Record<string, string>>({});
  const [grading, setGrading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [expandedWAIndices, setExpandedWAIndices] = useState<Set<number>>(new Set());
  const [flipNonce, setFlipNonce] = useState<number>(0);
  const [sandboxToast, setSandboxToast] = useState<{ type: 'info' | 'error' | 'success'; message: string } | null>(null);
  const [confirmDeleteContestId, setConfirmDeleteContestId] = useState<string | null>(null);
  const runShortcutRef = useRef<() => void>(() => {});
  const saveShortcutRef = useRef<() => void>(() => {});

  const showSandboxToast = useCallback((type: 'info' | 'error' | 'success', message: string) => {
    setSandboxToast({ type, message });
    window.setTimeout(() => {
      setSandboxToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  // Countdown Timer state inside Arena
  const [remainingSeconds, setRemainingSeconds] = useState<number>(45 * 60);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [showSummaryModal, setShowSummaryModal] = useState<boolean>(false);

  // 3-Step Personal Contest Builder Wizard state
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [wizardSubTab, setWizardSubTab] = useState<'bank' | 'custom'>('bank');
  const [savingWizard, setSavingWizard] = useState(false);
  const [wizardDraft, setWizardDraft] = useState<{
    id?: string;
    title: string;
    description: string;
    durationMinutes: number;
    scoringMode: 'IOI' | 'ACM' | 'LIVE_BEST';
    requireFreopen: boolean;
    problems: PersonalProblem[];
  }>({
    title: '',
    description: '',
    durationMinutes: 45,
    scoringMode: 'IOI',
    requireFreopen: false,
    problems: []
  });

  // Public Problem Bank inside Wizard Step 2
  const [bankProblems, setBankProblems] = useState<Problem[]>([]);
  const [loadingBank, setLoadingBank] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [bankDifficulty, setBankDifficulty] = useState<'all' | 'easy' | 'medium' | 'hard'>('all');

  // Custom Problem inline builder + DOCX/PDF parser inside Wizard Step 2
  const [customForm, setCustomForm] = useState<PersonalProblem>(() => makeDefaultCustomProblem(0, false));
  const [editingProblemIdx, setEditingProblemIdx] = useState<number | null>(null);
  const [parsingExam, setParsingExam] = useState(false);
  const [parseFeedback, setParseFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Scoped refs for GSAP animations
  const hubRef = useRef<HTMLDivElement | null>(null);
  const wizardRef = useRef<HTMLDivElement | null>(null);
  const arenaRef = useRef<HTMLDivElement | null>(null);

  // Fetch personal contests
  const fetchContests = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch(`${serverUrl}/api/student/custom-contests`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const normalized = Array.isArray(data) ? data.map(normalizePersonalContest) : [];
        setContests(normalized);
      }
    } catch (err) {
      console.error('[PersonalContestStudio] fetchContests error:', err);
    } finally {
      setLoading(false);
    }
  }, [serverUrl]);

  const fetchPublicBank = useCallback(async () => {
    try {
      setLoadingBank(true);
      const res = await apiFetch(`${serverUrl}/api/problems`);
      if (res.ok) {
        const data = await res.json();
        const safePublic = (Array.isArray(data) ? data : []).filter(
          (p: any) => p && p.loaiBai !== 'kiem_tra' && p.loai_bai !== 'kiem_tra'
        );
        setBankProblems(safePublic);
      }
    } catch (err) {
      console.error('[PersonalContestStudio] fetchPublicBank error:', err);
    } finally {
      setLoadingBank(false);
    }
  }, [serverUrl]);

  useEffect(() => {
    void fetchContests();
  }, [fetchContests]);

  // Live countdown ticker in Arena
  useEffect(() => {
    if (!activeContest || !timerRunning) return;
    const id = window.setInterval(() => {
      setRemainingSeconds(prev => {
        if (prev <= 1) {
          setTimerRunning(false);
          setShowSummaryModal(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeContest, timerRunning]);

  // GSAP staggered entrance for Private Hub cards (transform + autoAlpha only!)
  useGSAP(
    () => {
      if (activeContest || isMotionDisabled()) return;
      const cards = hubRef.current?.querySelectorAll('.pcs-hub-card');
      if (!cards || cards.length === 0) return;
      gsap.from(cards, {
        y: 12,
        autoAlpha: 0,
        duration: 0.34,
        stagger: 0.065,
        ease: 'power2.out',
        clearProps: 'transform,visibility'
      });
    },
    { scope: hubRef, dependencies: [contests.length, activeContest?.id] }
  );

  // GSAP entrance for 3-Step Personal Contest Builder Modal
  useGSAP(
    () => {
      if (!isWizardOpen || isMotionDisabled()) return;
      gsap.from('.pcs-wizard-shell', {
        scale: 0.98,
        autoAlpha: 0,
        duration: 0.32,
        ease: 'power2.out',
        clearProps: 'transform,visibility'
      });
    },
    { scope: wizardRef, dependencies: [isWizardOpen] }
  );

  // Active problem inside Arena
  const activeProblem: PersonalProblem | null = useMemo(() => {
    if (!activeContest || activeContest.problems.length === 0) return null;
    return activeContest.problems.find(p => p.id === activeProblemId) || activeContest.problems[0];
  }, [activeContest, activeProblemId]);

  const activeCode = activeProblem
    ? codeByProblem[activeProblem.id] ?? activeProblem.lastCode ?? DEFAULT_SAMPLE_CPP
    : DEFAULT_SAMPLE_CPP;

  // Filtered Public Bank problems inside Wizard
  const filteredBankProblems = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    const normalizeDiff = (d?: string) => {
      const low = String(d || '').toLowerCase();
      if (low === 'dễ' || low === 'easy') return 'easy';
      if (low === 'trung bình' || low === 'medium') return 'medium';
      if (low === 'khó' || low === 'hard') return 'hard';
      return 'easy';
    };
    return bankProblems.filter(p => {
      if (bankDifficulty !== 'all' && normalizeDiff(p.difficulty) !== bankDifficulty) return false;
      if (q) {
        const tags = Array.isArray((p as any).tags) ? (p as any).tags : [];
        const hay = `${p.code || ''} ${p.title || ''} ${tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bankProblems, bankSearch, bankDifficulty]);

  // ─── WIZARD HANDLERS ─────────────────────────────────────────────────────
  const openCreateWizard = () => {
    setWizardDraft({
      title: '',
      description: '',
      durationMinutes: 45,
      scoringMode: 'IOI',
      requireFreopen: false,
      problems: []
    });
    setCustomForm(makeDefaultCustomProblem(0, false));
    setEditingProblemIdx(null);
    setParseFeedback(null);
    setWizardStep(1);
    setWizardSubTab('bank');
    setIsWizardOpen(true);
    void fetchPublicBank();
  };

  const openEditWizard = (contest: PersonalContest) => {
    setWizardDraft({
      id: contest.id,
      title: contest.title,
      description: contest.description || '',
      durationMinutes: contest.durationMinutes,
      scoringMode: contest.scoringMode,
      requireFreopen: contest.requireFreopen,
      problems: JSON.parse(JSON.stringify(contest.problems))
    });
    setCustomForm(makeDefaultCustomProblem(contest.problems.length, contest.requireFreopen));
    setEditingProblemIdx(null);
    setParseFeedback(null);
    setWizardStep(1);
    setWizardSubTab('bank');
    setIsWizardOpen(true);
    void fetchPublicBank();
  };

  const applyWizardPreset = (preset: 'blitz' | 'practice' | 'hsg') => {
    if (preset === 'blitz') {
      setWizardDraft(prev => ({
        ...prev,
        title: prev.title || 'Tốc Chiến Thuật Toán 15 Phút',
        description: 'Phiên luyện tốc độ cao 1 bài trong 15 phút (riêng tư).',
        durationMinutes: 15,
        scoringMode: 'IOI',
        requireFreopen: false
      }));
    } else if (preset === 'practice') {
      setWizardDraft(prev => ({
        ...prev,
        title: prev.title || 'Luyện Tập Đề Thi 45 Phút',
        description: 'Mô phỏng bài kiểm tra 1 tiết gồm 2 bài tập thuật toán.',
        durationMinutes: 45,
        scoringMode: 'IOI',
        requireFreopen: false
      }));
    } else {
      setWizardDraft(prev => ({
        ...prev,
        title: prev.title || 'Mô Phỏng Học Sinh Giỏi 90 Phút',
        description: 'Đề thi thử HSG 3 bài tập chuẩn freopen (.INP / .OUT).',
        durationMinutes: 90,
        scoringMode: 'IOI',
        requireFreopen: true
      }));
    }
  };

  const handleAddBankProblem = (prob: Problem) => {
    const alreadyAdded = wizardDraft.problems.some(p => p.sourceProblemId === prob.id);
    if (alreadyAdded) return;
    const code = (prob.code || `BAI${wizardDraft.problems.length + 1}`).toUpperCase();
    const useFreopen = wizardDraft.requireFreopen || prob.ioMode === 'freopen';
    const newProb: PersonalProblem = {
      id: `pp-bank-${prob.id}-${Date.now()}`,
      code,
      title: prob.title,
      description: prob.description || '',
      statementHtml: (prob as any).statementHtml,
      timeLimit: Number(prob.timeLimit) || 1000,
      memoryLimit: Number(prob.memoryLimit) || 256,
      points: Number(prob.points) || 100,
      ioMode: useFreopen ? 'freopen' : 'stdio',
      inputFile: prob.inputFile || (useFreopen ? `${code}.INP` : ''),
      outputFile: prob.outputFile || (useFreopen ? `${code}.OUT` : ''),
      samples: Array.isArray(prob.samples)
        ? prob.samples.map((s, idx) => ({
            name: s.name || `Ví dụ ${idx + 1}`,
            input: String(s.input || ''),
            output: String(s.output || '')
          }))
        : [],
      testCases: [],
      sourceProblemId: prob.id,
      lastCode: DEFAULT_SAMPLE_CPP,
      bestScore: 0,
      bestStatus: '',
      attempts: 0,
      lastRunResult: null
    };
    setWizardDraft(prev => ({ ...prev, problems: [...prev.problems, newProb] }));
  };

  const handleSaveCustomProblemToDraft = () => {
    if (!customForm.title.trim()) {
      showSandboxToast('error', 'Vui lòng nhập tên bài tập tự tạo.');
      return;
    }
    if (customForm.testCases.length === 0) {
      showSandboxToast('error', 'Bài tập tự tạo cần ít nhất 1 bộ test (input / expectedOutput).');
      return;
    }
    const cleanCode = (customForm.code || `BAI${wizardDraft.problems.length + 1}`).trim().toUpperCase();
    const normalized: PersonalProblem = {
      ...customForm,
      code: cleanCode,
      sourceProblemId: null,
      samples: customForm.testCases.slice(0, 2).map((tc, i) => ({
        name: tc.name || `Ví dụ ${i + 1}`,
        input: tc.input,
        output: tc.expectedOutput
      }))
    };

    if (editingProblemIdx !== null) {
      setWizardDraft(prev => {
        const next = [...prev.problems];
        next[editingProblemIdx] = normalized;
        return { ...prev, problems: next };
      });
      setEditingProblemIdx(null);
    } else {
      setWizardDraft(prev => ({ ...prev, problems: [...prev.problems, normalized] }));
    }
    setCustomForm(makeDefaultCustomProblem(wizardDraft.problems.length + 1, wizardDraft.requireFreopen));
  };

  const handleParseExamFile = async (file: File) => {
    setParsingExam(true);
    setParseFeedback(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiFetch(`${serverUrl}/api/student/custom-contests/parse-exam`, {
        method: 'POST',
        body: formData
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setParseFeedback({ ok: false, text: data.error || `Không thể đọc file đề (HTTP ${res.status}).` });
        return;
      }
      const parsedList = Array.isArray(data.problems) ? data.problems : [];
      if (parsedList.length === 0) {
        setParseFeedback({ ok: false, text: 'Không nhận diện được bài tập nào trong file. Bạn có thể tự nhập test thủ công bên dưới.' });
        return;
      }
      const mapped: PersonalProblem[] = parsedList.map((p: any, idx: number) => {
        const code = String(p.code || `IMPORT${wizardDraft.problems.length + idx + 1}`).toUpperCase();
        const samples: PersonalSample[] = Array.isArray(p.samples)
          ? p.samples.map((s: any, sIdx: number) => ({
              name: s.name || `Ví dụ ${sIdx + 1}`,
              input: String(s.input || ''),
              output: String(s.output || s.expectedOutput || '')
            }))
          : [];
        const tcs: CustomTestCase[] =
          samples.length > 0
            ? samples.map((s, sIdx) => ({
                id: `tc-imp-${Date.now()}-${idx}-${sIdx}`,
                name: s.name || `Test ${String(sIdx + 1).padStart(2, '0')}`,
                input: s.input,
                expectedOutput: s.output,
                score: Math.round(100 / samples.length)
              }))
            : [{ id: `tc-imp-${Date.now()}-${idx}-0`, name: 'Test 01', input: '', expectedOutput: '', score: 100 }];
        return {
          id: `pp-imp-${Date.now()}-${idx}`,
          code,
          title: String(p.title || `Bài Import ${idx + 1}`),
          description: String(p.description || ''),
          statementHtml: typeof p.statementHtml === 'string' ? p.statementHtml : undefined,
          timeLimit: Number(p.timeLimit) || 1000,
          memoryLimit: Number(p.memoryLimit) || 256,
          points: Number(p.points) || 100,
          ioMode: p.ioMode === 'freopen' || wizardDraft.requireFreopen ? 'freopen' : 'stdio',
          inputFile: p.inputFile || (wizardDraft.requireFreopen ? `${code}.INP` : ''),
          outputFile: p.outputFile || (wizardDraft.requireFreopen ? `${code}.OUT` : ''),
          samples,
          testCases: tcs,
          sourceProblemId: null,
          lastCode: DEFAULT_SAMPLE_CPP,
          bestScore: 0,
          bestStatus: '',
          attempts: 0,
          lastRunResult: null
        };
      });
      setWizardDraft(prev => ({
        ...prev,
        title: prev.title || file.name.replace(/\.(docx?|pdf)$/i, ''),
        problems: [...prev.problems, ...mapped]
      }));
      setParseFeedback({ ok: true, text: `Đã nhập thành công ${mapped.length} bài tập từ "${file.name}" vào kỳ thi riêng tư!` });
    } catch (err: any) {
      setParseFeedback({ ok: false, text: err.message || 'Lỗi kết nối khi phân tích file đề.' });
    } finally {
      setParsingExam(false);
    }
  };

  const handleMoveDraftProblem = (idx: number, dir: -1 | 1) => {
    setWizardDraft(prev => {
      const target = idx + dir;
      if (target < 0 || target >= prev.problems.length) return prev;
      const next = [...prev.problems];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, problems: next };
    });
  };

  const handleRemoveDraftProblem = (idx: number) => {
    setWizardDraft(prev => ({
      ...prev,
      problems: prev.problems.filter((_, i) => i !== idx)
    }));
  };

  const handlePersistWizard = async (startImmediately: boolean) => {
    if (!wizardDraft.title.trim()) {
      showSandboxToast('error', 'Vui lòng nhập tên kỳ thi cá nhân ở Bước 1.');
      setWizardStep(1);
      return;
    }
    const finalProblems =
      wizardDraft.problems.length > 0
        ? wizardDraft.problems
        : [makeDefaultCustomProblem(0, wizardDraft.requireFreopen)];

    setSavingWizard(true);
    try {
      const payload = {
        ...(wizardDraft.id ? { id: wizardDraft.id } : {}),
        title: wizardDraft.title.trim(),
        description: wizardDraft.description.trim(),
        durationMinutes: Math.max(5, Math.min(360, Number(wizardDraft.durationMinutes) || 45)),
        scoringMode: wizardDraft.scoringMode,
        requireFreopen: wizardDraft.requireFreopen,
        status: startImmediately ? 'running' : 'draft',
        startedAt: startImmediately ? new Date().toISOString() : null,
        timeLimit: finalProblems[0]?.timeLimit || 1000,
        memoryLimit: finalProblems[0]?.memoryLimit || 256,
        testCases: finalProblems[0]?.testCases || [],
        problems: finalProblems
      };
      const res = await apiFetch(`${serverUrl}/api/student/custom-contests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const savedRaw = await res.json().catch(() => ({}));
      if (!res.ok) {
        showSandboxToast('error', savedRaw.error || `Không thể lưu kỳ thi cá nhân (HTTP ${res.status}).`);
        return;
      }
      const saved = normalizePersonalContest(savedRaw);
      setIsWizardOpen(false);
      await fetchContests();
      if (startImmediately) {
        enterPersonalArena(saved, true);
      } else if (activeContest?.id === saved.id) {
        setActiveContest(saved);
      }
    } catch (err: any) {
      showSandboxToast('error', 'Lỗi lưu kỳ thi cá nhân: ' + err.message);
    } finally {
      setSavingWizard(false);
    }
  };

  const handleDeleteContest = async (id: string) => {
    setConfirmDeleteContestId(null);
    try {
      const res = await apiFetch(`${serverUrl}/api/student/custom-contests/${id}`, { method: 'DELETE' });
      if (res.ok) {
        await fetchContests();
        if (activeContest?.id === id) {
          setActiveContest(null);
          setTimerRunning(false);
        }
        showSandboxToast('info', 'Đã xóa kỳ thi cá nhân.');
      }
    } catch (err: any) {
      showSandboxToast('error', 'Lỗi xóa: ' + err.message);
    }
  };

  // ─── ARENA HANDLERS ──────────────────────────────────────────────────────
  const enterPersonalArena = (contest: PersonalContest, autoStartTimer = false) => {
    setActiveContest(contest);
    const firstId = contest.problems[0]?.id || '';
    setActiveProblemId(firstId);
    const initialCodes: Record<string, string> = {};
    for (const p of contest.problems) {
      initialCodes[p.id] = p.lastCode || DEFAULT_SAMPLE_CPP;
    }
    setCodeByProblem(initialCodes);
    setRemainingSeconds((contest.durationMinutes || 45) * 60);
    setTimerRunning(autoStartTimer || contest.status === 'running');
    setShowSummaryModal(false);
    setExpandedWAIndices(new Set());
  };

  const handleSaveActiveCode = async () => {
    if (!activeContest || !activeProblem) return;
    const updatedProblems = activeContest.problems.map(p =>
      p.id === activeProblem.id ? { ...p, lastCode: activeCode } : p
    );
    const updatedContest: PersonalContest = {
      ...activeContest,
      problems: updatedProblems,
      lastCode: activeCode
    };
    try {
      const res = await apiFetch(`${serverUrl}/api/student/custom-contests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedContest)
      });
      if (res.ok) {
        setActiveContest(updatedContest);
        setSaveSuccess(true);
        window.setTimeout(() => setSaveSuccess(false), 1800);
      }
    } catch {}
  };

  const handleRunActiveProblem = async () => {
    if (!activeContest || !activeProblem || grading) return;
    if (!activeCode.trim()) {
      showSandboxToast('error', 'Vui lòng nhập mã nguồn C++ trước khi chạy chấm.');
      return;
    }

    setGrading(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/student/custom-contests/${activeContest.id}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemId: activeProblem.id,
          code: activeCode
        })
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) {
        showSandboxToast('error', payload.error || `Lỗi chấm bài (HTTP ${res.status}).`);
        return;
      }

      const runResult = payload.result || payload;
      const nextContest = payload.contest
        ? normalizePersonalContest(payload.contest)
        : {
            ...activeContest,
            problems: activeContest.problems.map(p =>
              p.id === activeProblem.id
                ? {
                    ...p,
                    lastCode: activeCode,
                    lastRunResult: runResult,
                    bestScore: Math.max(Number(p.bestScore) || 0, Number(runResult.score) || 0),
                    bestStatus:
                      runResult.status === 'AC' || p.bestStatus === 'AC'
                        ? 'AC'
                        : String(runResult.status || p.bestStatus || ''),
                    attempts: (Number(p.attempts) || 0) + 1
                  }
                : p
            )
          };

      setActiveContest(nextContest);
      setFlipNonce(n => n + 1);
      if (Array.isArray(runResult.details)) {
        const firstWA = runResult.details.findIndex((d: any) => d.status === 'WA' && d.input !== undefined);
        setExpandedWAIndices(new Set(firstWA !== -1 ? [firstWA] : []));
      }
      void fetchContests();

      const maxPts = Number(activeProblem.points) || 100;
      if (runResult.status === 'AC' || Number(runResult.score) >= maxPts) {
        triggerCelebration3D({
          title: `AC 100%! ${activeProblem.code}`,
          subtitle: `${activeProblem.title} • ${runResult.passedTests ?? ''}/${runResult.totalTests ?? ''} tests`,
          score: Number(runResult.score) || maxPts,
          maxScore: maxPts,
          timeMs: Number(runResult.executionTime) || 0,
          memoryMb: runResult.memoryUsed ? Math.round((Number(runResult.memoryUsed) / 1024) * 10) / 10 : undefined,
          isOfficialExam: false
        });
      }
    } catch (err: any) {
      showSandboxToast('error', 'Lỗi kết nối máy chấm: ' + err.message);
    } finally {
      setGrading(false);
    }
  };

  runShortcutRef.current = handleRunActiveProblem;
  saveShortcutRef.current = handleSaveActiveCode;

  // Build Contest + Problem[] adapters for Olympic OS Sandbox mode
  const olympicContestAdapter = useMemo<Contest | null>(() => {
    if (!activeContest) return null;
    return {
      id: activeContest.id,
      title: activeContest.title,
      description: activeContest.description || '',
      mode: 'offline',
      scoringMode: 'OLYMPIC_LATEST',
      classIds: [],
      problemIds: activeContest.problems.map((p) => p.id),
      startTime: activeContest.createdAt,
      endTime: activeContest.updatedAt || activeContest.createdAt,
      durationMinutes: activeContest.durationMinutes || 45,
      status: 'running',
      gradingMode: 'direct',
      freezeScoreboardMinutes: 0,
      ioMode: activeContest.requireFreopen ? 'freopen' : 'stdin',
      antiCheat: { preventTabSwitch: false, maxTabViolations: 0, preventCopyPaste: false },
      createdAt: activeContest.createdAt,
    };
  }, [activeContest]);

  const olympicProblemsAdapter = useMemo<Problem[]>(() => {
    if (!activeContest) return [];
    return activeContest.problems.map((p) => ({
      id: p.id,
      code: p.code,
      title: p.title,
      category: 'sandbox',
      description: p.description || '',
      statementHtml: p.statementHtml,
      timeLimit: p.timeLimit || 1000,
      memoryLimit: p.memoryLimit || 256,
      points: p.points || 100,
      difficulty: 'Trung bình',
      tags: ['sandbox'],
      ioMode: p.ioMode === 'freopen' ? 'freopen' : 'stdin',
      inputFile: p.inputFile,
      outputFile: p.outputFile,
      samples: (p.samples || []).map((s) => ({ input: s.input, output: s.output })),
      testCases: [],
      createdAt: activeContest.createdAt,
    }));
  }, [activeContest]);

  const handleOlympicSubmitFiles = useCallback(async (files: OlympicVirtualFile[]) => {
    if (!activeContest || grading) return;
    const cppFiles = files.filter((f) => f.name.toLowerCase().endsWith('.cpp') && f.content.trim());
    if (cppFiles.length === 0) {
      showSandboxToast('error', 'Chưa có file .cpp nào trong thư mục thi để nộp.');
      return;
    }

    setGrading(true);
    let updatedContest = activeContest;
    let gradedCount = 0;
    try {
      for (const prob of activeContest.problems) {
        const expectedBase = (prob.inputFile?.replace(/\.[^.]+$/, '') || prob.code || '').toLowerCase();
        const matched = cppFiles.find((f) => {
          const base = f.name.replace(/\.cpp$/i, '').toLowerCase();
          return base === expectedBase || base === prob.code.toLowerCase();
        });
        if (!matched) continue;

        const res = await apiFetch(`${serverUrl}/api/student/custom-contests/${activeContest.id}/run`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ problemId: prob.id, code: matched.content }),
        });
        const payload = await res.json().catch(() => ({}));
        if (res.ok) {
          gradedCount += 1;
          const runResult = payload.result || payload;
          updatedContest = payload.contest
            ? normalizePersonalContest(payload.contest)
            : {
                ...updatedContest,
                problems: updatedContest.problems.map((p) =>
                  p.id === prob.id
                    ? {
                        ...p,
                        lastCode: matched.content,
                        lastRunResult: runResult,
                        bestScore: Math.max(Number(p.bestScore) || 0, Number(runResult.score) || 0),
                        bestStatus: runResult.status === 'AC' || p.bestStatus === 'AC' ? 'AC' : String(runResult.status || p.bestStatus || ''),
                        attempts: (Number(p.attempts) || 0) + 1,
                      }
                    : p
                ),
              };
        }
      }
      if (gradedCount === 0) {
        showSandboxToast('error', 'Không tìm thấy file .cpp trùng tên mã bài (vd: BAI1.cpp).');
      } else {
        setActiveContest(updatedContest);
        void fetchContests();
        showSandboxToast('success', `Đã chấm ${gradedCount} bài từ Olympic OS Sandbox!`);
        setArenaMode('standard');
        setShowSummaryModal(true);
      }
    } catch (err: any) {
      showSandboxToast('error', 'Lỗi chấm bài từ Olympic OS: ' + (err?.message || 'Unknown'));
    } finally {
      setGrading(false);
    }
  }, [activeContest, grading, serverUrl, showSandboxToast, fetchContests]);

  const handleFinishPersonalContest = async () => {
    if (!activeContest) return;
    setTimerRunning(false);
    const finishedContest: PersonalContest = {
      ...activeContest,
      status: 'finished',
      finishedAt: new Date().toISOString(),
      problems: activeContest.problems.map(p => ({
        ...p,
        lastCode: codeByProblem[p.id] ?? p.lastCode ?? DEFAULT_SAMPLE_CPP
      }))
    };
    setActiveContest(finishedContest);
    setShowSummaryModal(true);
    try {
      await apiFetch(`${serverUrl}/api/student/custom-contests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(finishedContest)
      });
      void fetchContests();
    } catch {}
    const { earnedPoints, maxPoints, acCount } = getContestScoreSummary(finishedContest);
    if (acCount > 0) {
      triggerCelebration3D({
        title: `Hoàn Thành Kỳ Thi Cá Nhân!`,
        subtitle: `${finishedContest.title} • ${acCount}/${finishedContest.problems.length} bài AC`,
        score: earnedPoints,
        maxScore: maxPoints,
        isOfficialExam: false
      });
    }
  };

  const sharedMotionStyles = (
    <style>{`
      .pcs-pressable:not(:disabled) {
        transition: transform 150ms ease-out, box-shadow 180ms ease, border-color 180ms ease;
        -webkit-tap-highlight-color: transparent;
      }
      .pcs-pressable:not(:disabled):active {
        transform: scale(0.96);
      }
      @media (hover: hover) {
        .pcs-hub-card:hover {
          transform: translateY(-4px);
          border-color: var(--primary) !important;
          box-shadow: 0 14px 32px rgba(99, 102, 241, 0.16);
        }
      }
      @keyframes pcsRadarSweep {
        0% { transform: translateX(-100%); }
        100% { transform: translateX(220%); }
      }
      @keyframes pcsTestCardFlip {
        0% { transform: perspective(700px) rotateY(-82deg) scale(0.94); opacity: 0; }
        65% { transform: perspective(700px) rotateY(8deg) scale(1.01); opacity: 1; }
        100% { transform: perspective(700px) rotateY(0deg) scale(1); opacity: 1; }
      }
      .pcs-radar-beam {
        animation: pcsRadarSweep 1.25s linear infinite;
        will-change: transform;
      }
      .pcs-tc-flip-card {
        animation: pcsTestCardFlip 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
        transform-style: preserve-3d;
      }
      html[data-ui-3d="off"] .pcs-radar-beam,
      html[data-ui-3d="off"] .pcs-tc-flip-card,
      html[data-reduced-motion="true"] .pcs-radar-beam,
      html[data-reduced-motion="true"] .pcs-tc-flip-card {
        animation: none !important;
      }
      @media (prefers-reduced-motion: reduce) {
        .pcs-radar-beam, .pcs-tc-flip-card {
          animation: none !important;
        }
      }
    `}</style>
  );

  // ═════════════════════════════════════════════════════════════════════════
  // VIEW 1: LIVE MULTI-PROBLEM PERSONAL CONTEST ARENA (CYBER LAB 3D)
  // ═════════════════════════════════════════════════════════════════════════
  if (activeContest && activeProblem) {
    const runResult = activeProblem.lastRunResult;
    const summary = getContestScoreSummary(activeContest);
    const isUrgent = remainingSeconds > 0 && remainingSeconds < 120;
    const isServerBankProblem = Boolean(activeProblem.sourceProblemId);

    const renderedTestRows = (() => {
      if (runResult && Array.isArray(runResult.details) && runResult.details.length > 0) {
        return runResult.details.map((d: any, idx: number) => ({
          key: d.id || `res-${idx}`,
          name: d.name || activeProblem.testCases[idx]?.name || `Test #${idx + 1}`,
          detail: d,
          customTc: !isServerBankProblem ? activeProblem.testCases[idx] : null
        }));
      }
      if (!isServerBankProblem && activeProblem.testCases.length > 0) {
        return activeProblem.testCases.map((tc, idx) => ({
          key: tc.id || `tc-${idx}`,
          name: tc.name || `Test #${idx + 1}`,
          detail: null,
          customTc: tc
        }));
      }
      return [];
    })();

    return (
      <div
        ref={arenaRef}
        data-testid="private-contest-arena"
        style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', position: 'relative' }}
      >
        {sharedMotionStyles}

      {sandboxToast && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            top: '56px',
            right: '16px',
            zIndex: 99998,
            maxWidth: '380px',
            padding: '10px 14px',
            borderRadius: '10px',
            fontSize: '0.82rem',
            fontWeight: 600,
            background: sandboxToast.type === 'error' ? 'rgba(185, 28, 28, 0.96)' : 'rgba(4, 120, 87, 0.96)',
            color: '#ffffff',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            boxShadow: '0 12px 30px rgba(0, 0, 0, 0.35)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <span style={{ flex: 1 }}>{sandboxToast.message}</span>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => setSandboxToast(null)}
            style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer', fontWeight: 700 }}
          >
            ✕
          </button>
        </div>
      )}

        {/* Sticky Top Personal Contest Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
            padding: '10px 20px',
            background: 'var(--bg-surface-elevated)',
            borderBottom: '1px solid var(--border-medium)',
            zIndex: 5
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <button
              type="button"
              className="btn btn-outline btn-sm pcs-pressable"
              onClick={() => {
                setTimerRunning(false);
                setActiveContest(null);
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}
            >
              <ArrowLeft size={14} /> Phòng Tự Luyện
            </button>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '1.02rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  {activeContest.title}
                </span>
                <span
                  className="badge"
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 600,
                    background: 'rgba(16, 185, 129, 0.14)',
                    color: 'var(--status-ac-text, var(--accent-emerald))',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <Lock size={11} /> Riêng tư 100%
                </span>
                <span className="badge badge-primary" style={{ fontSize: '0.68rem' }}>
                  {activeContest.scoringMode}
                </span>
              </div>
            </div>
          </div>

          {/* Live Countdown Timer + Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div
              data-testid="personal-contest-timer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '5px 12px',
                borderRadius: '10px',
                background: isUrgent ? 'rgba(244, 63, 94, 0.16)' : 'var(--bg-surface)',
                border: `1.5px solid ${isUrgent ? 'var(--accent-rose)' : 'var(--border-medium)'}`,
                fontFamily: 'var(--font-mono)',
                fontWeight: 600,
                fontSize: '1.05rem',
                color: isUrgent ? 'var(--accent-rose)' : 'var(--text-main)'
              }}
            >
              <Clock size={15} style={{ color: isUrgent ? 'var(--accent-rose)' : 'var(--primary)' }} />
              {formatTimerClock(remainingSeconds)}
            </div>

            <button
              type="button"
              className="btn btn-outline btn-sm pcs-pressable"
              onClick={() => setTimerRunning(r => !r)}
              title={timerRunning ? 'Tạm dừng đồng hồ' : 'Bắt đầu bấm giờ'}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            >
              {timerRunning ? <Pause size={13} /> : <Play size={13} />}
              {timerRunning ? 'Tạm dừng' : 'Bấm giờ'}
            </button>

            <button
              type="button"
              className="btn btn-outline btn-sm pcs-pressable"
              onClick={() => {
                setTimerRunning(false);
                setRemainingSeconds((activeContest.durationMinutes || 45) * 60);
              }}
              title="Đặt lại thời gian"
              style={{ padding: '5px 8px' }}
            >
              <RotateCcw size={13} />
            </button>

            <button
              type="button"
              data-testid="btn-toggle-olympic-mode"
              className={`btn btn-sm pcs-pressable ${arenaMode === 'olympic' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setArenaMode((m) => (m === 'olympic' ? 'standard' : 'olympic'))}
              title="Chuyển đổi giữa giao diện Chuẩn và giả lập Olympic OS (Windows/macOS + Code::Blocks/Dev-C++)"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}
            >
              <Monitor size={13} />
              {arenaMode === 'olympic' ? 'Thoát Olympic OS' : 'Olympic OS'}
            </button>

            <div
              style={{
                padding: '5px 12px',
                borderRadius: '10px',
                background: 'rgba(99, 102, 241, 0.12)',
                border: '1px solid rgba(99, 102, 241, 0.35)',
                fontSize: '0.84rem',
                fontWeight: 600,
                color: 'var(--primary)',
                fontFamily: 'var(--font-mono)'
              }}
            >
              Tổng: {summary.earnedPoints} / {summary.maxPoints}đ
            </div>

            <button
              type="button"
              data-testid="btn-finish-contest"
              className="btn btn-secondary btn-sm pcs-pressable"
              onClick={handleFinishPersonalContest}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}
            >
              <Flag size={13} /> Kết Thúc &amp; Tổng Kết
            </button>
          </div>
        </div>

        {arenaMode === 'olympic' && olympicContestAdapter ? (
          <div style={{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden' }}>
            <OlympicCodeBlocksWorkbench
              contest={olympicContestAdapter}
              problems={olympicProblemsAdapter}
              userId={user?.id || 'sandbox-student'}
              studentLabel={user?.fullName || user?.username || 'Sandbox Student'}
              serverUrl={serverUrl}
              remainingSeconds={remainingSeconds}
              isLocked={false}
              onCallProctorUsb={handleOlympicSubmitFiles}
              onLeaveTemporarily={() => setArenaMode('standard')}
            />
          </div>
        ) : (
        <>
        {/* Multi-Problem Switcher Pill Strip */}
        <div
          data-testid="problem-switcher-bar"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '8px 20px',
            background: 'var(--bg-surface)',
            borderBottom: '1px solid var(--border-subtle)',
            overflowX: 'auto',
            flexShrink: 0
          }}
        >
          {activeContest.problems.map((p, idx) => {
            const isSelected = p.id === activeProblem.id;
            const isAc = p.bestStatus === 'AC' || (Number(p.bestScore) || 0) >= (Number(p.points) || 100);
            const hasPartial = !isAc && (Number(p.bestScore) || 0) > 0;
            const dotColor = isAc
              ? 'var(--accent-emerald, #10b981)'
              : hasPartial
              ? 'var(--accent-amber, #f59e0b)'
              : p.bestStatus
              ? 'var(--accent-rose, #f43f5e)'
              : 'var(--text-muted)';

            return (
              <button
                key={p.id}
                type="button"
                data-testid={`problem-pill-${idx}`}
                className="pcs-pressable"
                onClick={() => {
                  setActiveProblemId(p.id);
                  setExpandedWAIndices(new Set());
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '6px 13px',
                  borderRadius: '10px',
                  border: `1.5px solid ${isSelected ? 'var(--primary)' : 'var(--border-subtle)'}`,
                  background: isSelected ? 'rgba(99, 102, 241, 0.14)' : 'var(--bg-surface-elevated)',
                  color: isSelected ? 'var(--primary)' : 'var(--text-main)',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap'
                }}
              >
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: dotColor }} />
                <span>
                  Bài {idx + 1}: {p.code}
                </span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontFamily: 'var(--font-mono)',
                    color: isAc ? 'var(--accent-emerald)' : 'var(--text-secondary)'
                  }}
                >
                  {p.bestScore || 0}/{p.points}đ
                </span>
              </button>
            );
          })}
        </div>

        {/* Split Workspace: Statement & 3D Grading (Left) + Persistent Monaco Editor (Right) */}
        <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '1fr 1.12fr', overflow: 'hidden' }}>
          {/* Left Pane: Problem Statement + Cyber Lab 3D Test Results */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              minHeight: 0,
              height: '100%',
              overflowY: 'auto',
              overscrollBehavior: 'contain',
              padding: '18px 22px 28px 22px',
              borderRight: '1px solid var(--border-medium)',
              background: 'var(--bg-app)'
            }}
          >
            {/* Problem Statement Header */}
            <div className="glass-card" style={{ padding: '16px 18px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.9rem', color: 'var(--primary)', background: 'rgba(99, 102, 241, 0.12)', padding: '2px 8px', borderRadius: '6px' }}>
                    {activeProblem.code}
                  </span>
                  <h3 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    {activeProblem.title}
                  </h3>
                </div>
                <span
                  className="badge"
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    background: isServerBankProblem ? 'rgba(56, 189, 248, 0.14)' : 'rgba(168, 85, 247, 0.14)',
                    color: isServerBankProblem ? 'var(--accent-cyan)' : '#a855f7',
                    border: `1px solid ${isServerBankProblem ? 'rgba(56, 189, 248, 0.35)' : 'rgba(168, 85, 247, 0.35)'}`
                  }}
                >
                  {isServerBankProblem ? 'Chấm bộ test chuẩn máy chủ' : `${activeProblem.testCases.length} test tự tạo`}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', fontSize: '0.76rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', marginBottom: '12px' }}>
                <span>⏱ {activeProblem.timeLimit}ms</span>
                <span>{activeProblem.memoryLimit}MB</span>
                <span>{activeProblem.points} điểm</span>
                {activeProblem.ioMode === 'freopen' && (
                  <span style={{ color: 'var(--accent-amber)', fontWeight: 600 }}>
                    freopen: {activeProblem.inputFile || `${activeProblem.code}.INP`} / {activeProblem.outputFile || `${activeProblem.code}.OUT`}
                  </span>
                )}
              </div>

              <ProblemStatementReader
                description={activeProblem.description || (activeProblem.statementHtml ? undefined : 'Viết mã nguồn C++ giải quyết bài toán này rồi bấm "Chạy & Chấm Bài".')}
                samples={activeProblem.samples}
                timeLimitMs={activeProblem.timeLimit}
                memoryLimitMb={activeProblem.memoryLimit}
                serverUrl={serverUrl}
                fallbackHtml={activeProblem.statementHtml}
                defaultTab="parsed"
              />
            </div>

            {/* Cyber Lab 3D Grading Radar Pulse */}
            {grading && (
              <div
                data-testid="cyber-lab-radar-pulse"
                className="glass-card"
                style={{
                  padding: '14px 16px',
                  border: '1.5px solid var(--accent-cyan)',
                  background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.14), rgba(99, 102, 241, 0.12))',
                  position: 'relative',
                  overflow: 'hidden'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 600, fontSize: '0.86rem', color: 'var(--accent-cyan)', marginBottom: '8px' }}>
                  <Zap size={16} /> CYBER LAB 3D • ĐANG BIÊN DỊCH &amp; CHẤM BỘ TEST...
                </div>
                <div style={{ height: '6px', borderRadius: '999px', background: 'rgba(148, 163, 184, 0.2)', overflow: 'hidden', position: 'relative' }}>
                  <div
                    className="pcs-radar-beam"
                    style={{
                      width: '45%',
                      height: '100%',
                      borderRadius: '999px',
                      background: 'linear-gradient(90deg, transparent, #38bdf8, #a855f7, transparent)'
                    }}
                  />
                </div>
              </div>
            )}

            {/* Unified Submission Result Panel */}
            {runResult && !grading && (
              <SubmissionResultPanel
                status={runResult.status}
                score={runResult.score}
                maxScore={activeProblem.points}
                passedTests={runResult.passedTests ?? 0}
                totalTests={runResult.totalTests ?? renderedTestRows.length}
                timeMs={runResult.executionTime ?? 0}
                memoryKb={runResult.memoryUsed ?? 0}
                compileError={runResult.status === 'CE' ? runResult.compileError : null}
              />
            )}

            {/* 3D Flip Testcase Cards Grid */}
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Layers size={15} style={{ color: 'var(--accent-cyan)' }} />
                Chi Tiết Test Cases {renderedTestRows.length > 0 ? `(${renderedTestRows.length})` : ''}
              </div>

              {renderedTestRows.length === 0 ? (
                <div className="glass-card" style={{ padding: '16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                  Bấm <strong>"Chạy &amp; Chấm Bài"</strong> ở bên phải để chấm code C++ của bạn bằng bộ test {isServerBankProblem ? 'chuẩn máy chủ (ẩn nội dung test)' : 'cá nhân'}!
                </div>
              ) : (
                <div
                  key={`flip-wave-${activeProblem.id}-${flipNonce}`}
                  data-testid="testcase-3d-grid"
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '10px' }}
                >
                  {renderedTestRows.map((row: any, idx: number) => {
                    const detail = row.detail;
                    const isAc = detail?.status === 'AC';
                    const isWA = detail?.status === 'WA';
                    const canDiff = Boolean(isWA && !isServerBankProblem && (row.customTc || detail?.expectedOutput !== undefined));
                    const isExpanded = expandedWAIndices.has(idx);

                    return (
                      <div
                        key={row.key}
                        className="glass-panel pcs-tc-flip-card"
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          animationDelay: `${Math.min(idx, 12) * 55}ms`,
                          border: detail
                            ? `1.5px solid ${isAc ? 'rgba(16, 185, 129, 0.45)' : 'rgba(244, 63, 94, 0.42)'}`
                            : '1px solid var(--border-subtle)',
                          gridColumn: isExpanded ? '1 / -1' : undefined
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--text-main)' }}>
                              #{idx + 1} {row.name}
                            </div>
                            {detail && (
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: '2px' }}>
                                {detail.time ?? 0}ms • {detail.memory ?? 0}KB
                              </div>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                            {detail ? (
                              <VerdictBadge status={detail.status} size="sm" />
                            ) : (
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Chờ chạy</span>
                            )}
                            {canDiff && (
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                style={{ padding: '2px 6px', fontSize: '0.68rem' }}
                                onClick={() =>
                                  setExpandedWAIndices(prev => {
                                    const next = new Set(prev);
                                    if (next.has(idx)) next.delete(idx);
                                    else next.add(idx);
                                    return next;
                                  })
                                }
                              >
                                <GitCompare size={11} /> {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                              </button>
                            )}
                          </div>
                        </div>

                        {canDiff && isExpanded && (
                          <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                            <DiffViewer
                              diff={detail.diff}
                              expectedOutput={String(detail.expectedOutput ?? row.customTc?.expectedOutput ?? '')}
                              userOutput={String(detail.actualOutput ?? detail.userOutput ?? '')}
                              showRawFallback={true}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Pane: Persistent Monaco C++ Editor (NEVER remounts on problem switch!) */}
          <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%', background: '#1e1e1e' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '8px 16px',
                background: 'var(--bg-surface-elevated)',
                borderBottom: '1px solid var(--border-medium)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', fontWeight: 600, color: 'var(--primary)', fontFamily: 'var(--font-mono)' }}>
                <Code size={15} /> {activeProblem.code}.cpp
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>• C++17 (g++ O2)</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-outline btn-sm pcs-pressable"
                  onClick={handleSaveActiveCode}
                  title="Lưu bản nháp code (Ctrl+S)"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  {saveSuccess ? <Check size={14} style={{ color: 'var(--accent-emerald)' }} /> : <Save size={14} />}
                  <span>{saveSuccess ? 'Đã Lưu' : 'Lưu Code'}</span>
                  <kbd style={{
                    fontSize: '0.66rem',
                    padding: '1px 4px',
                    borderRadius: '4px',
                    background: 'var(--bg-app)',
                    border: '1px solid var(--border-subtle)',
                    fontFamily: 'var(--font-mono)',
                  }}>
                    Ctrl+S
                  </kbd>
                </button>
                <button
                  type="button"
                  data-testid="btn-run-personal-problem"
                  className="btn btn-primary btn-sm pcs-pressable"
                  onClick={handleRunActiveProblem}
                  disabled={grading}
                  title="Chạy & Chấm Bài (Ctrl+Enter hoặc Ctrl+Shift+Enter)"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 14px', fontWeight: 600 }}
                >
                  <Play size={14} fill={grading ? 'none' : 'currentColor'} />
                  <span>{grading ? 'Đang Chấm...' : 'Chạy & Chấm Bài'}</span>
                  <kbd style={{
                    fontSize: '0.66rem',
                    padding: '1px 5px',
                    borderRadius: '4px',
                    background: 'rgba(255,255,255,0.18)',
                    border: '1px solid rgba(255,255,255,0.28)',
                    fontFamily: 'var(--font-mono)',
                  }}>
                    Ctrl+⏎
                  </kbd>
                </button>
              </div>
            </div>

            {sandboxToast && (
              <div
                role="status"
                aria-live="polite"
                style={{
                  padding: '8px 14px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  background: sandboxToast.type === 'error' ? 'rgba(239, 68, 68, 0.16)' : 'rgba(16, 185, 129, 0.16)',
                  color: sandboxToast.type === 'error' ? 'var(--accent-rose)' : 'var(--accent-emerald)',
                  borderBottom: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span>{sandboxToast.message}</span>
                <button
                  type="button"
                  aria-label="Đóng"
                  onClick={() => setSandboxToast(null)}
                  style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 700 }}
                >
                  ✕
                </button>
              </div>
            )}

            <div style={{ flex: 1, minHeight: 0 }}>
              <Editor
                height="100%"
                defaultLanguage="cpp"
                theme="vs-dark"
                value={activeCode}
                onChange={(val) => {
                  const v = val ?? '';
                  setCodeByProblem(prev => ({ ...prev, [activeProblem.id]: v }));
                }}
                onMount={(editor, monaco) => {
                  attachSmartSuggestDismiss(editor);
                  try { registerCppSuggestions(monaco); } catch {}
                  if (monaco) {
                    // Bind Ctrl+Enter (Run/Grade), Ctrl+Shift+Enter (Submit), and Ctrl+S (Save)
                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
                      runShortcutRef.current();
                    });
                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () => {
                      runShortcutRef.current();
                    });
                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
                      saveShortcutRef.current();
                    });
                  }
                }}
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  fontFamily: "'JetBrains Mono', 'Fira Code', Consolas, monospace",
                  automaticLayout: true,
                  scrollBeyondLastLine: false,
                  padding: { top: 12, bottom: 12 },
                  tabSize: 4
                }}
              />
            </div>
          </div>
        </div>

        </>
        )}

        {/* End-of-Contest Summary Modal */}
        {showSummaryModal && (
          <div
            className="modal-overlay"
            data-testid="private-contest-summary"
            onClick={() => setShowSummaryModal(false)}
            style={{ zIndex: 99997 }}
          >
            <div
              className="glass-panel"
              onClick={e => e.stopPropagation()}
              style={{
                width: '100%',
                maxWidth: '560px',
                maxHeight: '88vh',
                overflowY: 'auto',
                overscrollBehavior: 'contain',
                padding: '28px',
                borderRadius: '20px',
                border: '2px solid var(--primary)',
                textAlign: 'center'
              }}
            >
              <div style={{ width: '60px', height: '60px', borderRadius: '50%', margin: '0 auto 12px', background: 'rgba(16, 185, 129, 0.16)', color: 'var(--accent-emerald)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Trophy size={30} />
              </div>
              <h2 style={{ margin: '0 0 6px 0', fontSize: '1.45rem', fontWeight: 600, color: 'var(--text-main)' }}>
                Tổng Kết Kỳ Thi Cá Nhân
              </h2>
              <p style={{ margin: '0 0 18px 0', fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                {activeContest.title} • {summary.acCount}/{activeContest.problems.length} bài đạt AC
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '18px' }}>
                <div className="glass-card" style={{ padding: '14px' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>TỔNG ĐIỂM ĐẠT ĐƯỢC</div>
                  <div style={{ fontSize: '1.55rem', fontWeight: 600, color: 'var(--accent-emerald)', fontFamily: 'var(--font-mono)' }}>
                    {summary.earnedPoints} / {summary.maxPoints}
                  </div>
                </div>
                <div className="glass-card" style={{ padding: '14px' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>THỜI GIAN CÒN LẠI</div>
                  <div style={{ fontSize: '1.55rem', fontWeight: 600, color: 'var(--primary)', fontFamily: 'var(--font-mono)' }}>
                    {formatTimerClock(remainingSeconds)}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '20px', textAlign: 'left' }}>
                {activeContest.problems.map((p, idx) => (
                  <div
                    key={p.id}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '10px 14px',
                      borderRadius: '10px',
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)'
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 600, color: 'var(--primary)', fontFamily: 'var(--font-mono)', marginRight: '8px' }}>
                        #{idx + 1} {p.code}
                      </span>
                      <span style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.86rem' }}>{p.title}</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {p.bestStatus && <VerdictBadge status={p.bestStatus as any} size="sm" />}
                      <span style={{ fontWeight: 600, fontFamily: 'var(--font-mono)', color: 'var(--text-main)', fontSize: '0.84rem' }}>
                        {p.bestScore || 0}/{p.points}đ
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn btn-primary pcs-pressable"
                  onClick={() => {
                    setShowSummaryModal(false);
                    setRemainingSeconds((activeContest.durationMinutes || 45) * 60);
                    setTimerRunning(true);
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <RotateCcw size={15} /> Thi Thử Lại
                </button>
                <button
                  type="button"
                  className="btn btn-outline pcs-pressable"
                  onClick={() => {
                    setShowSummaryModal(false);
                    setActiveContest(null);
                  }}
                >
                  Về Phòng Tự Luyện
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════
  // VIEW 2: PRIVATE HUB DASHBOARD + 3-STEP PERSONAL CONTEST BUILDER MODAL
  // ═════════════════════════════════════════════════════════════════════════
  const totalAcProblems = contests.reduce((acc, c) => acc + getContestScoreSummary(c).acCount, 0);
  const totalProblemsAll = contests.reduce((acc, c) => acc + c.problems.length, 0);

  return (
    <div
      ref={hubRef}
      data-testid="private-contest-hub"
      style={{ flex: 1, padding: '26px 34px', overflowY: 'auto', overscrollBehavior: 'contain' }}
    >
      {sharedMotionStyles}

      {sandboxToast && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            top: '56px',
            right: '16px',
            zIndex: 99998,
            maxWidth: '380px',
            padding: '10px 14px',
            borderRadius: '10px',
            fontSize: '0.82rem',
            fontWeight: 600,
            background: sandboxToast.type === 'error' ? 'rgba(185, 28, 28, 0.96)' : 'rgba(4, 120, 87, 0.96)',
            color: '#ffffff',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            boxShadow: '0 12px 30px rgba(0, 0, 0, 0.35)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
          }}
        >
          <span style={{ flex: 1 }}>{sandboxToast.message}</span>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => setSandboxToast(null)}
            style={{ background: 'none', border: 'none', color: '#ffffff', cursor: 'pointer', fontWeight: 700 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Privacy Header Banner */}
      <div
        className="glass-card"
        style={{
          padding: '20px 24px',
          marginBottom: '22px',
          background: 'var(--ccj-surface-container, var(--bg-surface))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px'
        }}
      >
        <div>
          <div
            data-testid="privacy-header-badge"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 12px',
              borderRadius: '999px',
              background: 'rgba(16, 185, 129, 0.14)',
              color: 'var(--status-ac-text, var(--accent-emerald))',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              fontSize: '0.74rem',
              fontWeight: 600,
              marginBottom: '8px'
            }}
          >
            <Lock size={13} /> Phòng Tự Luyện Cá Nhân — Riêng Tư 100% (Chỉ mình bạn thấy)
          </div>
          <h2 style={{ fontSize: '1.48rem', fontWeight: 600, margin: 0, display: 'flex', alignItems: 'center', gap: '10px', color: 'var(--text-main)' }}>
            <FlaskConical size={24} style={{ color: 'var(--primary)' }} /> Personal Contest Studio
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', margin: '4px 0 0 0' }}>
            Tự dựng đề thi thử nhiều bài cho riêng bạn: ghép bài từ Kho công khai, nhập file .docx/.pdf hoặc tự tạo bộ test riêng, bấm giờ &amp; chấm bằng máy chấm thật.
          </p>
        </div>

        <button
          type="button"
          data-testid="btn-create-private-contest"
          className="btn btn-primary pcs-pressable"
          onClick={openCreateWizard}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 20px', fontWeight: 600 }}
        >
          <Plus size={18} /> Tạo Kỳ Thi Cá Nhân Mới
        </button>
      </div>

      {/* KPI Summary Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px', marginBottom: '22px' }}>
        <div className="glass-card" style={{ padding: '14px 18px', background: 'var(--ccj-surface-container, var(--bg-card))', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--ccj-on-surface-variant, var(--text-muted))' }}>KỲ THI CÁ NHÂN CỦA BẠN</div>
          <div className="tabular-nums" style={{ fontSize: '1.45rem', fontWeight: 600, color: 'var(--ccj-on-surface, var(--text-main))', marginTop: '2px', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
            {contests.length}
          </div>
        </div>
        <div className="glass-card" style={{ padding: '14px 18px', background: 'var(--ccj-surface-container, var(--bg-card))', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--ccj-on-surface-variant, var(--text-muted))' }}>BÀI ĐÃ GIẢI AC 100%</div>
          <div className="tabular-nums" style={{ fontSize: '1.45rem', fontWeight: 600, color: 'var(--ccj-success, var(--accent-emerald))', marginTop: '2px', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
            {totalAcProblems} / {totalProblemsAll}
          </div>
        </div>
        <div className="glass-card" style={{ padding: '14px 18px', background: 'var(--ccj-surface-container, var(--bg-card))', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--ccj-on-surface-variant, var(--text-muted))' }}>QUYỀN RIÊNG TƯ</div>
          <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--ccj-secondary, var(--accent-cyan))', marginTop: '6px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <ShieldCheck size={16} /> Cách ly tuyệt đối theo tài khoản
          </div>
        </div>
      </div>

      {/* Personal Contests Grid */}
      {loading ? (
        <div className="glass-card" style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
          Đang tải danh sách kỳ thi cá nhân...
        </div>
      ) : contests.length === 0 ? (
        <div className="glass-card" style={{ padding: '54px 28px', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
          <FlaskConical size={44} style={{ color: 'var(--primary)', opacity: 0.7 }} />
          <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 600, color: 'var(--text-main)' }}>
            Chưa có kỳ thi tự luyện cá nhân nào
          </h3>
          <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.88rem', maxWidth: '480px' }}>
            Tạo kỳ thi đầu tiên của riêng bạn trong 3 bước: chọn thời lượng, ghép bài tập từ Kho Công Khai hoặc tự thêm test riêng rồi bấm giờ thi thử ngay.
          </p>
          <button
            type="button"
            className="btn btn-primary pcs-pressable"
            onClick={openCreateWizard}
            style={{ marginTop: '6px', display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
          >
            <Sparkles size={16} /> Bắt Đầu Tạo Kỳ Thi Đầu Tiên
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))', gap: '18px' }}>
          {contests.map(c => {
            const sum = getContestScoreSummary(c);
            const pct = sum.maxPoints > 0 ? Math.min(100, Math.round((sum.earnedPoints / sum.maxPoints) * 100)) : 0;
            const statusMeta =
              c.status === 'running'
                ? { label: 'Đang thi', color: 'var(--accent-cyan)', bg: 'rgba(56, 189, 248, 0.14)' }
                : c.status === 'finished'
                ? { label: 'Đã kết thúc', color: 'var(--accent-emerald)', bg: 'rgba(16, 185, 129, 0.14)' }
                : { label: 'Nháp', color: 'var(--accent-amber)', bg: 'rgba(245, 158, 11, 0.14)' };

            return (
              <div
                key={c.id}
                className="glass-card pcs-hub-card"
                data-testid={`personal-contest-card-${c.id}`}
                style={{
                  padding: '20px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '14px',
                  border: '1px solid var(--border-medium)',
                  transition: 'transform 180ms ease-out, box-shadow 180ms ease, border-color 180ms ease'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '10px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span className="badge" style={{ background: statusMeta.bg, color: statusMeta.color, fontWeight: 600, fontSize: '0.72rem' }}>
                        {statusMeta.label}
                      </span>
                      <span className="badge badge-secondary" style={{ fontSize: '0.7rem', fontWeight: 600 }}>
                        {c.scoringMode}
                      </span>
                      {c.requireFreopen && (
                        <span className="badge" style={{ fontSize: '0.68rem', background: 'rgba(245,158,11,0.14)', color: 'var(--accent-amber)' }}>
                          freopen
                        </span>
                      )}
                    </div>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Lock size={11} /> Chỉ mình bạn
                    </span>
                  </div>

                  <h3 style={{ margin: '0 0 6px 0', fontSize: '1.08rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    {c.title}
                  </h3>
                  {c.description && (
                    <p style={{ margin: '0 0 12px 0', fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {c.description}
                    </p>
                  )}

                  <div style={{ display: 'flex', gap: '12px', fontSize: '0.76rem', color: 'var(--text-muted)', marginBottom: '12px', flexWrap: 'wrap' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Layers size={13} /> <strong>{c.problems.length}</strong> bài tập
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Clock size={13} /> <strong>{c.durationMinutes}</strong> phút
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--accent-emerald)' }}>
                      <CheckCircle2 size={13} /> {sum.acCount}/{c.problems.length} AC
                    </span>
                  </div>

                  {/* Best Total Score Bar */}
                  <div style={{ background: 'var(--bg-surface-elevated)', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-subtle)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: 600, marginBottom: '6px' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Điểm cao nhất</span>
                      <span style={{ color: 'var(--primary)', fontFamily: 'var(--font-mono)' }}>
                        {sum.earnedPoints} / {sum.maxPoints}đ ({pct}%)
                      </span>
                    </div>
                    <div style={{ height: '6px', borderRadius: '999px', background: 'var(--border-subtle)', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: 'var(--ccj-primary-container, var(--primary))', borderRadius: '999px' }} />
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px', paddingTop: '10px', borderTop: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    data-testid={`btn-enter-contest-${c.id}`}
                    className="btn btn-primary btn-sm pcs-pressable"
                    style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontWeight: 600 }}
                    onClick={() => enterPersonalArena(c, false)}
                  >
                    <Play size={14} fill="currentColor" /> Vào Làm Bài
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm pcs-pressable"
                    onClick={() => openEditWizard(c)}
                    title="Chỉnh sửa kỳ thi cá nhân"
                    style={{ padding: '6px 10px' }}
                  >
                    <Edit3 size={14} />
                  </button>
                  {confirmDeleteContestId === c.id ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm pcs-pressable"
                        onClick={() => handleDeleteContest(c.id)}
                        style={{ padding: '4px 8px', fontSize: '0.72rem', background: '#dc2626', borderColor: '#b91c1c' }}
                      >
                        Xóa
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm pcs-pressable"
                        onClick={() => setConfirmDeleteContestId(null)}
                        style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                      >
                        Hủy
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm pcs-pressable"
                      onClick={() => setConfirmDeleteContestId(c.id)}
                      title="Xóa kỳ thi cá nhân"
                      style={{ padding: '6px 10px', color: 'var(--accent-rose)' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════ */}
      {/* 3-STEP PERSONAL CONTEST BUILDER WIZARD MODAL                        */}
      {/* ═══════════════════════════════════════════════════════════════════ */}
      {isWizardOpen && (
        <div
          ref={wizardRef}
          className="modal-overlay"
          data-testid="private-contest-wizard"
          onClick={() => setIsWizardOpen(false)}
          style={{ zIndex: 1300, padding: '18px' }}
        >
          <div
            className="glass-panel pcs-wizard-shell"
            onClick={e => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '940px',
              maxHeight: '90vh',
              display: 'flex',
              flexDirection: 'column',
              borderRadius: '20px',
              border: '1.5px solid var(--primary)',
              overflow: 'hidden'
            }}
          >
            {/* Modal Header + 3-Step Indicator */}
            <div style={{ padding: '18px 24px', borderBottom: '1px solid var(--border-medium)', background: 'var(--bg-surface-elevated)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <h3 style={{ margin: 0, fontSize: '1.18rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    {wizardDraft.id ? 'Chỉnh Sửa Kỳ Thi Cá Nhân' : 'Tạo Kỳ Thi Cá Nhân Mới'}
                  </h3>
                  <span className="badge" style={{ fontSize: '0.68rem', background: 'rgba(16, 185, 129, 0.14)', color: 'var(--accent-emerald)', fontWeight: 600 }}>
                    Riêng tư 100%
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                  {[
                    { step: 1 as const, label: 'Bước 1: Thiết Lập Kỳ Thi' },
                    { step: 2 as const, label: `Bước 2: Chọn & Tạo Đề (${wizardDraft.problems.length} bài)` },
                    { step: 3 as const, label: 'Bước 3: Xác Nhận & Thi Thử' }
                  ].map(s => (
                    <button
                      key={s.step}
                      type="button"
                      data-testid={`wizard-step-${s.step}`}
                      onClick={() => setWizardStep(s.step)}
                      className="pcs-pressable"
                      style={{
                        padding: '5px 12px',
                        borderRadius: '999px',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: `1.5px solid ${wizardStep === s.step ? 'var(--primary)' : 'var(--border-subtle)'}`,
                        background: wizardStep === s.step ? 'var(--primary)' : 'var(--bg-surface)',
                        color: wizardStep === s.step ? '#ffffff' : 'var(--text-secondary)'
                      }}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setIsWizardOpen(false)}
                style={{ padding: '6px' }}
                aria-label="Đóng"
              >
                <X size={16} />
              </button>
            </div>

            {/* Scrollable Modal Body */}
            <div style={{ flex: 1, overflowY: 'auto', overscrollBehavior: 'contain', padding: '20px 24px' }}>
              {/* STEP 1: CONTEST CONFIGURATION & 1-CLICK PRESETS */}
              {wizardStep === 1 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  <div>
                    <div style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px', textTransform: 'none' }}>
                      Chọn nhanh mẫu kỳ thi (1-Click Presets)
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                      <button
                        type="button"
                        data-testid="preset-blitz"
                        className="glass-card pcs-pressable"
                        onClick={() => applyWizardPreset('blitz')}
                        style={{ padding: '12px 14px', textAlign: 'left', cursor: 'pointer', border: '1px solid var(--border-medium)' }}
                      >
                        <div style={{ fontWeight: 600, color: 'var(--accent-cyan)', fontSize: '0.88rem' }}>Tốc Chiến 15p · 1 bài</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '3px' }}>Khởi động nhanh, chấm IOI, stdin/stdout</div>
                      </button>
                      <button
                        type="button"
                        data-testid="preset-practice"
                        className="glass-card pcs-pressable"
                        onClick={() => applyWizardPreset('practice')}
                        style={{ padding: '12px 14px', textAlign: 'left', cursor: 'pointer', border: '1px solid var(--border-medium)' }}
                      >
                        <div style={{ fontWeight: 600, color: 'var(--primary)', fontSize: '0.88rem' }}>Luyện Tập 45p · 2 bài</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '3px' }}>Chuẩn bài kiểm tra 1 tiết trên lớp</div>
                      </button>
                      <button
                        type="button"
                        data-testid="preset-hsg"
                        className="glass-card pcs-pressable"
                        onClick={() => applyWizardPreset('hsg')}
                        style={{ padding: '12px 14px', textAlign: 'left', cursor: 'pointer', border: '1px solid var(--border-medium)' }}
                      >
                        <div style={{ fontWeight: 600, color: 'var(--accent-amber)', fontSize: '0.88rem' }}>Mô Phỏng HSG 90p · 3 bài</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '3px' }}>Chuẩn đội tuyển HSG với freopen .INP/.OUT</div>
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '14px' }}>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                        TÊN KỲ THI CÁ NHÂN *
                      </label>
                      <input
                        type="text"
                        data-testid="wizard-title-input"
                        className="input-field"
                        style={{ width: '100%' }}
                        placeholder="VD: Ôn tập Quy Hoạch Động - Đề số 01"
                        value={wizardDraft.title}
                        onChange={e => setWizardDraft(prev => ({ ...prev, title: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                        THỜI LƯỢNG (PHÚT)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={360}
                        className="input-field"
                        style={{ width: '100%' }}
                        value={wizardDraft.durationMinutes}
                        onChange={e => setWizardDraft(prev => ({ ...prev, durationMinutes: Number(e.target.value) || 45 }))}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                      MÔ TẢ / MỤC TIÊU ÔN TẬP
                    </label>
                    <textarea
                      className="input-field"
                      rows={2}
                      style={{ width: '100%', resize: 'vertical' }}
                      placeholder="Ghi chú phạm vi kiến thức hoặc mục tiêu điểm"
                      value={wizardDraft.description}
                      onChange={e => setWizardDraft(prev => ({ ...prev, description: e.target.value }))}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                        CHẾ ĐỘ CHẤM ĐIỂM
                      </label>
                      <select
                        className="input-field"
                        style={{ width: '100%' }}
                        value={wizardDraft.scoringMode}
                        onChange={e => setWizardDraft(prev => ({ ...prev, scoringMode: e.target.value as any }))}
                      >
                        <option value="IOI">IOI (Tính điểm từng test • Điểm cao nhất)</option>
                        <option value="ACM">ACM/ICPC (AC trọn vẹn toàn bộ test)</option>
                        <option value="LIVE_BEST">LIVE_BEST (Luyện tập lấy bài tốt nhất)</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '6px' }}>
                        PHƯƠNG THỨC NHẬP / XUẤT (I/O)
                      </label>
                      <select
                        className="input-field"
                        style={{ width: '100%' }}
                        value={wizardDraft.requireFreopen ? 'freopen' : 'stdio'}
                        onChange={e => setWizardDraft(prev => ({ ...prev, requireFreopen: e.target.value === 'freopen' }))}
                      >
                        <option value="stdio">Chuẩn cin / cout (stdin / stdout)</option>
                        <option value="freopen">Đọc ghi tệp freopen (.INP / .OUT)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: MULTI-PROBLEM BUILDER (PUBLIC BANK + CUSTOM + DOCX/PDF IMPORT) */}
              {wizardStep === 2 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  {/* Selected Problems Tray */}
                  <div className="glass-card" style={{ padding: '14px 16px' }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>📋 Đề Thi Của Bạn Hiện Có ({wizardDraft.problems.length} bài)</span>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        Tổng điểm: {wizardDraft.problems.reduce((s, p) => s + (Number(p.points) || 100), 0)}đ
                      </span>
                    </div>

                    {wizardDraft.problems.length === 0 ? (
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '10px 0' }}>
                        Chưa có bài nào. Hãy chọn từ <strong>Kho Bài Tập Công Khai</strong> hoặc <strong>Tự Tạo / Import đề</strong> bên dưới!
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {wizardDraft.problems.map((p, idx) => (
                          <div
                            key={p.id}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: '10px',
                              padding: '8px 12px',
                              borderRadius: '10px',
                              background: 'var(--bg-surface-elevated)',
                              border: '1px solid var(--border-subtle)',
                              flexWrap: 'wrap'
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--primary)' }}>
                                #{idx + 1} {p.code}
                              </span>
                              <span style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-main)' }}>{p.title}</span>
                              <span className="badge" style={{ fontSize: '0.68rem', background: p.sourceProblemId ? 'rgba(56,189,248,0.14)' : 'rgba(168,85,247,0.14)', color: p.sourceProblemId ? 'var(--accent-cyan)' : '#a855f7' }}>
                                {p.sourceProblemId ? 'Kho công khai' : `${p.testCases.length} test tự tạo`}
                              </span>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <input
                                type="number"
                                min={10}
                                max={1000}
                                className="input-field"
                                style={{ width: '74px', padding: '3px 6px', fontSize: '0.76rem' }}
                                value={p.points}
                                title="Điểm tối đa của bài"
                                onChange={e => {
                                  const pts = Math.max(10, Number(e.target.value) || 100);
                                  setWizardDraft(prev => {
                                    const next = [...prev.problems];
                                    next[idx] = { ...next[idx], points: pts };
                                    return { ...prev, problems: next };
                                  });
                                }}
                              />
                              <button type="button" className="btn btn-outline btn-sm" style={{ padding: '4px 6px' }} disabled={idx === 0} onClick={() => handleMoveDraftProblem(idx, -1)}>
                                <ArrowUp size={12} />
                              </button>
                              <button type="button" className="btn btn-outline btn-sm" style={{ padding: '4px 6px' }} disabled={idx === wizardDraft.problems.length - 1} onClick={() => handleMoveDraftProblem(idx, 1)}>
                                <ArrowDown size={12} />
                              </button>
                              {!p.sourceProblemId && (
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  style={{ padding: '4px 6px' }}
                                  onClick={() => {
                                    setCustomForm(JSON.parse(JSON.stringify(p)));
                                    setEditingProblemIdx(idx);
                                    setWizardSubTab('custom');
                                  }}
                                >
                                  <Edit3 size={12} />
                                </button>
                              )}
                              <button type="button" className="btn btn-outline btn-sm" style={{ padding: '4px 6px', color: 'var(--accent-rose)' }} onClick={() => handleRemoveDraftProblem(idx)}>
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Source Sub-Tab Switcher */}
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      data-testid="wizard-tab-bank"
                      className={`btn btn-sm pcs-pressable ${wizardSubTab === 'bank' ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => setWizardSubTab('bank')}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
                    >
                      <BookOpen size={14} /> Chọn từ Kho Bài Tập Công Khai ({bankProblems.length})
                    </button>
                    <button
                      type="button"
                      data-testid="wizard-tab-custom"
                      className={`btn btn-sm pcs-pressable ${wizardSubTab === 'custom' ? 'btn-primary' : 'btn-outline'}`}
                      onClick={() => setWizardSubTab('custom')}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
                    >
                      <Sliders size={14} /> Tự Tạo Bài &amp; Testcase Riêng / Import .docx/.pdf
                    </button>
                  </div>

                  {/* SUB-TAB 1: PUBLIC PROBLEM BANK */}
                  {wizardSubTab === 'bank' && (
                    <div className="glass-card" style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', gap: '10px', marginBottom: '12px', flexWrap: 'wrap' }}>
                        <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
                          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                          <input
                            type="text"
                            className="input-field"
                            style={{ width: '100%', paddingLeft: '32px' }}
                            placeholder="Tìm theo mã bài, tên bài hoặc tag"
                            value={bankSearch}
                            onChange={e => setBankSearch(e.target.value)}
                          />
                        </div>
                        <select
                          className="input-field"
                          value={bankDifficulty}
                          onChange={e => setBankDifficulty(e.target.value as any)}
                        >
                          <option value="all">Mọi độ khó</option>
                          <option value="easy">Dễ (Easy)</option>
                          <option value="medium">Trung bình (Medium)</option>
                          <option value="hard">Khó (Hard)</option>
                        </select>
                      </div>

                      {loadingBank ? (
                        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                          Đang tải kho bài tập công khai...
                        </div>
                      ) : filteredBankProblems.length === 0 ? (
                        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                          Không tìm thấy bài tập công khai phù hợp. Bạn có thể chuyển sang tab <strong>Tự Tạo Bài &amp; Testcase Riêng</strong>!
                        </div>
                      ) : (
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '10px', maxHeight: '260px', overflowY: 'auto', overscrollBehavior: 'contain', paddingRight: '4px' }}>
                          {filteredBankProblems.slice(0, 60).map(p => {
                            const added = wizardDraft.problems.some(wp => wp.sourceProblemId === p.id);
                            return (
                              <div
                                key={p.id}
                                style={{
                                  padding: '10px 12px',
                                  borderRadius: '10px',
                                  background: 'var(--bg-surface-elevated)',
                                  border: `1px solid ${added ? 'var(--accent-emerald)' : 'var(--border-subtle)'}`,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  justifyContent: 'space-between',
                                  gap: '8px'
                                }}
                              >
                                <div>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.78rem', color: 'var(--primary)' }}>
                                      {p.code}
                                    </span>
                                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'none', fontWeight: 600 }}>
                                      {p.difficulty || 'easy'} • {p.points || 100}đ
                                    </span>
                                  </div>
                                  <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-main)', marginTop: '3px' }}>
                                    {p.title}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  data-testid={`bank-add-${p.id}`}
                                  disabled={added}
                                  className={`btn btn-sm pcs-pressable ${added ? 'btn-outline' : 'btn-primary'}`}
                                  onClick={() => handleAddBankProblem(p)}
                                  style={{ width: '100%', fontSize: '0.76rem', fontWeight: 600 }}
                                >
                                  {added ? '✓ Đã thêm vào đề' : '+ Thêm vào đề'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* SUB-TAB 2: CUSTOM PROBLEM + TESTCASES + DOCX/PDF IMPORT */}
                  {wizardSubTab === 'custom' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                      {/* DOCX / PDF Private Parser */}
                      <div className="glass-card" style={{ padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.86rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <FileText size={15} style={{ color: 'var(--accent-cyan)' }} /> Import Nhanh Từ File Đề (.docx / .pdf)
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                            Hệ thống tự tách bài &amp; ví dụ mẫu vào kỳ thi cá nhân riêng tư (không ghi vào kho bài tập chung của trường).
                          </div>
                          {parseFeedback && (
                            <div style={{ marginTop: '6px', fontSize: '0.76rem', fontWeight: 600, color: parseFeedback.ok ? 'var(--accent-emerald)' : 'var(--accent-rose)' }}>
                              {parseFeedback.text}
                            </div>
                          )}
                        </div>
                        <div>
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept=".docx,.doc,.pdf"
                            style={{ display: 'none' }}
                            onChange={e => {
                              const f = e.target.files?.[0];
                              if (f) void handleParseExamFile(f);
                              e.target.value = '';
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn-outline btn-sm pcs-pressable"
                            disabled={parsingExam}
                            onClick={() => fileInputRef.current?.click()}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
                          >
                            <Upload size={14} /> {parsingExam ? 'Đang tách đề...' : 'Chọn file .docx / .pdf'}
                          </button>
                        </div>
                      </div>

                      {/* Custom Problem Form */}
                      <div className="glass-card" style={{ padding: '16px' }}>
                        <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-main)', marginBottom: '12px' }}>
                          {editingProblemIdx !== null ? `Sửa Bài Tự Tạo #${editingProblemIdx + 1}` : 'Soạn Bài Tập & Bộ Test Tự Tạo'}
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr 90px 110px', gap: '10px', marginBottom: '10px' }}>
                          <div>
                            <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>MÃ BÀI</label>
                            <input
                              type="text"
                              className="input-field"
                              style={{ width: '100%', fontFamily: 'var(--font-mono)' }}
                              value={customForm.code}
                              onChange={e => setCustomForm(prev => ({ ...prev, code: e.target.value.toUpperCase() }))}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>TÊN BÀI TẬP *</label>
                            <input
                              type="text"
                              data-testid="custom-problem-title"
                              className="input-field"
                              style={{ width: '100%' }}
                              value={customForm.title}
                              onChange={e => setCustomForm(prev => ({ ...prev, title: e.target.value }))}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>ĐIỂM</label>
                            <input
                              type="number"
                              className="input-field"
                              style={{ width: '100%' }}
                              value={customForm.points}
                              onChange={e => setCustomForm(prev => ({ ...prev, points: Number(e.target.value) || 100 }))}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>TIME (MS)</label>
                            <input
                              type="number"
                              className="input-field"
                              style={{ width: '100%' }}
                              value={customForm.timeLimit}
                              onChange={e => setCustomForm(prev => ({ ...prev, timeLimit: Number(e.target.value) || 1000 }))}
                            />
                          </div>
                        </div>

                        <div style={{ marginBottom: '12px' }}>
                          <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>ĐỀ BÀI / GHI CHÚ</label>
                          <textarea
                            className="input-field"
                            rows={2}
                            style={{ width: '100%', resize: 'vertical' }}
                            value={customForm.description}
                            onChange={e => setCustomForm(prev => ({ ...prev, description: e.target.value }))}
                          />
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                          <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                            BỘ TEST CHẤM ({customForm.testCases.length})
                          </span>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() =>
                              setCustomForm(prev => ({
                                ...prev,
                                testCases: [
                                  ...prev.testCases,
                                  {
                                    id: `tc-${Date.now()}-${prev.testCases.length + 1}`,
                                    name: `Test ${String(prev.testCases.length + 1).padStart(2, '0')}`,
                                    input: '',
                                    expectedOutput: '',
                                    score: Math.round(100 / (prev.testCases.length + 1))
                                  }
                                ]
                              }))
                            }
                          >
                            <Plus size={12} /> Thêm Testcase
                          </button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', maxHeight: '210px', overflowY: 'auto', overscrollBehavior: 'contain' }}>
                          {customForm.testCases.map((tc, tIdx) => (
                            <div key={tc.id || tIdx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 70px 32px', gap: '8px', alignItems: 'start', padding: '8px', borderRadius: '8px', background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)' }}>
                              <textarea
                                className="input-field"
                                rows={2}
                                style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}
                                placeholder="Input"
                                value={tc.input}
                                onChange={e =>
                                  setCustomForm(prev => {
                                    const next = [...prev.testCases];
                                    next[tIdx] = { ...next[tIdx], input: e.target.value };
                                    return { ...prev, testCases: next };
                                  })
                                }
                              />
                              <textarea
                                className="input-field"
                                rows={2}
                                style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}
                                placeholder="Expected Output"
                                value={tc.expectedOutput}
                                onChange={e =>
                                  setCustomForm(prev => {
                                    const next = [...prev.testCases];
                                    next[tIdx] = { ...next[tIdx], expectedOutput: e.target.value };
                                    return { ...prev, testCases: next };
                                  })
                                }
                              />
                              <input
                                type="number"
                                className="input-field"
                                style={{ fontSize: '0.76rem' }}
                                value={tc.score}
                                title="Điểm test"
                                onChange={e =>
                                  setCustomForm(prev => {
                                    const next = [...prev.testCases];
                                    next[tIdx] = { ...next[tIdx], score: Number(e.target.value) || 0 };
                                    return { ...prev, testCases: next };
                                  })
                                }
                              />
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                style={{ padding: '5px', color: 'var(--accent-rose)' }}
                                onClick={() =>
                                  setCustomForm(prev => ({
                                    ...prev,
                                    testCases: prev.testCases.filter((_, i) => i !== tIdx)
                                  }))
                                }
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          ))}
                        </div>

                        <button
                          type="button"
                          data-testid="btn-add-custom-problem"
                          className="btn btn-primary btn-sm pcs-pressable"
                          onClick={handleSaveCustomProblemToDraft}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
                        >
                          <Plus size={14} /> {editingProblemIdx !== null ? 'Cập Nhật Bài Này' : 'Thêm Bài Tự Tạo Vào Đề'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: REVIEW & START */}
              {wizardStep === 3 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div className="glass-card" style={{ padding: '18px' }}>
                    <div style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--accent-emerald)', marginBottom: '4px' }}>
                      XÁC NHẬN PHÒNG THI CÁ NHÂN RIÊNG TƯ
                    </div>
                    <h3 style={{ margin: '0 0 6px 0', fontSize: '1.2rem', fontWeight: 600, color: 'var(--text-main)' }}>
                      {wizardDraft.title || '(Chưa đặt tên kỳ thi)'}
                    </h3>
                    <div style={{ display: 'flex', gap: '14px', fontSize: '0.82rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                      <span>⏱ Thời lượng: <strong>{wizardDraft.durationMinutes} phút</strong></span>
                      <span>📊 Chế độ: <strong>{wizardDraft.scoringMode}</strong></span>
                      <span>💻 I/O: <strong>{wizardDraft.requireFreopen ? 'freopen (.INP/.OUT)' : 'stdin / stdout'}</strong></span>
                      <span>📚 Tổng số bài: <strong>{wizardDraft.problems.length || 1} bài</strong></span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {(wizardDraft.problems.length > 0 ? wizardDraft.problems : [makeDefaultCustomProblem(0, wizardDraft.requireFreopen)]).map((p, idx) => (
                      <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', borderRadius: '10px', background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)' }}>
                        <div>
                          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--primary)', marginRight: '8px' }}>
                            Bài {idx + 1}: {p.code}
                          </span>
                          <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{p.title}</span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                          <span>{p.sourceProblemId ? 'Test chuẩn máy chủ' : `${p.testCases.length} test tự tạo`}</span>
                          <strong style={{ color: 'var(--primary)' }}>{p.points}đ</strong>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div style={{ padding: '14px 24px', borderTop: '1px solid var(--border-medium)', background: 'var(--bg-surface-elevated)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
              <div>
                {wizardStep > 1 && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm pcs-pressable"
                    onClick={() => setWizardStep((wizardStep - 1) as 1 | 2)}
                  >
                    ← Quay Lại Bước {wizardStep - 1}
                  </button>
                )}
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                {wizardStep < 3 ? (
                  <button
                    type="button"
                    data-testid="wizard-next-step"
                    className="btn btn-primary pcs-pressable"
                    onClick={() => setWizardStep((wizardStep + 1) as 2 | 3)}
                    style={{ fontWeight: 600 }}
                  >
                    Tiếp Tục Bước {wizardStep + 1} →
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      data-testid="btn-save-draft"
                      className="btn btn-outline pcs-pressable"
                      disabled={savingWizard}
                      onClick={() => handlePersistWizard(false)}
                    >
                      <Save size={15} /> Lưu Nháp
                    </button>
                    <button
                      type="button"
                      data-testid="btn-save-and-start"
                      className="btn btn-primary pcs-pressable"
                      disabled={savingWizard}
                      onClick={() => handlePersistWizard(true)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
                    >
                      <Play size={15} fill="currentColor" />
                      {savingWizard ? 'Đang tạo...' : 'Lưu & Bắt Đầu Thi Thử Ngay'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
