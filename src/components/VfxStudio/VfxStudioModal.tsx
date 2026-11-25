import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  Sparkles,
  X,
  Zap,
  Volume2,
  VolumeX,
  Lock,
  Check,
  Play,
  Sliders,
  Frame,
  MousePointerClick,
  Keyboard,
  Stars,
} from 'lucide-react';
import {
  AMBIENT_STYLE_META,
  CLICK_BURST_META,
  CURSOR_TRAIL_META,
  TAKEOVER_EFFECT_META,
  VFX_ICON_META,
  VFX_PRESET_META,
  VIEWPORT_BORDER_META,
  triggerFullscreenTakeover,
  triggerVfxCheer,
  useVfxSettings,
  useVfxSuppressed,
  type AmbientStyleId,
  type ClickBurstStyleId,
  type CursorTrailStyleId,
  type TakeoverEffectId,
  type VfxIconKey,
  type VfxSpeedId,
  type VfxThemePackId,
  type ViewportBorderStyleId,
} from './vfxConfig';
import { getVfxSpriteDataUrl, playVfxChime } from './vfxSprites';
import { isDefaultFreeItem } from '../../types/cosmetics';
import '../../styles/vfx-studio.css';

gsap.registerPlugin(useGSAP);

export type VfxCosmeticCategory = 'screen_takeover' | 'viewport_border' | 'cursor_trail';

export interface VfxStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownedItemIds?: string[];
  equipped?: Partial<Record<VfxCosmeticCategory, string | null>>;
  onEquipCosmetic?: (category: VfxCosmeticCategory, itemId: string | null) => Promise<void> | void;
}

const SPEED_OPTIONS: { id: VfxSpeedId; label: string }[] = [
  { id: 'slow', label: 'Chậm' },
  { id: 'normal', label: 'Vừa' },
  { id: 'fast', label: 'Nhanh' },
];

const THEME_PACK_OPTIONS: { id: VfxThemePackId; label: string; hint: string }[] = [
  { id: 'auto', label: 'Auto', hint: 'Tự theo giao diện' },
  { id: 'cosmic', label: 'Vũ Trụ', hint: 'Tinh vân & Sao băng' },
  { id: 'cute', label: 'Dễ Thương', hint: 'Pastel & Sticker' },
  { id: 'cyber', label: 'Cyber Anime', hint: 'Neon & Plasma' },
];

export const VfxStudioModal: React.FC<VfxStudioModalProps> = ({
  isOpen,
  onClose,
  ownedItemIds = [],
  equipped,
  onEquipCosmetic,
}) => {
  const { settings, updateSettings, applyPreset, resetSettings } = useVfxSettings();
  const suppressed = useVfxSuppressed();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [equippingId, setEquippingId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const ownedSet = useMemo(() => new Set<string>(ownedItemIds), [ownedItemIds]);

  const isUnlocked = (itemId: string, metaFree?: boolean): boolean => {
    return Boolean(metaFree || isDefaultFreeItem(itemId) || ownedSet.has(itemId));
  };

  // Subtle GPU entrance animation via useGSAP (strictly guarded)
  useGSAP(
    () => {
      if (!isOpen || !panelRef.current) return;
      const ui3dOff =
        typeof document !== 'undefined' &&
        document.documentElement.getAttribute('data-ui-3d') === 'off';
      if (suppressed || ui3dOff) return;
      gsap.fromTo(
        panelRef.current,
        { opacity: 0, scale: 0.98, y: 8 },
        {
          opacity: 1,
          scale: 1,
          y: 0,
          duration: 0.22,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    },
    { dependencies: [isOpen, suppressed], scope: panelRef }
  );

  // Escape key close
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!statusNotice) return;
    const t = window.setTimeout(() => setStatusNotice(null), 2600);
    return () => window.clearTimeout(t);
  }, [statusNotice]);

  if (!isOpen || typeof document === 'undefined') return null;

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
  };

  const handleEquipSync = async (category: VfxCosmeticCategory, itemId: string | null) => {
    if (!onEquipCosmetic) return;
    try {
      setEquippingId(itemId || `${category}:auto`);
      await onEquipCosmetic(category, itemId);
    } catch {
      // local settings still apply seamlessly even if server sync fails
    } finally {
      setEquippingId(null);
    }
  };

  const handleSelectTakeover = (effectId: 'auto' | TakeoverEffectId, unlocked: boolean) => {
    if (effectId !== 'auto' && !unlocked) {
      showNotice('Hiệu ứng này mở khóa qua Gacha / Cửa Hàng — bạn có thể bấm Xem thử ngay!');
      return;
    }
    updateSettings({ takeoverEffect: effectId, takeoverEnabled: true });
    if (effectId !== 'auto') {
      void handleEquipSync('screen_takeover', effectId);
    }
  };

  const handleSelectBorder = (styleId: 'auto' | ViewportBorderStyleId, unlocked: boolean) => {
    if (styleId !== 'auto' && !unlocked) {
      showNotice('Viền màn hình này mở khóa qua Gacha / Cửa Hàng!');
      return;
    }
    updateSettings({ viewportBorderStyle: styleId, viewportBorderEnabled: true });
    if (styleId !== 'auto') {
      void handleEquipSync('viewport_border', styleId);
    }
  };

  const handleSelectTrail = (styleId: 'auto' | CursorTrailStyleId, unlocked: boolean) => {
    if (styleId !== 'auto' && !unlocked) {
      showNotice('Vệt chuột này mở khóa qua Gacha / Cửa Hàng!');
      return;
    }
    updateSettings({ cursorTrailStyle: styleId, cursorTrailEnabled: true });
    if (styleId !== 'auto') {
      void handleEquipSync('cursor_trail', styleId);
    }
  };

  const handlePreviewTakeover = (explicitId?: TakeoverEffectId) => {
    if (suppressed) {
      showNotice('Đang ở chế độ An Toàn Phòng Thi hoặc Giảm Hiệu Ứng nên hiệu ứng tạm ẩn.');
      return;
    }
    const chosenId: TakeoverEffectId =
      explicitId ||
      (settings.takeoverEffect !== 'auto'
        ? settings.takeoverEffect
        : (equipped?.screen_takeover as TakeoverEffectId | undefined) ||
          (settings.themePack === 'cosmic'
            ? 'tk_meteor_nebula'
            : settings.themePack === 'cyber'
              ? 'tk_prism_shatter'
              : 'tk_kawaii_rain'));
    const meta = TAKEOVER_EFFECT_META.find((m) => m.id === chosenId);
    triggerFullscreenTakeover({
      effectId: chosenId,
      reason: 'preview',
      title: meta ? meta.label : 'ACCEPTED!',
      subtitle: 'Xem thử hiệu ứng Phủ Kín Màn Hình',
      durationMs: 2800,
    });
  };

  const handlePreviewCheer = () => {
    if (suppressed) {
      showNotice('Đang ở chế độ An Toàn Phòng Thi hoặc Giảm Hiệu Ứng nên hiệu ứng tạm ẩn.');
      return;
    }
    if (!settings.viewportBorderEnabled) {
      updateSettings({ viewportBorderEnabled: true });
    }
    triggerVfxCheer('ac');
    showNotice('4 góc màn hình đang nhảy cổ vũ cho bạn!');
  };

  const handleToggleIcon = (key: VfxIconKey) => {
    updateSettings((prev) => ({
      ...prev,
      enabledIcons: {
        ...prev.enabledIcons,
        [key]: !prev.enabledIcons[key],
      },
    }));
  };

  const handleIconGroupPreset = (mode: 'all' | 'cute' | 'cosmic') => {
    const nextIcons = { ...settings.enabledIcons };
    for (const icon of VFX_ICON_META) {
      nextIcons[icon.id] = mode === 'all' ? true : icon.group === mode;
    }
    updateSettings({ enabledIcons: nextIcons });
  };

  const scrollToSection = (sectionId: string) => {
    const el = bodyRef.current?.querySelector(`#${sectionId}`);
    if (el) {
      el.scrollIntoView({ behavior: suppressed ? 'auto' : 'smooth', block: 'start' });
    }
  };

  const enabledIconCount = VFX_ICON_META.filter((m) => settings.enabledIcons[m.id]).length;

  const switches: {
    key:
      | 'takeoverEnabled'
      | 'viewportBorderEnabled'
      | 'ambientEnabled'
      | 'cursorTrailEnabled'
      | 'clickBurstEnabled'
      | 'editorPowerModeEnabled'
      | 'soundEnabled';
    label: string;
    desc: string;
    testId: string;
  }[] = [
    {
      key: 'takeoverEnabled',
      label: 'Phủ Kín Màn Hình (Takeover)',
      desc: 'Bùng nổ toàn màn hình khi AC, chuỗi Streak, lên Rank hoặc Gacha.',
      testId: 'vfx-switch-takeover',
    },
    {
      key: 'viewportBorderEnabled',
      label: 'Viền Màn Hình & 4 Góc Cổ Vũ',
      desc: 'Khung viền nghệ thuật & 4 góc sticker nhún nhảy cổ vũ khi chạy/nộp bài.',
      testId: 'vfx-switch-border',
    },
    {
      key: 'ambientEnabled',
      label: 'Hạt Nền Bay (Ambient)',
      desc: 'Sao lấp lánh, hoa anh đào, tuyết rơi hoặc sticker bay nhẹ (< 2% CPU).',
      testId: 'vfx-switch-ambient',
    },
    {
      key: 'cursorTrailEnabled',
      label: 'Vệt Chuột (Cursor Trail)',
      desc: 'Bụi sao, dấu chân mèo, dải cầu vồng hoặc plasma bám theo con trỏ.',
      testId: 'vfx-switch-trail',
    },
    {
      key: 'clickBurstEnabled',
      label: 'Click Burst',
      desc: 'Bung sao nhỏ, trái tim hoặc vòng sóng năng lượng tại mỗi cú click.',
      testId: 'vfx-switch-click',
    },
    {
      key: 'editorPowerModeEnabled',
      label: 'Editor Power Mode',
      desc: 'Tia sáng lấp lánh tại con trỏ gõ code C++ kèm bộ đếm COMBO siêu mượt.',
      testId: 'vfx-switch-powermode',
    },
    {
      key: 'soundEnabled',
      label: 'Âm Thanh Chime Nhẹ',
      desc: 'Âm báo tổng hợp nội bộ cực êm khi AC, cổ vũ hoặc click (100% offline).',
      testId: 'vfx-switch-sound',
    },
  ];

  const renderUnlockBadge = (itemId: string, metaFree?: boolean, isEquippedServer?: boolean) => {
    const free = Boolean(metaFree || isDefaultFreeItem(itemId));
    const owned = ownedSet.has(itemId);
    if (isEquippedServer) {
      return (
        <span className="vfx-studio-badge is-equipped">
          <Check size={10} /> Đang trang bị
        </span>
      );
    }
    if (free) {
      return <span className="vfx-studio-badge is-free">Miễn phí</span>;
    }
    if (owned) {
      return (
        <span className="vfx-studio-badge is-owned">
          <Check size={10} /> Đang sở hữu
        </span>
      );
    }
    return (
      <span className="vfx-studio-badge is-gacha">
        <Lock size={10} /> Gacha
      </span>
    );
  };

  return createPortal(
    <div
      className="vfx-studio-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="vfx-studio-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vfx-studio-title"
        data-testid="vfx-studio-modal"
      >
        {/* Header */}
        <div className="vfx-studio-header">
          <div className="vfx-studio-title-wrap">
            <div className="vfx-studio-icon-badge" aria-hidden="true">
              <Sparkles size={20} />
            </div>
            <div className="vfx-studio-title-col">
              <h2 id="vfx-studio-title" className="vfx-studio-title">
                ✨ VFX &amp; Custom Studio
              </h2>
              <p className="vfx-studio-subtitle">
                Tùy biến hiệu ứng cá nhân siêu mượt · Lưu tự động trên máy của bạn
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng VFX Studio"
            data-testid="btn-vfx-studio-close"
            className="vfx-studio-close-btn"
          >
            <X size={18} />
          </button>
        </div>

        {/* Quick Section Anchor Pills */}
        <div className="vfx-studio-nav">
          {[
            { id: 'vfx-sec-presets', label: 'Preset & 7 Công Tắc' },
            { id: 'vfx-sec-tuning', label: 'Mật độ & Chủ đề' },
            { id: 'vfx-sec-takeover', label: 'Phủ Kín (9)' },
            { id: 'vfx-sec-border', label: 'Viền (6) & Nền (4)' },
            { id: 'vfx-sec-cursor', label: 'Chuột (6) & Click (4)' },
            { id: 'vfx-sec-icons', label: `Sticker (${enabledIconCount}/10)` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => scrollToSection(tab.id)}
              className="vfx-studio-nav-pill"
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Scrollable Body */}
        <div ref={bodyRef} className="vfx-studio-body">
          {/* Exam Safety Banner */}
          <div className="vfx-studio-safety-banner">
            <div>
              <strong>🛡️ An Toàn Phòng Thi:</strong> Toàn bộ hiệu ứng tự động ẩn 100% khi vào kỳ
              thi chính thức hoặc khi bật Giảm hiệu ứng, và tự bật lại khi ra ngoài tự luyện.
              {suppressed && (
                <span className="vfx-studio-suppressed-chip">Đang tạm ẩn tự động</span>
              )}
            </div>
          </div>

          {statusNotice && (
            <div role="status" className="vfx-studio-notice">
              {statusNotice}
            </div>
          )}

          {/* Section 1: 4 One-Click Presets */}
          <section id="vfx-sec-presets" className="vfx-studio-section">
            <div className="vfx-studio-section-head">
              <h3 className="vfx-studio-section-title">
                <Zap size={16} style={{ color: '#f59e0b' }} />
                Chọn Nhanh Mức Hiệu Ứng (1-Click Preset)
              </h3>
              <span className="vfx-studio-section-meta">
                Đang dùng:{' '}
                <strong>{VFX_PRESET_META.find((p) => p.id === settings.preset)?.label}</strong>
              </span>
            </div>

            <div className="vfx-studio-grid-4">
              {VFX_PRESET_META.map((preset) => {
                const selected = settings.preset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`vfx-preset-${preset.id}`}
                    aria-pressed={selected}
                    onClick={() => applyPreset(preset.id)}
                    className={`vfx-studio-card ${selected ? 'is-selected' : ''}`}
                  >
                    <div className="vfx-studio-card-top">
                      <span className="vfx-studio-card-label">
                        <span
                          className="vfx-studio-dot"
                          style={{ backgroundColor: preset.accent }}
                        />
                        <span className="vfx-studio-card-label-text">{preset.label}</span>
                      </span>
                      {selected && <Check size={14} style={{ color: 'var(--primary)', flexShrink: 0 }} />}
                    </div>
                    <div className="vfx-studio-preset-tag" style={{ color: preset.accent }}>
                      {preset.tagline}
                    </div>
                    <p className="vfx-studio-card-desc">{preset.description}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Section 2: 7 Independent Switches + Sound Volume */}
          <section className="vfx-studio-section">
            <h3 className="vfx-studio-section-title">
              <Sliders size={16} style={{ color: 'var(--primary-light, var(--primary))' }} />
              7 Công Tắc Độc Lập
            </h3>

            <div className="vfx-studio-grid-2">
              {switches.map((sw) => {
                const checked = settings[sw.key];
                return (
                  <label
                    key={sw.key}
                    className={`vfx-studio-switch-row ${checked ? 'is-on' : ''}`}
                  >
                    <div className="vfx-studio-switch-copy">
                      <div className="vfx-studio-switch-title">
                        {sw.key === 'editorPowerModeEnabled' && (
                          <Keyboard size={14} style={{ color: '#f59e0b', flexShrink: 0 }} />
                        )}
                        {sw.key === 'soundEnabled' &&
                          (checked ? (
                            <Volume2 size={14} style={{ color: '#10b981', flexShrink: 0 }} />
                          ) : (
                            <VolumeX size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                          ))}
                        <span>{sw.label}</span>
                      </div>
                      <p className="vfx-studio-switch-desc">{sw.desc}</p>
                    </div>

                    <span className="vfx-switch">
                      <input
                        type="checkbox"
                        data-testid={sw.testId}
                        checked={checked}
                        onChange={(e) => {
                          const nextVal = e.target.checked;
                          updateSettings({ [sw.key]: nextVal });
                          if (sw.key === 'soundEnabled' && nextVal) {
                            playVfxChime('cheer', settings.soundVolume);
                          }
                        }}
                        className="vfx-switch-input"
                      />
                      <span className="vfx-switch-track" aria-hidden="true">
                        <span className="vfx-switch-thumb" />
                      </span>
                    </span>
                  </label>
                );
              })}

              {/* Sound Volume Slider Card */}
              <div className="vfx-studio-volume-card">
                <div className="vfx-studio-control-head">
                  <span>Âm lượng Chime</span>
                  <span className="vfx-studio-control-val">{settings.soundVolume}%</span>
                </div>
                <div className="vfx-studio-range-row">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    aria-label="Âm lượng Chime"
                    data-testid="vfx-slider-volume"
                    value={settings.soundVolume}
                    disabled={!settings.soundEnabled}
                    onChange={(e) => updateSettings({ soundVolume: Number(e.target.value) })}
                    className="vfx-studio-range"
                  />
                  <button
                    type="button"
                    disabled={!settings.soundEnabled}
                    onClick={() => playVfxChime('ac', settings.soundVolume)}
                    className="vfx-studio-auto-btn"
                  >
                    Nghe thử
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Section 3: Live Tuning Controls */}
          <section id="vfx-sec-tuning" className="vfx-studio-tuning-box">
            <h3 className="vfx-studio-section-title">Tinh Chỉnh Trực Tiếp (Live Tuning)</h3>

            <div className="vfx-studio-grid-2">
              {/* Density */}
              <div className="vfx-studio-control-group">
                <div className="vfx-studio-control-head">
                  <span>Mật độ hạt</span>
                  <span className="vfx-studio-control-val">{settings.density}%</span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={5}
                  aria-label="Mật độ hạt"
                  data-testid="vfx-slider-density"
                  value={settings.density}
                  onChange={(e) => updateSettings({ density: Number(e.target.value) })}
                  className="vfx-studio-range"
                />
                <div className="vfx-studio-range-hints">
                  <span>20% (Siêu nhẹ)</span>
                  <span>100% (Rực rỡ)</span>
                </div>
              </div>

              {/* Opacity */}
              <div className="vfx-studio-control-group">
                <div className="vfx-studio-control-head">
                  <span>Độ mờ hiệu ứng</span>
                  <span className="vfx-studio-control-val">{settings.opacity}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  step={5}
                  aria-label="Độ mờ hiệu ứng"
                  data-testid="vfx-slider-opacity"
                  value={settings.opacity}
                  onChange={(e) => updateSettings({ opacity: Number(e.target.value) })}
                  className="vfx-studio-range"
                />
                <div className="vfx-studio-range-hints">
                  <span>15% (Rất dịu)</span>
                  <span>100% (Sắc nét)</span>
                </div>
              </div>

              {/* Speed */}
              <div className="vfx-studio-control-group">
                <span className="vfx-studio-control-head">Tốc độ chuyển động</span>
                <div className="vfx-studio-pill-group-3">
                  {SPEED_OPTIONS.map((sp) => {
                    const active = settings.speed === sp.id;
                    return (
                      <button
                        key={sp.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updateSettings({ speed: sp.id })}
                        className={`vfx-studio-card vfx-studio-mini-card ${active ? 'is-selected' : ''}`}
                      >
                        <span className="vfx-studio-card-label">{sp.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Theme Pack */}
              <div className="vfx-studio-control-group">
                <span className="vfx-studio-control-head">Gói Chủ Đề VFX</span>
                <div className="vfx-studio-pill-group-4">
                  {THEME_PACK_OPTIONS.map((tp) => {
                    const active = settings.themePack === tp.id;
                    return (
                      <button
                        key={tp.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updateSettings({ themePack: tp.id })}
                        className={`vfx-studio-card vfx-studio-mini-card ${active ? 'is-selected' : ''}`}
                      >
                        <span className="vfx-studio-card-label">{tp.label}</span>
                        <span className="vfx-studio-mini-hint">{tp.hint}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Section 4: 9 Fullscreen Takeover Effects */}
          <section id="vfx-sec-takeover" className="vfx-studio-section">
            <div className="vfx-studio-section-head">
              <h3 className="vfx-studio-section-title">
                <Stars size={16} style={{ color: '#ec4899' }} />
                Hiệu Ứng Phủ Kín Màn Hình (9 kiểu)
              </h3>
              <button
                type="button"
                onClick={() => handleSelectTakeover('auto', true)}
                className={`vfx-studio-auto-btn ${settings.takeoverEffect === 'auto' ? 'is-active' : ''}`}
              >
                Tự động theo Trang bị
              </button>
            </div>

            <div className="vfx-studio-grid-3">
              {TAKEOVER_EFFECT_META.map((item) => {
                const unlocked = isUnlocked(item.id, item.isDefaultFree);
                const selected = settings.takeoverEffect === item.id;
                const isEq = equipped?.screen_takeover === item.id;
                return (
                  <div
                    key={item.id}
                    className={`vfx-studio-card vfx-studio-takeover-card ${
                      selected ? 'is-selected' : ''
                    } ${!unlocked ? 'is-locked' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectTakeover(item.id, unlocked)}
                      disabled={equippingId === item.id}
                      className="vfx-studio-takeover-select"
                    >
                      <div className="vfx-studio-card-top">
                        <span className="vfx-studio-card-label">
                          <span
                            className="vfx-studio-dot"
                            style={{ backgroundColor: item.accent || '#8b5cf6' }}
                          />
                          <span className="vfx-studio-card-label-text">{item.label}</span>
                        </span>
                        {renderUnlockBadge(item.id, item.isDefaultFree, isEq)}
                      </div>
                      <p className="vfx-studio-card-desc">{item.description}</p>
                    </button>

                    <div className="vfx-studio-card-footer">
                      <span className="vfx-studio-group-tag">
                        {item.group === 'cute' ? 'Cute' : item.group === 'cyber' ? 'Cyber' : 'Cosmic'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handlePreviewTakeover(item.id)}
                        className="vfx-studio-preview-chip"
                      >
                        <Play size={10} fill="currentColor" /> Xem thử
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 5: 6 Viewport Borders + 4 Ambient Styles */}
          <section id="vfx-sec-border" className="vfx-studio-grid-split">
            {/* 6 Viewport Borders */}
            <div className="vfx-studio-section">
              <div className="vfx-studio-section-head">
                <h3 className="vfx-studio-section-title">
                  <Frame size={16} style={{ color: '#0ea5e9' }} />
                  Viền Màn Hình (6 kiểu)
                </h3>
                <button
                  type="button"
                  onClick={() => handleSelectBorder('auto', true)}
                  className={`vfx-studio-auto-btn ${settings.viewportBorderStyle === 'auto' ? 'is-active' : ''}`}
                >
                  Auto
                </button>
              </div>

              <div className="vfx-studio-grid-2">
                {VIEWPORT_BORDER_META.map((item) => {
                  const unlocked = isUnlocked(item.id, item.isDefaultFree);
                  const selected = settings.viewportBorderStyle === item.id;
                  const isEq = equipped?.viewport_border === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectBorder(item.id, unlocked)}
                      disabled={equippingId === item.id}
                      className={`vfx-studio-card ${selected ? 'is-selected' : ''} ${
                        !unlocked ? 'is-locked' : ''
                      }`}
                    >
                      <div className="vfx-studio-card-top">
                        <span className="vfx-studio-card-label">
                          <span className="vfx-studio-card-label-text">{item.label}</span>
                        </span>
                        {renderUnlockBadge(item.id, item.isDefaultFree, isEq)}
                      </div>
                      <p className="vfx-studio-card-desc">{item.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 Ambient Styles */}
            <div className="vfx-studio-section">
              <div className="vfx-studio-section-head">
                <h3 className="vfx-studio-section-title">
                  <Sparkles size={16} style={{ color: '#10b981' }} />
                  Nền Bay Nhẹ (4 kiểu)
                </h3>
              </div>

              <div className="vfx-studio-grid-2">
                {AMBIENT_STYLE_META.map((item) => {
                  const selected = settings.ambientStyle === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        updateSettings({
                          ambientStyle: item.id as AmbientStyleId,
                          ambientEnabled: true,
                        })
                      }
                      className={`vfx-studio-card ${selected ? 'is-selected' : ''}`}
                    >
                      <div className="vfx-studio-card-top">
                        <span className="vfx-studio-card-label">
                          <span className="vfx-studio-card-label-text">{item.label}</span>
                        </span>
                        {renderUnlockBadge(item.id, true)}
                      </div>
                      <p className="vfx-studio-card-desc">{item.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Section 6: 6 Cursor Trails + 4 Click Bursts */}
          <section id="vfx-sec-cursor" className="vfx-studio-grid-split">
            {/* 6 Cursor Trails */}
            <div className="vfx-studio-section">
              <div className="vfx-studio-section-head">
                <h3 className="vfx-studio-section-title">
                  <MousePointerClick size={16} style={{ color: '#8b5cf6' }} />
                  Vệt Chuột (6 kiểu)
                </h3>
                <button
                  type="button"
                  onClick={() => handleSelectTrail('auto', true)}
                  className={`vfx-studio-auto-btn ${settings.cursorTrailStyle === 'auto' ? 'is-active' : ''}`}
                >
                  Auto
                </button>
              </div>

              <div className="vfx-studio-grid-2">
                {CURSOR_TRAIL_META.map((item) => {
                  const unlocked = isUnlocked(item.id, item.isDefaultFree);
                  const selected = settings.cursorTrailStyle === item.id;
                  const isEq = equipped?.cursor_trail === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectTrail(item.id, unlocked)}
                      disabled={equippingId === item.id}
                      className={`vfx-studio-card ${selected ? 'is-selected' : ''} ${
                        !unlocked ? 'is-locked' : ''
                      }`}
                    >
                      <div className="vfx-studio-card-top">
                        <span className="vfx-studio-card-label">
                          <span className="vfx-studio-card-label-text">{item.label}</span>
                        </span>
                        {renderUnlockBadge(item.id, item.isDefaultFree, isEq)}
                      </div>
                      <p className="vfx-studio-card-desc">{item.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 Click Bursts */}
            <div className="vfx-studio-section">
              <div className="vfx-studio-section-head">
                <h3 className="vfx-studio-section-title">
                  <Zap size={16} style={{ color: '#f43f5e' }} />
                  Hiệu Ứng Click Burst (4 kiểu)
                </h3>
              </div>

              <div className="vfx-studio-grid-2">
                {CLICK_BURST_META.map((item) => {
                  const selected = settings.clickBurstStyle === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        updateSettings({
                          clickBurstStyle: item.id as ClickBurstStyleId,
                          clickBurstEnabled: true,
                        })
                      }
                      className={`vfx-studio-card ${selected ? 'is-selected' : ''}`}
                    >
                      <div className="vfx-studio-card-top">
                        <span className="vfx-studio-card-label">
                          <span className="vfx-studio-card-label-text">{item.label}</span>
                        </span>
                        {renderUnlockBadge(item.id, true)}
                      </div>
                      <p className="vfx-studio-card-desc">{item.description}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Section 7: 10 Cute & Cosmic Sticker Icon Checklist */}
          <section id="vfx-sec-icons" className="vfx-studio-section">
            <div className="vfx-studio-section-head">
              <div>
                <h3 className="vfx-studio-section-title">
                  Bộ 10 Sticker Cute &amp; Vũ Trụ (Chọn từng icon yêu thích)
                </h3>
                <p className="vfx-studio-section-sub">
                  Dùng cho 4 góc cổ vũ, nền bay Sticker Cute và mưa Kawaii Sticker Rain.
                </p>
              </div>
              <div className="vfx-studio-quick-actions">
                <button
                  type="button"
                  onClick={() => handleIconGroupPreset('all')}
                  className="vfx-studio-auto-btn"
                >
                  Bật hết
                </button>
                <button
                  type="button"
                  onClick={() => handleIconGroupPreset('cute')}
                  className="vfx-studio-auto-btn"
                >
                  Chỉ Cute
                </button>
                <button
                  type="button"
                  onClick={() => handleIconGroupPreset('cosmic')}
                  className="vfx-studio-auto-btn"
                >
                  Chỉ Vũ Trụ
                </button>
              </div>
            </div>

            <div className="vfx-studio-grid-icons">
              {VFX_ICON_META.map((icon) => {
                const enabled = Boolean(settings.enabledIcons[icon.id]);
                return (
                  <label
                    key={icon.id}
                    className={`vfx-studio-card vfx-studio-icon-tile ${
                      enabled ? 'is-selected' : 'is-off'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={enabled}
                      data-testid={`vfx-icon-toggle-${icon.id}`}
                      onChange={() => handleToggleIcon(icon.id)}
                      className="vfx-switch-input"
                    />
                    <img
                      src={getVfxSpriteDataUrl(icon.id)}
                      alt=""
                      className="vfx-studio-icon-img"
                      draggable={false}
                    />
                    <div className="vfx-studio-icon-meta">
                      <div className="vfx-studio-icon-name">{icon.label}</div>
                      <div className="vfx-studio-icon-state">
                        {enabled ? 'Đang bật' : 'Đã tắt'}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </section>
        </div>

        {/* Sticky Footer: Live Preview & Reset */}
        <div className="vfx-studio-footer">
          <div className="vfx-studio-footer-left">
            <button
              type="button"
              data-testid="btn-vfx-preview-takeover"
              onClick={() => handlePreviewTakeover()}
              className="vfx-studio-btn-primary"
            >
              ⚡ Xem thử Phủ Kín Màn Hình
            </button>

            <button
              type="button"
              data-testid="btn-vfx-preview-cheer"
              onClick={handlePreviewCheer}
              className="vfx-studio-btn-secondary"
            >
              🎉 Thử Cổ Vũ 4 Góc
            </button>
          </div>

          <div className="vfx-studio-footer-right">
            <button
              type="button"
              data-testid="btn-vfx-reset"
              onClick={() => {
                resetSettings();
                showNotice('Đã khôi phục toàn bộ cài đặt VFX về mặc định Tiêu chuẩn.');
              }}
              className="vfx-studio-btn-ghost"
            >
              ↺ Khôi phục mặc định
            </button>

            <button type="button" onClick={onClose} className="vfx-studio-btn-done">
              Xong
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default VfxStudioModal;
