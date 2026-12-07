import React from 'react';
import { Role } from '../types.ts';
import { apiFetch, getAccessToken } from './api.ts';
import { getTokenFingerprint } from './apiCache.ts';

/**
 * Shared lazy view module loaders — reused by both App.tsx and prefetcher.ts
 * so Vite bundles & preloads the exact same chunk URLs.
 */
export const viewLoaders = {
  // Student views
  StudentDashboard: () => import('../views/Student/StudentDashboard'),
  ProblemDetail: () => import('../views/Student/ProblemDetail'),
  ContestsView: () => import('../views/Student/ContestsView'),
  SubmissionsHistory: () => import('../views/Student/SubmissionsHistory'),
  LeaderboardView: () => import('../views/Student/LeaderboardView'),
  BadgesView: () => import('../views/Student/BadgesView'),
  HallOfFameView: () => import('../views/Student/HallOfFameView'),
  RoadmapView: () => import('../views/Student/RoadmapView'),
  CustomContestSandbox: () => import('../views/Student/CustomContestSandbox'),
  ArenaTournamentView: () => import('../views/Student/ArenaTournamentView'),
  ProblemsView: () => import('../views/Student/ProblemsView'),
  StudentTranscriptView: () => import('../views/Student/StudentTranscriptView'),

  // Teacher views
  ProblemManager: () => import('../views/Teacher/ProblemManager'),
  ContestManager: () => import('../views/Teacher/ContestManager'),
  StudentManager: () => import('../views/Teacher/StudentManager'),
  LiveMonitor: () => import('../views/Teacher/LiveMonitor'),
  PlagiarismView: () => import('../views/Teacher/PlagiarismView'),
  ClassManager: () => import('../views/Teacher/ClassManager'),
  StatisticsView: () => import('../views/Teacher/StatisticsView'),
  JudgeSettings: () => import('../views/Teacher/JudgeSettings'),
  AchievementsManager: () => import('../views/Teacher/AchievementsManager'),
  RoadmapManager: () => import('../views/Teacher/RoadmapManager'),
} as const;

export type ViewLoaderKey = keyof typeof viewLoaders;

const STUDENT_CHUNKS: ViewLoaderKey[] = [
  'ContestsView',
  'ProblemsView',
  'RoadmapView',
  'BadgesView',
  'LeaderboardView',
  'SubmissionsHistory',
  'ArenaTournamentView',
  'CustomContestSandbox',
  'StudentTranscriptView',
];

const TEACHER_CHUNKS: ViewLoaderKey[] = [
  'ContestManager',
  'ProblemManager',
  'RoadmapManager',
  'StudentManager',
  'LiveMonitor',
  'LeaderboardView',
  'StudentTranscriptView',
  'PlagiarismView',
  'ClassManager',
  'StatisticsView',
  'AchievementsManager',
  'JudgeSettings',
];

const STUDENT_ENDPOINTS: string[] = [
  '/api/contests',
  '/api/problems',
  '/api/student/virtual-sessions',
  '/api/submissions',
  '/api/leaderboard',
  '/api/classes',
  '/api/achievements',
  '/api/roadmap',
  '/api/roadmap/progress',
];

const TEACHER_ENDPOINTS: string[] = [
  '/api/contests',
  '/api/problems',
  '/api/users',
  '/api/classes',
  '/api/submissions',
  '/api/leaderboard',
  '/api/settings',
  '/api/achievements',
  '/api/roadmap/stages',
  '/api/roadmap/lessons',
];

const TAB_PREFETCH_MAP: Record<string, { chunks: ViewLoaderKey[]; endpoints: string[] }> = {
  // Student tab IDs (matching DesktopShell studentNav)
  contests: { chunks: ['ContestsView'], endpoints: ['/api/contests', '/api/student/virtual-sessions'] },
  problems: { chunks: ['ProblemsView', 'ProblemDetail'], endpoints: ['/api/problems', '/api/submissions'] },
  roadmap: { chunks: ['RoadmapView'], endpoints: ['/api/roadmap', '/api/roadmap/progress'] },
  arena: { chunks: ['ArenaTournamentView'], endpoints: ['/api/arena/profile', '/api/leaderboard'] },
  sandbox: { chunks: ['CustomContestSandbox'], endpoints: ['/api/custom-contests'] },
  leaderboard: { chunks: ['LeaderboardView'], endpoints: ['/api/leaderboard', '/api/classes'] },
  submissions: { chunks: ['SubmissionsHistory'], endpoints: ['/api/submissions'] },
  badges: { chunks: ['BadgesView'], endpoints: ['/api/achievements'] },
  'hall-of-fame': { chunks: ['HallOfFameView'], endpoints: ['/api/hall-of-fame'] },
  'teacher-hall-of-fame': { chunks: ['HallOfFameView'], endpoints: ['/api/hall-of-fame'] },
  transcript: { chunks: ['StudentTranscriptView'], endpoints: ['/api/submissions', '/api/contests'] },

  // Teacher tab IDs (matching DesktopShell teacherNav)
  'contests-manage': { chunks: ['ContestManager'], endpoints: ['/api/contests', '/api/problems', '/api/classes'] },
  students: { chunks: ['StudentManager'], endpoints: ['/api/users', '/api/classes'] },
  'problems-manage': { chunks: ['ProblemManager'], endpoints: ['/api/problems'] },
  'roadmap-manage': { chunks: ['RoadmapManager'], endpoints: ['/api/roadmap/stages', '/api/roadmap/lessons', '/api/problems'] },
  'live-monitor': { chunks: ['LiveMonitor'], endpoints: ['/api/contests', '/api/classes'] },
  'anti-cheat': { chunks: ['PlagiarismView'], endpoints: ['/api/contests', '/api/submissions'] },
  classes: { chunks: ['ClassManager'], endpoints: ['/api/classes', '/api/users'] },
  'achievements-manage': { chunks: ['AchievementsManager'], endpoints: ['/api/achievements'] },
  statistics: { chunks: ['StatisticsView'], endpoints: ['/api/contests', '/api/submissions', '/api/classes'] },
  settings: { chunks: ['JudgeSettings'], endpoints: ['/api/settings', '/api/diagnostics'] },
};

const chunkPromises = new Map<ViewLoaderKey, Promise<any>>();
const resolvedExports = new Map<string, React.ComponentType<any>>();
let lastWorkspacePrefetchKey = '';

export function preloadChunk(key: ViewLoaderKey): Promise<any> {
  const existing = chunkPromises.get(key);
  if (existing) return existing;
  const p = viewLoaders[key]()
    .then((mod) => {
      for (const [expName, expVal] of Object.entries(mod)) {
        if (typeof expVal === 'function') {
          resolvedExports.set(`${key}:${expName}`, expVal as React.ComponentType<any>);
        }
      }
      return mod;
    })
    .catch((err) => {
      chunkPromises.delete(key);
      throw err;
    });
  chunkPromises.set(key, p);
  return p;
}

/**
 * Zero-Suspense-Flash lazy view wrapper:
 * - If the chunk was already preloaded by prefetchRoleWorkspace() or sidebar hover,
 *   renders the resolved component synchronously in the exact same commit (0ms, zero Suspense spinner!).
 * - Otherwise seamlessly falls back to React.lazy() inside <Suspense>.
 */
export function createPreloadableView<P extends object = any>(
  key: ViewLoaderKey,
  exportName: string
): React.ComponentType<P> {
  const LazyComp = React.lazy(() =>
    preloadChunk(key).then((m: any) => ({ default: m[exportName] }))
  );

  const PreloadableView: React.FC<P> = (props) => {
    const SyncComp = resolvedExports.get(`${key}:${exportName}`);
    if (SyncComp) {
      return React.createElement(SyncComp, props);
    }
    return React.createElement(LazyComp, props as any);
  };
  PreloadableView.displayName = `Preloadable(${exportName})`;
  return PreloadableView;
}

function preloadChunks(keys: ViewLoaderKey[]): void {
  for (const key of keys) {
    void preloadChunk(key).catch(() => {});
  }
}

function warmEndpoints(serverUrl: string, endpoints: string[]): void {
  const base = (serverUrl || '').replace(/\/+$/, '');
  if (!base || !getAccessToken()) return;
  for (const ep of endpoints) {
    void apiFetch(`${base}${ep}`).catch(() => {
      // Prefetch errors are silently ignored; active view handles error UI if needed
    });
  }
}

let activePrefetchTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleStaggeredPrefetch(tasks: Array<() => void>, batchSize = 2, stepDelayMs = 220): void {
  if (activePrefetchTimer !== null) {
    clearTimeout(activePrefetchTimer);
    activePrefetchTimer = null;
  }
  let index = 0;
  const runNextBatch = () => {
    const end = Math.min(index + batchSize, tasks.length);
    for (; index < end; index++) {
      try {
        tasks[index]();
      } catch {}
    }
    if (index < tasks.length) {
      activePrefetchTimer = setTimeout(runNextBatch, stepDelayMs);
    } else {
      activePrefetchTimer = null;
    }
  };
  // Defer initial background prefetch by 900ms so the active screen's own API & chunk
  // never contend with 15+ background requests on the browser's 6-connection HTTP/1.1 pool!
  activePrefetchTimer = setTimeout(runNextBatch, 900);
}

/**
 * Staggered background preloader for secondary JS chunks + core GET API data.
 * Waits for the active screen to finish its critical first-paint fetch before drip-feeding
 * secondary tabs in small batches so initial load stays fast on both LAN and Tunnel.
 */
export function prefetchRoleWorkspace(role: Role, serverUrl: string): void {
  const token = getAccessToken();
  if (!token || !serverUrl) return;

  const prefetchKey = `${role}::${serverUrl}::${getTokenFingerprint(token)}`;
  if (lastWorkspacePrefetchKey === prefetchKey) return;
  lastWorkspacePrefetchKey = prefetchKey;

  const base = (serverUrl || '').replace(/\/+$/, '');
  const chunks = role === 'host' ? TEACHER_CHUNKS : STUDENT_CHUNKS;
  const endpoints = role === 'host' ? TEACHER_ENDPOINTS : STUDENT_ENDPOINTS;

  const tasks: Array<() => void> = [];
  for (const ep of endpoints) {
    tasks.push(() => {
      if (!getAccessToken()) return;
      void apiFetch(`${base}${ep}`).catch(() => {});
    });
  }
  for (const key of chunks) {
    tasks.push(() => {
      void preloadChunk(key).catch(() => {});
    });
  }

  scheduleStaggeredPrefetch(tasks, 2, 220);
}

/**
 * Prefetches a specific tab's JS chunk and primary GET endpoints on sidebar hover (`onMouseEnter`).
 */
export function prefetchTab(tabId: string, role: Role, serverUrl: string): void {
  const entry = TAB_PREFETCH_MAP[tabId];
  if (!entry) return;
  preloadChunks(entry.chunks);
  if (role === 'host' && tabId === 'leaderboard') {
    warmEndpoints(serverUrl, ['/api/leaderboard', '/api/classes']);
    return;
  }
  warmEndpoints(serverUrl, entry.endpoints);
}
