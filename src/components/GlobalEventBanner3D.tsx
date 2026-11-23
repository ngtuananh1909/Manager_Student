import React, { useEffect, useRef, useState, useCallback } from 'react';
import { X, Crown, Swords, Flame, Sparkles } from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';
import { UserAvatar3D, CodeforcesNameplate } from './UserAvatar3D';
import { CODEFORCES_RARITIES, GlobalSpectacleEvent } from '../types/cosmetics';

const DISPLAY_DURATION_MS = 5500;
const SPECTACLE_WINDOW_EVENT = 'schooljudge:global-spectacle';

function isBannerSuppressed(): boolean {
  if (typeof document === 'undefined') return true;
  const root = document.documentElement;
  return root.dataset.examFocus === 'true' || root.getAttribute('data-ui-3d') === 'off';
}

export const GlobalEventBanner3D: React.FC = () => {
  const { serverUrl } = useNetwork();
  const [activeEvent, setActiveEvent] = useState<GlobalSpectacleEvent | null>(null);
  const queueRef = useRef<GlobalSpectacleEvent[]>([]);
  const timerRef = useRef<number | null>(null);
  const activeRef = useRef<GlobalSpectacleEvent | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const showNext = useCallback(() => {
    clearTimer();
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
      timerRef.current = window.setTimeout(() => {
        showNext();
      }, DISPLAY_DURATION_MS);
    }
  }, [clearTimer]);

  const dismissCurrent = useCallback(() => {
    showNext();
  }, [showNext]);

  useEffect(() => {
    const onSpectacle = (ev: Event) => {
      if (isBannerSuppressed()) return;
      const detail = (ev as CustomEvent<GlobalSpectacleEvent>).detail;
      if (!detail || !detail.type || !detail.userName) return;

      // Deduplicate by event id if already active or queued
      if (activeRef.current?.id === detail.id || queueRef.current.some((q) => q.id === detail.id)) {
        return;
      }

      if (!activeRef.current) {
        activeRef.current = detail;
        setActiveEvent(detail);
        clearTimer();
        timerRef.current = window.setTimeout(() => {
          showNext();
        }, DISPLAY_DURATION_MS);
      } else {
        // Keep queue bounded so bursts never spam forever
        if (queueRef.current.length < 8) {
          queueRef.current.push(detail);
        }
      }
    };

    window.addEventListener(SPECTACLE_WINDOW_EVENT, onSpectacle);

    // Watch examFocus / ui3d attribute changes to instantly suppress banners upon entering an exam
    const observer = new MutationObserver(() => {
      if (isBannerSuppressed() && (activeRef.current || queueRef.current.length > 0)) {
        clearTimer();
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
      clearTimer();
    };
  }, [clearTimer, showNext]);

  if (!activeEvent) return null;

  const rarityMeta = activeEvent.rarity
    ? CODEFORCES_RARITIES.find((r) => r.id === activeEvent.rarity) || null
    : null;
  const tierClass = activeEvent.rarity ? `gsb-tier-${activeEvent.rarity}` : '';
  const typeClass = `gsb-type-${activeEvent.type}`;

  const renderBadgeAndCopy = () => {
    if (activeEvent.type === 'gacha_rare') {
      const shortTag = rarityMeta?.shortLabel || 'RARE';
      return (
        <>
          <span className="gsb-badge-pill">
            <Crown size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: '4px' }} />
            {shortTag}
          </span>
          <span className="gsb-copy">
            <CodeforcesNameplate
              name={activeEvent.userName}
              nameplateId={activeEvent.equippedCosmetics?.nameplate}
            />
            <span style={{ opacity: 0.88 }}>vừa mở khóa</span>
            <strong style={{ color: rarityMeta?.color || '#fbbf24' }}>
              {activeEvent.itemName || 'Vật phẩm Huyền Thoại'}
            </strong>
            <Sparkles size={14} style={{ color: '#fbbf24', flexShrink: 0 }} />
          </span>
        </>
      );
    }

    if (activeEvent.type === 'first_blood') {
      return (
        <>
          <span className="gsb-badge-pill">
            <Swords size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: '4px' }} />
            FIRST BLOOD
          </span>
          <span className="gsb-copy">
            <CodeforcesNameplate
              name={activeEvent.userName}
              nameplateId={activeEvent.equippedCosmetics?.nameplate}
            />
            <span style={{ opacity: 0.88 }}>là người đầu tiên AC bài</span>
            <strong>{activeEvent.problemCode || activeEvent.problemTitle || 'Thử thách'}</strong>
          </span>
        </>
      );
    }

    const streak = activeEvent.streakCount || 3;
    const streakTitle = streak >= 8 ? 'GODLIKE' : streak >= 5 ? 'RAMPAGE' : 'ON FIRE';
    return (
      <>
        <span className="gsb-badge-pill">
          <Flame size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: '4px' }} />
          {streakTitle} {streak}x
        </span>
        <span className="gsb-copy">
          <CodeforcesNameplate
            name={activeEvent.userName}
            nameplateId={activeEvent.equippedCosmetics?.nameplate}
          />
          <span style={{ opacity: 0.88 }}>đang bùng nổ chuỗi</span>
          <strong>{streak} bài AC liên tiếp!</strong>
        </span>
      </>
    );
  };

  return (
    <div
      key={activeEvent.id}
      className={`global-spectacle-banner ${tierClass} ${typeClass}`.trim()}
      role="status"
      aria-live="polite"
      data-testid="global-spectacle-banner"
      data-spectacle-type={activeEvent.type}
      data-spectacle-rarity={activeEvent.rarity || ''}
    >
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
