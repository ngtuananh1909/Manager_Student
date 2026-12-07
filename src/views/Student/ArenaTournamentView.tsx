import React, { useState, useEffect, useRef } from 'react';
import { apiFetch } from '../../lib/api';
import { useNetwork } from '../../context/NetworkContext';
import { StatusBanner } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { VerdictBadge } from '../../components/VerdictBadge';
import { StatementViewer } from '../../components/StatementViewer';
import { isReducedMotionActive } from '../../context/ThemeContext';
import { UserAvatar3D, CodeforcesNameplate } from '../../components/UserAvatar3D';
import { triggerCelebration3D } from '../../components/Celebration3D';
import { stripSlopText } from '../../components/VfxStudio/cutsceneConfig';
import { Emblem3DImg } from '../../components/VfxStudio/emblemAssets';
import { getRatingTier } from '../../lib/rating';
import type { EquippedCosmetics } from '../../types/cosmetics';
import Editor from '@monaco-editor/react';
import { attachSmartSuggestDismiss, registerCppSuggestions } from '../../lib/monacoCppSuggestions';
import {
  Swords,
  Flame,
  Trophy,
  Clock,
  Zap,
  Play,
  X,
  CheckCircle2,
  AlertCircle,
  Code2,
  RotateCw,
  Search,
  Award,
  ChevronRight,
  Sparkles,
  Flag,
  Bot,
  FileText,
  Cpu
} from 'lucide-react';

interface ArenaProfile {
  userId: string;
  username: string;
  fullName: string;
  avatarUrl?: string | null;
  equippedCosmetics?: EquippedCosmetics;
  rating: number;
  points?: number;
  wins: number;
  losses: number;
  draws: number;
  winRate: number;
}

interface LeaderboardEntry {
  id: string;
  username: string;
  fullName: string;
  avatarUrl?: string | null;
  equippedCosmetics?: EquippedCosmetics;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  points: number;
  winRate: number;
}

interface ActiveMatch {
  matchId: string;
  status: 'RUNNING' | 'FINISHED';
  startTime: number;
  endTime: number;
  remainingSeconds: number;
  problem: {
    id: string;
    code: string;
    title: string;
    timeLimit: number;
    memoryLimit: number;
    description: string;
    statementHtml?: string;
    statementPdf?: string;
    pdfUrl?: string;
    pdfFileName?: string;
    contestTitle?: string;
    contestId?: string;
    samples: any[];
  };
  me: {
    userId: string;
    username: string;
    fullName: string;
    avatarUrl?: string | null;
    equippedCosmetics?: EquippedCosmetics;
    rating: number;
    score: number;
    submissionsCount: number;
    bestStatus: string;
  };
  opponent: {
    userId: string;
    username: string;
    fullName: string;
    avatarUrl?: string | null;
    equippedCosmetics?: EquippedCosmetics;
    rating: number;
    score: number;
    submissionsCount: number;
    bestStatus: string;
    isBot?: boolean;
  };
}

interface GameOverSummary {
  matchId: string;
  winnerId: string | null;
  winReason: string;
  player1: any;
  player2: any;
}

const DEFAULT_ARENA_CPP = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    // Viết code thi đấu tốc độ ở đây!

    return 0;
}
`;

const isArena3DDisabled = () =>
  typeof document !== 'undefined' &&
  (isReducedMotionActive() || document.documentElement.getAttribute('data-ui-3d') === 'off');

function playArenaClashChord() {
  if (isArena3DDisabled()) return;
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Sub-bass impact thump
    const bass = ctx.createOscillator();
    const bassGain = ctx.createGain();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(145, now);
    bass.frequency.exponentialRampToValueAtTime(42, now + 0.34);
    bassGain.gain.setValueAtTime(0.24, now);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    bass.connect(bassGain).connect(ctx.destination);
    bass.start(now);
    bass.stop(now + 0.44);

    // Metallic power-fifth clash chord (D4 + A4 + D5)
    const freqs = [293.66, 440.0, 587.33];
    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 1 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f * 0.92, now);
      osc.frequency.exponentialRampToValueAtTime(f, now + 0.08);
      gain.gain.setValueAtTime(0.075, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + 0.01);
      osc.stop(now + 0.68);
    });

    window.setTimeout(() => {
      try { void ctx.close(); } catch {}
    }, 850);
  } catch {
    // Ignore autoplay restrictions
  }
}

interface ClashIntroData {
  p1: string;
  p2: string;
  p1Rating?: number;
  p2Rating?: number;
  p1Avatar?: string | null;
  p1Frame?: string | null;
  p1Nameplate?: string | null;
  p2Avatar?: string | null;
  p2Frame?: string | null;
  p2Nameplate?: string | null;
}

/** 60fps Canvas 2D Additive-Bloom Clash FX: diagonal lightning seam, dual shockwaves, 90+ sparks */
const ArenaVsClashCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (isArena3DDisabled()) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const sparks = Array.from({ length: 96 }, (_, i) => {
      const angle = (Math.PI * 2 * i) / 96 + (Math.random() - 0.5) * 0.25;
      const speed = 3.2 + Math.random() * 11.5;
      return {
        x: window.innerWidth * 0.5,
        y: window.innerHeight * 0.5,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 1.6 + Math.random() * 3.2,
        life: 1,
        decay: 0.012 + Math.random() * 0.018,
        color: i % 3 === 0 ? '#38bdf8' : i % 3 === 1 ? '#fb7185' : '#fde047'
      };
    });

    const startTime = performance.now();
    let rafId = 0;

    const drawLightningSeam = (w: number, h: number, elapsed: number) => {
      const topX = w * 0.56;
      const botX = w * 0.44;
      const segments = 16;

      // Primary glowing white-gold bolt + outer cyan/crimson aura
      for (let pass = 0; pass < 3; pass++) {
        ctx.beginPath();
        ctx.moveTo(topX, 0);
        for (let s = 1; s < segments; s++) {
          const t = s / segments;
          const bx = topX + (botX - topX) * t;
          const by = h * t;
          const jitter = Math.sin(elapsed * 0.05 + s * 2.7 + pass * 1.9) * (pass === 0 ? 22 : 12);
          ctx.lineTo(bx + jitter, by);
        }
        ctx.lineTo(botX, h);
        ctx.strokeStyle =
          pass === 0
            ? 'rgba(56, 189, 248, 0.55)'
            : pass === 1
            ? 'rgba(244, 63, 94, 0.6)'
            : 'rgba(255, 255, 255, 0.92)';
        ctx.lineWidth = pass === 0 ? 10 : pass === 1 ? 5 : 2.2;
        ctx.stroke();
      }
    };

    const tick = (now: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Crackling diagonal lightning seam
      drawLightningSeam(w, h, elapsed);

      // Dual expanding 3D shockwave rings from center
      const cx = w * 0.5;
      const cy = h * 0.5;
      const p1 = Math.min(1, elapsed / 780);
      const p2 = Math.min(1, Math.max(0, (elapsed - 110) / 820));
      if (p1 < 1) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.58);
        ctx.beginPath();
        ctx.arc(0, 0, 40 + p1 * Math.max(w, h) * 0.52, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - p1) * 0.85})`;
        ctx.lineWidth = 8 * (1 - p1) + 1.5;
        ctx.stroke();
        ctx.restore();
      }
      if (p2 > 0 && p2 < 1) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(1, 0.64);
        ctx.beginPath();
        ctx.arc(0, 0, 32 + p2 * Math.max(w, h) * 0.48, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(251, 113, 133, ${(1 - p2) * 0.85})`;
        ctx.lineWidth = 7 * (1 - p2) + 1.5;
        ctx.stroke();
        ctx.restore();
      }

      // 96 physics sparks bursting outward
      for (const sp of sparks) {
        if (sp.life <= 0) continue;
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vx *= 0.968;
        sp.vy *= 0.968;
        sp.life -= sp.decay;
        if (sp.life <= 0) continue;
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * sp.life, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = Math.max(1, sp.size * 0.55);
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(sp.x - sp.vx * 2.2, sp.y - sp.vy * 2.2);
        ctx.stroke();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  if (isArena3DDisabled()) return null;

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
        zIndex: 5
      }}
    />
  );
};

/** 60fps Rising Victory Starlight / Ember Canvas (zero canvas-confetti) */
const ArenaVictoryStarlightCanvas: React.FC<{ isVictory: boolean }> = ({ isVictory }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isVictory || isArena3DDisabled()) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const colors = ['rgba(251, 191, 36, ', 'rgba(52, 211, 153, ', 'rgba(254, 240, 138, ', 'rgba(56, 189, 248, '];
    const stars = Array.from({ length: 64 }, (_, i) => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vy: 0.7 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 0.5,
      r: 1.4 + Math.random() * 2.8,
      phase: Math.random() * Math.PI * 2,
      color: colors[i % colors.length]
    }));

    let rafId = 0;
    const tick = (now: number) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const s of stars) {
        s.y -= s.vy;
        s.x += s.vx + Math.sin(now * 0.002 + s.phase) * 0.3;
        if (s.y < -10) {
          s.y = h + 10;
          s.x = Math.random() * w;
        }
        const alpha = 0.3 + 0.65 * (0.5 + 0.5 * Math.sin(now * 0.004 + s.phase));
        const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 3.5);
        g.addColorStop(0, `${s.color}${alpha.toFixed(2)})`);
        g.addColorStop(1, `${s.color}0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isVictory]);

  if (!isVictory || isArena3DDisabled()) return null;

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
        zIndex: 0
      }}
    />
  );
};

/** Smooth Animated ELO Rating Surge Counter (e.g. 1200 -> 1225 (+25 ▲)) */
const AnimatedEloSurge: React.FC<{ startRating: number; delta: number }> = ({ startRating, delta }) => {
  const endRating = Math.max(0, startRating + delta);
  const [displayed, setDisplayed] = useState<number>(isArena3DDisabled() ? endRating : startRating);

  useEffect(() => {
    if (isArena3DDisabled() || delta === 0) {
      setDisplayed(endRating);
      return;
    }
    const startTime = performance.now();
    const duration = 900;
    let rafId = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayed(Math.round(startRating + delta * eased));
      if (t < 1) rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [startRating, delta, endRating]);

  const tier = getRatingTier(endRating);
  const isGain = delta > 0;
  const isLoss = delta < 0;

  return (
    <div data-testid="arena-elo-surge" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', fontFamily: 'var(--font-mono)' }}>
        <span style={{ fontSize: '0.92rem', color: 'var(--text-muted)', fontWeight: 600 }}>{startRating}</span>
        <span style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>→</span>
        <span
          style={{
            fontSize: '1.65rem',
            fontWeight: 600,
            color: tier.color,
            textShadow: isGain ? `0 0 18px ${tier.color}66` : 'none',
            fontVariantNumeric: 'tabular-nums'
          }}
        >
          {displayed}
        </span>
        <span
          style={{
            fontSize: '0.88rem',
            fontWeight: 600,
            padding: '2px 8px',
            borderRadius: '999px',
            background: isGain ? 'rgba(16, 185, 129, 0.16)' : isLoss ? 'rgba(244, 63, 94, 0.16)' : 'rgba(245, 158, 11, 0.16)',
            color: isGain ? 'var(--accent-emerald)' : isLoss ? 'var(--accent-rose)' : 'var(--accent-amber)'
          }}
        >
          {isGain ? `+${delta} ▲` : isLoss ? `${delta} ▼` : '+0 •'}
        </span>
      </div>
      <span
        className="badge"
        style={{
          background: tier.bg,
          color: tier.color,
          border: `1px solid ${tier.border}`,
          fontSize: '0.7rem',
          fontWeight: 600
        }}
      >
        {tier.name}
      </span>
    </div>
  );
};

export const ArenaTournamentView: React.FC = () => {
  const { serverUrl, socket } = useNetwork();
  const { user } = useAuth();

  // Arena State
  const [profile, setProfile] = useState<ArenaProfile>({
    userId: '',
    username: '',
    fullName: '',
    rating: 1200,
    wins: 0,
    losses: 0,
    draws: 0,
    winRate: 0
  });
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [arenaLoading, setArenaLoading] = useState(true);
  const [arenaError, setArenaError] = useState<string | null>(null);
  const [inQueue, setInQueue] = useState(false);
  const [queueTime, setQueueTime] = useState(0);

  // Active Match State
  const [match, setMatch] = useState<ActiveMatch | null>(null);
  const [code, setCode] = useState(DEFAULT_ARENA_CPP);
  const [submitting, setSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState<any>(null);
  const [gameOver, setGameOver] = useState<GameOverSummary | null>(null);
  const [clashIntro, setClashIntro] = useState<ClashIntroData | null>(null);
  const clashTimerRef = useRef<number | null>(null);
  const lastClashedMatchRef = useRef<string | null>(null);
  const [arenaToast, setArenaToast] = useState<{ type: 'info' | 'error' | 'success'; message: string } | null>(null);
  const [confirmSurrender, setConfirmSurrender] = useState(false);
  const submitShortcutRef = useRef<() => void>(() => {});
  const saveDraftShortcutRef = useRef<() => void>(() => {});

  const showArenaToast = (type: 'info' | 'error' | 'success', message: string) => {
    setArenaToast({ type, message });
    window.setTimeout(() => {
      setArenaToast((prev) => (prev?.message === message ? null : prev));
    }, 3500);
  };

  const triggerVsClashIntro = (matchData: ActiveMatch) => {
    if (!matchData?.matchId || lastClashedMatchRef.current === matchData.matchId) return;
    lastClashedMatchRef.current = matchData.matchId;
    if (isArena3DDisabled()) return;
    if (clashTimerRef.current) window.clearTimeout(clashTimerRef.current);
    const myCosmetics = matchData.me?.equippedCosmetics ?? profile.equippedCosmetics ?? (user as any)?.equippedCosmetics;
    const oppCosmetics = matchData.opponent?.equippedCosmetics;
    setClashIntro({
      p1: matchData.me?.fullName || user?.fullName || user?.username || 'Bạn',
      p2: matchData.opponent?.fullName || matchData.opponent?.username || 'Đối thủ',
      p1Rating: matchData.me?.rating ?? profile?.rating,
      p2Rating: matchData.opponent?.rating,
      p1Avatar: matchData.me?.avatarUrl ?? profile.avatarUrl ?? user?.avatarUrl ?? null,
      p1Frame: myCosmetics?.avatar_frame ?? null,
      p1Nameplate: myCosmetics?.nameplate ?? null,
      p2Avatar: matchData.opponent?.avatarUrl ?? (matchData.opponent?.isBot ? 'preset:pixel_bot' : null),
      p2Frame: oppCosmetics?.avatar_frame ?? (matchData.opponent?.isBot ? 'frame_expert' : null),
      p2Nameplate: oppCosmetics?.nameplate ?? null,
    });
    playArenaClashChord();
    clashTimerRef.current = window.setTimeout(() => {
      setClashIntro(null);
      clashTimerRef.current = null;
    }, 1750);
  };

  // Timer Ref
  const queueTimerRef = useRef<any>(null);

  const loadArenaData = async () => {
    setArenaLoading(true);
    setArenaError(null);
    try {
      await Promise.all([fetchProfile(), fetchLeaderboard(), checkActiveMatch()]);
    } catch (err: any) {
      setArenaError(err?.message || 'Không thể kết nối máy chủ Đấu trường LAN.');
    } finally {
      setArenaLoading(false);
    }
  };

  useEffect(() => {
    void loadArenaData();
  }, [serverUrl]);

  useEffect(() => {
    const onCosmeticsUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ userId?: string; avatarUrl?: string | null; equipped?: EquippedCosmetics }>).detail;
      if (!detail?.userId) return;
      const { userId, avatarUrl, equipped } = detail;

      setProfile((prev) => {
        if (prev.userId !== userId && user?.id !== userId) return prev;
        return {
          ...prev,
          ...(avatarUrl !== undefined ? { avatarUrl } : {}),
          ...(equipped ? { equippedCosmetics: equipped } : {}),
        };
      });

      setLeaderboard((prev) =>
        prev.map((row) =>
          row.id === userId
            ? {
                ...row,
                ...(avatarUrl !== undefined ? { avatarUrl } : {}),
                ...(equipped ? { equippedCosmetics: equipped } : {}),
              }
            : row
        )
      );

      setMatch((prev) => {
        if (!prev) return prev;
        let changed = false;
        let nextMe = prev.me;
        let nextOpp = prev.opponent;
        if (prev.me?.userId === userId) {
          changed = true;
          nextMe = {
            ...prev.me,
            ...(avatarUrl !== undefined ? { avatarUrl } : {}),
            ...(equipped ? { equippedCosmetics: equipped } : {}),
          };
        }
        if (prev.opponent?.userId === userId) {
          changed = true;
          nextOpp = {
            ...prev.opponent,
            ...(avatarUrl !== undefined ? { avatarUrl } : {}),
            ...(equipped ? { equippedCosmetics: equipped } : {}),
          };
        }
        return changed ? { ...prev, me: nextMe, opponent: nextOpp } : prev;
      });
    };

    window.addEventListener('schooljudge:profile-cosmetics-updated', onCosmeticsUpdated);
    return () => window.removeEventListener('schooljudge:profile-cosmetics-updated', onCosmeticsUpdated);
  }, [user?.id]);

  // Socket listeners
  useEffect(() => {
    if (!socket) return;

    const handleQueueStatus = (data: { inQueue: boolean }) => {
      setInQueue(data.inQueue);
      if (!data.inQueue) {
        setQueueTime(0);
        clearInterval(queueTimerRef.current);
      }
    };

    const handleMatchStart = (matchData: ActiveMatch) => {
      setInQueue(false);
      setQueueTime(0);
      clearInterval(queueTimerRef.current);
      setMatch(matchData);
      setCode(DEFAULT_ARENA_CPP);
      setSubmitFeedback(null);
      setGameOver(null);
      triggerVsClashIntro(matchData);
    };

    const handleTimerTick = (data: { remainingSeconds: number }) => {
      setMatch(prev => prev ? ({ ...prev, remainingSeconds: data.remainingSeconds }) : null);
    };

    const handleOpponentUpdate = (data: { opponentScore: number; opponentStatus: string; opponentSubmissions: number }) => {
      setMatch(prev => {
        if (!prev) return null;
        return {
          ...prev,
          opponent: {
            ...prev.opponent,
            score: data.opponentScore,
            bestStatus: data.opponentStatus,
            submissionsCount: data.opponentSubmissions
          }
        };
      });
    };

    const handleMyResult = (result: any) => {
      setSubmitting(false);
      setSubmitFeedback(result);
      setMatch(prev => {
        if (!prev) return null;
        return {
          ...prev,
          me: {
            ...prev.me,
            score: Math.max(prev.me.score, result.score),
            bestStatus: result.status,
            submissionsCount: prev.me.submissionsCount + 1
          }
        };
      });
    };

    const handleGameOver = (summary: GameOverSummary) => {
      setSubmitting(false);
      setGameOver(summary);
      fetchProfile();
      fetchLeaderboard();
      if (summary?.winnerId && summary.winnerId === user?.id) {
        const meSummary =
          summary.player1?.userId === user?.id
            ? summary.player1
            : summary.player2?.userId === user?.id
              ? summary.player2
              : null;
        const myScore = typeof meSummary?.score === 'number' ? meSummary.score : undefined;
        const winSubtitle =
          summary.winReason === 'KNOCKOUT_AC'
            ? 'Chiến thắng Knockout 100 điểm AC'
            : summary.winReason === 'HIGHEST_SCORE'
              ? 'Chiến thắng nhờ tổng điểm cao hơn đối thủ'
              : summary.winReason === 'SURRENDER'
                ? 'Đối thủ đã đầu hàng'
                : 'Chiến thắng trận đấu trường';
        triggerCelebration3D({
          title: 'Thắng Đấu Trường',
          subtitle: stripSlopText(winSubtitle),
          score: myScore,
          eventType: 'arena_win',
          isOfficialExam: false,
        });
      }
    };

    const handleReconnect = (matchData: ActiveMatch) => {
      setMatch(matchData);
    };

    socket.on('arena:queue_status', handleQueueStatus);
    socket.on('arena:match_start', handleMatchStart);
    socket.on('arena:timer_tick', handleTimerTick);
    socket.on('arena:opponent_update', handleOpponentUpdate);
    socket.on('arena:my_submission_result', handleMyResult);
    socket.on('arena:match_over', handleGameOver);
    socket.on('arena:reconnect', handleReconnect);

    return () => {
      if (clashTimerRef.current) {
        window.clearTimeout(clashTimerRef.current);
        clashTimerRef.current = null;
      }
      socket.off('arena:queue_status', handleQueueStatus);
      socket.off('arena:match_start', handleMatchStart);
      socket.off('arena:timer_tick', handleTimerTick);
      socket.off('arena:opponent_update', handleOpponentUpdate);
      socket.off('arena:my_submission_result', handleMyResult);
      socket.off('arena:match_over', handleGameOver);
      socket.off('arena:reconnect', handleReconnect);
    };
  }, [socket]);

  const fetchProfile = async () => {
    const res = await apiFetch(`${serverUrl}/api/arena/profile`);
    if (!res.ok) throw new Error(`Lỗi tải hồ sơ đấu trường (${res.status})`);
    setProfile(await res.json());
  };

  const fetchLeaderboard = async () => {
    const res = await apiFetch(`${serverUrl}/api/arena/leaderboard`);
    if (!res.ok) throw new Error(`Lỗi tải bảng xếp hạng đấu trường (${res.status})`);
    setLeaderboard(await res.json());
  };

  const checkActiveMatch = async () => {
    const res = await apiFetch(`${serverUrl}/api/arena/active-match`);
    if (!res.ok) throw new Error(`Lỗi kiểm tra trận đấu hiện tại (${res.status})`);
    const data = await res.json();
    if (data.hasActiveMatch && data.match) {
      setMatch(data.match);
      triggerVsClashIntro(data.match);
    }
  };

  const handleJoinQueue = () => {
    if (!socket) return;
    socket.emit('arena:join_queue');
    setInQueue(true);
    setQueueTime(0);
    queueTimerRef.current = setInterval(() => {
      setQueueTime(t => t + 1);
    }, 1000);
  };

  const handleLeaveQueue = () => {
    if (!socket) return;
    socket.emit('arena:leave_queue');
    setInQueue(false);
    setQueueTime(0);
    clearInterval(queueTimerRef.current);
  };

  const handleStartBot = (difficulty: 'easy' | 'medium' | 'hard') => {
    if (!socket) return;
    socket.emit('arena:start_bot_match', { difficulty });
  };

  const handleSubmitCode = () => {
    if (!socket || !match || submitting) return;
    if (!code.trim()) {
      showArenaToast('error', 'Vui lòng nhập code C++ trước khi nộp');
      return;
    }
    setSubmitting(true);
    socket.emit('arena:submit', { matchId: match.matchId, code });
  };

  const handleSaveArenaDraft = () => {
    if (!match) return;
    try {
      localStorage.setItem(`schooljudge_arena_draft_${match.matchId}`, code);
      showArenaToast('success', 'Đã lưu bản nháp code đấu trường (Ctrl+S)');
    } catch {}
  };

  submitShortcutRef.current = handleSubmitCode;
  saveDraftShortcutRef.current = handleSaveArenaDraft;

  const handleSurrender = () => {
    if (!confirmSurrender) {
      setConfirmSurrender(true);
      return;
    }
    setConfirmSurrender(false);
    if (!socket || !match) return;
    socket.emit('arena:surrender', { matchId: match.matchId });
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Rank Badge based on Achievement Points
  const getRankBadge = (pts: number) => {
    if (pts >= 1000) return { name: 'Chiến Tướng Hoàng Kim', color: 'var(--medal-amber-text)', bg: 'rgba(245,158,11,0.15)' };
    if (pts >= 600) return { name: 'Đại Đấu Sĩ Bạch Kim', color: 'var(--accent-cyan)', bg: 'rgba(56,189,248,0.15)' };
    if (pts >= 300) return { name: 'Đấu Sĩ Dũng Cảm', color: 'var(--accent-emerald)', bg: 'rgba(34,197,94,0.15)' };
    if (pts >= 100) return { name: 'Chiến Binh Tiên Phong', color: 'var(--accent-amber)', bg: 'rgba(245,158,11,0.15)' };
    return { name: 'Tân Binh Đấu Trường', color: 'var(--text-secondary)', bg: 'var(--bg-surface-elevated)' };
  };

  const myRank = getRankBadge(profile.points || 0);

  // ─── ACTIVE MATCH BATTLE ARENA ────────────────────────────────────────────
  if (match) {
    const isUrgent = (match.remainingSeconds || 900) < 120; // less than 2 mins
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden', position: 'relative' }}>
        <style>{`
          @keyframes arenaSlideInLeft {
            0% { transform: translateX(-18%) scale(1.06); opacity: 0; }
            100% { transform: translateX(0) scale(1); opacity: 1; }
          }
          @keyframes arenaSlideInRight {
            0% { transform: translateX(18%) scale(1.06); opacity: 0; }
            100% { transform: translateX(0) scale(1); opacity: 1; }
          }
          @keyframes arenaVsEmblemSlam {
            0% { transform: translate(-50%, -50%) scale(2.8) rotate(-14deg); opacity: 0; }
            55% { transform: translate(-50%, -50%) scale(0.92) rotate(4deg); opacity: 1; }
            100% { transform: translate(-50%, -50%) scale(1) rotate(0deg); opacity: 1; }
          }
          @keyframes arenaTugPulse {
            0%, 100% { transform: translate(-50%, -50%) scale(1); box-shadow: 0 0 12px #fde047, 0 0 24px #38bdf8; }
            50% { transform: translate(-50%, -50%) scale(1.28); box-shadow: 0 0 20px #ffffff, 0 0 34px #fb7185; }
          }
          @keyframes arenaCrestSpin3D {
            0% { transform: rotateY(0deg) translateY(0px); }
            50% { transform: rotateY(180deg) translateY(-6px); }
            100% { transform: rotateY(360deg) translateY(0px); }
          }
          .arena-cinema-left { animation: arenaSlideInLeft 360ms cubic-bezier(0.22, 1, 0.36, 1) forwards; }
          .arena-cinema-right { animation: arenaSlideInRight 360ms cubic-bezier(0.22, 1, 0.36, 1) forwards; }
          .arena-cinema-vs { animation: arenaVsEmblemSlam 460ms cubic-bezier(0.22, 1, 0.36, 1) forwards; }
          html[data-ui-3d="off"] .arena-cinema-left,
          html[data-ui-3d="off"] .arena-cinema-right,
          html[data-ui-3d="off"] .arena-cinema-vs,
          html[data-reduced-motion="true"] .arena-cinema-left,
          html[data-reduced-motion="true"] .arena-cinema-right,
          html[data-reduced-motion="true"] .arena-cinema-vs {
            animation: none !important;
          }
          @media (prefers-reduced-motion: reduce) {
            .arena-cinema-left, .arena-cinema-right, .arena-cinema-vs {
              animation: none !important;
            }
          }
        `}</style>
        {/* AAA Esports Diagonal Split-Screen 3D VS Clash Cinema */}
        {clashIntro && (
          <div
            data-testid="arena-vs-clash-cinema"
            aria-live="polite"
            onClick={() => {
              if (clashTimerRef.current) window.clearTimeout(clashTimerRef.current);
              setClashIntro(null);
            }}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1400,
              overflow: 'hidden',
              background: '#050814',
              cursor: 'pointer'
            }}
          >

            {/* Left Diagonal Banner: Cyan-Blue Player 1 */}
            <div
              className="arena-cinema-left"
              style={{
                position: 'absolute',
                inset: 0,
                clipPath: 'polygon(0 0, 56% 0, 44% 100%, 0 100%)',
                background: 'linear-gradient(135deg, #020617 0%, #0c4a6e 52%, #0284c7 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-start',
                paddingLeft: '9vw',
                zIndex: 2
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: '14px',
                  maxWidth: '340px',
                  padding: '28px 32px',
                  borderRadius: '20px',
                  background: 'rgba(2, 6, 23, 0.62)',
                  border: '1.5px solid rgba(56, 189, 248, 0.55)',
                  boxShadow: '0 20px 50px rgba(2, 132, 199, 0.45)',
                  backdropFilter: 'none'
                }}
              >
                <span style={{ fontSize: '0.74rem', fontWeight: 600, letterSpacing: '0.16em', color: '#38bdf8', textTransform: 'none' }}>
                  CHALLENGER • PLAYER 1
                </span>
                <UserAvatar3D
                  size="lg"
                  avatarUrl={clashIntro.p1Avatar}
                  frameId={clashIntro.p1Frame}
                  name={clashIntro.p1}
                  serverUrl={serverUrl}
                />
                <div style={{ fontSize: '1.35rem', fontWeight: 600, color: '#f8fafc' }}>
                  {clashIntro.p1Nameplate ? (
                    <CodeforcesNameplate name={clashIntro.p1} nameplateId={clashIntro.p1Nameplate} style={{ fontSize: '1.35rem' }} />
                  ) : (
                    clashIntro.p1
                  )}
                </div>
                {typeof clashIntro.p1Rating === 'number' && (
                  <span
                    className="badge"
                    style={{
                      background: 'rgba(56, 189, 248, 0.22)',
                      color: '#bae6fd',
                      border: '1px solid rgba(56, 189, 248, 0.65)',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 600,
                      fontSize: '0.84rem',
                      padding: '4px 14px'
                    }}
                  >
                    ELO {clashIntro.p1Rating}
                  </span>
                )}
              </div>
            </div>

            {/* Right Diagonal Banner: Crimson-Gold Player 2 */}
            <div
              className="arena-cinema-right"
              style={{
                position: 'absolute',
                inset: 0,
                clipPath: 'polygon(56% 0, 100% 0, 100% 100%, 44% 100%)',
                background: 'linear-gradient(225deg, #18040c 0%, #881337 52%, #e11d48 82%, #f59e0b 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                paddingRight: '9vw',
                zIndex: 2
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  textAlign: 'center',
                  gap: '14px',
                  maxWidth: '340px',
                  padding: '28px 32px',
                  borderRadius: '20px',
                  background: 'rgba(15, 5, 10, 0.64)',
                  border: '1.5px solid rgba(251, 113, 133, 0.6)',
                  boxShadow: '0 20px 50px rgba(225, 29, 72, 0.45)',
                  backdropFilter: 'none'
                }}
              >
                <span style={{ fontSize: '0.74rem', fontWeight: 600, letterSpacing: '0.16em', color: '#fda4af', textTransform: 'none' }}>
                  🔥 OPPONENT • PLAYER 2
                </span>
                <UserAvatar3D
                  size="lg"
                  avatarUrl={clashIntro.p2Avatar}
                  frameId={clashIntro.p2Frame}
                  name={clashIntro.p2}
                  serverUrl={serverUrl}
                />
                <div style={{ fontSize: '1.35rem', fontWeight: 600, color: '#f8fafc' }}>
                  {clashIntro.p2Nameplate ? (
                    <CodeforcesNameplate name={clashIntro.p2} nameplateId={clashIntro.p2Nameplate} style={{ fontSize: '1.35rem' }} />
                  ) : (
                    clashIntro.p2
                  )}
                </div>
                {typeof clashIntro.p2Rating === 'number' && (
                  <span
                    className="badge"
                    style={{
                      background: 'rgba(251, 191, 36, 0.2)',
                      color: '#fde68a',
                      border: '1px solid rgba(251, 191, 36, 0.65)',
                      fontFamily: 'var(--font-mono)',
                      fontWeight: 600,
                      fontSize: '0.84rem',
                      padding: '4px 14px'
                    }}
                  >
                    ELO {clashIntro.p2Rating}
                  </span>
                )}
              </div>
            </div>

            {/* 60fps Additive-Bloom Canvas: Diagonal Lightning, Dual Shockwaves & 96 Sparks */}
            <ArenaVsClashCanvas />

            {/* Bold Metallic 3D VS Emblem */}
            <div
              className="arena-cinema-vs"
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                zIndex: 8,
                width: '126px',
                height: '126px',
                borderRadius: '28px',
                background: 'linear-gradient(145deg, #fde047 0%, #f59e0b 45%, #dc2626 100%)',
                border: '3px solid #fef9c3',
                boxShadow: '0 0 42px rgba(251, 191, 36, 0.8), 0 0 84px rgba(56, 189, 248, 0.45), inset 0 4px 10px rgba(255,255,255,0.65)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <span
                style={{
                  fontSize: '3.1rem',
                  fontWeight: 600,
                  fontStyle: 'italic',
                  lineHeight: 1,
                  color: '#0f172a',
                  textShadow: '0 2px 0 rgba(255,255,255,0.75), 0 6px 16px rgba(0,0,0,0.45)',
                  letterSpacing: '0em'
                }}
              >
                VS
              </span>
              <span style={{ fontSize: '0.6rem', fontWeight: 600, letterSpacing: '0.18em', color: '#451a03', marginTop: '2px' }}>
                1V1 DUEL
              </span>
            </div>

            <div
              style={{
                position: 'absolute',
                bottom: '22px',
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 9,
                fontSize: '0.76rem',
                fontWeight: 600,
                color: 'rgba(248, 250, 252, 0.78)',
                background: 'rgba(2, 6, 23, 0.6)',
                padding: '5px 14px',
                borderRadius: '999px',
                border: '1px solid rgba(255,255,255,0.16)'
              }}
            >
              Nhấn bất kỳ đâu để vào trận ngay
            </div>
          </div>
        )}
        {/* Battle Duel Header Bar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 24px',
          background: 'var(--bg-surface-elevated)',
          borderBottom: '1px solid var(--border-medium)',
          boxShadow: 'var(--shadow-sm)'
        }}>
          {/* Player 1 (You) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <UserAvatar3D
              size="sm"
              avatarUrl={match.me.avatarUrl ?? profile.avatarUrl ?? user?.avatarUrl ?? null}
              frameId={match.me.equippedCosmetics?.avatar_frame ?? profile.equippedCosmetics?.avatar_frame ?? (user as any)?.equippedCosmetics?.avatar_frame ?? null}
              name={user?.fullName || user?.username || 'Bạn'}
              serverUrl={serverUrl}
            />
            <div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--text-main)' }}>
                {(match.me.equippedCosmetics?.nameplate ?? profile.equippedCosmetics?.nameplate ?? (user as any)?.equippedCosmetics?.nameplate) ? (
                  <CodeforcesNameplate
                    name={user?.fullName || user?.username || 'Bạn'}
                    nameplateId={match.me.equippedCosmetics?.nameplate ?? profile.equippedCosmetics?.nameplate ?? (user as any)?.equippedCosmetics?.nameplate}
                  />
                ) : (
                  user?.fullName || user?.username
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '0.78rem', marginTop: '2px' }}>
                <span style={{ color: 'var(--accent-cyan)', fontWeight: 600 }}>Điểm: {match.me.score}đ</span>
                <span style={{ color: 'var(--text-muted)' }}>• Nộp: {match.me.submissionsCount}</span>
                {match.me.bestStatus && <VerdictBadge status={match.me.bestStatus as any} size="sm" />}
              </div>
            </div>
          </div>

          {/* Center Cyber Timer */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{
              fontSize: '1.6rem',
              fontWeight: 600,
              fontFamily: 'var(--font-mono)',
              color: isUrgent ? 'var(--accent-rose)' : 'var(--accent-amber)',
              textShadow: isUrgent ? '0 0 12px rgba(244, 63, 94, 0.6)' : '0 0 10px rgba(245, 158, 11, 0.4)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              <Clock size={20} /> {formatSeconds(match.remainingSeconds)}
            </div>
            <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'none', letterSpacing: '0em' }}>
              FIRST AC HOẶC ĐIỂM CAO HƠN THẮNG
            </div>
          </div>

          {/* Player 2 (Opponent) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', textAlign: 'right' }}>
            <div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600, color: match.opponent.isBot ? 'var(--accent-cyan)' : 'var(--accent-rose)', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                {match.opponent.isBot && <Bot size={16} />}
                {match.opponent.equippedCosmetics?.nameplate ? (
                  <CodeforcesNameplate
                    name={match.opponent.fullName || match.opponent.username}
                    nameplateId={match.opponent.equippedCosmetics.nameplate}
                  />
                ) : (
                  match.opponent.fullName
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', justifyContent: 'flex-end', fontSize: '0.78rem', marginTop: '2px' }}>
                {match.opponent.bestStatus && <VerdictBadge status={match.opponent.bestStatus as any} size="sm" />}
                <span style={{ color: 'var(--text-muted)' }}>Nộp: {match.opponent.submissionsCount} •</span>
                <span style={{ color: match.opponent.isBot ? 'var(--accent-cyan)' : 'var(--accent-rose)', fontWeight: 600 }}>Điểm: {match.opponent.score}đ</span>
              </div>
            </div>
            <UserAvatar3D
              size="sm"
              avatarUrl={match.opponent.avatarUrl ?? (match.opponent.isBot ? 'preset:pixel_bot' : null)}
              frameId={match.opponent.equippedCosmetics?.avatar_frame ?? (match.opponent.isBot ? 'frame_expert' : null)}
              name={match.opponent.fullName || match.opponent.username}
              serverUrl={serverUrl}
            />
          </div>
        </div>

        {/* Live Duel Tension Tug-of-War Energy Bar */}
        {(() => {
          const myScore = Number(match.me.score || 0);
          const oppScore = Number(match.opponent.score || 0);
          const diff = myScore - oppScore;
          const mySharePct = Math.max(16, Math.min(84, 50 + diff * 0.34));
          const reduced = isArena3DDisabled();
          return (
            <div
              data-testid="arena-tug-of-war"
              style={{
                position: 'relative',
                height: '12px',
                width: '100%',
                background: 'rgba(15, 23, 42, 0.95)',
                borderBottom: '1px solid var(--border-subtle)',
                overflow: 'hidden',
                flexShrink: 0
              }}
              title={`Thế trận: Bạn ${myScore}đ vs Đối thủ ${oppScore}đ`}
            >
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  bottom: 0,
                  width: `${mySharePct}%`,
                  background: 'linear-gradient(90deg, #0284c7 0%, #38bdf8 78%, #bae6fd 100%)',
                  boxShadow: '0 0 14px rgba(56, 189, 248, 0.65)',
                  transition: reduced ? 'none' : 'width 420ms cubic-bezier(0.22, 1, 0.36, 1)'
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  right: 0,
                  bottom: 0,
                  width: `${100 - mySharePct}%`,
                  background: 'linear-gradient(270deg, #be123c 0%, #f43f5e 78%, #fde047 100%)',
                  boxShadow: '0 0 14px rgba(244, 63, 94, 0.65)',
                  transition: reduced ? 'none' : 'width 420ms cubic-bezier(0.22, 1, 0.36, 1)'
                }}
              />
              {/* Pulsing Spark Clash Point */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: '50%',
                  left: `${mySharePct}%`,
                  width: '16px',
                  height: '16px',
                  borderRadius: '50%',
                  background: 'radial-gradient(circle, #ffffff 0%, #fde047 55%, transparent 100%)',
                  transform: 'translate(-50%, -50%)',
                  animation: reduced ? 'none' : 'arenaTugPulse 1.3s ease-in-out infinite',
                  transition: reduced ? 'none' : 'left 420ms cubic-bezier(0.22, 1, 0.36, 1)',
                  zIndex: 3
                }}
              />
            </div>
          );
        })()}

        {/* Duel Workspace Split */}
        <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', overflow: 'hidden' }}>
          {/* Left: Problem Statement & Official Contest Document */}
          <div style={{ display: 'block', minHeight: 0, height: '100%', borderRight: '1px solid var(--border-medium)', background: 'var(--bg-app)', overflowY: 'auto', padding: '16px 20px 32px 20px' }}>
            {/* Header info */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '8px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: '1rem', color: 'var(--accent-cyan)', background: 'rgba(56, 189, 248, 0.1)', padding: '2px 8px', borderRadius: '4px' }}>
                    [{match.problem.code}]
                  </span>
                  <h3 style={{ fontSize: '1.15rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                    {match.problem.title}
                  </h3>
                </div>

                {match.problem.contestTitle && (
                  <div style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    background: 'rgba(236, 72, 153, 0.12)',
                    border: '1px solid rgba(236, 72, 153, 0.35)',
                    color: '#f472b6',
                    padding: '3px 8px',
                    borderRadius: '6px'
                  }}>
                    <Trophy size={12} />
                    <span>Kỳ thi: {match.problem.contestTitle}</span>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '10px', fontSize: '0.78rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Clock size={12} style={{ color: 'var(--accent-amber)' }} />
                  <span>Time Limit: <strong style={{ color: 'var(--text-main)' }}>{match.problem.timeLimit}ms</strong></span>
                </span>
                <span>•</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Cpu size={12} style={{ color: 'var(--accent-cyan)' }} />
                  <span>Memory Limit: <strong style={{ color: 'var(--text-main)' }}>{match.problem.memoryLimit}MB</strong></span>
                </span>
              </div>
            </div>

            <div style={{ height: '1px', background: 'var(--border-subtle)', margin: '2px 0' }} />

            {/* Document Statement Viewer: PDF or HTML or Text */}
            {match.problem.pdfUrl ? (
              <div style={{ minHeight: '520px', borderRadius: 'var(--radius-md)', overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                <StatementViewer
                  url={match.problem.pdfUrl}
                  fileName={match.problem.pdfFileName || `${match.problem.code}.pdf`}
                  statementPdf={match.problem.statementPdf}
                  title={match.problem.title}
                  serverUrl={serverUrl}
                  height="580px"
                  fallbackHtml={match.problem.statementHtml}
                />
              </div>
            ) : match.problem.statementHtml ? (
              <div
                className="problem-statement-html"
                style={{ fontSize: '0.92rem', lineHeight: 1.7, color: 'var(--text-main)', padding: '4px' }}
                dangerouslySetInnerHTML={{ __html: match.problem.statementHtml }}
              />
            ) : (
              <div style={{ fontSize: '0.9rem', lineHeight: 1.7, color: 'var(--text-main)', whiteSpace: 'pre-wrap', padding: '4px' }}>
                {match.problem.description || 'Giải thuật toán bài này và nộp code C++ để đạt 100 điểm AC trước đối thủ!'}
              </div>
            )}

            {/* Samples */}
            {match.problem.samples && match.problem.samples.length > 0 && (
              <div style={{ marginTop: '8px' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Code2 size={13} style={{ color: 'var(--accent-amber)' }} /> TEST MẪU (SAMPLES):
                </div>
                {match.problem.samples.map((s, idx) => (
                  <div key={idx} style={{ background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)', borderRadius: '6px', padding: '10px 12px', marginBottom: '10px' }}>
                    <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--accent-amber)', marginBottom: '4px' }}>
                      {s.name || `Ví dụ #${idx + 1}`}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                      <div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>INPUT:</div>
                        <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--text-main)', whiteSpace: 'pre-wrap' }}>
                          {s.input}
                        </pre>
                      </div>
                      <div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>OUTPUT:</div>
                        <pre style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--text-main)', whiteSpace: 'pre-wrap' }}>
                          {s.output}
                        </pre>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Code Editor & Submission Action */}
          <div style={{ display: 'flex', flexDirection: 'column', background: 'var(--bg-code)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px', background: '#252526', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#9cdcfe', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Code2 size={14} /> duel_solution.cpp
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                {confirmSurrender ? (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={handleSurrender}
                      style={{ color: '#fff', background: '#dc2626', borderColor: '#b91c1c', padding: '4px 10px', fontSize: '0.76rem', fontWeight: 600 }}
                    >
                      Xác nhận đầu hàng
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => setConfirmSurrender(false)}
                      style={{ padding: '4px 8px', fontSize: '0.76rem' }}
                    >
                      Hủy
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={handleSurrender}
                    style={{ color: 'var(--accent-rose)', borderColor: 'rgba(244,63,94,0.3)', padding: '4px 10px', fontSize: '0.76rem' }}
                    title="Đầu hàng trận đấu"
                  >
                    <Flag size={12} /> Đầu Hàng
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSubmitCode}
                  disabled={submitting}
                  title="Chạy & Nộp bài chấm điểm (Ctrl+Enter hoặc Ctrl+Shift+Enter)"
                  style={{ padding: '6px 16px', fontWeight: 600, fontSize: '0.84rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Play size={14} fill={submitting ? 'none' : 'currentColor'} />
                  <span>{submitting ? 'Đang Chấm...' : 'Nộp Bài Chấm'}</span>
                  <kbd style={{
                    fontSize: '0.68rem',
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

            {arenaToast && (
              <div
                role="status"
                aria-live="polite"
                style={{
                  padding: '8px 14px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  background: arenaToast.type === 'error' ? 'rgba(239, 68, 68, 0.16)' : 'rgba(16, 185, 129, 0.16)',
                  color: arenaToast.type === 'error' ? 'var(--accent-rose)' : 'var(--accent-emerald)',
                  borderBottom: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span>{arenaToast.message}</span>
                <button
                  type="button"
                  aria-label="Đóng"
                  onClick={() => setArenaToast(null)}
                  style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 700 }}
                >
                  ✕
                </button>
              </div>
            )}

            <div style={{ flex: 1, position: 'relative', minHeight: '320px', overflow: 'hidden' }}>
              <Editor
                height="100%"
                defaultLanguage="cpp"
                language="cpp"
                theme={document.documentElement.getAttribute("data-theme") === "light" ? "light" : "vs-dark"}
                value={code}
                onChange={(val) => setCode(val || '')}
                onMount={(editor, monaco) => {
                  attachSmartSuggestDismiss(editor);
                  if (monaco) {
                    registerCppSuggestions(monaco);
                    // Bind Ctrl+Enter (Run/Grade), Ctrl+Shift+Enter (Submit), and Ctrl+S (Save)
                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
                      submitShortcutRef.current();
                    });
                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () => {
                      submitShortcutRef.current();
                    });
                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
                      saveDraftShortcutRef.current();
                    });
                  }
                  editor.onKeyDown((e: any) => {
                    if (e && e.browserEvent && e.browserEvent.key === ';') {
                      setTimeout(() => {
                        try {
                          editor.trigger('keyboard', 'hideSuggestWidget', {});
                        } catch (_) {}
                      }, 10);
                    }
                  });
                }}
                options={{
                  fontSize: 14,
                  fontFamily: "'JetBrains Mono', Consolas, 'Courier New', monospace",
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  lineNumbers: 'on',
                  roundedSelection: true,
                  automaticLayout: true,
                  tabSize: 4,
                  insertSpaces: true,
                  detectIndentation: false,
                  autoIndent: 'full',
                  quickSuggestions: { other: true, comments: false, strings: true },
                  suggestOnTriggerCharacters: true,
                  acceptSuggestionOnCommitCharacter: false,
                  wordBasedSuggestions: 'allDocuments',
                  tabCompletion: 'on',
                  snippetSuggestions: 'top',
                  acceptSuggestionOnEnter: 'smart',
                  readOnly: submitting
                }}
              />
            </div>

            {/* Quick Result Feedback Banner */}
            {submitFeedback && (
              <div style={{
                padding: '12px 18px',
                background: submitFeedback.score === 100 ? 'rgba(34, 197, 94, 0.18)' : 'rgba(30, 41, 59, 0.95)',
                borderTop: '1px solid var(--border-medium)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <VerdictBadge status={submitFeedback.status} size="sm" />
                  <span style={{ fontSize: '0.9rem', fontWeight: 600, color: submitFeedback.score === 100 ? 'var(--accent-emerald)' : 'var(--text-main)' }}>
                    {submitFeedback.score} / 100 Điểm
                  </span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                    ({submitFeedback.passedTests}/{submitFeedback.totalTests} tests • {submitFeedback.executionTime}ms)
                  </span>
                </div>

                {submitFeedback.score === 100 && (
                  <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent-emerald)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Sparkles size={14} /> ĐẠT 100 ĐIỂM AC
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Victory / Defeat 3D End-Screen Cinema */}
        {gameOver && (() => {
          const isVictory = gameOver.winnerId === user?.id;
          const isDraw = gameOver.winnerId === null;
          const baseRating = Number(match.me.rating ?? profile.rating ?? 1200);
          const eloDelta = isVictory ? 25 : isDraw ? 10 : -15;
          const reduced = isArena3DDisabled();
          const accentColor = isVictory ? 'var(--accent-emerald)' : isDraw ? 'var(--accent-amber)' : 'var(--accent-rose)';
          const borderColor = isVictory ? 'rgba(16, 185, 129, 0.72)' : isDraw ? 'rgba(245, 158, 11, 0.72)' : 'rgba(244, 63, 94, 0.72)';

          return (
            <div
              className="modal-overlay"
              data-testid="arena-gameover-cinema"
              style={{ zIndex: 1350, overflow: 'hidden' }}
            >
              {/* Rising Starlight / Ember Canvas (Victory only, zero canvas-confetti) */}
              <ArenaVictoryStarlightCanvas isVictory={isVictory} />

              <div
                className="glass-panel"
                style={{
                  position: 'relative',
                  zIndex: 2,
                  width: '100%',
                  maxWidth: '550px',
                  padding: '32px 30px 26px 30px',
                  textAlign: 'center',
                  borderRadius: '22px',
                  border: `2px solid ${borderColor}`,
                  background: isVictory
                    ? 'radial-gradient(circle at 50% 0%, rgba(251, 191, 36, 0.2), rgba(16, 185, 129, 0.08) 45%, var(--bg-surface) 82%)'
                    : isDraw
                    ? 'radial-gradient(circle at 50% 0%, rgba(245, 158, 11, 0.16), var(--bg-surface) 72%)'
                    : 'radial-gradient(circle at 50% 0%, rgba(244, 63, 94, 0.18), var(--bg-surface) 72%)',
                  boxShadow: isVictory
                    ? '0 24px 70px rgba(16, 185, 129, 0.32), 0 0 40px rgba(251, 191, 36, 0.22)'
                    : '0 24px 60px rgba(0, 0, 0, 0.45)'
                }}
              >
                {/* 3D Rotating Champion Crest (Victory) or Metallic Shield (Defeat/Draw) */}
                <div style={{ perspective: '700px', display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
                  <div
                    style={{
                      width: '84px',
                      height: '84px',
                      borderRadius: '50%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: isVictory
                        ? 'linear-gradient(145deg, #fde047 0%, #f59e0b 48%, #10b981 100%)'
                        : isDraw
                        ? 'linear-gradient(145deg, #fde68a 0%, #d97706 100%)'
                        : 'linear-gradient(145deg, #64748b 0%, #334155 55%, #881337 100%)',
                      color: isVictory ? '#052e16' : '#f8fafc',
                      border: `3px solid ${isVictory ? '#fef9c3' : isDraw ? '#fef3c7' : '#fda4af'}`,
                      boxShadow: isVictory
                        ? '0 0 36px rgba(251, 191, 36, 0.65), inset 0 3px 8px rgba(255,255,255,0.75)'
                        : '0 10px 28px rgba(0, 0, 0, 0.45), inset 0 2px 6px rgba(255,255,255,0.35)',
                      animation: isVictory && !reduced ? 'arenaCrestSpin3D 5.5s linear infinite' : 'none',
                      transformStyle: 'preserve-3d'
                    }}
                  >
                    <Emblem3DImg
                      rankOrder={isVictory ? 6 : isDraw ? 3 : 1}
                      eventType={isVictory ? 'arena_win' : 'ac'}
                      size={68}
                      alt={isVictory ? 'Chiến thắng đấu trường' : isDraw ? 'Hòa trận' : 'Kết thúc trận đấu'}
                    />
                  </div>
                </div>

                <div style={{ fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.18em', textTransform: 'none', color: accentColor, marginBottom: '4px' }}>
                  {isVictory ? 'ĐẤU TRƯỜNG 1V1' : isDraw ? 'ĐỐI ĐẦU CÂN TÀI' : 'TRẬN ĐẤU ĐÃ KẾT THÚC'}
                </div>

                <h2
                  style={{
                    fontSize: '1.9rem',
                    fontWeight: 600,
                    margin: '0 0 6px 0',
                    color: accentColor,
                    textShadow: isVictory ? '0 0 20px rgba(16, 185, 129, 0.35)' : 'none'
                  }}
                >
                  {isVictory ? 'CHIẾN THẮNG ĐẤU TRƯỜNG' : isDraw ? 'HÒA TRẬN' : 'KẾT THÚC TRẬN ĐẤU'}
                </h2>

                <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '0 0 18px 0' }}>
                  {gameOver.winReason === 'KNOCKOUT_AC' ? 'Chiến thắng Knockout khi đạt 100 điểm AC trước.' :
                   gameOver.winReason === 'HIGHEST_SCORE' ? 'Hết 15 phút — Chiến thắng nhờ tổng điểm cao hơn đối thủ.' :
                   gameOver.winReason === 'SURRENDER' ? 'Trận đấu kết thúc do đầu hàng.' : 'Hết 15 phút — Hai bên kết thúc với kết quả hòa.'}
                </p>

                {/* Duel Matchup Strip with Avatars & Nameplates */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '18px', marginBottom: '18px', padding: '14px', borderRadius: '16px', background: 'var(--bg-surface-elevated)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', minWidth: '130px' }}>
                    <UserAvatar3D
                      size="md"
                      avatarUrl={match.me.avatarUrl ?? profile.avatarUrl ?? user?.avatarUrl ?? null}
                      frameId={match.me.equippedCosmetics?.avatar_frame ?? profile.equippedCosmetics?.avatar_frame ?? (user as any)?.equippedCosmetics?.avatar_frame ?? null}
                      name={user?.fullName || user?.username || 'Bạn'}
                      serverUrl={serverUrl}
                    />
                    <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                      {(match.me.equippedCosmetics?.nameplate ?? profile.equippedCosmetics?.nameplate ?? (user as any)?.equippedCosmetics?.nameplate) ? (
                        <CodeforcesNameplate
                          name={user?.fullName || user?.username || 'Bạn'}
                          nameplateId={match.me.equippedCosmetics?.nameplate ?? profile.equippedCosmetics?.nameplate ?? (user as any)?.equippedCosmetics?.nameplate}
                        />
                      ) : (
                        user?.fullName || user?.username
                      )}
                    </div>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent-cyan)' }}>{match.me.score}đ</span>
                  </div>

                  <div style={{ fontWeight: 600, fontSize: '1.05rem', color: 'var(--accent-amber)', fontStyle: 'italic' }}>VS</div>

                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', minWidth: '130px' }}>
                    <UserAvatar3D
                      size="md"
                      avatarUrl={match.opponent.avatarUrl ?? (match.opponent.isBot ? 'preset:pixel_bot' : null)}
                      frameId={match.opponent.equippedCosmetics?.avatar_frame ?? (match.opponent.isBot ? 'frame_expert' : null)}
                      name={match.opponent.fullName || match.opponent.username}
                      serverUrl={serverUrl}
                    />
                    <div style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                      {match.opponent.equippedCosmetics?.nameplate ? (
                        <CodeforcesNameplate
                          name={match.opponent.fullName || match.opponent.username}
                          nameplateId={match.opponent.equippedCosmetics.nameplate}
                        />
                      ) : (
                        match.opponent.fullName
                      )}
                    </div>
                    <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--accent-rose)' }}>{match.opponent.score}đ</span>
                  </div>
                </div>

                {/* Animated ELO Rating Surge + Achievement Points */}
                <div className="glass-card" style={{ padding: '16px 18px', marginBottom: '22px', display: 'flex', justifyContent: 'space-around', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0em', marginBottom: '4px' }}>
                      BIẾN ĐỘNG ELO RATING
                    </div>
                    <AnimatedEloSurge startRating={baseRating} delta={eloDelta} />
                  </div>

                  <div style={{ width: '1px', height: '48px', background: 'var(--border-subtle)' }} />

                  <div>
                    <div style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', letterSpacing: '0em', marginBottom: '4px' }}>
                      ĐIỂM TÍCH LŨY
                    </div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 600, color: 'var(--accent-amber)', marginTop: '4px' }}>
                      {isVictory ? '+30 Điểm' : '+10 Điểm'}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    data-testid="arena-rematch-btn"
                    style={{
                      padding: '10px 22px',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      boxShadow: '0 6px 20px rgba(99, 102, 241, 0.35)'
                    }}
                    onClick={() => {
                      const wasBot = Boolean(match.opponent.isBot);
                      setMatch(null);
                      setGameOver(null);
                      if (wasBot) handleStartBot('medium');
                      else handleJoinQueue();
                    }}
                  >
                    <Swords size={16} /> Tái Đấu Ngay (Rematch)
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '10px 20px', fontWeight: 600 }}
                    onClick={() => {
                      setMatch(null);
                      setGameOver(null);
                    }}
                  >
                    Quay Lại Sảnh Đấu Trường
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    );
  }

  // ─── ARENA LOBBY & LEADERBOARD ────────────────────────────────────────────
  return (
    <div style={{ flex: 1, padding: '28px 36px', overflowY: 'auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: 600, margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Swords size={24} color="var(--accent-rose)" /> Đấu Trường 1v1 - Swiss Tournament Arena
          </h2>
          <p style={{ color: 'var(--ccj-on-surface-variant, var(--text-secondary))', fontSize: '0.88rem', margin: '4px 0 0 0' }}>
            Chế độ giải trí thi đấu trực tiếp 15 phút. Người đầu tiên đạt AC hoặc người có điểm cao nhất khi hết giờ sẽ giành chiến thắng!
          </p>
        </div>
      </div>

      {arenaError && (
        <div style={{ marginBottom: '20px' }}>
          <StatusBanner
            variant="error"
            title="Không thể tải dữ liệu Đấu trường"
            message={arenaError}
            actionLabel="Thử lại"
            onAction={() => void loadArenaData()}
            isRetrying={arenaLoading}
          />
        </div>
      )}

      {arenaLoading && !arenaError && (
        <div style={{ marginBottom: '20px' }}>
          <StatusBanner
            variant="info"
            title="Đang tải dữ liệu Đấu trường..."
            message="Đang đồng bộ hồ sơ thi đấu và bảng xếp hạng từ máy chủ LAN."
          />
        </div>
      )}

      {/* Duelist Profile & Matchmaking Hero */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px', marginBottom: '28px' }}>
        {/* Matchmaking Action Card */}
        <div className="glass-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: 'var(--ccj-surface-container, var(--bg-card))', border: '1px solid rgba(244, 63, 94, 0.3)' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
              <Flame size={20} color="var(--accent-rose)" />
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent-rose)', textTransform: 'none', letterSpacing: '0em' }}>
                MATCHMAKING BATTLEGROUND
              </span>
            </div>

            <h3 style={{ fontSize: '1.5rem', fontWeight: 600, color: 'var(--text-main)', margin: '0 0 8px 0' }}>
              Thách Đấu Thuật Toán 15 Phút
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.86rem', margin: '0 0 20px 0', lineHeight: 1.5 }}>
              Hệ thống sẽ bốc ngẫu nhiên 1 bài tập từ kho đề và ghép cặp bạn với đối thủ cùng trình độ. First AC (100đ) kết liễu trận đấu ngay lập tức.
            </p>
          </div>

          <div>
            {inQueue ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', background: 'rgba(56, 189, 248, 0.12)', border: '1px solid var(--accent-cyan)', padding: '12px 18px', borderRadius: 'var(--radius-sm)' }}>
                  <RotateCw size={18} className="animate-spin" color="var(--accent-cyan)" />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--accent-cyan)' }}>
                      Đang tìm kiếm đối thủ...
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      Thời gian chờ: {queueTime}s (tự động ghép bot AI nếu lâu hơn 10s)
                    </div>
                  </div>
                </div>

                <button
                  className="btn btn-outline"
                  onClick={handleLeaveQueue}
                  style={{ width: '100%', borderColor: 'rgba(239, 68, 68, 0.3)', color: 'var(--accent-rose)' }}
                >
                  Hủy Tìm Trận
                </button>
              </div>
            ) : (
              <button
                className="btn btn-primary"
                onClick={handleJoinQueue}
                style={{
                  width: '100%',
                  padding: '14px',
                  fontSize: '1.05rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                  background: 'var(--ccj-error, var(--accent-rose))',
                  border: 'none',
                  boxShadow: 'none'
                }}
              >
                <Swords size={20} /> TÌM ĐỐI THỦ THI ĐẤU NGAY
              </button>
            )}
          </div>
        </div>

        {/* User Arena Profile Card */}
        <div className="glass-card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'none' }}>
              HỒ SƠ ĐẤU THỦ CỦA BẠN
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginTop: '12px' }}>
              <UserAvatar3D
                size="md"
                avatarUrl={profile.avatarUrl ?? user?.avatarUrl ?? null}
                frameId={profile.equippedCosmetics?.avatar_frame ?? (user as any)?.equippedCosmetics?.avatar_frame ?? null}
                name={profile.fullName || user?.fullName || user?.username}
                serverUrl={serverUrl}
                onClick={() => window.dispatchEvent(new CustomEvent('schooljudge-open-avatar-picker'))}
                title="Nhấn để đổi Avatar & Khung 3D"
              />
              <div>
                <div style={{ fontSize: '1.25rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  {(profile.equippedCosmetics?.nameplate ?? (user as any)?.equippedCosmetics?.nameplate) ? (
                    <CodeforcesNameplate
                      name={profile.fullName || user?.fullName || user?.username || ''}
                      nameplateId={profile.equippedCosmetics?.nameplate ?? (user as any)?.equippedCosmetics?.nameplate}
                    />
                  ) : (
                    profile.fullName || user?.fullName
                  )}
                </div>
                <div style={{ fontSize: '0.84rem', fontWeight: 600, color: myRank.color, marginTop: '2px' }}>
                  {myRank.name} • {profile.points || 0} Điểm Thành Tựu
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginTop: '20px' }}>
              <div style={{ background: 'var(--bg-surface-elevated)', padding: '10px', borderRadius: '6px', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>THẮNG</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 600, color: 'var(--accent-emerald)', marginTop: '2px' }}>{profile.wins}</div>
              </div>
              <div style={{ background: 'var(--bg-surface-elevated)', padding: '10px', borderRadius: '6px', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>HÒA</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 600, color: 'var(--accent-amber)', marginTop: '2px' }}>{profile.draws}</div>
              </div>
              <div style={{ background: 'var(--bg-surface-elevated)', padding: '10px', borderRadius: '6px', textAlign: 'center' }}>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>THUA</div>
                <div style={{ fontSize: '1.2rem', fontWeight: 600, color: 'var(--accent-rose)', marginTop: '2px' }}>{profile.losses}</div>
              </div>
            </div>
          </div>

          <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
            <span>Tỉ lệ thắng: <strong>{profile.winRate}%</strong></span>
            <span>Tổng trận: <strong>{profile.wins + profile.losses + profile.draws}</strong></span>
          </div>
        </div>
      </div>

      {/* 3 Difficulty Modes - PvE Bot Arena */}
      <div style={{ marginBottom: '28px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Bot size={20} color="var(--accent-cyan)" />
            <h3 style={{ fontSize: '1.15rem', fontWeight: 600, margin: 0 }}>
              Luyện Tập Đấu Máy (PvE Bot AI - 3 Cấp Độ)
            </h3>
          </div>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Ghép trận tức thì • Rèn luyện tốc độ thuật toán 15 phút
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
          {/* Easy Mode */}
          <div className="glass-card card-interactive" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', border: '1px solid rgba(34, 197, 94, 0.3)', background: 'var(--bg-card)' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(34, 197, 94, 0.15)', border: '1px solid var(--accent-emerald)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Bot size={20} color="var(--accent-emerald)" />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--accent-emerald)' }}>DỄ (TẬP SỰ)</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Bot_TapSu</div>
                  </div>
                </div>
                <span className="badge" style={{ background: 'rgba(34, 197, 94, 0.15)', color: 'var(--accent-emerald)', border: '1px solid rgba(34, 197, 94, 0.3)', fontWeight: 600, fontSize: '0.75rem' }}>
                  +30 Điểm Thưởng
                </span>
              </div>

              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0 0 14px 0', lineHeight: 1.5 }}>
                Phù hợp cho tân binh làm quen áp lực thời gian đấu trường.
              </p>

              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '16px', background: 'var(--bg-surface-elevated)', padding: '10px', borderRadius: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Tốc độ giải:</span>
                  <strong style={{ color: 'var(--text-main)' }}>4 - 7 phút</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Tỉ lệ First AC:</span>
                  <strong style={{ color: 'var(--accent-emerald)' }}>~10%</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Điểm dự kiến:</span>
                  <strong style={{ color: 'var(--accent-amber)' }}>30 - 60 điểm</strong>
                </div>
              </div>
            </div>

            <button
              className="btn btn-outline"
              onClick={() => handleStartBot('easy')}
              style={{ width: '100%', borderColor: 'rgba(34, 197, 94, 0.5)', color: 'var(--accent-emerald)', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              <Bot size={16} /> Đấu Bot Dễ
            </button>
          </div>

          {/* Medium Mode */}
          <div className="glass-card card-interactive" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', border: '1px solid rgba(245, 158, 11, 0.3)', background: 'var(--bg-card)' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.15)', border: '1px solid var(--accent-amber)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Bot size={20} color="var(--accent-amber)" />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--accent-amber)' }}>VỪA (CHIẾN BINH)</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Bot_ChienBinh</div>
                  </div>
                </div>
                <span className="badge" style={{ background: 'rgba(245, 158, 11, 0.15)', color: 'var(--accent-amber)', border: '1px solid rgba(245, 158, 11, 0.3)', fontWeight: 600, fontSize: '0.75rem' }}>
                  1350 Elo
                </span>
              </div>

              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0 0 14px 0', lineHeight: 1.5 }}>
                Cân tài cân sức, đòi hỏi tư duy giải thuật tốt và tốc độ ổn định.
              </p>

              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '16px', background: 'var(--bg-surface-elevated)', padding: '10px', borderRadius: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Tốc độ giải:</span>
                  <strong style={{ color: 'var(--text-main)' }}>3 - 6 phút</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Tỉ lệ First AC:</span>
                  <strong style={{ color: 'var(--accent-amber)' }}>~45%</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Điểm dự kiến:</span>
                  <strong style={{ color: 'var(--accent-amber)' }}>60 - 90 điểm</strong>
                </div>
              </div>
            </div>

            <button
              className="btn btn-outline"
              onClick={() => handleStartBot('medium')}
              style={{ width: '100%', borderColor: 'rgba(245, 158, 11, 0.5)', color: 'var(--accent-amber)', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              <Bot size={16} /> Đấu Bot Vừa
            </button>
          </div>

          {/* Hard Mode */}
          <div className="glass-card card-interactive" style={{ padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', border: '1px solid rgba(244, 63, 94, 0.3)', background: 'var(--bg-card)' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: 'rgba(244, 63, 94, 0.15)', border: '1px solid var(--accent-rose)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Bot size={20} color="var(--accent-rose)" />
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '1rem', color: 'var(--accent-rose)' }}>KHÓ (ĐẠI CAO THỦ)</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Bot_DaiCaoThu</div>
                  </div>
                </div>
                <span className="badge" style={{ background: 'rgba(244, 63, 94, 0.15)', color: 'var(--accent-rose)', border: '1px solid rgba(244, 63, 94, 0.3)', fontWeight: 600, fontSize: '0.75rem' }}>
                  1850 Elo
                </span>
              </div>

              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0 0 14px 0', lineHeight: 1.5 }}>
                Đua tốc độ đỉnh cao, nộp bài thần tốc và đòn Knockout First AC.
              </p>

              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '16px', background: 'var(--bg-surface-elevated)', padding: '10px', borderRadius: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Tốc độ giải:</span>
                  <strong style={{ color: 'var(--accent-rose)' }}>1.5 - 3.5 phút</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Tỉ lệ First AC:</span>
                  <strong style={{ color: 'var(--accent-rose)' }}>~85% (Knockout)</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Điểm dự kiến:</span>
                  <strong style={{ color: 'var(--accent-rose)' }}>80 - 100 điểm</strong>
                </div>
              </div>
            </div>

            <button
              className="btn btn-outline"
              onClick={() => handleStartBot('hard')}
              style={{ width: '100%', borderColor: 'rgba(244, 63, 94, 0.5)', color: 'var(--accent-rose)', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
            >
              <Bot size={16} /> Thách Đấu Cao Thủ
            </button>
          </div>
        </div>
      </div>

      {/* Swiss Arena Leaderboard */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
          <Trophy size={18} color="var(--accent-amber)" />
          <h3 style={{ fontSize: '1.15rem', fontWeight: 600, margin: 0 }}>
            Bảng Xếp Hạng Đấu Sĩ Toàn Trường (Điểm Thành Tựu)
          </h3>
        </div>

        {leaderboard.length === 0 ? (
          <div className="glass-card" style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)' }}>
            Chưa có trận đấu nào được ghi nhận. Hãy là người đầu tiên thách đấu!
          </div>
        ) : (
          <div className="glass-panel" style={{ overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-surface-elevated)', borderBottom: '1px solid var(--border-subtle)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '14px 18px', width: '70px' }}>HẠNG</th>
                  <th style={{ padding: '14px 18px' }}>ĐẤU THỦ</th>
                  <th style={{ padding: '14px 18px', width: '160px' }}>ĐIỂM THÀNH TỰU</th>
                  <th style={{ padding: '14px 18px', width: '120px' }}>THẮNG / THUA</th>
                  <th style={{ padding: '14px 18px', width: '110px' }}>TỈ LỆ THẮNG</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.slice(0, 10).map((u, idx) => {
                  const rank = idx + 1;
                  const isTop3 = rank <= 3;
                  return (
                    <tr
                      key={u.id}
                      style={{ borderBottom: '1px solid var(--border-subtle)', background: u.id === user?.id ? 'rgba(56, 189, 248, 0.08)' : 'transparent' }}
                      className="table-row-hover"
                    >
                      <td style={{ padding: '14px 18px', fontWeight: 600 }}>
                        {isTop3 ? (
                          <span style={{
                            color: rank === 1 ? 'var(--medal-gold-text)' : rank === 2 ? 'var(--medal-silver-text)' : 'var(--medal-bronze-text)',
                            fontSize: '1rem',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}>
                            #{rank}
                          </span>
                        ) : `#${rank}`}
                      </td>
                      <td style={{ padding: '14px 18px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 600, color: 'var(--text-main)' }}>
                          <UserAvatar3D
                            size="sm"
                            avatarUrl={u.avatarUrl ?? (u.id === user?.id ? user?.avatarUrl : null)}
                            frameId={u.equippedCosmetics?.avatar_frame ?? (u.id === user?.id ? (user as any)?.equippedCosmetics?.avatar_frame : null)}
                            name={u.fullName || u.username}
                            serverUrl={serverUrl}
                          />
                          <div>
                            {(u.equippedCosmetics?.nameplate ?? (u.id === user?.id ? (user as any)?.equippedCosmetics?.nameplate : null)) ? (
                              <CodeforcesNameplate
                                name={u.fullName || u.username}
                                nameplateId={u.equippedCosmetics?.nameplate ?? (u.id === user?.id ? (user as any)?.equippedCosmetics?.nameplate : null)}
                              />
                            ) : (
                              <span>{u.fullName || u.username}</span>
                            )}{' '}
                            {u.id === user?.id && <span style={{ color: 'var(--accent-cyan)', fontSize: '0.78rem' }}>(Bạn)</span>}
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '14px 18px', fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--accent-amber)' }}>
                        {u.points || 0} điểm
                      </td>
                      <td style={{ padding: '14px 18px' }}>
                        <span style={{ color: 'var(--accent-emerald)', fontWeight: 600 }}>{u.wins}W</span> - <span style={{ color: 'var(--accent-rose)' }}>{u.losses}L</span>
                      </td>
                      <td style={{ padding: '14px 18px', fontWeight: 600 }}>
                        {u.winRate}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
