import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import { useCacheRevalidate } from '../../lib/apiCache';
import { saveDraft, loadDraft, clearDraft } from '../../lib/draftIdb';
import { Contest, Problem, ClassGroup, LeaderboardEntry, TestCase, User } from '../../types';
import { useNetwork } from '../../context/NetworkContext';
import { StatementViewer } from '../../components/StatementViewer';
import { ConfirmModal } from '../../components/ui';
import { ContestWizardModal } from '../../components/ContestWizard/ContestWizardModal';
import { ProjectorCardModal } from '../../components/ContestWizard/ProjectorCardModal';
import { WizardImportedProblem, WizardStepIndex } from '../../components/ContestWizard/types';
import {
  Trophy,
  Plus,
  Wifi,
  Globe,
  Clock,
  Play,
  StopCircle,
  Edit3,
  Trash2,
  X,
  Check,
  CheckCircle2,
  AlertTriangle,
  Users,
  Layers,
  ShieldAlert,
  School,
  Lock,
  Calendar,
  Timer,
  Eye,
  FileText,
  Search,
  Upload,
  Download,
  ExternalLink,
  FolderDown,
  Sparkles,
  RefreshCw,
  FolderUp,
  FileCheck,
  ChevronDown,
  ChevronRight,
  Printer,
  FileSpreadsheet,
  Save,
  Code2,
  Edit2,
  RotateCcw,
  Copy,
  Monitor,
  MoreHorizontal
} from 'lucide-react';

export const ContestManager: React.FC = () => {
  const { serverUrl, socket } = useNetwork();
  const [contests, setContests] = useState<Contest[]>([]);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [studentScopeSearch, setStudentScopeSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);
  const showToast = (type: 'success' | 'error', message: string) => setToast({ type, message });

  // Escape key dismissal for modals and dropdowns in ContestManager
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmDialog && !confirmBusy) setConfirmDialog(null);
      else if (showContestPasteModal) setShowContestPasteModal(false);
      else if (sampleModalOpen) setSampleModalOpen(false);
      else if (officialReportModal) setOfficialReportModal(null);
      else if (leaderboardContest) setLeaderboardContest(null);
      else if (pdfViewerModal) setPdfViewerModal(null);
      else if (tcModalProblem) setTcModalProblem(null);
      else if (quickManageContest) setQuickManageContest(null);
      else if (openRowMenuId) setOpenRowMenuId(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // Filter
  const [filterMode, setFilterMode] = useState<'all' | 'running' | 'upcoming' | 'ended' | 'offline' | 'online'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal Create / Edit Contest (4-Step Wizard + Projector Card)
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingContestId, setEditingContestId] = useState<string | null>(null);
  const [wizardStep, setWizardStep] = useState<WizardStepIndex>(1);
  const [projectorContest, setProjectorContest] = useState<Contest | null>(null);
  const [formContest, setFormContest] = useState<Partial<Contest>>({
    title: '',
    description: '',
    mode: 'offline', // Default to Offline LAN
    scopeType: 'ALL',
    targetGrades: [],
    targetClasses: [],
    targetStudents: [],
    classIds: [],
    problemIds: [],
    durationMinutes: 45,
    startTime: new Date().toISOString().slice(0, 16),
    endTime: new Date(Date.now() + 45 * 60 * 1000).toISOString().slice(0, 16),
    manualEndOnly: true,
    status: 'running',
    gradingMode: 'direct',
    freezeScoreboardMinutes: 15,
    pinCode: '',
    requireFreopen: false,
    allowReopen: true,
    ipWhitelist: '',
    antiCheat: {
      preventTabSwitch: true,
      maxTabViolations: 3,
      preventCopyPaste: true,
      matchDevice: false
    },
    memoryLimit: 256,
    category: 'regular',
    scoringMode: 'LIVE_BEST'
  });

  // Teacher "Preview as Student" Modal State
  const [previewContestData, setPreviewContestData] = useState<{
    title: string;
    description?: string;
    durationMinutes: number;
    mode: 'offline' | 'online';
    scoringMode?: string;
    ioMode?: string;
    pinCode?: string;
    antiCheat?: { preventTabSwitch?: boolean; maxTabViolations?: number; preventCopyPaste?: boolean; matchDevice?: boolean };
    pdfUrl?: string;
    pdfFileName?: string;
    statementHtml?: string;
    problems: Array<{
      id: string;
      code: string;
      title: string;
      points: number;
      timeLimit: number;
      memoryLimit: number;
      statement?: string;
      samples?: Array<{ input: string; output: string }>;
      pdfUrl?: string;
      pdfFileName?: string;
    }>;
  } | null>(null);
  const [previewTab, setPreviewTab] = useState<'lobby' | 'arena'>('lobby');
  const [previewProblemIdx, setPreviewProblemIdx] = useState<number>(0);

  // Contest-Level PDF Attachment State
  const [pendingContestPdf, setPendingContestPdf] = useState<{ name: string; base64: string } | null>(null);
  const [removeContestPdf, setRemoveContestPdf] = useState<boolean>(false);
  const [showContestPdfPreview, setShowContestPdfPreview] = useState<boolean>(false);
  const contestPdfInputRef = useRef<HTMLInputElement | null>(null);

  // Contest Reform Auto-Fill State
  const [isReformingContest, setIsReformingContest] = useState(false);
  const [reformContestSuccess, setReformContestSuccess] = useState<string | null>(null);
  const [showContestPasteModal, setShowContestPasteModal] = useState(false);
  const [contestPasteText, setContestPasteText] = useState('');
  const reformContestFileInputRef = useRef<HTMLInputElement | null>(null);

  // Folder-based Test Cases & Parser v2 Problems State
  const [importedFolderProblems, setImportedFolderProblems] = useState<WizardImportedProblem[]>([]);
  const [sampleInputs, setSampleInputs] = useState<Record<string, { input: string; output: string; explanation?: string }>>({});
  const [folderErrors, setFolderErrors] = useState<string[]>([]);
  const [folderSuccessMsg, setFolderSuccessMsg] = useState<string | null>(null);
  const [expandedProblemCodes, setExpandedProblemCodes] = useState<Set<string>>(new Set());
  const [isReadingFolder, setIsReadingFolder] = useState<boolean>(false);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Selector tab for adding problems inside Contest Modal
  const [problemPickerTab, setProblemPickerTab] = useState<'selected' | 'create_direct' | 'existing'>('selected');
  const [problemSearchQuery, setProblemSearchQuery] = useState('');

  // Direct Problem Creation State (Tạo bài tập & nạp test case ngay trong kỳ thi)
  const [directProb, setDirectProb] = useState<{
    code: string;
    title: string;
    difficulty: 'Dễ' | 'Trung bình' | 'Khó';
    points: number;
    timeLimit: number;
    memoryLimit: number;
    description: string;
  }>({
    code: '',
    title: '',
    difficulty: 'Trung bình',
    points: 100,
    timeLimit: 1000,
    memoryLimit: 256,
    description: '### Đề bài\n\n### Dữ liệu vào (Input)\n- Nhập từ bàn phím hoặc file\n\n### Dữ liệu ra (Output)\n- In ra màn hình hoặc file\n'
  });
  const [directProbPdf, setDirectProbPdf] = useState<{ name: string; base64: string } | null>(null);
  const directProbPdfRef = useRef<HTMLInputElement | null>(null);
  const [directTestCases, setDirectTestCases] = useState<TestCase[]>([]);
  const [isAddingTestCase, setIsAddingTestCase] = useState(false);
  const [newTcForm, setNewTcForm] = useState<{
    name: string;
    input: string;
    expectedOutput: string;
    isSample: boolean;
    score: number;
  }>({
    name: '',
    input: '',
    expectedOutput: '',
    isSample: false,
    score: 25
  });
  const [savingDirectProb, setSavingDirectProb] = useState(false);

  // Dedicated Test Case Manager Modal for any problem
  const [tcModalProblem, setTcModalProblem] = useState<Problem | null>(null);
  const [tcList, setTcList] = useState<TestCase[]>([]);
  const [savingTcList, setSavingTcList] = useState(false);
  const [tcSaveSuccess, setTcSaveSuccess] = useState(false);
  const [isAddingTcToModal, setIsAddingTcToModal] = useState(false);
  const [modalNewTc, setModalNewTc] = useState<{
    name: string;
    input: string;
    expectedOutput: string;
    isSample: boolean;
    score: number;
  }>({
    name: '',
    input: '',
    expectedOutput: '',
    isSample: false,
    score: 20
  });

  // Sample Tests from 'TEST/' folder modal state
  const [sampleModalOpen, setSampleModalOpen] = useState(false);
  const [sampleProblems, setSampleProblems] = useState<any[]>([]);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [importingSample, setImportingSample] = useState(false);
  const [sampleImportMsg, setSampleImportMsg] = useState('');

  // In-App PDF Fullscreen / Modal Viewer
  const [pdfViewerModal, setPdfViewerModal] = useState<{ title: string; url: string; fileName?: string; statementHtml?: string } | null>(null);

  // Quick Problem Manager for a Contest directly from Main Cards
  const [isSavingContest, setIsSavingContest] = useState(false);
  const [quickManageContest, setQuickManageContest] = useState<Contest | null>(null);

  // Modal Contest Leaderboard
  const [leaderboardContest, setLeaderboardContest] = useState<Contest | null>(null);
  const [contestScores, setContestScores] = useState<LeaderboardEntry[]>([]);
  const [loadingScores, setLoadingScores] = useState(false);

  // Modal Official Report (Tạo Bảng Điểm - Chỉ REAL, 4 cột STT, HỌ VÀ TÊN, LỚP, ĐIỂM)
  const [officialReportModal, setOfficialReportModal] = useState<any | null>(null);
  const [loadingOfficialReport, setLoadingOfficialReport] = useState(false);
  const [isEditingReport, setIsEditingReport] = useState(false);
  const [savingReport, setSavingReport] = useState(false);

  useEffect(() => {
    fetchInitialData();

    if (socket) {
      socket.on('contest:created', (newContest: Contest) => {
        setContests(prev => [newContest, ...prev]);
      });

      socket.on('contest:updated', (updated: Contest) => {
        setContests(prev => prev.map(c => c.id === updated.id ? updated : c));
        if (quickManageContest && quickManageContest.id === updated.id) {
          setQuickManageContest(updated);
        }
      });

      socket.on('contest:deleted', (data: { id: string }) => {
        setContests(prev => prev.filter(c => c.id !== data.id));
      });

      socket.on('problems:update', (updatedProb: Problem) => {
        setProblems(prev => {
          const exists = prev.some(p => p.id === updatedProb.id);
          return exists ? prev.map(p => p.id === updatedProb.id ? updatedProb : p) : [...prev, updatedProb];
        });
      });

      return () => {
        socket.off('contest:created');
        socket.off('contest:updated');
        socket.off('contest:deleted');
        socket.off('problems:update');
      };
    }
  }, [serverUrl, socket]);

  const fetchInitialData = async (forceRefresh = false, silent = false) => {
    try {
      const q = forceRefresh ? '?refresh=true' : '';
      const reqInit = forceRefresh ? { headers: { 'X-Bypass-Cache': '1' } } : undefined;
      const [resContests, resProblems, resClasses, resUsers] = await Promise.all([
        apiFetch(`${serverUrl}/api/contests${q}`, reqInit),
        apiFetch(`${serverUrl}/api/problems${q}`, reqInit),
        apiFetch(`${serverUrl}/api/classes`, reqInit),
        apiFetch(`${serverUrl}/api/users`, reqInit)
      ]);

      if (resContests.ok) setContests(await resContests.json());
      if (resProblems.ok) setProblems(await resProblems.json());
      if (resClasses.ok) {
        const cData = await resClasses.json();
        const sorted = Array.isArray(cData) ? [...cData].sort((a, b) => {
          const numA = parseInt(String(a.name || '').match(/^(\d+)/)?.[1] || (a.grade != null ? String(a.grade) : '999'), 10);
          const numB = parseInt(String(b.name || '').match(/^(\d+)/)?.[1] || (b.grade != null ? String(b.grade) : '999'), 10);
          if (numA !== numB) return numA - numB;
          return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' });
        }) : [];
        setClasses(sorted);
      }
      if (resUsers.ok) setUsers(await resUsers.json());
    } catch (e) {
      console.error(e);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useCacheRevalidate(
    ['/api/contests', '/api/problems', '/api/classes', '/api/users'],
    () => {
      void fetchInitialData(false, true);
    },
    '/teacher/contests'
  );

  // Auto-save Contest Draft State
  const [draftStatus, setDraftStatus] = useState<string>('Đã lưu nháp');
  const [hasRestoredDraft, setHasRestoredDraft] = useState<boolean>(false);
  const draftTimerRef = useRef<any>(null);

  // Auto-save contest draft to IndexedDB when form fields change (only during Create mode)
  useEffect(() => {
    if (!isModalOpen || editingContestId) return;
    if (!formContest.title && importedFolderProblems.length === 0 && !pendingContestPdf) return;

    setDraftStatus('⏳ Đang lưu...');
    if (draftTimerRef.current) clearTimeout(draftTimerRef.current);

    draftTimerRef.current = setTimeout(async () => {
      try {
        const payload = {
          formContest,
          importedFolderProblems,
          pendingContestPdf,
          savedAt: new Date().toISOString()
        };
        const res = await saveDraft('schooljudge_contest_draft', payload);
        const now = new Date();
        const pad = (n: number) => n < 10 ? '0' + n : n;
        const badge = res.storage === 'indexeddb' ? 'IDB' : res.storage === 'localStorage' ? 'LS' : 'RAM';
        setDraftStatus(`💾 Đã lưu (${badge}) ${pad(now.getHours())}:${pad(now.getMinutes())}`);
      } catch {
        setDraftStatus('⚠ Không thể lưu');
      }
    }, 650);

    return () => {
      if (draftTimerRef.current) clearTimeout(draftTimerRef.current);
    };
  }, [formContest, importedFolderProblems, pendingContestPdf, isModalOpen, editingContestId]);

  // Warn on page unload if unsaved changes exist
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isModalOpen && !editingContestId && (formContest.title || importedFolderProblems.length > 0)) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isModalOpen, editingContestId, formContest.title, importedFolderProblems.length]);

  const handleManualSaveDraft = async () => {
    try {
      const payload = {
        formContest,
        importedFolderProblems,
        pendingContestPdf,
        savedAt: new Date().toISOString()
      };
      await saveDraft('schooljudge_contest_draft', payload);
      const now = new Date();
      const pad = (n: number) => n < 10 ? '0' + n : n;
      setDraftStatus(`💾 Đã lưu (IDB) ${pad(now.getHours())}:${pad(now.getMinutes())}`);
      showToast('success', `✓ Đã lưu bản nháp kỳ thi vào IndexedDB lúc ${pad(now.getHours())}:${pad(now.getMinutes())}!`);
    } catch {
      showToast('error', 'Không thể lưu bản nháp vào bộ nhớ trình duyệt.');
    }
  };

  const handleClearDraft = () => {
    setConfirmDialog({
      title: 'Xóa bản nháp kỳ thi',
      message: 'Bạn có chắc chắn muốn XÓA BẢN NHÁP này? Toàn bộ thông tin kỳ thi và các bài tập chưa tạo sẽ bị xóa.',
      onConfirm: async () => {
        await clearDraft('schooljudge_contest_draft');
        setHasRestoredDraft(false);
        await handleOpenCreateModal(true);
      }
    });
  };

  const handleCloseModalWithCheck = () => {
    if (!editingContestId && (formContest.title || importedFolderProblems.length > 0)) {
      setConfirmDialog({
        title: 'Đóng cửa sổ tạo kỳ thi',
        message: 'Bản nháp của bạn đã được tự động lưu vào IndexedDB. Bạn có chắc muốn đóng cửa sổ?',
        onConfirm: () => {
          setIsModalOpen(false);
          setEditingContestId(null);
        }
      });
    } else {
      setIsModalOpen(false);
      setEditingContestId(null);
    }
  };

  const handleOpenCreateModal = async (forceFresh = false) => {
    const now = new Date();
    const duration = 45;
    const end = new Date(now.getTime() + duration * 60 * 1000);
    const formatDT = (d: Date) => {
      const pad = (n: number) => n < 10 ? '0' + n : n;
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    setEditingContestId(null);
    setWizardStep(1);

    // Try loading saved draft from IndexedDB (with legacy localStorage fallback)
    if (!forceFresh) {
      const parsed = await loadDraft<any>('schooljudge_contest_draft');
      if (parsed && (parsed.formContest?.title || (parsed.importedFolderProblems && parsed.importedFolderProblems.length > 0))) {
        setFormContest(parsed.formContest);
        setImportedFolderProblems(parsed.importedFolderProblems || []);
        setPendingContestPdf(parsed.pendingContestPdf || null);
        setRemoveContestPdf(false);
        setShowContestPdfPreview(false);
        setFolderErrors([]);
        setFolderSuccessMsg(null);
        setExpandedProblemCodes(new Set((parsed.importedFolderProblems || []).map((p: any) => p.code)));
        setProblemPickerTab('selected');
        setHasRestoredDraft(true);
        const dTime = parsed.savedAt ? new Date(parsed.savedAt) : new Date();
        const pad = (n: number) => n < 10 ? '0' + n : n;
        setDraftStatus(`Khôi phục IDB (${pad(dTime.getHours())}:${pad(dTime.getMinutes())})`);
        setIsModalOpen(true);
        return;
      }
    }

    setHasRestoredDraft(false);
    setDraftStatus('Bản nháp mới');
    setFormContest({
      title: '',
      description: '',
      totalScore: 100,
      mode: 'offline',
      scopeType: 'ALL',
      targetGrades: [],
      targetClasses: [],
      targetStudents: [],
      classIds: [],
      problemIds: [],
      durationMinutes: 45,
      startTime: formatDT(now),
      endTime: formatDT(end),
      manualEndOnly: true,
      status: 'running',
      gradingMode: 'direct',
      freezeScoreboardMinutes: 15,
      pinCode: '',
      hideTestDetailsForStudents: true,
      requireFreopen: false,
      allowReopen: true,
      ipWhitelist: '',
      antiCheat: {
        preventTabSwitch: true,
        maxTabViolations: 3,
        preventCopyPaste: true,
        matchDevice: false
      },
      memoryLimit: 256,
      category: 'regular',
      scoringMode: 'LIVE_BEST'
    });
    setPendingContestPdf(null);
    setRemoveContestPdf(false);
    setShowContestPdfPreview(false);
    setImportedFolderProblems([]);
    setFolderErrors([]);
    setFolderSuccessMsg(null);
    setExpandedProblemCodes(new Set());
    setProblemPickerTab('selected');
    setIsModalOpen(true);
  };

  const openPreviewFromContest = (c: Contest) => {
    const mappedProblems = (c.problemIds || []).map((pid) => {
      const p = problems.find((item) => item.id === pid || item.code === pid);
      return {
        id: pid,
        code: p?.code || pid,
        title: p?.title || p?.code || pid,
        points: p?.points || 100,
        timeLimit: p?.timeLimit || 1000,
        memoryLimit: p?.memoryLimit || c.memoryLimit || 256,
        statement: p?.statement || '',
        samples: p?.samples || [],
        pdfUrl: p?.pdfUrl ? `${serverUrl}${p.pdfUrl}` : undefined,
        pdfFileName: p?.pdfFileName,
      };
    });
    setPreviewContestData({
      title: c.title,
      description: c.description,
      durationMinutes: c.durationMinutes || 45,
      mode: c.mode || 'offline',
      scoringMode: c.scoringMode,
      ioMode: c.ioMode || 'stdin',
      pinCode: c.pinCode,
      antiCheat: c.antiCheat,
      pdfUrl: c.pdfUrl ? `${serverUrl}${c.pdfUrl}` : undefined,
      pdfFileName: c.pdfFileName,
      statementHtml: c.statementHtml,
      problems: mappedProblems,
    });
    setPreviewTab('lobby');
    setPreviewProblemIdx(0);
  };

  const openPreviewFromDraft = () => {
    const draftProbs = importedFolderProblems.length > 0
      ? importedFolderProblems.map((fp, idx) => ({
          id: fp.id || `draft-${idx}`,
          code: fp.code || `BAI${idx + 1}`,
          title: fp.title || fp.code || `Bài ${idx + 1}`,
          points: fp.points || 100,
          timeLimit: fp.timeLimit ? fp.timeLimit * 1000 : 1000,
          memoryLimit: fp.memoryLimit || formContest.memoryLimit || 256,
          statement: fp.statement || fp.description || '',
          samples: (fp.samples || []).map((s) => ({ input: s.input, output: s.output })),
          pdfUrl: undefined,
          pdfFileName: undefined,
        }))
      : (formContest.problemIds || []).map((pid) => {
          const p = problems.find((item) => item.id === pid || item.code === pid);
          return {
            id: pid,
            code: p?.code || pid,
            title: p?.title || p?.code || pid,
            points: p?.points || 100,
            timeLimit: p?.timeLimit || 1000,
            memoryLimit: p?.memoryLimit || formContest.memoryLimit || 256,
            statement: p?.statement || '',
            samples: p?.samples || [],
            pdfUrl: p?.pdfUrl ? `${serverUrl}${p.pdfUrl}` : undefined,
            pdfFileName: p?.pdfFileName,
          };
        });

    const editingTarget = editingContestId ? contests.find((c) => c.id === editingContestId) : undefined;
    const draftPdfUrl = pendingContestPdf
      ? pendingContestPdf.base64
      : (!removeContestPdf && editingTarget?.pdfUrl ? `${serverUrl}${editingTarget.pdfUrl}` : undefined);

    setPreviewContestData({
      title: formContest.title?.trim() || 'Kỳ thi chưa đặt tên (Bản nháp)',
      description: formContest.description,
      durationMinutes: formContest.durationMinutes || 45,
      mode: (formContest.mode as 'offline' | 'online') || 'offline',
      scoringMode: formContest.scoringMode,
      ioMode: formContest.requireFreopen ? 'freopen' : 'stdin',
      pinCode: formContest.pinCode,
      antiCheat: formContest.antiCheat,
      pdfUrl: draftPdfUrl,
      pdfFileName: pendingContestPdf?.name || (!removeContestPdf ? editingTarget?.pdfFileName : undefined),
      statementHtml: editingTarget?.statementHtml,
      problems: draftProbs,
    });
    setPreviewTab('lobby');
    setPreviewProblemIdx(0);
  };

  const handleOpenEditModal = (c: Contest) => {
    const formatDT = (iso: any) => {
      try {
        if (!iso) return '';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '';
        const pad = (n: number) => n < 10 ? '0' + n : n;
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      } catch (e) {
        return '';
      }
    };

    const contestTotal = c.totalScore || 100;
    const derivedScope = c.scopeType || (
      (c.candidateIds && c.candidateIds.length > 0) ? 'STUDENT' :
      (c.targetGrades && c.targetGrades.length > 0) ? 'GRADE' :
      (c.classIds && c.classIds.length > 0) ? 'CLASS' : 'ALL'
    );
    setEditingContestId(c.id);
    setFormContest({
      ...c,
      scopeType: derivedScope,
      targetGrades: c.targetGrades || [],
      targetClasses: c.targetClasses || c.classIds || [],
      targetStudents: c.targetStudents || c.candidateIds || [],
      classIds: c.targetClasses || c.classIds || [],
      candidateIds: c.targetStudents || c.candidateIds || [],
      totalScore: contestTotal,
      startTime: formatDT(c.startTime),
      endTime: formatDT(c.endTime),
      hideTestDetailsForStudents: c.hideTestDetailsForStudents ?? true,
      requireFreopen: c.requireFreopen ?? false,
      allowReopen: c.allowReopen ?? true,
      manualEndOnly: c.manualEndOnly !== false,
      ipWhitelist: c.ipWhitelist || '',
      memoryLimit: c.memoryLimit || 256,
      category: c.category || 'regular',
      scoringMode: c.scoringMode || 'LIVE_BEST'
    });
    setPendingContestPdf(null);
    setRemoveContestPdf(false);
    setShowContestPdfPreview(false);

    // Map existing problems into importedFolderProblems for table display
    const contestProbs = (c.problems && c.problems.length > 0)
      ? c.problems
      : (c.problemIds || []).map(pId => problems.find(p => p.id === pId || p.code === pId)).filter(Boolean) as Problem[];

    const basePts = Math.floor(contestTotal / (contestProbs.length || 1));
    const remPts = contestTotal - (basePts * (contestProbs.length || 1));

    const mappedProblems = contestProbs.map((p, pIdx) => {
      const rawCount = p.testCount !== undefined ? p.testCount : (p.testCases || []).length;
      const tcs = (Array.isArray(p.testCases) && p.testCases.length > 0)
        ? p.testCases.map((tc, idx) => ({
            name: tc.name || `test${String(idx + 1).padStart(2, '0')}`,
            input: tc.input || '',
            expectedOutput: tc.expectedOutput || '',
            points: tc.score !== undefined ? tc.score : (tc.points !== undefined ? tc.points : Math.round((p.points || 100) / (p.testCases?.length || 1)))
          }))
        : Array.from({ length: rawCount }, (_, idx) => ({
            name: `test${String(idx + 1).padStart(2, '0')}`,
            input: '',
            expectedOutput: '',
            points: Math.round((p.points || 100) / (rawCount || 1))
          }));

      const defaultPts = pIdx === contestProbs.length - 1 ? (basePts + remPts) : basePts;
      return {
        id: p.id,
        code: p.code.toLowerCase(),
        title: p.title || p.code,
        points: p.points || defaultPts,
        timeLimit: Math.round(((p.timeLimit || 1000) / 1000) * 10) / 10,
        memoryLimit: p.memoryLimit || 256,
        ioMode: p.ioMode || (c.requireFreopen ? 'freopen' : 'stdin'),
        inputFile: p.inputFile || `${p.code.toLowerCase()}.inp`,
        outputFile: p.outputFile || `${p.code.toLowerCase()}.out`,
        samples: Array.isArray(p.samples) ? p.samples : [],
        testCases: tcs,
        testCount: rawCount,
        isExisting: true,
        status: 'valid' as const
      };
    });
    setImportedFolderProblems(mappedProblems);
    setFolderErrors([]);
    setFolderSuccessMsg(null);
    setExpandedProblemCodes(new Set(mappedProblems.map(p => p.code)));
    setProblemPickerTab('selected');
    setWizardStep(1);
    setIsModalOpen(true);
  };

  const handleCloneContest = (c: Contest) => {
    const now = new Date();
    const duration = c.durationMinutes || 45;
    const end = new Date(now.getTime() + duration * 60 * 1000);
    const formatDT = (d: Date) => {
      const pad = (n: number) => n < 10 ? '0' + n : n;
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    const contestTotal = c.totalScore || 100;
    const derivedScope = c.scopeType || (
      (c.candidateIds && c.candidateIds.length > 0) ? 'STUDENT' :
      (c.targetGrades && c.targetGrades.length > 0) ? 'GRADE' :
      (c.classIds && c.classIds.length > 0) ? 'CLASS' : 'ALL'
    );

    const contestProbs = (c.problems && c.problems.length > 0)
      ? c.problems
      : (c.problemIds || []).map(pId => problems.find(p => p.id === pId || p.code === pId)).filter(Boolean) as Problem[];

    const basePts = Math.floor(contestTotal / (contestProbs.length || 1));
    const remPts = contestTotal - (basePts * (contestProbs.length || 1));

    const mappedProblems: WizardImportedProblem[] = contestProbs.map((p, pIdx) => {
      const rawCount = p.testCount !== undefined ? p.testCount : (p.testCases || []).length;
      const tcs = (Array.isArray(p.testCases) && p.testCases.length > 0)
        ? p.testCases.map((tc, idx) => ({
            name: tc.name || `test${String(idx + 1).padStart(2, '0')}`,
            input: tc.input || '',
            expectedOutput: tc.expectedOutput || '',
            points: tc.score ?? tc.points ?? Math.round((p.points || 100) / (p.testCases?.length || 1))
          }))
        : [];
      const defaultPts = pIdx === contestProbs.length - 1 ? (basePts + remPts) : basePts;
      return {
        id: p.id,
        code: p.code.toLowerCase(),
        title: p.title || p.code,
        description: p.description || '',
        points: p.points || defaultPts,
        timeLimit: Math.round(((p.timeLimit || 1000) / 1000) * 10) / 10,
        memoryLimit: p.memoryLimit || 256,
        ioMode: p.ioMode || (c.requireFreopen ? 'freopen' : 'stdin'),
        inputFile: p.inputFile || `${p.code.toLowerCase()}.inp`,
        outputFile: p.outputFile || `${p.code.toLowerCase()}.out`,
        samples: Array.isArray(p.samples) ? p.samples : [],
        testCases: tcs,
        testCount: rawCount,
        isExisting: true,
        status: 'valid'
      };
    });

    setEditingContestId(null);
    setHasRestoredDraft(false);
    setDraftStatus('Nhân bản từ kỳ thi cũ');
    setFormContest({
      ...c,
      id: undefined,
      title: `${c.title} (Bản sao)`,
      scopeType: derivedScope,
      targetGrades: [...(c.targetGrades || [])],
      targetClasses: [...(c.targetClasses || c.classIds || [])],
      targetStudents: [...(c.targetStudents || c.candidateIds || [])],
      classIds: [...(c.targetClasses || c.classIds || [])],
      candidateIds: [...(c.targetStudents || c.candidateIds || [])],
      totalScore: contestTotal,
      durationMinutes: duration,
      startTime: formatDT(now),
      endTime: formatDT(end),
      pinCode: '',
      status: 'running',
      pdfUrl: undefined,
      pdfFileName: undefined
    });
    setPendingContestPdf(null);
    setRemoveContestPdf(false);
    setImportedFolderProblems(mappedProblems);
    setFolderErrors([]);
    setFolderSuccessMsg(null);
    setWizardStep(1);
    setIsModalOpen(true);
  };

  // Synchronization of durationMinutes, startTime, and endTime
  const handleDurationChange = (newVal: number) => {
    const dur = Math.max(1, Number(newVal) || 1);
    setFormContest(prev => {
      const startD = prev.startTime ? new Date(prev.startTime) : new Date();
      const currentEndD = prev.endTime ? new Date(prev.endTime) : null;
      let endStr = prev.endTime;
      if (!currentEndD || isNaN(currentEndD.getTime()) || currentEndD.getTime() <= startD.getTime()) {
        const newEnd = new Date(startD.getTime() + dur * 60 * 1000);
        const pad = (n: number) => n < 10 ? '0' + n : n;
        endStr = `${newEnd.getFullYear()}-${pad(newEnd.getMonth() + 1)}-${pad(newEnd.getDate())}T${pad(newEnd.getHours())}:${pad(newEnd.getMinutes())}`;
      }
      return {
        ...prev,
        durationMinutes: dur,
        endTime: endStr
      };
    });
  };

  const handleStartTimeChange = (startStr: string) => {
    const startD = startStr ? new Date(startStr) : new Date();
    setFormContest(prev => {
      const dur = Math.max(1, Number(prev.durationMinutes) || 45);
      const currentEndD = prev.endTime ? new Date(prev.endTime) : null;
      let endStr = prev.endTime;
      if (!currentEndD || isNaN(currentEndD.getTime()) || currentEndD.getTime() <= startD.getTime()) {
        const newEnd = new Date(startD.getTime() + dur * 60 * 1000);
        const pad = (n: number) => n < 10 ? '0' + n : n;
        endStr = `${newEnd.getFullYear()}-${pad(newEnd.getMonth() + 1)}-${pad(newEnd.getDate())}T${pad(newEnd.getHours())}:${pad(newEnd.getMinutes())}`;
      }
      return {
        ...prev,
        startTime: startStr,
        endTime: endStr
      };
    });
  };

  const handleEndTimeChange = (endStr: string) => {
    setFormContest(prev => ({
      ...prev,
      endTime: endStr
    }));
  };

  // Contest PDF / Statement Handlers
  const handleContestPdfSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedExts = ['.pdf', '.docx', '.doc', '.png', '.jpg', '.jpeg', '.webp', '.bmp', '.txt', '.md'];
    const isAllowed = allowedExts.some(ext => file.name.toLowerCase().endsWith(ext));
    if (!isAllowed) {
      showToast('error', 'Vui lòng chọn file đề bài hợp lệ (PDF, Word .docx/.doc, Ảnh .png/.jpg, Văn bản .txt/.md)');
      return;
    }
    try {
      const reader = new FileReader();
      reader.onload = () => {
        setPendingContestPdf({
          name: file.name,
          base64: reader.result as string
        });
        setRemoveContestPdf(false);
        // Giữ giao diện ổn định, không ép mở viewer tự động
        setShowContestPdfPreview(false);
      };
      reader.onerror = () => {
        showToast('error', 'Không thể đọc file đề bài đã chọn. Vui lòng thử lại với file khác.');
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      showToast('error', 'Đã xảy ra lỗi khi đọc file đề: ' + (err?.message || 'Lỗi không xác định'));
    }
  };

  const applyReformContestData = (data: any, fileName?: string, base64?: string) => {
    if (!data || !data.contest) return;

    // 1. Fill contest basic info
    const hasFreopenProb = Array.isArray(data.problems) && data.problems.some((p: any) => p.requireFreopen || p.ioMode === 'file' || p.ioMode === 'freopen');
    setFormContest(prev => ({
      ...prev,
      title: data.contest.title || prev.title,
      durationMinutes: data.contest.durationMinutes || prev.durationMinutes,
      totalScore: data.contest.totalScore || prev.totalScore,
      requireFreopen: hasFreopenProb,
      ioMode: hasFreopenProb ? 'freopen' : 'stdin'
    }));

    if (fileName && base64) {
      setPendingContestPdf({ name: fileName, base64 });
      setRemoveContestPdf(false);
      setShowContestPdfPreview(true);
    }

    // 2. Fill problems into importedFolderProblems (preserving v2 warnings, confidence, sampleCode, ioMode)
    if (Array.isArray(data.problems) && data.problems.length > 0) {
      const mappedProblems: WizardImportedProblem[] = data.problems.map((p: any) => {
        const testCases = (Array.isArray(p.samples) && p.samples.length > 0)
          ? p.samples.map((s: any, idx: number) => ({
              name: `test${String(idx + 1).padStart(2, '0')}`,
              input: s.input || '',
              expectedOutput: s.output || '',
              points: Math.round((p.points || 5) / p.samples.length)
            }))
          : [
              {
                name: 'test01',
                input: '1',
                expectedOutput: '1',
                points: p.points || 5
              }
            ];

        const probFreopen = Boolean(p.requireFreopen || p.ioMode === 'file' || p.ioMode === 'freopen');
        const normalizedWarnings = Array.isArray(p.parseWarnings)
          ? p.parseWarnings
          : (Array.isArray(p.warnings) ? p.warnings : []);
        const normalizedSamples = Array.isArray(p.samples) ? p.samples : [];
        return {
          code: p.code,
          title: p.title,
          description: p.description || p.statementMarkdown || '',
          statement: p.statement || '',
          statementHtml: p.statementHtml || '',
          inputDescription: p.inputDescription || p.inputFormat || '',
          outputDescription: p.outputDescription || p.outputFormat || '',
          constraints: p.constraints || '',
          subtasks: p.subtasks || [],
          points: p.points || 5,
          timeLimit: p.timeLimitMs ? p.timeLimitMs / 1000 : (p.timeLimit || 1000) / 1000,
          memoryLimit: p.memoryLimitMb ?? p.memoryLimit ?? 256,
          ioMode: probFreopen ? 'freopen' : 'stdin',
          inputFile: p.inputFile || `${p.code.toLowerCase()}.inp`,
          outputFile: p.outputFile || `${p.code.toLowerCase()}.out`,
          samples: normalizedSamples,
          sampleCode: p.sampleCode,
          warnings: normalizedWarnings,
          confidence: typeof p.confidence === 'number' ? p.confidence : undefined,
          testCases,
          status: 'valid' as const
        };
      });

      setImportedFolderProblems(mappedProblems);
      setExpandedProblemCodes(new Set(mappedProblems.map((p: any) => p.code)));
      setWizardStep(3);
    }

    const isPdfSource = data.source === 'pdf' || (fileName && /\.pdf$/i.test(fileName));
    const msg = isPdfSource
      ? `✓ Đã tự động bóc tách thành công ${data.problems?.length || 0} bài tập cho kỳ thi. ⚠️ Đề từ PDF: nên kiểm tra lại ví dụ, bảng và công thức.`
      : `✓ Đã tự động bóc tách thành công ${data.problems?.length || 0} bài tập cho kỳ thi. Bạn có thể kiểm tra và chỉnh sửa lại từng bài bên dưới.`;
    setReformContestSuccess(msg);
    setTimeout(() => setReformContestSuccess(null), 10000);
  };

  const handleReformContestFile = async (file: File) => {
    if (!file) return;
    setIsReformingContest(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const base64 = reader.result as string;
          const res = await apiFetch(`${serverUrl}/api/reform/parse-contest`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fileName: file.name,
              fileData: base64
            })
          });
          if (res.ok) {
            const data = await res.json();
            if (data.contest && Array.isArray(data.problems)) {
              applyReformContestData(data, file.name, base64);
            } else {
              showToast('error', 'Không thể nhận diện cấu trúc đề thi từ file.');
            }
          } else {
            const err = await res.json().catch(() => ({}));
            showToast('error', 'Lỗi bóc tách đề thi: ' + (err.error || 'Không xác định'));
          }
        } catch (err: any) {
          showToast('error', 'Lỗi gửi yêu cầu: ' + err.message);
        } finally {
          setIsReformingContest(false);
        }
      };
      reader.readAsDataURL(file);
    } catch (e: any) {
      showToast('error', 'Lỗi đọc file: ' + e.message);
      setIsReformingContest(false);
    }
  };

  const handleReformContestText = async (text: string) => {
    if (!text || !text.trim()) return;
    setIsReformingContest(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/reform/parse-contest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText: text })
      });
      if (res.ok) {
        const data = await res.json();
        if (data.contest && Array.isArray(data.problems)) {
          applyReformContestData(data);
          setShowContestPasteModal(false);
          setContestPasteText('');
        } else {
          showToast('error', 'Không thể nhận diện cấu trúc đề thi từ văn bản dán.');
        }
      } else {
        const err = await res.json().catch(() => ({}));
        showToast('error', 'Lỗi bóc tách văn bản: ' + (err.error || 'Không xác định'));
      }
    } catch (e: any) {
      showToast('error', 'Lỗi gửi dữ liệu: ' + e.message);
    } finally {
      setIsReformingContest(false);
    }
  };

  // Universal Test Cases Upload Handler (Supports Entire Folder, Single Testcase Folder, and Loose .inp/.out files)
  const readSafeFileText = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      try {
        if (typeof file.text === 'function') {
          file.text()
            .then(t => resolve(t || ''))
            .catch(() => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = () => resolve('');
              reader.readAsText(file, 'utf-8');
            });
        } else {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsText(file, 'utf-8');
        }
      } catch (e) {
        resolve('');
      }
    });
  };

  const handleTestFilesUpload = async (files: File[]) => {
    if (!files || files.length === 0) {
      return;
    }

    setIsReadingFolder(true);
    setFolderErrors([]);
    setFolderSuccessMsg(null);

    try {
      const errors: string[] = [];
      // problemCode -> testName -> { inpFile?, outFile?, otherFiles: string[] }
      const problemMap = new Map<string, Map<string, { inpFile?: File; outFile?: File; otherFiles: string[] }>>();

      for (const file of files) {
        const normPath = (file.webkitRelativePath || file.name).replace(/\\/g, '/');
        const parts = normPath.split('/').filter(p => p.trim().length > 0);
        if (parts.length === 0) continue;

        const fileName = parts[parts.length - 1];

        // Skip OS / system hidden files
        if (fileName.startsWith('.') || fileName === 'Thumbs.db' || fileName === 'desktop.ini' || fileName === 'ehthumbs.db') {
          continue;
        }

        const lowerName = fileName.toLowerCase();
        let isInput = false;
        let isOutput = false;

        if (lowerName.endsWith('.inp') || lowerName.endsWith('.in')) {
          isInput = true;
        } else if (lowerName.endsWith('.out') || lowerName.endsWith('.ans')) {
          isOutput = true;
        } else if (lowerName.endsWith('.txt')) {
          if (lowerName.includes('input') || lowerName.includes('inp') || lowerName.endsWith('_in.txt') || lowerName.endsWith('.in.txt')) {
            isInput = true;
          } else if (lowerName.includes('output') || lowerName.includes('out') || lowerName.includes('ans') || lowerName.endsWith('_out.txt') || lowerName.endsWith('.out.txt')) {
            isOutput = true;
          }
        }

        let problemCode = '';
        let testName = '';

        if (parts.length >= 4) {
          // e.g. TestCases/bai1/test01/bai1.inp OR Root/dir/bai1/test01/bai1.inp
          problemCode = parts[parts.length - 3].trim().toLowerCase();
          testName = parts[parts.length - 2].trim().toLowerCase();
        } else if (parts.length === 3) {
          // e.g. bai1/test01/bai1.inp
          problemCode = parts[0].trim().toLowerCase();
          testName = parts[1].trim().toLowerCase();
        } else if (parts.length === 2) {
          // e.g. test01/bai1.inp OR bai1/test01.inp
          const firstPart = parts[0].trim().toLowerCase();
          const baseName = fileName.replace(/\.[^/.]+$/, '').trim().toLowerCase();
          const isTestDir = /^(test|tc|case|subtask)?[_\s-]*\d+$/i.test(firstPart);

          if (isTestDir) {
            testName = firstPart;
            problemCode = (baseName && !['input', 'in', 'output', 'out', 'test', 'data', 'ans'].includes(baseName)) ? baseName : 'bai1';
          } else {
            problemCode = firstPart;
            testName = (baseName && !['input', 'in', 'output', 'out', 'ans'].includes(baseName)) ? baseName : 'test01';
          }
        } else {
          // parts.length === 1: loose files directly selected (e.g. bai1.inp, bai1.out or bai1_test01.inp)
          const baseName = fileName.replace(/\.[^/.]+$/, '').trim();
          const matchSplit = baseName.match(/^([a-zA-Z0-9]+)[_\-\.](test[a-zA-Z0-9]*|\d+)$/i);

          if (matchSplit) {
            problemCode = matchSplit[1].toLowerCase();
            testName = matchSplit[2].toLowerCase();
          } else if (/^(test|tc|case|subtask)?[_\s-]*\d+$/i.test(baseName)) {
            problemCode = 'bai1';
            testName = baseName.toLowerCase();
          } else {
            problemCode = baseName.toLowerCase() || 'bai1';
            testName = 'test01';
          }
        }

        if (!problemCode || !testName) continue;

        if (!problemMap.has(problemCode)) {
          problemMap.set(problemCode, new Map());
        }
        const testsMap = problemMap.get(problemCode)!;
        if (!testsMap.has(testName)) {
          testsMap.set(testName, { otherFiles: [] });
        }
        const testEntry = testsMap.get(testName)!;

        if (isInput) {
          testEntry.inpFile = file;
        } else if (isOutput) {
          testEntry.outFile = file;
        } else {
          testEntry.otherFiles.push(fileName);
        }
      }

      if (problemMap.size === 0) {
        setFolderErrors([
          '❌ Không tìm thấy Test Case hợp lệ trong các file/folder đã chọn.',
          'Vui lòng chọn folder cấu trúc: TestCases/[tên_bài]/[test01]/[tên_bài].inp & .out hoặc chọn trực tiếp file .inp và .out.'
        ]);
        return;
      }

      // Read files & pair .inp and .out
      const newlyParsedProblems: {
        code: string;
        title: string;
        testCases: { name: string; input: string; expectedOutput: string; points: number }[];
      }[] = [];

      for (const [probCode, testsMap] of problemMap.entries()) {
        const testNames = Array.from(testsMap.keys()).sort((a, b) =>
          a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
        );

        const validTestCases: { name: string; input: string; expectedOutput: string; points: number }[] = [];

        for (const tName of testNames) {
          const entry = testsMap.get(tName)!;

          if (!entry.inpFile && !entry.outFile) {
            continue;
          }

          if (!entry.inpFile) {
            errors.push(`❌ Bài "${probCode}", Test Case "${tName}": Thiếu file input (.inp tương ứng).`);
          }
          if (!entry.outFile) {
            errors.push(`❌ Bài "${probCode}", Test Case "${tName}": Thiếu file output (.out tương ứng).`);
          }

          if (entry.inpFile && entry.outFile) {
            try {
              const inpText = await readSafeFileText(entry.inpFile);
              const outText = await readSafeFileText(entry.outFile);
              validTestCases.push({
                name: tName,
                input: inpText,
                expectedOutput: outText,
                points: 0
              });
            } catch (readErr: any) {
              errors.push(`❌ Không thể đọc nội dung file của test "${tName}" bài "${probCode}": ${readErr?.message || 'Lỗi đọc file'}`);
            }
          }
        }

        if (validTestCases.length > 0) {
          newlyParsedProblems.push({
            code: probCode,
            title: probCode,
            testCases: validTestCases
          });
        }
      }

      // Check duplicates against existing importedFolderProblems & Merge
      let addedCount = 0;
      let duplicateCount = 0;
      const updatedList = [...importedFolderProblems];
      const newlyExpanded = new Set(expandedProblemCodes);

      for (const newProb of newlyParsedProblems) {
        newlyExpanded.add(newProb.code);
        let existingProb = updatedList.find(p => p.code.toLowerCase() === newProb.code.toLowerCase());

        if (!existingProb) {
          existingProb = {
            code: newProb.code,
            title: newProb.title,
            points: 20,
            timeLimit: 1, // in seconds
            memoryLimit: 256, // in MB
            ioMode: formContest.requireFreopen ? 'freopen' : 'stdin',
            inputFile: `${newProb.code.toLowerCase()}.inp`,
            outputFile: `${newProb.code.toLowerCase()}.out`,
            testCases: [],
            status: 'valid'
          };
          updatedList.push(existingProb);
        }

        for (const newTc of newProb.testCases) {
          const existingTcIdx = existingProb.testCases.findIndex(
            tc => tc.name.toLowerCase() === newTc.name.toLowerCase()
          );

          if (existingTcIdx >= 0) {
            // Duplicate detected -> update content
            existingProb.testCases[existingTcIdx].input = newTc.input;
            existingProb.testCases[existingTcIdx].expectedOutput = newTc.expectedOutput;
            duplicateCount++;
          } else {
            // New test case
            existingProb.testCases.push(newTc);
            addedCount++;
          }
        }

        // Sort tests
        existingProb.testCases.sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
        );

        // Recalculate 100 points
        if (existingProb.testCases.length > 0) {
          const pts = Math.round(100 / existingProb.testCases.length);
          existingProb.testCases.forEach((tc, idx) => {
            tc.points = idx === existingProb.testCases.length - 1
              ? (100 - pts * (existingProb.testCases.length - 1))
              : pts;
          });
        }
        existingProb.status = 'valid';
      }

      // Auto balance points across all problems if imported fresh
      const totalContest = Number(formContest.totalScore) || 100;
      const probCount = updatedList.length;
      if (probCount > 0) {
        const base = Math.floor(totalContest / probCount);
        const rem = totalContest - (base * probCount);
        updatedList.forEach((p, idx) => {
          p.points = idx === probCount - 1 ? (base + rem) : base;
        });
      }

      setFolderErrors(errors);
      setImportedFolderProblems(updatedList);
      setExpandedProblemCodes(newlyExpanded);

      if (addedCount > 0 && duplicateCount > 0) {
        setFolderSuccessMsg(`✓ Đã thêm ${addedCount} Test Case mới; Cập nhật/bỏ qua ${duplicateCount} Test Case trùng.`);
      } else if (addedCount > 0) {
        setFolderSuccessMsg(`✓ Đã thêm thành công ${addedCount} Test Case mới.`);
      } else if (duplicateCount > 0) {
        setFolderSuccessMsg(`✓ Đã cập nhật ${duplicateCount} Test Case trùng lặp (không tạo bản ghi thừa).`);
      }
    } catch (err: any) {
      setFolderErrors([`Lỗi khi đọc file Test Case: ${err?.message || 'Lỗi không xác định'}`]);
    } finally {
      setIsReadingFolder(false);
      if (folderInputRef.current) folderInputRef.current.value = '';
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddSampleToProblem = (probCode: string) => {
    const inputVal = sampleInputs[probCode]?.input || '';
    const outputVal = sampleInputs[probCode]?.output || '';
    const explanationVal = sampleInputs[probCode]?.explanation || '';
    if (!inputVal.trim() && !outputVal.trim()) {
      showToast('error', 'Vui lòng nhập Input hoặc Output cho Test mẫu');
      return;
    }
    setImportedFolderProblems(prev => prev.map(p => {
      if (p.code.toLowerCase() === probCode.toLowerCase()) {
        const samples = [...(p.samples || []), {
          input: inputVal,
          output: outputVal,
          explanation: explanationVal.trim() || undefined
        }];
        return { ...p, samples };
      }
      return p;
    }));
    setSampleInputs(prev => ({
      ...prev,
      [probCode]: { input: '', output: '', explanation: '' }
    }));
  };

  const handleDeleteSampleFromProblem = (probCode: string, sampleIdx: number) => {
    setImportedFolderProblems(prev => prev.map(p => {
      if (p.code.toLowerCase() === probCode.toLowerCase()) {
        const samples = (p.samples || []).filter((_, idx) => idx !== sampleIdx);
        return { ...p, samples };
      }
      return p;
    }));
  };

  const updateProblemConfig = (probCode: string, field: 'points' | 'timeLimit' | 'memoryLimit' | 'title' | 'ioMode' | 'inputFile' | 'outputFile', value: any) => {
    setImportedFolderProblems(prev => prev.map(p => {
      if (p.code.toLowerCase() === probCode.toLowerCase()) {
        const updated = { ...p, [field]: value };
        if (field === 'ioMode' && value === 'freopen') {
          if (!updated.inputFile) updated.inputFile = `${p.code.toLowerCase()}.inp`;
          if (!updated.outputFile) updated.outputFile = `${p.code.toLowerCase()}.out`;
        }
        return updated;
      }
      return p;
    }));
  };

  const handleDistributePoints = () => {
    const total = Number(formContest.totalScore) || 100;
    const count = importedFolderProblems.length;
    if (count === 0) return;
    const base = Math.floor(total / count);
    const rem = total - (base * count);
    setImportedFolderProblems(prev => prev.map((p, idx) => ({
      ...p,
      points: idx === count - 1 ? (base + rem) : base
    })));
  };

  const handleDeleteTestCase = (problemCode: string, testIdx: number) => {
    setImportedFolderProblems(prev => {
      return prev.map(p => {
        if (p.code !== problemCode) return p;
        const newTests = p.testCases.filter((_, idx) => idx !== testIdx);
        if (newTests.length > 0) {
          const pts = Math.round(100 / newTests.length);
          newTests.forEach((tc, idx) => {
            tc.points = idx === newTests.length - 1 ? (100 - pts * (newTests.length - 1)) : pts;
          });
        }
        return {
          ...p,
          testCases: newTests
        };
      }).filter(p => p.testCases.length > 0);
    });
  };

  const handleDeleteImportedProblem = (problemCode: string) => {
    setImportedFolderProblems(prev => prev.filter(p => p.code !== problemCode));
    setExpandedProblemCodes(prev => {
      const next = new Set(prev);
      next.delete(problemCode);
      return next;
    });
  };

  const handleClearAllImported = () => {
    setConfirmDialog({
      title: 'Xác nhận xóa toàn bộ Test Case',
      message: 'Bạn có chắc muốn xoá toàn bộ Test Case đã import?',
      onConfirm: () => {
        setImportedFolderProblems([]);
        setFolderErrors([]);
        setFolderSuccessMsg(null);
        setExpandedProblemCodes(new Set());
      }
    });
  };

  const handleSaveContest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formContest.title || !formContest.title.trim()) {
      showToast('error', 'Vui lòng nhập tên kỳ thi');
      return;
    }

    const totalProblems = importedFolderProblems.length;
    if (totalProblems === 0) {
      showToast('error', 'Vui lòng Import Thư mục/File Test Case hoặc thêm ít nhất 1 bài tập cho kỳ thi');
      return;
    }

    const isEdit = !!editingContestId;

    // 1. Validate total points matching
    const contestTotal = Number(formContest.totalScore) || 100;
    const currentSum = importedFolderProblems.reduce((s, p) => s + (Number(p.points) || 0), 0);
    if (currentSum !== contestTotal) {
      if (importedFolderProblems.length > 0 && Math.abs(currentSum - contestTotal) <= importedFolderProblems.length * 2) {
        const diff = contestTotal - currentSum;
        const lastProb = importedFolderProblems[importedFolderProblems.length - 1];
        lastProb.points = (Number(lastProb.points) || 0) + diff;
      } else {
        showToast('error', `Tổng điểm các bài (${currentSum}) chưa bằng tổng điểm kỳ thi (${contestTotal}).`);
        return;
      }
    }

    // Validate RAM Limit (up to 5120 MB / 5 GB, default 256 MB)
    const memLimit = Number(formContest.memoryLimit) || 256;
    if (memLimit < 16 || memLimit > 5120) {
      showToast('error', 'Giới hạn RAM của kỳ thi phải nằm trong khoảng từ 16 MB đến 5120 MB (5 GB)');
      return;
    }

    // 2. Validate each problem
    for (const p of importedFolderProblems) {
      if (!p.points || p.points <= 0) {
        showToast('error', `Bài "${p.code}": Điểm của bài phải lớn hơn 0`);
        return;
      }
      if (!p.timeLimit || p.timeLimit <= 0) {
        showToast('error', `Bài "${p.code}": Giới hạn thời gian (Time Limit) phải lớn hơn 0 giây`);
        return;
      }
      if (!p.memoryLimit || p.memoryLimit <= 0) {
        showToast('error', `Bài "${p.code}": Giới hạn bộ nhớ (Memory Limit) phải lớn hơn 0 MB`);
        return;
      }
      const hasExistingTests = !!((p as any).isExisting || ((p as any).testCount && (p as any).testCount > 0));
      if (!hasExistingTests && (!p.testCases || p.testCases.length === 0)) {
        showToast('error', `Bài "${p.code}": Phải có ít nhất 1 Test Case hợp lệ`);
        return;
      }
      const isFreopen = p.ioMode === 'freopen' || formContest.requireFreopen;
      if (isFreopen) {
        p.inputFile = (p.inputFile && p.inputFile.trim()) || `${p.code.toLowerCase()}.inp`;
        p.outputFile = (p.outputFile && p.outputFile.trim()) || `${p.code.toLowerCase()}.out`;
      }
    }

    if (folderErrors.length > 0) {
      setConfirmDialog({
        title: 'Bỏ qua test case lỗi?',
        message: `Phát hiện ${folderErrors.length} cảnh báo / lỗi trong thư mục Test Case. Bạn có chắc chắn muốn bỏ qua các test lỗi và tiếp tục ${isEdit ? 'lưu thay đổi' : 'tạo kỳ thi'}?`,
        onConfirm: () => executeSaveContest()
      });
      return;
    }

    await executeSaveContest();
  };

  const executeSaveContest = async () => {
    const isEdit = !!editingContestId;
    try {
      setIsSavingContest(true);
      const url = isEdit ? `${serverUrl}/api/contests/${editingContestId}` : `${serverUrl}/api/contests`;
      const method = isEdit ? 'PUT' : 'POST';

      const parseDateSafe = (val: any, fallbackMs: number) => {
        try {
          if (!val) return new Date(fallbackMs).toISOString();
          const d = new Date(val);
          return !isNaN(d.getTime()) ? d.toISOString() : new Date(fallbackMs).toISOString();
        } catch (e) {
          return new Date(fallbackMs).toISOString();
        }
      };

      const problemIds = importedFolderProblems.map(p => (p as any).id || p.code).filter(Boolean);
      const contestTotal = Number(formContest.totalScore) || 10;

      const problemConfigs: Record<string, any> = {};
      for (const p of importedFolderProblems) {
        const key = (p as any).id || p.code;
        if (key) {
          problemConfigs[key] = {
            points: Number(p.points) || undefined,
            timeLimit: Math.round((Number(p.timeLimit) || 1) * 1000), // convert seconds to ms
            memoryLimit: Number(p.memoryLimit) || 256,
            title: p.title || p.code
          };
        }
      }

      const newlyImportedProblems = importedFolderProblems
        .filter(p => p.testCases && p.testCases.length > 0 && p.testCases.some(tc => (tc.input && tc.input.trim()) || (tc.expectedOutput && tc.expectedOutput.trim())))
        .map(p => ({
          code: p.code,
          title: p.title || p.code,
          points: Number(p.points) || Math.round(contestTotal / importedFolderProblems.length),
          timeLimit: Math.round((Number(p.timeLimit) || 1) * 1000),
          memoryLimit: Number(p.memoryLimit) || 256,
          ioMode: p.ioMode || (formContest.requireFreopen ? 'freopen' : 'stdin'),
          inputFile: p.inputFile || `${p.code.toLowerCase()}.inp`,
          outputFile: p.outputFile || `${p.code.toLowerCase()}.out`,
          statement: p.statement,
          statementHtml: p.statementHtml,
          description: p.description,
          inputDescription: p.inputDescription,
          outputDescription: p.outputDescription,
          constraints: p.constraints,
          samples: Array.isArray(p.samples) ? p.samples : [],
          testCases: p.testCases
        }));

      const payload: any = {
        ...formContest,
        totalScore: contestTotal,
        problemIds,
        problemConfigs,
        startTime: parseDateSafe(formContest.startTime, Date.now()),
        endTime: parseDateSafe(formContest.endTime, Date.now() + (Number(formContest.durationMinutes) || 45) * 60 * 1000)
      };

      if (!isEdit || newlyImportedProblems.length > 0) {
        payload.importedProblems = newlyImportedProblems.length > 0 ? newlyImportedProblems : (
          !isEdit ? importedFolderProblems.map(p => ({
            code: p.code,
            title: p.title || p.code,
            points: Number(p.points) || Math.round(contestTotal / importedFolderProblems.length),
            timeLimit: Math.round((Number(p.timeLimit) || 1) * 1000),
            memoryLimit: Number(p.memoryLimit) || 256,
            ioMode: p.ioMode || (formContest.requireFreopen ? 'freopen' : 'stdin'),
            inputFile: p.inputFile || `${p.code.toLowerCase()}.inp`,
            outputFile: p.outputFile || `${p.code.toLowerCase()}.out`,
            statement: p.statement,
            statementHtml: p.statementHtml,
            description: p.description,
            inputDescription: p.inputDescription,
            outputDescription: p.outputDescription,
            constraints: p.constraints,
            samples: Array.isArray(p.samples) ? p.samples : [],
            testCases: p.testCases
          })) : []
        );
      }

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        const saved = await res.json();
        const contestId = saved.id || editingContestId;

        // Handle Contest PDF upload / remove
        if (pendingContestPdf && contestId) {
          try {
            await apiFetch(`${serverUrl}/api/contests/${contestId}/pdf`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                fileName: pendingContestPdf.name,
                fileData: pendingContestPdf.base64
              })
            });
          } catch (pdfErr) {
            console.warn('Lỗi tải file PDF đính kèm:', pdfErr);
          }
        } else if (removeContestPdf && contestId) {
          try {
            await apiFetch(`${serverUrl}/api/contests/${contestId}/pdf`, { method: 'DELETE' });
          } catch (e) {}
        }

        await clearDraft('schooljudge_contest_draft');
        setHasRestoredDraft(false);
        setIsModalOpen(false);
        setEditingContestId(null);
        setPendingContestPdf(null);
        setRemoveContestPdf(false);
        setImportedFolderProblems([]);
        setFolderErrors([]);
        setFolderSuccessMsg(null);
        if (!isEdit && saved && saved.id) {
          setProjectorContest(saved);
        }
        fetchInitialData();
      } else {
        let errorMsg = `Có lỗi xảy ra trên máy chủ (HTTP ${res.status})`;
        try {
          const err = await res.json();
          errorMsg = err.error || err.message || errorMsg;
        } catch (e) {
          const text = await res.text().catch(() => '');
          if (text) errorMsg = text.substring(0, 300);
        }
        showToast('error', 'Lỗi lưu kỳ thi: ' + errorMsg);
      }
    } catch (e: any) {
      showToast('error', 'Không thể kết nối máy chủ: ' + e.message);
    } finally {
      setIsSavingContest(false);
    }
  };

  const handleDeleteContest = (id: string, title: string) => {
    setConfirmDialog({
      title: 'Xác nhận xóa kỳ thi',
      message: `Bạn có chắc chắn muốn xoá kỳ thi "${title}"?`,
      onConfirm: async () => {
        const res = await apiFetch(`${serverUrl}/api/contests/${id}`, { method: 'DELETE' });
        if (res.ok) {
          setContests(prev => prev.filter(c => c.id !== id));
          showToast('success', `Đã xoá kỳ thi "${title}".`);
        } else {
          showToast('error', 'Không thể xoá kỳ thi.');
        }
      }
    });
  };

  const handleToggleStatus = async (c: Contest, newStatus: 'running' | 'ended' | 'upcoming') => {
    try {
      const res = await apiFetch(`${serverUrl}/api/contests/${c.id}/toggle-status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        const updated = await res.json();
        setContests(prev => prev.map(item => item.id === c.id ? updated : item));
      }
    } catch (e: any) {
      showToast('error', 'Lỗi cập nhật trạng thái kỳ thi: ' + e.message);
    }
  };

  // Direct Problem & Testcase creation logic
  const handleDirectPdfSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowedExts = ['.pdf', '.docx', '.doc', '.png', '.jpg', '.jpeg', '.webp', '.bmp', '.txt', '.md'];
    const isAllowed = allowedExts.some(ext => file.name.toLowerCase().endsWith(ext));
    if (!isAllowed) {
      showToast('error', 'Vui lòng chọn file đề bài hợp lệ (PDF, Word .docx/.doc, Ảnh .png/.jpg, Văn bản .txt/.md)');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setDirectProbPdf({
        name: file.name,
        base64: reader.result as string
      });
    };
    reader.readAsDataURL(file);
  };

  const handleAddDirectTestCase = () => {
    if (!newTcForm.input && !newTcForm.expectedOutput) {
      showToast('error', 'Vui lòng nhập Input hoặc Output mong muốn');
      return;
    }
    const idx = directTestCases.length + 1;
    const testName = newTcForm.name.trim() || `test${String(idx).padStart(2, '0')}`;
    const newTc: TestCase = {
      id: `tc-${Date.now()}-${idx}`,
      name: testName,
      input: newTcForm.input,
      expectedOutput: newTcForm.expectedOutput,
      isSample: newTcForm.isSample,
      score: Number(newTcForm.score) || 10
    };
    setDirectTestCases([...directTestCases, newTc]);
    setNewTcForm({
      name: '',
      input: '',
      expectedOutput: '',
      isSample: false,
      score: 20
    });
    setIsAddingTestCase(false);
  };

  const handleAutoSplitDirectScores = () => {
    if (directTestCases.length === 0) return;
    const each = Math.max(1, Math.round(100 / directTestCases.length));
    setDirectTestCases(directTestCases.map(tc => ({ ...tc, score: each })));
  };

  const handleSaveDirectProblem = async () => {
    if (!directProb.code || !directProb.title) {
      showToast('error', 'Vui lòng nhập Mã bài (VD: BAI1) và Tên bài tập');
      return;
    }

    setSavingDirectProb(true);
    try {
      const cleanCode = directProb.code.trim().toUpperCase();
      const sampleCode = `#include <iostream>\n#include <cstdio>\nusing namespace std;\n\nint main() {\n    // Đọc ghi file ${cleanCode.toLowerCase()}.inp/.out hoặc bàn phím\n    ios_base::sync_with_stdio(false);\n    cin.tie(NULL);\n    \n    // Lời giải bài ${cleanCode}\n    \n    return 0;\n}\n`;

      const problemData = {
        code: cleanCode,
        title: directProb.title.trim(),
        difficulty: directProb.difficulty,
        points: directProb.points || 100,
        timeLimit: directProb.timeLimit || 1000,
        memoryLimit: directProb.memoryLimit || 256,
        category: 'C++11',
        description: directProb.description || `### Đề bài ${cleanCode}\n\nXem chi tiết trong file đề bài PDF hoặc trao đổi với giáo viên.\n`,
        sampleCode,
        testCases: directTestCases
      };

      const res = await apiFetch(`${serverUrl}/api/problems`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(problemData)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Lỗi tạo bài tập');
      }

      const createdProb: Problem = await res.json();

      // If PDF attached for this problem, upload it
      if (directProbPdf) {
        await apiFetch(`${serverUrl}/api/problems/${createdProb.id}/pdf`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: directProbPdf.name,
            fileData: directProbPdf.base64
          })
        });
      }

      // Add to formContest problemIds
      const nextProblemIds = Array.from(new Set([...(formContest.problemIds || []), createdProb.id]));
      setFormContest(prev => ({ ...prev, problemIds: nextProblemIds }));

      // Also if quick-managing contest from card
      if (quickManageContest) {
        const qNext = Array.from(new Set([...(quickManageContest.problemIds || []), createdProb.id]));
        await apiFetch(`${serverUrl}/api/contests/${quickManageContest.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ problemIds: qNext })
        });
      }

      // Reset direct form
      setDirectProb({
        code: '',
        title: '',
        difficulty: 'Trung bình',
        points: 100,
        timeLimit: 1000,
        memoryLimit: 256,
        description: '### Đề bài\n\n### Dữ liệu vào (Input)\n\n### Dữ liệu ra (Output)\n'
      });
      setDirectProbPdf(null);
      setDirectTestCases([]);
      setProblemPickerTab('selected');
      await fetchInitialData();
      showToast('success', `Đã tạo thành công bài tập [${cleanCode}] và thêm vào đề thi!`);
    } catch (e: any) {
      showToast('error', 'Lỗi: ' + e.message);
    } finally {
      setSavingDirectProb(false);
    }
  };

  // Sample tests modal helpers
  const openSampleModal = async () => {
    setSampleModalOpen(true);
    setSampleLoading(true);
    setSampleImportMsg('');
    try {
      const res = await apiFetch(`${serverUrl}/api/sample-tests`);
      if (res.ok) setSampleProblems(await res.json());
    } catch (e) {
      console.error(e);
    } finally {
      setSampleLoading(false);
    }
  };

  const handleImportSampleToContest = async (folder?: string, importAll?: boolean) => {
    setImportingSample(true);
    setSampleImportMsg('');
    try {
      const res = await apiFetch(`${serverUrl}/api/sample-tests/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder, importAll })
      });
      const data = await res.json();
      if (res.ok) {
        setSampleImportMsg(data.message || 'Import thành công!');
        // Refresh problems and auto-select imported problem into contest!
        const resProbs = await apiFetch(`${serverUrl}/api/problems`);
        if (resProbs.ok) {
          const allProbs: Problem[] = await resProbs.json();
          setProblems(allProbs);

          // Find newly imported problem IDs by code
          const importedCodes = folder ? [folder.toUpperCase()] : ['LUCKY', 'PLAN', 'TEAM'];
          const matchedIds = allProbs.filter(p => importedCodes.includes(p.code)).map(p => p.id);

          setFormContest(prev => ({
            ...prev,
            problemIds: Array.from(new Set([...(prev.problemIds || []), ...matchedIds]))
          }));

          if (quickManageContest) {
            const nextP = Array.from(new Set([...(quickManageContest.problemIds || []), ...matchedIds]));
            await apiFetch(`${serverUrl}/api/contests/${quickManageContest.id}`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ problemIds: nextP })
            });
          }
        }
      } else {
        showToast('error', 'Lỗi import: ' + (data.error || ''));
      }
    } catch (e: any) {
      showToast('error', 'Lỗi: ' + e.message);
    } finally {
      setImportingSample(false);
    }
  };

  // Test Case Manager Modal for any problem
  const openTcManager = async (prob: Problem) => {
    setTcModalProblem(prob);
    setIsAddingTcToModal(false);
    setTcSaveSuccess(false);
    let tcs = prob.testCases ? [...prob.testCases] : [];
    if (tcs.length === 0 || tcs[0]?.input === undefined) {
      try {
        const res = await apiFetch(`${serverUrl}/api/problems/${prob.id}/testcases`);
        if (res.ok) {
          const fetched = await res.json();
          if (Array.isArray(fetched) && fetched.length > 0) tcs = fetched;
        }
      } catch (e) {}
    }
    setTcList(tcs);
  };

  const executeSaveTcList = async () => {
    if (!tcModalProblem) return;
    setSavingTcList(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/problems/${tcModalProblem.id}/testcases`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testCases: tcList, clearTestCases: tcList.length === 0 })
      });
      if (res.ok) {
        setTcSaveSuccess(true);
        await fetchInitialData();
        setTimeout(() => setTcSaveSuccess(false), 2000);
      } else {
        const err = await res.json().catch(() => ({}));
        showToast('error', err.error || 'Lỗi lưu bộ test');
      }
    } catch (e: any) {
      showToast('error', 'Lỗi kết nối: ' + e.message);
    } finally {
      setSavingTcList(false);
    }
  };

  const handleSaveTcList = async () => {
    if (!tcModalProblem) return;
    if (tcList.length === 0 && (tcModalProblem.testCount || 0) > 0) {
      setConfirmDialog({
        title: 'Xóa toàn bộ test case',
        message: 'Bạn có chắc chắn muốn xóa toàn bộ test case của bài này?',
        onConfirm: () => executeSaveTcList()
      });
      return;
    }
    await executeSaveTcList();
  };

  const handleAddTcToModal = () => {
    if (!modalNewTc.input && !modalNewTc.expectedOutput) {
      showToast('error', 'Vui lòng nhập Input hoặc Output mong muốn');
      return;
    }
    const idx = tcList.length + 1;
    const testName = modalNewTc.name.trim() || `test${String(idx).padStart(2, '0')}`;
    const newTc: TestCase = {
      id: `tc-${Date.now()}-${idx}`,
      name: testName,
      input: modalNewTc.input,
      expectedOutput: modalNewTc.expectedOutput,
      isSample: modalNewTc.isSample,
      score: Number(modalNewTc.score) || 10
    };
    setTcList([...tcList, newTc]);
    setModalNewTc({
      name: '',
      input: '',
      expectedOutput: '',
      isSample: false,
      score: 20
    });
    setIsAddingTcToModal(false);
  };

  const handleOpenLeaderboard = async (c: Contest) => {
    setLeaderboardContest(c);
    setLoadingScores(true);
    setContestScores([]);
    try {
      const res = await apiFetch(`${serverUrl}/api/contests/${c.id}/leaderboard`);
      if (res.ok) {
        const data = await res.json();
        setContestScores(Array.isArray(data) ? data : []);
      } else {
        setContestScores([]);
      }
    } catch (e) {
      console.error('Lỗi khi tải bảng xếp hạng:', e);
      setContestScores([]);
    } finally {
      setLoadingScores(false);
    }
  };

  const handleOpenOfficialReport = async (c: Contest) => {
    setLoadingOfficialReport(true);
    setIsEditingReport(false);
    try {
      const res = await apiFetch(`${serverUrl}/api/contests/${c.id}/official-report`);
      if (res.ok) {
        const data = await res.json();
        setOfficialReportModal(data);
      } else {
        showToast('error', 'Không thể tạo bảng điểm: Kỳ thi chưa có dữ liệu hợp lệ.');
      }
    } catch (e: any) {
      showToast('error', 'Lỗi kết nối máy chủ: ' + e.message);
    } finally {
      setLoadingOfficialReport(false);
    }
  };

  const handleSaveEditedReport = async () => {
    if (!officialReportModal) return;
    setSavingReport(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/contests/${officialReportModal.contestId}/official-report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(officialReportModal)
      });
      const data = await res.json();
      if (res.ok) {
        setOfficialReportModal(data.report || { ...officialReportModal, isCustom: true });
        setIsEditingReport(false);
        showToast('success', 'Đã lưu bảng điểm chính thức thành công!');
      } else {
        showToast('error', 'Lỗi: ' + (data.error || 'Không thể lưu bảng điểm'));
      }
    } catch (e: any) {
      showToast('error', 'Lỗi kết nối: ' + e.message);
    } finally {
      setSavingReport(false);
    }
  };

  const handleResetReport = () => {
    if (!officialReportModal) return;
    setConfirmDialog({
      title: 'Khôi phục bảng điểm gốc',
      message: 'Khôi phục bảng điểm về kết quả nộp bài thi thật ban đầu từ hệ thống? Mọi chỉnh sửa thủ công sẽ được đặt lại.',
      onConfirm: async () => {
        setSavingReport(true);
        try {
          const res = await apiFetch(`${serverUrl}/api/contests/${officialReportModal.contestId}/official-report/reset`, {
            method: 'POST'
          });
          const data = await res.json();
          if (res.ok) {
            setOfficialReportModal(data.report || data);
            setIsEditingReport(false);
            showToast('success', 'Đã khôi phục lại bảng điểm gốc từ bài thi thật!');
          } else {
            showToast('error', 'Lỗi: ' + (data.error || 'Không thể đặt lại'));
          }
        } finally {
          setSavingReport(false);
        }
      }
    });
  };

  const handleDeleteReportRow = (stt: number) => {
    if (!officialReportModal) return;
    const nextRows = (officialReportModal.rows || [])
      .filter((r: any) => r.stt !== stt)
      .map((r: any, idx: number) => ({ ...r, stt: idx + 1 }));
    setOfficialReportModal({
      ...officialReportModal,
      rows: nextRows,
      participantCount: nextRows.length
    });
  };

  const handleAddReportRow = () => {
    if (!officialReportModal) return;
    const nextStt = (officialReportModal.rows || []).length + 1;
    const newRow = {
      stt: nextStt,
      userId: `custom-${Date.now()}`,
      fullName: 'Học sinh chính thức mới',
      className: '',
      score: 0,
      problemScores: {},
      problemsSolved: 0,
      totalSubmissions: 1,
      participationType: 'REAL'
    };
    const nextRows = [...(officialReportModal.rows || []), newRow];
    setOfficialReportModal({
      ...officialReportModal,
      rows: nextRows,
      participantCount: nextRows.length
    });
  };

  const handleUpdateReportRow = (stt: number, field: string, val: any) => {
    if (!officialReportModal) return;
    const nextRows = (officialReportModal.rows || []).map((r: any) => {
      if (r.stt !== stt) return r;
      return { ...r, [field]: val };
    });
    setOfficialReportModal({
      ...officialReportModal,
      rows: nextRows
    });
  };

  const handleUpdateProblemScore = (stt: number, problemId: string, valStr: string) => {
    if (!officialReportModal) return;
    const num = Math.max(0, Number(valStr) || 0);
    const nextRows = (officialReportModal.rows || []).map((r: any) => {
      if (r.stt !== stt) return r;
      const nextProblemScores = { ...(r.problemScores || {}), [problemId]: num };
      let total = 0;
      (officialReportModal.problems || []).forEach((p: any) => {
        total += nextProblemScores[p.id] !== undefined ? nextProblemScores[p.id] : 0;
      });
      return {
        ...r,
        problemScores: nextProblemScores,
        score: total
      };
    });
    setOfficialReportModal({
      ...officialReportModal,
      rows: nextRows
    });
  };

  // Sắp xếp kỳ thi: ưu tiên đang thi, sau đó đến ngày thi mới nhất (descending)
  const sortTeacherContests = (list: Contest[]) => {
    const getTs = (val: any) => {
      if (!val) return 0;
      const t = new Date(val).getTime();
      return isNaN(t) ? 0 : t;
    };
    const getContestDate = (c: Contest) => {
      const s = getTs(c.startTime);
      const cr = getTs(c.createdAt);
      return s || cr || getTs(c.endTime);
    };

    return [...list].sort((a, b) => {
      // 1. Ưu tiên cao nhất: Đang thi (running)
      const isRunningA = a.status === 'running' ? 1 : 0;
      const isRunningB = b.status === 'running' ? 1 : 0;
      if (isRunningA !== isRunningB) {
        return isRunningB - isRunningA;
      }

      // 2. Ưu tiên cái mới gần đây nhất (descending date)
      const dateA = getContestDate(a);
      const dateB = getContestDate(b);
      if (dateA !== dateB) {
        return dateB - dateA;
      }

      // 3. Fallback: createdAt hoặc ID
      const crA = getTs(a.createdAt);
      const crB = getTs(b.createdAt);
      if (crA !== crB) {
        return crB - crA;
      }
      return String(b.id || '').localeCompare(String(a.id || ''));
    });
  };

  // Filtered contests
  const filteredContests = sortTeacherContests(
    contests.filter(c => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        if (!c.title.toLowerCase().includes(q) && !c.description.toLowerCase().includes(q)) return false;
      }
      if (filterMode === 'running') return c.status === 'running';
      if (filterMode === 'upcoming') return c.status === 'upcoming';
      if (filterMode === 'ended') return c.status === 'ended';
      if (filterMode === 'offline') return c.mode === 'offline';
      if (filterMode === 'online') return c.mode === 'online';
      return true;
    })
  );

  const runningCount = contests.filter(c => c.status === 'running').length;
  const upcomingCount = contests.filter(c => c.status === 'upcoming').length;
  const endedCount = contests.filter(c => c.status === 'ended').length;
  const offlineCount = contests.filter(c => c.mode === 'offline').length;
  const onlineCount = contests.filter(c => c.mode === 'online').length;

  return (
    <div style={{ flex: 1, padding: '28px 36px', overflowY: 'auto' }}>
      {/* Hidden File Inputs */}
      <input
        type="file"
        ref={contestPdfInputRef}
        style={{ display: 'none' }}
        accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.webp,.bmp,.txt,.md"
        onChange={handleContestPdfSelected}
      />
      <input
        type="file"
        ref={directProbPdfRef}
        style={{ display: 'none' }}
        accept=".pdf,.docx,.doc,.png,.jpg,.jpeg,.webp,.bmp,.txt,.md"
        onChange={handleDirectPdfSelected}
      />

      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Trophy size={26} style={{ color: 'var(--accent-amber)' }} />
            <h2 style={{ fontSize: '1.45rem', margin: 0 }}>Quản Lý Kỳ Thi & Kiểm Tra Nội Bộ</h2>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '4px' }}>
            Tổ chức đợt thi nội bộ, upload đề thi PDF trực tiếp, tạo bài tập & nạp test case ngay trong kỳ thi.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            className="btn btn-outline"
            onClick={() => { setLoading(true); fetchInitialData(true); }}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}
            title="Làm mới danh sách kỳ thi trực tiếp từ cơ sở dữ liệu"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Làm Mới
          </button>

          <button
            className="btn btn-secondary"
            onClick={openSampleModal}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}
            title="Import bộ đề mẫu có sẵn trong thư mục TEST/"
          >
            <FolderDown size={16} /> Nạp Đề Từ Thư Mục TEST
          </button>

          <button
            className="btn btn-primary"
            onClick={() => handleOpenCreateModal(false)}
            style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '9px 18px', fontWeight: 600 }}
          >
            <Plus size={18} /> Tạo Kỳ Thi Mới
          </button>
        </div>
      </div>

      {/* ── LINEAR SEGMENTED TABS & FILTERS ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
        <div className="linear-tabs">
          <button
            type="button"
            className={`linear-tab ${filterMode === 'all' ? 'active' : ''}`}
            onClick={() => setFilterMode('all')}
          >
            Tất cả ({contests.length})
          </button>
          <button
            type="button"
            className={`linear-tab ${filterMode === 'running' ? 'active' : ''}`}
            onClick={() => setFilterMode('running')}
          >
            <span className="live-indicator-dot" /> Đang thi ({runningCount})
          </button>
          <button
            type="button"
            className={`linear-tab ${filterMode === 'upcoming' ? 'active' : ''}`}
            onClick={() => setFilterMode('upcoming')}
          >
            Sắp diễn ra ({upcomingCount})
          </button>
          <button
            type="button"
            className={`linear-tab ${filterMode === 'ended' ? 'active' : ''}`}
            onClick={() => setFilterMode('ended')}
          >
            Đã kết thúc ({endedCount})
          </button>
          <button
            type="button"
            className={`linear-tab ${filterMode === 'offline' ? 'active' : ''}`}
            onClick={() => setFilterMode('offline')}
          >
            <Wifi size={11} /> LAN ({offlineCount})
          </button>
          <button
            type="button"
            className={`linear-tab ${filterMode === 'online' ? 'active' : ''}`}
            onClick={() => setFilterMode('online')}
          >
            <Globe size={11} /> Web ({onlineCount})
          </button>
        </div>

        {/* Search */}
        <div style={{ position: 'relative', width: '240px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="input-field"
            placeholder="Tìm kỳ thi"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '30px', fontSize: '0.8rem', height: '32px' }}
          />
        </div>
      </div>

      {/* Contests List Grid */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '50px', color: 'var(--text-muted)' }}>Đang tải danh sách kỳ thi...</div>
      ) : filteredContests.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
          <Trophy size={42} style={{ color: 'var(--primary-light)', marginBottom: '14px' }} />
          <h3 style={{ fontSize: '1.15rem', color: 'var(--text-main)', marginBottom: '6px' }}>Chưa Có Kỳ Thi Nào</h3>
          <p style={{ fontSize: '0.85rem', maxWidth: '460px', margin: '0 auto 18px auto' }}>
            Tạo kỳ thi mới để học sinh trong phòng máy bắt đầu làm bài, nộp code và theo dõi bảng xếp hạng trực tiếp.
          </p>
          <button className="btn btn-primary btn-sm" onClick={() => handleOpenCreateModal()}>
            <Plus size={15} /> Tạo Kỳ Thi Đầu Tiên
          </button>
        </div>
      ) : (
        <div
          className="arena-problem-table-container ccj-hairline"
          style={{
            background: 'var(--ccj-surface-container, var(--bg-card))',
            borderRadius: '12px',
            overflow: 'hidden'
          }}
        >
          <table className="desktop-data-table">
            <thead>
              <tr>
                <th style={{ width: '130px' }}>Trạng Thái</th>
                <th>Tên Kỳ Thi</th>
                <th style={{ width: '120px' }}>Chế Độ</th>
                <th style={{ width: '160px' }}>Thời Gian</th>
                <th style={{ width: '150px' }}>Đối Tượng</th>
                <th style={{ width: '150px' }}>Đề Bài</th>
                <th style={{ width: '280px', textAlign: 'right' }}>Thao Tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredContests.map(c => {
                const isRunning = c.status === 'running';
                const isUpcoming = c.status === 'upcoming';
                const isEnded = c.status === 'ended';

                return (
                  <tr
                    key={c.id}
                    className="data-table-row interactive"
                    onClick={() => setQuickManageContest(c)}
                    style={{ cursor: 'pointer' }}
                    title="Nhấn để xem danh sách bài tập & testcase của kỳ thi"
                  >
                    <td>
                      {isRunning && (
                        <span className="badge badge-ac" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <span className="live-indicator-dot" /> Đang Thi
                        </span>
                      )}
                      {isUpcoming && <span className="badge badge-tle">Upcoming</span>}
                      {isEnded && (
                        <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.15)', color: '#a5b4fc', border: '1px solid rgba(129, 140, 248, 0.3)' }}>
                          Ended
                        </span>
                      )}
                    </td>
                    <td>
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span>{c.title}</span>
                          {c.pdfUrl && (
                            <button
                              type="button"
                              className="pdf-tag"
                              style={{ cursor: 'pointer', border: 'none' }}
                              onClick={() => setPdfViewerModal({ title: c.title, url: `${serverUrl}${c.pdfUrl}`, fileName: c.pdfFileName, statementHtml: c.statementHtml })}
                              title="Xem đề thi PDF"
                            >
                              <FileText size={10} /> PDF
                            </button>
                          )}
                        </div>
                        {c.description && (
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '300px' }}>
                            {c.description}
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: '5px', alignItems: 'center', marginTop: '4px', flexWrap: 'wrap' }}>
                          {c.scoringMode === 'OLYMPIC_LATEST' ? (
                            <span className="badge badge-mode-olympic" style={{ background: 'rgba(168, 85, 247, 0.15)', color: '#c084fc', border: '1px solid rgba(168, 85, 247, 0.3)', fontSize: '0.7rem' }} title="Olympic: Lấy bài nộp gần nhất theo từng bài">
                              🟣 Olympic
                            </span>
                          ) : c.scoringMode === 'PRETEST' ? (
                            <span className="badge badge-mode-pretest" style={{ background: 'rgba(234, 179, 8, 0.15)', color: '#facc15', border: '1px solid rgba(234, 179, 8, 0.3)', fontSize: '0.7rem' }} title="Pretest: Chấm thử, không tính điểm chính thức">
                              🟡 Pretest
                            </span>
                          ) : (
                            <span className="badge badge-mode-live" style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.3)', fontSize: '0.7rem' }} title="Vừa chấm vừa nộp: Lấy bài điểm cao nhất">
                              🔵 Vừa chấm vừa nộp
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      {c.mode === 'offline' ? (
                        <span style={{ fontSize: '0.75rem', color: 'var(--accent-emerald)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                          <Wifi size={11} /> LAN Offline
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.75rem', color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                          <Globe size={11} /> Online
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="tabular-nums" style={{ fontSize: '0.78rem', fontFamily: 'var(--font-mono)', color: 'var(--ccj-on-surface, var(--text-main))' }}>
                        {c.durationMinutes} phút
                      </div>
                      <div className="tabular-nums" style={{ fontSize: '0.72rem', color: 'var(--ccj-outline, var(--text-muted))', marginTop: '2px' }}>
                        {new Date(c.startTime).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', maxWidth: '160px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {(() => {
                          const scope = (c.scopeType || '').toUpperCase();
                          if (scope === 'ALL' || (!scope && (!c.classIds || c.classIds.length === 0) && (!c.candidateIds || c.candidateIds.length === 0))) {
                            return <span className="badge badge-neutral" style={{ fontSize: '0.72rem' }}>Toàn trường</span>;
                          }
                          if (scope === 'GRADE' || (c.targetGrades && c.targetGrades.length > 0)) {
                            const grades = c.targetGrades && c.targetGrades.length > 0 ? c.targetGrades.join(', ') : 'Tất cả';
                            return <span className="badge" style={{ background: 'rgba(168, 85, 247, 0.15)', color: '#c084fc', border: '1px solid rgba(168, 85, 247, 0.3)', fontSize: '0.72rem' }}>Khối {grades}</span>;
                          }
                          if (scope === 'STUDENT' || (c.candidateIds && c.candidateIds.length > 0)) {
                            const count = (c.targetStudents || c.candidateIds || []).length;
                            return <span className="badge" style={{ background: 'rgba(236, 72, 153, 0.15)', color: '#f472b6', border: '1px solid rgba(236, 72, 153, 0.3)', fontSize: '0.72rem' }}>{count} Học sinh</span>;
                          }
                          const targetCls = c.targetClasses || c.classIds || [];
                          const names = classes.filter(cls => targetCls.includes(cls.id) || targetCls.includes(cls.name)).map(cls => cls.name).join(', ');
                          return <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.3)', fontSize: '0.72rem' }}>{names || `${targetCls.length} Lớp`}</span>;
                        })()}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        {c.problemIds.slice(0, 3).map(pId => {
                          const prob = problems.find(p => p.id === pId || p.code === pId);
                          return (
                            <span
                              key={pId}
                              onClick={() => prob && openTcManager(prob)}
                              className="code-pill"
                              style={{ cursor: 'pointer', fontSize: '0.7rem' }}
                              title="Xem/sửa test case"
                            >
                              {prob ? prob.code : pId}
                            </span>
                          );
                        })}
                        {c.problemIds.length > 3 && (
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', alignSelf: 'center' }}>
                            +{c.problemIds.length - 3}
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }} onClick={e => e.stopPropagation()}>
                      <div style={{ display: 'inline-flex', gap: '5px', alignItems: 'center' }}>
                        {isRunning ? (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleToggleStatus(c, 'ended')}
                            style={{ padding: '3px 8px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            title="Kết thúc kỳ thi ngay"
                          >
                            <StopCircle size={12} /> Dừng
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleToggleStatus(c, 'running')}
                            style={{ padding: '3px 8px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            title={isUpcoming ? "Bắt đầu kỳ thi ngay" : "Mở lại kỳ thi"}
                          >
                            <Play size={12} /> {isUpcoming ? 'Bắt Đầu' : 'Mở Lại'}
                          </button>
                        )}

                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setQuickManageContest(c)}
                          style={{ padding: '3px 7px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                          title="Quản lý nhanh đề bài & testcase"
                        >
                          <Layers size={12} /> Đề & Test
                        </button>

                        <div style={{ position: 'relative' }}>
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => setOpenRowMenuId(prev => prev === c.id ? null : c.id)}
                            aria-label="Thao tác khác"
                            aria-expanded={openRowMenuId === c.id}
                            style={{ padding: '3px 6px' }}
                            title="Thao tác khác"
                          >
                            <MoreHorizontal size={13} />
                          </button>
                          {openRowMenuId === c.id && (
                            <div
                              className="glass-panel"
                              style={{
                                position: 'absolute',
                                right: 0,
                                top: 'calc(100% + 4px)',
                                minWidth: '175px',
                                padding: '6px',
                                zIndex: 40,
                                borderRadius: '10px',
                                boxShadow: '0 10px 28px rgba(0,0,0,0.4)',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '4px'
                              }}
                            >
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => { setOpenRowMenuId(null); openPreviewFromContest(c); }}
                                style={{ justifyContent: 'flex-start', gap: '6px', fontSize: '0.76rem', color: 'var(--accent-cyan)' }}
                              >
                                <Eye size={12} /> Xem trước (Góc nhìn HS)
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => { setOpenRowMenuId(null); handleOpenLeaderboard(c); }}
                                style={{ justifyContent: 'flex-start', gap: '6px', fontSize: '0.76rem' }}
                              >
                                <Trophy size={12} style={{ color: 'var(--accent-amber)' }} /> Bảng xếp hạng
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => { setOpenRowMenuId(null); handleOpenOfficialReport(c); }}
                                style={{ justifyContent: 'flex-start', gap: '6px', fontSize: '0.76rem', color: 'var(--accent-emerald)' }}
                              >
                                <FileCheck size={12} /> Bảng điểm báo cáo
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => { setOpenRowMenuId(null); setProjectorContest(c); }}
                                style={{ justifyContent: 'flex-start', gap: '6px', fontSize: '0.76rem' }}
                              >
                                <Monitor size={12} /> Chiếu bảng (URL + PIN)
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => { setOpenRowMenuId(null); handleCloneContest(c); }}
                                style={{ justifyContent: 'flex-start', gap: '6px', fontSize: '0.76rem' }}
                              >
                                <Copy size={12} /> Nhân bản kỳ thi
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => { setOpenRowMenuId(null); handleOpenEditModal(c); }}
                                style={{ justifyContent: 'flex-start', gap: '6px', fontSize: '0.76rem' }}
                              >
                                <Edit3 size={12} /> Chỉnh sửa kỳ thi
                              </button>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                onClick={() => { setOpenRowMenuId(null); handleDeleteContest(c.id, c.title); }}
                                style={{ justifyContent: 'flex-start', gap: '6px', fontSize: '0.76rem', color: 'var(--accent-rose)' }}
                              >
                                <Trash2 size={12} /> Xóa kỳ thi
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── MODAL: TẠO / CHỈNH SỬA KỲ THI (4-STEP WIZARD) ───────────────────── */}
      {isModalOpen && (
        <ContestWizardModal
          serverUrl={serverUrl}
          editingContestId={editingContestId}
          wizardStep={wizardStep}
          setWizardStep={setWizardStep}
          formContest={formContest}
          setFormContest={setFormContest}
          contests={contests}
          problems={problems}
          classes={classes}
          users={users}
          studentScopeSearch={studentScopeSearch}
          setStudentScopeSearch={setStudentScopeSearch}
          draftStatus={draftStatus}
          hasRestoredDraft={hasRestoredDraft}
          isSavingContest={isSavingContest}
          handleManualSaveDraft={handleManualSaveDraft}
          handleClearDraft={handleClearDraft}
          handleCloseModalWithCheck={handleCloseModalWithCheck}
          handleSaveContest={handleSaveContest}
          handleDurationChange={handleDurationChange}
          handleStartTimeChange={handleStartTimeChange}
          handleEndTimeChange={handleEndTimeChange}
          pendingContestPdf={pendingContestPdf}
          setPendingContestPdf={setPendingContestPdf}
          removeContestPdf={removeContestPdf}
          setRemoveContestPdf={setRemoveContestPdf}
          contestPdfInputRef={contestPdfInputRef}
          handleContestPdfSelected={handleContestPdfSelected}
          isReformingContest={isReformingContest}
          reformContestFileInputRef={reformContestFileInputRef}
          handleReformContestFile={handleReformContestFile}
          setShowContestPasteModal={setShowContestPasteModal}
          reformContestSuccess={reformContestSuccess}
          importedFolderProblems={importedFolderProblems}
          setImportedFolderProblems={setImportedFolderProblems}
          folderErrors={folderErrors}
          folderSuccessMsg={folderSuccessMsg}
          isReadingFolder={isReadingFolder}
          folderInputRef={folderInputRef}
          fileInputRef={fileInputRef}
          handleTestFilesUpload={handleTestFilesUpload}
          handleDistributePoints={handleDistributePoints}
          updateProblemConfig={updateProblemConfig}
          handleDeleteImportedProblem={handleDeleteImportedProblem}
          handleOpenSampleModal={openSampleModal}
          onPreviewContest={openPreviewFromDraft}
        />
      )}

      {/* ── MODAL: THẺ CHIẾU BẢNG PHÒNG THI (PROJECTOR CARD) ────────────────── */}
      {projectorContest && (
        <ProjectorCardModal
          contest={projectorContest}
          serverUrl={serverUrl}
          onClose={() => setProjectorContest(null)}
        />
      )}

      {/* ── MODAL: QUẢN LÝ ĐỀ & TEST CASES CỦA RIÊNG KỲ THI (Quick Manager) ── */}
      {quickManageContest && (
        <div className="modal-overlay" onClick={() => setQuickManageContest(null)}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            style={{ width: '100%', maxWidth: '820px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', padding: '24px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Layers size={20} style={{ color: 'var(--accent-cyan)' }} />
                  <h3 style={{ fontSize: '1.2rem', margin: 0 }}>Đề Bài & Test Cases: {quickManageContest.title}</h3>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Thêm, xóa bài tập và trực tiếp quản lý bộ test case cho kỳ thi này
                </div>
              </div>

              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setQuickManageContest(null)}>
                <X size={15} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setFormContest(quickManageContest);
                  setEditingContestId(quickManageContest.id);
                  setProblemPickerTab('create_direct');
                  setQuickManageContest(null);
                  setIsModalOpen(true);
                }}
              >
                <Plus size={14} /> Tạo Bài Mới & Nạp Test Vào Kỳ Thi
              </button>

              <button
                className="btn btn-secondary btn-sm"
                onClick={() => openSampleModal()}
              >
                <FolderDown size={14} /> Nạp Bài Từ Thư Mục TEST/
              </button>

              {quickManageContest.pdfUrl && (
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => setPdfViewerModal({ title: quickManageContest.title, url: `${serverUrl}${quickManageContest.pdfUrl}`, fileName: quickManageContest.pdfFileName, statementHtml: quickManageContest.statementHtml })}
                >
                  <FileText size={14} color="#f87171" /> Xem Đề Thi PDF
                </button>
              )}
            </div>

            <div style={{ flex: 1, overflowY: 'auto' }}>
              {(quickManageContest.problemIds || []).length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                  Kỳ thi này chưa có bài tập nào. Hãy bấm nút tạo bài mới ở trên!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {quickManageContest.problemIds.map((pId, idx) => {
                    const prob = problems.find(p => p.id === pId || p.code === pId);
                    return (
                      <div
                        key={pId}
                        style={{
                          padding: '12px 16px',
                          background: 'var(--bg-surface)',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between'
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.85rem' }}>#{idx + 1}</span>
                            <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>[{prob ? prob.code : pId}]</strong>
                            <span style={{ fontWeight: 600 }}>{prob ? prob.title : 'Bài tập không xác định'}</span>
                            {prob?.pdfUrl && (
                              <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', fontSize: '0.7rem' }}>
                                Có Đề PDF
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                            Bộ test: <strong>{prob?.testCount ?? prob?.testCases?.length ?? 0} test cases</strong> • Điểm: {prob?.points || 100}đ • Time: {prob?.timeLimit || 1000}ms
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: '6px' }}>
                          {prob && (
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => openTcManager(prob)}
                              style={{ fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            >
                              <Layers size={13} /> Test Cases ({prob?.testCount ?? prob?.testCases?.length ?? 0})
                            </button>
                          )}
                          {prob?.pdfUrl && (
                            <button
                              className="btn btn-outline btn-sm"
                              onClick={() => setPdfViewerModal({ title: prob.title, url: `${serverUrl}${prob.pdfUrl}`, fileName: prob.pdfFileName })}
                              title="Xem đề PDF"
                            >
                              <FileText size={13} />
                            </button>
                          )}
                          <button
                            className="btn btn-outline btn-sm"
                            style={{ color: 'var(--accent-rose)' }}
                            onClick={() => {
                              setConfirmDialog({
                                title: 'Gỡ bài khỏi kỳ thi',
                                message: `Gỡ bài "${prob?.title || pId}" khỏi kỳ thi này?`,
                                onConfirm: async () => {
                                  const updatedProblemIds = quickManageContest.problemIds.filter(id => id !== pId);
                                  await apiFetch(`${serverUrl}/api/contests/${quickManageContest.id}`, {
                                    method: 'PUT',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ problemIds: updatedProblemIds })
                                  });
                                  setQuickManageContest({ ...quickManageContest, problemIds: updatedProblemIds });
                                  fetchInitialData();
                                }
                              });
                            }}
                            title="Gỡ khỏi kỳ thi"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: TEST CASE MANAGER CHO BÀI TẬP ──────────────── */}
      {tcModalProblem && (
        <div className="modal-overlay" onClick={() => setTcModalProblem(null)}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            style={{ width: '100%', maxWidth: '820px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', padding: '24px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Layers size={20} style={{ color: 'var(--accent-cyan)' }} />
                  <h3 style={{ fontSize: '1.2rem', margin: 0 }}>
                    Quản Lý Test Cases: [{tcModalProblem.code}] {tcModalProblem.title}
                  </h3>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Tổng cộng: {tcList.length} test cases • Điểm: {tcList.reduce((s, tc) => s + (tc.score || 0), 0)} / {tcModalProblem.points || 100}đ
                </div>
              </div>

              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setTcModalProblem(null)}>
                <X size={15} />
              </button>
            </div>

            {/* Actions Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => setIsAddingTcToModal(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                >
                  <Plus size={14} /> Thêm Test Case
                </button>
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    if (tcList.length === 0) return;
                    const each = Math.max(1, Math.round(100 / tcList.length));
                    setTcList(tcList.map(tc => ({ ...tc, score: each })));
                  }}
                  title="Tự động chia đều 100 điểm cho các test"
                >
                  ⚡ Chia Đều Điểm
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {tcSaveSuccess && (
                  <span style={{ fontSize: '0.8rem', color: 'var(--accent-emerald)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <CheckCircle2 size={15} /> Đã lưu thành công!
                  </span>
                )}
                <button
                  className="btn btn-primary btn-sm"
                  onClick={handleSaveTcList}
                  disabled={savingTcList}
                  style={{ padding: '6px 18px', fontWeight: 600 }}
                >
                  {savingTcList ? 'Đang Lưu...' : '💾 Lưu Bộ Test'}
                </button>
              </div>
            </div>

            {/* Inline Add Test Form */}
            {isAddingTcToModal && (
              <div style={{ background: 'var(--bg-surface-elevated)', padding: '14px', borderRadius: 'var(--radius-sm)', marginBottom: '14px', border: '1px solid var(--border-medium)' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '8px', marginBottom: '8px' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>TÊN TEST CASE</label>
                    <input
                      type="text"
                      className="input-field"
                      placeholder={`test${String(tcList.length + 1).padStart(2, '0')}`}
                      value={modalNewTc.name}
                      onChange={e => setModalNewTc({ ...modalNewTc, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>ĐIỂM SỐ</label>
                    <input
                      type="number"
                      className="input-field"
                      value={modalNewTc.score}
                      onChange={e => setModalNewTc({ ...modalNewTc, score: Number(e.target.value) })}
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', marginTop: '16px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={modalNewTc.isSample}
                        onChange={e => setModalNewTc({ ...modalNewTc, isSample: e.target.checked })}
                      />
                      <span>Test Ví Dụ (Công khai)</span>
                    </label>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>INPUT ({tcModalProblem.code.toLowerCase()}.inp)</label>
                    <textarea
                      className="input-field"
                      rows={3}
                      style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                      placeholder="Dữ liệu vào"
                      value={modalNewTc.input}
                      onChange={e => setModalNewTc({ ...modalNewTc, input: e.target.value })}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>EXPECTED OUTPUT ({tcModalProblem.code.toLowerCase()}.out)</label>
                    <textarea
                      className="input-field"
                      rows={3}
                      style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}
                      placeholder="Kết quả chuẩn"
                      value={modalNewTc.expectedOutput}
                      onChange={e => setModalNewTc({ ...modalNewTc, expectedOutput: e.target.value })}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                  <button className="btn btn-outline btn-sm" onClick={() => setIsAddingTcToModal(false)}>
                    Hủy
                  </button>
                  <button className="btn btn-primary btn-sm" onClick={handleAddTcToModal}>
                    <Check size={13} /> Thêm Vào Danh Sách
                  </button>
                </div>
              </div>
            )}

            {/* Test Cases Table */}
            <div style={{ flex: 1, overflowY: 'auto' }}>
              {tcList.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                  Bài tập này chưa có test case nào. Hãy thêm test case mới!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {tcList.map((tc, idx) => (
                    <div
                      key={tc.id || idx}
                      style={{
                        padding: '10px 14px',
                        background: 'var(--bg-surface)',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ fontWeight: 600, color: 'var(--text-muted)', fontSize: '0.8rem', width: '20px' }}>
                          #{idx + 1}
                        </span>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)' }}>
                              {tc.name || `test${idx + 1}`}
                            </strong>
                            {tc.isSample && (
                              <span style={{ fontSize: '0.68rem', padding: '1px 6px', borderRadius: '4px', background: 'rgba(56,189,248,0.2)', color: '#38bdf8' }}>
                                Test mẫu
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px', fontFamily: 'var(--font-mono)' }}>
                            In: {tc.input ? tc.input.replace(/\n/g, ' ').slice(0, 30) : '(trống)'} • Out: {tc.expectedOutput ? tc.expectedOutput.replace(/\n/g, ' ').slice(0, 30) : '(trống)'}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Điểm:</span>
                          <input
                            type="number"
                            style={{ width: '60px', padding: '3px 6px', fontSize: '0.8rem', textAlign: 'center' }}
                            className="input-field"
                            value={tc.score || 0}
                            onChange={e => {
                              const val = Number(e.target.value);
                              setTcList(tcList.map((item, i) => i === idx ? { ...item, score: val } : item));
                            }}
                          />
                        </div>

                        <button
                          className="btn btn-outline btn-sm"
                          style={{ color: 'var(--accent-rose)', padding: '5px' }}
                          onClick={() => setTcList(tcList.filter((_, i) => i !== idx))}
                          title="Xóa test case"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: NẠP ĐỀ MẪU TỪ THƯ MỤC TEST (LUCKY, PLAN, TEAM) ─ */}
      {sampleModalOpen && createPortal(
        <div className="modal-overlay" onClick={() => setSampleModalOpen(false)} style={{ zIndex: 1350 }}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            style={{ width: '100%', maxWidth: '720px', maxHeight: '88vh', display: 'flex', flexDirection: 'column', padding: '24px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FolderDown size={20} style={{ color: 'var(--primary-light)' }} />
                <h3 style={{ fontSize: '1.2rem', margin: 0 }}>Nạp Đề Mẫu Từ Thư Mục TEST/</h3>
              </div>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setSampleModalOpen(false)}>
                <X size={15} />
              </button>
            </div>

            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginBottom: '16px' }}>
              Hệ thống tự động phát hiện các bài tập có sẵn trong thư mục <strong>TEST/</strong> (bao gồm toàn bộ test case .inp/.out và file đề bài PDF). Bấm nạp để tự động đưa vào đề thi!
            </p>

            {sampleImportMsg && (
              <div style={{ background: 'rgba(16,185,129,0.15)', color: '#34d399', padding: '10px 14px', borderRadius: 'var(--radius-sm)', marginBottom: '14px', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle2 size={16} /> {sampleImportMsg}
              </div>
            )}

            <div style={{ flex: 1, overflowY: 'auto' }}>
              {sampleLoading ? (
                <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>Đang quét thư mục TEST/...</div>
              ) : sampleProblems.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px', color: 'var(--text-muted)' }}>
                  Không tìm thấy bài tập nào trong thư mục TEST/.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {sampleProblems.map(sp => (
                    <div
                      key={sp.folder}
                      style={{
                        padding: '14px 16px',
                        background: 'var(--bg-surface)',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <strong style={{ fontFamily: 'var(--font-mono)', color: 'var(--accent-cyan)', fontSize: '1rem' }}>
                            {sp.folder}
                          </strong>
                          <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>
                            {sp.title || `Bài tập ${sp.folder}`}
                          </span>
                          {sp.hasPdf && (
                            <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', fontSize: '0.7rem' }}>
                              📄 Có Đề PDF ({sp.pdfFileName})
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                          Số lượng testcase có sẵn: <strong>{sp.testCount} tests</strong> ({sp.folder.toLowerCase()}.inp & .out)
                        </div>
                      </div>

                      <button
                        className="btn btn-primary btn-sm"
                        disabled={importingSample}
                        onClick={() => handleImportSampleToContest(sp.folder)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <Plus size={13} /> Nạp Vào Kỳ Thi
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '16px', borderTop: '1px solid var(--border-subtle)', paddingTop: '14px' }}>
              <button
                className="btn btn-secondary btn-sm"
                disabled={importingSample || sampleProblems.length === 0}
                onClick={() => handleImportSampleToContest(undefined, true)}
              >
                Nạp Tất Cả ({sampleProblems.length} Bài) Vào Đề Thi
              </button>

              <button className="btn btn-outline btn-sm" onClick={() => setSampleModalOpen(false)}>
                Đóng
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── MODAL: XEM TRỰC TIẾP FILE ĐỀ THI / ĐỀ BÀI ─────── */}
      {pdfViewerModal && (
        <div className="modal-overlay" onClick={() => setPdfViewerModal(null)}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            style={{ width: '95%', maxWidth: '980px', height: '88vh', display: 'flex', flexDirection: 'column', padding: '20px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileText size={20} color="var(--accent-rose)" />
                <h3 style={{ fontSize: '1.15rem', margin: 0 }}>Xem Đề Bài: {pdfViewerModal.title}</h3>
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => downloadAuthenticatedFile(pdfViewerModal.url.startsWith('http') ? pdfViewerModal.url : `${serverUrl}${pdfViewerModal.url}`, pdfViewerModal.fileName || 'de_thi').catch(error => showToast('error', error.message))}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  <Download size={13} /> Tải Về Máy
                </button>
                <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setPdfViewerModal(null)}>
                  <X size={15} />
                </button>
              </div>
            </div>

            <div style={{ flex: 1, minHeight: 0 }}>
              <StatementViewer
                src={pdfViewerModal.url}
                fileName={pdfViewerModal.fileName}
                title={pdfViewerModal.title}
                serverUrl={serverUrl}
                fallbackHtml={pdfViewerModal.statementHtml}
              />
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: BẢNG ĐIỂM KỲ THI ──────────────────────────── */}
      {leaderboardContest && (() => {
        const contestProblemsForModal = (leaderboardContest.problemIds || []).map(pid => {
          const p = problems.find(item => item.id === pid);
          return {
            id: pid,
            code: p?.code || pid,
            title: p?.title || p?.code || pid,
            points: p?.points || 100
          };
        });

        return (
          <div className="modal-overlay" onClick={() => setLeaderboardContest(null)}>
            <div
              className="glass-panel"
              role="dialog"
              aria-modal="true"
              style={{ width: '100%', maxWidth: '960px', maxHeight: '88vh', display: 'flex', flexDirection: 'column', padding: '24px' }}
              onClick={e => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '10px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Trophy size={20} style={{ color: 'var(--accent-amber)' }} />
                    <h3 style={{ fontSize: '1.2rem', margin: 0 }}>Bảng Điểm Kỳ Thi: {leaderboardContest.title}</h3>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                    Chế độ: <strong>{leaderboardContest.mode === 'offline' ? 'Offline (Mạng LAN)' : 'Online (Internet)'}</strong> • Thời lượng: {leaderboardContest.durationMinutes} phút • Gồm {contestProblemsForModal.length} bài thi
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => downloadAuthenticatedFile(`${serverUrl}/api/contests/${leaderboardContest.id}/export-leaderboard-csv`, `BXH_${leaderboardContest.title}.csv`).catch(err => showToast('error', err.message))}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}
                    title="Xuất bảng xếp hạng chi tiết điểm từng bài thi ra Excel / CSV"
                  >
                    <FileSpreadsheet size={14} color="var(--accent-emerald)" /> Xuất Excel (Điểm thành phần)
                  </button>

                  <button
                    type="button"
                    onClick={() => downloadAuthenticatedFile(`${serverUrl}/api/contests/${leaderboardContest.id}/export-audit-log`, `Nhat_Ky_Thi_${leaderboardContest.title}.txt`).catch(err => showToast('error', err.message))}
                    className="btn btn-outline btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}
                    title="Tải file nhật ký coi thi (rời tab, nộp bài, thời gian làm bài) dạng văn bản .txt"
                  >
                    <FileText size={14} color="var(--primary)" /> Tải Nhật Ký Thi (.txt)
                  </button>

                  <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setLeaderboardContest(null)}>
                    <X size={15} />
                  </button>
                </div>
              </div>

              <div style={{ flex: 1, overflowY: 'auto' }}>
                {loadingScores ? (
                  <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Đang tính toán bảng điểm...</div>
                ) : (!Array.isArray(contestScores) || contestScores.length === 0) ? (
                  <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
                    Chưa có thí sinh nào nộp bài trong kỳ thi này.
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.86rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                          <th style={{ padding: '10px 12px', width: '50px' }}>HẠNG</th>
                          <th style={{ padding: '10px 12px' }}>THÍ SINH</th>
                          {contestProblemsForModal.map(p => (
                            <th key={p.id} style={{ padding: '10px 10px', textAlign: 'center', minWidth: '70px', fontSize: '0.8rem' }}>
                              <div>{p.code}</div>
                              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 'normal' }}>({p.points}đ)</span>
                            </th>
                          ))}
                          <th style={{ padding: '10px 12px', textAlign: 'center' }}>TỔNG ĐIỂM</th>
                          <th style={{ padding: '10px 12px', textAlign: 'center' }}>SỐ BÀI GIẢI ĐƯỢC</th>
                          <th style={{ padding: '10px 12px', textAlign: 'center' }}>LẦN NỘP</th>
                        </tr>
                      </thead>
                      <tbody>
                        {contestScores.map((entry: any, idx: number) => (
                          <tr key={entry.userId} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                            <td style={{ padding: '12px 12px', fontWeight: 600 }}>
                              {idx === 0 ? '🥇 1' : idx === 1 ? '🥈 2' : idx === 2 ? '🥉 3' : idx + 1}
                            </td>
                            <td style={{ padding: '12px 12px', fontWeight: 600 }}>
                              {entry.userName}
                              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block' }}>@{entry.username}</span>
                            </td>
                            {contestProblemsForModal.map(p => {
                              const pObj = entry.problemScores?.[p.id] || entry.solvedProblems?.[p.id];
                              const pScore = typeof pObj === 'object' ? (pObj?.score ?? 0) : (Number(pObj) || 0);
                              const isAc = pObj?.status === 'AC' || (pScore >= p.points && pScore > 0);
                              return (
                                <td
                                  key={p.id}
                                  style={{
                                    padding: '12px 10px',
                                    textAlign: 'center',
                                    fontFamily: 'var(--font-mono)',
                                    fontWeight: 600,
                                    color: isAc ? 'var(--accent-emerald)' : (pScore > 0 ? 'var(--accent-amber)' : 'var(--text-muted)')
                                  }}
                                >
                                  {pScore}
                                </td>
                              );
                            })}
                            <td style={{ padding: '12px 12px', fontWeight: 600, color: 'var(--accent-emerald)', fontSize: '0.95rem', textAlign: 'center' }}>
                              {entry.totalScore}
                            </td>
                            <td style={{ padding: '12px 12px', fontFamily: 'var(--font-mono)', textAlign: 'center' }}>
                              {entry.problemsSolved ?? 0} bài
                            </td>
                            <td style={{ padding: '12px 12px', color: 'var(--text-muted)', textAlign: 'center' }}>
                              {entry.totalSubmissions ?? 0}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      {/* ── MODAL: TẠO BẢNG ĐIỂM CHÍNH THỨC (BÁO CÁO CHỈ REAL PARTICIPANTS) ─ */}
      {officialReportModal && (
        <div className="modal-overlay" onClick={() => setOfficialReportModal(null)}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            style={{ width: '100%', maxWidth: '820px', maxHeight: '92vh', display: 'flex', flexDirection: 'column', padding: '26px' }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header with Print & Export actions */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px', borderBottom: '1px solid var(--border-medium)', paddingBottom: '14px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileCheck size={22} style={{ color: 'var(--accent-emerald)' }} />
                  <h3 style={{ fontSize: '1.25rem', margin: 0, fontWeight: 600 }}>
                    BẢNG ĐIỂM BÁO CÁO KỲ THI
                  </h3>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  Kỳ thi: <strong>{officialReportModal.contestTitle}</strong> • Chỉ tính thí sinh <strong>Tham gia chính thức (REAL)</strong>, loại bỏ bài thi ảo
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => downloadAuthenticatedFile(`${serverUrl}/api/contests/${officialReportModal.contestId}/export-official-csv`, `Bang_Diem_${officialReportModal.contestTitle}.csv`).catch(error => showToast('error', error.message))}
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}
                  title="Xuất bảng điểm ra file Excel / CSV"
                >
                  <FileSpreadsheet size={14} color="var(--accent-emerald)" /> Xuất Excel
                </button>

                <button
                  type="button"
                  onClick={() => downloadAuthenticatedFile(`${serverUrl}/api/contests/${officialReportModal.contestId}/export-audit-log`, `Nhat_Ky_Thi_${officialReportModal.contestTitle}.txt`).catch(error => showToast('error', error.message))}
                  className="btn btn-outline btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}
                  title="Tải file nhật ký coi thi chi tiết dạng văn bản .txt"
                >
                  <FileText size={14} color="var(--primary)" /> Tải Nhật Ký Thi (.txt)
                </button>

                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    const printWindow = window.open('', '_blank');
                    if (!printWindow) {
                      showToast('error', 'Vui lòng cho phép mở cửa sổ popup để in bảng điểm!');
                      return;
                    }
                    printWindow.document.write(`
                      <!DOCTYPE html>
                      <html>
                      <head>
                        <title>Bảng Điểm - ${officialReportModal.contestTitle}</title>
                        <meta charset="utf-8" />
                        <style>
                          body { font-family: 'Times New Roman', Times, serif; padding: 40px; color: #000; }
                          .header { text-align: center; margin-bottom: 24px; }
                          .header h3 { margin: 0 0 4px 0; text-transform: uppercase; font-size: 14pt; }
                          .header h2 { margin: 0 0 6px 0; text-transform: uppercase; font-size: 18pt; font-weight: bold; }
                          .header p { margin: 0; font-size: 11pt; font-style: italic; }
                          table { width: 100%; border-collapse: collapse; margin-top: 18px; }
                          th, td { border: 1px solid #000; padding: 8px 10px; font-size: 12pt; text-align: left; }
                          th { background: #f2f2f2; text-align: center; font-weight: bold; }
                          .center { text-align: center; }
                          .footer { margin-top: 50px; display: flex; justify-content: flex-end; }
                          .footer-sign { text-align: center; font-size: 12pt; }
                        </style>
                      </head>
                      <body>
                        <div class="header">
                          <h3>TRƯỜNG TH-THCS-THPT TRÍ ĐỨC</h3>
                          <h2>BẢNG ĐIỂM KỲ THI</h2>
                          <h3>${officialReportModal.contestTitle}</h3>
                          <p>Thời gian: ${new Date().toLocaleDateString('vi-VN')} | Tổng số thí sinh: ${officialReportModal.rows?.length || 0}</p>
                        </div>
                        <table>
                          <thead>
                            <tr>
                              <th style="width: 6%;">STT</th>
                              <th style="width: 28%;">HỌ VÀ TÊN</th>
                              <th style="width: 14%;">LỚP</th>
                              ${(officialReportModal.problems || []).map((p: any) => `
                                <th style="text-align: center;">${p.code || p.title}<br/><span style="font-size: 8.5pt; font-weight: normal;">(${p.points || 100}đ)</span></th>
                              `).join('')}
                              <th style="width: 14%; text-align: center;">TỔNG ĐIỂM</th>
                            </tr>
                          </thead>
                          <tbody>
                            ${(officialReportModal.rows || []).map((r: any) => `
                              <tr>
                                <td class="center">${r.stt}</td>
                                <td><strong>${r.fullName}</strong></td>
                                <td class="center">${r.className}</td>
                                ${(officialReportModal.problems || []).map((p: any) => `
                                  <td class="center">${r.problemScores?.[p.id] !== undefined ? r.problemScores[p.id] : 0}</td>
                                `).join('')}
                                <td class="center" style="font-weight: bold; color: #047857;">${r.score}</td>
                              </tr>
                            `).join('')}
                          </tbody>
                        </table>
                        <div class="footer">
                          <div class="footer-sign">
                            <p style="font-style: italic; margin-bottom: 40px;">Ngày ...... tháng ...... năm 20...</p>
                            <p><strong>NGƯỜI LẬP BẢNG</strong></p>
                            <p style="margin-top: 50px;">(Ký và ghi rõ họ tên)</p>
                          </div>
                        </div>
                        <script>
                          window.onload = function() { window.print(); }
                        </script>
                      </body>
                      </html>
                    `);
                    printWindow.document.close();
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem' }}
                  title="In trực tiếp hoặc Lưu dưới dạng PDF"
                >
                  <Printer size={14} /> In / Xuất PDF
                </button>

                {!isEditingReport ? (
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => setIsEditingReport(true)}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem' }}
                    title="Chỉnh sửa họ tên, lớp, điểm hoặc lọc danh sách học sinh chính thức"
                  >
                    <Edit2 size={13} /> Sửa bảng điểm
                  </button>
                ) : (
                  <>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={handleSaveEditedReport}
                      disabled={savingReport}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem' }}
                      title="Lưu lại bảng điểm đã chỉnh sửa vào hệ thống"
                    >
                      <Save size={13} /> {savingReport ? 'Đang lưu...' : 'Lưu bảng điểm'}
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={handleAddReportRow}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem' }}
                      title="Thêm một thí sinh chính thức vào bảng điểm"
                    >
                      <Plus size={13} /> Thêm thí sinh
                    </button>
                    <button
                      className="btn btn-outline btn-sm"
                      onClick={() => setIsEditingReport(false)}
                      style={{ fontSize: '0.78rem' }}
                    >
                      Xong
                    </button>
                  </>
                )}

                {officialReportModal.isCustom && (
                  <button
                    className="btn btn-outline btn-sm"
                    onClick={handleResetReport}
                    disabled={savingReport}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', color: '#ef4444' }}
                    title="Khôi phục lại dữ liệu nộp bài thi thật ban đầu"
                  >
                    <RotateCcw size={13} /> Khôi phục gốc
                  </button>
                )}

                <button className="btn btn-outline btn-sm" onClick={() => { setOfficialReportModal(null); setIsEditingReport(false); }}>
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Document sheet view */}
            <div style={{ flex: 1, overflowY: 'auto', background: '#ffffff', color: '#0f172a', padding: '28px 32px', borderRadius: '4px', border: '1px solid #cbd5e1', boxShadow: '0 4px 16px rgba(0,0,0,0.06)' }}>
              <div style={{ textAlign: 'center', marginBottom: '22px' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 600, letterSpacing: '0.05em', color: '#475569', textTransform: 'uppercase' }}>
                  TRƯỜNG TH-THCS-THPT TRÍ ĐỨC
                </div>
                <h2 style={{ fontSize: '1.45rem', fontWeight: 600, margin: '6px 0', color: '#0f172a', textTransform: 'uppercase' }}>
                  BẢNG ĐIỂM KỲ THI
                </h2>
                <div style={{ fontSize: '1.05rem', fontWeight: 600, color: '#1d4ed8' }}>
                  {officialReportModal.contestTitle}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', fontSize: '0.8rem', color: '#64748b', marginTop: '4px', fontStyle: 'italic' }}>
                  <span>Thời gian: {new Date().toLocaleDateString('vi-VN')} • Xếp loại điểm chính thức</span>
                  {officialReportModal.isCustom && (
                    <span style={{ fontStyle: 'normal', padding: '2px 8px', borderRadius: '4px', background: '#fef3c7', color: '#b45309', fontWeight: 600, fontSize: '0.72rem', border: '1px solid #fde68a' }}>
                      Bản chỉnh sửa giáo viên
                    </span>
                  )}
                  {isEditingReport && (
                    <span style={{ fontStyle: 'normal', padding: '2px 8px', borderRadius: '4px', background: '#dbeafe', color: '#1d4ed8', fontWeight: 600, fontSize: '0.72rem', border: '1px solid #bfdbfe' }}>
                      Đang ở chế độ chỉnh sửa
                    </span>
                  )}
                </div>
              </div>

              {(!officialReportModal.rows || officialReportModal.rows.length === 0) ? (
                <div style={{ textAlign: 'center', padding: '40px', color: '#64748b', fontSize: '0.9rem' }}>
                  Chưa có thí sinh chính thức nào tham gia hoặc nộp bài trong kỳ thi này.
                  {isEditingReport && (
                    <div style={{ marginTop: '12px' }}>
                      <button className="btn btn-primary btn-sm" onClick={handleAddReportRow}>
                        <Plus size={14} /> Thêm thí sinh đầu tiên
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.92rem' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '2px solid #cbd5e1', color: '#1e293b' }}>
                        <th style={{ padding: '10px 10px', width: '6%', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 600 }}>STT</th>
                        <th style={{ padding: '10px 12px', minWidth: '160px', border: '1px solid #cbd5e1', fontWeight: 600 }}>HỌ VÀ TÊN</th>
                        <th style={{ padding: '10px 10px', width: '12%', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 600 }}>LỚP</th>
                        {(officialReportModal.problems || []).map((p: any) => (
                          <th key={p.id} style={{ padding: '10px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 600, fontSize: '0.82rem' }}>
                            <div>{p.code || p.title}</div>
                            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 400 }}>({p.points || 100}đ)</div>
                          </th>
                        ))}
                        <th style={{ padding: '10px 12px', width: '12%', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 600, color: '#047857' }}>TỔNG ĐIỂM</th>
                        {isEditingReport && (
                          <th style={{ padding: '10px 8px', width: '8%', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 600, color: '#dc2626' }}>XÓA</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {officialReportModal.rows.map((row: any) => (
                        <tr key={row.stt} style={{ borderBottom: '1px solid #e2e8f0', background: isEditingReport ? '#fdfdfe' : 'transparent' }}>
                          <td style={{ padding: '9px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 600, color: '#475569' }}>
                            {row.stt}
                          </td>
                          <td style={{ padding: '6px 10px', border: '1px solid #cbd5e1', fontWeight: 600, color: '#0f172a' }}>
                            {isEditingReport ? (
                              <input
                                type="text"
                                value={row.fullName}
                                onChange={e => handleUpdateReportRow(row.stt, 'fullName', e.target.value)}
                                style={{ width: '100%', padding: '4px 6px', border: '1px solid #94a3b8', borderRadius: '4px', fontSize: '0.88rem', fontWeight: 600, color: '#0f172a', background: '#fff' }}
                              />
                            ) : (
                              row.fullName
                            )}
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1', color: '#334155' }}>
                            {isEditingReport ? (
                              <input
                                type="text"
                                value={row.className}
                                onChange={e => handleUpdateReportRow(row.stt, 'className', e.target.value)}
                                style={{ width: '100%', padding: '4px 6px', border: '1px solid #94a3b8', borderRadius: '4px', textAlign: 'center', fontSize: '0.88rem', color: '#0f172a', background: '#fff' }}
                              />
                            ) : (
                              row.className
                            )}
                          </td>
                          {(officialReportModal.problems || []).map((p: any) => (
                            <td key={p.id} style={{ padding: '6px 6px', textAlign: 'center', border: '1px solid #cbd5e1', color: '#1e293b', fontWeight: 600 }}>
                              {isEditingReport ? (
                                <input
                                  type="number"
                                  min={0}
                                  value={row.problemScores?.[p.id] !== undefined ? row.problemScores[p.id] : 0}
                                  onChange={e => handleUpdateProblemScore(row.stt, p.id, e.target.value)}
                                  style={{ width: '60px', padding: '4px 4px', border: '1px solid #94a3b8', borderRadius: '4px', textAlign: 'center', fontSize: '0.88rem', fontWeight: 600, color: '#0f172a', background: '#fff' }}
                                />
                              ) : (
                                row.problemScores?.[p.id] !== undefined ? row.problemScores[p.id] : 0
                              )}
                            </td>
                          ))}
                          <td style={{ padding: '6px 8px', textAlign: 'center', border: '1px solid #cbd5e1', fontWeight: 600, color: '#059669', fontSize: '1rem' }}>
                            {isEditingReport ? (
                              <input
                                type="number"
                                min={0}
                                value={row.score}
                                onChange={e => handleUpdateReportRow(row.stt, 'score', Number(e.target.value) || 0)}
                                style={{ width: '70px', padding: '4px 4px', border: '1px solid #059669', borderRadius: '4px', textAlign: 'center', fontSize: '0.92rem', fontWeight: 600, color: '#047857', background: '#ecfdf5' }}
                              />
                            ) : (
                              row.score
                            )}
                          </td>
                          {isEditingReport && (
                            <td style={{ padding: '6px 4px', textAlign: 'center', border: '1px solid #cbd5e1' }}>
                              <button
                                type="button"
                                className="btn btn-sm"
                                onClick={() => handleDeleteReportRow(row.stt)}
                                style={{ padding: '4px 7px', background: '#fee2e2', color: '#dc2626', border: '1px solid #fca5a5', borderRadius: '4px', cursor: 'pointer' }}
                                title="Xóa thí sinh này khỏi bảng điểm chính thức"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {isEditingReport && (
                    <div style={{ marginTop: '14px', display: 'flex', gap: '8px' }}>
                      <button className="btn btn-secondary btn-sm" onClick={handleAddReportRow}>
                        <Plus size={13} /> Thêm thí sinh vào bảng điểm
                      </button>
                      <button className="btn btn-primary btn-sm" onClick={handleSaveEditedReport} disabled={savingReport}>
                        <Save size={13} /> Lưu bảng điểm chính thức
                      </button>
                    </div>
                  )}

                  <div style={{ marginTop: '36px', display: 'flex', justifyContent: 'flex-end' }}>
                    <div style={{ textAlign: 'center', fontSize: '0.88rem', color: '#334155', minWidth: '220px' }}>
                      <div style={{ fontStyle: 'italic', marginBottom: '40px', color: '#64748b' }}>
                        Ngày ...... tháng ...... năm 20...
                      </div>
                      <div style={{ fontWeight: 600, textTransform: 'uppercase' }}>
                        Người lập bảng
                      </div>
                      <div style={{ marginTop: '50px', fontSize: '0.8rem', color: '#475569' }}>
                        (Ký và ghi rõ họ tên)
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Paste Contest Text Reform Modal */}
      {showContestPasteModal && createPortal(
        <div className="modal-overlay" onClick={() => setShowContestPasteModal(false)} style={{ zIndex: 1350 }}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            style={{ width: '100%', maxWidth: '720px', padding: '24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileText size={18} color="var(--accent-emerald)" />
                <h3 style={{ fontSize: '1.15rem', margin: 0 }}>Dán Văn Bản Toàn Bộ Đề Thi Để Bóc Tách</h3>
              </div>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setShowContestPasteModal(false)}>
                <X size={15} />
              </button>
            </div>

            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
              Sao chép toàn bộ nội dung đề thi (gồm Header, bảng Tổng quan và các bài toán 1, 2, 3...) rồi dán vào khung bên dưới. Hệ thống sẽ tự động bóc tách thành Kỳ thi và danh sách các bài tập tương ứng.
            </p>

            <textarea
              className="input-field"
              rows={14}
              style={{ width: '100%', fontFamily: 'monospace', fontSize: '0.82rem', marginBottom: '16px' }}
              placeholder={`Ví dụ:\nSỞ GIÁO DỤC VÀ ĐÀO TẠO\nKỲ THI CHỌN HỌC SINH GIỎI...\nThời gian: 180 phút\n\nTỔNG QUAN ĐỀ THI\n1 Chuyến du lịch của Sasha GAS.* GAS.INP GAS.OUT\n...\nBài 1. Chuyến du lịch của Sasha (5,0 điểm)\n...`}
              value={contestPasteText}
              onChange={(e) => setContestPasteText(e.target.value)}
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowContestPasteModal(false)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!contestPasteText.trim() || isReformingContest}
                onClick={() => handleReformContestText(contestPasteText)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  border: 'none'
                }}
              >
                <Sparkles size={14} />
                {isReformingContest ? 'Đang bóc tách đề...' : 'Bóc Tách & Nạp Vào Kỳ Thi'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      <ConfirmModal
        isOpen={Boolean(confirmDialog)}
        title={confirmDialog?.title || 'Xác nhận'}
        description={confirmDialog?.message || ''}
        confirmLabel="Xác nhận"
        cancelLabel="Hủy"
        variant="danger"
        isLoading={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setConfirmDialog(null);
        }}
        onConfirm={async () => {
          if (!confirmDialog) return;
          setConfirmBusy(true);
          try {
            await confirmDialog.onConfirm();
            setConfirmDialog(null);
          } catch (err: any) {
            showToast('error', err?.message || 'Thao tác thất bại');
          } finally {
            setConfirmBusy(false);
          }
        }}
      />

      {/* ── MODAL: XEM TRƯỚC KỲ THI NHƯ HỌC SINH (PREVIEW AS STUDENT) ── */}
      {previewContestData && createPortal(
        <div className="modal-overlay" onClick={() => setPreviewContestData(null)} style={{ zIndex: 1400 }}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '94vw',
              maxWidth: '1240px',
              height: '90vh',
              display: 'flex',
              flexDirection: 'column',
              padding: 0,
              overflow: 'hidden',
              borderRadius: '16px',
              border: '1px solid rgba(56, 189, 248, 0.35)'
            }}
          >
            {/* Preview Banner + Tab Switcher */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              padding: '12px 18px',
              background: 'linear-gradient(90deg, rgba(14,165,233,0.16), rgba(99,102,241,0.12))',
              borderBottom: '1px solid var(--border-subtle)',
              flexWrap: 'wrap'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span className="badge" style={{ background: 'rgba(56,189,248,0.2)', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.45)', fontWeight: 700, fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Eye size={12} /> XEM TRƯỚC NHƯ HỌC SINH
                </span>
                <strong style={{ fontSize: '0.96rem', color: 'var(--text-main)' }}>{previewContestData.title}</strong>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ display: 'flex', background: 'var(--bg-surface)', padding: '3px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    className={`linear-tab ${previewTab === 'lobby' ? 'active' : ''}`}
                    onClick={() => setPreviewTab('lobby')}
                    style={{ fontSize: '0.78rem', padding: '5px 12px' }}
                  >
                    1. Sảnh Chờ (Lobby)
                  </button>
                  <button
                    type="button"
                    className={`linear-tab ${previewTab === 'arena' ? 'active' : ''}`}
                    onClick={() => setPreviewTab('arena')}
                    style={{ fontSize: '0.78rem', padding: '5px 12px' }}
                  >
                    2. Giao Diện Phòng Thi ({previewContestData.problems.length} bài)
                  </button>
                </div>
                <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng xem trước" onClick={() => setPreviewContestData(null)}>
                  <X size={15} />
                </button>
              </div>
            </div>

            {/* Body */}
            {previewTab === 'lobby' ? (
              <div style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: '20px', alignItems: 'start' }}>
                <div className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="badge badge-primary">{previewContestData.mode === 'offline' ? 'Phòng máy LAN' : 'Trực tuyến'}</span>
                    <span className="badge" style={{ background: 'rgba(16,185,129,0.14)', color: 'var(--accent-emerald)' }}>
                      {previewContestData.durationMinutes} phút
                    </span>
                    <span className="badge" style={{ background: 'rgba(245,158,11,0.14)', color: 'var(--accent-amber)' }}>
                      {previewContestData.ioMode === 'freopen' ? 'Đọc/ghi file (freopen)' : 'Standard I/O (stdin/stdout)'}
                    </span>
                    {previewContestData.pinCode && (
                      <span className="badge" style={{ background: 'rgba(244,63,94,0.14)', color: 'var(--accent-rose)' }}>
                        <Lock size={11} /> Yêu cầu mã PIN
                      </span>
                    )}
                  </div>
                  <h2 style={{ margin: 0, fontSize: '1.35rem' }}>{previewContestData.title}</h2>
                  <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>
                    {previewContestData.description?.trim() || 'Không có mô tả thêm cho kỳ thi này.'}
                  </p>

                  <div style={{ padding: '12px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)', fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{ fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <ShieldAlert size={14} color="var(--accent-amber)" /> Quy định phòng thi
                    </div>
                    <div style={{ color: 'var(--text-secondary)' }}>
                      • Chống chuyển tab: <strong>{previewContestData.antiCheat?.preventTabSwitch ? `Bật (tối đa ${previewContestData.antiCheat?.maxTabViolations ?? 3} lần)` : 'Tắt'}</strong>
                    </div>
                    <div style={{ color: 'var(--text-secondary)' }}>
                      • Chặn Copy/Paste: <strong>{previewContestData.antiCheat?.preventCopyPaste ? 'Bật' : 'Tắt'}</strong> • Khóa thiết bị: <strong>{previewContestData.antiCheat?.matchDevice ? 'Bật' : 'Tắt'}</strong>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setPreviewTab('arena')}
                    style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Play size={14} /> Vào Thử Giao Diện Phòng Thi →
                  </button>
                </div>

                <div className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontWeight: 600, fontSize: '0.92rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>Danh sách bài tập ({previewContestData.problems.length})</span>
                    <span style={{ fontSize: '0.78rem', color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)' }}>
                      Tổng: {previewContestData.problems.reduce((s, p) => s + (Number(p.points) || 0), 0)}đ
                    </span>
                  </div>
                  {previewContestData.problems.length === 0 ? (
                    <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                      Chưa có bài tập nào được gắn vào kỳ thi này.
                    </div>
                  ) : (
                    previewContestData.problems.map((p, idx) => (
                      <div
                        key={p.id}
                        onClick={() => { setPreviewProblemIdx(idx); setPreviewTab('arena'); }}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-subtle)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '10px'
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.86rem' }}>
                            <span style={{ color: 'var(--primary)', fontFamily: 'var(--font-mono)', marginRight: '6px' }}>#{idx + 1} {p.code}</span>
                            {p.title}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                            {p.timeLimit}ms • {p.memoryLimit}MB
                          </div>
                        </div>
                        <span className="badge badge-primary" style={{ fontFamily: 'var(--font-mono)' }}>{p.points}đ</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
                {/* Simulated Student Exam Problem Bar */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '8px 16px', background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-subtle)', overflowX: 'auto' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {previewContestData.problems.map((p, idx) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPreviewProblemIdx(idx)}
                        style={{
                          padding: '5px 11px',
                          borderRadius: '8px',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: `1px solid ${previewProblemIdx === idx ? 'var(--primary)' : 'var(--border-subtle)'}`,
                          background: previewProblemIdx === idx ? 'rgba(99,102,241,0.16)' : 'var(--bg-surface-elevated)',
                          color: previewProblemIdx === idx ? 'var(--primary)' : 'var(--text-main)',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        Bài {idx + 1}: {p.code} ({p.points}đ)
                      </button>
                    ))}
                  </div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.84rem', color: 'var(--accent-emerald)', display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}>
                    <Clock size={13} /> {String(previewContestData.durationMinutes).padStart(2, '0')}:00
                  </div>
                </div>

                {/* Split Preview: Statement (Left) + Simulated Editor (Right) */}
                {(() => {
                  const curProb = previewContestData.problems[previewProblemIdx] || previewContestData.problems[0];
                  const viewerSrc = curProb?.pdfUrl || previewContestData.pdfUrl || '';
                  const viewerFile = curProb?.pdfFileName || previewContestData.pdfFileName;
                  return (
                    <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '1.1fr 0.9fr', overflow: 'hidden' }}>
                      <div style={{ minHeight: 0, overflowY: 'auto', padding: '16px', borderRight: '1px solid var(--border-subtle)' }}>
                        {viewerSrc || previewContestData.statementHtml ? (
                          <div style={{ height: '100%', minHeight: '420px' }}>
                            <StatementViewer
                              src={viewerSrc}
                              fileName={viewerFile}
                              title={curProb ? `${curProb.code} — ${curProb.title}` : previewContestData.title}
                              serverUrl={serverUrl}
                              fallbackHtml={previewContestData.statementHtml}
                            />
                          </div>
                        ) : curProb ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <h3 style={{ margin: 0 }}>{curProb.code}: {curProb.title}</h3>
                            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                              Giới hạn: {curProb.timeLimit}ms • {curProb.memoryLimit}MB • Điểm: {curProb.points}đ
                            </div>
                            <div style={{ fontSize: '0.88rem', color: 'var(--text-main)', whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                              {curProb.statement?.trim() || 'Chưa có nội dung đề bài văn bản (hoặc đề nằm trong file PDF/DOCX chung).'}
                            </div>
                            {Array.isArray(curProb.samples) && curProb.samples.length > 0 && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '6px' }}>
                                {curProb.samples.map((s, sIdx) => (
                                  <div key={sIdx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', padding: '10px', borderRadius: '8px', background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                                    <div>
                                      <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>INPUT MẪU #{sIdx + 1}</div>
                                      <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.78rem', whiteSpace: 'pre-wrap' }}>{s.input}</pre>
                                    </div>
                                    <div>
                                      <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '4px' }}>OUTPUT MẪU #{sIdx + 1}</div>
                                      <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.78rem', whiteSpace: 'pre-wrap' }}>{s.output}</pre>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                            Chưa có đề bài hoặc file PDF để hiển thị.
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', background: '#0b1020', padding: '16px', gap: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem', color: '#94a3b8' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', color: '#38bdf8', fontWeight: 600 }}>
                            {curProb ? `${curProb.code}.cpp` : 'solution.cpp'} (C++11 / g++ -O2)
                          </span>
                          <span>Chế độ xem trước — Không nộp bài thật</span>
                        </div>
                        <pre style={{
                          flex: 1,
                          margin: 0,
                          padding: '14px',
                          borderRadius: '10px',
                          background: '#0f172a',
                          border: '1px solid rgba(255,255,255,0.08)',
                          color: '#cbd5e1',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.82rem',
                          lineHeight: 1.55,
                          overflow: 'auto'
                        }}>{`#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
${previewContestData.ioMode === 'freopen' && curProb ? `    freopen("${curProb.code.toLowerCase()}.inp", "r", stdin);
    freopen("${curProb.code.toLowerCase()}.out", "w", stdout);
` : ''}    return 0;
}`}</pre>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {toast && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 10001,
            padding: '10px 16px',
            borderRadius: '10px',
            fontSize: '0.85rem',
            fontWeight: 500,
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
            background: toast.type === 'success' ? 'var(--status-ac-bg)' : 'var(--status-wa-bg)',
            border: `1px solid ${toast.type === 'success' ? 'var(--status-ac-border)' : 'var(--status-wa-border)'}`,
            color: toast.type === 'success' ? 'var(--status-ac-text)' : 'var(--status-wa-text)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}
        >
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
};
