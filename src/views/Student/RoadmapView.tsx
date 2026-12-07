import { AntiRoteTopicDetail } from '../../components/AntiRoteTopicDetail';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { apiFetch } from '../../lib/api';
import { useCacheRevalidate } from '../../lib/apiCache';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useTheme, isReducedMotionActive } from '../../context/ThemeContext';
import {
  RoadmapStudentProgressResponse,
  RoadmapLesson,
  RoadmapTopic,
  Problem
} from '../../types';
import {
  Compass,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Award,
  BookOpen,
  Flame,
  ArrowRight,
  Trophy,
  Code2,
  Terminal,
  Search,
  Lock,
  Play,
  Check,
  Copy,
  HelpCircle,
  Clock,
  X,
  Zap,
  BookmarkCheck,
  RotateCcw,
  GitBranch,
  Pin,
  AlertCircle,
  Sparkles,
  Loader2,
  Film
} from 'lucide-react';
import { MathText } from '../../components/MathText';
import { CheckpointTrophy3D } from '../../components/CheckpointTrophy3D';
import { triggerCelebration3D } from '../../components/Celebration3D';
import { stripSlopText } from '../../components/VfxStudio/cutsceneConfig';
import {
  RoadmapOverviewVideoModal,
  RoadmapVideoItem
} from '../../components/RoadmapOverviewVideoModal';

gsap.registerPlugin(useGSAP);

interface Props {
  onSelectProblem?: (problem: Problem, sourcePath?: string) => void;
}

interface ClassPacingEntry {
  targetWeek: number;
  note?: string;
  updatedAt?: string;
}

interface SandboxRunResult {
  status: string;
  time: number;
  memory?: number;
  stdout: string;
  stderr: string;
}

type LessonStatusFilter = 'all' | 'todo' | 'in_progress' | 'ac';

const DEFAULT_CPP_TEMPLATE = `#include <iostream>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);
    cout << "Hello SchoolJudge!" << "\\n";
    return 0;
}
`;

function extractCppCodeFromLesson(lesson: RoadmapLesson | null): string {
  if (!lesson) return DEFAULT_CPP_TEMPLATE;
  if (lesson.workedExample?.solutionCode?.trim()) {
    return lesson.workedExample.solutionCode;
  }
  const source = lesson.theoryNote || lesson.shortTheoryNote || '';
  const fenceMatch = source.match(/```(?:cpp|c\+\+|cc|c)?\s*\r?\n([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]?.trim()) {
    return fenceMatch[1].trim();
  }
  return DEFAULT_CPP_TEMPLATE;
}

function getLessonStatus(lesson: RoadmapLesson): 'todo' | 'in_progress' | 'ac' {
  const exercises = lesson.exercises || [];
  if (lesson.isCompleted) return 'ac';
  if (exercises.length > 0 && exercises.every(e => e.isPassed)) return 'ac';
  const hasProgress =
    Boolean(lesson.isReadMarked) ||
    exercises.some(e => e.isPassed || (e.userScore || 0) > 0);
  return hasProgress ? 'in_progress' : 'todo';
}

export const RoadmapView: React.FC<Props> = ({ onSelectProblem }) => {
  const { user } = useAuth();
  const { serverUrl, socket } = useNetwork();
  const { ui3dLevel } = useTheme();
  const roadmapScopeRef = useRef<HTMLDivElement | null>(null);
  const hasAnimatedTreeRef = useRef<boolean>(false);

  // Progress and curriculum data (live-synced via apiCache + Socket.IO, no static sessionStorage)
  const [progressData, setProgressData] = useState<RoadmapStudentProgressResponse | null>(null);
  const [legacyTopics, setLegacyTopics] = useState<RoadmapTopic[]>([]);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Class pacing (teacher-pinned target week per class)
  const [classPacingMap, setClassPacingMap] = useState<Record<string, ClassPacingEntry>>({});

  // Active view & filters
  const [viewMode, setViewMode] = useState<'curriculum' | 'topics'>('curriculum');
  const [isHeroCollapsed, setIsHeroCollapsed] = useState(false);
  const [selectedStageId, setSelectedStageId] = useState<string>('stage-1');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterWeek, setFilterWeek] = useState<number | 'all'>('all');
  const [filterPriority, setFilterPriority] = useState<'all' | 'MUST' | 'NICE_TO_HAVE'>('all');
  const [filterStatus, setFilterStatus] = useState<LessonStatusFilter>('all');

  // Modal / Detail state for Theory & Worked Example + Interactive Sandbox Runner
  const [activeModalLesson, setActiveModalLesson] = useState<RoadmapLesson | null>(null);
  const [markingRead, setMarkingRead] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Interactive Sandbox Runner state inside Theory Modal
  const [runnerCode, setRunnerCode] = useState<string>('');
  const [runnerInput, setRunnerInput] = useState<string>('');
  const [runnerLoading, setRunnerLoading] = useState<boolean>(false);
  const [runnerResult, setRunnerResult] = useState<SandboxRunResult | null>(null);

  // Anti-Rote State (Reviews today & Topic toggles)
  const [todayReviews, setTodayReviews] = useState<any[]>([]);
  const [antiRoteConfig, setAntiRoteConfig] = useState<any>(null);

  // Legacy topics expansion state
  const [expandedLegacyTopicId, setExpandedLegacyTopicId] = useState<string | null>(null);

  // Roadmap Videos & Cinema modal + first-visit banner state
  const [roadmapVideos, setRoadmapVideos] = useState<RoadmapVideoItem[]>([]);
  const [fallbackOverviewAvailable, setFallbackOverviewAvailable] = useState<boolean>(false);
  const [activeVideoModal, setActiveVideoModal] = useState<{
    streamUrl: string;
    title: string;
    subtitle?: string;
    badgeText?: string;
  } | null>(null);
  const [hasSeenOverviewVideo, setHasSeenOverviewVideo] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ccj_roadmap_overview_video_seen') === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!serverUrl) return;
    let cancelled = false;

    Promise.all([
      apiFetch(`${serverUrl}/api/roadmap/videos`, { cache: 'no-store' })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
      fetch(`${serverUrl}/api/roadmap/overview-video/info`)
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null)
    ]).then(([videosData, overviewInfo]) => {
      if (cancelled) return;
      if (videosData && Array.isArray(videosData.videos)) {
        setRoadmapVideos(videosData.videos);
      }
      if (overviewInfo && typeof overviewInfo.available === 'boolean') {
        setFallbackOverviewAvailable(overviewInfo.available);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [serverUrl]);

  const activeOverviewVideo = useMemo(() => {
    const overviews = roadmapVideos.filter((v) => v.scopeType === 'overview' && v.fileExists !== false);
    if (overviews.length === 0) return null;
    const sorted = [...overviews].sort((a, b) => {
      if (Boolean(a.isBuiltin) !== Boolean(b.isBuiltin)) return a.isBuiltin ? 1 : -1;
      return String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt));
    });
    return sorted[0];
  }, [roadmapVideos]);

  const hasOverviewVideo = Boolean(activeOverviewVideo || fallbackOverviewAvailable);

  const stageVideosByStageId = useMemo(() => {
    const map = new Map<string, RoadmapVideoItem[]>();
    for (const v of roadmapVideos) {
      if (v.scopeType === 'stage' && v.stageId && v.fileExists !== false) {
        const list = map.get(v.stageId) || [];
        list.push(v);
        map.set(v.stageId, list);
      }
    }
    return map;
  }, [roadmapVideos]);

  const weekVideosByWeek = useMemo(() => {
    const map = new Map<number, RoadmapVideoItem[]>();
    for (const v of roadmapVideos) {
      if (v.scopeType === 'week' && typeof v.week === 'number' && v.fileExists !== false) {
        const list = map.get(v.week) || [];
        list.push(v);
        map.set(v.week, list);
      }
    }
    return map;
  }, [roadmapVideos]);

  const lessonVideosByLessonId = useMemo(() => {
    const map = new Map<string, RoadmapVideoItem[]>();
    for (const v of roadmapVideos) {
      if (v.scopeType === 'lesson' && v.lessonId && v.fileExists !== false) {
        const list = map.get(v.lessonId) || [];
        list.push(v);
        map.set(v.lessonId, list);
      }
    }
    return map;
  }, [roadmapVideos]);

  const handleOpenVideoItem = useCallback((video: RoadmapVideoItem, badgeText?: string) => {
    setActiveVideoModal({
      streamUrl: video.streamUrl,
      title: video.title,
      subtitle: video.description || '',
      badgeText
    });
  }, []);

  const handleOpenOverviewVideo = useCallback(() => {
    if (activeOverviewVideo) {
      setActiveVideoModal({
        streamUrl: activeOverviewVideo.streamUrl,
        title: activeOverviewVideo.title,
        subtitle: activeOverviewVideo.description || '',
        badgeText: 'Tổng quan Lộ trình'
      });
    } else {
      setActiveVideoModal({
        streamUrl: '/api/roadmap/overview-video',
        title: 'Video Tổng Quan Lộ Trình Thuật Toán C++17',
        subtitle: 'Nắm nhanh cấu trúc 9 Giai đoạn · 168 Bài học · 342 Bài tập liên kết & cách học đạt AC hiệu quả trên ChauCaoJudge',
        badgeText: 'Tổng quan Lộ trình'
      });
    }
    setHasSeenOverviewVideo(true);
    try {
      localStorage.setItem('ccj_roadmap_overview_video_seen', '1');
    } catch {
      // ignore storage errors
    }
  }, [activeOverviewVideo]);

  const handleDismissOverviewBanner = useCallback(() => {
    setHasSeenOverviewVideo(true);
    try {
      localStorage.setItem('ccj_roadmap_overview_video_seen', '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  // Refs for one-time initial auto-scroll & Checkpoint unlock celebration tracking
  const hasAutoScrolledRef = useRef<boolean>(false);
  const hasInitializedStageRef = useRef<boolean>(false);
  const prevPassedStagesRef = useRef<Set<string> | null>(null);
  const lessonRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const fetchAllData = useCallback(async (silent = false): Promise<boolean> => {
    let stageCheckpointUnlocked = false;
    try {
      if (!silent && !progressData) setLoading(true);
      const [resProgress, resReviews, resConfig, resPacing] = await Promise.all([
        apiFetch(`${serverUrl}/api/roadmap/progress`),
        apiFetch(`${serverUrl}/api/anti-rote/reviews/today`).catch(() => null),
        apiFetch(`${serverUrl}/api/anti-rote/config`).catch(() => null),
        apiFetch(`${serverUrl}/api/roadmap/class-pacing`).catch(() => null)
      ]);

      if (resProgress.ok) {
        const prog: RoadmapStudentProgressResponse = await resProgress.json();
        setProgressData(prog);

        // Detect newly passed stage checkpoint on live refresh -> fire Emerald Unlock Shockwave 3D!
        const currentPassed = new Set(
          (prog.stages || [])
            .filter(s => s.isPassed || s.isCheckpointPassed)
            .map(s => s.id)
        );
        if (prevPassedStagesRef.current !== null) {
          const newlyPassed = (prog.stages || []).find(
            s => (s.isPassed || s.isCheckpointPassed) && !prevPassedStagesRef.current!.has(s.id)
          );
          if (newlyPassed) {
            stageCheckpointUnlocked = true;
            triggerCelebration3D({
              title: 'Mở khóa chặng',
              subtitle: stripSlopText(`${newlyPassed.title} • Đường năng lượng đã thông`),
              eventType: 'checkpoint',
              overrideConfig: {
                effect: 'supernova3d',
                colorMode: 'custom',
                primaryColor: '#10b981',
                glowColor: '#34d399',
                intensity: 'burst',
                icon: 'trophy',
                label: `CHẶNG ${newlyPassed.order}`
              }
            });
          }
        }
        prevPassedStagesRef.current = currentPassed;

        // Only auto-select initial stage once (do not override stage user manually picked)
        if (!hasInitializedStageRef.current) {
          hasInitializedStageRef.current = true;
          if (prog.summary?.currentStageId) {
            setSelectedStageId(prog.summary.currentStageId);
          } else if (prog.stages?.length > 0) {
            setSelectedStageId(prog.stages[0].id);
          }
        }

        // Keep open modal synced with fresh lesson state
        setActiveModalLesson(prev => {
          if (!prev) return null;
          return prog.lessons?.find(l => l.id === prev.id) || prev;
        });
      }

      if (resReviews && resReviews.ok) {
        const list = await resReviews.json();
        setTodayReviews(Array.isArray(list) ? list : []);
      }
      if (resConfig && resConfig.ok) {
        setAntiRoteConfig(await resConfig.json());
      }
      if (resPacing && resPacing.ok) {
        const pJson = await resPacing.json();
        if (pJson && typeof pJson.pacing === 'object' && pJson.pacing) {
          setClassPacingMap(pJson.pacing);
        }
      }
    } catch (err) {
      console.error('Failed to load roadmap progress:', err);
    } finally {
      setLoading(false);
    }
    return stageCheckpointUnlocked;
  }, [serverUrl]);

  // Initial load & account switch reset
  useEffect(() => {
    hasAutoScrolledRef.current = false;
    hasInitializedStageRef.current = false;
    hasAnimatedTreeRef.current = false;
    prevPassedStagesRef.current = null;
    fetchAllData(false);
  }, [serverUrl, user?.id, fetchAllData]);

  // Live Sync 1: apiCache SWR revalidation & Keep-Alive tab return
  useCacheRevalidate(
    ['/api/roadmap', '/api/anti-rote/reviews'],
    () => {
      fetchAllData(true);
    },
    '/roadmap'
  );

  // Live Sync 2: Socket.IO submission:finished listener
  useEffect(() => {
    if (!socket) return;
    const handleSubmissionFinished = (payload: any) => {
      const targetUid = payload?.userId || payload?.submission?.userId;
      if (!targetUid || !user?.id || targetUid === user.id) {
        fetchAllData(true);
      }
    };
    const handlePacingUpdated = () => {
      fetchAllData(true);
    };
    socket.on('submission:finished', handleSubmissionFinished);
    socket.on('roadmap:pacing_updated', handlePacingUpdated);
    return () => {
      socket.off('submission:finished', handleSubmissionFinished);
      socket.off('roadmap:pacing_updated', handlePacingUpdated);
    };
  }, [socket, user?.id, fetchAllData]);

  // Lazy-load legacy topics only if student switches to 'topics' view
  useEffect(() => {
    if (viewMode === 'topics' && legacyTopics.length === 0) {
      apiFetch(`${serverUrl}/api/roadmap`).then(async res => {
        if (res.ok) {
          const topicsData = await res.json();
          setLegacyTopics(topicsData);
          if (topicsData.length > 0 && !expandedLegacyTopicId) {
            setExpandedLegacyTopicId(topicsData[0].id);
          }
        }
      }).catch(console.error);
    }
  }, [viewMode, serverUrl, legacyTopics.length, expandedLegacyTopicId]);

  // Reset Interactive Sandbox Runner whenever active modal lesson changes
  useEffect(() => {
    if (!activeModalLesson) return;
    setRunnerCode(extractCppCodeFromLesson(activeModalLesson));
    setRunnerInput(activeModalLesson.workedExample?.sampleInput || '');
    setRunnerResult(null);
    setRunnerLoading(false);
    setCopiedCode(false);
  }, [activeModalLesson?.id]);

  // Lookup maps for prerequisites & skills
  const lessonById = useMemo(() => {
    const map = new Map<string, RoadmapLesson>();
    (progressData?.lessons || []).forEach(l => map.set(l.id, l));
    return map;
  }, [progressData?.lessons]);

  const skillMasteryById = useMemo(() => {
    const map = new Map<string, { title: string; status: string; mastery: number }>();
    (progressData?.skillMastery || []).forEach(sm => {
      map.set(sm.skillId, { title: sm.title, status: sm.status, mastery: sm.mastery });
    });
    return map;
  }, [progressData?.skillMastery]);

  // Resolve active Class Pacing for student across ALL enrolled classes (multi-class N:N)
  const studentClassPacing = useMemo<(ClassPacingEntry & { classId: string }) | null>(() => {
    if (!user || !classPacingMap) return null;
    const classIds = new Set<string>();
    if (user.classId) classIds.add(user.classId);
    if (Array.isArray(user.classes)) {
      user.classes.forEach(c => { if (c) classIds.add(c); });
    }
    let best: (ClassPacingEntry & { classId: string }) | null = null;
    for (const cid of classIds) {
      const entry = classPacingMap[cid];
      if (entry && entry.targetWeek > 0) {
        if (!best || entry.targetWeek > best.targetWeek) {
          best = { ...entry, classId: cid };
        }
      }
    }
    return best;
  }, [user, classPacingMap]);

  // Active Stage object & index
  const activeStageIndex = useMemo(() => {
    if (!progressData?.stages?.length) return 0;
    const idx = progressData.stages.findIndex(s => s.id === selectedStageId);
    return idx >= 0 ? idx : 0;
  }, [progressData, selectedStageId]);

  const activeStage = useMemo(() => {
    if (!progressData?.stages?.length) return null;
    return progressData.stages[activeStageIndex] || progressData.stages[0];
  }, [progressData, activeStageIndex]);

  // Lessons belonging to active stage
  const stageLessons = useMemo(() => {
    if (!progressData?.lessons || !activeStage) return [];
    return progressData.lessons.filter(l => l.stageId === activeStage.id);
  }, [progressData, activeStage]);

  // Status counts in current stage for filter pills
  const stageStatusCounts = useMemo(() => {
    let todo = 0;
    let inProgress = 0;
    let ac = 0;
    stageLessons.forEach(l => {
      const st = getLessonStatus(l);
      if (st === 'ac') ac += 1;
      else if (st === 'in_progress') inProgress += 1;
      else todo += 1;
    });
    return { all: stageLessons.length, todo, in_progress: inProgress, ac };
  }, [stageLessons]);

  // Distinct weeks in active stage
  const stageWeeks = useMemo(() => {
    const set = new Set<number>();
    stageLessons.forEach(l => {
      if (l.week) set.add(l.week);
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [stageLessons]);

  // Filtered lessons
  const filteredLessons = useMemo(() => {
    return stageLessons.filter(l => {
      const matchWeek = filterWeek === 'all' || l.week === filterWeek;
      const matchPriority = filterPriority === 'all' || l.priority === filterPriority;
      const matchStatus = filterStatus === 'all' || getLessonStatus(l) === filterStatus;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch = !q ||
        l.title.toLowerCase().includes(q) ||
        l.id.toLowerCase().includes(q) ||
        (l.exercises || []).some(e => e.code.toLowerCase().includes(q) || e.title.toLowerCase().includes(q)) ||
        (l.newSkills || []).some(s => s.toLowerCase().includes(q));
      return matchWeek && matchPriority && matchStatus && matchSearch;
    });
  }, [stageLessons, filterWeek, filterPriority, filterStatus, searchQuery]);

  // Auto-scroll smoothly ONCE on initial load to the currently active / nextUp lesson
  // (Skip auto-scrolling on very first visit when the Overview Video welcome banner is showing at top)
  useEffect(() => {
    if (hasAutoScrolledRef.current || loading || viewMode !== 'curriculum') return;
    if (hasOverviewVideo && !hasSeenOverviewVideo) {
      hasAutoScrolledRef.current = true;
      return;
    }
    const nextUpId = progressData?.recommendations?.nextUp?.lessonId;
    if (!nextUpId) return;
    const targetEl = lessonRefs.current[nextUpId];
    if (targetEl) {
      hasAutoScrolledRef.current = true;
      const prefersReduced = typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      requestAnimationFrame(() => {
        targetEl.scrollIntoView({
          behavior: prefersReduced ? 'auto' : 'smooth',
          block: 'center'
        });
      });
    }
  }, [loading, viewMode, progressData, filteredLessons, hasOverviewVideo, hasSeenOverviewVideo]);

  // Handle starting a practice exercise
  const handleStartExercise = async (exercise: { code: string; title?: string }) => {
    const targetCode = (exercise.code || '').trim();
    let fullProb = problems.find(p =>
      (p.code || '').trim().toLowerCase() === targetCode.toLowerCase() ||
      p.id.toLowerCase() === targetCode.toLowerCase()
    );

    if (!fullProb) {
      try {
        const res = await apiFetch(`${serverUrl}/api/problems/${encodeURIComponent(targetCode)}`);
        if (res.ok) {
          fullProb = await res.json();
          setProblems(prev => [...prev, fullProb!]);
        }
      } catch (e) {
        console.error('Error fetching problem details:', e);
      }
    }

    if (fullProb && onSelectProblem) {
      if (activeModalLesson) setActiveModalLesson(null);
      try {
        sessionStorage.setItem('schooljudge_problem_source', '/roadmap');
      } catch {}
      onSelectProblem(fullProb, '/roadmap');
    } else {
      alert(`Bài tập [${exercise.code}] hiện chưa có sẵn trong danh mục đề bài.`);
    }
  };

  // GSAP 3D Staggered RPG Skill Tree Entrance (transform + autoAlpha only, zero layout thrash)
  useGSAP(
    () => {
      if (hasAnimatedTreeRef.current || loading || viewMode !== 'curriculum') return;
      if (!progressData?.stages?.length) return;
      if (
        ui3dLevel === 'off' ||
        isReducedMotionActive() ||
        document.documentElement.getAttribute('data-exam-focus') === 'true'
      ) {
        hasAnimatedTreeRef.current = true;
        return;
      }
      hasAnimatedTreeRef.current = true;
      gsap.from('.roadmap-stage-node', {
        autoAlpha: 0,
        y: 16,
        scale: 0.94,
        rotateX: 10,
        duration: 0.42,
        stagger: 0.05,
        ease: 'power3.out',
        clearProps: 'transform,opacity,visibility'
      });
      gsap.from('.roadmap-conduit-wrap', {
        autoAlpha: 0,
        scaleX: 0.2,
        duration: 0.34,
        stagger: 0.05,
        delay: 0.08,
        ease: 'power2.out',
        clearProps: 'transform,opacity,visibility'
      });
    },
    {
      scope: roadmapScopeRef,
      dependencies: [loading, viewMode, ui3dLevel, progressData?.stages?.length]
    }
  );

  // Mark lesson as read/understood (+ Emerald Unlock Shockwave 3D celebration!)
  const handleToggleLessonRead = async (lesson: RoadmapLesson) => {
    try {
      setMarkingRead(true);
      const nextReadStatus = !lesson.isReadMarked;
      const res = await apiFetch(`${serverUrl}/api/roadmap/lessons/${lesson.id}/read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isRead: nextReadStatus, userId: user?.id })
      });

      if (res.ok) {
        const stageUnlocked = await fetchAllData(true);
        if (nextReadStatus && !stageUnlocked) {
          triggerCelebration3D({
            title: 'Đã Tiếp Thu Bài Lý Thuyết',
            subtitle: stripSlopText(lesson.title),
            eventType: 'theory',
            overrideConfig: {
              effect: 'warpPortal3d',
              colorMode: 'custom',
              primaryColor: '#10b981',
              glowColor: '#34d399',
              intensity: 'light',
              icon: 'star',
              label: 'HOÀN THÀNH'
            }
          });
        }
      }
    } catch (e) {
      console.error('Error toggling read status:', e);
    } finally {
      setMarkingRead(false);
    }
  };

  // Interactive Sandbox Run inside Theory Modal (`POST /api/custom-run`)
  const handleRunExampleCode = async () => {
    if (!runnerCode.trim()) return;
    try {
      setRunnerLoading(true);
      setRunnerResult(null);
      const res = await apiFetch(`${serverUrl}/api/custom-run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: runnerCode,
          input: runnerInput,
          timeLimit: 2000,
          memoryLimit: 256
        })
      });
      const rawText = await res.text();
      let data: Record<string, any> = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = { error: rawText.slice(0, 400) };
        }
      }
      if (!res.ok) {
        setRunnerResult({
          status: res.status === 429 ? 'LIMIT' : 'ERR',
          time: 0,
          stdout: '',
          stderr: data.error || `Không thể chạy thử mã nguồn (HTTP ${res.status}).`
        });
      } else {
        setRunnerResult({
          status: data.status || 'OK',
          time: typeof data.time === 'number' ? data.time : 0,
          memory: typeof data.memory === 'number' ? data.memory : undefined,
          stdout: data.stdout ?? data.output ?? '',
          stderr: data.stderr ?? data.message ?? ''
        });
      }
    } catch (err: any) {
      setRunnerResult({
        status: 'ERR',
        time: 0,
        stdout: '',
        stderr: err?.message || 'Lỗi kết nối máy chủ chấm bài.'
      });
    } finally {
      setRunnerLoading(false);
    }
  };

  // Jump to a specific lesson (used by Hero CTA & prerequisite chips)
  const handleJumpToLesson = (lessonId: string, openModal = false) => {
    const targetLesson = lessonById.get(lessonId);
    if (!targetLesson) return;
    setViewMode('curriculum');
    setSelectedStageId(targetLesson.stageId);
    setFilterWeek('all');
    setFilterPriority('all');
    setFilterStatus('all');
    setSearchQuery('');
    if (openModal) {
      setActiveModalLesson(targetLesson);
    }
    setTimeout(() => {
      const el = lessonRefs.current[lessonId];
      if (el) {
        const prefersReduced = typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        el.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });
      }
    }, 60);
  };

  // Helper check if topic has Anti-Rote enabled
  const isTopicAntiRote = (tId: string) => {
    if (!tId) return false;
    if (antiRoteConfig?.topic_anti_rote_enabled?.[tId] !== undefined) {
      return !!antiRoteConfig.topic_anti_rote_enabled[tId];
    }
    const defaultEnabled = [
      'topic-1', 'topic-2', 'topic-3', 'topic-4', 'topic-5',
      'topic-6', 'topic-7', 'topic-8', 'topic-9', 'topic-10', 'topic-11'
    ];
    return defaultEnabled.includes(tId);
  };

  // Rank title and color helper
  const rankInfo = useMemo(() => {
    const percent = progressData?.summary?.overallProgressPercent || 0;
    if (percent >= 90) return { title: 'Bậc Thầy Olympic (Grandmaster)', color: 'var(--accent-amber)' };
    if (percent >= 60) return { title: 'Cao Thủ Thuật Toán (Expert)', color: 'var(--accent-purple)' };
    if (percent >= 30) return { title: 'Chiến Binh Code (Warrior)', color: 'var(--accent-cyan)' };
    if (percent > 0) return { title: 'Tập Sự C++ (Apprentice)', color: 'var(--accent-emerald)' };
    return { title: 'Người Mới Bắt Đầu', color: 'var(--text-secondary)' };
  }, [progressData]);

  // Copy code helper
  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // Next Up & current student week comparison against Class Pacing
  const nextUp = progressData?.recommendations?.nextUp || null;
  const studentEffectiveWeek = nextUp?.week || (progressData?.summary?.overallProgressPercent === 100 ? 26 : 1);
  const isBehindClassTarget = Boolean(
    studentClassPacing &&
    studentClassPacing.targetWeek > studentEffectiveWeek &&
    (progressData?.summary?.overallProgressPercent || 0) < 100
  );

  // Merge Anti-Rote due reviews (todayReviews + roadmap spacedReviewQueue fallback)
  const mergedDueReviews = useMemo(() => {
    const items: Array<{
      key: string;
      code: string;
      title: string;
      badge: string;
      reason?: string;
    }> = [];
    const seenCodes = new Set<string>();

    (todayReviews || []).forEach((rev: any) => {
      const code = String(rev.problemCode || rev.problemId || '').trim();
      if (!code || seenCodes.has(code.toUpperCase())) return;
      seenCodes.add(code.toUpperCase());
      items.push({
        key: `ar-${rev.id || code}`,
        code,
        title: rev.problemTitle || `Bài ôn tập ${code}`,
        badge: `Ôn Mốc +${rev.intervalDay || 1} Ngày`,
        reason: 'Spaced Repetition (Anti-Rote)'
      });
    });

    (progressData?.recommendations?.spacedReview || []).slice(0, 3).forEach(sr => {
      const code = sr.problemIds?.[0] || '';
      if (!code || seenCodes.has(code.toUpperCase())) return;
      seenCodes.add(code.toUpperCase());
      items.push({
        key: `sr-${sr.id}`,
        code,
        title: sr.reviewLessonTitle || sr.skillTitle,
        badge: `Ôn ${sr.intervalTag}`,
        reason: sr.dueReason
      });
    });

    return items;
  }, [todayReviews, progressData?.recommendations?.spacedReview]);

  // Check if sampleOutput matches sandbox stdout (normalize per-line trailing spaces like real judge)
  const runnerMatchesSample = useMemo(() => {
    if (!runnerResult || !activeModalLesson?.workedExample?.sampleOutput) return false;
    const normalizeOutput = (raw: string) =>
      raw
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map(line => line.trimEnd())
        .join('\n')
        .trim();
    const expected = normalizeOutput(activeModalLesson.workedExample.sampleOutput);
    const actual = normalizeOutput(runnerResult.stdout || '');
    return expected.length > 0 && actual === expected && (runnerResult.status === 'AC' || runnerResult.status === 'OK');
  }, [runnerResult, activeModalLesson]);

  return (
    <div ref={roadmapScopeRef} style={{ flex: 1, padding: '24px 32px', overflowY: 'auto' }}>
      {/* RPG 3D Energy Conduit Skill Tree + better-motion/better-ui styles (respecting data-ui-3d, exam-focus & prefers-reduced-motion) */}
      <style>{`
        .roadmap-stage-node {
          position: relative;
          overflow: visible;
          transition: transform 0.22s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.22s ease, border-color 0.2s ease;
          -webkit-tap-highlight-color: transparent;
        }
        .roadmap-stage-node:not(:disabled):active {
          transform: scale(0.96);
          transition: transform 150ms ease-out;
        }
        .roadmap-stage-node.is-active-stage {
          box-shadow: 0 0 0 1px rgba(16, 185, 129, 0.35), 0 10px 28px rgba(6, 182, 212, 0.26);
        }
        .roadmap-stage-orbital-ring {
          position: absolute;
          inset: -4px;
          border-radius: calc(var(--radius-md) + 4px);
          pointer-events: none;
          border: 1.5px solid transparent;
          background: linear-gradient(125deg, rgba(16, 185, 129, 0.72), rgba(6, 182, 212, 0.78), rgba(99, 102, 241, 0.45)) border-box;
          -webkit-mask: linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0);
          -webkit-mask-composite: xor;
          mask-composite: exclude;
          opacity: 0.9;
          animation: roadmap-orbital-pulse 2.6s ease-in-out infinite;
        }
        @keyframes roadmap-orbital-pulse {
          0%, 100% { opacity: 0.6; filter: drop-shadow(0 0 6px rgba(6, 182, 212, 0.45)); }
          50% { opacity: 1; filter: drop-shadow(0 0 14px rgba(16, 185, 129, 0.72)); }
        }
        /* Animated Glowing RPG Energy Conduits connecting the 9 stages */
        .roadmap-conduit-wrap {
          flex: 0 0 38px;
          height: 22px;
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          transform-origin: left center;
        }
        .roadmap-conduit-rail {
          position: relative;
          width: 100%;
          height: 5px;
          border-radius: 999px;
          overflow: hidden;
        }
        .roadmap-conduit-wrap[data-conduit-state="completed"] .roadmap-conduit-rail {
          background: linear-gradient(90deg, #10b981 0%, #34d399 55%, #06b6d4 100%);
          box-shadow: 0 0 12px rgba(16, 185, 129, 0.65), 0 0 4px rgba(52, 211, 153, 0.85);
        }
        .roadmap-conduit-wrap[data-conduit-state="active"] .roadmap-conduit-rail {
          background: linear-gradient(90deg, #10b981 0%, #06b6d4 65%, rgba(6, 182, 212, 0.25) 100%);
          box-shadow: 0 0 12px rgba(6, 182, 212, 0.58);
        }
        .roadmap-conduit-wrap[data-conduit-state="locked"] .roadmap-conduit-rail {
          height: 3px;
          background: repeating-linear-gradient(
            90deg,
            var(--border-medium) 0px,
            var(--border-medium) 5px,
            transparent 5px,
            transparent 10px
          );
          opacity: 0.72;
        }
        .roadmap-conduit-pulse {
          position: absolute;
          top: 0;
          bottom: 0;
          width: 16px;
          border-radius: 999px;
          background: linear-gradient(90deg, transparent 0%, #ffffff 55%, transparent 100%);
          animation: roadmap-energy-flow 1.45s linear infinite;
          pointer-events: none;
        }
        @keyframes roadmap-energy-flow {
          0% { transform: translateX(-18px); opacity: 0.25; }
          45% { opacity: 1; }
          100% { transform: translateX(42px); opacity: 0.2; }
        }
        .roadmap-conduit-node {
          position: absolute;
          width: 8px;
          height: 8px;
          border-radius: 50%;
          pointer-events: none;
        }
        .roadmap-conduit-wrap[data-conduit-state="completed"] .roadmap-conduit-node {
          background: #34d399;
          box-shadow: 0 0 10px #10b981, 0 0 4px #ffffff;
        }
        .roadmap-conduit-wrap[data-conduit-state="active"] .roadmap-conduit-node {
          background: #22d3ee;
          box-shadow: 0 0 10px #06b6d4, 0 0 4px #ffffff;
        }
        .roadmap-conduit-wrap[data-conduit-state="locked"] .roadmap-conduit-node {
          width: 5px;
          height: 5px;
          background: var(--border-medium);
        }
        /* Sheen Sweep on Hero CTA "Học Tiếp Ngay" + 0.96 Press Scale */
        .roadmap-hero-cta {
          position: relative;
          overflow: hidden;
          transition: transform 150ms ease-out, box-shadow 180ms ease;
          -webkit-tap-highlight-color: transparent;
        }
        .roadmap-hero-cta:not(:disabled):active {
          transform: scale(0.96);
        }
        .roadmap-hero-cta::after {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(110deg, transparent 26%, rgba(255, 255, 255, 0.38) 48%, transparent 70%);
          transform: translateX(-120%);
          animation: roadmap-cta-sheen 2.8s ease-in-out infinite;
          pointer-events: none;
        }
        @keyframes roadmap-cta-sheen {
          0% { transform: translateX(-120%); }
          48%, 100% { transform: translateX(130%); }
        }
        @media (hover: hover) {
          :root:not([data-ui-3d="off"]):not([data-exam-focus="true"]) .roadmap-stage-node:hover {
            transform: translateY(-4px) perspective(640px) rotateX(3deg);
            box-shadow: var(--shadow-md);
          }
          .roadmap-hero-cta:not(:disabled):hover {
            transform: translateY(-1px);
            box-shadow: 0 8px 22px rgba(6, 182, 212, 0.34);
          }
        }
        :root[data-ui-3d="off"] .roadmap-conduit-pulse,
        :root[data-reduced-motion="true"] .roadmap-conduit-pulse,
        :root[data-exam-focus="true"] .roadmap-conduit-pulse,
        :root[data-ui-3d="off"] .roadmap-hero-cta::after,
        :root[data-reduced-motion="true"] .roadmap-hero-cta::after,
        :root[data-exam-focus="true"] .roadmap-hero-cta::after {
          display: none !important;
        }
        :root[data-ui-3d="off"] .roadmap-stage-orbital-ring,
        :root[data-reduced-motion="true"] .roadmap-stage-orbital-ring,
        :root[data-exam-focus="true"] .roadmap-stage-orbital-ring {
          animation: none !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .roadmap-conduit-pulse,
          .roadmap-hero-cta::after {
            display: none !important;
          }
          .roadmap-stage-orbital-ring,
          .roadmap-stage-node,
          .roadmap-stage-node:hover {
            animation: none !important;
            transform: none !important;
            transition: border-color 0.15s ease !important;
          }
        }
      `}</style>

      {/* ── Top Header Bar ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--primary-subtle)',
              border: '1px solid var(--border-medium)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-cyan)'
            }}>
              <Compass size={22} />
            </div>
            <h2 style={{ fontSize: '1.4rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
              Lộ Trình Thuật Toán & Lập Trình Thi Đấu C++17
            </h2>
          </div>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', margin: '4px 0 0 48px' }}>
            Chương trình huấn luyện 26 tuần (6 tháng) từ con số 0 đến Học sinh giỏi / Tin học trẻ / Olympic Tin học
          </p>
        </div>

        {/* Right Actions: Overview Video Trigger + View Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {hasOverviewVideo && (
            <button
              type="button"
              data-testid="btn-roadmap-overview-video"
              onClick={handleOpenOverviewVideo}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '7px 14px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid var(--primary)',
                background: 'var(--primary-subtle)',
                color: 'var(--primary)',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'transform 0.15s ease, filter 0.15s ease',
              }}
              title="Xem video giới thiệu tổng quan toàn bộ Lộ trình Thuật toán C++17"
            >
              <Play size={14} fill="currentColor" />
              <span>Video Tổng Quan</span>
              {!hasSeenOverviewVideo && (
                <span
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 600,
                    padding: '1px 6px',
                    borderRadius: '999px',
                    background: 'var(--primary)',
                    color: '#fff',
                  }}
                >
                  Mới
                </span>
              )}
            </button>
          )}

          {/* View Switcher: 9 Stages vs Legacy Topics */}
          <div style={{ display: 'flex', background: 'var(--bg-surface-elevated)', padding: '3px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
            <button
              onClick={() => setViewMode('curriculum')}
              style={{
                padding: '6px 14px',
                fontSize: '0.82rem',
                fontWeight: 600,
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                background: viewMode === 'curriculum' ? 'var(--primary)' : 'transparent',
                color: viewMode === 'curriculum' ? '#fff' : 'var(--text-secondary)',
                transition: 'background-color 120ms ease-out, border-color 120ms ease-out, color 120ms ease-out, opacity 120ms ease-out'
              }}
            >
              Lộ Trình 9 Giai Đoạn
            </button>
            <button
              onClick={() => setViewMode('topics')}
              style={{
                padding: '6px 14px',
                fontSize: '0.82rem',
                fontWeight: 600,
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                background: viewMode === 'topics' ? 'var(--primary)' : 'transparent',
                color: viewMode === 'topics' ? '#fff' : 'var(--text-secondary)',
                transition: 'background-color 120ms ease-out, border-color 120ms ease-out, color 120ms ease-out, opacity 120ms ease-out'
              }}
            >
              Chủ Đề Tự Do
            </button>
          </div>
        </div>
      </div>

      {/* ── First-Visit Overview Video Callout Banner ── */}
      {hasOverviewVideo && !hasSeenOverviewVideo && (
        <div
          data-testid="roadmap-overview-video-banner"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            padding: '12px 16px',
            marginBottom: '16px',
            borderRadius: 'var(--radius-lg)',
            background: 'var(--primary-subtle)',
            border: '1.5px solid var(--primary)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: '1 1 360px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'var(--primary)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Play size={16} fill="#fff" />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-main)' }}>
                Mới bắt đầu Lộ trình C++17? Hãy xem Video Tổng Quan trước!
              </div>
              <div style={{ fontSize: '0.79rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                Hiểu rõ bản đồ 9 Giai đoạn, cách liên kết giữa các dạng bài & cách luyện hiệu quả để đạt AC nhanh trên ChauCaoJudge.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleOpenOverviewVideo}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}
            >
              <Play size={13} fill="currentColor" /> Xem Video Ngay
            </button>
            <button
              type="button"
              onClick={handleDismissOverviewBanner}
              aria-label="Ẩn thông báo video tổng quan"
              title="Ẩn gợi ý này (vẫn có thể xem lại ở nút Video Tổng Quan phía trên)"
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '6px',
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-muted)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* ── HERO CARD: NHIỆM VỤ HÔM NAY (Next Up + Anti-Rote Due Reviews + Class Pacing + KPI) ── */}
      <div
        className="glass-panel"
        data-testid="roadmap-hero-today"
        style={{
          padding: isHeroCollapsed ? '10px 18px' : '16px 20px',
          marginBottom: '14px',
          background: 'var(--bg-surface)',
          border: '1.5px solid var(--border-medium)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-sm)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: isHeroCollapsed ? 0 : '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--accent-cyan)' }}>
              Nhiệm vụ hôm nay
            </span>
            {isHeroCollapsed && (
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Tiến độ: <strong>{progressData?.summary?.completedLessonsCount || 0}/{progressData?.summary?.totalLessons || 0}</strong> bài ({progressData?.summary?.overallProgressPercent || 0}%)
              </span>
            )}
          </div>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => setIsHeroCollapsed((prev) => !prev)}
            style={{ fontSize: '0.74rem', padding: '2px 10px', whiteSpace: 'nowrap' }}
          >
            {isHeroCollapsed ? 'Mở rộng' : 'Thu gọn'}
          </button>
        </div>

        {!isHeroCollapsed && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(260px, 0.9fr)', gap: '16px', alignItems: 'stretch' }}>
          {/* Left: Nhiệm vụ hôm nay (Next Up + Class Pacing + Anti-Rote Spaced Reviews) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.74rem',
                fontWeight: 600,
                textTransform: 'none',
                letterSpacing: '0em',
                padding: '4px 10px',
                borderRadius: '999px',
                background: 'var(--primary-subtle)',
                color: 'var(--accent-cyan)',
                border: '1px solid var(--border-medium)'
              }}>
                <Flame size={14} /> Nhiệm vụ hôm nay
              </span>

              {studentClassPacing && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: isBehindClassTarget ? 'var(--status-tle-bg)' : 'var(--status-ac-bg)',
                    color: isBehindClassTarget ? 'var(--status-tle-text)' : 'var(--status-ac-text)',
                    border: `1px solid ${isBehindClassTarget ? 'var(--status-tle-border)' : 'var(--status-ac-border)'}`
                  }}
                  title={studentClassPacing.note || 'Mục tiêu tuần do giáo viên ghim cho lớp'}
                >
                  <Pin size={12} />
                  Mục tiêu lớp: Tuần {studentClassPacing.targetWeek}
                  {isBehindClassTarget ? ` (Cần tăng tốc!)` : ' (Đúng tiến độ ✓)'}
                </span>
              )}
            </div>

            {studentClassPacing?.note && (
              <div style={{
                fontSize: '0.78rem',
                color: 'var(--text-secondary)',
                background: 'var(--bg-surface-elevated)',
                borderLeft: '3px solid var(--accent-cyan)',
                padding: '6px 10px',
                borderRadius: '0 6px 6px 0'
              }}>
                <strong style={{ color: 'var(--text-main)' }}>Lời nhắn giáo viên:</strong> {studentClassPacing.note}
              </div>
            )}

            {/* Next Up Lesson CTA Box */}
            {nextUp ? (
              <div style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-medium)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '14px',
                flexWrap: 'wrap'
              }}>
                <div style={{ flex: 1, minWidth: '200px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="badge diff-tag-medium" style={{ fontSize: '0.68rem' }}>
                      Tuần {nextUp.week || 1}
                    </span>
                    <span className="badge diff-tag-easy" style={{ fontSize: '0.68rem' }}>
                      ~{nextUp.estimatedMinutes} phút
                    </span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {nextUp.reason}
                    </span>
                  </div>
                  <div style={{ fontSize: '1.02rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '4px' }}>
                    {nextUp.title}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-primary roadmap-hero-cta"
                    data-testid="roadmap-hero-cta"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600, padding: '8px 16px', fontSize: '0.84rem' }}
                    onClick={() => handleJumpToLesson(nextUp.lessonId, true)}
                  >
                    <Sparkles size={15} /> Học Tiếp Ngay <ArrowRight size={15} />
                  </button>
                  {nextUp.problemIds && nextUp.problemIds.length > 0 && (
                    <button
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '0.78rem', fontWeight: 600, fontFamily: 'var(--font-mono)' }}
                      onClick={() => handleStartExercise({ code: nextUp.problemIds[0], title: nextUp.title })}
                    >
                      Code {nextUp.problemIds[0]}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div style={{
                padding: '14px 16px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--status-ac-bg)',
                border: '1px solid var(--status-ac-border)',
                color: 'var(--status-ac-text)',
                fontWeight: 600,
                fontSize: '0.88rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <Trophy size={18} />
                {loading ? 'Đang đồng bộ nhiệm vụ lộ trình...' : 'Bạn đã hoàn thành toàn bộ bài học cốt lõi trong lộ trình!'}
              </div>
            )}

            {/* Anti-Rote Spaced Repetition Due Reviews */}
            <div style={{
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              background: mergedDueReviews.length > 0 ? 'var(--status-tle-bg)' : 'var(--bg-app)',
              border: `1px solid ${mergedDueReviews.length > 0 ? 'var(--status-tle-border)' : 'var(--border-subtle)'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Clock size={16} color={mergedDueReviews.length > 0 ? 'var(--status-tle-text)' : 'var(--status-ac-text)'} />
                {mergedDueReviews.length > 0 ? (
                  <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--status-tle-text)' }}>
                    Ôn tập ngắt quãng (Anti-Rote): {mergedDueReviews.length} bài đến hạn hôm nay
                  </span>
                ) : (
                  <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                    ✓ Không có bài ôn tập ngắt quãng (Anti-Rote) quá hạn hôm nay
                  </span>
                )}
              </div>

              {mergedDueReviews.length > 0 && (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {mergedDueReviews.map(rev => (
                    <button
                      key={rev.key}
                      className="btn btn-primary btn-sm"
                      style={{
                        background: 'var(--accent-amber)',
                        color: '#111827',
                        borderColor: 'transparent',
                        fontSize: '0.75rem',
                        padding: '4px 10px',
                        fontWeight: 600
                      }}
                      title={rev.reason || rev.title}
                      onClick={() => handleStartExercise({ code: rev.code, title: rev.title })}
                    >
                      {rev.badge}: [{rev.code}]
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Overall Progress KPI Card */}
          <div style={{
            padding: '16px 18px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '10px'
          }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'none', letterSpacing: '0em' }}>
                Tiến Độ Chinh Phục Lộ Trình
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '10px', marginTop: '6px' }}>
                <span style={{ fontSize: '1.9rem', fontWeight: 600, color: 'var(--text-main)', letterSpacing: '0em' }}>
                  {progressData?.summary?.completedLessonsCount || 0}
                  <span style={{ fontSize: '0.96rem', color: 'var(--text-muted)', fontWeight: 600 }}> / {progressData?.summary?.totalLessons || 0} Bài</span>
                </span>
                <span style={{ fontSize: '1.1rem', fontWeight: 600, color: 'var(--accent-emerald)' }}>
                  ({progressData?.summary?.overallProgressPercent || 0}%)
                </span>
              </div>

              <div style={{ width: '100%', height: '9px', background: 'var(--bg-app)', border: '1px solid var(--border-subtle)', borderRadius: '999px', overflow: 'hidden', marginTop: '8px' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${progressData?.summary?.overallProgressPercent || 0}%`,
                    background: 'var(--ccj-secondary, var(--accent-cyan))',
                    borderRadius: '999px',
                    transition: 'width 0.5s cubic-bezier(0.4, 0, 0.2, 1)'
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', fontSize: '0.78rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Award size={14} style={{ color: rankInfo.color }} /> Danh hiệu
                </span>
                <strong style={{ color: rankInfo.color }}>{rankInfo.title}</strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Zap size={14} color="var(--accent-amber)" /> Kỹ năng làm chủ
                </span>
                <strong style={{ color: 'var(--accent-amber)' }}>
                  {progressData?.summary?.masteredSkillsCount || 0} / {progressData?.summary?.totalSkillsCount || 0}
                </strong>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <Trophy size={14} color="var(--accent-cyan)" /> Giai đoạn vượt Checkpoint
                </span>
                <strong style={{ color: 'var(--accent-cyan)' }}>
                  {progressData?.summary?.passedStagesCount || 0} / {progressData?.summary?.totalStages || 9}
                </strong>
              </div>
            </div>
          </div>
        </div>
        )}
      </div>

      {/* ── CURRICULUM VIEW (9-STAGE VISUAL JOURNEY MAP) ── */}
      {viewMode === 'curriculum' ? (
        <div>
          {/* Interactive Connected 9-Stage Journey Map */}
          <div
            data-testid="roadmap-journey-map"
            style={{
              display: 'flex',
              alignItems: 'center',
              overflowX: 'auto',
              padding: '10px 4px 14px 4px',
              marginBottom: '18px'
            }}
          >
            {(progressData?.stages || []).map((stg, idx, arr) => {
              const isSelected = stg.id === selectedStageId;
              const isPassed = Boolean(stg.isPassed || stg.isCheckpointPassed);
              const isCurrent = progressData?.summary?.currentStageId === stg.id;
              const nextStg = idx < arr.length - 1 ? arr[idx + 1] : null;
              const nextIsPassed = Boolean(nextStg && (nextStg.isPassed || nextStg.isCheckpointPassed));
              const nextIsCurrent = Boolean(nextStg && progressData?.summary?.currentStageId === nextStg.id);
              const conduitState: 'completed' | 'active' | 'locked' =
                isPassed && nextIsPassed
                  ? 'completed'
                  : isPassed || isCurrent || nextIsCurrent
                  ? 'active'
                  : 'locked';
              const pct = stg.lessonCompletionPercent || 0;

              return (
                <React.Fragment key={stg.id}>
                  <button
                    type="button"
                    className={`roadmap-stage-node ${isCurrent ? 'is-active-stage' : ''}`}
                    data-stage-state={isPassed ? 'completed' : isCurrent ? 'active' : 'locked'}
                    onClick={() => {
                      setSelectedStageId(stg.id);
                      setFilterWeek('all');
                    }}
                    style={{
                      flex: '0 0 auto',
                      width: '182px',
                      padding: '12px 13px',
                      borderRadius: 'var(--radius-md)',
                      border: isSelected
                        ? '2px solid var(--accent-cyan)'
                        : isCurrent
                        ? '1.5px solid var(--accent-emerald)'
                        : isPassed
                        ? '1.5px solid var(--status-ac-border)'
                        : '1px solid var(--border-subtle)',
                      background: isSelected
                        ? 'var(--primary-subtle)'
                        : 'var(--bg-surface)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}
                  >
                    {isCurrent && <span className="roadmap-stage-orbital-ring" aria-hidden="true" />}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <CheckpointTrophy3D
                        unlocked={isPassed}
                        stageIndex={stg.order || idx + 1}
                        label={stg.title}
                        size="sm"
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: '0.68rem', fontWeight: 600, color: isSelected ? 'var(--accent-cyan)' : 'var(--text-muted)', textTransform: 'none' }}>
                          Giai đoạn {stg.order || idx + 1}
                        </div>
                        <div style={{ fontSize: '0.7rem', fontWeight: 600, color: isPassed ? 'var(--status-ac-text)' : isCurrent ? 'var(--accent-cyan)' : 'var(--text-muted)' }}>
                          {isPassed ? '✓ Đạt Checkpoint' : isCurrent ? '● Đang học' : `${pct}%`}
                        </div>
                      </div>
                    </div>

                    <div style={{
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      color: isSelected ? 'var(--text-main)' : 'var(--text-secondary)',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}>
                      {stg.title.replace(/^Stage \d+:\s*/i, '')}
                    </div>

                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: '4px' }}>
                        <span>{stg.weekRange}</span>
                        <span>{stg.completedLessonsCount || 0}/{stg.totalLessonsCount || 0}</span>
                      </div>
                      <div style={{ width: '100%', height: '5px', background: 'var(--bg-surface-elevated)', borderRadius: '999px', overflow: 'hidden' }}>
                        <div style={{
                          height: '100%',
                          width: `${pct}%`,
                          background: isPassed ? 'var(--accent-emerald)' : 'var(--accent-cyan)',
                          borderRadius: '999px'
                        }} />
                      </div>
                    </div>
                  </button>

                  {/* RPG 3D Energy Conduit Line connecting stages */}
                  {idx < arr.length - 1 && (
                    <div
                      className="roadmap-conduit-wrap"
                      data-testid="roadmap-energy-conduit"
                      data-conduit-state={conduitState}
                      aria-hidden="true"
                    >
                      <div className="roadmap-conduit-rail">
                        {conduitState !== 'locked' && (
                          <span
                            className="roadmap-conduit-pulse"
                            style={{ animationDelay: `${(idx % 3) * 0.25}s` }}
                          />
                        )}
                      </div>
                      <span className="roadmap-conduit-node" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* Active Stage Details Banner with 3D Checkpoint Trophy */}
          {activeStage && (
            <div
              className="glass-panel"
              style={{
                borderRadius: 'var(--radius-lg)',
                border: '1px solid var(--border-medium)',
                padding: '18px 22px',
                marginBottom: '18px',
                background: 'var(--bg-surface)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, minWidth: '280px' }}>
                  <CheckpointTrophy3D
                    unlocked={Boolean(activeStage.isPassed || activeStage.isCheckpointPassed)}
                    stageIndex={activeStage.order || activeStageIndex + 1}
                    label={activeStage.title}
                    size="md"
                  />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                      <h3 style={{ fontSize: '1.2rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                        {activeStage.title}
                      </h3>
                      <span className="badge diff-tag-medium" style={{ fontSize: '0.72rem' }}>
                        {activeStage.monthRange} • {activeStage.weekRange}
                      </span>
                      {(activeStage.isPassed || activeStage.isCheckpointPassed) && (
                        <span className="badge diff-tag-easy" style={{ fontSize: '0.72rem' }}>
                          ✓ Đã Vượt Qua Checkpoint
                        </span>
                      )}
                    </div>
                    <div style={{ marginTop: '6px', fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      <strong style={{ color: 'var(--text-main)' }}>Mục tiêu:</strong> {activeStage.goal}
                    </div>
                    <div style={{ marginTop: '3px', fontSize: '0.82rem', color: 'var(--accent-cyan)', lineHeight: 1.5 }}>
                      <strong>Chuẩn đầu ra:</strong> {activeStage.skillGained || activeStage.skillGainedAtEnd}
                    </div>
                  </div>
                </div>

                <div style={{ textAlign: 'right', minWidth: '130px' }}>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Tiến độ giai đoạn</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 600, color: activeStage.isPassed ? 'var(--accent-emerald)' : 'var(--accent-cyan)' }}>
                    {activeStage.completedLessonsCount || 0} / {activeStage.totalLessonsCount || stageLessons.length} Bài
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                    Hoàn thành: {activeStage.lessonCompletionPercent || 0}%
                  </div>
                </div>
              </div>

              {/* Stage & Week Instructional Videos Strip */}
              {(() => {
                const stgVideos = stageVideosByStageId.get(activeStage.id) || [];
                const weeksToShow = filterWeek === 'all' ? stageWeeks : [filterWeek];
                const wkVideos: { week: number; video: RoadmapVideoItem }[] = [];
                for (const w of weeksToShow) {
                  const list = weekVideosByWeek.get(w) || [];
                  for (const v of list) {
                    wkVideos.push({ week: w, video: v });
                  }
                }
                if (stgVideos.length === 0 && wkVideos.length === 0) return null;
                return (
                  <div
                    data-testid="student-stage-videos-strip"
                    style={{
                      marginTop: '14px',
                      paddingTop: '12px',
                      borderTop: '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap'
                    }}
                  >
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        fontSize: '0.76rem',
                        fontWeight: 600,
                        color: 'var(--text-secondary)',
                        marginRight: '2px'
                      }}
                    >
                      <Film size={14} color="var(--primary)" />
                      Video hướng dẫn:
                    </span>
                    {stgVideos.map((vid) => (
                      <button
                        key={vid.id}
                        type="button"
                        data-testid={`btn-student-video-${vid.id}`}
                        onClick={() => handleOpenVideoItem(vid, `Giai đoạn ${activeStage.order}`)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '5px 11px',
                          borderRadius: '8px',
                          border: '1px solid rgba(16, 185, 129, 0.45)',
                          background: 'rgba(16, 185, 129, 0.1)',
                          color: 'var(--accent-emerald)',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                        title={vid.description || vid.title}
                      >
                        <Play size={12} fill="currentColor" />
                        <span>{vid.title}</span>
                      </button>
                    ))}
                    {wkVideos.map(({ week, video }) => (
                      <button
                        key={video.id}
                        type="button"
                        data-testid={`btn-student-video-${video.id}`}
                        onClick={() => handleOpenVideoItem(video, `Tuần ${week}`)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '5px 11px',
                          borderRadius: '8px',
                          border: '1px solid var(--primary)',
                          background: 'var(--primary-subtle)',
                          color: 'var(--primary)',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                        title={video.description || video.title}
                      >
                        <Play size={12} fill="currentColor" />
                        <span style={{ opacity: 0.85 }}>Tuần {week}:</span>
                        <span>{video.title}</span>
                      </button>
                    ))}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Filter & Search Bar (with Quick Status Filter Pills!) */}
          <div
            className="glass-card"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              padding: '12px 18px',
              marginBottom: '18px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ position: 'relative', width: '280px', maxWidth: '100%' }}>
                <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  className="input-field"
                  placeholder="Tìm bài học, mã bài tập, kỹ năng"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ width: '100%', paddingLeft: '34px', fontSize: '0.84rem' }}
                />
              </div>

              {/* Quick Status Filter Pills: Tất cả / Chưa làm / Đang dở / Đã AC */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }} data-testid="roadmap-status-filters">
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Trạng thái:</span>
                {([
                  { key: 'all', label: 'Tất cả', count: stageStatusCounts.all },
                  { key: 'todo', label: 'Chưa làm', count: stageStatusCounts.todo },
                  { key: 'in_progress', label: 'Đang dở', count: stageStatusCounts.in_progress },
                  { key: 'ac', label: 'Đã AC', count: stageStatusCounts.ac }
                ] as const).map(st => {
                  const active = filterStatus === st.key;
                  return (
                    <button
                      key={st.key}
                      type="button"
                      onClick={() => setFilterStatus(st.key)}
                      style={{
                        background: active ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                        color: active ? '#fff' : 'var(--text-secondary)',
                        border: `1px solid ${active ? 'var(--primary)' : 'var(--border-subtle)'}`,
                        borderRadius: '999px',
                        padding: '4px 11px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px'
                      }}
                    >
                      <span>{st.label}</span>
                      <span style={{
                        fontSize: '0.68rem',
                        padding: '0px 5px',
                        borderRadius: '999px',
                        background: active ? 'rgba(255,255,255,0.2)' : 'var(--bg-app)',
                        color: active ? '#fff' : 'var(--text-muted)'
                      }}>
                        {st.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
              {/* Week filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Tuần:</span>
                <button
                  type="button"
                  onClick={() => setFilterWeek('all')}
                  style={{
                    background: filterWeek === 'all' ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                    color: filterWeek === 'all' ? '#fff' : 'var(--text-secondary)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '6px',
                    padding: '3px 10px',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Tất cả
                </button>
                {stageWeeks.map(w => {
                  const isTargetWeek = studentClassPacing?.targetWeek === w;
                  const hasWeekVideo = (weekVideosByWeek.get(w)?.length || 0) > 0;
                  return (
                    <button
                      key={w}
                      type="button"
                      onClick={() => setFilterWeek(w)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        background: filterWeek === w ? 'var(--primary)' : isTargetWeek ? 'var(--primary-subtle)' : 'var(--bg-surface-elevated)',
                        color: filterWeek === w ? '#fff' : isTargetWeek ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                        border: `1px solid ${isTargetWeek ? 'var(--accent-cyan)' : hasWeekVideo && filterWeek !== w ? 'var(--primary)' : 'var(--border-subtle)'}`,
                        borderRadius: '6px',
                        padding: '3px 10px',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                      title={
                        isTargetWeek && hasWeekVideo
                          ? 'Tuần mục tiêu của lớp · Có video hướng dẫn'
                          : isTargetWeek
                            ? 'Tuần mục tiêu của lớp'
                            : hasWeekVideo
                              ? `Tuần ${w} có video hướng dẫn`
                              : undefined
                      }
                    >
                      <span>Tuần {w}{isTargetWeek ? ' ★' : ''}</span>
                      {hasWeekVideo && <Play size={9} fill="currentColor" />}
                    </button>
                  );
                })}
              </div>

              {/* Priority filter */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Độ ưu tiên:</span>
                {[
                  { key: 'all', label: 'Tất cả' },
                  { key: 'MUST', label: 'Bắt buộc' },
                  { key: 'NICE_TO_HAVE', label: 'Mở rộng' }
                ].map(p => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setFilterPriority(p.key as any)}
                    style={{
                      background: filterPriority === p.key ? 'var(--primary)' : 'var(--bg-surface-elevated)',
                      color: filterPriority === p.key ? '#fff' : 'var(--text-secondary)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      padding: '3px 10px',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Lessons List */}
          {loading && !progressData ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
              Đang tải giáo trình lộ trình...
            </div>
          ) : filteredLessons.length === 0 ? (
            <div className="glass-card" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', background: 'var(--bg-surface)' }}>
              Không có bài học nào phù hợp với bộ lọc hiện tại.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '30px' }}>
              {filteredLessons.map((lesson, idx) => {
                const status = getLessonStatus(lesson);
                const isPassed = status === 'ac';
                const isRead = Boolean(lesson.isReadMarked);
                const isNextUp = nextUp?.lessonId === lesson.id;
                const exercises = lesson.exercises || [];
                const prereqs = lesson.prerequisiteIds || [];

                return (
                  <div
                    key={lesson.id}
                    ref={(el) => { lessonRefs.current[lesson.id] = el; }}
                    className="glass-panel"
                    style={{
                      borderRadius: 'var(--radius-md)',
                      border: isNextUp
                        ? '1.5px solid var(--ccj-secondary, var(--accent-cyan))'
                        : isPassed
                        ? '1px solid var(--status-ac-border)'
                        : '1px solid var(--ccj-outline-variant, var(--border-subtle))',
                      padding: '16px 20px',
                      background: 'var(--ccj-surface-container, var(--bg-surface))',
                      boxShadow: 'none',
                      transition: 'background-color 120ms ease-out, border-color 120ms ease-out, color 120ms ease-out, opacity 120ms ease-out'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
                      {/* Left: lesson info */}
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', flex: 1, minWidth: '260px' }}>
                        <div style={{
                          width: '34px',
                          height: '34px',
                          borderRadius: '8px',
                          background: isPassed ? 'var(--status-ac-bg)' : status === 'in_progress' ? 'var(--status-tle-bg)' : 'var(--primary-subtle)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: isPassed ? 'var(--status-ac-text)' : status === 'in_progress' ? 'var(--status-tle-text)' : 'var(--accent-cyan)',
                          fontWeight: 600,
                          fontSize: '0.85rem',
                          flexShrink: 0
                        }}>
                          {isPassed ? <CheckCircle2 size={18} /> : (lesson.order || idx + 1)}
                        </div>

                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <h4 style={{ fontSize: '0.96rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                              {lesson.title}
                            </h4>
                            {isNextUp && (
                              <span style={{
                                fontSize: '0.68rem',
                                fontWeight: 600,
                                padding: '2px 7px',
                                borderRadius: '999px',
                                background: 'var(--primary)',
                                color: '#fff'
                              }}>
                                ĐANG HỌC
                              </span>
                            )}
                            <span className="badge diff-tag-medium" style={{ fontSize: '0.7rem' }}>
                              Tuần {lesson.week}
                            </span>
                            <span className={`badge ${lesson.priority === 'MUST' ? 'diff-tag-easy' : 'diff-tag-hard'}`} style={{ fontSize: '0.7rem' }}>
                              {lesson.priority === 'MUST' ? 'Bắt buộc' : 'Mở rộng'}
                            </span>
                            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                              <Clock size={12} /> {lesson.estimatedMinutes}p
                            </span>
                          </div>

                          {/* Prerequisite Skills / Lessons (`prerequisiteIds`) */}
                          {prereqs.length > 0 && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '7px', flexWrap: 'wrap' }}>
                              <span style={{ fontSize: '0.71rem', color: 'var(--text-muted)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <GitBranch size={12} /> Tiên quyết:
                              </span>
                              {prereqs.map(pid => {
                                const pLesson = lessonById.get(pid);
                                const pSkill = skillMasteryById.get(pid);
                                const isMet = Boolean(pLesson?.isCompleted || pSkill?.status === 'mastered');
                                const label = pLesson?.title || pSkill?.title || pid;

                                return (
                                  <button
                                    key={pid}
                                    type="button"
                                    onClick={() => pLesson && handleJumpToLesson(pLesson.id, false)}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      fontSize: '0.7rem',
                                      fontWeight: 600,
                                      padding: '2px 7px',
                                      borderRadius: '4px',
                                      cursor: pLesson ? 'pointer' : 'default',
                                      background: isMet ? 'var(--status-ac-bg)' : 'var(--status-tle-bg)',
                                      color: isMet ? 'var(--status-ac-text)' : 'var(--status-tle-text)',
                                      border: `1px solid ${isMet ? 'var(--status-ac-border)' : 'var(--status-tle-border)'}`
                                    }}
                                    title={isMet ? `Đã hoàn thành tiên quyết: ${label}` : `Cần học trước: ${label}`}
                                  >
                                    {isMet ? <Check size={11} /> : <Lock size={10} />}
                                    <span>{label}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Skill tags */}
                          {lesson.newSkills && lesson.newSkills.length > 0 && (
                            <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                              {lesson.newSkills.map(sk => (
                                <span
                                  key={sk}
                                  style={{
                                    fontSize: '0.7rem',
                                    color: 'var(--accent-cyan)',
                                    background: 'var(--primary-subtle)',
                                    padding: '2px 7px',
                                    borderRadius: '4px',
                                    fontWeight: 600
                                  }}
                                >
                                  #{sk}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right: action buttons */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {(lessonVideosByLessonId.get(lesson.id) || []).map((lVid, vIdx) => (
                          <button
                            key={lVid.id}
                            type="button"
                            data-testid={`btn-lesson-video-${lesson.id}${vIdx > 0 ? `-${vIdx}` : ''}`}
                            onClick={() => handleOpenVideoItem(lVid, `Bài ${lesson.id}`)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              fontSize: '0.76rem',
                              fontWeight: 600,
                              padding: '6px 11px',
                              borderRadius: '8px',
                              border: '1px solid var(--primary)',
                              background: 'var(--primary-subtle)',
                              color: 'var(--primary)',
                              cursor: 'pointer'
                            }}
                            title={lVid.title}
                          >
                            <Play size={12} fill="currentColor" />
                            <span>{vIdx === 0 ? 'Video Bài Giảng' : `Video #${vIdx + 1}`}</span>
                          </button>
                        ))}
                        <button
                          className="btn btn-secondary btn-sm"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            fontSize: '0.78rem',
                            padding: '6px 12px',
                            borderColor: isRead ? 'var(--status-ac-border)' : undefined
                          }}
                          onClick={() => setActiveModalLesson(lesson)}
                        >
                          <BookOpen size={14} color={isRead ? 'var(--accent-emerald)' : 'var(--accent-cyan)'} />
                          {isRead ? 'Xem Lý Thuyết (Đã đọc)' : 'Lý Thuyết & Chạy Thử'}
                        </button>
                      </div>
                    </div>

                    {/* Attached exercises */}
                    {exercises.length > 0 && (
                      <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '8px', textTransform: 'none' }}>
                          Bài tập thực hành đính kèm:
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '10px' }}>
                          {exercises.map((ex, exIdx) => (
                            <div
                              key={ex.code || exIdx}
                              className="glass-card"
                              style={{
                                padding: '10px 14px',
                                borderLeft: ex.isPassed
                                  ? '3.5px solid var(--accent-emerald)'
                                  : (ex.userScore || 0) > 0
                                  ? '3.5px solid var(--accent-amber)'
                                  : '3.5px solid var(--border-medium)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                background: 'var(--bg-app)'
                              }}
                            >
                              <div style={{ minWidth: 0 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.84rem', color: 'var(--accent-cyan)' }}>
                                    {ex.code}
                                  </span>
                                  <span className={`badge ${
                                    ex.difficulty === 'Dễ' ? 'diff-tag-easy' :
                                    ex.difficulty === 'Trung bình' ? 'diff-tag-medium' : 'diff-tag-hard'
                                  }`} style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                                    {ex.difficulty}
                                  </span>
                                </div>
                                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '2px', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                  {ex.title}
                                </div>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                                {ex.isPassed ? (
                                  <span style={{ fontSize: '0.74rem', color: 'var(--status-ac-text)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                    <CheckCircle2 size={13} /> AC
                                  </span>
                                ) : (ex.userScore || 0) > 0 ? (
                                  <span style={{ fontSize: '0.74rem', color: 'var(--status-tle-text)', fontWeight: 600 }}>
                                    {ex.userScore}đ
                                  </span>
                                ) : null}

                                <button
                                  className="btn btn-primary btn-sm"
                                  style={{
                                    padding: '3px 10px',
                                    fontSize: '0.76rem',
                                    background: ex.isPassed ? 'var(--status-ac-bg)' : 'var(--primary)',
                                    color: ex.isPassed ? 'var(--status-ac-text)' : '#fff',
                                    borderColor: ex.isPassed ? 'var(--status-ac-border)' : 'transparent'
                                  }}
                                  onClick={() => handleStartExercise(ex)}
                                >
                                  {ex.isPassed ? 'Luyện Lại' : 'Làm Bài'}
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* ── Stage Checkpoint Section ── */}
          {activeStage?.checkpointProblemIds && activeStage.checkpointProblemIds.length > 0 && (
            <div
              className="glass-card"
              style={{
                padding: '20px 24px',
                borderRadius: 'var(--radius-lg)',
                border: '1.5px solid var(--status-tle-border)',
                background: 'var(--bg-surface)',
                marginBottom: '30px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '12px' }}>
                <CheckpointTrophy3D
                  unlocked={Boolean(activeStage.isPassed || activeStage.isCheckpointPassed)}
                  stageIndex={activeStage.order || activeStageIndex + 1}
                  label={`Checkpoint ${activeStage.title}`}
                  size="sm"
                />
                <div>
                  <h4 style={{ fontSize: '1.05rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                    Bài Thi Đánh Giá Giai Đoạn (Stage Checkpoint)
                  </h4>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                    Hoàn thành các bài toán tổng hợp độc lập không gợi ý cú pháp. Cần đạt tối thiểu {activeStage.passScore || 70}% để mở khóa Cúp 3D Giai Đoạn!
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px', marginTop: '12px' }}>
                {activeStage.checkpointProblemIds.map((cpCode, cpIdx) => {
                  const prob = problems.find(p => p.code?.toUpperCase() === cpCode.toUpperCase());
                  const cpExercise = activeStage.checkpointExercises?.find(e => e.code?.toUpperCase() === cpCode.toUpperCase());
                  return (
                    <div
                      key={cpCode}
                      className="glass-card"
                      style={{
                        padding: '12px 16px',
                        background: 'var(--bg-app)',
                        border: `1px solid ${cpExercise?.isPassed ? 'var(--status-ac-border)' : 'var(--border-medium)'}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px'
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.86rem', color: 'var(--accent-amber)' }}>
                            {cpCode}
                          </span>
                          <span className="badge diff-tag-medium" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                            Checkpoint #{cpIdx + 1}
                          </span>
                          {cpExercise?.isPassed && (
                            <span style={{ fontSize: '0.7rem', color: 'var(--status-ac-text)', fontWeight: 600 }}>✓ AC</span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '3px' }}>
                          {cpExercise?.title || prob?.title || `Bài thi tổng hợp ${cpCode}`}
                        </div>
                      </div>

                      <button
                        className="btn btn-primary btn-sm"
                        style={{ padding: '4px 12px', fontSize: '0.78rem', background: 'var(--accent-amber)', color: '#111827', borderColor: 'transparent', fontWeight: 600 }}
                        onClick={() => handleStartExercise({ code: cpCode, title: cpExercise?.title || prob?.title })}
                      >
                        Thi Ngay
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* ── LEGACY TOPICS VIEW (ACCORDION) ── */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {legacyTopics.map((topic) => {
            const isExpanded = expandedLegacyTopicId === topic.id;
            const isCompleted = (topic.total || 0) > 0 && topic.completed === topic.total;
            const exercises = topic.exercises || [];

            return (
              <div
                key={topic.id}
                className="glass-panel"
                style={{
                  borderRadius: 'var(--radius-md)',
                  border: isCompleted
                    ? '1px solid var(--status-ac-border)'
                    : isExpanded
                    ? '1px solid var(--accent-cyan)'
                    : '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  overflow: 'hidden'
                }}
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedLegacyTopicId(isExpanded ? null : topic.id)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setExpandedLegacyTopicId(isExpanded ? null : topic.id);
                    }
                  }}
                  style={{
                    padding: '16px 20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    background: isExpanded ? 'var(--bg-surface-elevated)' : 'transparent',
                    userSelect: 'none'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '8px',
                      background: isCompleted ? 'var(--status-ac-bg)' : 'var(--primary-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: isCompleted ? 'var(--status-ac-text)' : 'var(--accent-cyan)'
                    }}>
                      {isCompleted ? <CheckCircle2 size={20} /> : <Code2 size={20} />}
                    </div>

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <h3 style={{ fontSize: '1.05rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                          {topic.title}
                        </h3>
                        <span className={`badge ${
                          topic.level === 'Cơ bản' ? 'diff-tag-easy' :
                          topic.level === 'Trung cấp' ? 'diff-tag-medium' : 'diff-tag-hard'
                        }`}>
                          {topic.level}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                        {topic.description}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        color: isCompleted ? 'var(--status-ac-text)' : 'var(--accent-cyan)'
                      }}>
                        {topic.completed || 0} / {topic.total || exercises.length} Bài
                      </span>
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {isExpanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div style={{ padding: '16px 20px', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-app)' }}>
                    {isTopicAntiRote(topic.id) ? (
                      <AntiRoteTopicDetail
                        topicId={topic.id}
                        topicTitle={topic.title}
                        onSelectProblem={(prob, pTitle) => {
                          const matched = problems.find(p => p.id === prob.id || p.code === prob.code);
                          if (matched && onSelectProblem) onSelectProblem(matched, pTitle);
                          else if (onSelectProblem) onSelectProblem(prob, pTitle);
                        }}
                        serverUrl={serverUrl}
                      />
                    ) : (
                      <>
                        {topic.guide && (
                          <div style={{
                            marginBottom: '16px',
                            padding: '14px 18px',
                            borderRadius: '10px',
                            background: 'var(--primary-subtle)',
                            border: '1px solid var(--border-medium)'
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: 'var(--accent-cyan)', fontWeight: 600, fontSize: '0.88rem' }}>
                              <BookOpen size={16} /> Hướng Dẫn & Lý Thuyết Trọng Tâm
                            </div>
                            <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>
                              {topic.guide}
                            </div>
                          </div>
                        )}

                        {exercises.length === 0 ? (
                          <div style={{ textAlign: 'center', padding: '24px', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                            Chủ đề này chưa có bài tập đính kèm.
                          </div>
                        ) : (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
                            {exercises.map((ex, exIdx) => (
                              <div
                                key={ex.code || exIdx}
                                className="glass-card"
                                style={{
                                  padding: '12px 14px',
                                  borderLeft: ex.isPassed ? '4px solid var(--accent-emerald)' : '4px solid var(--border-medium)',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  background: 'var(--bg-surface)'
                                }}
                              >
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '0.86rem', color: 'var(--accent-cyan)' }}>
                                      {ex.code}
                                    </span>
                                    <span className="badge diff-tag-easy" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                                      {ex.difficulty}
                                    </span>
                                  </div>
                                  <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '2px' }}>
                                    {ex.title}
                                  </div>
                                </div>

                                <button
                                  className="btn btn-primary btn-sm"
                                  style={{ padding: '4px 12px', fontSize: '0.78rem' }}
                                  onClick={() => handleStartExercise(ex)}
                                >
                                  Làm Bài
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* ── Theory, Worked Example & Live Interactive Sandbox Runner Modal ── */}
      {activeModalLesson && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--bg-overlay, rgba(0, 0, 0, 0.72))',
            backdropFilter: 'none',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
          onClick={() => setActiveModalLesson(null)}
        >
          <div
            className="glass-panel"
            data-testid="roadmap-theory-modal"
            style={{
              width: '900px',
              maxWidth: '96vw',
              maxHeight: '92vh',
              borderRadius: 'var(--radius-lg)',
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-surface-elevated)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: 'var(--shadow-lg)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{
              padding: '16px 24px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-surface)'
            }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span className="badge diff-tag-medium" style={{ fontSize: '0.72rem' }}>
                    Tuần {activeModalLesson.week}
                  </span>
                  <span className={`badge ${activeModalLesson.priority === 'MUST' ? 'diff-tag-easy' : 'diff-tag-hard'}`} style={{ fontSize: '0.72rem' }}>
                    {activeModalLesson.priority === 'MUST' ? 'Bắt buộc' : 'Mở rộng'}
                  </span>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Clock size={12} /> {activeModalLesson.estimatedMinutes} phút
                  </span>
                </div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 600, margin: '4px 0 0 0', color: 'var(--text-main)' }}>
                  {activeModalLesson.title}
                </h3>
              </div>

              <button
                onClick={() => setActiveModalLesson(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
                aria-label="Đóng bài học"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '20px 24px', overflowY: 'auto', overscrollBehavior: 'contain', flex: 1 }}>
              {/* Related Lesson / Week Videos inside Theory Modal */}
              {(() => {
                const directVids = lessonVideosByLessonId.get(activeModalLesson.id) || [];
                const weekVids = typeof activeModalLesson.week === 'number'
                  ? (weekVideosByWeek.get(activeModalLesson.week) || [])
                  : [];
                if (directVids.length === 0 && weekVids.length === 0) return null;
                return (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      flexWrap: 'wrap',
                      marginBottom: '16px',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      background: 'var(--primary-subtle)',
                      border: '1px solid var(--border-medium)'
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', fontWeight: 600, color: 'var(--primary)' }}>
                      <Film size={14} /> Video đi kèm:
                    </span>
                    {directVids.map((vid) => (
                      <button
                        key={vid.id}
                        type="button"
                        onClick={() => handleOpenVideoItem(vid, `Bài ${activeModalLesson.id}`)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '5px 10px',
                          borderRadius: '7px',
                          border: '1px solid var(--primary)',
                          background: 'var(--primary)',
                          color: '#fff',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        <Play size={11} fill="currentColor" /> {vid.title}
                      </button>
                    ))}
                    {weekVids.map((vid) => (
                      <button
                        key={vid.id}
                        type="button"
                        onClick={() => handleOpenVideoItem(vid, `Tuần ${activeModalLesson.week}`)}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '5px 10px',
                          borderRadius: '7px',
                          border: '1px solid var(--primary)',
                          background: 'var(--bg-surface)',
                          color: 'var(--primary)',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          cursor: 'pointer'
                        }}
                      >
                        <Play size={11} fill="currentColor" /> Tuần {activeModalLesson.week}: {vid.title}
                      </button>
                    ))}
                  </div>
                );
              })()}

              {/* Prerequisite strip inside modal */}
              {activeModalLesson.prerequisiteIds && activeModalLesson.prerequisiteIds.length > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '16px' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <GitBranch size={13} /> Kiến thức tiên quyết:
                  </span>
                  {activeModalLesson.prerequisiteIds.map(pid => {
                    const pLesson = lessonById.get(pid);
                    const pSkill = skillMasteryById.get(pid);
                    const isMet = Boolean(pLesson?.isCompleted || pSkill?.status === 'mastered');
                    return (
                      <span
                        key={pid}
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          padding: '2px 8px',
                          borderRadius: '4px',
                          background: isMet ? 'var(--status-ac-bg)' : 'var(--status-tle-bg)',
                          color: isMet ? 'var(--status-ac-text)' : 'var(--status-tle-text)',
                          border: `1px solid ${isMet ? 'var(--status-ac-border)' : 'var(--status-tle-border)'}`
                        }}
                      >
                        {isMet ? '✓ ' : '⏳ '}{pLesson?.title || pSkill?.title || pid}
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Section 1: Theory Note */}
              <div style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px', color: 'var(--accent-cyan)', fontWeight: 600, fontSize: '0.92rem' }}>
                  <BookOpen size={18} /> Lý Thuyết Trọng Tâm
                </div>
                <div style={{
                  background: 'var(--bg-app)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  padding: '16px',
                  fontSize: '0.86rem',
                  lineHeight: 1.65,
                  color: 'var(--text-main)'
                }}>
                  <MathText content={activeModalLesson.theoryNote || activeModalLesson.shortTheoryNote} />
                </div>
              </div>

              {/* Section 2: Worked Example + Interactive Rust Sandbox Runner */}
              <div style={{ marginBottom: '20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--accent-emerald)', fontWeight: 600, fontSize: '0.92rem' }}>
                    <Terminal size={18} /> Ví Dụ Mẫu & Chạy Thử Trực Tiếp (C++17 Sandbox)
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '0.73rem', padding: '4px 9px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      onClick={() => {
                        setRunnerCode(extractCppCodeFromLesson(activeModalLesson));
                        setRunnerInput(activeModalLesson.workedExample?.sampleInput || '');
                        setRunnerResult(null);
                      }}
                    >
                      <RotateCcw size={12} /> Khôi phục mẫu
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: '0.73rem', padding: '4px 9px', display: 'inline-flex', alignItems: 'center', gap: '4px', color: copiedCode ? 'var(--status-ac-text)' : undefined }}
                      onClick={() => handleCopyCode(runnerCode)}
                    >
                      {copiedCode ? <Check size={12} /> : <Copy size={12} />}
                      {copiedCode ? 'Đã sao chép!' : 'Sao chép mã'}
                    </button>
                  </div>
                </div>

                <div style={{
                  background: 'var(--bg-app)',
                  border: '1px solid var(--border-medium)',
                  borderRadius: 'var(--radius-md)',
                  padding: '16px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}>
                  {/* Statement & Expected Sample IO */}
                  {activeModalLesson.workedExample?.statement && (
                    <div>
                      <strong style={{ color: 'var(--text-main)', fontSize: '0.85rem' }}>Đề bài ví dụ:</strong>
                      <div style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                        <MathText content={activeModalLesson.workedExample.statement} />
                      </div>
                    </div>
                  )}

                  {activeModalLesson.workedExample?.sampleOutput && (
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      flexWrap: 'wrap',
                      padding: '8px 12px',
                      borderRadius: '6px',
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '0.78rem'
                    }}>
                      <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>OUTPUT MẪU KỲ VỌNG:</span>
                      <code style={{ fontFamily: 'var(--font-mono)', color: 'var(--status-ac-text)', fontWeight: 600 }}>
                        {activeModalLesson.workedExample.sampleOutput.trim()}
                      </code>
                    </div>
                  )}

                  {/* Interactive Code Editor + Stdin Panel */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(200px, 0.9fr)', gap: '12px' }}>
                    <div>
                      <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                        MÃ NGUỒN C++17 (CÓ THỂ CHỈNH SỬA TRỰC TIẾP):
                      </label>
                      <textarea
                        className="input-field"
                        data-testid="roadmap-runner-code"
                        rows={10}
                        value={runnerCode}
                        onChange={(e) => setRunnerCode(e.target.value)}
                        spellCheck={false}
                        style={{
                          width: '100%',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.8rem',
                          lineHeight: 1.5,
                          background: 'var(--bg-code, var(--bg-surface))',
                          color: 'var(--text-main)',
                          resize: 'vertical'
                        }}
                      />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                        <label style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                          INPUT TÙY CHỈNH (STDIN):
                        </label>
                        <textarea
                          className="input-field"
                          data-testid="roadmap-runner-input"
                          rows={6}
                          value={runnerInput}
                          onChange={(e) => setRunnerInput(e.target.value)}
                          placeholder="Nhập dữ liệu đầu vào"
                          spellCheck={false}
                          style={{
                            width: '100%',
                            flex: 1,
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.8rem',
                            lineHeight: 1.5,
                            background: 'var(--bg-code, var(--bg-surface))',
                            color: 'var(--accent-cyan)',
                            resize: 'vertical'
                          }}
                        />
                      </div>

                      <button
                        type="button"
                        className="btn btn-primary"
                        data-testid="roadmap-runner-submit"
                        disabled={runnerLoading || !runnerCode.trim()}
                        onClick={handleRunExampleCode}
                        style={{
                          width: '100%',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '7px',
                          fontWeight: 600,
                          padding: '9px 14px',
                          fontSize: '0.82rem'
                        }}
                      >
                        {runnerLoading ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
                        {runnerLoading ? 'Đang biên dịch & chạy...' : 'Chạy thử ví dụ này ngay'}
                      </button>
                    </div>
                  </div>

                  {/* Live Execution Output */}
                  {runnerResult && (
                    <div
                      data-testid="roadmap-runner-result"
                      style={{
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-md)',
                        background: 'var(--bg-surface)',
                        border: `1px solid ${
                          runnerResult.status === 'AC' || runnerResult.status === 'OK'
                            ? 'var(--status-ac-border)'
                            : 'var(--status-wa-border)'
                        }`
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <span style={{
                            fontSize: '0.74rem',
                            fontWeight: 600,
                            padding: '2px 8px',
                            borderRadius: '4px',
                            background: (runnerResult.status === 'AC' || runnerResult.status === 'OK') ? 'var(--status-ac-bg)' : 'var(--status-wa-bg)',
                            color: (runnerResult.status === 'AC' || runnerResult.status === 'OK') ? 'var(--status-ac-text)' : 'var(--status-wa-text)',
                            border: `1px solid ${(runnerResult.status === 'AC' || runnerResult.status === 'OK') ? 'var(--status-ac-border)' : 'var(--status-wa-border)'}`
                          }}>
                            {runnerResult.status}
                          </span>
                          <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)' }}>
                            ⏱ {runnerResult.time} ms
                            {typeof runnerResult.memory === 'number' && runnerResult.memory > 0 ? ` • ${runnerResult.memory} MB` : ''}
                          </span>
                          {runnerMatchesSample && (
                            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--status-ac-text)' }}>
                              ✓ Khớp Output mẫu.
                            </span>
                          )}
                        </div>
                      </div>

                      {runnerResult.stdout !== '' && (
                        <div style={{ marginBottom: runnerResult.stderr ? '8px' : 0 }}>
                          <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '3px' }}>STDOUT:</div>
                          <pre style={{
                            margin: 0,
                            padding: '8px 10px',
                            borderRadius: '6px',
                            background: 'var(--bg-code, var(--bg-app))',
                            border: '1px solid var(--border-subtle)',
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.8rem',
                            color: 'var(--accent-emerald)',
                            whiteSpace: 'pre-wrap',
                            wordBreak: 'break-word'
                          }}>
                            {runnerResult.stdout}
                          </pre>
                        </div>
                      )}

                      {runnerResult.stderr && (() => {
                        const isDebugCerr = runnerResult.status === 'OK' || runnerResult.status === 'AC';
                        return (
                          <div data-testid={isDebugCerr ? 'roadmap-runner-cerr' : 'roadmap-runner-stderr'}>
                            <div style={{
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              color: isDebugCerr ? 'var(--status-tle-text)' : 'var(--status-wa-text)',
                              marginBottom: '3px',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}>
                              <AlertCircle size={12} />
                              {isDebugCerr ? 'STDERR / DEBUG (cerr):' : 'STDERR / THÔNG BÁO BIÊN DỊCH:'}
                            </div>
                            <pre style={{
                              margin: 0,
                              padding: '8px 10px',
                              borderRadius: '6px',
                              background: isDebugCerr ? 'var(--status-tle-bg)' : 'var(--status-wa-bg)',
                              border: `1px solid ${isDebugCerr ? 'var(--status-tle-border)' : 'var(--status-wa-border)'}`,
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.78rem',
                              color: isDebugCerr ? 'var(--status-tle-text)' : 'var(--status-wa-text)',
                              whiteSpace: 'pre-wrap',
                              wordBreak: 'break-word',
                              maxHeight: '180px',
                              overflowY: 'auto'
                            }}>
                              {runnerResult.stderr}
                            </pre>
                          </div>
                        );
                      })()}

                      {runnerResult.stdout === '' && !runnerResult.stderr && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                          (Chương trình kết thúc thành công, không có đầu ra stdout)
                        </div>
                      )}
                    </div>
                  )}

                  {/* Step by step explanation */}
                  {activeModalLesson.workedExample?.explanationSteps && activeModalLesson.workedExample.explanationSteps.length > 0 && (
                    <div style={{ paddingTop: '6px', borderTop: '1px solid var(--border-subtle)' }}>
                      <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-muted)' }}>CÁC BƯỚC TƯ DUY GIẢI THUẬT:</span>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
                        {activeModalLesson.workedExample.explanationSteps.map((step, sIdx) => (
                          <div key={sIdx} style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                            <span style={{ color: 'var(--accent-cyan)', fontWeight: 600 }}>•</span>
                            <MathText content={step} style={{ display: 'inline', flex: 1 }} />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 3: Hints */}
              {activeModalLesson.hints && activeModalLesson.hints.length > 0 && (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: 'var(--accent-amber)', fontWeight: 600, fontSize: '0.88rem' }}>
                    <HelpCircle size={16} /> Gợi Ý Tư Duy Làm Bài
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {activeModalLesson.hints.map((hint, hIdx) => (
                      <div key={hIdx} style={{
                        fontSize: '0.82rem',
                        color: 'var(--text-main)',
                        background: 'var(--status-tle-bg)',
                        border: '1px solid var(--status-tle-border)',
                        padding: '8px 12px',
                        borderRadius: '6px',
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: '6px'
                      }}>

                        <MathText content={hint} style={{ display: 'inline', flex: 1 }} />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '14px 24px',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--bg-surface)',
              flexWrap: 'wrap',
              gap: '10px'
            }}>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => handleToggleLessonRead(activeModalLesson)}
                disabled={markingRead}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  borderColor: activeModalLesson.isReadMarked ? 'var(--status-ac-border)' : undefined,
                  color: activeModalLesson.isReadMarked ? 'var(--status-ac-text)' : 'var(--text-main)'
                }}
              >
                <BookmarkCheck size={16} />
                {activeModalLesson.isReadMarked ? 'Đã Hiểu Bài Này ✓' : 'Đánh Dấu Đã Hiểu'}
              </button>

              <div style={{ display: 'flex', gap: '10px' }}>
                {activeModalLesson.exercises && activeModalLesson.exercises.length > 0 && (
                  <button
                    className="btn btn-primary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    onClick={() => {
                      if (activeModalLesson.exercises?.[0]) {
                        handleStartExercise(activeModalLesson.exercises[0]);
                      }
                    }}
                  >
                    Làm Bài Tập Thực Hành <ArrowRight size={14} />
                  </button>
                )}
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => setActiveModalLesson(null)}
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <RoadmapOverviewVideoModal
        isOpen={Boolean(activeVideoModal)}
        serverUrl={serverUrl}
        streamUrl={activeVideoModal?.streamUrl}
        title={activeVideoModal?.title}
        subtitle={activeVideoModal?.subtitle}
        badgeText={activeVideoModal?.badgeText}
        onClose={() => setActiveVideoModal(null)}
      />
    </div>
  );
};
