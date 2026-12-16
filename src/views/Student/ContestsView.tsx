import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { apiFetch, downloadAuthenticatedFile } from '../../lib/api';
import { useCacheRevalidate } from '../../lib/apiCache';
import { createViolationDeduper, ViolationSignal } from '../../lib/violationDeduper';
import { Contest, Problem, Submission, VirtualSession, LeaderboardEntry } from '../../types';
import { useNetwork } from '../../context/NetworkContext';
import { useAuth } from '../../context/AuthContext';
import { ProblemDetail } from './ProblemDetail';
import { VerdictBadge } from '../../components/VerdictBadge';
import { AppModal, ConfirmModal, StatusBanner } from '../../components/ui';
import { StatementViewer } from '../../components/StatementViewer';
import { ExamLockOverlay } from '../../components/ExamLockOverlay';
import { ExamUnsealOverlay3D, is3DMotionAllowed } from '../../components/SplitFlap3D';
import { OlympicFinalSubmitModal } from '../../components/OlympicFinalSubmitModal';
import { OlympicCodeBlocksWorkbench, OlympicVirtualFile } from '../../components/OlympicCodeBlocksWorkbench';
import { useEscapeClose } from '../../hooks/useEscapeClose';
import {
  Trophy,
  Wifi,
  Globe,
  Clock,
  Play,
  ArrowLeft,
  Timer,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Layers,
  Calendar,
  Lock,
  ChevronRight,
  FileCheck,
  RotateCcw,
  BarChart3,
  X,
  Sparkles,
  Award,
  FileText,
  Download,
  Eye,
  RefreshCw,
  LogOut,
  Users,
  HelpCircle,
  FolderUp,
  Info
} from 'lucide-react';

/**
 * Deduplicate problem entries by ID while preserving their original order.
 */
function dedupeProblemsById(problems: Problem[] | undefined | null): Problem[] {
  if (!Array.isArray(problems) || problems.length === 0) return [];
  const seen = new Set<string>();
  const unique: Problem[] = [];
  for (const prob of problems) {
    if (!prob || !prob.id || seen.has(prob.id)) continue;
    seen.add(prob.id);
    unique.push(prob);
  }
  return unique;
}

/**
 * Deduplicate both problemIds and problems on a contest object while preserving order.
 */
function dedupeContestProblems(contest: Contest): Contest {
  const uniqueProblemIds = Array.isArray(contest.problemIds)
    ? Array.from(new Set(contest.problemIds.filter(Boolean)))
    : contest.problemIds;
  const uniqueProblems = contest.problems ? dedupeProblemsById(contest.problems) : contest.problems;
  return {
    ...contest,
    problemIds: uniqueProblemIds,
    problems: uniqueProblems,
  };
}

const getOlympicPauseStorageKey = (userId: string) => `schooljudge_olympic_paused_${userId}`;

function readOlympicPauseState(userId: string): { contestId: string; title: string } | null {
  try {
    const raw = sessionStorage.getItem(getOlympicPauseStorageKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.contestId === 'string' && parsed.contestId) {
      return { contestId: parsed.contestId, title: String(parsed.title || '') };
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeOlympicPauseState(userId: string, contest: { id: string; title?: string }) {
  try {
    sessionStorage.setItem(
      getOlympicPauseStorageKey(userId),
      JSON.stringify({ contestId: contest.id, title: contest.title || '', pausedAt: Date.now() })
    );
  } catch {
    // Ignore storage write errors
  }
}

function clearOlympicPauseState(userId: string) {
  try {
    sessionStorage.removeItem(getOlympicPauseStorageKey(userId));
  } catch {
    // Ignore storage removal errors
  }
}

export const ContestsView: React.FC = () => {
  const { serverUrl, socket, getServerNow } = useNetwork();
  const { user } = useAuth();
  const { contestId, problemId } = useParams<{ contestId?: string; problemId?: string }>();
  const navigate = useNavigate();
  const [contests, setContests] = useState<Contest[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [viewingContestPdf, setViewingContestPdf] = useState(false);
  const [enteringContestId, setEnteringContestId] = useState<string | null>(null);
  const [unsealingContest, setUnsealingContest] = useState<{ title: string; problemCount: number; durationMinutes: number } | null>(null);
  const [filterTab, setFilterTab] = useState<'all' | 'running' | 'ended'>('all');
  const filterTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [tabSlider, setTabSlider] = useState<{ left: number; width: number; visible: boolean }>({ left: 0, width: 0, visible: false });
  useLayoutEffect(() => {
    const measure = () => {
      const el = filterTabRefs.current[filterTab];
      if (!el) return;
      setTabSlider(prev => (prev.left === el.offsetLeft && prev.width === el.offsetWidth && prev.visible ? prev : { left: el.offsetLeft, width: el.offsetWidth, visible: true }));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [filterTab, contests.length]);

  // Quick Join Class State
  const [showJoinClassModal, setShowJoinClassModal] = useState(false);
  const [joinClassName, setJoinClassName] = useState('');
  const [isJoiningClass, setIsJoiningClass] = useState(false);
  const [joinClassError, setJoinClassError] = useState('');

  // Enter Contest & Class Input Modal State
  const [joinModalContest, setJoinModalContest] = useState<Contest | null>(null);
  const [joinModalClass, setJoinModalClass] = useState<string>('');
  const [joinModalPin, setJoinModalPin] = useState<string>('');
  const [joinModalError, setJoinModalError] = useState<string>('');
  const [isJoiningContest, setIsJoiningContest] = useState<boolean>(false);

  // Active Contest Arena
  const [activeContest, setActiveContest] = useState<Contest | null>(null);
  const [activeContestProblems, setActiveContestProblems] = useState<Problem[]>([]);
  const [activeProblem, setActiveProblem] = useState<Problem | null>(null);
  const [pausedOlympicContest, setPausedOlympicContest] = useState<{ contestId: string; title: string } | null>(() =>
    user?.id ? readOlympicPauseState(user.id) : null
  );

  // Virtual Session State
  const [activeVirtualSession, setActiveVirtualSession] = useState<VirtualSession | null>(null);
  const [virtualModalContest, setVirtualModalContest] = useState<Contest | null>(null);
  const [startingVirtual, setStartingVirtual] = useState(false);

  // Virtual Leaderboard Modal State
  const [virtualLeaderboardContest, setVirtualLeaderboardContest] = useState<Contest | null>(null);
  const [virtualLeaderboard, setVirtualLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingVirtualLeaderboard, setLoadingVirtualLeaderboard] = useState(false);

  // History of student's virtual sessions per contest: contestId -> VirtualSession[]
  const [studentVirtualHistory, setStudentVirtualHistory] = useState<Record<string, VirtualSession[]>>({});

  // Submissions for this contest
  const [contestSubmissions, setContestSubmissions] = useState<Submission[]>([]);

  // Countdown timer in seconds
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  // Anti-cheat tracking
  const [tabViolations, setTabViolations] = useState(0);
  const [showViolationModal, setShowViolationModal] = useState(false);

  // Remote Exam Lock state
  const [isExamLocked, setIsExamLocked] = useState(false);
  const [examLockReason, setExamLockReason] = useState<string | undefined>(undefined);
  const [examLockedAt, setExamLockedAt] = useState<number | undefined>(undefined);

  // ConfirmModal & StatusBanner states (Step 2)
  const [showFinishConfirmModal, setShowFinishConfirmModal] = useState(false);
  const [leaveArenaConfirm, setLeaveArenaConfirm] = useState<{
    title: string;
    description: string;
    variant: 'warning' | 'danger';
    isVirtual: boolean;
  } | null>(null);
  const [isLeavingArena, setIsLeavingArena] = useState(false);
  const [showOlympicSubmitModal, setShowOlympicSubmitModal] = useState(false);
  const [isOlympicTimeUpGrace, setIsOlympicTimeUpGrace] = useState(false);
  const [olympicGraceDeadlineMs, setOlympicGraceDeadlineMs] = useState<number | null>(null);
  const [isOlympicGraceActive, setIsOlympicGraceActive] = useState(false);
  const olympicGraceDeadlineRef = useRef<number | null>(null);
  const [extraTimeMs, setExtraTimeMs] = useState(0);
  const [olympicVirtualFiles, setOlympicVirtualFiles] = useState<OlympicVirtualFile[]>([]);
  const [showModesGuide, setShowModesGuide] = useState(false);
  const [isFinishingExam, setIsFinishingExam] = useState(false);
  const [contestStatusBanner, setContestStatusBanner] = useState<{
    variant: 'info' | 'warning' | 'error' | 'success';
    title: string;
    message?: string;
  } | null>(null);

  // Close the topmost open modal when pressing Escape
  useEscapeClose(Boolean(joinModalContest) && !isJoiningContest, () => setJoinModalContest(null));

  useEffect(() => {
    const hasOpenModal =
      showViolationModal ||
      viewingContestPdf ||
      Boolean(virtualModalContest) ||
      Boolean(virtualLeaderboardContest) ||
      showJoinClassModal;
    if (!hasOpenModal) return;

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showViolationModal) {
        setShowViolationModal(false);
      } else if (viewingContestPdf) {
        setViewingContestPdf(false);
      } else if (virtualLeaderboardContest) {
        setVirtualLeaderboardContest(null);
      } else if (virtualModalContest) {
        setVirtualModalContest(null);
      } else if (showJoinClassModal && !isJoiningClass) {
        setShowJoinClassModal(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [
    showViolationModal,
    viewingContestPdf,
    virtualLeaderboardContest,
    virtualModalContest,
    showJoinClassModal,
    isJoiningClass,
  ]);

  // Check lock status on mount to prevent bypass on F5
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

  useEffect(() => {
    fetchContests();

    if (socket) {
      const handleLock = (data: any) => {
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

      socket.on('student:lock_state', handleLock);
      socket.on('contest:updated', (updated: Contest) => {
        setContests(prev => prev.map(c => c.id === updated.id ? updated : c));
        if (activeContest && activeContest.id === updated.id) {
          const isOlympic = !activeVirtualSession && (
            updated.scoringMode === 'OLYMPIC_LATEST' ||
            updated.gradingMode === 'batch_after_deadline' ||
            activeContest.scoringMode === 'OLYMPIC_LATEST' ||
            activeContest.gradingMode === 'batch_after_deadline'
          );
          const alreadyCompleted = Boolean(
            user && localStorage.getItem(`schooljudge_contest_completed_${updated.id}_${user.id}`) === 'true'
          );
          if (activeContest.status !== 'ended' && updated.status === 'ended') {
            if (isOlympic && !alreadyCompleted) {
              const now = getServerNow ? getServerNow() : Date.now();
              const rawEnd = updated.effectiveEndTime
                ? new Date(updated.effectiveEndTime).getTime()
                : new Date(updated.endTime).getTime();
              const baseEnd = Math.min(Number.isFinite(rawEnd) ? rawEnd : Infinity, now);
              const deadline = Math.min(
                olympicGraceDeadlineRef.current ?? Infinity,
                baseEnd + 5 * 60 * 1000
              );
              if (now <= deadline) {
                olympicGraceDeadlineRef.current = deadline;
                setOlympicGraceDeadlineMs(deadline);
                setIsOlympicGraceActive(true);
                setIsOlympicTimeUpGrace(true);
                setShowOlympicSubmitModal(true);
              }
            } else {
              alert('📢 Giám thị đã kết thúc kỳ thi! Cổng nộp bài hiện đã đóng.');
            }
          }
          const preservedProblems = (updated.problems && updated.problems.length > 0)
            ? updated.problems
            : (activeContest.problems && activeContest.problems.length > 0 ? activeContest.problems : activeContestProblems);
          setActiveContest({ ...updated, problems: preservedProblems });
          if (preservedProblems && preservedProblems.length > 0) {
            setActiveContestProblems(dedupeProblemsById(preservedProblems));
          }
        }
      });

      socket.on('submission:finished', (sub: Submission) => {
        if (activeContest && sub.contestId === activeContest.id) {
          if (activeVirtualSession) {
            if (sub.virtualSessionId === activeVirtualSession.id) {
              setContestSubmissions(prev => [sub, ...prev.filter(s => s.id !== sub.id)]);
            }
          } else {
            if (!sub.isVirtual) {
              setContestSubmissions(prev => [sub, ...prev.filter(s => s.id !== sub.id)]);
            }
          }
        }
      });

      socket.on('contest:extra_time', (data: { contestId: string; extraMinutes: number; totalExtraMinutes: number }) => {
        if (activeContest && data.contestId && data.contestId !== activeContest.id) return;
        const addedMin = Number(data.extraMinutes) || 0;
        alert(`Giám thị đã cộng thêm ${addedMin} phút làm bài thi cho bạn!`);
        if (addedMin > 0) {
          setExtraTimeMs(prev => prev + addedMin * 60 * 1000);
          setRemainingSeconds(prev => (prev !== null ? prev + addedMin * 60 : null));
        }
      });

      socket.on('contest:suspended', (data: { contestId: string; reason: string }) => {
        setContestStatusBanner({
          variant: 'error',
          title: 'Bài thi của bạn đã bị đình chỉ',
          message: `Lý do: ${data.reason || 'Vi phạm quy chế phòng thi'}`,
        });
        setActiveProblem(null);
        setActiveContest(null);
      });

      socket.on('contest:reopened', (data: { contestId: string }) => {
        if (user) {
          localStorage.removeItem(`schooljudge_contest_completed_${data.contestId}_${user.id}`);
          localStorage.removeItem(`schooljudge_contest_start_${data.contestId}_${user.id}`);
        }
        fetchContests();
        setContestStatusBanner({
          variant: 'info',
          title: 'Giám thị đã mở lại quyền làm bài',
          message: 'Bạn có thể tiếp tục vào phòng thi thật và nộp bài.',
        });
      });

      return () => {
        socket.off('contest:updated');
        socket.off('submission:finished');
        socket.off('contest:extra_time');
        socket.off('contest:suspended');
        socket.off('contest:reopened');
      };
    }
  }, [serverUrl, socket, user?.classId, activeContest]);

  // Auto-restore contest and problem state when URL changes or after page refresh (F5)
  useEffect(() => {
    if (!contestId) {
      if (activeContest) {
        setActiveContest(null);
        setActiveProblem(null);
        setActiveContestProblems([]);
      }
      return;
    }

    // If activeContest is already loaded for this contestId and has problems, sync state
    if (activeContest && activeContest.id === contestId) {
      const existingProbs = (activeContest.problems && activeContest.problems.length > 0)
        ? activeContest.problems
        : activeContestProblems;
      if (existingProbs.length > 0) {
        if (activeContestProblems.length === 0) {
          setActiveContestProblems(dedupeProblemsById(existingProbs));
        }
        if (problemId) {
          if (!activeProblem || activeProblem.id !== problemId) {
            const matched = existingProbs.find(p => p.id === problemId);
            if (matched) setActiveProblem(matched);
          }
        }
        return;
      }
      // If activeContest has 0 problems loaded, do not return early; continue to fetch full contest data
    }

    // Need to load contest from server
    let cancelled = false;
    const restoreContest = async () => {
      try {
        const cleanBase = (serverUrl || '').replace(/\/+$/, '');
        let savedPin = '';
        try { savedPin = sessionStorage.getItem(`contest_pin_${contestId}`) || ''; } catch {}
        let savedClass = '';
        try { savedClass = localStorage.getItem('schooljudge_last_entered_class') || ''; } catch {}
        if (!savedClass && user?.classId) savedClass = user.classId;

        let res = await apiFetch(`${cleanBase}/api/contests/${contestId}/join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pinCode: savedPin, className: savedClass })
        });

        if (!res.ok) {
          // Fallback to GET /api/contests/:contestId if join endpoint fails
          const fallbackRes = await apiFetch(`${cleanBase}/api/contests/${contestId}`);
          if (fallbackRes.ok) {
            res = fallbackRes;
          } else {
            const err = await res.json().catch(() => ({}));
            // Chỉ hỏi mã PIN khi lỗi thực sự là INVALID_CONTEST_PIN (tránh vòng lặp prompt hủy liên tục khi contest đã kết thúc)
            if (err.code === 'INVALID_CONTEST_PIN') {
              const promptPin = window.prompt('Nhập mã PIN để vào phòng thi:');
              if (promptPin !== null) {
                const retryRes = await apiFetch(`${cleanBase}/api/contests/${contestId}/join`, {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ pinCode: promptPin })
                });
                if (retryRes.ok) {
                  try { sessionStorage.setItem(`contest_pin_${contestId}`, promptPin); } catch {}
                  const fullContest: Contest = dedupeContestProblems(await retryRes.json());
                  if (!cancelled) {
                    setActiveContest(fullContest);
                    const probs = dedupeProblemsById(fullContest.problems);
                    setActiveContestProblems(probs);
                    const target = problemId
                      ? probs.find(p => p.id === problemId)
                      : (probs.length > 0 ? probs[0] : null);
                    if (target) {
                      setActiveProblem(target);
                      if (!problemId) {
                        navigate(`/contests/${fullContest.id}/problem/${target.id}`, { replace: true });
                      }
                    }
                    if (user) {
                      try {
                        const subRes = await apiFetch(`${cleanBase}/api/submissions?contestId=${contestId}&isVirtual=false`);
                        if (subRes.ok && !cancelled) setContestSubmissions(await subRes.json());
                      } catch {}
                    }
                  }
                  return;
                } else {
                  const retryErr = await retryRes.json().catch(() => ({}));
                  alert(retryErr.error || 'Mã PIN không đúng.');
                }
              }
            } else {
              console.warn('Contest join blocked:', err.error || res.status);
              if (err.error) {
                alert(`⚠️ ${err.error}`);
              }
            }
            if (!res.ok) {
              if (!cancelled) navigate('/contests');
              return;
            }
          }
        }

        const rawContest: Contest = await res.json();
      const fullContest = dedupeContestProblems(rawContest);
        if (!cancelled) {
          setActiveContest(fullContest);
          const probs = dedupeProblemsById(fullContest.problems);
          setActiveContestProblems(probs);
          const target = problemId
            ? probs.find(p => p.id === problemId)
            : (probs.length > 0 ? probs[0] : null);
          if (target) {
            setActiveProblem(target);
            if (!problemId) {
              navigate(`/contests/${fullContest.id}/problem/${target.id}`, { replace: true });
            }
          }
          if (user) {
            try {
              const subRes = await apiFetch(`${cleanBase}/api/submissions?contestId=${contestId}&isVirtual=false`);
              if (subRes.ok && !cancelled) setContestSubmissions(await subRes.json());
            } catch {}
          }
        }
      } catch (e) {
        if (!cancelled) navigate('/contests');
      }
    };

    restoreContest();
    return () => { cancelled = true; };
  }, [contestId, problemId, serverUrl]);


  // Helper to send candidate exam log to server (kèm mã băm thiết bị nếu có)
  const sendExamLog = async (action: string, details: string) => {
    if (!activeContest || !serverUrl) return;
    const cleanBase = (serverUrl || '').replace(/\/+$/, '');
    let device = null;
    if (typeof window !== 'undefined' && (window as any).electronAPI?.getDeviceFingerprint) {
      try {
        device = await (window as any).electronAPI.getDeviceFingerprint();
      } catch (e) {}
    }
    apiFetch(`${cleanBase}/api/contests/${activeContest.id}/exam-logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, details, device })
    }).catch(() => {});
  };

  // Anti-cheat detection: listen to tab switch & window blur
  useEffect(() => {
    if (!activeContest || activeContest.mode !== 'online') {
      return;
    }

    // Log enter exam once per active session
    sendExamLog('VÀO PHÒNG THI', 'Thí sinh bắt đầu vào giao diện làm bài thi');

    if (!activeContest.antiCheat?.preventTabSwitch) {
      return;
    }

    let lastBlurTimestamp = 0;
    const deduper = createViolationDeduper();
    const recordSignal = (signal: ViolationSignal) => {
      if (!deduper.shouldRecord(signal)) return;
      lastBlurTimestamp = Date.now();
      setTabViolations(prev => {
        const next = prev + 1;
        sendExamLog('RỜI TAB / MẤT FOCUS', `Học sinh chuyển tab hoặc ẩn cửa sổ làm bài (Vi phạm lần ${next})`);
        return next;
      });
      setShowViolationModal(true);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) recordSignal('visibilitychange');
    };

    const handleBlur = () => {
      recordSignal('blur');
    };

    const handleFocus = () => {
      if (lastBlurTimestamp > 0) {
        const awaySeconds = Math.round((Date.now() - lastBlurTimestamp) / 1000);
        lastBlurTimestamp = 0;
        sendExamLog('QUAY LẠI CỬA SỔ', `Học sinh đã quay lại cửa sổ làm bài (Rời cửa sổ khoảng ${awaySeconds} giây)`);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
    };
  }, [activeContest]);

  // Rule 9 & 10: Auto-restore active exam session (Virtual or Official) on page load / F5 refresh without resetting timer
  useEffect(() => {
    if (!user || activeContest) return;

    // 1. First check Virtual Session on server
    apiFetch(`${serverUrl}/api/virtual-sessions/active`)
      .then(res => res.json())
      .then(activeSession => {
        if (activeSession && (activeSession.status === 'running' || activeSession.status === 'left')) {
          const now = getServerNow ? getServerNow() : Date.now();
          const end = new Date(activeSession.endTime).getTime();
          if (now < end && (activeSession.status === 'running' || activeSession.allowReopen !== false)) {
            setActiveVirtualSession(activeSession);
            if (activeSession.contest) {
              setActiveContest(dedupeContestProblems(activeSession.contest));
              setActiveContestProblems(dedupeProblemsById(activeSession.contest.problems));
            }
            return;
          }
        }

        // 2. Check persistent Official Exam session in localStorage
        const pausedState = readOlympicPauseState(user.id);
        setPausedOlympicContest(pausedState);
        const activeExamKey = `schooljudge_active_exam_${user.id}`;
        const saved = localStorage.getItem(activeExamKey);
        if (saved) {
          try {
            const data = JSON.parse(saved);
            if (data.contestId) {
              const cleanBase = (serverUrl || '').replace(/\/+$/, '');
              apiFetch(`${cleanBase}/api/contests/${data.contestId}`)
                .then(r => r.ok ? r.json() : null)
                .then(c => {
                  if (!c || c.status === 'ended') {
                    localStorage.removeItem(activeExamKey);
                    if (pausedState?.contestId === data.contestId) {
                      clearOlympicPauseState(user.id);
                      setPausedOlympicContest(null);
                    }
                    return;
                  }
                  // Verify time has not expired
                  const studentKey = `schooljudge_contest_start_${c.id}_${user.id}`;
                  const startMs = Number(localStorage.getItem(studentKey)) || Date.now();
                  const durationMinutes = Number(c.durationMinutes) || 45;
                  const durationEnd = startMs + durationMinutes * 60 * 1000;
                  const hardEnd = new Date(c.endTime).getTime();
                  const targetEnd = Math.min(durationEnd, !isNaN(hardEnd) ? hardEnd : durationEnd);

                  if (Date.now() < targetEnd) {
                    // Do not auto-reopen the exam workbench when the student explicitly paused/left temporarily
                    if (pausedState && pausedState.contestId === c.id) {
                      setPausedOlympicContest({ contestId: c.id, title: c.title || pausedState.title });
                      return;
                    }
                    const dedupedContest = dedupeContestProblems(c);
                    const dedupedProblems = dedupeProblemsById(dedupedContest.problems);
                    setActiveContest(dedupedContest);
                    setActiveContestProblems(dedupedProblems);
                    if (data.activeProblemId) {
                      const prob = dedupedProblems.find((p: any) => p.id === data.activeProblemId);
                      if (prob) setActiveProblem(prob);
                    }
                  } else {
                    localStorage.removeItem(activeExamKey);
                    if (pausedState?.contestId === c.id) {
                      clearOlympicPauseState(user.id);
                      setPausedOlympicContest(null);
                    }
                  }
                })
                .catch(() => {});
            }
          } catch (e) {}
        }
      })
      .catch(() => {});
  }, [user, serverUrl]);

  // Keep active exam record in localStorage so leaving / switching views / refresh never kicks the student out
  useEffect(() => {
    if (!user) return;
    const activeExamKey = `schooljudge_active_exam_${user.id}`;
    if (activeContest) {
      localStorage.setItem(activeExamKey, JSON.stringify({
        contestId: activeContest.id,
        virtualSessionId: activeVirtualSession?.id || null,
        activeProblemId: activeProblem?.id || null,
        updatedAt: Date.now()
      }));
    }
  }, [activeContest, activeProblem, activeVirtualSession, user]);

  // Reset extra-time & Olympic grace tracking whenever switching to a different contest
  useEffect(() => {
    setExtraTimeMs(0);
    setOlympicGraceDeadlineMs(null);
    setIsOlympicGraceActive(false);
    olympicGraceDeadlineRef.current = null;
  }, [activeContest?.id]);

  // Accurate Countdown timer calculation based on durationMinutes and start timestamp
  useEffect(() => {
    if (!activeContest) {
      setRemainingSeconds(null);
      return;
    }

    const OLYMPIC_GRACE_MS = 5 * 60 * 1000;
    const isOlympicContest =
      activeContest.scoringMode === 'OLYMPIC_LATEST' || activeContest.gradingMode === 'batch_after_deadline';

    const getTargetTime = () => {
      if (activeVirtualSession) {
        return new Date(activeVirtualSession.endTime).getTime();
      }
      if (activeContest.effectiveEndTime) {
        return new Date(activeContest.effectiveEndTime).getTime();
      }
      const contestEnd = new Date(activeContest.endTime).getTime();
      const durMin = Number(activeContest.durationMinutes) || 0;
      if (durMin > 0) {
        const studentKey = `schooljudge_contest_start_${activeContest.id}_${user?.id}`;
        let localStart = Number(localStorage.getItem(studentKey));
        if (!localStart || isNaN(localStart)) {
          localStart = Date.now();
          localStorage.setItem(studentKey, String(localStart));
        }
        const startBase = activeContest.joinedAt
          ? new Date(activeContest.joinedAt).getTime()
          : localStart;
        const studentEnd = startBase + durMin * 60 * 1000;
        if (Number.isFinite(contestEnd) && !activeContest.manualEndOnly) {
          return Math.min(contestEnd, studentEnd);
        }
        return studentEnd;
      }
      return contestEnd;
    };

    const targetEndTime = getTargetTime() + extraTimeMs;
    let wasInOlympicGrace = false;

    const updateTimer = () => {
      const now = getServerNow ? getServerNow() : Date.now();
      const diffSec = Math.max(0, Math.floor((targetEndTime - now) / 1000));
      setRemainingSeconds(diffSec);

      const alreadyCompleted = Boolean(
        user && localStorage.getItem(`schooljudge_contest_completed_${activeContest.id}_${user.id}`) === 'true'
      );

      if (isOlympicContest && !alreadyCompleted) {
        let graceDeadline: number | null = olympicGraceDeadlineRef.current;
        if (activeContest.status !== 'ended') {
          if (Number.isFinite(targetEndTime)) {
            graceDeadline = targetEndTime + OLYMPIC_GRACE_MS;
          }
        } else {
          // Always clamp against actual contest endTime & server now so early teacher "Dừng" or F5 never stretches grace past server policy
          const contestEndMs = activeContest.effectiveEndTime
            ? new Date(activeContest.effectiveEndTime).getTime()
            : new Date(activeContest.endTime).getTime();
          const baseEnd = Math.min(
            Number.isFinite(targetEndTime) ? targetEndTime : Infinity,
            Number.isFinite(contestEndMs) ? contestEndMs : Infinity,
            now
          );
          const boundedDeadline = baseEnd + OLYMPIC_GRACE_MS;
          graceDeadline = Math.min(olympicGraceDeadlineRef.current ?? Infinity, boundedDeadline);
        }

        if (graceDeadline && graceDeadline !== olympicGraceDeadlineRef.current) {
          olympicGraceDeadlineRef.current = graceDeadline;
          setOlympicGraceDeadlineMs(graceDeadline);
        }

        const inGrace = Boolean(graceDeadline && now <= graceDeadline && (diffSec === 0 || activeContest.status === 'ended'));
        setIsOlympicGraceActive(inGrace);

        if (inGrace) {
          // Chế độ Olympic Truyền Thống: giữ nguyên bàn máy thi & bật UI Thu Bài trong 5 phút ân hạn
          wasInOlympicGrace = true;
          setIsOlympicTimeUpGrace(true);
          setShowOlympicSubmitModal(true);
          return;
        }
      } else {
        setIsOlympicGraceActive(false);
      }

      if (diffSec === 0) {
        if (isOlympicContest && wasInOlympicGrace) {
          // Chỉ tự đóng modal 1 lần đúng thời điểm hết 5 phút ân hạn, không đóng đè modal USB học sinh vừa bấm mở
          wasInOlympicGrace = false;
          setIsOlympicTimeUpGrace(false);
          setShowOlympicSubmitModal(false);
        }
        if (activeVirtualSession) {
          apiFetch(`${serverUrl}/api/virtual-sessions/${activeVirtualSession.id}/finish`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ endReason: 'timeout' })
          }).catch(() => {});
        }
        if (user) {
          localStorage.removeItem(`schooljudge_active_exam_${user.id}`);
          localStorage.setItem(`schooljudge_contest_completed_${activeContest.id}_${user.id}`, 'true');
        }
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [activeContest, activeVirtualSession, user, extraTimeMs]);

  const fetchContests = async (forceRefresh = false, silent = false) => {
    if (!silent) {
      setLoading(true);
      setFetchError(null);
    }
    try {
      const reqInit = forceRefresh ? { headers: { 'X-Bypass-Cache': '1' } } : undefined;
      const res = await apiFetch(`${serverUrl}/api/contests`, reqInit);
      if (res.ok) {
        const rawList: Contest[] = await res.json();
        // Rule 35 & 37: Deduplicate by examId (a contest only appears once even if student satisfies multiple criteria)
        const seen = new Set<string>();
        const list = rawList
          .filter(c => {
            if (!c || !c.id || seen.has(c.id)) return false;
            seen.add(c.id);
            return true;
          })
          .map(dedupeContestProblems);
        setContests(list);
        setFetchError(null);

        // Fetch virtual sessions history for ended contests in a single fast batch call
        if (user) {
          apiFetch(`${serverUrl}/api/student/virtual-sessions`, reqInit)
            .then(async vRes => {
              if (vRes.ok) {
                const vsList = await vRes.json();
                if (Array.isArray(vsList)) {
                  const map: Record<string, any[]> = {};
                  for (const vs of vsList) {
                    if (!map[vs.contestId]) map[vs.contestId] = [];
                    map[vs.contestId].push(vs);
                  }
                  setStudentVirtualHistory(map);
                }
              }
            })
            .catch(() => {});
        }
      } else {
        setFetchError(`Không thể tải dữ liệu phòng thi từ máy chủ (Mã lỗi: ${res.status})`);
      }
    } catch (e: any) {
      console.error(e);
      setFetchError('Không thể kết nối đến máy chủ: ' + (e?.message || 'Lỗi mạng LAN'));
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useCacheRevalidate(['/api/contests', '/api/student/virtual-sessions'], () => {
    if (!activeContest) void fetchContests(false, true);
  }, '/contests');

  // Silently keep time-derived contest statuses (upcoming -> running -> ended) fresh via 0-byte ETag SWR
  useEffect(() => {
    if (activeContest) return;
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void fetchContests(false, true);
      }
    }, 10000);
    return () => clearInterval(timer);
  }, [activeContest, serverUrl]);

  const executeEnterContest = async (c: Contest, className: string, pinCode: string) => {
    setEnteringContestId(c.id);
    try {
      const cleanBase = (serverUrl || '').replace(/\/+$/, '');
      const res = await apiFetch(`${cleanBase}/api/contests/${c.id}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pinCode: pinCode || '',
          className: className || ''
        })
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Không thể tải dữ liệu phòng thi (Mã lỗi HTTP: ${res.status})`);
      }

      const rawContest: Contest = await res.json();
      const fullContest = dedupeContestProblems(rawContest);
      if (pinCode) {
        try { sessionStorage.setItem(`contest_pin_${c.id}`, pinCode); } catch {}
      }
      if (className) {
        try { localStorage.setItem('schooljudge_last_entered_class', className); } catch {}
      }
      const problems = dedupeProblemsById(fullContest.problems);
      const firstProblem = problems.length > 0 ? problems[0] : null;

      // Crisp ~380ms 3D Exam Envelope Unseal animation when entering a contest (auto-skipped if 3D off / reduced motion / already in exam)
      if (!activeContest && is3DMotionAllowed()) {
        setJoinModalContest(null);
        setUnsealingContest({
          title: fullContest.title || c.title,
          problemCount: problems.length || (fullContest.problemIds?.length ?? 0),
          durationMinutes: Number(fullContest.durationMinutes) || Number(c.durationMinutes) || 45
        });
        await new Promise<void>(resolve => {
          window.setTimeout(resolve, 380);
        });
        setUnsealingContest(null);
      }

      if (user) {
        clearOlympicPauseState(user.id);
        setPausedOlympicContest(null);
      }
      setActiveContest(fullContest);
      setActiveContestProblems(problems);
      setActiveProblem(firstProblem);
      setActiveVirtualSession(null);
      setTabViolations(0);
      if (firstProblem) {
        navigate(`/contests/${c.id}/problem/${firstProblem.id}`);
      } else {
        navigate(`/contests/${c.id}`);
      }

      // Record start timestamp and active exam session in localStorage
      if (user) {
        const studentKey = `schooljudge_contest_start_${c.id}_${user.id}`;
        if (!localStorage.getItem(studentKey)) {
          localStorage.setItem(studentKey, String(Date.now()));
        }
        localStorage.setItem(`schooljudge_active_exam_${user.id}`, JSON.stringify({
          contestId: fullContest.id,
          virtualSessionId: null,
          activeProblemId: null,
          enteredAt: Date.now()
        }));
      }

      // Fetch authenticated student's official submissions for this contest.
      if (user) {
        try {
          const subRes = await apiFetch(`${cleanBase}/api/submissions?contestId=${c.id}&isVirtual=false`);
          if (subRes.ok) {
            setContestSubmissions(await subRes.json());
          }
        } catch (e) {
          console.warn('Could not fetch submissions:', e);
        }
      }
    } finally {
      setUnsealingContest(null);
      setEnteringContestId(null);
    }
  };

  const handleEnterContest = (c: Contest) => {
    const isCompleted = user ? !!localStorage.getItem(`schooljudge_contest_completed_${c.id}_${user.id}`) : false;
    if (isCompleted) {
      alert('Bạn đã nộp bài và kết thúc kỳ thi này.');
      return;
    }

    const hasActiveSession = user ? (
      !!localStorage.getItem(`schooljudge_contest_start_${c.id}_${user.id}`) ||
      (() => {
        try {
          const raw = localStorage.getItem(`schooljudge_active_exam_${user.id}`);
          return raw ? JSON.parse(raw).contestId === c.id : false;
        } catch (e) { return false; }
      })()
    ) : false;

    let defaultClass = '';
    try { defaultClass = localStorage.getItem('schooljudge_last_entered_class') || ''; } catch {}
    // Không tự động gán lớp được tick sẵn (user?.classId) để học sinh tự nhập lớp của mình khi vào thi

    let defaultPin = '';
    try { defaultPin = sessionStorage.getItem(`contest_pin_${c.id}`) || ''; } catch {}

    if (hasActiveSession && defaultClass) {
      executeEnterContest(c, defaultClass, defaultPin).catch(err => {
        setJoinModalContest(c);
        setJoinModalClass(defaultClass);
        setJoinModalPin(defaultPin);
        setJoinModalError(err.message || 'Lỗi khi vào phòng thi');
      });
      return;
    }

    // Hiển thị modal nhập lớp học & mã PIN trước khi bắt đầu thi
    setJoinModalContest(c);
    setJoinModalClass(defaultClass);
    setJoinModalPin(defaultPin);
    setJoinModalError('');
  };

  const handleConfirmJoinContest = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!joinModalContest) return;

    const trimmedClass = joinModalClass.trim();
    if (!trimmedClass) {
      setJoinModalError('Vui lòng nhập tên lớp học của bạn trước khi bắt đầu.');
      return;
    }

    if (joinModalContest.requiresPin && !joinModalPin.trim()) {
      setJoinModalError('Vui lòng nhập mã PIN kỳ thi do giám thị cung cấp.');
      return;
    }

    setIsJoiningContest(true);
    setJoinModalError('');
    try {
      await executeEnterContest(joinModalContest, trimmedClass, joinModalPin.trim());
      setJoinModalContest(null);
    } catch (err: any) {
      setJoinModalError(err?.message || 'Không thể vào phòng thi');
    } finally {
      setIsJoiningContest(false);
    }
  };

  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinClassName.trim()) return;
    setIsJoiningClass(true);
    setJoinClassError('');
    try {
      const cleanBase = (serverUrl || '').replace(/\/+$/, '');
      const res = await apiFetch(`${cleanBase}/api/classes/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ className: joinClassName.trim() })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setJoinClassError(data.error || 'Không thể tham gia lớp');
      } else {
        alert(`Đã tham gia lớp ${data.class?.name || joinClassName.trim()} thành công.`);
        setShowJoinClassModal(false);
        setJoinClassName('');
        fetchContests();
      }
    } catch (err: any) {
      setJoinClassError(err?.message || 'Lỗi kết nối máy chủ');
    } finally {
      setIsJoiningClass(false);
    }
  };

  // Start Virtual Participation
  const handleStartVirtualContest = async (c: Contest) => {
    if (!user) return;
    setStartingVirtual(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/contests/${c.id}/virtual-start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });

      if (!res.ok) {
        const err = await res.json();
        alert(err.error || 'Không thể tạo phiên thi ảo');
        setStartingVirtual(false);
        return;
      }

      const payload: VirtualSession & { contest: Contest } = await res.json();
      const session: VirtualSession = payload;
      const fullContest: Contest = dedupeContestProblems(payload.contest);

      const problems = dedupeProblemsById(fullContest.problems);
      const firstProblem = problems.length > 0 ? problems[0] : null;
      setActiveContest(fullContest);
      setActiveContestProblems(problems);
      setActiveProblem(firstProblem);
      setActiveVirtualSession(session);
      setVirtualModalContest(null);
      setTabViolations(0);
      setContestSubmissions([]);
      if (user) {
        const studentKey = `schooljudge_contest_start_${c.id}_${user.id}`;
        if (!localStorage.getItem(studentKey)) {
          localStorage.setItem(studentKey, String(Date.now()));
        }
        localStorage.setItem(`schooljudge_active_exam_${user.id}`, JSON.stringify({
          contestId: fullContest.id,
          virtualSessionId: session.id,
          activeProblemId: firstProblem?.id || null,
          enteredAt: Date.now()
        }));
      }
      if (firstProblem) {
        navigate(`/contests/${fullContest.id}/problem/${firstProblem.id}`);
      } else {
        navigate(`/contests/${fullContest.id}`);
      }
    } catch (e: any) {
      alert('Lỗi khởi động thi ảo: ' + e.message);
    } finally {
      setStartingVirtual(false);
    }
  };

  // Resume Virtual Contest if paused / left
  const handleResumeVirtualContest = async (c: Contest, vs: VirtualSession) => {
    try {
      const res = await apiFetch(`${serverUrl}/api/virtual-sessions/${vs.id}/resume`, { method: 'POST' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error || 'Không thể vào lại kỳ thi này.');
        return;
      }
      const updatedVs: VirtualSession = await res.json();
      const problems = dedupeProblemsById(c.problems);
      const firstProblem = problems.length > 0 ? problems[0] : null;
      setActiveContest(c);
      setActiveContestProblems(problems);
      setActiveProblem(firstProblem);
      setActiveVirtualSession(updatedVs);
      if (user) {
        localStorage.setItem(`schooljudge_active_exam_${user.id}`, JSON.stringify({
          contestId: c.id,
          virtualSessionId: updatedVs.id,
          activeProblemId: firstProblem?.id || null,
          enteredAt: Date.now()
        }));
      }
      if (firstProblem) {
        navigate(`/contests/${c.id}/problem/${firstProblem.id}`);
      } else {
        navigate(`/contests/${c.id}`);
      }
    } catch (e: any) {
      alert('Lỗi vào lại kỳ thi: ' + e.message);
    }
  };

  // Nút "NỘP BÀI & THOÁT KỲ THI" - Open Olympic Collector Modal (if Olympic) or ConfirmModal
  const handleFinishExam = () => {
    if (!activeContest) return;
    const isOlympicActive =
      (activeContest.status !== 'ended' || Boolean(activeVirtualSession) || isOlympicGraceActive) &&
      (activeContest.scoringMode === 'OLYMPIC_LATEST' || activeContest.gradingMode === 'batch_after_deadline');
    if (isOlympicActive) {
      setIsOlympicTimeUpGrace(remainingSeconds === 0 || isOlympicGraceActive);
      setShowOlympicSubmitModal(true);
      return;
    }
    setShowFinishConfirmModal(true);
  };

  const executeFinishExam = async () => {
    if (!activeContest || isFinishingExam) return;
    setIsFinishingExam(true);

    try {
      if (activeVirtualSession) {
        await apiFetch(`${serverUrl}/api/virtual-sessions/${activeVirtualSession.id}/finish`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endReason: 'manual' })
        });
      }
      if (user) {
        clearOlympicPauseState(user.id);
        setPausedOlympicContest(null);
        localStorage.removeItem(`schooljudge_active_exam_${user.id}`);
        localStorage.removeItem(`schooljudge_contest_start_${activeContest.id}_${user.id}`);
        localStorage.setItem(`schooljudge_contest_completed_${activeContest.id}_${user.id}`, 'true');
      }
      sendExamLog('KẾT THÚC BÀI THI', 'Thí sinh đã xác nhận nộp bài và kết thúc kỳ thi.');
      if (activeContest) {
        try { sessionStorage.removeItem(`contest_pin_${activeContest.id}`); } catch {}
      }
      setShowFinishConfirmModal(false);
      setContestStatusBanner({
        variant: 'success',
        title: 'Kỳ thi đã kết thúc',
        message: 'Toàn bộ bài làm của bạn đã được ghi nhận thành công.',
      });
      setActiveVirtualSession(null);
      setActiveContest(null);
      setActiveProblem(null);
      fetchContests();
      navigate('/contests');
    } catch (e: any) {
      console.error(e);
      setShowFinishConfirmModal(false);
      setContestStatusBanner({
        variant: 'error',
        title: 'Lỗi khi kết thúc kỳ thi',
        message: e?.message || 'Không thể kết nối máy chủ LAN.',
      });
    } finally {
      setIsFinishingExam(false);
    }
  };

  const handleFinishVirtualSession = handleFinishExam;

  const finishExamModal = (
    <>
      <ConfirmModal
        isOpen={showFinishConfirmModal}
        title="Xác nhận kết thúc phiên thi sớm?"
        description="Bạn sắp kết thúc phiên thi sớm. Các bài đã nộp vẫn được giữ điểm, nhưng bạn sẽ không thể nộp thêm."
        confirmLabel="Nộp bài & Kết thúc"
        cancelLabel="Tiếp tục làm bài"
        variant="danger"
        isLoading={isFinishingExam}
        onConfirm={executeFinishExam}
        onCancel={() => setShowFinishConfirmModal(false)}
      />
      {activeContest && (
        <OlympicFinalSubmitModal
          isOpen={showOlympicSubmitModal}
          contest={activeContest}
          problems={dedupeProblemsById((activeContestProblems && activeContestProblems.length > 0) ? activeContestProblems : activeContest.problems)}
          virtualFiles={olympicVirtualFiles}
          studentLabel={(user?.fullName || user?.username || 'ThiSinh').replace(/\s+/g, '_')}
          serverUrl={serverUrl}
          virtualSessionId={activeVirtualSession?.id || null}
          remainingSeconds={remainingSeconds}
          isTimeUpGrace={isOlympicTimeUpGrace}
          graceDeadlineMs={olympicGraceDeadlineMs}
          getServerNow={getServerNow}
          onClose={() => {
            if (!isOlympicTimeUpGrace) setShowOlympicSubmitModal(false);
          }}
          onComplete={() => {
            setShowOlympicSubmitModal(false);
            setIsOlympicTimeUpGrace(false);
            setIsOlympicGraceActive(false);
            void executeFinishExam();
          }}
        />
      )}
    </>
  );

  // View Virtual Leaderboard for an ended contest
  const handleOpenVirtualLeaderboard = async (c: Contest) => {
    setVirtualLeaderboardContest(c);
    setLoadingVirtualLeaderboard(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/contests/${c.id}/virtual-leaderboard`);
      if (res.ok) {
        setVirtualLeaderboard(await res.json());
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingVirtualLeaderboard(false);
    }
  };

  const formatTimer = (totalSeconds: number) => {
    if (totalSeconds <= 0) return '00:00';
    const hours = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    const pad = (n: number) => n < 10 ? '0' + n : n;
    if (hours > 0) {
      return `${pad(hours)}:${pad(mins)}:${pad(secs)}`;
    }
    return `${pad(mins)}:${pad(secs)}`;
  };

  // ── Isolated Fresh-PC Code::Blocks Environment for Active & Virtual Olympic Contests ──
  const isActiveOlympicEnvironment = Boolean(
    activeContest &&
    user?.id &&
    (activeContest.status !== 'ended' || Boolean(activeVirtualSession) || isOlympicGraceActive) &&
    (activeContest.scoringMode === 'OLYMPIC_LATEST' || activeContest.gradingMode === 'batch_after_deadline')
  );

  if (activeContest && isActiveOlympicEnvironment) {
    const antiCheatWarning = activeContest.mode === 'online' && activeContest.antiCheat?.preventTabSwitch
      ? `Cảnh báo rời tab: ${tabViolations}/${activeContest.antiCheat.maxTabViolations}`
      : null;

    return (
      <>
        <ExamLockOverlay isLocked={isExamLocked} reason={examLockReason} lockedAt={examLockedAt} />
        <OlympicCodeBlocksWorkbench
          key={`olympic_${activeContest.id}_${user?.id || 'guest'}`}
          contest={activeContest}
          problems={dedupeProblemsById((activeContestProblems && activeContestProblems.length > 0) ? activeContestProblems : activeContest.problems)}
          userId={user!.id}
          studentLabel={user?.fullName || user?.username || 'Thí sinh'}
          serverUrl={serverUrl}
          remainingSeconds={remainingSeconds}
          isLocked={isExamLocked || isOlympicTimeUpGrace || remainingSeconds === 0}
          antiCheatWarning={antiCheatWarning}
          onFilesChange={setOlympicVirtualFiles}
          onCallProctorUsb={(latestFiles) => {
            setOlympicVirtualFiles(latestFiles);
            setIsOlympicTimeUpGrace(remainingSeconds === 0 || isOlympicGraceActive);
            setShowOlympicSubmitModal(true);
          }}
          onLeaveTemporarily={() => {
            if (user?.id && !activeVirtualSession) {
              writeOlympicPauseState(user.id, activeContest);
              setPausedOlympicContest({ contestId: activeContest.id, title: activeContest.title });
            }
            setActiveContest(null);
            setActiveProblem(null);
            setActiveContestProblems([]);
            setActiveVirtualSession(null);
            navigate('/contests');
          }}
        />
        {finishExamModal}
      </>
    );
  }

  // If student is currently coding a specific problem inside the contest arena:
  if (activeContest && activeProblem) {
    const antiCheatWarning = activeContest.mode === 'online' && activeContest.antiCheat?.preventTabSwitch
      ? `Cảnh báo rời tab: ${tabViolations}/${activeContest.antiCheat.maxTabViolations}`
      : null;

    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Problem Detail view */}
        <ProblemDetail
          problem={activeProblem}
          onBack={() => {
            setActiveProblem(null);
            navigate(`/contests/${activeContest.id}`);
          }}
          contestId={activeContest.id}
          virtualSessionId={activeVirtualSession?.id}
          contestProblems={activeContest.problems || []}
          onSelectProblem={(p) => {
            setActiveProblem(p);
            navigate(`/contests/${activeContest.id}/problem/${p.id}`);
          }}
          contestTitle={activeContest.title}
          remainingSeconds={remainingSeconds}
          contestDocUrl={activeContest.pdfUrl}
          contestDocFileName={activeContest.pdfFileName}
          contestStatementHtml={activeContest.statementHtml}
          isVirtualSession={!!activeVirtualSession}
          onFinishVirtualSession={handleFinishVirtualSession}
          onFinishExam={handleFinishExam}
          antiCheatWarning={antiCheatWarning}
          scoringMode={activeContest.scoringMode || 'LIVE_BEST'}
        />

        {/* Violation Modal */}
        {showViolationModal && (
          <div className="modal-overlay" style={{ zIndex: 9999 }} onClick={() => setShowViolationModal(false)}>
            <div
              role="dialog"
              aria-modal="true"
              className="glass-panel"
              style={{ maxWidth: '440px', padding: '24px', textAlign: 'center', border: '2px solid var(--accent-rose)' }}
              onClick={e => e.stopPropagation()}
            >
              <ShieldAlert size={48} style={{ color: 'var(--accent-rose)', margin: '0 auto 12px' }} />
              <h3 style={{ color: 'var(--accent-rose)', marginBottom: '8px' }}>TÍN HIỆU RỜI CỬA SỔ LÀM BÀI</h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '14px', lineHeight: 1.5 }}>
                Hệ thống ghi nhận cửa sổ làm bài vừa mất focus hoặc bị ẩn. Đây là tín hiệu giám sát để giám thị xem xét, không phải kết luận gian lận.
              </p>
              <div style={{ background: 'rgba(244,63,94,0.1)', padding: '8px', borderRadius: '4px', marginBottom: '18px', fontWeight: 600, color: '#f87171' }}>
                Số tín hiệu cần xem xét: {tabViolations} / {activeContest.antiCheat?.maxTabViolations || 3}
              </div>
              <button
                type="button"
                autoFocus
                className="btn btn-primary"
                style={{ width: '100%' }}
                onClick={() => setShowViolationModal(false)}
              >
                Tôi Đã Hiểu Và Quay Lại Làm Bài
              </button>
            </div>
          </div>
        )}
        {finishExamModal}
        <ConfirmModal
          isOpen={!!leaveArenaConfirm}
          title={leaveArenaConfirm?.title || ''}
          description={leaveArenaConfirm?.description || ''}
          confirmLabel="Tạm rời phòng thi"
          cancelLabel="Ở lại làm bài"
          variant={leaveArenaConfirm?.variant || 'warning'}
          isLoading={isLeavingArena}
          onConfirm={async () => {
            if (!leaveArenaConfirm) return;
            if (leaveArenaConfirm.isVirtual && activeVirtualSession && activeContest) {
              setIsLeavingArena(true);
              try {
                await apiFetch(`${serverUrl}/api/virtual-sessions/${activeVirtualSession.id}/leave`, { method: 'POST' });
              } catch (e) {}
              try { sessionStorage.removeItem(`contest_pin_${activeContest.id}`); } catch {}
              setIsLeavingArena(false);
              setLeaveArenaConfirm(null);
              setActiveContest(null);
              setActiveVirtualSession(null);
              setActiveProblem(null);
              fetchContests();
              navigate('/contests');
            } else {
              setLeaveArenaConfirm(null);
              setActiveContest(null);
              setActiveProblem(null);
              navigate('/contests');
            }
          }}
          onCancel={() => !isLeavingArena && setLeaveArenaConfirm(null)}
        />
      </div>
    );
  }

  // ── Arena View (Contest Active, viewing problem list) ──
  if (activeContest) {
    const isOffline = activeContest.mode === 'offline';
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative' }}>
        <ExamLockOverlay isLocked={isExamLocked} reason={examLockReason} lockedAt={examLockedAt} />
        {/* ── REDESIGNED LINEAR ARENA CONTROL BAR (42px) ── */}
        <div className="arena-control-bar">
          <div className="arena-control-left">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                if (activeVirtualSession) {
                  const allowReopen = activeVirtualSession.allowReopen !== false;
                  setLeaveArenaConfirm({
                    title: allowReopen ? 'Tạm rời phòng thi ảo?' : 'Cảnh báo: Không thể vào lại sau khi rời!',
                    description: allowReopen
                      ? 'Thời gian làm bài vẫn tiếp tục đếm ngược. Bạn có thể nhấn "Tiếp Tục Thi" bất kỳ lúc nào để quay lại.'
                      : 'Kỳ thi này không cho phép vào lại sau khi thoát. Nếu rời khỏi bây giờ, bạn sẽ bị khóa và không thể làm bài tiếp.',
                    variant: allowReopen ? 'warning' : 'danger',
                    isVirtual: true,
                  });
                } else {
                  setLeaveArenaConfirm({
                    title: 'Tạm rời phòng thi?',
                    description: 'Kỳ thi chưa kết thúc và thời gian làm bài vẫn tiếp tục đếm ngược. Bạn có thể nhấn "Tiếp Tục Làm Bài" bất kỳ lúc nào để quay lại phòng thi.',
                    variant: 'warning',
                    isVirtual: false,
                  });
                }
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              title="Tạm rời màn hình thi (đồng hồ vẫn đếm tiếp)"
            >
              <ArrowLeft size={14} /> Danh Sách (Tạm rời)
            </button>
            <div className="arena-title-group">
              <h2 className="arena-contest-title">{activeContest.title}</h2>
              {activeContest.scoringMode === 'OLYMPIC_LATEST' ? (
                <span className="badge badge-mode-olympic" style={{ background: 'rgba(168, 85, 247, 0.2)', color: '#d8b4fe', border: '1px solid rgba(168, 85, 247, 0.4)' }} title="Olympic: Lấy bài nộp gần nhất theo từng bài">
                  OLYMPIC
                </span>
              ) : activeContest.scoringMode === 'PRETEST' ? (
                <span className="badge badge-mode-pretest" style={{ background: 'rgba(234, 179, 8, 0.2)', color: '#fde047', border: '1px solid rgba(234, 179, 8, 0.4)' }} title="Pretest: Bài kiểm tra thử, không tính điểm chính thức">
                  PRETEST
                </span>
              ) : (
                <span className="badge badge-mode-live" style={{ background: 'rgba(59, 130, 246, 0.2)', color: '#93c5fd', border: '1px solid rgba(59, 130, 246, 0.4)' }} title="Vừa chấm vừa nộp: Lấy bài điểm cao nhất">
                  VỪA CHẤM VỪA NỘP
                </span>
              )}
              {activeContest.status === 'ended' && !activeVirtualSession ? (
                <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
                  ĐÃ KẾT THÚC (XEM LẠI ĐỀ)
                </span>
              ) : activeVirtualSession ? (
                <span className="badge" style={{ background: 'rgba(99, 102, 241, 0.2)', color: 'var(--primary)', border: '1px solid rgba(129, 140, 248, 0.4)' }}>
                  <Sparkles size={11} /> VIRTUAL CONTEST
                </span>
              ) : isOffline ? (
                <span className="badge badge-ac"><Wifi size={11} /> OFFLINE LAN</span>
              ) : (
                <span className="badge" style={{ background: 'rgba(56,189,248,0.15)', color: '#38bdf8' }}><Globe size={11} /> CHỐNG GIAN LẬN</span>
              )}
            </div>
          </div>

          <div className="arena-control-right">
            {/* Live Countdown Chip */}
            <div className="arena-countdown-chip" title="Thời gian làm bài còn lại">
              <Timer size={14} style={{ color: 'var(--ccj-warning, var(--accent-amber))' }} />
              <span className="countdown-digits tabular-nums" style={{ fontVariantNumeric: 'tabular-nums', color: remainingSeconds !== null && remainingSeconds < 300 ? 'var(--ccj-error, var(--accent-rose))' : 'var(--ccj-warning, var(--accent-amber))' }}>
                {activeContest.status === 'ended' && !activeVirtualSession ? 'ĐÃ HẾT GIỜ' : (remainingSeconds !== null ? formatTimer(remainingSeconds) : '--:--')}
              </span>
            </div>

            {/* Overall PDF Statement Button */}
            {activeContest.pdfUrl && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setViewingContestPdf(true)}
                title="Xem Problem"
              >
                <FileText size={13} style={{ color: 'var(--accent-rose)' }} /> Problem
              </button>
            )}

            {/* Dedicated Finish / Submit Button */}
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={handleFinishExam}
              style={{ fontWeight: 600, padding: '4px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              title={
                (activeContest.scoringMode === 'OLYMPIC_LATEST' || activeContest.gradingMode === 'batch_after_deadline')
                  ? 'Mở giao diện thu bài Olympic để bỏ các tệp bài làm và nộp 1 lần'
                  : 'Nộp toàn bộ bài làm và kết thúc kỳ thi'
              }
            >
              {(activeContest.scoringMode === 'OLYMPIC_LATEST' || activeContest.gradingMode === 'batch_after_deadline') ? (
                <>
                  <FolderUp size={13} /> THU BÀI &amp; NỘP THI
                </>
              ) : (
                <>
                  <LogOut size={13} /> NỘP BÀI &amp; THOÁT
                </>
              )}
            </button>
          </div>
        </div>

        {(activeContest.scoringMode === 'OLYMPIC_LATEST' || activeContest.gradingMode === 'batch_after_deadline') && activeContest.status !== 'ended' && !activeVirtualSession && (
          <div
            style={{
              margin: '0 0 14px',
              padding: '12px 16px',
              borderRadius: '10px',
              background: 'rgba(168, 85, 247, 0.1)',
              border: '1px solid rgba(168, 85, 247, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ fontSize: '0.82rem', color: 'var(--text-main)', lineHeight: 1.5 }}>
              <strong style={{ color: '#c084fc' }}>Chế độ Olympic Truyền Thống:</strong>{' '}
              Bạn tự tạo tệp, tự lập trình &amp; kiểm thử từ đầu (trên Code::Blocks / Dev-C++ hoặc bấm vào từng bài để dùng IDE trong ứng dụng).
              Không chấm điểm giữa giờ — khi làm xong hoặc khi đồng hồ về <code style={{ fontFamily: 'var(--font-mono)' }}>00:00</code> (có <strong>5 phút ân hạn</strong>), giao diện <strong>Thu Bài Thi</strong> sẽ mở ra để bạn kéo-thả thư mục/tệp <code style={{ fontFamily: 'var(--font-mono)' }}>.CPP</code> nộp một lần.
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleFinishExam}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}
            >
              <FolderUp size={13} /> Mở Giao Diện Nộp Bài
            </button>
          </div>
        )}

        {/* ── LINEAR MASTER-DETAIL PROBLEM TABLE ── */}
        {(() => {
          const effectiveProblems = (activeContestProblems && activeContestProblems.length > 0)
            ? activeContestProblems
            : (activeContest.problems || []);

          return (
            <>
              <div style={{ marginBottom: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'none', letterSpacing: '0em' }}>
                  DANH SÁCH BÀI TẬP ({effectiveProblems.length} bài)
                </div>
                {activeContest.gradingMode === 'batch_after_deadline' && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--accent-cyan)' }}>
                    Chấm sau khi hết giờ thi
                  </span>
                )}
              </div>

              <div className="arena-problem-table-container" style={{ overflowX: 'auto', maxWidth: '100%' }}>
                <table className="desktop-data-table">
                  <thead>
                    <tr>
                      <th style={{ width: '48px', textAlign: 'center' }}>#</th>
                      <th style={{ width: '110px' }}>Mã Bài</th>
                      <th>Tên Đề Bài</th>
                      <th style={{ width: '160px' }}>Giới Hạn</th>
                      <th style={{ width: '120px' }}>Điểm Tối Đa</th>
                      <th style={{ width: '150px' }}>Kết Quả</th>
                      <th style={{ width: '130px', textAlign: 'right' }}>Thao Tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {effectiveProblems.map((prob, idx) => {
                      const problemSubs = contestSubmissions.filter(s => s.problemId === prob.id);
                      const bestSub = problemSubs.reduce((best, cur) => cur.score > (best?.score || 0) ? cur : best, null as Submission | null);

                      return (
                        <tr
                          key={prob.id}
                          tabIndex={0}
                          className="data-table-row interactive contest-3d-row"
                          onClick={() => {
                            setActiveProblem(prob);
                            navigate(`/contests/${activeContest.id}/problem/${prob.id}`);
                          }}
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setActiveProblem(prob);
                              navigate(`/contests/${activeContest.id}/problem/${prob.id}`);
                            }
                          }}
                        >
                          <td style={{ textAlign: 'center', color: 'var(--text-muted)', fontWeight: 600 }}>{idx + 1}</td>
                          <td>
                            <span className="code-pill">{prob.code}</span>
                          </td>
                          <td>
                            <div className="table-problem-title">
                              <span>{prob.title}</span>
                              {prob.pdfUrl && (
                                <span className="pdf-tag"><FileText size={10} /> Problem</span>
                              )}
                              {(prob.ioMode === 'freopen' || activeContest.requireFreopen) ? (
                                <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.15)', color: 'var(--medal-amber-text)', fontSize: '0.68rem', fontWeight: 600, border: '1px solid rgba(245, 158, 11, 0.3)' }}>
                                  FREOPEN ({prob.inputFile || `${prob.code.toLowerCase()}.inp`} / {prob.outputFile || `${prob.code.toLowerCase()}.out`})
                                </span>
                              ) : (
                                <span className="badge" style={{ background: 'rgba(59, 130, 246, 0.15)', color: 'var(--tone-blue-text)', fontSize: '0.68rem', fontWeight: 600, border: '1px solid rgba(59, 130, 246, 0.3)' }}>
                                  STDIN / STDOUT
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ color: 'var(--text-secondary)', fontSize: '0.78rem', fontFamily: 'var(--font-mono)' }}>
                            {prob.timeLimit}s • {prob.memoryLimit}MB
                          </td>
                          <td style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                            {prob.points} điểm
                          </td>
                          <td>
                            {bestSub ? (
                              <span style={{
                                fontWeight: 600,
                                color: bestSub.score === prob.points ? 'var(--verdict-ac)' : 'var(--verdict-wa)',
                                fontSize: '0.84rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px'
                              }}>
                                {bestSub.score === prob.points ? (
                                  <CheckCircle2 size={14} style={{ flexShrink: 0 }} />
                                ) : (
                                  <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                                )}
                                <span>{bestSub.score} / {prob.points}đ{bestSub.score === prob.points ? ' (AC)' : ''}</span>
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Chưa nộp</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveProblem(prob);
                                navigate(`/contests/${activeContest.id}/problem/${prob.id}`);
                              }}
                              style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                            >
                              Làm Bài <ChevronRight size={13} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          );
        })()}

        {/* ── MODAL: XEM ĐỀ THI TỔNG HỢP PDF BÊN TRONG PHÒNG THI ─────── */}
        {viewingContestPdf && activeContest && activeContest.pdfUrl && (
          <div className="modal-overlay" onClick={() => setViewingContestPdf(false)} style={{ zIndex: 9999 }}>
            <div
              role="dialog"
              aria-modal="true"
              className="glass-panel"
              style={{ width: '95%', maxWidth: '980px', height: '90vh', display: 'flex', flexDirection: 'column', padding: '20px' }}
              onClick={e => e.stopPropagation()}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <FileText size={22} color="var(--accent-rose)" />
                  <div>
                    <h3 style={{ fontSize: '1.15rem', margin: 0 }}>Đề Thi: {activeContest.title}</h3>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {activeContest.pdfFileName || 'de_thi.pdf'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => downloadAuthenticatedFile(`${serverUrl}${activeContest.pdfUrl}`, activeContest.pdfFileName || `${activeContest.title}.pdf`).catch(error => alert(error.message))}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                  >
                    <Download size={13} /> Tải Về Máy
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" autoFocus onClick={() => setViewingContestPdf(false)}>
                    <X size={15} />
                  </button>
                </div>
              </div>

              <div style={{ flex: 1, overflow: 'hidden' }}>
                <StatementViewer
                  url={activeContest.pdfUrl}
                  fileName={activeContest.pdfFileName}
                  statementPdf={activeContest.statementPdf}
                  title={activeContest.title}
                  serverUrl={serverUrl}
                  height="100%"
                  fallbackHtml={activeContest.statementHtml}
                />
              </div>
            </div>
          </div>
        )}
        {finishExamModal}
        <ConfirmModal
          isOpen={!!leaveArenaConfirm}
          title={leaveArenaConfirm?.title || ''}
          description={leaveArenaConfirm?.description || ''}
          confirmLabel="Tạm rời phòng thi"
          cancelLabel="Ở lại làm bài"
          variant={leaveArenaConfirm?.variant || 'warning'}
          isLoading={isLeavingArena}
          onConfirm={async () => {
            if (!leaveArenaConfirm) return;
            if (leaveArenaConfirm.isVirtual && activeVirtualSession && activeContest) {
              setIsLeavingArena(true);
              try {
                await apiFetch(`${serverUrl}/api/virtual-sessions/${activeVirtualSession.id}/leave`, { method: 'POST' });
              } catch (e) {}
              try { sessionStorage.removeItem(`contest_pin_${activeContest.id}`); } catch {}
              setIsLeavingArena(false);
              setLeaveArenaConfirm(null);
              setActiveContest(null);
              setActiveVirtualSession(null);
              setActiveProblem(null);
              fetchContests();
              navigate('/contests');
            } else {
              setLeaveArenaConfirm(null);
              setActiveContest(null);
              setActiveProblem(null);
              navigate('/contests');
            }
          }}
          onCancel={() => !isLeavingArena && setLeaveArenaConfirm(null)}
        />
      </div>
    );
  }

  // Sắp xếp kỳ thi theo trạng thái (Ưu tiên đang thi) và ngày thi
  const sortContestsList = (list: Contest[]) => {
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

  // Default: Contest List View
  const filteredContests = sortContestsList(
    contests.filter(c => {
      if (filterTab === 'running') return c.status === 'running';
      if (filterTab === 'ended') return c.status === 'ended';
      return true;
    })
  );

  return (
    <div style={{ flex: 1, minWidth: 0, padding: '24px 32px', overflowY: 'auto', position: 'relative' }}>
      <ExamLockOverlay isLocked={isExamLocked} reason={examLockReason} lockedAt={examLockedAt} />
      {/* ── HEADER & SEGMENTED TABS ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '14px' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Trophy size={18} style={{ color: 'var(--accent-amber)', flexShrink: 0 }} />
            <h2 style={{ fontSize: '1.25rem', fontWeight: 600, margin: 0, letterSpacing: '0em' }}>Phòng Thi & Luyện Tập</h2>
          </div>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginTop: '4px', margin: 0 }}>
            Tham gia các đợt thi trực tuyến hoặc làm bài thi ảo (Virtual Participation)
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', maxWidth: '100%' }}>
          {/* Linear Segmented Tabs */}
          <div className={`linear-tabs ${tabSlider.visible ? 'has-slider' : ''}`}>
            <div
              className="linear-tabs-slider"
              aria-hidden="true"
              style={{
                transform: `translate3d(${tabSlider.left}px, 0, 0)`,
                width: `${tabSlider.width}px`,
                opacity: tabSlider.visible ? 1 : 0,
              }}
            />
            <button
              ref={(el) => { filterTabRefs.current.all = el; }}
              type="button"
              className={`linear-tab ${filterTab === 'all' ? 'active' : ''}`}
              onClick={() => setFilterTab('all')}
            >
              Tất Cả ({contests.length})
            </button>
            <button
              ref={(el) => { filterTabRefs.current.running = el; }}
              type="button"
              className={`linear-tab ${filterTab === 'running' ? 'active' : ''}`}
              onClick={() => setFilterTab('running')}
            >
              <span className="live-indicator-dot" /> Đang Thi ({contests.filter(c => c.status === 'running').length})
            </button>
            <button
              ref={(el) => { filterTabRefs.current.ended = el; }}
              type="button"
              className={`linear-tab ${filterTab === 'ended' ? 'active' : ''}`}
              onClick={() => setFilterTab('ended')}
            >
              <Sparkles size={11} /> Virtual Contest ({contests.filter(c => c.status === 'ended').length})
            </button>
          </div>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setShowModesGuide(prev => !prev)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              borderColor: showModesGuide ? 'var(--primary)' : undefined,
              color: showModesGuide ? 'var(--primary)' : undefined,
            }}
            title="Xem giải thích các chế độ thi: Vừa chấm vừa nộp, Olympic Truyền Thống, Pretest"
          >
            <HelpCircle size={13} /> Các Chế Độ Thi
          </button>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => { setShowJoinClassModal(true); setJoinClassError(''); }}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            title="Nhập tên lớp của bạn (vd: 11C7) để nhận đề thi phân loại theo lớp"
          >
            <Users size={13} /> Nhập Lớp Thi
          </button>

          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => void fetchContests(true)}
            disabled={loading}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            title="Làm mới danh sách kỳ thi từ máy chủ"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Làm Mới
          </button>
        </div>
      </div>

      {showModesGuide && (
        <div
          className="card"
          style={{
            marginBottom: '18px',
            padding: '16px 18px',
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-elevated)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-main)' }}>
              <HelpCircle size={16} style={{ color: 'var(--primary)' }} />
              Phân Biệt Các Chế Độ Thi Trong Hệ Thống
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              style={{ padding: '4px 8px' }}
              onClick={() => setShowModesGuide(false)}
            >
              <X size={13} /> Đóng
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '12px' }}>
            <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid rgba(59, 130, 246, 0.3)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <span className="badge badge-mode-live" style={{ background: 'rgba(59, 130, 246, 0.18)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.35)' }}>
                  VỪA CHẤM VỪA NỘP
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '0.79rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Nộp từng bài trực tiếp trong giờ thi và nhận kết quả (<strong>AC / WA / TLE</strong>) ngay lập tức. Hệ thống tự động giữ <strong>điểm cao nhất</strong> trong các lần nộp. Phù hợp luyện tập và thi lập trình trực tuyến.
              </p>
            </div>

            <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid rgba(168, 85, 247, 0.35)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <span className="badge badge-mode-olympic" style={{ background: 'rgba(168, 85, 247, 0.18)', color: '#c084fc', border: '1px solid rgba(168, 85, 247, 0.4)' }}>
                  OLYMPIC TRUYỀN THỐNG
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '0.79rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Mô phỏng kỳ thi HSG thật: thí sinh <strong>tự tạo file &amp; tự kiểm thử từ đầu</strong> (bằng IDE ngoài hoặc IDE trong app), không chấm điểm giữa giờ. Khi kết thúc giờ làm bài (có <strong>5 phút ân hạn</strong>), giao diện <strong>Thu Bài</strong> bật lên để kéo-thả thư mục/tệp <code style={{ fontFamily: 'var(--font-mono)' }}>.CPP</code> nộp một lần; hệ thống chấm hàng loạt sau khi đóng cổng.
              </p>
            </div>

            <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--bg-surface)', border: '1px solid rgba(234, 179, 8, 0.35)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                <span className="badge badge-mode-pretest" style={{ background: 'rgba(234, 179, 8, 0.18)', color: '#facc15', border: '1px solid rgba(234, 179, 8, 0.4)' }}>
                  PRETEST (THI THỬ)
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '0.79rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                Kỳ thi thử / làm quen đề và kiểm tra hệ thống trước kỳ thi thật. Vẫn chấm điểm trực tiếp để thí sinh tự đánh giá năng lực, nhưng kết quả <strong>không tính vào bảng điểm chính thức</strong>.
              </p>
            </div>
          </div>
        </div>
      )}

      {pausedOlympicContest && (
        <div
          className="glass-card"
          style={{
            marginBottom: '16px',
            padding: '12px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
            border: '1px solid rgba(245, 158, 11, 0.45)',
            background: 'rgba(245, 158, 11, 0.1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <Timer size={18} style={{ color: 'var(--accent-amber)', flexShrink: 0 }} />
            <div style={{ fontSize: '0.86rem', color: 'var(--text-main)', fontWeight: 600 }}>
              Bạn đang tạm rời phòng thi — Tiếp tục làm bài
              {pausedOlympicContest.title ? ` (${pausedOlympicContest.title})` : ''}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0, whiteSpace: 'nowrap' }}
            onClick={() => {
              if (user?.id) clearOlympicPauseState(user.id);
              const target = contests.find(c => c.id === pausedOlympicContest.contestId);
              setPausedOlympicContest(null);
              if (target) {
                void handleEnterContest(target);
              } else {
                navigate(`/contests/${pausedOlympicContest.contestId}`);
              }
            }}
          >
            <Play size={13} /> Tiếp tục làm bài
          </button>
        </div>
      )}

      {contestStatusBanner && (
        <div style={{ marginBottom: '16px' }}>
          <StatusBanner
            variant={contestStatusBanner.variant}
            title={contestStatusBanner.title}
            message={contestStatusBanner.message}
            onDismiss={() => setContestStatusBanner(null)}
          />
        </div>
      )}

      {/* ── ASYMMETRIC BENTO OVERVIEW STRIP ── */}
      {!loading && !fetchError && (
        <div className="bento-grid" style={{ marginBottom: '20px' }}>
          <div className="glass-card bento-wide bento-tile bento-tile-butter" style={{ padding: '16px 22px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.96rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Trophy size={16} style={{ color: 'var(--accent-amber)', flexShrink: 0 }} />
                <span>Không Gian Thi C++ — {user?.fullName || user?.username || 'Thí sinh'}</span>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                {contests.filter(c => c.status === 'running').length > 0
                  ? `Hiện có ${contests.filter(c => c.status === 'running').length} kỳ thi đang mở đề. Bấm "Vào Thi" để bắt đầu làm bài ngay.`
                  : 'Chưa có ca thi trực tiếp nào đang mở — bạn có thể luyện tập lại với Virtual Contest bất cứ lúc nào.'}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              <span className="badge badge-primary" style={{ fontSize: '0.74rem' }}>
                Tổng {contests.length} kỳ thi
              </span>
            </div>
          </div>

          <div className="bento-stat-stack">
            <div
              className="glass-card bento-stat bento-tile bento-tile-matcha interactive contest-3d-card"
              style={{ padding: '14px 16px', minHeight: '90px', justifyContent: 'center', borderColor: 'var(--ccj-outline-variant, var(--border-subtle))' }}
              onClick={() => setFilterTab('running')}
              title="Lọc các kỳ thi đang mở"
            >
              <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--ccj-on-surface-variant, var(--text-secondary))', textTransform: 'none', letterSpacing: '0em' }}>
                Đang Mở Đề
              </div>
              <div className="tabular-nums" style={{ fontSize: '1.55rem', fontWeight: 600, color: 'var(--ccj-success, var(--accent-emerald))', lineHeight: 1.15, marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                {contests.filter(c => c.status === 'running').length}
              </div>
            </div>

            <div
              className="glass-card bento-stat bento-tile bento-tile-taro interactive contest-3d-card"
              style={{ padding: '14px 16px', minHeight: '90px', justifyContent: 'center', borderColor: 'var(--ccj-outline-variant, var(--border-subtle))' }}
              onClick={() => setFilterTab('ended')}
              title="Lọc các kỳ thi có thể luyện Virtual"
            >
              <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--ccj-on-surface-variant, var(--text-secondary))', textTransform: 'none', letterSpacing: '0em' }}>
                Thi Ảo (Virtual)
              </div>
              <div className="tabular-nums" style={{ fontSize: '1.55rem', fontWeight: 600, color: 'var(--ccj-primary, var(--primary-light))', lineHeight: 1.15, marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                {contests.filter(c => c.status === 'ended').length}
              </div>
            </div>
          </div>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
          <RefreshCw size={28} className="animate-spin" style={{ color: 'var(--primary)', marginBottom: '10px' }} />
          <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>Đang tải danh sách kỳ thi...</div>
        </div>
      ) : fetchError ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--accent-rose)', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
          <AlertTriangle size={36} style={{ marginBottom: '10px' }} />
          <div style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: '4px' }}>Không thể tải dữ liệu phòng thi</div>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', maxWidth: '440px', margin: '0 auto 14px auto' }}>
            {fetchError}
          </p>
          <button className="btn btn-primary btn-sm" onClick={() => void fetchContests(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <RefreshCw size={13} /> Thử lại
          </button>
        </div>
      ) : filteredContests.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
          <Trophy size={40} style={{ color: 'var(--text-muted)', marginBottom: '10px', opacity: 0.4 }} />
          <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '4px' }}>Không có kỳ thi trong danh mục này</div>
          <p style={{ fontSize: '0.82rem', maxWidth: '400px', margin: '0 auto 14px auto' }}>
            Hiện tại chưa có đợt thi nào phù hợp với bộ lọc đã chọn. Bấm <strong>"Làm Mới"</strong> khi được thông báo mở đề.
          </p>
          <button className="btn btn-outline btn-sm" onClick={() => void fetchContests(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <RefreshCw size={13} /> Làm Mới
          </button>
        </div>
      ) : (
        <div className="arena-problem-table-container" style={{ maxWidth: '100%' }}>
          <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
            <table className="desktop-data-table" style={{ minWidth: '880px' }}>
            <thead>
              <tr>
                <th style={{ width: '130px' }}>Trạng Thái</th>
                <th>Tên Kỳ Thi</th>
                <th style={{ width: '130px' }}>Chế Độ</th>
                <th style={{ width: '180px' }}>Thời Lượng</th>
                <th style={{ width: '110px' }}>Số Bài</th>
                <th style={{ width: '170px' }}>Thành Tích Ảo</th>
                <th style={{ width: '180px', textAlign: 'right' }}>Thao Tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredContests.map(c => {
                const isOffline = c.mode === 'offline';
                const isRunning = c.status === 'running';
                const isUpcoming = c.status === 'upcoming';
                const isEnded = c.status === 'ended';
                const userPastVirtuals = studentVirtualHistory[c.id] || [];
                const bestVirtualScore = userPastVirtuals.reduce((max, s) => Math.max(max, s.score || 0), 0);

                return (
                  <tr
                    key={c.id}
                    tabIndex={(isRunning || isEnded) ? 0 : undefined}
                    className="data-table-row interactive"
                    onClick={() => {
                      if (isRunning) handleEnterContest(c);
                      else if (isEnded) setVirtualModalContest(c);
                    }}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget || (!isRunning && !isEnded)) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (isRunning) handleEnterContest(c);
                        else if (isEnded) setVirtualModalContest(c);
                      }
                    }}
                  >
                    <td>
                      {isRunning && (
                        <span className="badge badge-ac" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <span className="live-indicator-dot" /> Đang Thi
                        </span>
                      )}
                      {isUpcoming && <span className="badge badge-tle">Sắp diễn ra</span>}
                      {isEnded && (
                        <span className="badge badge-contest-ended" style={{ background: 'rgba(99, 102, 241, 0.15)', color: 'var(--primary)', border: '1px solid rgba(129, 140, 248, 0.3)' }}>
                          Đã kết thúc
                        </span>
                      )}
                    </td>
                    <td>
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--text-main)', fontSize: '0.88rem' }}>{c.title}</div>
                        {c.description && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '340px' }}>
                            {c.description}
                          </div>
                        )}
                        <div style={{ display: 'flex', gap: '5px', alignItems: 'center', marginTop: '4px', flexWrap: 'wrap' }}>
                          {c.scoringMode === 'OLYMPIC_LATEST' ? (
                            <span className="badge badge-mode-olympic" style={{ background: 'rgba(168, 85, 247, 0.15)', color: '#c084fc', border: '1px solid rgba(168, 85, 247, 0.3)', fontSize: '0.7rem' }} title="Olympic: Lấy bài nộp gần nhất theo từng bài">
                              Olympic
                            </span>
                          ) : c.scoringMode === 'PRETEST' ? (
                            <span className="badge badge-mode-pretest" style={{ background: 'rgba(234, 179, 8, 0.15)', color: '#facc15', border: '1px solid rgba(234, 179, 8, 0.3)', fontSize: '0.7rem' }} title="Pretest: Chấm thử, không tính điểm chính thức">
                              Pretest
                            </span>
                          ) : (
                            <span className="badge badge-mode-live" style={{ background: 'rgba(59, 130, 246, 0.15)', color: '#60a5fa', border: '1px solid rgba(59, 130, 246, 0.3)', fontSize: '0.7rem' }} title="Vừa chấm vừa nộp: Lấy bài điểm cao nhất">
                              Vừa chấm vừa nộp
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td>
                      {isOffline ? (
                        <span style={{ fontSize: '0.76rem', color: 'var(--accent-emerald)', display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
                          <Wifi size={12} /> LAN Offline
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.76rem', color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 600 }}>
                          <Globe size={12} /> Online Web
                        </span>
                      )}
                    </td>
                    <td>
                      <div style={{ fontSize: '0.8rem', fontFamily: 'var(--font-mono)', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <Timer size={12} style={{ color: 'var(--accent-amber)' }} /> {c.durationMinutes} phút
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        {new Date(c.startTime).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}
                      </div>
                    </td>
                    <td>
                      <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                        {c.problemIds?.length || 0} bài
                      </span>
                    </td>
                    <td>
                      {isEnded && userPastVirtuals.length > 0 ? (
                        <span style={{ fontSize: '0.76rem', color: 'var(--primary)', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                          {userPastVirtuals.length} lượt • Cao nhất: {bestVirtualScore}đ
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                        {isRunning ? (() => {
                          if (c.reopened && user) {
                            try { localStorage.removeItem(`schooljudge_contest_completed_${c.id}_${user.id}`); } catch {}
                          }
                          const isCompleted = user ? (
                            !c.reopened && !!localStorage.getItem(`schooljudge_contest_completed_${c.id}_${user.id}`)
                          ) : false;
                          const hasActiveSession = user ? (
                            !!localStorage.getItem(`schooljudge_contest_start_${c.id}_${user.id}`) ||
                            (() => {
                              try {
                                const raw = localStorage.getItem(`schooljudge_active_exam_${user.id}`);
                                return raw ? JSON.parse(raw).contestId === c.id : false;
                              } catch (e) { return false; }
                            })()
                          ) : false;

                          if (isCompleted) {
                            return (
                              <span
                                className="badge"
                                style={{
                                  background: 'rgba(16, 185, 129, 0.15)',
                                  color: '#34d399',
                                  border: '1px solid rgba(16, 185, 129, 0.3)',
                                  padding: '4px 10px',
                                  fontSize: '0.76rem',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                                title="Bạn đã nộp bài và kết thúc kỳ thi này"
                              >
                                <CheckCircle2 size={13} /> Đã Nộp Bài
                              </span>
                            );
                          }

                          if (hasActiveSession || c.reopened) {
                            return (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                style={{
                                  padding: '4px 12px',
                                  fontSize: '0.78rem',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  background: c.reopened ? 'var(--ccj-primary-container, var(--primary))' : 'var(--ccj-success, var(--accent-emerald))',
                                  border: 'none',
                                  fontWeight: 600,
                                  whiteSpace: 'nowrap',
                                  flexShrink: 0
                                }}
                                onClick={(e) => { e.stopPropagation(); handleEnterContest(c); }}
                                disabled={enteringContestId === c.id}
                                title={c.reopened ? "Vào làm lại bài thi thật theo phân quyền của giám thị" : "Quay lại phòng thi tiếp tục làm bài"}
                              >
                                <Play size={13} /> {enteringContestId === c.id ? 'Đang vào...' : (c.reopened ? 'Vào Thi Lại' : 'Tiếp Tục Làm Bài')}
                              </button>
                            );
                          }

                          return (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              style={{ padding: '4px 12px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap', flexShrink: 0 }}
                              onClick={(e) => { e.stopPropagation(); handleEnterContest(c); }}
                              disabled={enteringContestId === c.id}
                            >
                              <Play size={13} /> {enteringContestId === c.id ? 'Đang vào...' : 'Vào Thi'}
                            </button>
                          );
                        })() : isUpcoming ? (
                          <span style={{ fontSize: '0.75rem', color: 'var(--accent-amber)', fontStyle: 'italic' }}>Chờ mở đề</span>
                        ) : (
                          <>
                            {(() => {
                              const activeVs = userPastVirtuals.find(s => s.status === 'running' || s.status === 'left');
                              if (activeVs) {
                                if (activeVs.status === 'left' && activeVs.allowReopen === false) {
                                  return (
                                    <span className="badge" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#f87171', border: '1px solid rgba(239, 68, 68, 0.3)', fontSize: '0.72rem' }}>
                                      Đã rời thi (Khóa vào lại)
                                    </span>
                                  );
                                }
                                return (
                                  <button
                                    type="button"
                                    className="btn btn-primary btn-sm cozy-btn-resume"
                                    style={{
                                      padding: '4px 10px',
                                      fontSize: '0.76rem',
                                      background: 'var(--ccj-success, var(--accent-emerald))',
                                      border: 'none',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      fontWeight: 600
                                    }}
                                    onClick={(e) => { e.stopPropagation(); handleResumeVirtualContest(c, activeVs); }}
                                    title="Tiếp tục làm bài thi ảo đang dang dở"
                                  >
                                    <Play size={12} /> Tiếp Tục Thi Ảo
                                  </button>
                                );
                              }
                              return (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm cozy-btn-virtual"
                                  style={{
                                    padding: '4px 10px',
                                    fontSize: '0.76rem',
                                    background: 'var(--ccj-primary-container, var(--primary))',
                                    border: 'none',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                  }}
                                  onClick={(e) => { e.stopPropagation(); setVirtualModalContest(c); }}
                                  title="Mô phỏng thi lại như lúc thi thật với đồng hồ đếm ngược"
                                >
                                  <RotateCcw size={12} /> Virtual Contest
                                </button>
                              );
                            })()}
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              style={{ padding: '4px 8px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              onClick={(e) => { e.stopPropagation(); handleOpenVirtualLeaderboard(c); }}
                              title="Xem bảng xếp hạng ảo"
                            >
                              <BarChart3 size={12} /> BXH
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </div>
      )}

      {/* Virtual Participation Confirm Modal */}
      {virtualModalContest && (
        <div className="modal-overlay" onClick={() => setVirtualModalContest(null)}>
          <div
            role="dialog"
            aria-modal="true"
            className="glass-panel"
            style={{ width: '100%', maxWidth: '520px', padding: '26px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.2rem', display: 'flex', alignItems: 'center', gap: '8px', margin: 0 }}>
                <Sparkles size={20} color="#818cf8" /> Tham Gia Ảo (Virtual Participation)
              </h3>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" onClick={() => setVirtualModalContest(null)}>
                <X size={15} />
              </button>
            </div>

            <div style={{ background: 'rgba(99, 102, 241, 0.1)', border: '1px solid rgba(129, 140, 248, 0.3)', borderRadius: 'var(--radius-md)', padding: '14px 16px', marginBottom: '18px' }}>
              <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-main)', marginBottom: '4px' }}>
                {virtualModalContest.title}
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Thời lượng làm bài: <strong>{virtualModalContest.durationMinutes} phút</strong> • Đề gồm: <strong>{virtualModalContest.problemIds.length} bài</strong>
              </div>
            </div>

            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '22px' }}>
              <div style={{ fontWeight: 600, color: 'var(--text-main)', marginBottom: '8px' }}>
                Quy chế thi ảo (tương tự Virtual Contest trên Codeforces):
              </div>
              <ul style={{ paddingLeft: '18px', margin: 0 }}>
                <li>Đồng hồ đếm ngược sẽ chạy lại từ đầu <strong>({virtualModalContest.durationMinutes} phút)</strong> tính từ lúc bạn bấm Bắt đầu.</li>
                <li>Bạn sẽ giải bài và nộp code trong không gian giống hệt lúc thi thật.</li>
                <li>Kết quả chấm sẽ được lưu vào <strong>Bảng Xếp Hạng Thi Ảo</strong> riêng biệt, không làm ảnh hưởng điểm số của những bạn đã thi chính thức.</li>
                <li>Bạn có thể luyện tập thi ảo lại nhiều lần để nâng cao trình độ.</li>
              </ul>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setVirtualModalContest(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                autoFocus
                className="btn btn-primary"
                style={{ background: 'var(--ccj-primary-container, var(--primary))', border: 'none' }}
                disabled={startingVirtual}
                onClick={() => handleStartVirtualContest(virtualModalContest)}
              >
                <Play size={15} /> {startingVirtual ? 'Đang tạo phòng thi...' : 'Bắt Đầu Làm Bài Ngay'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Virtual Leaderboard Modal */}
      {virtualLeaderboardContest && (
        <div className="modal-overlay" onClick={() => setVirtualLeaderboardContest(null)}>
          <div
            role="dialog"
            aria-modal="true"
            className="glass-panel"
            style={{ width: '100%', maxWidth: '780px', maxHeight: '85vh', display: 'flex', flexDirection: 'column', padding: '24px' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Award size={22} color="#818cf8" /> Bảng Xếp Hạng Thi Ảo
                </h3>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                  Kỳ thi: <strong>{virtualLeaderboardContest.title}</strong>
                </div>
              </div>
              <button type="button" className="btn btn-outline btn-sm" aria-label="Đóng" autoFocus onClick={() => setVirtualLeaderboardContest(null)}>
                <X size={15} />
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto' }}>
              {loadingVirtualLeaderboard ? (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>Đang tải bảng xếp hạng...</div>
              ) : virtualLeaderboard.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--text-muted)' }}>
                  <RotateCcw size={36} style={{ color: 'var(--text-muted)', marginBottom: '10px', opacity: 0.5 }} />
                  <div>Chưa có học sinh nào tham gia thi ảo kỳ thi này.</div>
                  <div style={{ fontSize: '0.8rem', marginTop: '4px' }}>Hãy là người đầu tiên thử sức với tính năng Tham Gia Ảo!</div>
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-muted)', fontSize: '0.76rem' }}>
                      <th style={{ padding: '10px 8px' }}>HẠNG</th>
                      <th style={{ padding: '10px 8px' }}>HỌC SINH</th>
                      <th style={{ padding: '10px 8px', textAlign: 'center' }}>SỐ BÀI AC</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right' }}>TỔNG ĐIỂM</th>
                    </tr>
                  </thead>
                  <tbody>
                    {virtualLeaderboard.map((entry, idx) => (
                      <tr
                        key={entry.userId}
                        style={{
                          borderBottom: '1px solid var(--border-subtle)',
                          background: entry.userId === user?.id ? 'rgba(99, 102, 241, 0.12)' : 'transparent'
                        }}
                      >
                        <td style={{ padding: '10px 8px', fontWeight: 600, color: idx === 0 ? 'var(--medal-gold-text)' : idx === 1 ? 'var(--medal-silver-text)' : idx === 2 ? 'var(--medal-bronze-text)' : 'var(--text-muted)' }}>
                          #{idx + 1}
                        </td>
                        <td style={{ padding: '10px 8px' }}>
                          <span style={{ fontWeight: 600, color: entry.userId === user?.id ? 'var(--primary)' : 'var(--text-main)' }}>
                            {entry.userName || entry.username}
                          </span>
                          {entry.userId === user?.id && (
                            <span style={{ marginLeft: '6px', fontSize: '0.7rem', padding: '1px 5px', borderRadius: '4px', background: 'rgba(99, 102, 241, 0.2)', color: '#a5b4fc' }}>
                              Bạn
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '10px 8px', textAlign: 'center', fontWeight: 600, color: 'var(--accent-emerald)' }}>
                          {entry.problemsSolved}
                        </td>
                        <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 600, color: 'var(--accent-amber)', fontSize: '0.95rem' }}>
                          {entry.totalScore}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '14px', marginTop: '12px', display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-outline" onClick={() => setVirtualLeaderboardContest(null)}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: XÁC NHẬN THÔNG TIN & NHẬP LỚP HỌC TRƯỚC KHI THI ── */}
      <AppModal
        isOpen={!!joinModalContest}
        onClose={() => !isJoiningContest && setJoinModalContest(null)}
        title="Thông tin thí sinh dự thi"
        icon={<Users size={20} style={{ color: 'var(--primary)' }} />}
        maxWidth={480}
        closeOnBackdrop={!isJoiningContest}
        closeOnEscape={!isJoiningContest}
        footer={
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', width: '100%' }}>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setJoinModalContest(null)}
              disabled={isJoiningContest}
            >
              Hủy
            </button>
            <button
              type="submit"
              form="join-contest-form"
              className="btn btn-primary"
              disabled={isJoiningContest || !joinModalClass.trim()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              {isJoiningContest ? <RefreshCw size={14} className="animate-spin" /> : <Play size={14} />}
              {isJoiningContest ? 'Đang vào phòng thi...' : 'Bắt đầu làm bài'}
            </button>
          </div>
        }
      >
        {joinModalContest && (
          <>
            {/* Contest info preview card */}
            <div style={{ background: 'rgba(59, 130, 246, 0.08)', border: '1px solid rgba(59, 130, 246, 0.25)', borderRadius: 'var(--radius-md)', padding: '12px 14px', marginBottom: '18px' }}>
              <div style={{ fontWeight: 600, fontSize: '0.92rem', color: 'var(--text-main)', marginBottom: '4px' }}>
                {joinModalContest.title}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', display: 'flex', gap: '12px', alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Timer size={12} style={{ color: 'var(--accent-amber)' }} /> Thời lượng: <strong>{joinModalContest.durationMinutes} phút</strong>
                </span>
                <span>• Số bài: <strong>{joinModalContest.problemIds?.length || 0} bài</strong></span>
              </div>
            </div>

            <form id="join-contest-form" onSubmit={handleConfirmJoinContest}>
              {/* Student full name (read-only confirmation) */}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px', textTransform: 'none', letterSpacing: '0em' }}>
                  Họ và tên thí sinh
                </label>
                <input
                  type="text"
                  className="input-field"
                  value={user?.fullName || user?.username || ''}
                  disabled
                  style={{ width: '100%', opacity: 0.85, cursor: 'not-allowed', background: 'rgba(255,255,255,0.04)' }}
                />
              </div>

              {/* Class name (required) */}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '6px', textTransform: 'none', letterSpacing: '0em' }}>
                  Lớp học của bạn <span style={{ color: 'var(--accent-rose)' }}>*</span>
                </label>
                <input
                  type="text"
                  className="input-field"
                  value={joinModalClass}
                  onChange={e => { setJoinModalClass(e.target.value); setJoinModalError(''); }}
                  placeholder="Nhập lớp của bạn (Ví dụ: 11C7, 10A1, 12A2...)"
                  required
                  autoFocus
                  style={{ width: '100%', border: joinModalError && !joinModalClass.trim() ? '1px solid var(--accent-rose)' : undefined }}
                />
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '5px', lineHeight: 1.4, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Info size={13} style={{ flexShrink: 0, color: 'var(--primary)' }} />
                  <em>Mã lớp này chỉ dùng để phục vụ lập danh sách và báo cáo điểm thi cho giám thị.</em>
                </div>
              </div>

              {/* Contest PIN code if required */}
              {joinModalContest.requiresPin && (
                <div style={{ marginBottom: '16px' }}>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', marginBottom: '6px', textTransform: 'none', letterSpacing: '0em' }}>
                    Mã PIN phòng thi <span style={{ color: 'var(--accent-rose)' }}>*</span>
                  </label>
                  <input
                    type="text"
                    className="input-field"
                    value={joinModalPin}
                    onChange={e => { setJoinModalPin(e.target.value); setJoinModalError(''); }}
                    placeholder="Nhập mã PIN do giám thị cung cấp"
                    required
                    style={{ width: '100%' }}
                  />
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '5px' }}>
                    Giám thị yêu cầu mã PIN để vào phòng thi này.
                  </div>
                </div>
              )}

              {/* Error banner if any */}
              {joinModalError && (
                <div style={{ padding: '8px 12px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '6px', color: '#f87171', fontSize: '0.8rem', marginBottom: '4px' }}>
                  {joinModalError}
                </div>
              )}
            </form>
          </>
        )}
      </AppModal>

      {/* Quick Join Class Modal */}
      {showJoinClassModal && (
        <div className="modal-overlay" style={{ zIndex: 9999 }} onClick={() => !isJoiningClass && setShowJoinClassModal(false)}>
          <div
            role="dialog"
            aria-modal="true"
            className="glass-panel"
            style={{ maxWidth: '420px', width: '100%', padding: '24px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Users size={20} style={{ color: 'var(--accent-cyan)' }} />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 600 }}>Tham Gia Lớp Thi</h3>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                className="btn-icon"
                onClick={() => setShowJoinClassModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '16px', lineHeight: 1.5 }}>
              Nhập tên lớp của bạn (ví dụ: <strong>11C7</strong>, <strong>10A1</strong>...). Sau khi tham gia, các kỳ thi phân loại dành cho lớp này sẽ tự động xuất hiện.
            </p>

            {joinClassError && (
              <div style={{ padding: '8px 12px', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '6px', color: 'var(--accent-rose)', fontSize: '0.8rem', marginBottom: '14px' }}>
                {joinClassError}
              </div>
            )}

            <form onSubmit={handleJoinClass}>
              <div style={{ marginBottom: '18px' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '6px', textTransform: 'none' }}>
                  TÊN LỚP HỌC
                </label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="VD: 11C7, 10A2"
                  value={joinClassName}
                  onChange={e => setJoinClassName(e.target.value)}
                  maxLength={30}
                  autoFocus
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowJoinClassModal(false)}
                  disabled={isJoiningClass}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={isJoiningClass || !joinClassName.trim()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  {isJoiningClass ? <RefreshCw size={14} className="animate-spin" /> : <Users size={14} />}
                  Xác Nhận Tham Gia
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {unsealingContest && (
        <ExamUnsealOverlay3D
          contestTitle={unsealingContest.title}
          problemCount={unsealingContest.problemCount}
          durationMinutes={unsealingContest.durationMinutes}
        />
      )}

    </div>
  );
};
