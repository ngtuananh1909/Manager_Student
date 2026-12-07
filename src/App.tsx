import React, { useState, useEffect, useMemo, lazy, Suspense } from 'react';
import { HashRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import './styles/cozy-pastel-bento.css';
import './styles/motion.css';
import { ThemeProvider } from './context/ThemeContext';
import { NetworkProvider, useNetwork } from './context/NetworkContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { DesktopShell } from './components/DesktopShell';
import { CozyAmbientBackdrop } from './components/CozyAmbientBackdrop';
import { KeepAliveViews, KeepAliveTabConfig } from './components/KeepAliveViews';
import { FirstRunSetup } from './views/FirstRunSetup';
import { DeviceRoleSetup } from './views/DeviceRoleSetup';
import { LoginView } from './views/LoginView';
import { Problem } from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { UpdateNotification } from './components/UpdateNotification';
import { SurveyGateModal } from './components/SurveyGateModal';
import { createPreloadableView, prefetchRoleWorkspace } from './lib/prefetcher';

// Code-split views with zero-Suspense-flash synchronous render once preloaded by prefetchRoleWorkspace/hover
const ProblemDetail = createPreloadableView('ProblemDetail', 'ProblemDetail');
const ContestsView = createPreloadableView('ContestsView', 'ContestsView');
const SubmissionsHistory = createPreloadableView('SubmissionsHistory', 'SubmissionsHistory');
const LeaderboardView = createPreloadableView('LeaderboardView', 'LeaderboardView');
const BadgesView = createPreloadableView('BadgesView', 'BadgesView');
const HallOfFameView = createPreloadableView('HallOfFameView', 'HallOfFameView');
const RoadmapView = createPreloadableView('RoadmapView', 'RoadmapView');
const CustomContestSandbox = createPreloadableView('CustomContestSandbox', 'CustomContestSandbox');
const ArenaTournamentView = createPreloadableView('ArenaTournamentView', 'ArenaTournamentView');
const ProblemsView = createPreloadableView('ProblemsView', 'ProblemsView');
const StudentTranscriptView = createPreloadableView('StudentTranscriptView', 'StudentTranscriptView');
const WorkspaceView = lazy(() => import('./views/Student/WorkspaceView'));

const ProblemManager = createPreloadableView('ProblemManager', 'ProblemManager');
const ContestManager = createPreloadableView('ContestManager', 'ContestManager');
const StudentManager = createPreloadableView('StudentManager', 'StudentManager');
const LiveMonitor = createPreloadableView('LiveMonitor', 'LiveMonitor');
const PlagiarismView = createPreloadableView('PlagiarismView', 'PlagiarismView');
const ClassManager = createPreloadableView('ClassManager', 'ClassManager');
const StatisticsView = createPreloadableView('StatisticsView', 'StatisticsView');
const JudgeSettings = createPreloadableView('JudgeSettings', 'JudgeSettings');
const AchievementsManager = createPreloadableView('AchievementsManager', 'AchievementsManager');
const RoadmapManager = createPreloadableView('RoadmapManager', 'RoadmapManager');

const TEACHER_LEGACY_ALIASES: Record<string, string> = {
  '/contests-manage': '/teacher/contests',
  '/problems-manage': '/teacher/problems',
  '/roadmap-manage': '/teacher/roadmap',
  '/students': '/teacher/students',
  '/live-monitor': '/teacher/live-monitor',
  '/anti-cheat': '/teacher/anti-cheat',
  '/classes': '/teacher/classes',
  '/statistics': '/teacher/statistics',
  '/achievements-manage': '/teacher/achievements',
  '/settings': '/teacher/settings',
};

const STUDENT_ROUTE_PATHS = new Set([
  '/contests',
  '/problems',
  '/workspace',
  '/roadmap',
  '/arena',
  '/sandbox',
  '/leaderboard',
  '/submissions',
  '/badges',
  '/hall-of-fame',
  '/transcript',
  '/problem-detail',
]);

const TEACHER_ROUTE_PATHS = new Set([
  '/teacher/contests',
  '/teacher/problems',
  '/teacher/roadmap',
  '/teacher/students',
  '/teacher/leaderboard',
  '/teacher/hall-of-fame',
  '/teacher/transcript',
  '/teacher/live-monitor',
  '/teacher/anti-cheat',
  '/teacher/classes',
  '/teacher/statistics',
  '/teacher/achievements',
  '/teacher/settings',
]);

const ViewLoadingFallback = () => (
  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh', gap: '16px', color: 'var(--text-secondary)' }}>
    <div style={{ position: 'relative', width: '48px', height: '48px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="animate-spin" style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '2px solid rgba(99, 102, 241, 0.2)', borderTopColor: 'var(--primary)' }} />
      <div className="animate-pulse-subtle" style={{ width: '20px', height: '20px', borderRadius: '6px', background: 'linear-gradient(135deg, var(--primary) 0%, var(--accent-cyan) 100%)' }} />
    </div>
    <div style={{ fontSize: '0.88rem', fontWeight: 600, letterSpacing: '-0.01em', color: 'var(--text-secondary)' }}>Đang tải phân hệ...</div>
  </div>
);

const MainApp: React.FC = () => {
  const { user, role, isFirstRun, isLoading } = useAuth();
  const { serverUrl } = useNetwork();
  const navigate = useNavigate();
  const location = useLocation();
  const [deviceRole, setDeviceRole] = useState<'host' | 'student' | null>(() => {
    return (localStorage.getItem('schooljudge_device_role') as any) || null;
  });
  const [problemSource, setProblemSource] = useState<string>(() => {
    return sessionStorage.getItem('schooljudge_problem_source') || '/problems';
  });
  const [selectedProblem, setSelectedProblem] = useState<Problem | null>(() => {
    try {
      const saved = sessionStorage.getItem('schooljudge_selected_problem');
      if (saved) return JSON.parse(saved);
    } catch {}
    return null;
  });

  useEffect(() => {
    if ((window as any).electronAPI?.getAppRole) {
      (window as any).electronAPI.getAppRole().then((r: any) => {
        if (r && !localStorage.getItem('schooljudge_device_role')) {
          setDeviceRole(r);
          localStorage.setItem('schooljudge_device_role', r);
        }
      });
    }

    const handleRoleChanged = () => {
      const saved = (localStorage.getItem('schooljudge_device_role') as any) || null;
      setDeviceRole(saved);
    };
    window.addEventListener('schooljudge_device_role_changed', handleRoleChanged);
    window.addEventListener('storage', handleRoleChanged);
    return () => {
      window.removeEventListener('schooljudge_device_role_changed', handleRoleChanged);
      window.removeEventListener('storage', handleRoleChanged);
    };
  }, []);

  // Layer 3: Aggressive Role-Based Chunk & Data Prefetcher right after initial paint
  useEffect(() => {
    if (!user || !serverUrl) return;
    const timer = window.setTimeout(() => {
      prefetchRoleWorkspace(role, serverUrl);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [user?.id, role, serverUrl]);

  // Calm Exam Focus Mode: suppresses ambient/VFX strictly on official exam routes (NOT self-practice /problem-detail)
  useEffect(() => {
    const p = location.pathname;
    const isExamFocus = /^\/contests\/[^/]+\/problem\/[^/]+/.test(p);
    if (isExamFocus) {
      document.documentElement.setAttribute('data-exam-focus', 'true');
    } else {
      document.documentElement.removeAttribute('data-exam-focus');
    }
    return () => {
      document.documentElement.removeAttribute('data-exam-focus');
    };
  }, [location.pathname]);

  // Normalize root, legacy aliases, and cross-role routes cleanly once authenticated
  useEffect(() => {
    if (!user) return;
    const path = location.pathname;
    if (role === 'host') {
      if (TEACHER_LEGACY_ALIASES[path]) {
        navigate(TEACHER_LEGACY_ALIASES[path], { replace: true });
      } else if (path === '/' || !TEACHER_ROUTE_PATHS.has(path)) {
        navigate('/teacher/contests', { replace: true });
      }
    } else if (role === 'user') {
      const isStudentContestRoute = /^\/contests\/[^/]+/.test(path);
      if (path === '/' || (!STUDENT_ROUTE_PATHS.has(path) && !isStudentContestRoute)) {
        navigate('/contests', { replace: true });
      }
    }
  }, [user, role, location.pathname, navigate]);

  const handleSelectProblem = (problem: Problem, sourcePath?: string) => {
    setSelectedProblem(problem);
    const src = sourcePath || (location.pathname.startsWith('/roadmap') ? '/roadmap' : '/problems');
    setProblemSource(src);
    try {
      sessionStorage.setItem('schooljudge_selected_problem', JSON.stringify(problem));
      sessionStorage.setItem('schooljudge_problem_source', src);
    } catch {}
    navigate('/problem-detail');
  };

  const handleBackToProblems = () => {
    setSelectedProblem(null);
    let target = problemSource || '/problems';
    try {
      sessionStorage.removeItem('schooljudge_selected_problem');
      const savedSrc = sessionStorage.getItem('schooljudge_problem_source');
      if (savedSrc) target = savedSrc;
    } catch {}
    navigate(target);
  };

  const studentTabs: KeepAliveTabConfig[] = useMemo(() => [
    {
      key: '/contests',
      render: () => (
        <ErrorBoundary fallbackTitle="Đã xảy ra sự cố trong Phòng Thi">
          <ContestsView />
        </ErrorBoundary>
      ),
    },
    {
      key: '/problems',
      render: () => (
        <ErrorBoundary fallbackTitle="Đã xảy ra sự cố trong Kho Bài Tập">
          <ProblemsView onSelectProblem={handleSelectProblem} />
        </ErrorBoundary>
      ),
    },
    {
      key: '/workspace',
      render: () => (
        <ErrorBoundary fallbackTitle="Đã xảy ra sự cố trong Workspace C++">
          <Suspense fallback={<ViewLoadingFallback />}>
            <WorkspaceView />
          </Suspense>
        </ErrorBoundary>
      ),
    },
    {
      key: '/roadmap',
      render: () => (
        <ErrorBoundary fallbackTitle="Đã xảy ra sự cố trong Lộ Trình">
          <RoadmapView onSelectProblem={handleSelectProblem} />
        </ErrorBoundary>
      ),
    },
    {
      key: '/arena',
      render: () => (
        <ErrorBoundary fallbackTitle="Đã xảy ra sự cố trong Đấu Trường 1v1">
          <ArenaTournamentView />
        </ErrorBoundary>
      ),
    },
    {
      key: '/sandbox',
      render: () => (
        <ErrorBoundary fallbackTitle="Đã xảy ra sự cố trong Đấu Trường Tự Luyện">
          <CustomContestSandbox />
        </ErrorBoundary>
      ),
    },
    { key: '/leaderboard', render: () => <LeaderboardView /> },
    { key: '/submissions', render: () => <SubmissionsHistory /> },
    { key: '/badges', render: () => <BadgesView /> },
    { key: '/hall-of-fame', render: () => <HallOfFameView /> },
    {
      key: '/transcript',
      render: () => (
        <ErrorBoundary fallbackTitle="Đã xảy ra sự cố khi tải Học Bạ">
          <StudentTranscriptView />
        </ErrorBoundary>
      ),
    },
  ], []);

  const teacherTabs: KeepAliveTabConfig[] = useMemo(() => [
    {
      key: '/teacher/contests',
      render: () => (
        <ErrorBoundary fallbackTitle="Đã xảy ra sự cố trong Quản Lý Kỳ Thi">
          <ContestManager />
        </ErrorBoundary>
      ),
    },
    { key: '/teacher/problems', render: () => <ProblemManager /> },
    {
      key: '/teacher/roadmap',
      render: () => (
        <ErrorBoundary fallbackTitle="Đã xảy ra sự cố trong Quản Lý Lộ Trình">
          <RoadmapManager />
        </ErrorBoundary>
      ),
    },
    { key: '/teacher/students', render: () => <StudentManager /> },
    { key: '/teacher/leaderboard', render: () => <LeaderboardView /> },
    { key: '/teacher/hall-of-fame', render: () => <HallOfFameView /> },
    {
      key: '/teacher/transcript',
      render: () => (
        <ErrorBoundary fallbackTitle="Đã xảy ra sự cố khi tải Học Bạ">
          <StudentTranscriptView />
        </ErrorBoundary>
      ),
    },
    { key: '/teacher/anti-cheat', render: () => <PlagiarismView /> },
    { key: '/teacher/classes', render: () => <ClassManager /> },
    { key: '/teacher/statistics', render: () => <StatisticsView /> },
    { key: '/teacher/achievements', render: () => <AchievementsManager /> },
    { key: '/teacher/settings', render: () => <JudgeSettings /> },
  ], []);

  // 0. Device Role Selection (Server vs Client) for internal LAN labs
  if (!deviceRole) {
    return <DeviceRoleSetup onSelectRole={(r) => setDeviceRole(r)} />;
  }

  if (isLoading) {
    return <ViewLoadingFallback />;
  }

  // 1. First-Run Setup Screen ONLY for Host/Teacher machine when no admin exists yet and user is not logged in
  if (deviceRole === 'host' && isFirstRun && !user && !localStorage.getItem('schooljudge_access_token')) {
    return <FirstRunSetup />;
  }

  // 2. Login Screen if not authenticated
  if (!user) {
    return <LoginView />;
  }

  // Resolve current route into either a Keep-Alive tab key OR null (volatile/streaming route)
  const rawPath = location.pathname;
  const normalizedPath = role === 'host' && TEACHER_LEGACY_ALIASES[rawPath]
    ? TEACHER_LEGACY_ALIASES[rawPath]
    : rawPath;

  const activeTabs = role === 'host' ? teacherTabs : studentTabs;
  const keepAliveKeySet = new Set(activeTabs.map(t => t.key));

  const isActiveContestExamRoute = role === 'user' && /^\/contests\/[^/]+/.test(normalizedPath);
  const isVolatileRoute =
    (role === 'user' && (normalizedPath === '/problem-detail' || isActiveContestExamRoute)) ||
    (role === 'host' && normalizedPath === '/teacher/live-monitor');

  let activeKeepAliveKey: string | null = null;
  if (!isVolatileRoute) {
    if (keepAliveKeySet.has(normalizedPath)) {
      activeKeepAliveKey = normalizedPath;
    } else if (normalizedPath === '/' || !isVolatileRoute) {
      // Fallback to default role tab if unknown route
      activeKeepAliveKey = role === 'host' ? '/teacher/contests' : '/contests';
    }
  }

  // When entering an active contest exam route, evict the /contests list instance so it cannot hold
  // duplicate exam state/timers; exiting back to /contests remounts cleanly in ~1ms from apiCache.
  const evictKeys = isActiveContestExamRoute ? ['/contests'] : [];

  const volatileContent = (
    <Routes>
      {role === 'user' && (
        <>
          <Route
            path="/contests/:contestId"
            element={
              <ErrorBoundary fallbackTitle="Đã xảy ra sự cố trong Phòng Thi">
                <ContestsView />
              </ErrorBoundary>
            }
          />
          <Route
            path="/contests/:contestId/problem/:problemId"
            element={
              <ErrorBoundary fallbackTitle="Đã xảy ra sự cố trong Phòng Thi">
                <ContestsView />
              </ErrorBoundary>
            }
          />
          <Route
            path="/problem-detail"
            element={
              selectedProblem ? (
                <ErrorBoundary fallbackTitle="Đã xảy ra sự cố khi mở đề bài">
                  <ProblemDetail
                    problem={selectedProblem}
                    onBack={handleBackToProblems}
                    backLabel={problemSource === '/roadmap' ? 'Quay Lại Lộ Trình' : (problemSource === '/problems' ? 'Quay Lại Kho Bài' : undefined)}
                    contestId={problemSource === '/roadmap' || problemSource === '/problems' ? undefined : selectedProblem.contestId}
                    contestTitle={problemSource === '/roadmap' || problemSource === '/problems' ? undefined : selectedProblem.contestTitle}
                    contestDocUrl={selectedProblem.contestDocUrl}
                    contestDocFileName={selectedProblem.contestDocFileName}
                    contestStatementHtml={selectedProblem.contestStatementHtml}
                  />
                </ErrorBoundary>
              ) : (
                <Navigate to="/problems" replace />
              )
            }
          />
        </>
      )}
      {role === 'host' && (
        <>
          <Route path="/teacher/live-monitor" element={<LiveMonitor />} />
          <Route path="/live-monitor" element={<Navigate to="/teacher/live-monitor" replace />} />
        </>
      )}
    </Routes>
  );

  // 3. Authenticated App Layout with Persistent Keep-Alive Tabs + Volatile Routes
  return (
    <DesktopShell>
      <KeepAliveViews
        key={`${user.id}:${role}`}
        activeKey={activeKeepAliveKey}
        evictKeys={evictKeys}
        tabs={activeTabs}
        fallback={<ViewLoadingFallback />}
        volatileContent={volatileContent}
      />
    </DesktopShell>
  );
};

export const App: React.FC = () => {
  return (
    <ErrorBoundary fallbackTitle="Đã xảy ra sự cố trong ứng dụng">
      <ThemeProvider>
        <CozyAmbientBackdrop />
        <NetworkProvider>
          <AuthProvider>
            <HashRouter>
              <MainApp />
              {/* Auto-Update: Runs everywhere including before login & startup */}
              <UpdateNotification />
              {/* Mandatory Student Survey Gate (exam-safe, per-user one-time) */}
              <SurveyGateModal />
            </HashRouter>
          </AuthProvider>
        </NetworkProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
};

export default App;
