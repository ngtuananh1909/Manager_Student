import React, { useEffect, useRef, useState, useCallback } from 'react';
import { X } from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import { isReducedMotionActive } from '../context/ThemeContext';
import { UserAvatar3D, CodeforcesNameplate } from './UserAvatar3D';
import { Emblem3DImg } from './VfxStudio/emblemAssets';
import { stripSlopText, type CutsceneEventType } from './VfxStudio/cutsceneConfig';
import {
  CODEFORCES_RARITIES,
  GlobalSpectacleEvent,
  type CodeforcesRarity,
} from '../types/cosmetics';

const DISPLAY_DURATION_MS = 5500;
const EXIT_DURATION_MS = 180;
const SPECTACLE_WINDOW_EVENT = 'schooljudge:global-spectacle';

const RARITY_RANK_ORDER: Record<CodeforcesRarity, number> = {
  newbie: 1,
  pupil: 2,
  specialist: 3,
  expert: 4,
  candidate_master: 5,
  master: 6,
  grandmaster: 7,
  legendary_grandmaster: 8,
};

type SpectacleEventWithExamFlag = GlobalSpectacleEvent & { isOfficialExam?: boolean };

function isBannerSuppressed(detail?: SpectacleEventWithExamFlag | null): boolean {
  if (detail?.isOfficialExam) return true;
  if (typeof document === 'undefined') return true;
  const root = document.documentElement;
  return (
    root.dataset.examFocus === 'true' ||
    root.getAttribute('data-exam-focus') === 'true' ||
    root.getAttribute('data-ui-3d') === 'off'
  );
}

export const GlobalEventBanner3D: React.FC = () => {
  const { serverUrl } = useNetwork();
  const [activeEvent, setActiveEvent] = useState<SpectacleEventWithExamFlag | null>(null);
  const [isExiting, setIsExiting] = useState(false);
  const queueRef = useRef<SpectacleEventWithExamFlag[]>([]);
  const timerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const activeRef = useRef<SpectacleEventWithExamFlag | null>(null);

  const clearTimers = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (exitTimerRef.current) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  }, []);

  const showNextRef = useRef<() => void>(() => {});

  const scheduleAutoAdvance = useCallback(() => {
    clearTimers();
    timerRef.current = window.setTimeout(() => {
      if (isReducedMotionActive()) {
        showNextRef.current();
        return;
      }
      setIsExiting(true);
      exitTimerRef.current = window.setTimeout(() => {
        setIsExiting(false);
        showNextRef.current();
      }, EXIT_DURATION_MS);
    }, DISPLAY_DURATION_MS);
  }, [clearTimers]);

  const showNext = useCallback(() => {
    clearTimers();
    setIsExiting(false);
    if (isBannerSuppressed()) {
      queueRef.current = [];
      activeRef.current = null;
      setActiveEvent(null);
      return;
    }
    const next = queueRef.current.shift() || null;
    activeRef.current = next;
    setActiveEvent(next);
    if (next) {
      scheduleAutoAdvance();
    }
  }, [clearTimers, scheduleAutoAdvance]);

  showNextRef.current = showNext;

  const dismissCurrent = useCallback(() => {
    clearTimers();
    if (isReducedMotionActive() || isBannerSuppressed()) {
      showNext();
      return;
    }
    setIsExiting(true);
    exitTimerRef.current = window.setTimeout(() => {
      setIsExiting(false);
      showNext();
    }, EXIT_DURATION_MS);
  }, [clearTimers, showNext]);

  useEffect(() => {
    const onSpectacle = (ev: Event) => {
      const detail = (ev as CustomEvent<SpectacleEventWithExamFlag>).detail;
      if (isBannerSuppressed(detail)) return;
      if (!detail || !detail.type || !detail.userName) return;

      // Deduplicate by event id if already active or queued
      if (activeRef.current?.id === detail.id || queueRef.current.some((q) => q.id === detail.id)) {
        return;
      }

      if (!activeRef.current) {
        activeRef.current = detail;
        setIsExiting(false);
        setActiveEvent(detail);
        scheduleAutoAdvance();
      } else if (queueRef.current.length < 8) {
        // Keep queue bounded so bursts never spam forever
        queueRef.current.push(detail);
      }
    };

    window.addEventListener(SPECTACLE_WINDOW_EVENT, onSpectacle);

    // Watch examFocus / ui3d attribute changes to instantly suppress banners upon entering an exam
    const observer = new MutationObserver(() => {
      if (isBannerSuppressed() && (activeRef.current || queueRef.current.length > 0)) {
        clearTimers();
        setIsExiting(false);
        queueRef.current = [];
        activeRef.current = null;
        setActiveEvent(null);
      }
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-exam-focus', 'data-ui-3d'],
    });

    return () => {
      window.removeEventListener(SPECTACLE_WINDOW_EVENT, onSpectacle);
      observer.disconnect();
      clearTimers();
    };
  }, [clearTimers, scheduleAutoAdvance]);

  if (!activeEvent || isBannerSuppressed(activeEvent)) return null;

  const rarityMeta = activeEvent.rarity
    ? CODEFORCES_RARITIES.find((r) => r.id === activeEvent.rarity) || null
    : null;
  const tierClass = activeEvent.rarity ? `gsb-tier-${activeEvent.rarity}` : '';
  const typeClass = `gsb-type-${activeEvent.type}`;
  const motionClass = isExiting ? 'gsb-better-exit' : 'gsb-better-enter';

  const emblemConfig: {
    rankOrder: number;
    eventType: CutsceneEventType;
    flags?: { isFirstBlood?: boolean; comboStreak?: number };
    alt: string;
  } =
    activeEvent.type === 'gacha_rare'
      ? {
          rankOrder: activeEvent.rarity ? RARITY_RANK_ORDER[activeEvent.rarity] || 6 : 6,
          eventType: 'gacha',
          alt: rarityMeta?.label || 'Vật phẩm hiếm',
        }
      : activeEvent.type === 'first_blood'
        ? {
            rankOrder: 6,
            eventType: 'ac',
            flags: { isFirstBlood: true },
            alt: 'First Blood',
          }
        : {
            rankOrder: (activeEvent.streakCount || 3) >= 7 ? 7 : (activeEvent.streakCount || 3) >= 5 ? 5 : 4,
            eventType: 'ac',
            flags: { comboStreak: activeEvent.streakCount || 3 },
            alt: `Chuỗi ${activeEvent.streakCount || 3} AC`,
          };

  const renderBadgeAndCopy = () => {
    if (activeEvent.type === 'gacha_rare') {
      const shortTag = stripSlopText(rarityMeta?.shortLabel || rarityMeta?.label || 'HIẾM');
      const itemLabel = stripSlopText(activeEvent.itemName || 'Vật phẩm Codeforces');
      return (
        <>
          <span className="gsb-badge-pill">{shortTag}</span>
          <span className="gsb-copy">
            <CodeforcesNameplate
              name={activeEvent.userName}
              nameplateId={activeEvent.equippedCosmetics?.nameplate}
            />
            <span style={{ opacity: 0.88 }}>vừa mở khóa</span>
            <strong style={{ color: rarityMeta?.color || '#fbbf24' }}>{itemLabel}</strong>
          </span>
        </>
      );
    }

    if (activeEvent.type === 'first_blood') {
      const problemLabel = stripSlopText(activeEvent.problemCode || activeEvent.problemTitle || 'Thử thách');
      return (
        <>
          <span className="gsb-badge-pill">FIRST BLOOD</span>
          <span className="gsb-copy">
            <CodeforcesNameplate
              name={activeEvent.userName}
              nameplateId={activeEvent.equippedCosmetics?.nameplate}
            />
            <span style={{ opacity: 0.88 }}>đầu tiên AC bài</span>
            <strong>{problemLabel}</strong>
          </span>
        </>
      );
    }

    const streak = activeEvent.streakCount || 3;
    const streakTier = stripSlopText(
      streak >= 8 ? 'HUYỀN THOẠI' : streak >= 5 ? 'BỨT PHÁ' : 'CHUỖI AC'
    );
    return (
      <>
        <span className="gsb-badge-pill">
          {streakTier} {streak}x
        </span>
        <span className="gsb-copy">
          <CodeforcesNameplate
            name={activeEvent.userName}
            nameplateId={activeEvent.equippedCosmetics?.nameplate}
          />
          <span style={{ opacity: 0.88 }}>đạt chuỗi</span>
          <strong>{stripSlopText(`${streak} bài AC liên tiếp`)}</strong>
        </span>
      </>
    );
  };

  return (
    <div
      key={activeEvent.id}
      className={`global-spectacle-banner ${tierClass} ${typeClass} ${motionClass}`.trim()}
      role="status"
      aria-live="polite"
      data-testid="global-spectacle-banner"
      data-spectacle-type={activeEvent.type}
      data-spectacle-rarity={activeEvent.rarity || ''}
    >
      <style>{`
        .global-spectacle-banner.gsb-better-enter {
          animation: gsb-better-enter 280ms ease-out both;
        }
        .global-spectacle-banner.gsb-better-exit {
          animation: gsb-better-exit 180ms ease-out forwards;
        }
        @keyframes gsb-better-enter {
          0% { transform: translate(-50%, -18px) scale(0.96); opacity: 0; }
          100% { transform: translate(-50%, 0) scale(1); opacity: 1; }
        }
        @keyframes gsb-better-exit {
          0% { transform: translate(-50%, 0) scale(1); opacity: 1; }
          100% { transform: translate(-50%, -12px) scale(0.97); opacity: 0; }
        }
        html[data-reduced-motion="true"] .global-spectacle-banner.gsb-better-enter,
        html[data-reduced-motion="true"] .global-spectacle-banner.gsb-better-exit {
          animation: none !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .global-spectacle-banner.gsb-better-enter,
          .global-spectacle-banner.gsb-better-exit,
          .global-spectacle-banner::before {
            animation: none !important;
          }
        }
      `}</style>

      <Emblem3DImg
        rankOrder={emblemConfig.rankOrder}
        eventType={emblemConfig.eventType}
        flags={emblemConfig.flags}
        size={28}
        alt={emblemConfig.alt}
      />

      <UserAvatar3D
        size="sm"
        avatarUrl={activeEvent.avatarUrl}
        frameId={activeEvent.equippedCosmetics?.avatar_frame}
        name={activeEvent.userName}
        serverUrl={serverUrl}
      />

      {renderBadgeAndCopy()}

      <button
        type="button"
        className="gsb-close-btn"
        onClick={dismissCurrent}
        aria-label="Đóng thông báo vinh danh"
        title="Đóng"
      >
        <X size={14} />
      </button>
    </div>
  );
};

export default GlobalEventBanner3D;
