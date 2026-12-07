import React, { useState, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { useSearchParams, useLocation } from 'react-router-dom';
import { apiFetch } from '../../lib/api';
import { useNetwork } from '../../context/NetworkContext';
import { useAuth } from '../../context/AuthContext';
import { isReducedMotionActive } from '../../context/ThemeContext';
import { StatusBanner } from '../../components/ui';
import { getRatingTier, ColoredUsername } from '../../lib/rating';
import { Tilt3DCard } from '../../components/Tilt3DCard';
import { UserAvatar3D, CodeforcesNameplate, ProfileAuraWrapper } from '../../components/UserAvatar3D';
import type { EquippedCosmetics } from '../../types/cosmetics';
import {
  Trophy,
  Award,
  TrendingUp,
  Calendar,
  CheckCircle2,
  Clock,
  Layers,
  RefreshCw,
  ChevronRight,
  BookOpen,
  Sparkles,
  Zap,
  Info,
  X,
  Users,
  Search
} from 'lucide-react';

gsap.registerPlugin(useGSAP);

interface ProblemDetail {
  problemId: string;
  code: string;
  title: string;
  score: number;
  status: string;
  bestScore: number;
}

interface StudentOption {
  id: string;
  username: string;
  fullName?: string;
  role?: string;
  className?: string;
  contestRating?: number;
}

interface ContestTranscript {
  contestId: string;
  title: string;
  category: string;
  startTime: string;
  endTime: string;
  totalScore: number;
  myScore: number;
  score10: number;
  rank: number | null;
  totalParticipants: number;
  problemsSolved: number;
  problemDetails: ProblemDetail[];
  ratingDelta: number | null;
  newRating: number | null;
}

interface TranscriptData {
  student: {
    id: string;
    username: string;
    fullName: string;
    classId?: string;
    avatarUrl?: string | null;
    equippedCosmetics?: EquippedCosmetics;
    contestRating: number;
    achievementPoints: number;
    arenaWins: number;
    arenaLosses: number;
    arenaDraws: number;
    ratingHistory: Array<{
      contestId: string;
      contestTitle: string;
      rank: number;
      oldRating: number;
      newRating: number;
      delta: number;
      date: number;
    }>;
  };
  summary: {
    totalExams: number;
    gpa10: number;
    academicRank: string;
    totalProblemsSolved: number;
    currentRating: number;
  };
  contests: ContestTranscript[];
}

export const StudentTranscriptView: React.FC = () => {
  const { serverUrl } = useNetwork();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<TranscriptData | null>(null);
  const [selectedContest, setSelectedContest] = useState<ContestTranscript | null>(null);
  const [activeGraph, setActiveGraph] = useState<'score' | 'rating'>('score');
  const [certShowcaseOpen, setCertShowcaseOpen] = useState(false);
  const [studentOptions, setStudentOptions] = useState<StudentOption[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');
  const certScopeRef = useRef<HTMLDivElement | null>(null);
  const certCardRef = useRef<HTMLDivElement | null>(null);

  // ESC dismisses 3D Certificate Showcase cleanly
  useEffect(() => {
    if (!certShowcaseOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCertShowcaseOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [certShowcaseOpen]);

  // Interactive GSAP quickTo() 3D mouse-tilt Holographic Rainbow Foil Certificate
  useGSAP(
    () => {
      if (!certShowcaseOpen || !certCardRef.current) return;
      const card = certCardRef.current;
      const skipMotion =
        isReducedMotionActive() ||
        document.documentElement.getAttribute('data-ui-3d') === 'off' ||
        document.documentElement.getAttribute('data-exam-focus') === 'true';

      if (!skipMotion) {
        gsap.fromTo(
          card,
          { autoAlpha: 0, scale: 0.96, rotationX: 8, y: 14 },
          { autoAlpha: 1, scale: 1, rotationX: 0, y: 0, duration: 0.36, ease: 'power2.out' }
        );
      }

      if (skipMotion) return;
      const rotXTo = gsap.quickTo(card, 'rotationX', { duration: 0.35, ease: 'power3.out' });
      const rotYTo = gsap.quickTo(card, 'rotationY', { duration: 0.35, ease: 'power3.out' });

      const onMove = (e: PointerEvent) => {
        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const nx = (e.clientX - rect.left) / rect.width;
        const ny = (e.clientY - rect.top) / rect.height;
        rotYTo((nx - 0.5) * 18);
        rotXTo((0.5 - ny) * 14);
        card.style.setProperty('--holo-x', `${Math.round(nx * 100)}%`);
        card.style.setProperty('--holo-y', `${Math.round(ny * 100)}%`);
      };
      const onLeave = () => {
        rotXTo(0);
        rotYTo(0);
        card.style.setProperty('--holo-x', '50%');
        card.style.setProperty('--holo-y', '50%');
      };

      card.addEventListener('pointermove', onMove, { passive: true });
      card.addEventListener('pointerleave', onLeave);
      return () => {
        card.removeEventListener('pointermove', onMove);
        card.removeEventListener('pointerleave', onLeave);
      };
    },
    { scope: certScopeRef, dependencies: [certShowcaseOpen], revertOnUpdate: true }
  );

  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();

  // Extract userId across HashRouter and BrowserRouter
  const queryUserId = searchParams.get('userId')
    || new URLSearchParams(location.search).get('userId')
    || new URLSearchParams(window.location.hash.includes('?') ? window.location.hash.split('?')[1] : '').get('userId')
    || null;

  const isPermissionDenied = Boolean(queryUserId && user?.role !== 'host' && queryUserId !== user?.id);
  const isTeacherWithoutSelection = user?.role === 'host' && !queryUserId;

  useEffect(() => {
    if (isPermissionDenied) {
      setData(null);
      setLoading(false);
      return;
    }
    if (isTeacherWithoutSelection) {
      // Teacher/Admin context without a selected student: load student list instead of host's empty transcript
      setData(null);
      setLoading(false);
      setError(null);
      let cancelled = false;
      setStudentsLoading(true);
      apiFetch(`${serverUrl}/api/users`)
        .then(res => (res.ok ? res.json() : []))
        .then((users: StudentOption[]) => {
          if (cancelled || !Array.isArray(users)) return;
          setStudentOptions(users.filter(u => u.role === 'student'));
        })
        .catch(() => {
          if (!cancelled) setStudentOptions([]);
        })
        .finally(() => {
          if (!cancelled) setStudentsLoading(false);
        });
      return () => {
        cancelled = true;
      };
    }
    fetchTranscript();
  }, [serverUrl, queryUserId, location.key, isPermissionDenied, isTeacherWithoutSelection]);

  useEffect(() => {
    const onCosmeticsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ userId?: string; avatarUrl?: string | null; equipped?: EquippedCosmetics }>).detail;
      if (!detail?.userId) return;
      setData((prev) => {
        if (!prev?.student || prev.student.id !== detail.userId) return prev;
        return {
          ...prev,
          student: {
            ...prev.student,
            ...(detail.avatarUrl !== undefined ? { avatarUrl: detail.avatarUrl } : {}),
            ...(detail.equipped ? { equippedCosmetics: detail.equipped } : {}),
          },
        };
      });
    };
    window.addEventListener('schooljudge:profile-cosmetics-updated', onCosmeticsUpdated);
    return () => window.removeEventListener('schooljudge:profile-cosmetics-updated', onCosmeticsUpdated);
  }, []);

  const fetchTranscript = async () => {
    try {
      setLoading(true);
      setError(null);
      const endpoint = queryUserId
        ? `${serverUrl}/api/student/transcript?userId=${encodeURIComponent(queryUserId)}`
        : `${serverUrl}/api/student/transcript`;
      const res = await apiFetch(endpoint);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = await res.json();
      setData(json);
    } catch (e) {
      console.error('Error fetching transcript:', e);
      setError('Không thể tải dữ liệu học bạ từ máy chủ. Vui lòng kiểm tra kết nối mạng.');
    } finally {
      setLoading(false);
    }
  };

  if (isPermissionDenied) {
    return (
      <div style={{ padding: '24px', maxWidth: '720px', margin: '32px auto' }}>
        <StatusBanner
          variant="error"
          title="Không có quyền truy cập học bạ"
          message="Chỉ giáo viên (Host) mới được phép xem học bạ của học sinh khác. Bạn chỉ có thể xem học bạ cá nhân của mình."
        />
      </div>
    );
  }

  if (isTeacherWithoutSelection) {
    const q = studentSearch.trim().toLowerCase();
    const filteredStudents = studentOptions.filter(s =>
      !q
      || (s.fullName || '').toLowerCase().includes(q)
      || s.username.toLowerCase().includes(q)
      || (s.className || '').toLowerCase().includes(q)
    );

    return (
      <div style={{ padding: '28px 32px', maxWidth: '760px', margin: '24px auto', width: '100%' }}>
        <div className="glass-card" style={{ padding: '24px 28px', background: 'var(--bg-surface)', border: '1px solid var(--border-medium)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
            <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: 'var(--primary-subtle)', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Users size={20} />
            </div>
            <div>
              <h1 style={{ fontSize: '1.25rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                Chọn học sinh để xem học bạ
              </h1>
              <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Bạn đang ở chế độ Giáo viên / Quản trị. Vui lòng chọn một học sinh bên dưới để xem học bạ và lịch sử làm bài.
              </p>
            </div>
          </div>

          <div style={{ position: 'relative', marginTop: '16px', marginBottom: '14px' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="input"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="Tìm theo tên, mã thí sinh hoặc lớp..."
              style={{ width: '100%', paddingLeft: '36px' }}
            />
          </div>

          {studentsLoading ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              Đang tải danh sách học sinh...
            </div>
          ) : filteredStudents.length === 0 ? (
            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem', border: '1px dashed var(--border-subtle)', borderRadius: 'var(--radius-md)' }}>
              {studentOptions.length === 0 ? 'Chưa có học sinh nào trong hệ thống.' : 'Không tìm thấy học sinh phù hợp.'}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '420px', overflowY: 'auto' }}>
              {filteredStudents.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSearchParams({ userId: s.id })}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px',
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-app)',
                    color: 'var(--text-main)',
                    cursor: 'pointer',
                    textAlign: 'left'
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {s.fullName || s.username}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                      @{s.username}{s.className ? ` · ${s.className}` : ''}
                    </div>
                  </div>
                  <ChevronRight size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '12px', color: 'var(--text-muted)' }}>
        <RefreshCw size={28} className="animate-spin" style={{ color: 'var(--primary)' }} />
        <div style={{ fontSize: '0.95rem', fontWeight: 600 }}>Đang tải học bạ và kết quả thi...</div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div style={{ padding: '24px', maxWidth: '720px', margin: '32px auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <StatusBanner
          variant="error"
          title="Lỗi tải học bạ"
          message={error}
          actionLabel="Thử lại"
          onAction={fetchTranscript}
        />
      </div>
    );
  }

  const student = data?.student;
  const isOwnTranscript = !queryUserId || queryUserId === user?.id || student?.id === user?.id;
  const effectiveAvatarUrl = student?.avatarUrl !== undefined ? student.avatarUrl : (isOwnTranscript ? user?.avatarUrl ?? null : null);
  const effectiveCosmetics: EquippedCosmetics | undefined = student?.equippedCosmetics ?? (isOwnTranscript ? (user as any)?.equippedCosmetics : undefined);
  const displayStudentName = student?.fullName || student?.username || user?.fullName || user?.username || '';
  const summary = data?.summary || { totalExams: 0, gpa10: 0, academicRank: 'Chưa xếp loại', totalProblemsSolved: 0, currentRating: 1200 };
  const contests = data?.contests || [];
  const currentTier = getRatingTier(student?.contestRating || 1200);

  // SVG Chart dimensions
  const chartW = 850;
  const chartH = 260;
  const padL = 50;
  const padR = 30;
  const padT = 30;
  const padB = 40;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  // Build Score Graph points (Thang điểm 10)
  const scorePoints = contests.map((c, i) => {
    const x = contests.length === 1 ? padL + plotW / 2 : padL + (i / (contests.length - 1)) * plotW;
    const yVal = Math.min(10, Math.max(0, c.score10));
    const y = padT + plotH - (yVal / 10) * plotH;
    return { x, y, val: c.score10, title: c.title, date: c.startTime, rank: c.rank };
  });

  const scorePathD = scorePoints.length > 0
    ? scorePoints.reduce((acc, pt, i, arr) => {
        if (i === 0) return `M ${pt.x} ${pt.y}`;
        const prev = arr[i - 1];
        const cx1 = prev.x + (pt.x - prev.x) / 2;
        const cy1 = prev.y;
        const cx2 = prev.x + (pt.x - prev.x) / 2;
        const cy2 = pt.y;
        return `${acc} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${pt.x} ${pt.y}`;
      }, '')
    : '';

  const scoreAreaD = scorePoints.length > 0
    ? `${scorePathD} L ${scorePoints[scorePoints.length - 1].x} ${padT + plotH} L ${scorePoints[0].x} ${padT + plotH} Z`
    : '';

  // Build Rating Graph points
  const ratingHistory = student?.ratingHistory || [];
  const minR = Math.max(600, Math.min(...ratingHistory.map(h => h.newRating), student?.contestRating || 1200) - 200);
  const maxR = Math.max(...ratingHistory.map(h => h.newRating), student?.contestRating || 1200, 1600) + 200;

  const ratingPoints = ratingHistory.map((h, i) => {
    const x = ratingHistory.length === 1 ? padL + plotW / 2 : padL + (i / (ratingHistory.length - 1)) * plotW;
    const norm = (h.newRating - minR) / (maxR - minR || 1);
    const y = padT + plotH - norm * plotH;
    return { x, y, rating: h.newRating, delta: h.delta, title: h.contestTitle, rank: h.rank };
  });

  const ratingPathD = ratingPoints.length > 0
    ? ratingPoints.reduce((acc, pt, i, arr) => {
        if (i === 0) return `M ${pt.x} ${pt.y}`;
        const prev = arr[i - 1];
        const cx1 = prev.x + (pt.x - prev.x) / 2;
        const cy1 = prev.y;
        const cx2 = prev.x + (pt.x - prev.x) / 2;
        const cy2 = pt.y;
        return `${acc} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${pt.x} ${pt.y}`;
      }, '')
    : '';

  return (
    <div style={{ flex: 1, padding: '28px 36px', overflowY: 'auto' }}>
      {error && (
        <div style={{ marginBottom: '16px' }}>
          <StatusBanner
            variant="error"
            title="Không thể làm mới học bạ"
            message={error}
            actionLabel="Thử lại"
            onAction={fetchTranscript}
          />
        </div>
      )}
      {/* 1. Header Profile Certificate Banner (Profile Aura + 3D Foil Tilt + Avatar Frame + Rotating Embossed Authenticity Seal) */}
      <ProfileAuraWrapper
        auraId={effectiveCosmetics?.profile_aura}
        style={{ marginBottom: '24px' }}
      >
        <Tilt3DCard
          holographic
          maxTilt={5}
          className="glass-card"
          data-testid="transcript-3d-foil-card"
          style={{
            padding: '24px 28px',
            marginBottom: 0,
            background: 'var(--bg-surface)',
            border: '1px solid var(--border-medium)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '20px',
            overflow: 'hidden',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px', position: 'relative', zIndex: 1 }}>
            <UserAvatar3D
              size="lg"
              avatarUrl={effectiveAvatarUrl}
              frameId={effectiveCosmetics?.avatar_frame}
              name={displayStudentName}
              serverUrl={serverUrl}
              onClick={
                isOwnTranscript
                  ? () => window.dispatchEvent(new CustomEvent('schooljudge-open-avatar-picker'))
                  : undefined
              }
              title={isOwnTranscript ? 'Nhấn để đổi Avatar & Khung 3D' : displayStudentName}
            />

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px', flexWrap: 'wrap' }}>
                <h1 style={{ fontSize: '1.45rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                  Học Bạ Cá Nhân & Báo Cáo Kết Quả
                </h1>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: currentTier.color,
                    background: currentTier.bg,
                    border: `1px solid ${currentTier.border}`,
                    padding: '2px 8px',
                    borderRadius: '12px',
                    textTransform: 'none',
                  }}
                >
                  {currentTier.name}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '0.86rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                <span>
                  Thí sinh:{' '}
                  {effectiveCosmetics?.nameplate ? (
                    <CodeforcesNameplate
                      name={displayStudentName}
                      nameplateId={effectiveCosmetics.nameplate}
                      style={{ fontSize: '0.94rem' }}
                    />
                  ) : (
                    <ColoredUsername
                      username={student?.username || user?.username || ''}
                      fullName={student?.fullName || user?.fullName}
                      rating={student?.contestRating || 1200}
                    />
                  )}
                </span>
                <span>•</span>
                <span>Mã thí sinh: <strong style={{ color: 'var(--text-main)', fontFamily: 'var(--font-mono)' }}>@{student?.username || user?.username}</strong></span>
                <span>•</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--medal-amber-text)', fontWeight: 600 }}>
                  <Sparkles size={14} /> {student?.achievementPoints || 0} Điểm Thành Tựu
                </span>
              </div>
              <div style={{ marginTop: '10px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  data-testid="btn-open-cert-showcase"
                  className="btn btn-primary btn-xs ccj-pressable"
                  onClick={() => setCertShowcaseOpen(true)}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600, padding: '6px 12px', fontSize: '0.78rem' }}
                >
                  <Sparkles size={14} /> Trình Chiếu Chứng Nhận 3D
                </button>
              </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', position: 'relative', zIndex: 1 }}>
          {/* Pure-CSS 3D Embossed Authenticity Seal */}
          {(() => {
            const gpaNum = Number(summary.gpa10) || 0;
            const rankUpper = (summary.academicRank || '').toUpperCase();
            const sealTierClass =
              gpaNum >= 8.5 || rankUpper.includes('XUẤT SẮC')
                ? 'tier-gold'
                : gpaNum >= 7.0 || rankUpper.includes('GIỎI')
                  ? 'tier-silver'
                  : 'tier-indigo';
            const sealRankLabel =
              gpaNum >= 8.5 || rankUpper.includes('XUẤT SẮC')
                ? 'XUẤT SẮC'
                : gpaNum >= 7.0 || rankUpper.includes('GIỎI')
                  ? 'GIỎI'
                  : 'CHỨNG NHẬN';

            return (
              <div
                className="transcript3d-seal-scene"
                data-testid="transcript-3d-seal"
                title={`Con dấu xác thực THPT Trí Đức — Xếp loại: ${sealRankLabel}`}
              >
                <div className="transcript3d-seal-spin">
                  <div className={`transcript3d-seal-face ${sealTierClass}`}>
                    <span style={{ fontSize: '0.5rem', fontWeight: 600, letterSpacing: '0em', opacity: 0.88 }}>
                      THPT TRÍ ĐỨC
                    </span>
                    <Award size={18} strokeWidth={2.4} style={{ margin: '2px 0' }} />
                    <span style={{ fontSize: '0.6rem', fontWeight: 600, letterSpacing: '0em', lineHeight: 1.1 }}>
                      {sealRankLabel}
                    </span>
                  </div>
                  <div className={`transcript3d-seal-face transcript3d-seal-back ${sealTierClass}`}>
                    <span style={{ fontSize: '0.5rem', fontWeight: 600, letterSpacing: '0em', opacity: 0.88 }}>
                      XÁC THỰC
                    </span>
                    <span style={{ fontSize: '0.96rem', fontWeight: 600, lineHeight: 1.15 }}>
                      {summary.gpa10}
                    </span>
                    <span style={{ fontSize: '0.52rem', fontWeight: 600 }}>
                      GPA / 10
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          <button
            className="btn btn-secondary btn-sm"
            onClick={fetchTranscript}
            style={{ fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={14} /> Làm Mới Dữ Liệu
          </button>
        </div>
        </Tilt3DCard>
      </ProfileAuraWrapper>

      {/* 2. Key Metrics Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        {/* GPA */}
        <div className="glass-card" style={{ padding: '18px' }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'none' }}>
            ĐIỂM TRUNG BÌNH (THANG 10)
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '6px' }}>
            <span style={{ fontSize: '1.9rem', fontWeight: 600, color: 'var(--accent-emerald)' }}>
              {summary.gpa10}
            </span>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>/ 10.0</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Xếp loại: <strong style={{ color: 'var(--text-main)' }}>{summary.academicRank}</strong>
          </div>
        </div>

        {/* Rating Codeforces */}
        <div className="glass-card" style={{ padding: '18px' }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'none' }}>
            RATING CODEFORCES
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '6px' }}>
            <span style={{ fontSize: '1.9rem', fontWeight: 600, color: currentTier.color }}>
              {student?.contestRating || 1200}
            </span>
            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: currentTier.color }}>
              {currentTier.name}
            </span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Biến động qua {ratingHistory.length} kỳ thi xếp hạng
          </div>
        </div>

        {/* Total Contests */}
        <div className="glass-card" style={{ padding: '18px' }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'none' }}>
            SỐ KỲ THI ĐÃ THAM GIA
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '6px' }}>
            <span style={{ fontSize: '1.9rem', fontWeight: 600, color: 'var(--accent-cyan)' }}>
              {summary.totalExams}
            </span>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>kỳ thi</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Đã giải được: <strong style={{ color: 'var(--accent-emerald)' }}>{summary.totalProblemsSolved} bài AC</strong>
          </div>
        </div>

        {/* Arena Performance */}
        <div className="glass-card" style={{ padding: '18px' }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'none' }}>
            THI ĐẤU ĐẤU TRƯỜNG 1V1
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', marginTop: '6px' }}>
            <span style={{ fontSize: '1.9rem', fontWeight: 600, color: 'var(--accent-rose)' }}>
              {student?.arenaWins || 0}
            </span>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Thắng • {student?.arenaLosses || 0} Thua</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {student?.achievementPoints || 0} Điểm Thành Tựu tích lũy
          </div>
        </div>
      </div>

      {/* 3. Interactive SVG Graph Section */}
      <div className="glass-card" style={{ padding: '24px', marginBottom: '28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <TrendingUp size={18} color="var(--accent-cyan)" />
              {activeGraph === 'score' ? 'BIỂU ĐỒ DIỄN BIẾN ĐIỂM THI (THANG ĐIỂM 10)' : 'BIỂU ĐỒ BIẾN ĐỘNG RATING CONTEST (CHUẨN CODEFORCES)'}
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              Theo dõi sự tiến bộ và phong độ làm bài qua các kỳ thi chính thức
            </div>
          </div>

          {/* Graph Type Switcher */}
          <div style={{ display: 'flex', background: 'var(--bg-surface-elevated)', padding: '3px', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => setActiveGraph('score')}
              style={{
                border: 'none',
                background: activeGraph === 'score' ? 'var(--primary)' : 'transparent',
                color: activeGraph === 'score' ? '#fff' : 'var(--text-secondary)',
                padding: '5px 14px',
                borderRadius: '6px',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'background-color 120ms ease-out, border-color 120ms ease-out, color 120ms ease-out, opacity 120ms ease-out'
              }}
            >
              Điểm Số (Thang 10)
            </button>
            <button
              type="button"
              onClick={() => setActiveGraph('rating')}
              style={{
                border: 'none',
                background: activeGraph === 'rating' ? 'var(--primary)' : 'transparent',
                color: activeGraph === 'rating' ? '#fff' : 'var(--text-secondary)',
                padding: '5px 14px',
                borderRadius: '6px',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                transition: 'background-color 120ms ease-out, border-color 120ms ease-out, color 120ms ease-out, opacity 120ms ease-out'
              }}
            >
              Rating Codeforces
            </button>
          </div>
        </div>

        {/* SVG Container */}
        <div style={{ width: '100%', overflowX: 'auto', background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '10px', padding: '10px 0' }}>
          {activeGraph === 'score' ? (
            contests.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--text-muted)' }}>
                <BookOpen size={36} style={{ opacity: 0.3, marginBottom: '8px' }} />
                <div>Chưa có dữ liệu kỳ thi để vẽ biểu đồ điểm số.</div>
              </div>
            ) : (
              <svg viewBox={`0 0 ${chartW} ${chartH}`} style={{ width: '100%', height: 'auto', display: 'block', minWidth: '600px' }}>
                <defs>
                  <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Horizontal Grid lines (0, 2, 4, 6, 8, 10) */}
                {[0, 2.5, 5, 7.5, 10].map((score) => {
                  const y = padT + plotH - (score / 10) * plotH;
                  return (
                    <g key={score}>
                      <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke="var(--border-subtle)" strokeDasharray="4 4" />
                      <text x={padL - 10} y={y + 4} fill="var(--text-muted)" fontSize="11" textAnchor="end" fontFamily="var(--font-mono)">
                        {score}đ
                      </text>
                    </g>
                  );
                })}

                {/* Shaded Area under Curve */}
                {scoreAreaD && <path d={scoreAreaD} fill="url(#scoreGrad)" />}

                {/* Smooth Curve */}
                {scorePathD && <path d={scorePathD} fill="none" stroke="#10b981" strokeWidth="3" />}

                {/* Data Points */}
                {scorePoints.map((pt, idx) => (
                  <g key={idx} className="graph-node-group">
                    <circle cx={pt.x} cy={pt.y} r="5.5" fill="#10b981" stroke="var(--bg-surface)" strokeWidth="2.5" />
                    <text x={pt.x} y={pt.y - 10} fill="var(--text-main)" fontSize="11" fontWeight="700" textAnchor="middle" fontFamily="var(--font-mono)">
                      {pt.val}đ
                    </text>
                    <text x={pt.x} y={chartH - 12} fill="#94a3b8" fontSize="10" textAnchor="middle">
                      {pt.title.length > 14 ? pt.title.substring(0, 12) + '...' : pt.title}
                    </text>
                  </g>
                ))}
              </svg>
            )
          ) : (
            ratingHistory.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '50px 20px', color: 'var(--text-muted)' }}>
                <Trophy size={36} style={{ opacity: 0.3, marginBottom: '8px' }} />
                <div>Chưa có dữ liệu biến động Rating Codeforces qua các kỳ thi.</div>
              </div>
            ) : (
              <svg viewBox={`0 0 ${chartW} ${chartH}`} style={{ width: '100%', height: 'auto', display: 'block', minWidth: '600px' }}>
                <defs>
                  <linearGradient id="ratingGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={currentTier.color} stopOpacity="0.4" />
                    <stop offset="100%" stopColor={currentTier.color} stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Rating Guide Lines */}
                {[1200, 1400, 1600, 1900, 2200].filter(r => r >= minR && r <= maxR).map(r => {
                  const norm = (r - minR) / (maxR - minR || 1);
                  const y = padT + plotH - norm * plotH;
                  const t = getRatingTier(r);
                  return (
                    <g key={r}>
                      <line x1={padL} y1={y} x2={chartW - padR} y2={y} stroke={t.border} strokeDasharray="3 3" />
                      <text x={padL - 10} y={y + 4} fill={t.color} fontSize="10" textAnchor="end" fontFamily="var(--font-mono)">
                        {r} ({t.name})
                      </text>
                    </g>
                  );
                })}

                {/* Rating Line */}
                {ratingPathD && <path d={ratingPathD} fill="none" stroke={currentTier.color} strokeWidth="3" />}

                {/* Rating Points */}
                {ratingPoints.map((pt, idx) => {
                  const ptTier = getRatingTier(pt.rating);
                  return (
                    <g key={idx}>
                      <circle cx={pt.x} cy={pt.y} r="5.5" fill={ptTier.color} stroke="var(--bg-surface)" strokeWidth="2.5" />
                      <text x={pt.x} y={pt.y - 12} fill={ptTier.color} fontSize="11" fontWeight="800" textAnchor="middle" fontFamily="var(--font-mono)">
                        {pt.rating} {pt.delta !== 0 ? `(${pt.delta > 0 ? '+' : ''}${pt.delta})` : ''}
                      </text>
                      <text x={pt.x} y={chartH - 12} fill="#94a3b8" fontSize="10" textAnchor="middle">
                        {pt.title.length > 14 ? pt.title.substring(0, 12) + '...' : pt.title}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )
          )}
        </div>
      </div>

      {/* 4. Exams History & Detailed Table */}
      <div className="glass-panel" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-surface-elevated)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Layers size={18} color="var(--accent-purple)" />
            DANH SÁCH CÁC KỲ THI ĐÃ THAM GIA ({contests.length} KỲ THI)
          </div>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Nhấp vào từng kỳ thi để xem chi tiết điểm số từng bài
          </span>
        </div>

        {contests.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
            <Trophy size={32} style={{ opacity: 0.3, marginBottom: '8px' }} />
            <div>Học sinh chưa tham gia kỳ thi nào trên hệ thống.</div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
            <thead>
              <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                <th style={{ padding: '14px 18px' }}>KỲ THI</th>
                <th style={{ padding: '14px 18px', width: '140px' }}>THỂ LOẠI</th>
                <th style={{ padding: '14px 18px', textAlign: 'center', width: '130px' }}>ĐIỂM ĐẠT / TỔNG</th>
                <th style={{ padding: '14px 18px', textAlign: 'center', width: '110px' }}>THANG 10</th>
                <th style={{ padding: '14px 18px', textAlign: 'center', width: '90px' }}>XẾP HẠNG</th>
                <th style={{ padding: '14px 18px', textAlign: 'center', width: '120px' }}>RATING DELTA</th>
                <th style={{ padding: '14px 18px', textAlign: 'center', width: '100px' }}>CHI TIẾT</th>
              </tr>
            </thead>
            <tbody>
              {contests.map((c) => (
                <tr
                  key={c.contestId}
                  tabIndex={0}
                  style={{ borderBottom: '1px solid var(--border-subtle)', cursor: 'pointer' }}
                  className="table-row-hover"
                  onClick={() => setSelectedContest(selectedContest?.contestId === c.contestId ? null : c)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedContest(selectedContest?.contestId === c.contestId ? null : c);
                    }
                  }}
                >
                  <td style={{ padding: '14px 18px' }}>
                    <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>{c.title}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                      <Calendar size={12} /> {c.startTime ? new Date(c.startTime).toLocaleDateString('vi-VN') : 'Kỳ thi'}
                    </div>
                  </td>
                  <td style={{ padding: '14px 18px' }}>
                    <span className="badge badge-secondary" style={{ fontSize: '0.72rem' }}>
                      {c.category === 'midterm' ? 'Giữa kỳ' : c.category === 'final' ? 'Cuối kỳ' : c.category === 'olympic' ? 'Olympic' : c.category === 'hsg' ? 'HSG' : 'Thường xuyên'}
                    </span>
                  </td>
                  <td style={{ padding: '14px 18px', textAlign: 'center', fontWeight: 600, color: 'var(--accent-cyan)' }}>
                    {c.myScore} / {c.totalScore}
                  </td>
                  <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                    <span
                      style={{
                        padding: '3px 8px',
                        borderRadius: '6px',
                        fontSize: '0.82rem',
                        fontWeight: 600,
                        background: c.score10 >= 8 ? 'rgba(16, 185, 129, 0.15)' : c.score10 >= 5 ? 'rgba(56, 189, 248, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                        color: c.score10 >= 8 ? 'var(--accent-emerald)' : c.score10 >= 5 ? 'var(--accent-cyan)' : 'var(--accent-rose)'
                      }}
                    >
                      {c.score10}
                    </span>
                  </td>
                  <td style={{ padding: '14px 18px', textAlign: 'center', fontWeight: 600 }}>
                    {c.rank ? `#${c.rank}/${c.totalParticipants}` : '-'}
                  </td>
                  <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                    {c.ratingDelta !== null ? (
                      <span style={{
                        fontWeight: 600,
                        fontFamily: 'var(--font-mono)',
                        color: c.ratingDelta > 0 ? 'var(--accent-emerald)' : c.ratingDelta < 0 ? 'var(--accent-rose)' : 'var(--text-muted)'
                      }}>
                        {c.ratingDelta > 0 ? `+${c.ratingDelta}` : c.ratingDelta}
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>-</span>
                    )}
                  </td>
                  <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      style={{ fontSize: '0.74rem', padding: '3px 8px' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedContest(selectedContest?.contestId === c.contestId ? null : c);
                      }}
                    >
                      {selectedContest?.contestId === c.contestId ? 'Đóng' : 'Xem'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* 5. Expanded Modal / Drawer: Detailed Problem Results */}
      {selectedContest && (
        <div style={{ marginTop: '16px', background: 'var(--bg-surface-elevated)', borderRadius: 'var(--radius-md)', padding: '18px 22px', border: '1px solid var(--accent-cyan)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
            <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <CheckCircle2 size={16} /> CHI TIẾT BÀI LÀM: {selectedContest.title}
            </div>
            <button
              className="btn btn-outline btn-sm"
              onClick={() => setSelectedContest(null)}
              style={{ fontSize: '0.74rem' }}
            >
              Đóng chi tiết
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            {(selectedContest.problemDetails || []).map((prob) => (
              <div
                key={prob.problemId}
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '6px',
                  padding: '12px 14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--accent-cyan)', fontSize: '0.88rem' }}>
                    {prob.code}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    {prob.title || 'Bài tập'}
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '1.05rem', fontWeight: 600, color: prob.status === 'AC' ? 'var(--accent-emerald)' : 'var(--text-main)' }}>
                    {prob.score}đ
                  </div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 600, color: prob.status === 'AC' ? 'var(--accent-emerald)' : 'var(--accent-rose)' }}>
                    {prob.status}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Fullscreen Interactive GSAP quickTo() 3D Holographic Rainbow Foil Certificate Showcase */}
      {certShowcaseOpen && (
        <div
          ref={certScopeRef}
          className="cert-showcase-overlay"
          data-testid="transcript-cert-showcase"
          role="dialog"
          aria-modal="true"
          aria-label="Trình Chiếu Chứng Nhận Học Bạ 3D"
          onClick={() => setCertShowcaseOpen(false)}
        >
          <div
            ref={certCardRef}
            className="cert-holo-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cert-holo-foil" aria-hidden="true" />

            {/* Top Header */}
            <div style={{ position: 'relative', zIndex: 3, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '14px', marginBottom: '22px' }}>
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.14em', textTransform: 'none', color: 'var(--primary)' }}>
                  CHỨNG NHẬN THÀNH TÍCH LẬP TRÌNH THI ĐẤU · THPT TRÍ ĐỨC
                </div>
                <h2 style={{ fontSize: '1.55rem', fontWeight: 600, margin: '6px 0 2px', color: 'var(--text-main)' }}>
                  Bằng Chứng Nhận Học Bạ 3D
                </h2>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Di chuyển chuột trên thẻ để nghiêng hiệu ứng Hologram cầu vồng • Bấm Esc để đóng
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-xs ccj-pressable"
                onClick={() => setCertShowcaseOpen(false)}
                aria-label="Đóng trình chiếu chứng nhận"
                style={{ padding: '7px' }}
              >
                <X size={16} />
              </button>
            </div>

            {/* Center Student Identity Showcase */}
            <div
              style={{
                position: 'relative',
                zIndex: 3,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '22px',
                flexWrap: 'wrap',
                padding: '20px 22px',
                borderRadius: '18px',
                background: 'var(--bg-app)',
                border: '1px solid var(--border-medium)',
                marginBottom: '20px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
                <UserAvatar3D
                  size="xl"
                  avatarUrl={effectiveAvatarUrl}
                  frameId={effectiveCosmetics?.avatar_frame}
                  name={displayStudentName}
                  serverUrl={serverUrl}
                />
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'none', letterSpacing: '0em' }}>
                    TRAO TẶNG THÍ SINH
                  </div>
                  <div style={{ fontSize: '1.45rem', fontWeight: 600, marginTop: '4px' }}>
                    {effectiveCosmetics?.nameplate ? (
                      <CodeforcesNameplate
                        name={displayStudentName}
                        nameplateId={effectiveCosmetics.nameplate}
                      />
                    ) : (
                      <span style={{ color: 'var(--text-main)' }}>{displayStudentName}</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        color: currentTier.color,
                        background: currentTier.bg,
                        border: `1px solid ${currentTier.border}`,
                        padding: '3px 10px',
                        borderRadius: '999px',
                      }}
                    >
                      {currentTier.name} · {student?.contestRating || 1200} Rating
                    </span>
                    <span style={{ fontSize: '0.78rem', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                      @{student?.username || user?.username}
                    </span>
                  </div>
                </div>
              </div>

              {(() => {
                const gpaNum = Number(summary.gpa10) || 0;
                const rankUpper = (summary.academicRank || '').toUpperCase();
                const certSealLabel =
                  gpaNum >= 8.5 || rankUpper.includes('XUẤT SẮC')
                    ? 'XUẤT SẮC'
                    : gpaNum >= 7.0 || rankUpper.includes('GIỎI')
                      ? 'GIỎI'
                      : 'CHỨNG NHẬN';
                return (
                  <div className="transcript3d-seal-scene" aria-hidden="true">
                    <div className="transcript3d-seal-spin">
                      <div className="transcript3d-seal-face tier-gold">
                        <span style={{ fontSize: '0.5rem', fontWeight: 600, letterSpacing: '0em' }}>THPT TRÍ ĐỨC</span>
                        <Award size={18} strokeWidth={2.4} style={{ margin: '2px 0' }} />
                        <span style={{ fontSize: '0.56rem', fontWeight: 600 }}>{certSealLabel}</span>
                      </div>
                      <div className="transcript3d-seal-face transcript3d-seal-back tier-gold">
                        <span style={{ fontSize: '0.5rem', fontWeight: 600 }}>XÁC THỰC</span>
                        <Sparkles size={16} />
                        <span style={{ fontSize: '0.55rem', fontWeight: 600 }}>CHAUCAO</span>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* 4 Key Certificate Metrics */}
            <div style={{ position: 'relative', zIndex: 3, display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '12px' }}>
              <div style={{ padding: '12px 14px', borderRadius: '14px', background: 'var(--bg-app)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'none' }}>GPA Hệ 10</div>
                <div style={{ fontSize: '1.38rem', fontWeight: 600, color: 'var(--accent-emerald)', marginTop: '4px' }}>
                  {Number(summary.gpa10 || 0).toFixed(2)}
                </div>
              </div>
              <div style={{ padding: '12px 14px', borderRadius: '14px', background: 'var(--bg-app)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'none' }}>Xếp Loại</div>
                <div style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--primary)', marginTop: '8px' }}>
                  {summary.academicRank}
                </div>
              </div>
              <div style={{ padding: '12px 14px', borderRadius: '14px', background: 'var(--bg-app)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'none' }}>Bài Đã Giải</div>
                <div style={{ fontSize: '1.38rem', fontWeight: 600, color: 'var(--accent-cyan)', marginTop: '4px' }}>
                  {summary.totalProblemsSolved}
                </div>
              </div>
              <div style={{ padding: '12px 14px', borderRadius: '14px', background: 'var(--bg-app)', border: '1px solid var(--border-subtle)', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'none' }}>Điểm Thành Tựu</div>
                <div style={{ fontSize: '1.38rem', fontWeight: 600, color: 'var(--accent-amber)', marginTop: '4px' }}>
                  {student?.achievementPoints || 0}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
