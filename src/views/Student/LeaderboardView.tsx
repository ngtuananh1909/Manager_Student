import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../../lib/api';
import { useCacheRevalidate } from '../../lib/apiCache';
import { isReducedMotionActive } from '../../context/ThemeContext';
import { Contest, LeaderboardEntry, Problem, ClassGroup, RatingLeaderboardEntry } from '../../types';
import { useNetwork } from '../../context/NetworkContext';
import { useAuth } from '../../context/AuthContext';
import { ColoredUsername, getRatingTier, RATING_TIERS } from '../../lib/rating';
import { Tilt3DCard } from '../../components/Tilt3DCard';
import { UserAvatar3D, CodeforcesNameplate, ProfileAuraWrapper } from '../../components/UserAvatar3D';
import {
  Trophy,
  RefreshCw,
  Filter,
  Search,
  ArrowLeft,
  Calendar,
  Clock,
  Layers,
  CheckCircle2,
  ChevronRight,
  Sparkles,
  Users,
  Zap,
  Flame,
  Crown,
  Medal,
  Award,
  TrendingUp,
  TrendingDown,
  Star,
  ExternalLink,
  GraduationCap,
  X
} from 'lucide-react';

export interface HallOfFameChampion {
  rank: number;
  userId: string;
  username: string;
  fullName: string;
  className?: string;
  avatarUrl?: string | null;
  equippedCosmetics?: Record<string, string | null> | null;
  rating: number;
  lastDelta?: number;
  mode: 'rating' | 'contest';
  primaryMetricLabel: string;
  primaryMetricValue: string;
  secondaryMetricLabel: string;
  secondaryMetricValue: string;
  acOrContestCountLabel: string;
  acOrContestCountValue: string;
  isMe: boolean;
}

const isStage3DDisabled = () =>
  typeof document !== 'undefined' &&
  (isReducedMotionActive() || document.documentElement.getAttribute('data-ui-3d') === 'off');

const HallOfFameEmberCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (isStage3DDisabled()) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const palette = [
      'rgba(251, 191, 36, ', // gold
      'rgba(245, 158, 11, ', // amber
      'rgba(148, 163, 184, ', // silver
      'rgba(249, 115, 22, ', // bronze
      'rgba(56, 189, 248, '  // spotlight cyan
    ];

    const motes = Array.from({ length: 42 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vy: 0.00045 + Math.random() * 0.0009,
      vx: (Math.random() - 0.5) * 0.00045,
      r: 1.2 + Math.random() * 2.4,
      phase: Math.random() * Math.PI * 2,
      color: palette[i % palette.length]
    }));

    const tick = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      ctx.clearRect(0, 0, w, h);

      for (const m of motes) {
        m.y -= m.vy;
        m.x += m.vx + Math.sin(now * 0.0012 + m.phase) * 0.00018;
        if (m.y < -0.05) {
          m.y = 1.05;
          m.x = Math.random();
        }
        if (m.x < -0.05) m.x = 1.05;
        if (m.x > 1.05) m.x = -0.05;

        const alpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(now * 0.0025 + m.phase));
        const px = m.x * w;
        const py = m.y * h;
        const grad = ctx.createRadialGradient(px, py, 0, px, py, m.r * 3.2);
        grad.addColorStop(0, `${m.color}${alpha.toFixed(2)})`);
        grad.addColorStop(1, `${m.color}0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, m.r * 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  if (isStage3DDisabled()) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 1
      }}
    />
  );
};

interface HallOfFamePodiumStageProps {
  champions: HallOfFameChampion[];
  serverUrl: string;
  onSelectChampion: (champ: HallOfFameChampion) => void;
  onOpenTranscript?: (champ: HallOfFameChampion) => void;
}

export const HallOfFamePodiumStage: React.FC<HallOfFamePodiumStageProps> = ({
  champions,
  serverUrl,
  onSelectChampion,
  onOpenTranscript
}) => {
  if (champions.length === 0) return null;

  // True Esports / Olympic order: #2 Silver (left), #1 Gold (center tallest), #3 Bronze (right)
  const orderedSlots: HallOfFameChampion[] =
    champions.length >= 3
      ? [champions[1], champions[0], champions[2]]
      : champions.length === 2
      ? [champions[1], champions[0]]
      : [champions[0]];

  const getRankVisual = (rank: number) => {
    if (rank === 1) {
      return {
        medal: '#1',
        title: 'QUÁN QUÂN #1',
        shortTitle: 'CHAMPION',
        plinthHeight: 88,
        accent: '#f59e0b',
        border: 'var(--medal-gold-border)',
        pillBg: 'var(--medal-gold-bg)',
        pillColor: 'var(--medal-gold-text)',
        cardBg: 'radial-gradient(circle at 50% 0%, rgba(251, 191, 36, 0.22), transparent 68%), var(--bg-card)',
        plinthFront: 'linear-gradient(180deg, #b45309 0%, #78350f 55%, #451a03 100%)',
        plinthTop: 'linear-gradient(135deg, #fde68a 0%, #f59e0b 55%, #b45309 100%)',
        plinthText: '#fef3c7',
        glow: '0 14px 36px rgba(245, 158, 11, 0.28)'
      };
    }
    if (rank === 2) {
      return {
        medal: '#2',
        title: 'Á QUÂN #2',
        shortTitle: 'RUNNER-UP',
        plinthHeight: 62,
        accent: '#38bdf8',
        border: 'var(--medal-silver-border)',
        pillBg: 'var(--medal-silver-bg)',
        pillColor: 'var(--medal-silver-text)',
        cardBg: 'radial-gradient(circle at 50% 0%, rgba(148, 163, 184, 0.18), transparent 68%), var(--bg-card)',
        plinthFront: 'linear-gradient(180deg, #475569 0%, #334155 55%, #1e293b 100%)',
        plinthTop: 'linear-gradient(135deg, #e2e8f0 0%, #94a3b8 55%, #475569 100%)',
        plinthText: 'rgba(255, 255, 255, 0.97)',
        glow: '0 10px 26px rgba(148, 163, 184, 0.22)'
      };
    }
    return {
      medal: '#3',
      title: 'QUÝ QUÂN #3',
      shortTitle: 'THIRD PLACE',
      plinthHeight: 46,
      accent: '#f97316',
      border: 'var(--medal-bronze-border)',
      pillBg: 'var(--medal-bronze-bg)',
      pillColor: 'var(--medal-bronze-text)',
      cardBg: 'radial-gradient(circle at 50% 0%, rgba(249, 115, 22, 0.16), transparent 68%), var(--bg-card)',
      plinthFront: 'linear-gradient(180deg, #9a3412 0%, #7c2d12 55%, #431407 100%)',
      plinthTop: 'linear-gradient(135deg, #fed7aa 0%, #ea580c 55%, #9a3412 100%)',
      plinthText: '#ffedd5',
      glow: '0 8px 22px rgba(249, 115, 22, 0.2)'
    };
  };

  const [collapsed, setCollapsed] = useState(false);

  return (
    <div
      data-testid="leaderboard-3d-stage"
      className="hof-3d-stage-shell"
      style={{
        position: 'relative',
        borderRadius: '16px',
        padding: collapsed ? '12px 18px' : '16px 20px 12px 20px',
        marginBottom: '16px',
        overflow: 'hidden',
        border: '1px solid var(--border-medium)',
        background: 'radial-gradient(ellipse at 50% 0%, rgba(245, 158, 11, 0.14) 0%, transparent 58%), var(--bg-surface)',
        boxShadow: 'var(--shadow-lg, 0 18px 42px rgba(0,0,0,0.18))'
      }}
    >
      <style>{`
        @keyframes hofSpotlightLeft {
          0%, 100% { transform: rotate(-18deg) scaleX(1); opacity: 0.42; }
          50% { transform: rotate(-10deg) scaleX(1.08); opacity: 0.62; }
        }
        @keyframes hofSpotlightRight {
          0%, 100% { transform: rotate(18deg) scaleX(1); opacity: 0.4; }
          50% { transform: rotate(10deg) scaleX(1.08); opacity: 0.58; }
        }
        @keyframes hofCrownFloat {
          0%, 100% { transform: translateY(0px) rotate(-3deg) scale(1); }
          50% { transform: translateY(-6px) rotate(3deg) scale(1.06); }
        }
        .hof-spotlight-left {
          animation: hofSpotlightLeft 7s ease-in-out infinite;
          transform-origin: top center;
        }
        .hof-spotlight-right {
          animation: hofSpotlightRight 8s ease-in-out infinite;
          transform-origin: top center;
        }
        .hof-crown-float {
          animation: hofCrownFloat 2.8s ease-in-out infinite;
        }
        html[data-ui-3d="off"] .hof-spotlight-left,
        html[data-ui-3d="off"] .hof-spotlight-right,
        html[data-ui-3d="off"] .hof-crown-float,
        html[data-reduced-motion="true"] .hof-spotlight-left,
        html[data-reduced-motion="true"] .hof-spotlight-right,
        html[data-reduced-motion="true"] .hof-crown-float {
          animation: none !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .hof-spotlight-left, .hof-spotlight-right, .hof-crown-float {
            animation: none !important;
          }
        }
      `}</style>

      {/* Dual Volumetric Stage Spotlights */}
      <div
        aria-hidden="true"
        className="hof-spotlight-left"
        style={{
          position: 'absolute',
          top: '-40px',
          left: '14%',
          width: '280px',
          height: '380px',
          background: 'linear-gradient(180deg, rgba(251, 191, 36, 0.24) 0%, rgba(251, 191, 36, 0.05) 55%, transparent 100%)',
          clipPath: 'polygon(42% 0%, 58% 0%, 100% 100%, 0% 100%)',
          filter: 'blur(10px)',
          pointerEvents: 'none',
          zIndex: 0
        }}
      />
      <div
        aria-hidden="true"
        className="hof-spotlight-right"
        style={{
          position: 'absolute',
          top: '-40px',
          right: '14%',
          width: '280px',
          height: '380px',
          background: 'linear-gradient(180deg, rgba(56, 189, 248, 0.22) 0%, rgba(168, 85, 247, 0.06) 55%, transparent 100%)',
          clipPath: 'polygon(42% 0%, 58% 0%, 100% 100%, 0% 100%)',
          filter: 'blur(10px)',
          pointerEvents: 'none',
          zIndex: 0
        }}
      />

      {/* Ambient Floating Gold/Silver/Bronze Ember Motes */}
      <HallOfFameEmberCanvas />

      {/* Stage Banner Header */}
      <div style={{ position: 'relative', zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: collapsed ? 0 : '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 12px',
              borderRadius: '999px',
              fontSize: '0.72rem',
              fontWeight: 600,
              letterSpacing: '0em',
              textTransform: 'none',
              background: 'var(--medal-gold-bg)',
              color: 'var(--medal-gold-text)',
              border: '1px solid var(--medal-gold-border)'
            }}
          >
            <Crown size={14} /> HALL OF FAME 3D STAGE
          </span>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
            Bục Vinh Quang Top 3 • Nhấn vào thẻ để xem Showcase 3D
          </span>
        </div>

        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => setCollapsed((prev) => !prev)}
          style={{ fontSize: '0.75rem', padding: '3px 10px', whiteSpace: 'nowrap' }}
        >
          {collapsed ? 'Mở rộng bục vinh quang' : 'Thu gọn'}
        </button>
      </div>

      {/* Stepped 3D Podium Grid (#2 Left, #1 Center Elevated, #3 Right) */}
      {!collapsed && (
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          display: 'grid',
          gridTemplateColumns:
            orderedSlots.length === 3
              ? 'minmax(230px, 1fr) minmax(265px, 1.14fr) minmax(230px, 1fr)'
              : orderedSlots.length === 2
              ? 'repeat(2, minmax(250px, 340px))'
              : 'minmax(280px, 380px)',
          justifyContent: 'center',
          alignItems: 'end',
          gap: '18px'
        }}
      >
        {orderedSlots.map((champ) => {
          const visual = getRankVisual(champ.rank);
          const tier = getRatingTier(champ.rating);
          const isFirst = champ.rank === 1;

          return (
            <div
              key={champ.userId}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'stretch',
                position: 'relative',
                paddingTop: isFirst ? '22px' : '0px'
              }}
            >
              {/* Floating Animated 3D Crown for #1 Champion */}
              {isFirst && (
                <div
                  className="hof-crown-float"
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: '-6px',
                    left: '50%',
                    marginLeft: '-22px',
                    width: '44px',
                    height: '44px',
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #fde047 0%, #f59e0b 65%, #b45309 100%)',
                    color: '#451a03',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 8px 24px rgba(245, 158, 11, 0.55), inset 0 2px 4px rgba(255,255,255,0.7)',
                    zIndex: 6,
                    border: '2px solid #fef3c7'
                  }}
                >
                  <Crown size={22} strokeWidth={2.5} />
                </div>
              )}

              {/* Interactive 3D Mouse-Tilt Holographic Podium Card */}
              <div
                role="button"
                tabIndex={0}
                data-testid={`podium-card-rank-${champ.rank}`}
                onClick={() => onSelectChampion(champ)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectChampion(champ);
                  }
                }}
                style={{ cursor: 'pointer', outline: 'none', position: 'relative', zIndex: 4 }}
                title={`Xem Showcase 3D của ${champ.fullName}`}
              >
                <Tilt3DCard
                  holographic
                  maxTilt={9}
                  className="glass-card card-hover"
                  style={{
                    padding: isFirst ? '16px 14px 12px 14px' : '12px 14px 10px 14px',
                    border: `1.5px solid ${visual.border}`,
                    background: visual.cardBg,
                    boxShadow: visual.glow,
                    borderBottomLeftRadius: '6px',
                    borderBottomRightRadius: '6px',
                    position: 'relative',
                    overflow: 'hidden'
                  }}
                >
                  {/* Top Badge Row */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', marginBottom: '12px' }}>
                    <span
                      className="badge lb-podium-medal-pill"
                      style={{
                        background: visual.pillBg,
                        color: visual.pillColor,
                        border: `1px solid ${visual.border}`,
                        fontWeight: 600,
                        fontSize: '0.75rem',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}
                    >
                      <span>{visual.medal}</span> {visual.title}
                    </span>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      {champ.isMe && (
                        <span className="badge badge-primary" style={{ fontSize: '0.66rem' }}>
                          Bạn
                        </span>
                      )}
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 600,
                          color: 'var(--primary)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px'
                        }}
                      >
                        <Sparkles size={11} /> 3D
                      </span>
                    </div>
                  </div>

                  {/* Avatar + Nameplate */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '8px', marginBottom: '12px' }}>
                    <UserAvatar3D
                      avatarUrl={champ.avatarUrl}
                      frameId={champ.equippedCosmetics?.avatar_frame}
                      name={champ.fullName || champ.username}
                      serverUrl={serverUrl}
                      size={isFirst ? 'lg' : 'md'}
                    />

                    <div style={{ maxWidth: '100%', overflow: 'hidden' }}>
                      {champ.equippedCosmetics?.nameplate ? (
                        <CodeforcesNameplate
                          name={champ.fullName || champ.username}
                          nameplateId={champ.equippedCosmetics.nameplate}
                          style={{ fontSize: isFirst ? '1.08rem' : '0.98rem' }}
                        />
                      ) : (
                        <ColoredUsername
                          username={champ.username}
                          fullName={champ.fullName}
                          rating={champ.rating}
                          style={{ fontSize: isFirst ? '1.08rem' : '0.98rem' }}
                        />
                      )}
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                        @{champ.username}{champ.className ? ` • ${champ.className}` : ''}
                      </div>
                    </div>
                  </div>

                  {/* Primary Metric Strip */}
                  <div
                    style={{
                      background: 'var(--bg-surface-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '10px',
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      marginBottom: '10px'
                    }}
                  >
                    <div>
                      <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'none', fontWeight: 600 }}>
                        {champ.primaryMetricLabel}
                      </div>
                      <div style={{ fontSize: isFirst ? '1.42rem' : '1.24rem', fontWeight: 600, color: champ.mode === 'rating' ? tier.color : 'var(--text-main)', lineHeight: 1.15 }}>
                        {champ.primaryMetricValue}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span
                        className="badge"
                        style={{
                          background: tier.bg,
                          color: tier.color,
                          border: `1px solid ${tier.border}`,
                          fontWeight: 600,
                          fontSize: '0.68rem'
                        }}
                      >
                        {tier.name}
                      </span>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '3px', fontWeight: 600 }}>
                        {champ.secondaryMetricValue}
                      </div>
                    </div>
                  </div>

                  {/* Footer Stats + Quick Transcript Action */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                    <span>
                      {champ.acOrContestCountLabel}: <strong style={{ color: 'var(--text-main)' }}>{champ.acOrContestCountValue}</strong>
                    </span>
                    {onOpenTranscript && (
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        style={{ padding: '2px 8px', fontSize: '0.7rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenTranscript(champ);
                        }}
                      >
                        <GraduationCap size={12} /> Học bạ
                      </button>
                    )}
                  </div>
                </Tilt3DCard>
              </div>

              {/* 3D Extruded Metallic Pedestal Plinth */}
              <div style={{ perspective: '700px', marginTop: '-2px', position: 'relative', zIndex: 3 }}>
                {/* Top Metallic Bevel Ledge */}
                <div
                  aria-hidden="true"
                  style={{
                    height: '14px',
                    margin: '0 4px',
                    background: visual.plinthTop,
                    clipPath: 'polygon(3% 0%, 97% 0%, 100% 100%, 0% 100%)',
                    boxShadow: 'inset 0 2px 3px rgba(255,255,255,0.55)'
                  }}
                />
                {/* Vertical Extruded Plinth Front Face */}
                <div
                  style={{
                    height: `${visual.plinthHeight}px`,
                    background: visual.plinthFront,
                    borderBottomLeftRadius: '10px',
                    borderBottomRightRadius: '10px',
                    border: `1px solid ${visual.border}`,
                    borderTop: 'none',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35), 0 12px 24px rgba(0,0,0,0.22)',
                    position: 'relative',
                    overflow: 'hidden'
                  }}
                >
                  <div
                    style={{
                      fontSize: isFirst ? '2rem' : '1.45rem',
                      fontWeight: 600,
                      lineHeight: 1,
                      color: visual.plinthText,
                      textShadow: '0 2px 10px rgba(0,0,0,0.45)',
                      letterSpacing: '0em'
                    }}
                  >
                    #{champ.rank}
                  </div>
                  <div
                    style={{
                      fontSize: '0.64rem',
                      fontWeight: 600,
                      letterSpacing: '0.14em',
                      color: visual.plinthText,
                      opacity: 0.9,
                      marginTop: '3px'
                    }}
                  >
                    {visual.shortTitle}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
};

export const LeaderboardView: React.FC = () => {
  const navigate = useNavigate();
  const { serverUrl, socket } = useNetwork();
  const { user } = useAuth();

  // Navigation Tab inside Leaderboard: 'rating' (Toàn trường) | 'contests' (Theo kỳ thi)
  const [activeTab, setActiveTab] = useState<'rating' | 'contests'>('rating');
  const [selectedChampion, setSelectedChampion] = useState<HallOfFameChampion | null>(null);
  const [ratingLeaderboard, setRatingLeaderboard] = useState<RatingLeaderboardEntry[]>([]);

  useEffect(() => {
    if (!selectedChampion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedChampion(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedChampion]);

  const navigateToChampionTranscript = useCallback(
    (champ: HallOfFameChampion) => {
      if (user?.role === 'host') {
        navigate(`/teacher/transcript?userId=${encodeURIComponent(champ.userId)}`);
      } else if (champ.isMe || champ.userId === user?.id) {
        navigate('/transcript');
      }
    },
    [navigate, user?.role, user?.id]
  );

  const renderChampionShowcaseModal = () => {
    if (!selectedChampion) return null;
    const tier = getRatingTier(selectedChampion.rating);
    const rankIcon = selectedChampion.rank === 1 ? '#1' : selectedChampion.rank === 2 ? '#2' : '#3';
    const rankLabel = selectedChampion.rank === 1 ? 'Quán Quân #1' : selectedChampion.rank === 2 ? 'Á Quân #2' : 'Quý Quân #3';
    return (
      <div
        className="modal-overlay"
        data-testid="champion-showcase-modal"
        role="dialog"
        aria-modal="true"
        aria-label={`Showcase 3D ${selectedChampion.fullName}`}
        onClick={() => setSelectedChampion(null)}
        style={{ zIndex: 1200, padding: '20px' }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{ width: '100%', maxWidth: '460px', position: 'relative' }}
        >
          <Tilt3DCard holographic maxTilt={8} style={{ borderRadius: '20px' }}>
            <ProfileAuraWrapper
              auraId={selectedChampion.equippedCosmetics?.profile_aura}
              style={{
                borderRadius: '20px',
                padding: '28px 24px 22px 24px',
                background: 'var(--bg-surface)',
                border: '1.5px solid var(--medal-gold-border)',
                boxShadow: '0 24px 60px rgba(0, 0, 0, 0.42)',
                textAlign: 'center',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setSelectedChampion(null)}
                aria-label="Đóng Showcase 3D"
                style={{
                  position: 'absolute',
                  top: '14px',
                  right: '14px',
                  padding: '5px',
                  borderRadius: '50%',
                  zIndex: 5
                }}
              >
                <X size={16} />
              </button>

              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 12px', borderRadius: '999px', background: 'var(--medal-gold-bg)', color: 'var(--medal-gold-text)', border: '1px solid var(--medal-gold-border)', fontSize: '0.74rem', fontWeight: 600, marginBottom: '18px' }}>
                <span>{rankIcon}</span> {rankLabel} • HALL OF FAME
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '14px' }}>
                <UserAvatar3D
                  avatarUrl={selectedChampion.avatarUrl}
                  frameId={selectedChampion.equippedCosmetics?.avatar_frame}
                  name={selectedChampion.fullName || selectedChampion.username}
                  serverUrl={serverUrl}
                  size="xl"
                />
              </div>

              <div style={{ marginBottom: '4px' }}>
                {selectedChampion.equippedCosmetics?.nameplate ? (
                  <CodeforcesNameplate
                    name={selectedChampion.fullName || selectedChampion.username}
                    nameplateId={selectedChampion.equippedCosmetics.nameplate}
                    style={{ fontSize: '1.35rem', fontWeight: 600 }}
                  />
                ) : (
                  <ColoredUsername
                    username={selectedChampion.username}
                    fullName={selectedChampion.fullName}
                    rating={selectedChampion.rating}
                    style={{ fontSize: '1.35rem' }}
                  />
                )}
              </div>

              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
                @{selectedChampion.username}{selectedChampion.className ? ` • Lớp ${selectedChampion.className}` : ''}
              </div>

              <div style={{ marginBottom: '18px' }}>
                <span
                  className="badge"
                  style={{
                    background: tier.bg,
                    color: tier.color,
                    border: `1px solid ${tier.border}`,
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    padding: '4px 12px'
                  }}
                >
                  {tier.name} ({selectedChampion.rating})
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '18px' }}>
                <div style={{ padding: '12px', borderRadius: '12px', background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'none', fontWeight: 600 }}>
                    {selectedChampion.primaryMetricLabel}
                  </div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 600, color: tier.color, marginTop: '2px' }}>
                    {selectedChampion.primaryMetricValue}
                  </div>
                </div>
                <div style={{ padding: '12px', borderRadius: '12px', background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'none', fontWeight: 600 }}>
                    {selectedChampion.acOrContestCountLabel}
                  </div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '2px' }}>
                    {selectedChampion.acOrContestCountValue}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                  onClick={() => {
                    const target = selectedChampion;
                    setSelectedChampion(null);
                    navigateToChampionTranscript(target);
                  }}
                >
                  <GraduationCap size={16} /> Xem Học Bạ &amp; Đồ Thị
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setSelectedChampion(null)}
                >
                  Đóng
                </button>
              </div>
            </ProfileAuraWrapper>
          </Tilt3DCard>
        </div>
      </div>
    );
  };
  const [loadingRating, setLoadingRating] = useState(false);
  const [searchRatingStudent, setSearchRatingStudent] = useState('');
  const [ratingClassFilter, setRatingClassFilter] = useState('ALL');
  const [ratingTierFilter, setRatingTierFilter] = useState('ALL');

  const [contests, setContests] = useState<Contest[]>([]);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [selectedContest, setSelectedContest] = useState<Contest | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [calculatingRatings, setCalculatingRatings] = useState(false);
  const [ratingMessage, setRatingMessage] = useState('');
  const [contestProblems, setContestProblems] = useState<Problem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingLeaderboard, setLoadingLeaderboard] = useState(false);

  // Filters for Contests List
  const [searchContest, setSearchContest] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'running' | 'ended' | 'upcoming'>('all');

  // Filter for Inside Contest Leaderboard
  const [selectedClass, setSelectedClass] = useState<string>('ALL');

  useEffect(() => {
    fetchInitialData();
    fetchRatingLeaderboard();
  }, [serverUrl]);

  // Live cross-user Avatar / 3D Frame / Codeforces Nameplate updates without F5
  useEffect(() => {
    const onCosmeticsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      if (!detail || !detail.userId) return;
      setRatingLeaderboard((prev) =>
        prev.map((row: any) =>
          row.userId === detail.userId
            ? {
                ...row,
                ...(detail.avatarUrl !== undefined ? { avatarUrl: detail.avatarUrl } : {}),
                ...(detail.equipped !== undefined ? { equippedCosmetics: detail.equipped } : {}),
              }
            : row
        )
      );
      setLeaderboard((prev) =>
        prev.map((row: any) =>
          row.userId === detail.userId
            ? {
                ...row,
                ...(detail.avatarUrl !== undefined ? { avatarUrl: detail.avatarUrl } : {}),
                ...(detail.equipped !== undefined ? { equippedCosmetics: detail.equipped } : {}),
              }
            : row
        )
      );
    };
    window.addEventListener('schooljudge:profile-cosmetics-updated', onCosmeticsUpdated);
    return () => window.removeEventListener('schooljudge:profile-cosmetics-updated', onCosmeticsUpdated);
  }, []);

  useEffect(() => {
    if (!socket) return;
    const handleRatingLbUpdate = (data: any) => {
      if (Array.isArray(data)) {
        setRatingLeaderboard(data);
      }
    };
    socket.on('leaderboard:rating:update', handleRatingLbUpdate);
    return () => {
      socket.off('leaderboard:rating:update', handleRatingLbUpdate);
    };
  }, [socket]);

  useEffect(() => {
    if (!selectedContest) return;

    fetchContestLeaderboard(selectedContest.id);

    if (socket) {
      const handleLeaderboardUpdate = (data: any) => {
        if (!data || !selectedContest) return;
        // If update is for this contest or general
        if (Array.isArray(data)) {
          setLeaderboard(data);
        } else if (data.contestId === selectedContest.id && Array.isArray(data.leaderboard)) {
          setLeaderboard(data.leaderboard);
        }
      };

      socket.on('leaderboard:update', handleLeaderboardUpdate);
      socket.on(`contest:${selectedContest.id}:leaderboard`, handleLeaderboardUpdate);

      return () => {
        socket.off('leaderboard:update', handleLeaderboardUpdate);
        socket.off(`contest:${selectedContest.id}:leaderboard`, handleLeaderboardUpdate);
      };
    }
  }, [selectedContest, serverUrl, socket]);

  const fetchInitialData = async (forceRefresh = false, silent = false) => {
    try {
      if (!silent) setLoading(true);
      const reqInit = forceRefresh ? { headers: { 'X-Bypass-Cache': '1' } } : undefined;
      const [contestRes, classRes] = await Promise.all([
        apiFetch(`${serverUrl}/api/contests`, reqInit),
        apiFetch(`${serverUrl}/api/classes`, reqInit)
      ]);
      if (contestRes.ok) {
        const contestData: Contest[] = await contestRes.json();
        setContests(contestData);
      }
      if (classRes.ok) {
        const classData: ClassGroup[] = await classRes.json();
        setClasses(classData);
      }
    } catch (e) {
      console.error('Error fetching contests:', e);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const fetchRatingLeaderboard = async (forceRefresh = false, silent = false) => {
    try {
      if (!silent) setLoadingRating(true);
      const reqInit = forceRefresh ? { headers: { 'X-Bypass-Cache': '1' } } : undefined;
      const res = await apiFetch(`${serverUrl}/api/leaderboard/rating`, reqInit);
      if (res.ok) {
        const data = await res.json();
        setRatingLeaderboard(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error('Error fetching rating leaderboard:', e);
    } finally {
      if (!silent) setLoadingRating(false);
    }
  };

  const fetchContestLeaderboard = async (contestId: string, forceRefresh = false, silent = false) => {
    try {
      if (!silent) setLoadingLeaderboard(true);
      const reqInit = forceRefresh ? { headers: { 'X-Bypass-Cache': '1' } } : undefined;
      const [lbRes, probRes] = await Promise.all([
        apiFetch(`${serverUrl}/api/contests/${contestId}/leaderboard`, reqInit),
        apiFetch(`${serverUrl}/api/problems`, reqInit)
      ]);

      if (lbRes.ok) {
        const lbData = await lbRes.json();
        setLeaderboard(Array.isArray(lbData) ? lbData : []);
      }

      if (probRes.ok) {
        const allProbs: Problem[] = await probRes.json();
        const contest = contests.find(c => c.id === contestId);
        if (contest && contest.problemIds) {
          const filtered = allProbs.filter(p => contest.problemIds.includes(p.id));
          setContestProblems(filtered);
        } else {
          setContestProblems(allProbs);
        }
      }
    } catch (e) {
      console.error('Error fetching contest leaderboard:', e);
    } finally {
      if (!silent) setLoadingLeaderboard(false);
    }
  };

  useCacheRevalidate(
    ['/api/leaderboard', '/api/contests', '/api/classes'],
    () => {
      if (selectedContest) {
        void fetchContestLeaderboard(selectedContest.id, false, true);
      } else if (activeTab === 'rating') {
        void fetchRatingLeaderboard(false, true);
      } else {
        void fetchInitialData(false, true);
      }
    },
    ['/leaderboard', '/teacher/leaderboard']
  );

  const getContestStatus = (contest: Contest): 'running' | 'upcoming' | 'ended' => {
    const now = Date.now();
    const start = new Date(contest.startTime).getTime();
    const end = new Date(contest.endTime).getTime();
    if (now < start) return 'upcoming';
    if (now > end || contest.status === 'ended') return 'ended';
    return 'running';
  };

  const getCategoryLabel = (category?: string) => {
    switch (category) {
      case 'midterm': return 'Giữa kỳ';
      case 'final': return 'Cuối kỳ';
      case 'regular': return 'Thường xuyên';
      case 'practice': return 'Luyện tập';
      case 'olympic': return 'Olympic';
      case 'hsg': return 'Thi HSG';
      default: return 'Kỳ thi chung';
    }
  };

  // Filtered contests list
  const filteredContests = contests.filter(c => {
    if (searchContest.trim()) {
      const q = searchContest.toLowerCase().trim();
      const matchTitle = (c.title || '').toLowerCase().includes(q);
      const matchDesc = (c.description || '').toLowerCase().includes(q);
      if (!matchTitle && !matchDesc) return false;
    }
    if (categoryFilter !== 'all' && (c.category || 'regular') !== categoryFilter) {
      return false;
    }
    if (statusFilter !== 'all') {
      const status = getContestStatus(c);
      if (status !== statusFilter) return false;
    }
    return true;
  });

  // Filtered entries by class
  const filteredLeaderboard = leaderboard.filter(entry => {
    if (selectedClass === 'ALL') return true;
    const classObj = classes.find(c => c.id === selectedClass);
    return entry.classId === selectedClass || (classObj && (entry.className === classObj.name || entry.className?.includes(classObj.name)));
  });

  const top3 = filteredLeaderboard.slice(0, 3);

  // Filtered rating leaderboard
  const filteredRatingList = ratingLeaderboard.filter(entry => {
    if (searchRatingStudent.trim()) {
      const q = searchRatingStudent.toLowerCase().trim();
      const matchName = (entry.fullName || '').toLowerCase().includes(q);
      const matchUser = (entry.username || '').toLowerCase().includes(q);
      if (!matchName && !matchUser) return false;
    }
    if (ratingClassFilter !== 'ALL') {
      const hasClass = (entry.classes && entry.classes.includes(ratingClassFilter)) ||
                       entry.classId === ratingClassFilter;
      if (!hasClass) return false;
    }
    if (ratingTierFilter !== 'ALL') {
      const tier = getRatingTier(entry.rating);
      if (tier.name !== ratingTierFilter) return false;
    }
    return true;
  });

  const top3Rating = filteredRatingList.slice(0, 3);
  const maxOverallRating = ratingLeaderboard.length > 0 ? Math.max(...ratingLeaderboard.map(r => r.rating)) : 1200;
  const avgOverallRating = ratingLeaderboard.length > 0 ? Math.round(ratingLeaderboard.reduce((acc, r) => acc + r.rating, 0) / ratingLeaderboard.length) : 1200;
  const topStudent = ratingLeaderboard.length > 0 ? ratingLeaderboard[0] : null;

  // FLIP (First -> Last -> Invert -> Play) reorder animation for realtime leaderboard updates
  const ratingRowRefs = useRef<Map<string, HTMLTableRowElement>>(new Map());
  const ratingPrevTopsRef = useRef<Map<string, number>>(new Map());
  const ratingPrevRanksRef = useRef<Map<string, number>>(new Map());
  const [ratingRankDeltas, setRatingRankDeltas] = useState<Record<string, number>>({});

  const contestRowRefs = useRef<Map<string, HTMLTableRowElement>>(new Map());
  const contestPrevTopsRef = useRef<Map<string, number>>(new Map());
  const contestPrevRanksRef = useRef<Map<string, number>>(new Map());
  const [contestRankDeltas, setContestRankDeltas] = useState<Record<string, number>>({});

  const setRatingRowRef = useCallback((id: string, el: HTMLTableRowElement | null) => {
    if (el) ratingRowRefs.current.set(id, el);
    else ratingRowRefs.current.delete(id);
  }, []);

  const setContestRowRef = useCallback((id: string, el: HTMLTableRowElement | null) => {
    if (el) contestRowRefs.current.set(id, el);
    else contestRowRefs.current.delete(id);
  }, []);

  const ratingOrderKey = filteredRatingList.map(e => e.userId).join(',');
  useLayoutEffect(() => {
    const newTops = new Map<string, number>();
    const newRanks = new Map<string, number>();
    const climbed: Record<string, number> = {};
    const reduced = isReducedMotionActive();
    const animatedRows: HTMLTableRowElement[] = [];

    filteredRatingList.forEach((entry, idx) => {
      const id = entry.userId;
      const rank = entry.rank || idx + 1;
      newRanks.set(id, rank);
      const el = ratingRowRefs.current.get(id);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      newTops.set(id, rect.top);

      const prevRank = ratingPrevRanksRef.current.get(id);
      if (typeof prevRank === 'number' && prevRank > rank) {
        climbed[id] = prevRank - rank;
      }

      const prevTop = ratingPrevTopsRef.current.get(id);
      if (!reduced && typeof prevTop === 'number' && rect.height > 0) {
        const delta = prevTop - rect.top;
        if (Math.abs(delta) > 1) {
          el.style.transition = 'none';
          el.style.transform = `translate3d(0, ${delta}px, 0)`;
          animatedRows.push(el);
        }
      }
    });

    if (animatedRows.length > 0) {
      // Force single layout flush before playing FLIP transform back to 0
      void animatedRows[0].offsetHeight;
      for (const el of animatedRows) {
        el.style.transition = 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translate3d(0, 0, 0)';
      }
    }

    ratingPrevTopsRef.current = newTops;
    ratingPrevRanksRef.current = newRanks;

    let clearDeltaTimer: ReturnType<typeof setTimeout> | null = null;
    if (Object.keys(climbed).length > 0) {
      setRatingRankDeltas(climbed);
      clearDeltaTimer = setTimeout(() => setRatingRankDeltas({}), 2800);
    }

    const cleanupTimer = animatedRows.length > 0
      ? setTimeout(() => {
          for (const el of animatedRows) {
            el.style.transition = '';
            el.style.transform = '';
          }
        }, 310)
      : null;

    return () => {
      if (clearDeltaTimer) clearTimeout(clearDeltaTimer);
      if (cleanupTimer) clearTimeout(cleanupTimer);
    };
  }, [ratingOrderKey]);

  const contestOrderKey = filteredLeaderboard.map(e => e.userId).join(',');
  useLayoutEffect(() => {
    const newTops = new Map<string, number>();
    const newRanks = new Map<string, number>();
    const climbed: Record<string, number> = {};
    const reduced = isReducedMotionActive();
    const animatedRows: HTMLTableRowElement[] = [];

    filteredLeaderboard.forEach((entry, idx) => {
      const id = entry.userId;
      const rank = idx + 1;
      newRanks.set(id, rank);
      const el = contestRowRefs.current.get(id);
      if (!el) return;
      const rect = el.getBoundingClientRect();
      newTops.set(id, rect.top);

      const prevRank = contestPrevRanksRef.current.get(id);
      if (typeof prevRank === 'number' && prevRank > rank) {
        climbed[id] = prevRank - rank;
      }

      const prevTop = contestPrevTopsRef.current.get(id);
      if (!reduced && typeof prevTop === 'number' && rect.height > 0) {
        const delta = prevTop - rect.top;
        if (Math.abs(delta) > 1) {
          el.style.transition = 'none';
          el.style.transform = `translate3d(0, ${delta}px, 0)`;
          animatedRows.push(el);
        }
      }
    });

    if (animatedRows.length > 0) {
      void animatedRows[0].offsetHeight;
      for (const el of animatedRows) {
        el.style.transition = 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translate3d(0, 0, 0)';
      }
    }

    contestPrevTopsRef.current = newTops;
    contestPrevRanksRef.current = newRanks;

    let clearDeltaTimer: ReturnType<typeof setTimeout> | null = null;
    if (Object.keys(climbed).length > 0) {
      setContestRankDeltas(climbed);
      clearDeltaTimer = setTimeout(() => setContestRankDeltas({}), 2800);
    }

    const cleanupTimer = animatedRows.length > 0
      ? setTimeout(() => {
          for (const el of animatedRows) {
            el.style.transition = '';
            el.style.transform = '';
          }
        }, 310)
      : null;

    return () => {
      if (clearDeltaTimer) clearTimeout(clearDeltaTimer);
      if (cleanupTimer) clearTimeout(cleanupTimer);
    };
  }, [contestOrderKey, selectedContest?.id]);

  // ==================== SCREEN 1: LEADERBOARD OVERVIEW (RATING & CONTESTS) ====================
  if (!selectedContest) {
    return (
      <div style={{ flex: 1, padding: '18px 28px', overflowY: 'auto' }}>
        {/* Top Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Trophy size={24} style={{ color: '#fbbf24' }} />
              <h2 style={{ fontSize: '1.3rem', margin: 0, fontWeight: 600 }}>Bảng Xếp Hạng</h2>
            </div>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', marginTop: '2px', marginBottom: 0 }}>
              Theo dõi bảng phong thần Rating Codeforces toàn trường và kết quả chi tiết từng kỳ thi
            </p>
          </div>

          <button
            className="btn btn-outline"
            onClick={() => {
              if (activeTab === 'rating') void fetchRatingLeaderboard(true);
              else void fetchInitialData(true);
            }}
            disabled={loading || loadingRating}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={15} className={(loading || loadingRating) ? 'animate-spin' : ''} />
            Làm mới dữ liệu
          </button>
        </div>

        {/* Tab Switcher */}
        <div style={{ display: 'flex', gap: '10px', marginBottom: '14px', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
          <button
            className={`btn ${activeTab === 'rating' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('rating')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '9px 18px', fontWeight: 600, fontSize: '0.92rem' }}
          >
            <Flame size={18} style={{ color: activeTab === 'rating' ? '#fff' : 'var(--tone-orange-text)' }} />
            BXH Rating Codeforces (Toàn trường)
            <span
              className="badge"
              style={{
                marginLeft: '4px',
                background: activeTab === 'rating' ? 'rgba(255,255,255,0.2)' : 'rgba(249, 115, 22, 0.15)',
                color: activeTab === 'rating' ? '#fff' : 'var(--tone-orange-text)',
                fontSize: '0.74rem'
              }}
            >
              {ratingLeaderboard.length}
            </span>
          </button>

          <button
            className={`btn ${activeTab === 'contests' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('contests')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '9px 18px', fontWeight: 600, fontSize: '0.92rem' }}
          >
            <Trophy size={18} style={{ color: activeTab === 'contests' ? '#fff' : 'var(--medal-gold-text)' }} />
            Bảng Điểm Theo Kỳ Thi
            <span
              className="badge"
              style={{
                marginLeft: '4px',
                background: activeTab === 'contests' ? 'rgba(255,255,255,0.2)' : 'rgba(234, 179, 8, 0.15)',
                color: activeTab === 'contests' ? '#fff' : 'var(--medal-gold-text)',
                fontSize: '0.74rem'
              }}
            >
              {contests.length}
            </span>
          </button>
        </div>

        {/* ==================== TAB 1: RATING CODEFORCES LEADERBOARD ==================== */}
        {activeTab === 'rating' && (
          <div>
            {/* KPI Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '14px' }}>
              <div className="glass-card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: 44, height: 44, borderRadius: '12px', background: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Users size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', textTransform: 'none', letterSpacing: '0em', fontWeight: 600 }}>Tổng Học Sinh</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 600, color: 'var(--text-main)' }}>{ratingLeaderboard.length}</div>
                </div>
              </div>

              <div className="glass-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: 44, height: 44, borderRadius: '12px', background: 'rgba(234, 179, 8, 0.12)', color: 'var(--medal-gold-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Crown size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', textTransform: 'none', letterSpacing: '0em', fontWeight: 600 }}>Rating Đỉnh Cao</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 600, color: 'var(--medal-gold-text)' }}>
                    {maxOverallRating}
                    {topStudent && (
                      <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginLeft: '6px', fontWeight: 500 }}>
                        ({topStudent.fullName})
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="glass-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: 44, height: 44, borderRadius: '12px', background: 'rgba(6, 182, 212, 0.12)', color: 'var(--tone-cyan-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <TrendingUp size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', textTransform: 'none', letterSpacing: '0em', fontWeight: 600 }}>Rating Trung Bình</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 600, color: 'var(--tone-cyan-text)' }}>{avgOverallRating}</div>
                </div>
              </div>

              <div className="glass-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
                <div style={{ width: 44, height: 44, borderRadius: '12px', background: 'rgba(168, 85, 247, 0.12)', color: '#a855f7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Award size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', textTransform: 'none', letterSpacing: '0em', fontWeight: 600 }}>Cấp Bậc Cao Nhất</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 600, color: topStudent ? getRatingTier(topStudent.rating).color : '#a855f7' }}>
                    {topStudent ? getRatingTier(topStudent.rating).name : 'Pupil'}
                  </div>
                </div>
              </div>
            </div>

            {/* 3D Championship Hall of Fame Podium Stage (Rating Top 3) */}
            {top3Rating.length > 0 && (
              <HallOfFamePodiumStage
                champions={top3Rating.map((entry, idx) => ({
                  rank: idx + 1,
                  userId: entry.userId,
                  username: entry.username,
                  fullName: entry.fullName || entry.username,
                  className: entry.className,
                  avatarUrl: (entry as any).avatarUrl ?? null,
                  equippedCosmetics: (entry as any).equippedCosmetics ?? null,
                  rating: entry.rating,
                  lastDelta: entry.lastDelta,
                  mode: 'rating' as const,
                  primaryMetricLabel: 'Rating Codeforces',
                  primaryMetricValue: String(entry.rating),
                  secondaryMetricLabel: 'Biến động',
                  secondaryMetricValue:
                    entry.lastDelta > 0
                      ? `+${entry.lastDelta} ▲`
                      : entry.lastDelta < 0
                      ? `${entry.lastDelta} ▼`
                      : `${entry.points} pts`,
                  acOrContestCountLabel: 'Đã thi',
                  acOrContestCountValue: `${entry.contestsCount} contest`,
                  isMe: user?.id === entry.userId
                }))}
                serverUrl={serverUrl}
                onSelectChampion={setSelectedChampion}
                onOpenTranscript={navigateToChampionTranscript}
              />
            )}

            {/* Search & Filter Bar */}
            <div className="glass-card" style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '22px', padding: '14px 18px', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
                <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  className="input-field"
                  placeholder="Tìm kiếm học sinh theo họ tên hoặc @username"
                  value={searchRatingStudent}
                  onChange={e => setSearchRatingStudent(e.target.value)}
                  style={{ paddingLeft: '36px', width: '100%' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Filter size={15} style={{ color: 'var(--accent-cyan)' }} />
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Lớp:</span>
                <select
                  className="input-field"
                  value={ratingClassFilter}
                  onChange={e => setRatingClassFilter(e.target.value)}
                  style={{ minWidth: '150px' }}
                >
                  <option value="ALL">Tất cả các lớp</option>
                  {classes.map(cls => (
                    <option key={cls.id} value={cls.id}>{cls.name}</option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Rating Rank:</span>
                <select
                  className="input-field"
                  value={ratingTierFilter}
                  onChange={e => setRatingTierFilter(e.target.value)}
                  style={{ minWidth: '160px' }}
                >
                  <option value="ALL">All Ranks</option>
                  {RATING_TIERS.map(tier => (
                    <option key={tier.name} value={tier.name}>
                      {tier.name}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ marginLeft: 'auto', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Hiển thị <strong>{filteredRatingList.length}</strong> / {ratingLeaderboard.length} học sinh
              </div>
            </div>

            {/* Rating Table */}
            {loadingRating ? (
              <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
                <RefreshCw size={32} className="animate-spin" style={{ color: 'var(--primary)', marginBottom: '12px' }} />
                <div style={{ fontSize: '0.92rem', fontWeight: 600 }}>Đang tải bảng xếp hạng rating...</div>
              </div>
            ) : filteredRatingList.length === 0 ? (
              <div className="glass-card" style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
                <Flame size={42} style={{ color: 'var(--text-muted)', marginBottom: '12px', opacity: 0.4 }} />
                <h3 style={{ fontSize: '1.1rem', color: 'var(--text-main)', marginBottom: '6px' }}>
                  Không tìm thấy học sinh nào
                </h3>
                <p style={{ fontSize: '0.85rem' }}>
                  Hãy thử thay đổi từ khóa tìm kiếm hoặc chọn bộ lọc lớp học / danh hiệu khác.
                </p>
              </div>
            ) : (
              <div className="glass-card" style={{ overflow: 'hidden', padding: 0 }}>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
                    <thead>
                      <tr style={{ background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '0.78rem', textTransform: 'none', letterSpacing: '0em' }}>
                        <th style={{ padding: '14px 18px', width: '70px', textAlign: 'center' }}>Hạng</th>
                        <th style={{ padding: '14px 18px' }}>Học sinh</th>
                        <th style={{ padding: '14px 18px' }}>Lớp</th>
                        <th style={{ padding: '14px 18px' }}>Cấp Bậc (CF)</th>
                        <th style={{ padding: '14px 18px', textAlign: 'right' }}>Rating Hiện Tại</th>
                        <th style={{ padding: '14px 18px', textAlign: 'center' }}>Biến Động Gần Nhất</th>
                        <th style={{ padding: '14px 18px', textAlign: 'center' }}>Kỳ Thi</th>
                        <th style={{ padding: '14px 18px', textAlign: 'right' }}>Điểm Thành Tựu</th>
                        <th style={{ padding: '14px 18px', textAlign: 'center', width: '110px' }}>Học Bạ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRatingList.map((entry) => {
                        const tier = getRatingTier(entry.rating);
                        const isMe = user?.id === entry.userId;
                        const initials = (entry.fullName || entry.username).slice(0, 2).toUpperCase();

                        const climbedBy = ratingRankDeltas[entry.userId] || 0;
                        return (
                          <tr
                            key={entry.userId}
                            ref={(el) => setRatingRowRef(entry.userId, el)}
                            style={{
                              borderBottom: '1px solid var(--border-color)',
                              background: isMe ? 'rgba(59, 130, 246, 0.08)' : undefined,
                              transition: 'background 0.2s',
                            }}
                            className={`table-row-hover${climbedBy > 0 ? ' lb-row-overtake' : ''}`}
                          >
                            {/* Rank */}
                            <td style={{ padding: '14px 18px', textAlign: 'center', fontWeight: 600 }}>
                              {entry.rank === 1 ? (
                                <span style={{ fontSize: '1.25rem', color: '#eab308' }} title="Hạng 1 Quán Quân">#1</span>
                              ) : entry.rank === 2 ? (
                                <span style={{ fontSize: '1.25rem', color: '#94a3b8' }} title="Hạng 2 Á Quân">#2</span>
                              ) : entry.rank === 3 ? (
                                <span style={{ fontSize: '1.25rem', color: '#d97706' }} title="Hạng 3 Quý Quân">#3</span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>#{entry.rank}</span>
                              )}
                              {climbedBy > 0 && (
                                <span className="lb-rank-delta-badge" title={`Vừa tăng ${climbedBy} hạng`}>
                                  ▲ +{climbedBy}
                                </span>
                              )}
                            </td>

                            {/* Student info */}
                            <td style={{ padding: '14px 18px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                <UserAvatar3D
                                  avatarUrl={(entry as any).avatarUrl}
                                  frameId={(entry as any).equippedCosmetics?.avatar_frame}
                                  name={entry.fullName || entry.username}
                                  serverUrl={serverUrl}
                                  size="sm"
                                />
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    {(entry as any).equippedCosmetics?.nameplate ? (
                                      <CodeforcesNameplate
                                        name={entry.fullName || entry.username}
                                        nameplateId={(entry as any).equippedCosmetics.nameplate}
                                        style={{ fontSize: '0.92rem' }}
                                      />
                                    ) : (
                                      <ColoredUsername
                                        username={entry.username}
                                        fullName={entry.fullName}
                                        rating={entry.rating}
                                        style={{ fontSize: '0.92rem' }}
                                      />
                                    )}
                                    {isMe && (
                                      <span className="badge badge-primary" style={{ fontSize: '0.65rem', padding: '1px 6px' }}>
                                        Bạn
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                                    @{entry.username}
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* Class */}
                            <td style={{ padding: '14px 18px' }}>
                              <span className="badge" style={{ background: 'rgba(148, 163, 184, 0.1)', color: 'var(--text-secondary)', border: '1px solid rgba(148, 163, 184, 0.2)' }}>
                                {entry.className}
                              </span>
                            </td>

                            {/* CF Tier Badge */}
                            <td style={{ padding: '14px 18px' }}>
                              <span
                                className="badge"
                                style={{
                                  background: tier.bg,
                                  color: tier.color,
                                  border: `1px solid ${tier.border}`,
                                  fontWeight: 600,
                                  fontSize: '0.74rem'
                                }}
                              >
                                {tier.name}
                              </span>
                            </td>

                            {/* Rating & Max */}
                            <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                              <div style={{ fontSize: '1.05rem', fontWeight: 600, color: tier.color }}>
                                {entry.rating}
                              </div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                Max: {entry.maxRating}
                              </div>
                            </td>

                            {/* Delta */}
                            <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                              {entry.lastDelta > 0 ? (
                                <span
                                  className="badge"
                                  style={{
                                    background: 'rgba(34, 197, 94, 0.15)',
                                    color: '#22c55e',
                                    border: '1px solid rgba(34, 197, 94, 0.3)',
                                    fontWeight: 600,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px'
                                  }}
                                >
                                  <TrendingUp size={12} /> +{entry.lastDelta}
                                </span>
                              ) : entry.lastDelta < 0 ? (
                                <span
                                  className="badge"
                                  style={{
                                    background: 'rgba(239, 68, 68, 0.15)',
                                    color: '#ef4444',
                                    border: '1px solid rgba(239, 68, 68, 0.3)',
                                    fontWeight: 600,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '3px'
                                  }}
                                >
                                  <TrendingDown size={12} /> {entry.lastDelta}
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>—</span>
                              )}
                            </td>

                            {/* Contests Count */}
                            <td style={{ padding: '14px 18px', textAlign: 'center', fontWeight: 600 }}>
                              {entry.contestsCount}
                            </td>

                            {/* Points */}
                            <td style={{ padding: '14px 18px', textAlign: 'right' }}>
                              <span
                                className="badge"
                                style={{
                                  background: 'rgba(245, 158, 11, 0.14)',
                                  color: 'var(--medal-amber-text)',
                                  border: '1px solid rgba(245, 158, 11, 0.3)',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                              >
                                <Zap size={12} /> {entry.points} pts
                              </span>
                            </td>

                            {/* Transcript Action (Teacher or own row only) */}
                            <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                              {(user?.role === 'host' || isMe) ? (
                                <button
                                  className="btn btn-ghost"
                                  style={{ padding: '5px 10px', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                                  onClick={() => {
                                    if (user?.role === 'host') {
                                      navigate(`/teacher/transcript?userId=${encodeURIComponent(entry.userId)}`);
                                    } else {
                                      navigate('/transcript');
                                    }
                                  }}
                                  title="Xem học bạ và đồ thị biến động"
                                >
                                  <ExternalLink size={13} /> Học bạ
                                </button>
                              ) : (
                                <span style={{ fontSize: '0.74rem', color: 'var(--ccj-on-surface-variant, var(--text-muted))' }}>—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== TAB 2: CONTEST LIST ==================== */}
        {activeTab === 'contests' && (
          <div>
            {/* Search & Filter Bar */}
        <div className="glass-card" style={{ display: 'flex', gap: '12px', alignItems: 'center', marginBottom: '22px', padding: '14px 18px', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="input-field"
              placeholder="Tìm kỳ thi theo tên hoặc nội dung"
              value={searchContest}
              onChange={e => setSearchContest(e.target.value)}
              style={{ paddingLeft: '36px', width: '100%' }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Filter size={15} style={{ color: 'var(--accent-cyan)' }} />
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Phân loại:</span>
            <select
              className="input-field"
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              style={{ minWidth: '150px' }}
            >
              <option value="all">Tất cả phân loại</option>
              <option value="regular">Thường xuyên</option>
              <option value="midterm">Giữa kỳ</option>
              <option value="final">Cuối kỳ</option>
              <option value="practice">Luyện tập</option>
              <option value="olympic">Olympic</option>
              <option value="hsg">Học sinh giỏi</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Trạng thái:</span>
            <select
              className="input-field"
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as any)}
              style={{ minWidth: '140px' }}
            >
              <option value="all">Tất cả trạng thái</option>
              <option value="running">Đang diễn ra</option>
              <option value="upcoming">Upcoming</option>
              <option value="ended">Ended</option>
            </select>
          </div>

          <div style={{ marginLeft: 'auto', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Tìm thấy <strong>{filteredContests.length}</strong> kỳ thi
          </div>
        </div>

        {/* Contests Grid */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px', color: 'var(--text-muted)' }}>
            <RefreshCw size={32} className="animate-spin" style={{ color: 'var(--primary)', marginBottom: '12px' }} />
            <div style={{ fontSize: '0.92rem', fontWeight: 600 }}>Đang tải danh sách kỳ thi...</div>
          </div>
        ) : filteredContests.length === 0 ? (
          <div className="glass-card" style={{ textAlign: 'center', padding: '60px 20px', color: 'var(--text-muted)' }}>
            <Trophy size={42} style={{ color: 'var(--text-muted)', marginBottom: '12px', opacity: 0.4 }} />
            <h3 style={{ fontSize: '1.1rem', color: 'var(--text-main)', marginBottom: '6px' }}>
              Không có kỳ thi nào phù hợp
            </h3>
            <p style={{ fontSize: '0.85rem' }}>
              Hãy thử thay đổi từ khóa tìm kiếm hoặc bỏ bớt các bộ lọc phân loại/trạng thái.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
            {filteredContests.map(c => {
              const status = getContestStatus(c);
              const statusBadge = status === 'running'
                ? { label: 'Đang diễn ra', bg: 'rgba(16, 185, 129, 0.15)', color: 'var(--accent-emerald)', border: 'rgba(16, 185, 129, 0.3)' }
                : status === 'upcoming'
                ? { label: 'Upcoming', bg: 'rgba(245, 158, 11, 0.15)', color: 'var(--accent-amber)', border: 'rgba(245, 158, 11, 0.3)' }
                : { label: 'Ended', bg: 'rgba(148, 163, 184, 0.15)', color: 'var(--text-muted)', border: 'rgba(148, 163, 184, 0.3)' };

              return (
                <div
                  key={c.id}
                  role="button"
                  tabIndex={0}
                  className="glass-card card-hover"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    padding: '20px',
                    cursor: 'pointer',
                    position: 'relative'
                  }}
                  onClick={() => setSelectedContest(c)}
                  onKeyDown={(e) => {
                    if (e.target !== e.currentTarget) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedContest(c);
                    }
                  }}
                >
                  <div>
                    {/* Header tags */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                      <span
                        className="badge"
                        style={{
                          background: statusBadge.bg,
                          color: statusBadge.color,
                          border: `1px solid ${statusBadge.border}`,
                          fontWeight: 600,
                          fontSize: '0.72rem'
                        }}
                      >
                        {statusBadge.label}
                      </span>

                      <span
                        className="badge badge-secondary"
                        style={{ fontSize: '0.72rem', padding: '2px 8px' }}
                      >
                        {getCategoryLabel(c.category)}
                      </span>
                    </div>

                    {/* Title */}
                    <h3 style={{ fontSize: '1.1rem', marginBottom: '8px', color: 'var(--text-main)', lineHeight: 1.3 }}>
                      {c.title}
                    </h3>

                    {c.description && (
                      <p style={{
                        fontSize: '0.82rem',
                        color: 'var(--text-secondary)',
                        marginBottom: '14px',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden'
                      }}>
                        {c.description}
                      </p>
                    )}

                    {/* Details Info */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Clock size={13} />
                        <span>Thời lượng: <strong>{c.durationMinutes || 45} phút</strong></span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Layers size={13} />
                        <span>Số bài tập: <strong>{c.problemIds?.length || 0} bài</strong></span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Calendar size={13} />
                        <span>{new Date(c.startTime).toLocaleDateString('vi-VN')}</span>
                      </div>
                    </div>
                  </div>

                  {/* Action Button */}
                  <button
                    className="btn btn-primary"
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      fontSize: '0.85rem'
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedContest(c);
                    }}
                  >
                    <Trophy size={16} /> Xem Bảng Xếp Hạng <ChevronRight size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
          </div>
        )}
        {renderChampionShowcaseModal()}
      </div>
    );
  }

  // ==================== SCREEN 2: CONTEST SPECIFIC LEADERBOARD ====================
  const status = getContestStatus(selectedContest);

  return (
    <div style={{ flex: 1, padding: '24px 36px', overflowY: 'auto' }}>
      {/* Top Navigation & Back Button */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
        <button
          className="btn btn-outline"
          onClick={() => setSelectedContest(null)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem' }}
        >
          <ArrowLeft size={16} /> Quay lại danh sách kỳ thi
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* Quick contest switcher */}
          <select
            className="input-field"
            value={selectedContest.id}
            onChange={e => {
              const next = contests.find(c => c.id === e.target.value);
              if (next) setSelectedContest(next);
            }}
            style={{ fontSize: '0.84rem', minWidth: '220px' }}
          >
            {contests.map(c => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>

          {/* Filter by Class */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Filter size={15} style={{ color: 'var(--text-muted)' }} />
            <select
              className="input-field"
              value={selectedClass}
              onChange={e => setSelectedClass(e.target.value)}
              style={{ fontSize: '0.84rem', minWidth: '150px' }}
            >
              <option value="ALL">Tất cả các lớp</option>
              {classes.map(cls => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </select>
          </div>

          <button
            className="btn btn-outline"
            onClick={() => void fetchContestLeaderboard(selectedContest.id, true)}
            disabled={loadingLeaderboard}
            title="Làm mới bảng xếp hạng"
          >
            <RefreshCw size={15} className={loadingLeaderboard ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Contest Header Card */}
      <div className="glass-card" style={{ padding: '20px 24px', marginBottom: '24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
              <Trophy size={24} style={{ color: '#fbbf24' }} />
              <h2 style={{ fontSize: '1.4rem', margin: 0 }}>{selectedContest.title}</h2>
              <span className="badge badge-secondary" style={{ fontSize: '0.74rem' }}>
                {getCategoryLabel(selectedContest.category)}
              </span>
              <span className={`badge ${status === 'running' ? 'badge-primary' : 'badge-outline'}`} style={{ fontSize: '0.74rem' }}>
                {status === 'running' ? 'Đang diễn ra' : status === 'upcoming' ? 'Upcoming' : 'Ended'}
              </span>
            </div>
            {selectedContest.description && (
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: 0 }}>
                {selectedContest.description}
              </p>
            )}
          </div>

          <div style={{ display: 'flex', gap: '18px', alignItems: 'center' }}>
            {user?.role === 'host' && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={async () => {
                  if (!selectedContest) return;
                  if (!confirm(`Bạn có chắc muốn tính toán và cập nhật biến động Rating Codeforces cho kỳ thi "${selectedContest.title}" không?`)) return;
                  try {
                    setCalculatingRatings(true);
                    const res = await apiFetch(`${serverUrl}/api/contests/${selectedContest.id}/calculate-ratings`, { method: 'POST' });
                    const json = await res.json();
                    if (res.ok && json.success) {
                      setRatingMessage(`✓ Đã cập nhật Rating cho ${json.count} thí sinh!`);
                      setTimeout(() => setRatingMessage(''), 4000);
                      fetchContestLeaderboard(selectedContest.id);
                    } else {
                      alert('Lỗi: ' + (json.error || 'Không thể tính rating'));
                    }
                  } catch (e: any) {
                    alert('Lỗi: ' + e.message);
                  } finally {
                    setCalculatingRatings(false);
                  }
                }}
                disabled={calculatingRatings}
                style={{ fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(234, 179, 8, 0.15)', borderColor: 'rgba(234, 179, 8, 0.35)', color: 'var(--medal-gold-text)' }}
              >
                <Zap size={14} /> {calculatingRatings ? 'Đang tính...' : 'Tính Rating Codeforces'}
              </button>
            )}
            {ratingMessage && (
              <span style={{ fontSize: '0.76rem', color: 'var(--accent-emerald)', fontWeight: 600 }}>
                {ratingMessage}
              </span>
            )}
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>TỔNG THÍ SINH</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-main)' }}>
                {filteredLeaderboard.length}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>TỔNG ĐIỂM ĐỀ</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--accent-cyan)' }}>
                {selectedContest.totalScore || 100}đ
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3D Championship Hall of Fame Podium Stage (Contest Top 3) */}
      {top3.length >= 1 && (
        <HallOfFamePodiumStage
          champions={top3.map((entry, idx) => {
            const classObj = classes.find(c => c.id === entry.classId);
            return {
              rank: idx + 1,
              userId: entry.userId,
              username: entry.username,
              fullName: entry.userName || entry.username,
              className: entry.className || classObj?.name || entry.classId || '',
              avatarUrl: (entry as any).avatarUrl ?? null,
              equippedCosmetics: (entry as any).equippedCosmetics ?? null,
              rating: entry.rating || 1200,
              mode: 'contest' as const,
              primaryMetricLabel: 'Tổng điểm kỳ thi',
              primaryMetricValue: `${entry.totalScore}đ`,
              secondaryMetricLabel: 'Rating',
              secondaryMetricValue: `Rating ${entry.rating || 1200}`,
              acOrContestCountLabel: 'Bài AC',
              acOrContestCountValue: `${entry.problemsSolved} bài`,
              isMe: user?.id === entry.userId
            };
          })}
          serverUrl={serverUrl}
          onSelectChampion={setSelectedChampion}
          onOpenTranscript={navigateToChampionTranscript}
        />
      )}

      {/* Main Leaderboard Table */}
      {loadingLeaderboard ? (
        <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
          <RefreshCw size={24} className="animate-spin" style={{ color: 'var(--primary)', marginBottom: '8px' }} />
          <div>Đang tải kết quả thi...</div>
        </div>
      ) : filteredLeaderboard.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
          <Trophy size={32} style={{ opacity: 0.4, marginBottom: '8px' }} />
          <div>Chưa có bài nộp nào cho kỳ thi này.</div>
        </div>
      ) : (
        <div className="glass-panel" style={{ overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                <th style={{ padding: '14px 18px', width: '70px', textAlign: 'center' }}>HẠNG</th>
                <th style={{ padding: '14px 18px' }}>HỌC SINH (RATING CF)</th>
                <th style={{ padding: '14px 18px', width: '120px' }}>LỚP</th>
                <th style={{ padding: '14px 18px', textAlign: 'center', width: '130px' }}>RATING</th>
                <th style={{ padding: '14px 18px', textAlign: 'center', width: '110px' }}>TỔNG ĐIỂM</th>
                <th style={{ padding: '14px 18px', textAlign: 'center', width: '100px' }}>SỐ BÀI AC</th>
                {contestProblems.map(p => (
                  <th key={p.id} style={{ padding: '14px 14px', textAlign: 'center', fontFamily: 'var(--font-mono)' }}>
                    {p.code}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredLeaderboard.map((entry, idx) => {
                const classObj = classes.find(c => c.id === entry.classId);
                const rTier = getRatingTier(entry.rating || 1200);
                const climbedBy = contestRankDeltas[entry.userId] || 0;
                return (
                  <tr
                    key={entry.userId}
                    ref={(el) => setContestRowRef(entry.userId, el)}
                    style={{ borderBottom: '1px solid var(--border-subtle)' }}
                    className={`table-row-hover${climbedBy > 0 ? ' lb-row-overtake' : ''}`}
                  >
                    <td style={{ padding: '14px 18px', fontWeight: 600, textAlign: 'center' }}>
                      {idx === 0 ? '#1 1' : idx === 1 ? '#2 2' : idx === 2 ? '#3 3' : idx + 1}
                      {climbedBy > 0 && (
                        <span className="lb-rank-delta-badge" title={`Vừa tăng ${climbedBy} hạng`}>
                          ▲ +{climbedBy}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '14px 18px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <UserAvatar3D
                          avatarUrl={(entry as any).avatarUrl}
                          frameId={(entry as any).equippedCosmetics?.avatar_frame}
                          name={entry.userName || entry.username}
                          serverUrl={serverUrl}
                          size="sm"
                        />
                        <div>
                          {(entry as any).equippedCosmetics?.nameplate ? (
                            <CodeforcesNameplate
                              name={entry.userName || entry.username}
                              nameplateId={(entry as any).equippedCosmetics.nameplate}
                            />
                          ) : (
                            <ColoredUsername username={entry.username} fullName={entry.userName} rating={entry.rating || 1200} showBadge={true} />
                          )}
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>@{entry.username}</div>
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: '14px 18px', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                      {entry.className || classObj?.name || entry.classId || 'Tự do'}
                    </td>
                    <td style={{ padding: '14px 18px', textAlign: 'center' }}>
                      <span style={{
                        fontWeight: 600,
                        fontFamily: 'var(--font-mono)',
                        color: rTier.color,
                        background: rTier.bg,
                        border: `1px solid ${rTier.border}`,
                        padding: '2px 8px',
                        borderRadius: '12px',
                        fontSize: '0.8rem'
                      }}>
                        {entry.rating || 1200}
                      </span>
                    </td>
                    <td style={{ padding: '14px 18px', textAlign: 'center', fontWeight: 600, fontSize: '1rem', color: 'var(--accent-cyan)' }}>
                      {entry.totalScore}
                    </td>
                    <td style={{ padding: '14px 18px', textAlign: 'center', fontWeight: 600, color: 'var(--accent-emerald)' }}>
                      {entry.problemsSolved}
                    </td>
                    {contestProblems.map(p => {
                      const probResult = entry.solvedProblems ? entry.solvedProblems[p.id] : null;
                      return (
                        <td key={p.id} style={{ padding: '14px 14px', textAlign: 'center' }}>
                          {probResult ? (
                            <span style={{
                              padding: '3px 8px',
                              borderRadius: 'var(--radius-sm)',
                              fontSize: '0.8rem',
                              fontWeight: 600,
                              background: probResult.status === 'AC' ? 'rgba(16, 185, 129, 0.15)' : 'rgba(244, 63, 94, 0.15)',
                              color: probResult.status === 'AC' ? 'var(--verdict-ac)' : 'var(--verdict-wa)',
                              border: `1px solid ${probResult.status === 'AC' ? 'rgba(16, 185, 129, 0.3)' : 'rgba(244, 63, 94, 0.3)'}`
                            }}>
                              {probResult.score}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>-</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {renderChampionShowcaseModal()}
    </div>
  );
};
