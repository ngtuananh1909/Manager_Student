import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { apiFetch } from '../../lib/api';
import { liveFrameBus } from '../../lib/liveFrameBus';
import { Submission, BatchGradeProgress, Contest, Problem } from '../../types';
import { resolveProblemSubmission } from '../../lib/scoring';
import { useNetwork } from '../../context/NetworkContext';
import { VerdictBadge } from '../../components/VerdictBadge';
import { EmptyState, FilterBar } from '../../components/ui';
import { SubmissionResultPanel } from '../../components/shared';
import { UserAvatar3D, CodeforcesNameplate } from '../../components/UserAvatar3D';
import {
  Activity,
  Code,
  RefreshCw,
  X,
  Check,
  Copy,
  PlayCircle,
  StopCircle,
  Lock,
  Unlock,
  FileText,
  AlertTriangle,
  Search,
  ArrowUpDown,
  User as UserIcon,
  Zap,
  Eye,
  Tv,
  Table,
  Send,
  ShieldAlert,
  MessageSquare,
  Maximize2,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Clock,
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  Pin
} from 'lucide-react';
import { ConfirmModal } from '../../components/ui';

interface StudentScreenTileProps {
  student: StudentRow;
  serverUrl: string;
  isLocked: boolean;
  isHovered: boolean;
  hasActiveBurst: boolean;
  burstReason?: string;
  acBurst?: { problemCode: string; timestamp: number } | null;
  telemetryActiveWindow?: string;
  telemetryIsIdle?: boolean;
  hasTelemetry?: boolean;
  gridFps: number;
  isPaused: boolean;
  onMouseEnter: (userId: string) => void;
  onMouseLeave: (userId: string) => void;
  onInspect: (student: StudentRow) => void;
  onQuickAlert: (userId: string) => void;
  isPinned: boolean;
  onTogglePin: (userId: string) => void;
  onLock: (userId: string) => void;
  onUnlock: (userId: string) => void;
}

// Zero-Re-Render Memoized CCTV Tile: subscribes directly to liveFrameBus DOM updates (0 React re-renders per frame!)
const StudentScreenTile = React.memo<StudentScreenTileProps>(({
  student,
  serverUrl,
  isLocked,
  isHovered,
  hasActiveBurst,
  burstReason,
  acBurst,
  telemetryActiveWindow,
  telemetryIsIdle,
  hasTelemetry = false,
  gridFps,
  isPaused,
  onMouseEnter,
  onMouseLeave,
  onInspect,
  onQuickAlert,
  isPinned,
  onTogglePin,
  onLock,
  onUnlock
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const placeholderRef = useRef<HTMLDivElement | null>(null);
  const badgeRef = useRef<HTMLSpanElement | null>(null);
  const windowLabelRef = useRef<HTMLDivElement | null>(null);
  const lastFrameAtRef = useRef<number>(0);

  useEffect(() => {
    const unsubscribe = liveFrameBus.subscribe(student.userId, (entry) => {
      lastFrameAtRef.current = Date.now();
      if (imgRef.current) {
        imgRef.current.src = entry.url;
        imgRef.current.style.display = 'block';
      }
      if (placeholderRef.current) {
        placeholderRef.current.style.display = 'none';
      }
      if (badgeRef.current) {
        const kb = entry.bytes > 0 ? `${Math.max(1, Math.round(entry.bytes / 1024))} KB` : '';
        const fpsVal = entry.fps || gridFps;
        badgeRef.current.textContent = isPaused ? 'Tạm dừng' : `${fpsVal} FPS${kb ? ` • ${kb}` : ''}`;
      }
      if (windowLabelRef.current && entry.activeWindow && !hasActiveBurst) {
        windowLabelRef.current.textContent = entry.activeWindow;
      }
    });
    return unsubscribe;
  }, [student.userId, gridFps, isPaused, hasActiveBurst]);

  // Detect stale video stream when student is still online/sending telemetry
  useEffect(() => {
    if (isPaused) return;
    const timer = window.setInterval(() => {
      if (
        lastFrameAtRef.current > 0 &&
        Date.now() - lastFrameAtRef.current > 12000 &&
        (hasTelemetry || student.isOnline)
      ) {
        if (imgRef.current) imgRef.current.style.display = 'none';
        if (placeholderRef.current) placeholderRef.current.style.display = 'flex';
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [isPaused, hasTelemetry, student.isOnline]);

  const hasWarning = student.warningsCount > 0;
  const isSuspiciousWindow = Boolean(
    telemetryActiveWindow &&
    (telemetryActiveWindow.includes('RỜI') ||
      telemetryActiveWindow.includes('NGOÀI') ||
      telemetryActiveWindow.startsWith('⚠️'))
  );

  return (
    <div
      data-student-id={student.userId}
      data-testid={`cctv-tile-${student.userId}`}
      onMouseEnter={() => onMouseEnter(student.userId)}
      onMouseLeave={() => onMouseLeave(student.userId)}
      onClick={() => onInspect(student)}
      className={`cctv-card ${isLocked ? 'is-locked' : ''} ${hasWarning ? 'has-warning' : ''} ${(hasActiveBurst || isSuspiciousWindow || hasWarning) ? 'lm-alert-pulse-card' : ''}`}
      style={{
        position: 'relative',
        borderRadius: '10px',
        overflow: 'hidden',
        background: 'var(--ccj-surface-container, var(--bg-surface))',
        border: `1px solid ${(hasActiveBurst || isSuspiciousWindow || isLocked) ? 'var(--ccj-error, var(--accent-rose))' : isHovered ? 'var(--ccj-primary, var(--primary))' : 'var(--ccj-outline-variant, var(--border-subtle))'}`,
        cursor: 'pointer',
        transform: isHovered ? 'scale(1.03)' : 'none',
        transformOrigin: 'center center',
        willChange: 'transform',
        zIndex: isHovered ? 20 : (hasActiveBurst || acBurst) ? 15 : 1,
        boxShadow: isHovered
          ? '0 12px 28px rgba(0,0,0,0.28)'
          : (hasActiveBurst || isSuspiciousWindow)
          ? '0 0 18px rgba(239, 68, 68, 0.58)'
          : acBurst
          ? '0 0 18px rgba(16, 185, 129, 0.55)'
          : 'none',
        transition: 'transform 0.16s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.16s ease, border-color 0.16s ease'
      }}
    >
      {/* Header siêu mỏng */}
      <div style={{
        padding: '6px 10px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: 'var(--bg-surface-elevated)',
        borderBottom: '1px solid var(--border-subtle)',
        fontSize: '0.8rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden', minWidth: 0 }}>
          <span
            className={student.isOnline ? 'lm-radar-dot-pulse' : ''}
            data-testid={student.isOnline ? `radar-online-${student.userId}` : undefined}
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: student.isOnline ? 'var(--verdict-ac, #10b981)' : 'var(--text-muted)',
              flexShrink: 0,
              position: 'relative',
              display: 'inline-block'
            }}
          />
          <UserAvatar3D
            avatarUrl={student.avatarUrl}
            frameId={student.equippedCosmetics?.avatar_frame}
            name={student.fullName || student.userName}
            serverUrl={serverUrl}
            size="xs"
          />
          <span
            style={{ fontWeight: 600, color: 'var(--text-main)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden', minWidth: 0 }}
            title={`${student.fullName} (@${student.userName}) • IP: ${student.ip || 'LAN'}`}
          >
            <CodeforcesNameplate
              name={student.fullName}
              nameplateId={student.equippedCosmetics?.nameplate}
            />
          </span>
          {student.className && (
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', flexShrink: 0 }}>
              ({student.className})
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexShrink: 0 }}>
          {isLocked ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.68rem', fontWeight: 600, color: 'var(--status-wa-text)', background: 'var(--status-wa-bg)', padding: '1px 6px', borderRadius: '4px' }}>
              <Lock size={10} /> Khóa
            </span>
          ) : (
            <span
              className="tabular-nums"
              style={{
                fontSize: '0.74rem',
                fontWeight: 600,
                fontFamily: 'var(--font-mono)',
                color: student.totalScore > 0 ? 'var(--ccj-primary, var(--primary))' : 'var(--ccj-outline, var(--text-muted))',
                background: 'var(--ccj-surface-low, var(--bg-surface))',
                border: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
                padding: '1px 6px',
                borderRadius: '4px'
              }}
            >
              {student.totalScore}đ
            </span>
          )}
        </div>
      </div>

      {/* Khung hình 16:9 Stream (DOM-direct img src via liveFrameBus) */}
      <div style={{ position: 'relative', width: '100%', aspectRatio: '16 / 9', background: 'var(--ccj-surface-dim, #060E20)' }}>
        <img
          ref={imgRef}
          alt={`Màn hình ${student.fullName}`}
          style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'none' }}
        />
        <div
          ref={placeholderRef}
          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--ccj-on-surface-variant, var(--text-muted))', padding: '0 10px', textAlign: 'center' }}
        >
          <Tv size={24} opacity={0.4} />
          <span
            data-testid={`tile-stream-status-${student.userId}`}
            style={{
              fontSize: '0.7rem',
              marginTop: '5px',
              fontWeight: !isPaused && (hasTelemetry || student.isOnline) ? 600 : 400,
              color: !isPaused && (hasTelemetry || student.isOnline) ? 'var(--ccj-warning, var(--accent-amber))' : 'var(--ccj-outline, var(--text-muted))'
            }}
          >
            {isPaused
              ? 'Đã tạm dừng luồng'
              : hasTelemetry || student.isOnline
              ? 'Mất luồng hình · Telemetry vẫn nhận'
              : 'Chờ tín hiệu JPEG'}
          </span>
        </div>

        {/* Top-left: Minimal FPS + KB pill */}
        <span
          ref={badgeRef}
          className="tabular-nums"
          style={{
            position: 'absolute',
            top: '6px',
            left: '6px',
            background: 'rgba(0,0,0,0.68)',
            color: '#fff',
            padding: '2px 6px',
            borderRadius: '4px',
            fontSize: '0.62rem',
            fontWeight: 600,
            fontFamily: 'var(--font-mono)',
          }}
        >
          {isPaused ? 'Tạm dừng' : hasActiveBurst ? 'Burst' : telemetryIsIdle ? 'Idle' : `${gridFps} FPS`}
        </span>

        {/* Top-right: AC 100% badge */}
        {acBurst && (
          <div
            className="lm-ac-spark-badge"
            data-testid={`ac-mini-burst-${student.userId}`}
            style={{
              position: 'absolute',
              top: '6px',
              right: '6px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '3px 9px',
              borderRadius: '999px',
              background: 'var(--ccj-success-container, var(--status-ac-bg))',
              color: 'var(--ccj-success, var(--status-ac-text))',
              fontSize: '0.68rem',
              fontWeight: 600,
              border: '1px solid var(--ccj-success, var(--status-ac-border))',
              pointerEvents: 'none',
              zIndex: 6
            }}
          >
            AC 100%{acBurst.problemCode ? ` · ${acBurst.problemCode}` : ''}
          </div>
        )}

        {/* Bottom-left: Telemetry Window Pill */}
        <div
          ref={windowLabelRef}
          style={{
            position: 'absolute',
            bottom: '6px',
            left: '6px',
            maxWidth: '65%',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            fontSize: '0.65rem',
            fontWeight: 600,
            padding: '2px 6px',
            borderRadius: '4px',
            background: hasActiveBurst || isSuspiciousWindow ? 'rgba(239, 68, 68, 0.95)' : 'rgba(0, 0, 0, 0.75)',
            color: '#fff',
            border: hasActiveBurst || isSuspiciousWindow ? '1px solid #f87171' : '1px solid rgba(255,255,255,0.12)'
          }}
        >
          {hasActiveBurst
            ? (burstReason === 'PASTE_LARGE' ? 'VỪA DÁN CODE' : 'VỪA RỜI TAB')
            : isSuspiciousWindow
            ? 'RỜI PHÒNG THI'
            : student.deviceWarning
            ? 'KHÁC MÁY'
            : (telemetryActiveWindow || 'ChauCaoJudge')}
        </div>

        {/* Top-right Pinned indicator (always visible when pinned) */}
        {isPinned && !isHovered && (
          <div
            style={{
              position: 'absolute',
              top: '6px',
              right: '6px',
              background: 'rgba(245, 158, 11, 0.92)',
              color: '#0f172a',
              borderRadius: '999px',
              padding: '2px 6px',
              fontSize: '0.65rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
              zIndex: 4,
              boxShadow: '0 2px 8px rgba(0,0,0,0.35)'
            }}
          >
            <Pin size={10} /> GHIM
          </div>
        )}

        {/* Bottom-right: Hover Quick Actions */}
        {isHovered && (
          <div
            style={{
              position: 'absolute',
              bottom: '6px',
              right: '6px',
              display: 'flex',
              gap: '4px',
              zIndex: 5
            }}
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onTogglePin(student.userId)}
              style={{
                background: isPinned ? 'rgba(245, 158, 11, 0.95)' : 'rgba(15, 23, 42, 0.9)',
                border: isPinned ? 'none' : '1px solid rgba(255,255,255,0.2)',
                color: isPinned ? '#0f172a' : '#fbbf24',
                borderRadius: '4px',
                padding: '3px 7px',
                fontSize: '0.7rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '3px',
                fontWeight: 700
              }}
              title={isPinned ? 'Bỏ ghim học sinh' : 'Ghim học sinh lên đầu'}
            >
              <Pin size={12} />
            </button>
            <button
              type="button"
              onClick={() => onQuickAlert(student.userId)}
              style={{
                background: 'rgba(15, 23, 42, 0.9)',
                border: '1px solid rgba(255,255,255,0.2)',
                color: '#38bdf8',
                borderRadius: '4px',
                padding: '3px 7px',
                fontSize: '0.7rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '3px'
              }}
              title="Nhắc nhở học sinh"
            >
              <MessageSquare size={12} />
            </button>

            {isLocked ? (
              <button
                type="button"
                onClick={() => onUnlock(student.userId)}
                style={{
                  background: 'rgba(16, 185, 129, 0.9)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '4px',
                  padding: '3px 7px',
                  fontSize: '0.7rem',
                  cursor: 'pointer',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px'
                }}
                title="Mở khóa máy"
              >
                <Unlock size={12} />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onLock(student.userId)}
                style={{
                  background: 'rgba(239, 68, 68, 0.9)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '4px',
                  padding: '3px 7px',
                  fontSize: '0.7rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '3px'
                }}
                title="Khóa bài thi"
              >
                <Lock size={12} />
              </button>
            )}

            <button
              type="button"
              onClick={() => onInspect(student)}
              style={{
                background: 'rgba(99, 102, 241, 0.9)',
                border: 'none',
                color: '#fff',
                borderRadius: '4px',
                padding: '3px 7px',
                fontSize: '0.7rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '3px'
              }}
              title="Soi chi tiết 960×540 (lên tới 30 FPS)" 
            >
              <Maximize2 size={12} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
});

const FocusedScreenViewport = React.memo<{
  userId: string;
  fullName: string;
  focusFps: 6 | 15 | 30;
  onChangeFocusFps: (fps: 6 | 15 | 30) => void;
}>(({ userId, fullName, focusFps, onChangeFocusFps }) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const emptyRef = useRef<HTMLDivElement | null>(null);
  const metaRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const unsub = liveFrameBus.subscribe(userId, (entry) => {
      if (imgRef.current) {
        imgRef.current.src = entry.url;
        imgRef.current.style.display = 'block';
      }
      if (emptyRef.current) {
        emptyRef.current.style.display = 'none';
      }
      if (metaRef.current) {
        const kb = entry.bytes > 0 ? ` • ${Math.max(1, Math.round(entry.bytes / 1024))} KB` : '';
        metaRef.current.textContent = `LIVE ${entry.fps || focusFps} FPS HD (960×540 JPEG${kb})`;
      }
    });
    return unsub;
  }, [userId, focusFps]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        aspectRatio: '16 / 9',
        background: '#04060c',
        borderRadius: '8px',
        overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.1)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      <img
        ref={imgRef}
        alt={`Màn hình ${fullName}`}
        style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'none' }}
      />
      <div ref={emptyRef} style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
        <Tv size={48} opacity={0.3} style={{ marginBottom: '6px' }} />
        <div style={{ fontSize: '0.86rem' }}>Chưa nhận được tín hiệu hình ảnh từ máy thí sinh</div>
        <div style={{ fontSize: '0.74rem', opacity: 0.6 }}>Đảm bảo học sinh đã khởi động app và đang trong ca thi</div>
      </div>
      <div style={{ position: 'absolute', top: '8px', left: '8px', display: 'flex', alignItems: 'center', gap: '5px', background: 'rgba(0,0,0,0.72)', padding: '3px 8px', borderRadius: '14px', fontSize: '0.68rem', fontWeight: 600, color: '#fff' }}>
        <div className="live-indicator-dot" />
        <span ref={metaRef}>LIVE {focusFps} FPS HD (960×540 JPEG)</span>
      </div>
      <div
        style={{
          position: 'absolute',
          top: '8px',
          right: '8px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '2px',
          background: 'rgba(0,0,0,0.72)',
          border: '1px solid rgba(255,255,255,0.16)',
          borderRadius: '14px',
          padding: '2px'
        }}
        title="Chọn tốc độ khung hình khi soi chi tiết (lên tới 30 FPS)"
      >
        {([6, 15, 30] as const).map((opt) => (
          <button
            key={opt}
            type="button"
            data-testid={`monitor-focus-fps-${opt}`}
            onClick={() => onChangeFocusFps(opt)}
            style={{
              fontSize: '0.66rem',
              fontWeight: 700,
              padding: '2px 7px',
              borderRadius: '10px',
              border: 'none',
              cursor: 'pointer',
              background: focusFps === opt ? 'var(--primary)' : 'transparent',
              color: focusFps === opt ? '#fff' : 'rgba(255,255,255,0.75)'
            }}
          >
            {opt} FPS
          </button>
        ))}
      </div>
    </div>
  );
});

interface LiveProgress {
  currentTest: number;
  totalTests: number;
  lastTestStatus?: string;
  lastTestTime?: number;
  lastTestMemory?: number;
  details?: Array<{
    testIndex: number;
    name: string;
    status: string;
    time?: number;
    memory?: number;
  }>;
  message?: string;
}

interface StudentRow {
  userId: string;
  userName: string;
  fullName: string;
  className: string;
  avatarUrl?: string | null;
  equippedCosmetics?: Record<string, string | null> | null;
  isOnline: boolean;
  ip?: string;
  status: 'IN_PROGRESS' | 'LEFT' | 'COMPLETED' | 'NOT_STARTED';
  totalScore: number;
  maxPossibleScore: number;
  solvedCount: number;
  submittedCount: number;
  totalProblems: number;
  currentJudgingProblem?: string;
  warningsCount: number;
  deviceWarning?: { type: string; message: string; timestamp: string } | null;
  allowDifferentDevice?: boolean;
  deviceRegistered?: boolean;
  lastActivityTime?: string;
  problems: Array<{
    problemId: string;
    code: string;
    title: string;
    points: number;
    bestSubmission: Submission | null;
    latestSubmission: Submission | null;
    finalSubmission: Submission | null;
    finalScore: number;
    submissionCount: number;
    isJudging: boolean;
    judgingProgress?: LiveProgress | null;
  }>;
}

export const LiveMonitor: React.FC = () => {
  const { serverUrl, socket } = useNetwork();

  // Base data states
  const [contests, setContests] = useState<Contest[]>([]);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [selectedContestId, setSelectedContestId] = useState<string>('all');
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [attendanceList, setAttendanceList] = useState<any[]>([]);
  const [virtualSessions, setVirtualSessions] = useState<any[]>([]);
  const [queueStatus, setQueueStatus] = useState<{ queueLength: number; activeWorkers: number }>({ queueLength: 0, activeWorkers: 0 });
  const [liveProgressMap, setLiveProgressMap] = useState<Record<string, LiveProgress>>({});

  // Clean UI: 6 Interactive KPI Pills & Filters (including Pinned students)
  const [kpiFilter, setKpiFilter] = useState<'all' | 'pinned' | 'working' | 'submitted' | 'attention' | 'locked'>('all');
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`livemonitor_pins_${selectedContestId || 'all'}`);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  });
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`livemonitor_pins_${selectedContestId || 'all'}`);
      setPinnedIds(raw ? JSON.parse(raw) : []);
    } catch { setPinnedIds([]); }
  }, [selectedContestId]);
  const togglePinStudent = useCallback((userId: string) => {
    setPinnedIds(prev => {
      const next = prev.includes(userId) ? prev.filter(id => id !== userId) : [userId, ...prev];
      try { localStorage.setItem(`livemonitor_pins_${selectedContestId || 'all'}`, JSON.stringify(next)); } catch {}
      return next;
    });
  }, [selectedContestId]);
  const [searchQuery, setSearchQuery] = useState('');
  const [problemFilter, setProblemFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'score_desc' | 'name' | 'judging' | 'warnings' | 'recent'>('score_desc');

  // Settings & submission portal
  const [submissionsClosed, setSubmissionsClosed] = useState(false);
  const [batchProgress, setBatchProgress] = useState<BatchGradeProgress | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);

  // 2 View Modes: CCTV Grid (Lưới Màn Hình) & Scoreboard Matrix (Bảng Điểm & Bài Nộp)
  const [viewMode, setViewMode] = useState<'cctv' | 'matrix'>('cctv');
  const [gridFps, setGridFps] = useState<0.5 | 1 | 2 | 5 | 15 | 30>(1);
  const [focusFps, setFocusFps] = useState<6 | 15 | 30>(30);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [pageSize, setPageSize] = useState<12 | 16>(12);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [lockStates, setLockStates] = useState<Record<string, { isLocked: boolean; reason?: string; lockedAt?: number }>>({});
  const [studentPings, setStudentPings] = useState<Array<{ studentId: string; username: string; fullName: string; message: string; timestamp: number }>>([]);
  const [onlineUsersMap, setOnlineUsersMap] = useState<Record<string, any>>({});
  const [userCosmeticsMap, setUserCosmeticsMap] = useState<Record<string, { avatarUrl?: string | null; equippedCosmetics?: Record<string, string | null> | null }>>({});

  // Hover quick-actions & Radar Telemetry states
  const [hoveredStudentId, setHoveredStudentId] = useState<string | null>(null);
  const hoverDebounceTimerRef = useRef<any>(null);
  const selectedContestIdRef = useRef<string>(selectedContestId);
  selectedContestIdRef.current = selectedContestId;
  const lastSentPageIdsRef = useRef<string>('');
  const [telemetryMap, setTelemetryMap] = useState<Record<string, { isIdle?: boolean; activeWindow?: string; fps?: number; tier?: string }>>({});
  const [burstAlerts, setBurstAlerts] = useState<Record<string, { reason: string; details: string; timestamp: number }>>({});
  const [acBurstMap, setAcBurstMap] = useState<Record<string, { problemCode: string; timestamp: number }>>({});
  const acBurstTimersRef = useRef<Record<string, number>>({});
  useEffect(() => {
    return () => {
      Object.values(acBurstTimersRef.current).forEach(t => window.clearTimeout(t));
      acBurstTimersRef.current = {};
    };
  }, []);

  // Unified Student Inspector states (Thay thế 4 modal rời rạc)
  const [inspectStudent, setInspectStudent] = useState<StudentRow | null>(null);
  const [inspectorProblemId, setInspectorProblemId] = useState<string>('');
  const [inspectorRightTab, setInspectorRightTab] = useState<'tests' | 'code'>('tests');
  const [inspectorCustomMsg, setInspectorCustomMsg] = useState('');
  const [inspectorActionToast, setInspectorActionToast] = useState<string | null>(null);
  const [selectedTestIdx, setSelectedTestIdx] = useState<number | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Reset selected testcase when switching inspected student or problem
  useEffect(() => {
    setSelectedTestIdx(null);
  }, [inspectStudent?.userId, inspectorProblemId]);

  // Broadcast Modals (Toàn phòng)
  const [broadcastAlertModal, setBroadcastAlertModal] = useState(false);
  const [broadcastAlertMsg, setBroadcastAlertMsg] = useState('');
  const [broadcastAlertLevel, setBroadcastAlertLevel] = useState<'info' | 'warning' | 'urgent'>('warning');
  const [broadcastLockDialog, setBroadcastLockDialog] = useState(false);
  const [broadcastLockReason, setBroadcastLockReason] = useState('Giáo viên tạm dừng bài thi của toàn phòng thi');
  const [resetDeviceTarget, setResetDeviceTarget] = useState<{ userId: string; fullName: string } | null>(null);
  const [isResettingDevice, setIsResettingDevice] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [confirmActionBusy, setConfirmActionBusy] = useState(false);

  // Escape key dismissal for modals in LiveMonitor
  useEffect(() => {
    if (!inspectStudent && !broadcastAlertModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (broadcastAlertModal) setBroadcastAlertModal(false);
      else if (inspectStudent) setInspectStudent(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [inspectStudent, broadcastAlertModal]);

  // Load initial data
  useEffect(() => {
    fetchContests();
    fetchProblems();
    fetchSubmissions();
    fetchSettings();
    fetchOnlineUsers();
    (async () => {
      try {
        const res = await apiFetch(`${serverUrl}/api/users`);
        if (res.ok) {
          const list = await res.json();
          if (Array.isArray(list)) {
            const nextMap: Record<string, { avatarUrl?: string | null; equippedCosmetics?: Record<string, string | null> | null }> = {};
            for (const u of list) {
              if (u && u.id) {
                nextMap[String(u.id)] = {
                  avatarUrl: u.avatarUrl ?? null,
                  equippedCosmetics: u.equippedCosmetics ?? null
                };
              }
            }
            setUserCosmeticsMap(nextMap);
          }
        }
      } catch {}
    })();
  }, [serverUrl]);

  useEffect(() => {
    const onCosmeticsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail || !detail.userId) return;
      const uid = String(detail.userId);
      const nextEquipped = detail.equippedCosmetics || detail.equipped || null;
      setUserCosmeticsMap(prev => ({
        ...prev,
        [uid]: {
          avatarUrl: detail.avatarUrl !== undefined ? detail.avatarUrl : prev[uid]?.avatarUrl ?? null,
          equippedCosmetics: nextEquipped !== null ? nextEquipped : prev[uid]?.equippedCosmetics ?? null
        }
      }));
    };
    window.addEventListener('schooljudge:profile-cosmetics-updated', onCosmeticsUpdated);
    return () => window.removeEventListener('schooljudge:profile-cosmetics-updated', onCosmeticsUpdated);
  }, []);

  // When contest selection changes, fetch attendance & virtual sessions
  useEffect(() => {
    if (selectedContestId && selectedContestId !== 'all') {
      fetchContestAttendance(selectedContestId);
      fetchContestVirtualSessions(selectedContestId);
    } else {
      setAttendanceList([]);
      setVirtualSessions([]);
    }
  }, [selectedContestId, serverUrl]);

  // Socket.IO realtime listeners — DECOUPLED from selectedContestId so switching contests NEVER kicks teacher out of monitoring!
  useEffect(() => {
    if (!socket) return;

    const onSubCreated = (newSub: Submission) => {
      setSubmissions(prev => [newSub, ...prev]);
    };
    const onSubUpdate = (data: { id: string; status: any }) => {
      setSubmissions(prev => prev.map(s => s.id === data.id ? { ...s, status: data.status } : s));
    };
    const onSubProgress = (data: { id: string; currentTest: number; totalTests: number; lastTestStatus?: string; lastTestTime?: number; lastTestMemory?: number; details?: any[]; message?: string }) => {
      setLiveProgressMap(prev => ({
        ...prev,
        [data.id]: {
          currentTest: data.currentTest,
          totalTests: data.totalTests,
          lastTestStatus: data.lastTestStatus,
          lastTestTime: data.lastTestTime,
          lastTestMemory: data.lastTestMemory,
          details: data.details,
          message: data.message
        }
      }));
    };
    const onSubFinished = (finishedSub: Submission) => {
      setSubmissions(prev => prev.map(s => s.id === finishedSub.id ? finishedSub : s));
      setLiveProgressMap(prev => {
        const next = { ...prev };
        delete next[finishedSub.id];
        return next;
      });
      if (finishedSub?.userId && (finishedSub.status === 'AC' || Number(finishedSub.score) >= 100)) {
        const uid = String(finishedSub.userId);
        const code = String((finishedSub as any).problemCode || '');
        const now = Date.now();
        setAcBurstMap(prev => ({ ...prev, [uid]: { problemCode: code, timestamp: now } }));
        if (acBurstTimersRef.current[uid]) {
          window.clearTimeout(acBurstTimersRef.current[uid]);
        }
        acBurstTimersRef.current[uid] = window.setTimeout(() => {
          setAcBurstMap(prev => {
            const copy = { ...prev };
            if (copy[uid]?.timestamp === now) delete copy[uid];
            return copy;
          });
          delete acBurstTimersRef.current[uid];
        }, 3500);
      }
    };
    const onQueueStatus = (status: any) => setQueueStatus(status);
    const onSettingsUpdate = (newSettings: any) => {
      if (newSettings.submissionsClosed !== undefined) setSubmissionsClosed(newSettings.submissionsClosed);
    };
    const onAttendanceChanged = () => {
      const cid = selectedContestIdRef.current;
      if (cid && cid !== 'all') {
        fetchContestAttendance(cid);
      }
    };
    const onVirtualSessionUpdated = (vs: any) => {
      setVirtualSessions(prev => {
        const idx = prev.findIndex(item => item.id === vs.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = vs;
          return next;
        }
        return [vs, ...prev];
      });
    };
    const onBatchProgress = (progress: BatchGradeProgress) => {
      setBatchProgress(progress);
      if (progress.finished || progress.cancelled) {
        setBatchRunning(false);
        fetchSubmissions();
      }
    };

    // Zero-React-re-render binary JPEG screen frame handler -> pushes directly to liveFrameBus!
    const onIncomingFrame = (data: any) => {
      if (!data || !data.userId) return;
      liveFrameBus.pushFrame(data);
      if (data.burstReason) {
        setBurstAlerts(prev => ({
          ...prev,
          [data.userId]: {
            reason: data.burstReason,
            details: 'Phát hiện thao tác bất thường',
            timestamp: Date.now()
          }
        }));
      }
    };

    const onInitialFrames = (frames: any[]) => {
      if (!Array.isArray(frames)) return;
      for (const f of frames) {
        if (f && f.userId) {
          liveFrameBus.pushFrame(f);
        }
      }
    };

    const onMonitorConfig = (cfg: any) => {
      if (!cfg || typeof cfg !== 'object') return;
      if (cfg.fps === 0.5 || cfg.fps === 1 || cfg.fps === 2 || cfg.fps === 5 || cfg.fps === 15 || cfg.fps === 30) setGridFps(cfg.fps);
      if (cfg.focusFps === 6 || cfg.focusFps === 15 || cfg.focusFps === 30) setFocusFps(cfg.focusFps);
      if (typeof cfg.paused === 'boolean') setIsPaused(cfg.paused);
    };

    const onStudentBurst = (data: { studentId: string; reason: string; details: string; timestamp: number }) => {
      setBurstAlerts(prev => ({
        ...prev,
        [data.studentId]: {
          reason: data.reason,
          details: data.details,
          timestamp: data.timestamp || Date.now()
        }
      }));
    };

    const onTelemetryUpdate = (data: { userId: string; isIdle: boolean; activeWindow?: string }) => {
      setTelemetryMap(prev => ({
        ...prev,
        [data.userId]: {
          ...prev[data.userId],
          isIdle: data.isIdle,
          activeWindow: data.activeWindow
        }
      }));
    };

    const onAllLocks = (locks: Record<string, any>) => setLockStates(locks || {});
    const onLockUpdated = (data: { studentId: string; isLocked: boolean; reason?: string; lockedAt?: number }) => {
      setLockStates(prev => {
        if (data.isLocked) {
          return { ...prev, [data.studentId]: data };
        }
        const next = { ...prev };
        delete next[data.studentId];
        return next;
      });
    };
    const onStudentPing = (ping: { studentId: string; username: string; fullName: string; message: string; timestamp: number }) => {
      setStudentPings(prev => [ping, ...prev.slice(0, 19)]);
    };
    const onOnlineUpdate = (onlineList: any[]) => {
      const map: Record<string, any> = {};
      if (Array.isArray(onlineList)) {
        for (const u of onlineList) {
          if (u && u.userId) map[u.userId] = u;
        }
      }
      setOnlineUsersMap(map);
      const cid = selectedContestIdRef.current;
      if (cid && cid !== 'all') {
        fetchContestAttendance(cid);
      }
    };

    socket.on('submission:created', onSubCreated);
    socket.on('submission:update', onSubUpdate);
    socket.on('submission:progress', onSubProgress);
    socket.on('submission:finished', onSubFinished);
    socket.on('queue:status', onQueueStatus);
    socket.on('settings:update', onSettingsUpdate);
    socket.on('contest:attendance_changed', onAttendanceChanged);
    socket.on('virtual_session:updated', onVirtualSessionUpdated);
    socket.on('batch:grade:progress', onBatchProgress);
    socket.on('monitor:screen_frame', onIncomingFrame);
    socket.on('monitor:frame_received', onIncomingFrame);
    socket.on('monitor:initial_frames', onInitialFrames);
    socket.on('monitor:config', onMonitorConfig);
    socket.on('monitor:student_burst', onStudentBurst);
    socket.on('monitor:telemetry_update', onTelemetryUpdate);
    socket.on('monitor:all_lock_states', onAllLocks);
    socket.on('monitor:lock_updated', onLockUpdated);
    socket.on('student:ping_received', onStudentPing);
    socket.on('users:online_update', onOnlineUpdate);

    // Join Live Monitor room once per socket mount
    socket.emit('monitor:join');

    return () => {
      socket.emit('monitor:focus_student', { userId: null });
      socket.emit('monitor:unfocus_student');
      socket.emit('monitor:leave');
      socket.off('submission:created', onSubCreated);
      socket.off('submission:update', onSubUpdate);
      socket.off('submission:progress', onSubProgress);
      socket.off('submission:finished', onSubFinished);
      socket.off('queue:status', onQueueStatus);
      socket.off('settings:update', onSettingsUpdate);
      socket.off('contest:attendance_changed', onAttendanceChanged);
      socket.off('virtual_session:updated', onVirtualSessionUpdated);
      socket.off('batch:grade:progress', onBatchProgress);
      socket.off('monitor:screen_frame', onIncomingFrame);
      socket.off('monitor:frame_received', onIncomingFrame);
      socket.off('monitor:initial_frames', onInitialFrames);
      socket.off('monitor:config', onMonitorConfig);
      socket.off('monitor:student_burst', onStudentBurst);
      socket.off('monitor:telemetry_update', onTelemetryUpdate);
      socket.off('monitor:all_lock_states', onAllLocks);
      socket.off('monitor:lock_updated', onLockUpdated);
      socket.off('student:ping_received', onStudentPing);
      socket.off('users:online_update', onOnlineUpdate);
      liveFrameBus.clearAll();
      lastSentPageIdsRef.current = '';
    };
  }, [socket]);

  // Focus Modal: boost ONLY the inspected student to ~6 FPS (960x540 JPEG) on open, restore on close
  useEffect(() => {
    if (!socket) return;
    if (inspectStudent && inspectStudent.userId) {
      socket.emit('monitor:focus_student', { userId: inspectStudent.userId, studentId: inspectStudent.userId });
    } else {
      socket.emit('monitor:focus_student', { userId: null });
      socket.emit('monitor:unfocus_student');
    }
  }, [inspectStudent, socket]);

  const handleChangeGridFps = (nextFps: 0.5 | 1 | 2 | 5 | 15 | 30) => {
    setGridFps(nextFps);
    if (socket) {
      socket.emit('monitor:set_fps', { fps: nextFps });
    }
  };

  const handleChangeFocusFps = (nextFps: 6 | 15 | 30) => {
    setFocusFps(nextFps);
    if (socket) {
      socket.emit('monitor:set_focus_fps', { fps: nextFps });
    }
  };

  const handleTogglePaused = () => {
    setIsPaused(prev => {
      const next = !prev;
      if (socket) {
        socket.emit('monitor:set_paused', { paused: next });
      }
      return next;
    });
  };

  // Hover quick-actions state (local UI only — no extra FPS churn on grid hover)
  const handleCardMouseEnter = useCallback((studentId: string) => {
    if (hoverDebounceTimerRef.current) clearTimeout(hoverDebounceTimerRef.current);
    hoverDebounceTimerRef.current = setTimeout(() => {
      setHoveredStudentId(studentId);
    }, 120);
  }, []);

  const handleCardMouseLeave = useCallback((studentId: string) => {
    if (hoverDebounceTimerRef.current) clearTimeout(hoverDebounceTimerRef.current);
    setHoveredStudentId(prev => (prev === studentId ? null : prev));
  }, []);

  const fetchOnlineUsers = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/users/online`);
      if (res.ok) {
        const list = await res.json();
        const map: Record<string, any> = {};
        if (Array.isArray(list)) {
          for (const u of list) {
            if (u && u.userId) map[u.userId] = u;
          }
        }
        setOnlineUsersMap(map);
      }
    } catch (e) {}
  };

  const fetchContests = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/contests`);
      if (res.ok) setContests(await res.json());
    } catch (e) {}
  };

  const fetchProblems = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/problems`);
      if (res.ok) setProblems(await res.json());
    } catch (e) {}
  };

  const fetchSubmissions = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/submissions`);
      if (res.ok) setSubmissions(await res.json());
    } catch (e) {}
  };

  const fetchContestAttendance = async (contestId: string) => {
    try {
      const res = await apiFetch(`${serverUrl}/api/contests/${contestId}/attendance`);
      if (res.ok) setAttendanceList(await res.json());
    } catch (e) {}
  };

  const fetchContestVirtualSessions = async (contestId: string) => {
    try {
      const res = await apiFetch(`${serverUrl}/api/contests/${contestId}/virtual-sessions`);
      if (res.ok) setVirtualSessions(await res.json());
    } catch (e) {}
  };

  const fetchSettings = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/diagnostics`);
      if (res.ok) {
        const diag = await res.json();
        if (diag.settings && diag.settings.submissionsClosed !== undefined) {
          setSubmissionsClosed(!!diag.settings.submissionsClosed);
        }
      }
    } catch (e) {}
  };

  const handleToggleSubmissionPortal = async () => {
    try {
      const res = await apiFetch(`${serverUrl}/api/submissions/toggle-close`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setSubmissionsClosed(data.submissionsClosed);
      }
    } catch (e: any) {
      showToast('Không thể thay đổi cổng nộp bài: ' + e.message);
    }
  };

  const handleBatchGrade = async () => {
    if (batchRunning) return;
    setBatchRunning(true);
    setBatchProgress({ total: 0, done: 0, success: 0, errors: 0 });
    try {
      const res = await apiFetch(`${serverUrl}/api/grade-all`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ regrade: true, contestId: selectedContestId !== 'all' ? selectedContestId : undefined })
      });
      const data = await res.json();
      if (data.total === 0) {
        setBatchRunning(false);
        showToast(data.message || 'Không có bài nộp nào cần chấm.');
      }
    } catch (e: any) {
      setBatchRunning(false);
      showToast('Lỗi: ' + e.message);
    }
  };

  const handleCancelBatch = async () => {
    try {
      await apiFetch(`${serverUrl}/api/grade-all/cancel`, { method: 'DELETE' });
    } catch (e) {}
  };

  // ── ACTIVE CONTEST & PROBLEMS ──
  const activeContest = useMemo(() => {
    if (selectedContestId === 'all') return null;
    return contests.find(c => c.id === selectedContestId) || null;
  }, [contests, selectedContestId]);

  const activeContestProblems = useMemo(() => {
    if (activeContest) {
      const pIds = activeContest.problemIds || [];
      return pIds.map(pId => problems.find(p => p.id === pId || p.code === pId)).filter(Boolean) as Problem[];
    }
    return problems;
  }, [activeContest, problems]);

  const contestSubmissions = useMemo(() => {
    if (selectedContestId === 'all') return submissions;
    return submissions.filter(s => s.contestId === selectedContestId);
  }, [submissions, selectedContestId]);

  // ── STUDENT AGGREGATION ──
  const studentsList: StudentRow[] = useMemo(() => {
    const studentMap = new Map<string, {
      userId: string;
      userName: string;
      fullName: string;
      className: string;
      isOnline: boolean;
      ip?: string;
      status: 'IN_PROGRESS' | 'LEFT' | 'COMPLETED' | 'NOT_STARTED';
      warningsCount: number;
      deviceWarning?: { type: string; message: string; timestamp: string } | null;
      allowDifferentDevice?: boolean;
      deviceRegistered?: boolean;
      lastActivityTime?: string;
    }>();

    // 1. Attendance
    for (const att of attendanceList) {
      if (!att.userId) continue;
      const isOnline = !!onlineUsersMap[att.userId] || !!att.isOnline;
      const userIp = onlineUsersMap[att.userId]?.ip || att.ip || '';
      studentMap.set(att.userId, {
        userId: att.userId,
        userName: att.username || att.userId,
        fullName: att.fullName || att.name || att.username || att.userId,
        className: att.className || att.class || '',
        isOnline,
        ip: userIp,
        status: att.status === 'suspended' ? 'COMPLETED' : (isOnline ? 'IN_PROGRESS' : 'LEFT'),
        warningsCount: Number(att.tabViolations || att.warningsCount || 0),
        deviceWarning: att.deviceWarning || null,
        allowDifferentDevice: !!att.allowDifferentDevice,
        deviceRegistered: !!att.deviceRegistered,
        lastActivityTime: att.lastActiveAt || att.updatedAt
      });
    }

    // 2. Virtual Sessions
    for (const vs of virtualSessions) {
      if (!vs.userId) continue;
      const isOnline = !!onlineUsersMap[vs.userId] || vs.status === 'running';
      const existing = studentMap.get(vs.userId);
      const vsStatusMap: Record<string, 'IN_PROGRESS' | 'LEFT' | 'COMPLETED' | 'NOT_STARTED'> = {
        running: 'IN_PROGRESS', left: 'LEFT', completed: 'COMPLETED', timeout: 'COMPLETED', not_started: 'NOT_STARTED'
      };
      const vStatus = vsStatusMap[vs.status] || 'IN_PROGRESS';
      if (!existing) {
        studentMap.set(vs.userId, {
          userId: vs.userId,
          userName: vs.userName || vs.userId,
          fullName: vs.userName || vs.userId,
          className: '',
          isOnline,
          ip: onlineUsersMap[vs.userId]?.ip || '',
          status: vStatus,
          warningsCount: 0,
          lastActivityTime: vs.lastActiveAt || vs.createdAt
        });
      } else {
        existing.status = vStatus;
        if (isOnline) existing.isOnline = true;
        if (vs.lastActiveAt) existing.lastActivityTime = vs.lastActiveAt;
      }
    }

    // 3. Submissions
    for (const sub of contestSubmissions) {
      if (!sub.userId) continue;
      const isOnline = !!onlineUsersMap[sub.userId];
      if (!studentMap.has(sub.userId)) {
        studentMap.set(sub.userId, {
          userId: sub.userId,
          userName: sub.userName || sub.userId,
          fullName: sub.userFullName || sub.userName || sub.userId,
          className: sub.className || '',
          isOnline,
          ip: onlineUsersMap[sub.userId]?.ip || sub.ip || '',
          status: isOnline ? 'IN_PROGRESS' : 'LEFT',
          warningsCount: 0,
          lastActivityTime: sub.createdAt || sub.submittedAt
        });
      } else {
        const s = studentMap.get(sub.userId)!;
        if (isOnline) s.isOnline = true;
        if (!s.className && sub.className) s.className = sub.className;
        if (!s.fullName && (sub.userFullName || sub.userName)) s.fullName = sub.userFullName || sub.userName;
        const subTime = sub.createdAt || sub.submittedAt;
        if (subTime && (!s.lastActivityTime || new Date(subTime).getTime() > new Date(s.lastActivityTime).getTime())) {
          s.lastActivityTime = subTime;
        }
      }
    }

    // 4. Online users
    for (const [userId, onlineInfo] of Object.entries(onlineUsersMap)) {
      if (onlineInfo.role !== 'host' && !studentMap.has(userId)) {
        studentMap.set(userId, {
          userId,
          userName: onlineInfo.username || userId,
          fullName: onlineInfo.fullName || onlineInfo.username || userId,
          className: '',
          isOnline: true,
          ip: onlineInfo.ip || '',
          status: 'IN_PROGRESS',
          warningsCount: 0,
          lastActivityTime: new Date().toISOString()
        });
      }
    }

    // Build problem lookup maps in O(P) and group submissions by (userId, problemKey) in a SINGLE O(S) pass!
    // Eliminates O(U * 248) cartesian blow-up when selectedContestId === 'all'.
    const probById = new Map<string, Problem>();
    const probByCode = new Map<string, Problem>();
    for (let i = 0; i < problems.length; i += 1) {
      const p = problems[i];
      if (!p) continue;
      probById.set(p.id, p);
      if (p.code) probByCode.set(p.code.toUpperCase(), p);
    }

    const subsByUserAndProb = new Map<string, Map<string, Submission[]>>();
    for (let i = 0; i < contestSubmissions.length; i += 1) {
      const sub = contestSubmissions[i];
      if (!sub || !sub.userId) continue;
      const matchedProb = probById.get(sub.problemId) || (sub.problemCode ? probByCode.get(sub.problemCode.toUpperCase()) : undefined);
      const canonicalProbKey = matchedProb ? matchedProb.id : (sub.problemId || (sub.problemCode || '').toUpperCase());
      if (!canonicalProbKey) continue;
      let userMap = subsByUserAndProb.get(sub.userId);
      if (!userMap) {
        userMap = new Map();
        subsByUserAndProb.set(sub.userId, userMap);
      }
      let arr = userMap.get(canonicalProbKey);
      if (!arr) {
        arr = [];
        userMap.set(canonicalProbKey, arr);
      }
      arr.push(sub);
    }

    const result: StudentRow[] = [];
    const scoringMode = activeContest?.scoringMode || 'LIVE_BEST';
    const isAllContestsMode = !activeContest;
    const explicitContestProbs = isAllContestsMode ? [] : activeContestProblems;
    const maxContestScore = isAllContestsMode
      ? 100
      : (Math.round(explicitContestProbs.reduce((sum, p) => sum + (Number(p.points) || 100), 0) * 10) / 10 || 100);

    const buildProblemRow = (prob: Problem | undefined, probKey: string, probSubs: Submission[]) => {
      const problemResult = resolveProblemSubmission(probSubs, scoringMode);
      const finalSub = problemResult.finalSubmission;
      let bestSub: Submission | null = null;
      let judgingSub: Submission | null = null;
      for (let i = 0; i < probSubs.length; i += 1) {
        const cur = probSubs[i];
        if (!bestSub || (cur.score || 0) > (bestSub.score || 0)) bestSub = cur;
        if (!judgingSub && (cur.status === 'JUDGING' || cur.status === 'QUEUED' || cur.status === 'COMPILING')) {
          judgingSub = cur;
        }
      }
      const latestSub = probSubs.length > 0 ? probSubs[0] : null;
      const points = Number(prob?.points) || 100;
      const code = prob?.code || latestSub?.problemCode || probKey;
      const title = prob?.title || (latestSub as any)?.problemTitle || code;
      const isJudging = Boolean(judgingSub);
      return {
        problemId: prob?.id || probKey,
        code,
        title,
        points,
        bestSubmission: bestSub,
        latestSubmission: latestSub,
        finalSubmission: finalSub,
        finalScore: problemResult.finalScore,
        submissionCount: probSubs.length,
        isJudging,
        judgingProgress: judgingSub ? liveProgressMap[judgingSub.id] : null
      };
    };

    for (const [userId, base] of studentMap.entries()) {
      const userProbMap = subsByUserAndProb.get(userId);
      let totalEarnedScore = 0;
      let solvedCount = 0;
      let submittedCount = 0;
      let currentJudgingProblem: string | undefined = undefined;
      const problemRows: StudentRow['problems'] = [];

      if (isAllContestsMode) {
        // O(S_user): iterate ONLY problems this student actually touched!
        if (userProbMap) {
          for (const [probKey, probSubs] of userProbMap.entries()) {
            const prob = probById.get(probKey) || probByCode.get(probKey.toUpperCase());
            const row = buildProblemRow(prob, probKey, probSubs);
            submittedCount += 1;
            if (row.finalSubmission && (row.finalSubmission.status === 'AC' || row.finalScore >= row.points)) {
              solvedCount += 1;
            }
            totalEarnedScore += row.finalScore;
            if (row.isJudging && !currentJudgingProblem) currentJudgingProblem = row.code;
            problemRows.push(row);
          }
        }
      } else {
        for (let i = 0; i < explicitContestProbs.length; i += 1) {
          const prob = explicitContestProbs[i];
          const probSubs = userProbMap?.get(prob.id) || [];
          const row = buildProblemRow(prob, prob.id, probSubs);
          if (probSubs.length > 0) submittedCount += 1;
          if (row.finalSubmission && (row.finalSubmission.status === 'AC' || row.finalScore >= row.points)) {
            solvedCount += 1;
          }
          totalEarnedScore += row.finalScore;
          if (row.isJudging && !currentJudgingProblem) currentJudgingProblem = row.code;
          problemRows.push(row);
        }
      }

      const cosmetics = userCosmeticsMap[userId] || onlineUsersMap[userId] || null;
      result.push({
        ...base,
        avatarUrl: cosmetics?.avatarUrl ?? null,
        equippedCosmetics: cosmetics?.equippedCosmetics ?? null,
        totalScore: Math.round(totalEarnedScore * 10) / 10,
        maxPossibleScore: isAllContestsMode ? Math.max(100, problemRows.reduce((s, r) => s + r.points, 0)) : maxContestScore,
        solvedCount,
        submittedCount,
        totalProblems: isAllContestsMode ? problemRows.length : explicitContestProbs.length,
        currentJudgingProblem,
        problems: problemRows
      });
    }

    return result;
  }, [activeContestProblems, problems, contestSubmissions, attendanceList, virtualSessions, liveProgressMap, onlineUsersMap, userCosmeticsMap, activeContest]);

  // ── 5 INTERACTIVE KPI STATS ──
  const kpiStats = useMemo(() => {
    const total = studentsList.length;
    const working = studentsList.filter(s => s.isOnline && s.status === 'IN_PROGRESS').length;
    const submitted = studentsList.filter(s => s.submittedCount > 0 || !!s.currentJudgingProblem).length;
    const judging = studentsList.filter(s => !!s.currentJudgingProblem).length;
    const attention = studentsList.filter(s =>
      s.warningsCount > 0 ||
      !!s.deviceWarning ||
      !s.isOnline ||
      (telemetryMap[s.userId]?.activeWindow && (telemetryMap[s.userId]?.activeWindow?.includes('RỜI') || telemetryMap[s.userId]?.activeWindow?.startsWith('⚠️')))
    ).length;
    const locked = Object.keys(lockStates).length;
    const pendingPings = studentPings.length;

    return { total, working, submitted, judging, attention, locked, pendingPings };
  }, [studentsList, lockStates, studentPings, telemetryMap]);

  // ── FILTERED & SORTED STUDENTS ──
  const filteredStudents = useMemo(() => {
    return studentsList.filter(student => {
      // 1. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = student.fullName.toLowerCase().includes(q) || student.userName.toLowerCase().includes(q);
        const matchClass = student.className.toLowerCase().includes(q);
        if (!matchName && !matchClass) return false;
      }

      // 2. Interactive KPI Tab Filter
      if (kpiFilter === 'pinned') {
        if (!pinnedIds.includes(student.userId)) return false;
      } else if (kpiFilter === 'working') {
        if (!student.isOnline || student.status !== 'IN_PROGRESS') return false;
      } else if (kpiFilter === 'submitted') {
        if (student.submittedCount === 0 && !student.currentJudgingProblem) return false;
      } else if (kpiFilter === 'attention') {
        const isSuspicious = telemetryMap[student.userId]?.activeWindow && (
          telemetryMap[student.userId]?.activeWindow?.includes('RỜI') ||
          telemetryMap[student.userId]?.activeWindow?.startsWith('⚠️')
        );
        const hasWarning = student.warningsCount > 0 || !!student.deviceWarning || !student.isOnline || isSuspicious;
        if (!hasWarning) return false;
      } else if (kpiFilter === 'locked') {
        const isLocked = !!lockStates[student.userId]?.isLocked || studentPings.some(p => p.studentId === student.userId);
        if (!isLocked) return false;
      }

      // 3. Problem Filter
      if (problemFilter !== 'all') {
        const hasProb = student.problems.some(p => (p.problemId === problemFilter || p.code === problemFilter) && p.submissionCount > 0);
        if (!hasProb) return false;
      }

      return true;
    }).sort((a, b) => {
      const aPinned = pinnedIds.includes(a.userId) ? 1 : 0;
      const bPinned = pinnedIds.includes(b.userId) ? 1 : 0;
      if (aPinned !== bPinned) return bPinned - aPinned;
      if (sortBy === 'name') return a.fullName.localeCompare(b.fullName, 'vi');
      if (sortBy === 'score_desc') return b.totalScore - a.totalScore;
      if (sortBy === 'judging') {
        if (a.currentJudgingProblem && !b.currentJudgingProblem) return -1;
        if (!a.currentJudgingProblem && b.currentJudgingProblem) return 1;
        return b.totalScore - a.totalScore;
      }
      if (sortBy === 'warnings') return b.warningsCount - a.warningsCount;
      if (sortBy === 'recent') {
        const timeA = a.lastActivityTime ? new Date(a.lastActivityTime).getTime() : 0;
        const timeB = b.lastActivityTime ? new Date(b.lastActivityTime).getTime() : 0;
        return timeB - timeA;
      }
      return 0;
    });
  }, [studentsList, searchQuery, kpiFilter, problemFilter, sortBy, lockStates, studentPings, telemetryMap, pinnedIds]);

  // CCTV Pagination (12 or 16 screens/page) & server page subscription sync (saves 90% bandwidth for off-page PCs!)
  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedStudents = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredStudents.slice(start, start + pageSize);
  }, [filteredStudents, safeCurrentPage, pageSize]);

  useEffect(() => {
    if (!socket) return;
    const pageIds = viewMode === 'cctv' ? paginatedStudents.map(s => s.userId) : [];
    const signature = pageIds.join(',');
    if (signature === lastSentPageIdsRef.current) return;
    lastSentPageIdsRef.current = signature;
    socket.emit('monitor:set_page_users', { userIds: pageIds });
  }, [socket, viewMode, paginatedStudents]);

  // Remote Lock / Unlock / Alert handlers
  const handleLockStudent = (studentId: string, reason?: string) => {
    if (!socket) return;
    const r = reason || 'Giáo viên tạm dừng bài làm để kiểm tra';
    socket.emit('teacher:lock_student', { studentId, reason: r });
    setLockStates(prev => ({
      ...prev,
      [studentId]: { isLocked: true, reason: r, lockedAt: Date.now() }
    }));
    showToast('Đã khóa bài làm của thí sinh');
  };

  const handleUnlockStudent = (studentId: string) => {
    if (!socket) return;
    socket.emit('teacher:unlock_student', { studentId });
    setLockStates(prev => {
      const next = { ...prev };
      delete next[studentId];
      return next;
    });
    showToast('Đã mở khóa cho thí sinh tiếp tục làm bài');
  };

  const handleBroadcastUnlock = () => {
    if (!socket) return;
    setConfirmAction({
      title: 'Mở Khóa Toàn Bộ Phòng Thi',
      message: 'Xác nhận MỞ KHÓA TOÀN BỘ PHÒNG THI?',
      onConfirm: () => {
        socket.emit('teacher:broadcast_unlock');
        setLockStates({});
        showToast('Đã mở khóa toàn bộ phòng thi');
      }
    });
  };

  const handleConfirmBroadcastLock = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!socket) return;
    const reason = broadcastLockReason.trim() || 'Giáo viên tạm dừng bài thi của toàn phòng thi';
    socket.emit('teacher:broadcast_lock', { reason });
    setLockStates(prev => {
      const next = { ...prev };
      studentsList.forEach(s => {
        next[s.userId] = { isLocked: true, reason, lockedAt: Date.now() };
      });
      return next;
    });
    setBroadcastLockDialog(false);
    showToast('Đã tạm khóa toàn bộ phòng thi');
  };

  const handleBroadcastAlertSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket || !broadcastAlertMsg.trim()) return;
    socket.emit('teacher:send_alert', {
      studentId: undefined, // Toàn phòng
      message: broadcastAlertMsg.trim(),
      level: broadcastAlertLevel
    });
    setBroadcastAlertModal(false);
    setBroadcastAlertMsg('');
    showToast('Đã gửi tin nhắn tới toàn phòng thi');
  };

  const handleSendQuickAlert = (studentId: string, message: string, level: 'info' | 'warning' | 'urgent' = 'warning') => {
    if (!socket || !message.trim()) return;
    socket.emit('teacher:send_alert', {
      studentId,
      message: message.trim(),
      level
    });
    showToast('Đã gửi cảnh báo tới thí sinh');
  };

  const handleReopenStudent = (studentId: string, studentName?: string) => {
    if (!selectedContestId || selectedContestId === 'all') {
      showToast('Vui lòng chọn một kỳ thi cụ thể.');
      return;
    }
    const name = studentName || studentId;
    setConfirmAction({
      title: 'Mở Lại Bài Thi Thật',
      message: `Xác nhận phân quyền cho thí sinh "${name}" được làm lại bài thi thật?`,
      onConfirm: async () => {
        const res = await apiFetch(`${serverUrl}/api/contests/${selectedContestId}/reopen`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: studentId })
        });
        if (res.ok) {
          showToast(`✓ Đã mở lại quyền thi thật cho "${name}".`);
          fetchContestAttendance(selectedContestId);
          fetchSubmissions();
        } else {
          const err = await res.json().catch(() => ({}));
          showToast(err.error || 'Lỗi khi mở lại bài thi.');
        }
      }
    });
  };

  const handleAllowDifferentDevice = (userId: string, fullName: string) => {
    if (!selectedContestId || selectedContestId === 'all') return;
    setConfirmAction({
      title: 'Cho Phép Đổi Máy Thi',
      message: `Xác nhận CHO PHÉP MÁY KHÁC cho "${fullName}"?\nDùng khi máy học sinh bị hỏng phần cứng.`,
      onConfirm: async () => {
        const res = await apiFetch(`${serverUrl}/api/contests/${selectedContestId}/attendance/${userId}/allow-different-device`, { method: 'POST' });
        if (res.ok) {
          showToast(`✓ Đã duyệt đổi máy cho "${fullName}".`);
          fetchContestAttendance(selectedContestId);
        } else {
          const err = await res.json().catch(() => ({}));
          showToast(err.error || 'Lỗi khi duyệt đổi máy.');
        }
      }
    });
  };

  const handleResetDevice = (userId: string, fullName: string) => {
    setResetDeviceTarget({ userId, fullName });
  };

  const executeResetDevice = async () => {
    if (!resetDeviceTarget) return;
    const { userId, fullName } = resetDeviceTarget;
    setIsResettingDevice(true);
    try {
      const res = await apiFetch(`${serverUrl}/api/users/${userId}/reset-device`, { method: 'POST' });
      if (res.ok) {
        showToast(`✓ Đã đặt lại thông tin thiết bị cho "${fullName}".`);
        if (selectedContestId && selectedContestId !== 'all') fetchContestAttendance(selectedContestId);
      }
      setResetDeviceTarget(null);
    } catch (e: any) {
      showToast('Lỗi: ' + e.message);
    } finally {
      setIsResettingDevice(false);
    }
  };

  const showToast = (msg: string) => {
    setInspectorActionToast(msg);
    setTimeout(() => setInspectorActionToast(null), 3000);
  };

  // Open Unified Inspector for student
  const openUnifiedInspector = (student: StudentRow, defaultProbId?: string) => {
    setInspectStudent(student);
    const targetProb = defaultProbId || (student.problems.length > 0 ? student.problems[0].problemId : '');
    setInspectorProblemId(targetProb);
    setInspectorRightTab('tests');
    setInspectorCustomMsg('');
    setSelectedTestIdx(null);
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  // Inspector active selected problem
  const activeInspectorProblem = useMemo(() => {
    if (!inspectStudent) return null;
    return inspectStudent.problems.find(p => p.problemId === inspectorProblemId) || inspectStudent.problems[0] || null;
  }, [inspectStudent, inspectorProblemId]);

  return (
    <div style={{ flex: 1, padding: '16px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>

      {/* Top Command Bar: consolidated into 2 clean rows */}
      <div className="glass-panel" style={{ padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}>

        {/* Row 1: Contest selector, submission portal, regrade, and room-wide actions */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', paddingBottom: '10px', borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
              <Activity size={17} style={{ color: 'var(--accent-emerald)' }} />
              <span style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-main)' }}>
                Giám sát thi LAN
              </span>
            </div>

            <select
              className="input-field"
              value={selectedContestId}
              onChange={e => setSelectedContestId(e.target.value)}
              style={{ fontWeight: 600, fontSize: '0.8rem', padding: '4px 8px', minWidth: '185px', maxWidth: '250px', color: 'var(--accent-cyan)' }}
            >
              <option value="all">-- Tất cả kỳ thi & phòng thi --</option>
              {contests.map(c => (
                <option key={c.id} value={c.id}>
                  {c.title} ({c.mode === 'offline' ? 'LAN' : 'Online'} • {c.status === 'running' ? 'Đang thi' : 'Đã kết thúc'})
                </option>
              ))}
            </select>

            <button
              onClick={handleToggleSubmissionPortal}
              className="btn btn-sm"
              style={{
                background: submissionsClosed ? 'rgba(244,63,94,0.15)' : 'rgba(16,185,129,0.15)',
                border: `1px solid ${submissionsClosed ? 'rgba(244,63,94,0.4)' : 'rgba(16,185,129,0.4)'}`,
                color: submissionsClosed ? '#f87171' : '#34d399',
                fontSize: '0.74rem',
                padding: '4px 9px',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}
              title="Đóng / mở nhận bài nộp"
            >
              {submissionsClosed ? <Lock size={12} /> : <Unlock size={12} />}
              {submissionsClosed ? 'Cổng: Khóa' : 'Cổng: Mở'}
            </button>

            {batchRunning ? (
              <button
                className="btn btn-danger btn-sm"
                onClick={handleCancelBatch}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 9px', fontSize: '0.74rem', fontWeight: 600, whiteSpace: 'nowrap' }}
              >
                <StopCircle size={12} /> Dừng chấm
              </button>
            ) : (
              <button
                className="btn btn-primary btn-sm"
                onClick={handleBatchGrade}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 9px', fontSize: '0.74rem', fontWeight: 600, whiteSpace: 'nowrap' }}
                title="Chấm lại toàn bộ bài nộp"
              >
                <PlayCircle size={12} /> Chấm lại
              </button>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.73rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
              <span>LAN Live</span>
              {queueStatus.queueLength > 0 && (
                <span style={{ color: 'var(--accent-amber)', fontWeight: 600 }}>• Đợi: {queueStatus.queueLength}</span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setBroadcastAlertModal(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', padding: '4px 10px', whiteSpace: 'nowrap', color: '#60a5fa', borderColor: 'rgba(96,165,250,0.4)' }}
            >
              <Send size={12} /> Nhắn toàn phòng
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setBroadcastLockDialog(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', padding: '4px 10px', whiteSpace: 'nowrap', color: '#f87171', borderColor: 'rgba(239,68,68,0.4)' }}
            >
              <Lock size={12} /> Khóa toàn phòng
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={handleBroadcastUnlock}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.74rem', padding: '4px 10px', whiteSpace: 'nowrap', color: '#34d399', borderColor: 'rgba(52,211,153,0.4)' }}
            >
              <Unlock size={12} /> Mở toàn phòng
            </button>
          </div>
        </div>

        {/* Row 2: Interactive KPI filter pills, search, sort, CCTV stream controls, and view toggle */}
        <div style={{ marginTop: '10px', borderRadius: '8px', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
          <FilterBar
            actions={
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', width: '140px' }}>
                  <Search size={13} style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    className="input-field"
                    placeholder="Tìm tên, lớp"
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    style={{ paddingLeft: '26px', fontSize: '0.76rem', height: '29px' }}
                  />
                </div>

                <select
                  className="input-field"
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value as any)}
                  style={{ fontSize: '0.76rem', padding: '3px 7px', height: '29px', width: '120px' }}
                >
                  <option value="score_desc">Điểm cao → thấp</option>
                  <option value="judging">Đang chấm trước</option>
                  <option value="warnings">Nhiều cảnh báo</option>
                  <option value="name">Tên A → Z</option>
                  <option value="recent">Mới hoạt động</option>
                </select>

                {/* CCTV Bandwidth Controls: FPS (0.5 / 1 / 2) + Pause + Page Size (12 / 16) */}
                {viewMode === 'cctv' && (
                  <div
                    data-testid="live-monitor-fps-toolbar"
                    style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'nowrap' }}
                  >
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '2px',
                        background: 'var(--bg-surface-elevated)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '6px',
                        padding: '2px'
                      }}
                      title="Tốc độ khung hình lưới CCTV (hỗ trợ tối đa 30 FPS; mặc định 1 FPS để siêu mượt 50–100 máy)"
                    >
                      {([0.5, 1, 2, 5, 15, 30] as const).map((fpsOpt) => (
                        <button
                          key={fpsOpt}
                          type="button"
                          data-testid={`monitor-fps-${fpsOpt}`}
                          onClick={() => handleChangeGridFps(fpsOpt)}
                          style={{
                            fontSize: '0.71rem',
                            fontWeight: 600,
                            padding: '2px 6px',
                            borderRadius: '4px',
                            border: 'none',
                            whiteSpace: 'nowrap',
                            cursor: 'pointer',
                            background: gridFps === fpsOpt ? 'var(--primary)' : 'transparent',
                            color: gridFps === fpsOpt ? '#fff' : 'var(--text-secondary)'
                          }}
                        >
                          {fpsOpt} FPS
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      data-testid="monitor-pause-btn"
                      className={`btn btn-sm ${isPaused ? 'btn-primary' : 'btn-outline'}`}
                      onClick={handleTogglePaused}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.73rem', height: '29px', padding: '0 8px', whiteSpace: 'nowrap' }}
                      title={isPaused ? 'Tiếp tục nhận luồng màn hình' : 'Tạm dừng toàn bộ luồng màn hình'}
                    >
                      {isPaused ? <><Play size={12} /> Tiếp tục</> : <><Pause size={12} /> Tạm dừng</>}
                    </button>

                    <select
                      data-testid="monitor-pagesize-select"
                      className="input-field"
                      value={pageSize}
                      onChange={(e) => {
                        setPageSize(Number(e.target.value) === 16 ? 16 : 12);
                        setCurrentPage(1);
                      }}
                      style={{ fontSize: '0.74rem', padding: '2px 6px', height: '29px', width: '92px' }}
                      title="Số màn hình trên mỗi trang CCTV"
                    >
                      <option value={12}>12 máy/tr</option>
                      <option value={16}>16 máy/tr</option>
                    </select>
                  </div>
                )}

                {/* View mode switcher: CCTV Grid & Scoreboard Matrix */}
                <div style={{ display: 'flex', background: 'var(--bg-surface-elevated)', padding: '2px', borderRadius: '6px', border: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    className={`linear-tab ${viewMode === 'cctv' ? 'active' : ''}`}
                    onClick={() => setViewMode('cctv')}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.74rem', padding: '3px 8px', whiteSpace: 'nowrap' }}
                    title="Xem lưới màn hình camera phòng máy"
                  >
                    <Tv size={13} /> <span>Lưới</span>
                  </button>
                  <button
                    type="button"
                    className={`linear-tab ${viewMode === 'matrix' ? 'active' : ''}`}
                    onClick={() => setViewMode('matrix')}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.74rem', padding: '3px 8px', whiteSpace: 'nowrap' }}
                    title="Xem bảng ma trận điểm và bài nộp"
                  >
                    <Table size={13} /> <span>Bảng điểm</span>
                  </button>
                </div>
              </div>
            }
          >
            <button
              type="button"
              onClick={() => setKpiFilter('all')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 9px',
                borderRadius: '6px',
                fontSize: '0.74rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                background: kpiFilter === 'all' ? 'var(--primary)' : 'rgba(255,255,255,0.04)',
                color: kpiFilter === 'all' ? '#fff' : 'var(--text-secondary)',
                border: `1px solid ${kpiFilter === 'all' ? 'var(--primary)' : 'var(--border-subtle)'}`,
                transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease'
              }}
            >
              Tất cả ({kpiStats.total})
            </button>

            <button
              type="button"
              onClick={() => setKpiFilter('working')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 9px',
                borderRadius: '6px',
                fontSize: '0.74rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                background: kpiFilter === 'working' ? 'rgba(16, 185, 129, 0.25)' : 'rgba(255,255,255,0.04)',
                color: kpiFilter === 'working' ? '#34d399' : 'var(--text-secondary)',
                border: `1px solid ${kpiFilter === 'working' ? 'rgba(16, 185, 129, 0.5)' : 'var(--border-subtle)'}`,
                transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease'
              }}
            >
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }} />
              Đang làm ({kpiStats.working})
            </button>

            <button
              type="button"
              onClick={() => setKpiFilter('submitted')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 9px',
                borderRadius: '6px',
                fontSize: '0.74rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                background: kpiFilter === 'submitted' ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255,255,255,0.04)',
                color: kpiFilter === 'submitted' ? '#38bdf8' : 'var(--text-secondary)',
                border: `1px solid ${kpiFilter === 'submitted' ? 'rgba(56, 189, 248, 0.4)' : 'var(--border-subtle)'}`,
                transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease'
              }}
            >
              Đã nộp ({kpiStats.submitted})
              {kpiStats.judging > 0 && <RefreshCw size={11} className="animate-spin" color="#f59e0b" />}
            </button>

            <button
              type="button"
              onClick={() => setKpiFilter('attention')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 9px',
                borderRadius: '6px',
                fontSize: '0.74rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                background: kpiFilter === 'attention' ? 'rgba(245, 158, 11, 0.25)' : kpiStats.attention > 0 ? 'rgba(245, 158, 11, 0.08)' : 'rgba(255,255,255,0.04)',
                color: kpiStats.attention > 0 ? '#fbbf24' : 'var(--text-secondary)',
                border: `1px solid ${kpiFilter === 'attention' ? '#f59e0b' : kpiStats.attention > 0 ? 'rgba(245, 158, 11, 0.35)' : 'var(--border-subtle)'}`,
                transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease'
              }}
            >
              Cần chú ý ({kpiStats.attention})
            </button>

            <button
              type="button"
              onClick={() => setKpiFilter('pinned')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 9px',
                borderRadius: '6px',
                fontSize: '0.74rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                background: kpiFilter === 'pinned' ? 'rgba(245, 158, 11, 0.25)' : pinnedIds.length > 0 ? 'rgba(245, 158, 11, 0.1)' : 'rgba(255,255,255,0.04)',
                color: pinnedIds.length > 0 ? '#fbbf24' : 'var(--text-secondary)',
                border: `1px solid ${kpiFilter === 'pinned' ? '#f59e0b' : pinnedIds.length > 0 ? 'rgba(245, 158, 11, 0.38)' : 'var(--border-subtle)'}`,
                transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease'
              }}
            >
              <Pin size={11} />
              Đã ghim ({pinnedIds.filter(id => studentsList.some(s => s.userId === id)).length})
            </button>

            <button
              type="button"
              onClick={() => setKpiFilter('locked')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 9px',
                borderRadius: '6px',
                fontSize: '0.74rem',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                background: kpiFilter === 'locked' ? 'rgba(239, 68, 68, 0.3)' : kpiStats.locked > 0 ? 'rgba(239, 68, 68, 0.1)' : 'rgba(255,255,255,0.04)',
                color: kpiStats.locked > 0 ? '#f87171' : 'var(--text-secondary)',
                border: `1px solid ${kpiFilter === 'locked' ? '#ef4444' : kpiStats.locked > 0 ? 'rgba(239, 68, 68, 0.4)' : 'var(--border-subtle)'}`,
                transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease'
              }}
            >
              <Lock size={12} /> Bị khóa ({kpiStats.locked})
              {kpiStats.pendingPings > 0 && (
                <span style={{ background: '#ef4444', color: '#fff', fontSize: '0.65rem', padding: '1px 5px', borderRadius: '4px' }}>
                  Cứu hộ {kpiStats.pendingPings}
                </span>
              )}
            </button>
          </FilterBar>
        </div>
      </div>

      {/* ── BANNER XIN CỨU HỘ MỞ KHÓA REALTIME ── */}
      {studentPings.length > 0 && (
        <div style={{
          background: 'linear-gradient(90deg, rgba(239,68,68,0.2) 0%, rgba(245,158,11,0.2) 100%)',
          border: '1px solid rgba(239,68,68,0.45)',
          borderRadius: '8px',
          padding: '8px 14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldAlert size={16} color="#ef4444" />
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#fca5a5' }}>
              Yêu cầu mở khóa:
            </span>
            <span style={{ fontSize: '0.82rem', color: '#fff' }}>
              <strong>{studentPings[0].fullName}</strong> ({studentPings[0].username}): "{studentPings[0].message}"
            </span>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                handleUnlockStudent(studentPings[0].studentId);
                setStudentPings(prev => prev.slice(1));
              }}
              style={{ background: 'var(--verdict-ac)', color: '#fff', fontWeight: 600, fontSize: '0.74rem', padding: '3px 10px' }}
            >
              <Unlock size={12} style={{ marginRight: '4px' }} /> Mở Khóa Ngay
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setStudentPings(prev => prev.slice(1))}
              style={{ fontSize: '0.74rem', padding: '3px 8px' }}
            >
              Bỏ qua
            </button>
          </div>
        </div>
      )}

      {/* ── NỘI DUNG CHÍNH: CHẾ ĐỘ 1 (CCTV GRID) HOẶC CHẾ ĐỘ 2 (SCOREBOARD MATRIX) ── */}
      {filteredStudents.length === 0 ? (
        <div className="glass-card">
          <EmptyState
            icon={<UserIcon size={22} />}
            title="Không tìm thấy thí sinh phù hợp"
            description="Thử chuyển bộ lọc về &quot;Tất cả&quot; hoặc thay đổi từ khóa tìm kiếm."
          />
        </div>
      ) : viewMode === 'cctv' ? (
        /* ── VIEW 1: LƯỚI MÀN HÌNH CCTV ZERO-RE-RENDER (BINARY JPEG + PHÂN TRANG) ── */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <style>{`
            @keyframes lmRadarSonar {
              0% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.72); }
              70% { box-shadow: 0 0 0 8px rgba(16, 185, 129, 0); }
              100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
            }
            @keyframes lmAlertPulseBorder {
              0%, 100% { box-shadow: 0 0 0 1px rgba(239, 68, 68, 0.65), 0 0 14px rgba(239, 68, 68, 0.45); }
              50% { box-shadow: 0 0 0 2px rgba(248, 113, 113, 0.95), 0 0 26px rgba(239, 68, 68, 0.78); }
            }
            @keyframes lmAcSparkPop {
              0% { transform: scale(0.55) rotateY(-28deg); opacity: 0; }
              22% { transform: scale(1.08) rotateY(8deg); opacity: 1; }
              36% { transform: scale(1) rotateY(0deg); opacity: 1; }
              85% { transform: scale(1) translateY(0); opacity: 1; }
              100% { transform: scale(0.92) translateY(-6px); opacity: 0; }
            }
            .lm-radar-dot-pulse {
              animation: lmRadarSonar 2.1s cubic-bezier(0.22, 1, 0.36, 1) infinite;
            }
            .lm-alert-pulse-card {
              animation: lmAlertPulseBorder 1.5s ease-in-out infinite;
            }
            .lm-ac-spark-badge {
              animation: lmAcSparkPop 3.5s cubic-bezier(0.22, 1, 0.36, 1) forwards;
              transform-style: preserve-3d;
            }
            html[data-ui-3d="off"] .lm-radar-dot-pulse,
            html[data-ui-3d="off"] .lm-alert-pulse-card,
            html[data-ui-3d="off"] .lm-ac-spark-badge,
            html[data-reduced-motion="true"] .lm-radar-dot-pulse,
            html[data-reduced-motion="true"] .lm-alert-pulse-card,
            html[data-reduced-motion="true"] .lm-ac-spark-badge {
              animation: none !important;
            }
            @media (prefers-reduced-motion: reduce) {
              .lm-radar-dot-pulse, .lm-alert-pulse-card, .lm-ac-spark-badge {
                animation: none !important;
              }
            }
          `}</style>
          <div
            className="cctv-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: '12px',
              overflowX: 'clip',
              padding: '4px 2px',
              position: 'relative'
            }}
          >
            {paginatedStudents.map(student => {
              const isLocked = !!lockStates[student.userId]?.isLocked;
              const isHovered = hoveredStudentId === student.userId;
              const burstAlert = burstAlerts[student.userId];
              const hasActiveBurst = !!(burstAlert && (Date.now() - burstAlert.timestamp < 5000));
              const acBurst = acBurstMap[student.userId] || null;
              const telemetry = telemetryMap[student.userId];

              return (
                <StudentScreenTile
                  key={student.userId}
                  student={student}
                  serverUrl={serverUrl}
                  isLocked={isLocked}
                  isHovered={isHovered}
                  hasActiveBurst={hasActiveBurst}
                  burstReason={burstAlert?.reason}
                  acBurst={acBurst}
                  telemetryActiveWindow={telemetry?.activeWindow}
                  telemetryIsIdle={telemetry?.isIdle}
                  hasTelemetry={Boolean(telemetry) || student.isOnline}
                  gridFps={gridFps}
                  isPaused={isPaused}
                  onMouseEnter={handleCardMouseEnter}
                  onMouseLeave={handleCardMouseLeave}
                  onInspect={openUnifiedInspector}
                  onQuickAlert={(uid) => handleSendQuickAlert(uid, 'Thầy/Cô nhắc nhở: Hãy tập trung vào bài làm của mình.', 'warning')}
                  isPinned={pinnedIds.includes(student.userId)}
                  onTogglePin={togglePinStudent}
                  onLock={(uid) => handleLockStudent(uid, 'Nghi vấn chuyển tab / rời màn hình thi')}
                  onUnlock={handleUnlockStudent}
                />
              );
            })}
          </div>

          {/* CCTV Pagination Footer */}
          <div
            data-testid="live-monitor-pagination"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
              padding: '8px 14px',
              borderRadius: '8px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.78rem',
              color: 'var(--text-secondary)'
            }}
          >
            <span>
              Đang hiển thị <strong>{paginatedStudents.length}</strong> / <strong>{filteredStudents.length}</strong> thí sinh
              {' • '}Trang <strong>{safeCurrentPage}/{totalPages}</strong>
              {' • '}Chỉ máy trên trang hiện tại gửi luồng JPEG ({isPaused ? 'Tạm dừng' : `${gridFps} FPS`})
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                data-testid="monitor-prev-page"
                disabled={safeCurrentPage <= 1}
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                style={{ padding: '3px 10px', fontSize: '0.74rem' }}
              >
                <ChevronLeft size={14} /> Trang trước
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                data-testid="monitor-next-page"
                disabled={safeCurrentPage >= totalPages}
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                style={{ padding: '3px 10px', fontSize: '0.74rem' }}
              >
                Trang sau <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* ── VIEW 2: BẢNG ĐIỂM MA TRẬN PHẲNG (CONTEST SCOREBOARD MATRIX) ── */
        <div
          className="glass-panel ccj-hairline"
          style={{
            overflowX: 'auto',
            borderRadius: '10px',
            background: 'var(--ccj-surface-container, var(--bg-card))',
            border: '1px solid var(--ccj-outline-variant, var(--border-medium))'
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
            <thead>
              <tr style={{ height: '36px', background: 'var(--ccj-surface-low, var(--bg-surface))', borderBottom: '1px solid var(--ccj-outline-variant, var(--border-medium))', textAlign: 'left' }}>
                <th style={{ padding: '4px 10px', width: '40px', color: 'var(--ccj-outline, var(--text-muted))', position: 'sticky', left: 0, zIndex: 3, background: 'var(--ccj-surface-low, var(--bg-surface))' }}>#</th>
                <th style={{ padding: '4px 12px', minWidth: '180px', position: 'sticky', left: '40px', zIndex: 3, background: 'var(--ccj-surface-low, var(--bg-surface))', borderRight: '1px solid var(--ccj-outline-variant, var(--border-subtle))' }}>THÍ SINH</th>
                <th style={{ padding: '4px 12px', width: '110px', textAlign: 'center' }}>TỔNG ĐIỂM</th>
                {activeContestProblems.map(p => (
                  <th key={p.id} style={{ padding: '4px 10px', minWidth: '110px', textAlign: 'center' }}>
                    <span className="tabular-nums" style={{ color: 'var(--ccj-secondary, var(--accent-cyan))', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                      [{p.code}]
                    </span>
                    <span className="tabular-nums" style={{ fontSize: '0.68rem', color: 'var(--ccj-outline, var(--text-muted))', display: 'block' }}>
                      {p.points || 100}đ
                    </span>
                  </th>
                ))}
                <th style={{ padding: '4px 12px', width: '150px', textAlign: 'right' }}>THAO TÁC</th>
              </tr>
            </thead>
            <tbody>
              {filteredStudents.map((student, sIdx) => {
                const isLocked = !!lockStates[student.userId]?.isLocked;
                const rowBg = isLocked ? 'var(--status-wa-bg, rgba(239,68,68,0.06))' : 'var(--ccj-surface-container, var(--bg-card))';
                return (
                  <tr
                    key={student.userId}
                    style={{
                      height: '36px',
                      borderBottom: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
                      background: rowBg
                    }}
                  >
                    <td className="tabular-nums" style={{ padding: '4px 10px', color: 'var(--ccj-outline, var(--text-muted))', fontFamily: 'var(--font-mono)', position: 'sticky', left: 0, zIndex: 2, background: rowBg }}>
                      {sIdx + 1}
                    </td>

                    <td style={{ padding: '4px 12px', position: 'sticky', left: '40px', zIndex: 2, background: rowBg, borderRight: '1px solid var(--ccj-outline-variant, var(--border-subtle))' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          background: student.isOnline ? 'var(--verdict-ac)' : 'var(--text-muted)',
                          flexShrink: 0
                        }} />
                        <div>
                          <div
                            style={{ fontWeight: 600, color: 'var(--text-main)', cursor: 'pointer' }}
                            onClick={() => openUnifiedInspector(student)}
                            title="Click để soi chi tiết"
                          >
                            {student.fullName}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {student.className || 'Học sinh'} • @{student.userName}
                            {student.warningsCount > 0 && (
                              <span style={{ color: '#f87171', fontWeight: 600, marginLeft: '6px' }}>
                                ⚠️ {student.warningsCount} rời tab
                              </span>
                            )}
                            {student.deviceWarning && (
                              <span style={{ color: '#f59e0b', fontWeight: 600, marginLeft: '6px' }}>
                                🖥️ Khác máy
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td style={{ padding: '8px 14px', textAlign: 'center' }}>
                      <div style={{ fontWeight: 600, color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)', fontSize: '0.9rem' }}>
                        {student.totalScore}/{student.maxPossibleScore}đ
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        {student.solvedCount}/{student.totalProblems} bài đạt
                      </div>
                    </td>

                    {/* Problem columns: 1-Click mở xem testcase & code */}
                    {student.problems.map(prob => (
                      <td
                        key={prob.problemId}
                        style={{ padding: '6px 8px', textAlign: 'center', cursor: prob.submissionCount > 0 ? 'pointer' : 'default' }}
                        onClick={() => {
                          if (prob.submissionCount > 0) openUnifiedInspector(student, prob.problemId);
                        }}
                        title={prob.submissionCount > 0 ? `Click xem code & testcase [${prob.code}]` : 'Chưa nộp bài'}
                      >
                        {prob.isJudging ? (
                          <span className="badge" style={{ background: 'rgba(245,158,11,0.2)', color: '#f59e0b', fontSize: '0.72rem' }}>
                            <RefreshCw size={11} className="animate-spin" /> {prob.judgingProgress ? `${prob.judgingProgress.currentTest}/${prob.judgingProgress.totalTests}` : 'Chấm...'}
                          </span>
                        ) : prob.finalSubmission ? (
                          <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                            <span style={{
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 600,
                              fontSize: '0.84rem',
                              color: prob.finalScore >= prob.points ? 'var(--verdict-ac)' : prob.finalScore > 0 ? '#fbbf24' : '#f87171'
                            }}>
                              {prob.finalScore}đ
                            </span>
                            <VerdictBadge status={prob.finalSubmission.status} size="sm" />
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.76rem' }}>—</span>
                        )}
                      </td>
                    ))}

                    {/* Thao tác */}
                    <td style={{ padding: '8px 14px', textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => openUnifiedInspector(student)}
                          style={{ fontSize: '0.72rem', padding: '3px 7px' }}
                          title="Soi màn hình 30 FPS và chi tiết bài làm"
                        >
                          <Eye size={12} />
                        </button>

                        {isLocked ? (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => handleUnlockStudent(student.userId)}
                            style={{ background: 'var(--verdict-ac)', color: '#fff', fontSize: '0.72rem', padding: '3px 7px', fontWeight: 600 }}
                            title="Mở khóa máy"
                          >
                            <Unlock size={12} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleLockStudent(student.userId, 'Nghi vấn chuyển tab / rời màn hình thi')}
                            style={{ fontSize: '0.72rem', padding: '3px 7px' }}
                            title="Khóa bài làm"
                          >
                            <Lock size={12} />
                          </button>
                        )}

                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => handleReopenStudent(student.userId, student.fullName)}
                          style={{ fontSize: '0.72rem', padding: '3px 7px', color: '#a78bfa', borderColor: 'rgba(167, 139, 250, 0.4)' }}
                          title="Phân quyền cho thí sinh được làm lại bài thi thật"
                        >
                          <RotateCcw size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ── UNIFIED STUDENT INSPECTOR (NGĂN KÉO SOI CHI TIẾT 2 CỘT DUY NHẤT) ── */}
      {inspectStudent && (
        <div className="modal-overlay" onClick={() => setInspectStudent(null)}>
          <div
            className="glass-panel"
            role="dialog"
            aria-modal="true"
            style={{
              width: '95vw',
              maxWidth: '1360px',
              height: '92vh',
              display: 'flex',
              flexDirection: 'column',
              padding: '16px 20px',
              borderRadius: '14px',
              boxShadow: '0 25px 60px rgba(0,0,0,0.85)',
              overflow: 'hidden'
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header chung */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '12px', borderBottom: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '9px', height: '9px', borderRadius: '50%', background: inspectStudent.isOnline ? 'var(--verdict-ac)' : 'var(--text-muted)' }} />
                <div>
                  <h3 style={{ fontSize: '1.15rem', margin: 0, fontWeight: 600 }}>
                    {inspectStudent.fullName}
                  </h3>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                    Lớp: <strong>{inspectStudent.className || 'Chưa xếp lớp'}</strong> • @{inspectStudent.userName} • IP: {inspectStudent.ip || '127.0.0.1'}
                  </div>
                </div>
              </div>

              {/* Status Chips + Prev/Next Student Navigation */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {(() => {
                  const curIdx = filteredStudents.findIndex(s => s.userId === inspectStudent.userId);
                  const prevStu = curIdx > 0 ? filteredStudents[curIdx - 1] : null;
                  const nextStu = curIdx >= 0 && curIdx < filteredStudents.length - 1 ? filteredStudents[curIdx + 1] : null;
                  const isCurPinned = pinnedIds.includes(inspectStudent.userId);
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', marginRight: '4px' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={!prevStu}
                        onClick={() => prevStu && openUnifiedInspector(prevStu)}
                        title={prevStu ? `Trước: ${prevStu.fullName}` : 'Đang ở thí sinh đầu tiên'}
                        style={{ padding: '5px 7px', borderRadius: '6px' }}
                      >
                        <ChevronLeft size={15} />
                      </button>
                      <span style={{ fontSize: '0.73rem', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', minWidth: '42px', textAlign: 'center' }}>
                        {curIdx >= 0 ? `${curIdx + 1}/${filteredStudents.length}` : '-'}
                      </span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        disabled={!nextStu}
                        onClick={() => nextStu && openUnifiedInspector(nextStu)}
                        title={nextStu ? `Tiếp: ${nextStu.fullName}` : 'Đang ở thí sinh cuối cùng'}
                        style={{ padding: '5px 7px', borderRadius: '6px' }}
                      >
                        <ChevronRight size={15} />
                      </button>
                      <button
                        type="button"
                        className={`btn btn-sm ${isCurPinned ? 'btn-primary' : 'btn-outline'}`}
                        onClick={() => togglePinStudent(inspectStudent.userId)}
                        title={isCurPinned ? 'Bỏ ghim học sinh' : 'Ghim học sinh lên đầu'}
                        style={{ padding: '5px 8px', borderRadius: '6px', marginLeft: '2px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <Pin size={13} />
                      </button>
                    </div>
                  );
                })()}
                <div style={{ background: 'var(--ccj-surface-low, var(--bg-surface))', padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--ccj-outline, var(--text-muted))', display: 'block' }}>ĐIỂM SỐ</span>
                  <strong className="tabular-nums" style={{ fontSize: '0.95rem', color: 'var(--ccj-secondary, var(--accent-cyan))', fontFamily: 'var(--font-mono)' }}>
                    {inspectStudent.totalScore}/{inspectStudent.maxPossibleScore}đ
                  </strong>
                </div>

                <div style={{ background: 'var(--ccj-surface-low, var(--bg-surface))', padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--ccj-outline, var(--text-muted))', display: 'block' }}>RỜI TAB</span>
                  <strong className="tabular-nums" style={{ fontSize: '0.95rem', color: inspectStudent.warningsCount > 0 ? 'var(--ccj-error, #f87171)' : 'var(--ccj-on-surface, var(--text-main))', fontFamily: 'var(--font-mono)' }}>
                    {inspectStudent.warningsCount} lần
                  </strong>
                </div>

                <div style={{ background: 'var(--ccj-surface-low, var(--bg-surface))', padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--ccj-outline-variant, var(--border-subtle))', textAlign: 'center' }}>
                  <span style={{ fontSize: '0.7rem', color: 'var(--ccj-outline, var(--text-muted))', display: 'block' }}>TRẠNG THÁI</span>
                  <strong style={{ fontSize: '0.85rem', color: lockStates[inspectStudent.userId]?.isLocked ? 'var(--ccj-error, #f87171)' : 'var(--ccj-success, var(--accent-emerald))' }}>
                    {lockStates[inspectStudent.userId]?.isLocked ? 'Đang bị khóa' : 'Bình thường'}
                  </strong>
                </div>

                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  aria-label="Đóng"
                  onClick={() => setInspectStudent(null)}
                  style={{ padding: '6px 8px', borderRadius: '6px' }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Notification Toast nếu có hành động */}
            {inspectorActionToast && (
              <div style={{ marginTop: '8px', padding: '6px 12px', borderRadius: '6px', background: 'rgba(16, 185, 129, 0.2)', border: '1px solid #10b981', color: '#34d399', fontSize: '0.8rem', fontWeight: 600 }}>
                {inspectorActionToast}
              </div>
            )}

            {/* Body: Layout 2 Cột (Cột Trái 62% Stream + Cột Phải 38% Code & Diff) */}
            <div style={{ flex: 1, display: 'flex', gap: '16px', overflow: 'hidden', marginTop: '12px' }}>

              {/* CỘT TRÁI (62%): STREAM 6 FPS HD (960×540 JPEG) + ĐIỀU KHIỂN PHẢN ỨNG NHANH */}
              <div style={{ flex: '1 1 62%', display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto' }}>
                <FocusedScreenViewport
                  userId={inspectStudent.userId}
                  fullName={inspectStudent.fullName}
                  focusFps={focusFps}
                  onChangeFocusFps={handleChangeFocusFps}
                />

                {/* Dòng trạng thái phần cứng (Hardware Match check) */}
                <div style={{
                  background: 'rgba(255,255,255,0.02)',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px',
                  fontSize: '0.78rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>Thiết bị:</span>
                    {inspectStudent.deviceWarning ? (
                      <span style={{ color: '#f59e0b', fontWeight: 600 }}>
                        {inspectStudent.deviceWarning.message}
                      </span>
                    ) : inspectStudent.allowDifferentDevice ? (
                      <span style={{ color: 'var(--verdict-ac)', fontWeight: 600 }}>
                        ✓ Đã được giáo viên duyệt đổi máy
                      </span>
                    ) : inspectStudent.deviceRegistered ? (
                      <span style={{ color: 'var(--verdict-ac)', fontWeight: 600 }}>
                        ✓ Khớp mã máy & Windows đã đăng ký
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>
                        Chưa có dữ liệu đăng ký máy
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    {inspectStudent.deviceWarning && !inspectStudent.allowDifferentDevice && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        style={{ fontSize: '0.72rem', padding: '2px 8px', borderColor: '#f59e0b', color: '#f59e0b' }}
                        onClick={() => handleAllowDifferentDevice(inspectStudent.userId, inspectStudent.fullName)}
                        title="Duyệt cho phép đổi máy do sự cố phần cứng"
                      >
                        ✓ Duyệt Đổi Máy
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      style={{ fontSize: '0.72rem', padding: '2px 8px' }}
                      onClick={() => handleResetDevice(inspectStudent.userId, inspectStudent.fullName)}
                      title="Xóa thông tin máy cũ để cho đăng ký lại"
                    >
                      Đặt lại máy
                    </button>
                  </div>
                </div>

                {/* THANH PHẢN ỨNG NHANH (1-CLICK ACTION BAR) */}
                <div style={{ background: 'rgba(255,255,255,0.02)', padding: '10px 12px', borderRadius: '6px', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                    Phản ứng nhanh từ xa
                  </div>

                  {/* Hàng 1: Nút nhắc nhở nhanh */}
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => handleSendQuickAlert(inspectStudent.userId, 'Thầy/Cô nhắc nhở: Hãy tập trung vào bài làm của mình.', 'warning')}
                      style={{ fontSize: '0.74rem', padding: '3px 8px' }}
                    >
                      Nhắc tập trung
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => handleSendQuickAlert(inspectStudent.userId, 'CẢNH CÁO: Nghiêm cấm chuyển tab hoặc mở ứng dụng ngoài.', 'urgent')}
                      style={{ fontSize: '0.74rem', padding: '3px 8px', color: '#f87171', borderColor: 'rgba(239,68,68,0.4)' }}
                    >
                      Cấm chuyển tab
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => handleSendQuickAlert(inspectStudent.userId, 'Nhắc nhở: Không trao đổi trong phòng thi, giữ trật tự.', 'info')}
                      style={{ fontSize: '0.74rem', padding: '3px 8px' }}
                    >
                      Giữ trật tự
                    </button>

                    <div style={{ display: 'flex', flex: 1, minWidth: '180px', gap: '4px' }}>
                      <input
                        type="text"
                        className="input-field"
                        placeholder="Nhập lời nhắc riêng"
                        value={inspectorCustomMsg}
                        onChange={e => setInspectorCustomMsg(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter' && inspectorCustomMsg.trim()) {
                            handleSendQuickAlert(inspectStudent.userId, inspectorCustomMsg.trim(), 'warning');
                            setInspectorCustomMsg('');
                          }
                        }}
                        style={{ fontSize: '0.76rem', padding: '4px 8px', height: '28px' }}
                      />
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        disabled={!inspectorCustomMsg.trim()}
                        onClick={() => {
                          handleSendQuickAlert(inspectStudent.userId, inspectorCustomMsg.trim(), 'warning');
                          setInspectorCustomMsg('');
                        }}
                        style={{ fontSize: '0.74rem', padding: '3px 8px' }}
                      >
                        <Send size={12} />
                      </button>
                    </div>
                  </div>

                  {/* Hàng 2: Điều hành bài thi */}
                  <div style={{ display: 'flex', gap: '8px', paddingTop: '6px', borderTop: '1px solid var(--border-subtle)' }}>
                    {lockStates[inspectStudent.userId]?.isLocked ? (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => handleUnlockStudent(inspectStudent.userId)}
                        style={{ background: 'var(--verdict-ac)', color: '#fff', fontWeight: 600, fontSize: '0.76rem', padding: '4px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <Unlock size={13} /> Mở Khóa Cho Làm Tiếp
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => handleLockStudent(inspectStudent.userId, 'Giám thị tạm dừng bài thi để kiểm tra')}
                        style={{ fontSize: '0.76rem', padding: '4px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <Lock size={13} /> Tạm Khóa Bài Thi
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => handleReopenStudent(inspectStudent.userId, inspectStudent.fullName)}
                      style={{ fontSize: '0.76rem', padding: '4px 12px', color: '#a78bfa', borderColor: 'rgba(167, 139, 250, 0.4)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      title="Phân quyền cho thí sinh này được làm lại bài thi thật khi gặp sự cố"
                    >
                      <RotateCcw size={13} /> Cho Làm Lại Bài Thi
                    </button>
                  </div>
                </div>
              </div>

              {/* CỘT PHẢI (38%): TIẾN ĐỘ BÀI NỘP, TESTCASES & XEM CODE/DIFF TỨC THÌ */}
              <div style={{ flex: '1 1 38%', display: 'flex', flexDirection: 'column', gap: '10px', background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '8px', padding: '12px', overflow: 'hidden' }}>

                {/* Header: Tab chọn bài tập */}
                <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px', borderBottom: '1px solid var(--border-subtle)', flexShrink: 0 }}>
                  {inspectStudent.problems.map(prob => {
                    const isSelected = inspectorProblemId === prob.problemId;
                    return (
                      <button
                        key={prob.problemId}
                        type="button"
                        onClick={() => {
                          setInspectorProblemId(prob.problemId);
                          setSelectedTestIdx(null);
                        }}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          background: isSelected ? 'var(--primary)' : 'rgba(255,255,255,0.04)',
                          color: isSelected ? '#fff' : 'var(--text-secondary)',
                          border: `1px solid ${isSelected ? 'var(--primary)' : 'var(--border-subtle)'}`,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        <span>[{prob.code}]</span>
                        <span style={{ opacity: 0.85 }}>{prob.finalScore}đ</span>
                        {prob.finalSubmission && <VerdictBadge status={prob.finalSubmission.status} size="sm" />}
                      </button>
                    );
                  })}
                </div>

                {/* Sub-tabs: Testcases vs Code/Diff */}
                {activeInspectorProblem ? (
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexShrink: 0 }}>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button
                          type="button"
                          className={`linear-tab ${inspectorRightTab === 'tests' ? 'active' : ''}`}
                          onClick={() => setInspectorRightTab('tests')}
                          style={{ fontSize: '0.74rem', padding: '3px 8px' }}
                        >
                          🧪 Testcases ({(activeInspectorProblem.finalSubmission?.details || []).length})
                        </button>
                        <button
                          type="button"
                          className={`linear-tab ${inspectorRightTab === 'code' ? 'active' : ''}`}
                          onClick={() => setInspectorRightTab('code')}
                          style={{ fontSize: '0.74rem', padding: '3px 8px' }}
                        >
                          💻 Mã Nguồn (Code)
                        </button>
                      </div>

                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {activeInspectorProblem.submissionCount} lần nộp
                      </span>
                    </div>

                    {/* Sub-tab 1: Testcase Breakdown */}
                    {inspectorRightTab === 'tests' ? (
                      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        {activeInspectorProblem.finalSubmission ? (
                          <SubmissionResultPanel
                            status={activeInspectorProblem.finalSubmission.status}
                            score={activeInspectorProblem.finalSubmission.score}
                            maxScore={activeInspectorProblem.points}
                            passedTests={activeInspectorProblem.finalSubmission.passedTests}
                            totalTests={activeInspectorProblem.finalSubmission.totalTests}
                            timeMs={activeInspectorProblem.finalSubmission.executionTime}
                            memoryKb={activeInspectorProblem.finalSubmission.memoryUsed}
                            compileError={activeInspectorProblem.finalSubmission.compileError}
                            testResults={activeInspectorProblem.finalSubmission.details || []}
                            selectedTestIdx={selectedTestIdx}
                            onSelectTest={(idx) => setSelectedTestIdx(prev => (prev === idx ? null : idx))}
                          />
                        ) : (
                          <EmptyState
                            compact
                            title={activeInspectorProblem.submissionCount === 0 ? 'Thí sinh chưa nộp bài này' : 'Chưa có thông tin testcase'}
                          />
                        )}
                      </div>
                    ) : (
                      /* Sub-tab 2: Mã nguồn (Code) */
                      <div style={{ flex: 1, overflowY: 'auto', position: 'relative' }}>
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => copyCode(activeInspectorProblem.finalSubmission?.code || '')}
                          style={{ position: 'absolute', right: '8px', top: '8px', zIndex: 5, fontSize: '0.7rem', padding: '2px 8px', display: 'flex', alignItems: 'center', gap: '4px' }}
                        >
                          {copiedCode ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
                          {copiedCode ? 'Đã chép' : 'Sao chép'}
                        </button>
                        <pre style={{
                          background: 'var(--bg-code)',
                          padding: '12px',
                          borderRadius: '6px',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.8rem',
                          lineHeight: '1.5',
                          overflowX: 'auto',
                          margin: 0,
                          minHeight: '100%'
                        }}>
                          {activeInspectorProblem.finalSubmission?.code || '(Chưa có mã nguồn nộp)'}
                        </pre>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '30px 10px', color: 'var(--text-muted)' }}>
                    Chưa chọn bài tập
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── BROADCAST ALERT MODAL (NHẮN TOÀN PHÒNG) ── */}
      {broadcastAlertModal && (
        <div className="modal-overlay" onClick={() => setBroadcastAlertModal(false)}>
          <div
            className="glass-card"
            role="dialog"
            aria-modal="true"
            style={{ width: '100%', maxWidth: '480px', padding: '20px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Send size={18} color="var(--accent-cyan)" />
                <h3 style={{ fontSize: '1.05rem', margin: 0, fontWeight: 600 }}>
                  Nhắn Tin Toàn Bộ Phòng Thi
                </h3>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                aria-label="Đóng"
                onClick={() => setBroadcastAlertModal(false)}
              >
                <X size={14} />
              </button>
            </div>

            <form noValidate onSubmit={handleBroadcastAlertSubmit}>
              <div style={{ marginBottom: '10px' }}>
                <label style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'block', marginBottom: '4px' }}>
                  Gợi ý nội dung nhanh:
                </label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                  {[
                    '⚠️ Nhắc nhở: Không được chuyển tab hoặc mở ứng dụng ngoài!',
                    '⏱️ Thời gian làm bài còn 15 phút, các em kiểm tra kỹ bài nộp.',
                    '🤫 Đề nghị các em giữ trật tự chung trong phòng thi!',
                    '🔍 Giám thị đang theo dõi màn hình bài làm của cả lớp.'
                  ].map((preset, pIdx) => (
                    <button
                      key={pIdx}
                      type="button"
                      onClick={() => setBroadcastAlertMsg(preset)}
                      style={{ fontSize: '0.7rem', padding: '3px 8px', borderRadius: '4px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-secondary)', cursor: 'pointer' }}
                    >
                      {preset.slice(0, 30)}...
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                className="input-field"
                rows={3}
                value={broadcastAlertMsg}
                onChange={e => setBroadcastAlertMsg(e.target.value)}
                placeholder="Nhập thông điệp gửi tới tất cả máy thí sinh"
                style={{ width: '100%', fontSize: '0.84rem', resize: 'vertical', marginBottom: '14px' }}
                required
              />

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setBroadcastAlertModal(false)}>
                  Hủy
                </button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={!broadcastAlertMsg.trim()}>
                  <Send size={13} style={{ marginRight: '4px' }} /> Phát Thông Báo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── BROADCAST LOCK CONFIRMATION (2-STEP GUARD) ── */}
      <ConfirmModal
        isOpen={broadcastLockDialog}
        title="Tạm Khóa Toàn Bộ Phòng Thi"
        variant="danger"
        requireConfirmationText="KHOA PHONG"
        confirmLabel="Khóa Toàn Phòng"
        cancelLabel="Hủy"
        onConfirm={() => handleConfirmBroadcastLock()}
        onCancel={() => setBroadcastLockDialog(false)}
        description={
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--ccj-on-surface-variant, var(--text-secondary))' }}>
              Tất cả máy thí sinh sẽ bị chặn làm bài ngay lập tức và hiển thị lý do bên dưới:
            </p>
            <textarea
              className="input-field"
              rows={3}
              value={broadcastLockReason}
              onChange={e => setBroadcastLockReason(e.target.value)}
              placeholder="Nhập lý do tạm dừng"
              style={{ width: '100%', fontSize: '0.84rem', resize: 'vertical' }}
            />
          </div>
        }
      />

      {/* ── DEVICE RESET CONFIRMATION (2-STEP GUARD) ── */}
      <ConfirmModal
        isOpen={Boolean(resetDeviceTarget)}
        title="Đặt Lại Thiết Bị Thí Sinh"
        variant="warning"
        requireConfirmationText="RESET"
        confirmLabel="Đặt Lại Thiết Bị"
        cancelLabel="Hủy"
        isLoading={isResettingDevice}
        onConfirm={executeResetDevice}
        onCancel={() => setResetDeviceTarget(null)}
        description={
          <span>
            Xác nhận đặt lại thiết bị cho <strong>{resetDeviceTarget?.fullName}</strong>? Mã phần cứng đã lưu sẽ bị xóa để học sinh đăng ký máy mới.
          </span>
        }
      />

      {/* ── GENERIC CONFIRMATION MODAL ── */}
      <ConfirmModal
        isOpen={Boolean(confirmAction)}
        title={confirmAction?.title || 'Xác nhận thao tác'}
        variant="warning"
        confirmLabel="Xác nhận"
        cancelLabel="Hủy"
        isLoading={confirmActionBusy}
        onConfirm={async () => {
          if (!confirmAction) return;
          setConfirmActionBusy(true);
          try {
            await confirmAction.onConfirm();
            setConfirmAction(null);
          } catch (e: any) {
            showToast('Lỗi: ' + (e?.message || 'Không xác định'));
          } finally {
            setConfirmActionBusy(false);
          }
        }}
        onCancel={() => !confirmActionBusy && setConfirmAction(null)}
        description={
          <span style={{ whiteSpace: 'pre-line' }}>
            {confirmAction?.message}
          </span>
        }
      />

      {inspectorActionToast && !inspectStudent && (
        <div
          role="status"
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 9999,
            padding: '10px 16px',
            borderRadius: '10px',
            fontSize: '0.85rem',
            fontWeight: 500,
            boxShadow: '0 8px 24px rgba(0,0,0,0.35)',
            background: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-medium)',
            color: 'var(--text-main)'
          }}
        >
          {inspectorActionToast}
        </div>
      )}
    </div>
  );
};
