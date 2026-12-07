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
  Film,
  Upload,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { apiFetch } from '../../lib/api';
import {
  CUTSCENE_VIDEOS_UPDATED_EVENT,
  previewAcEffect3D,
  triggerCelebration3D,
} from '../Celebration3D';
import {
  removeLocalCutsceneVideoBlob,
  saveLocalCutsceneVideoBlob,
  warmLocalCutsceneVideoUrls,
} from './cutsceneVideoStore';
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
  type CutsceneVideoEndFlashMode,
  type ServerCutsceneVideoRecord,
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

const CUTSCENE_VIDEO_TARGETS: { id: string; label: string }[] = [
  { id: '__default__', label: 'Mặc định mọi hiệu ứng AC' },
  { id: 'ac_anime_eclipse_sever', label: 'Nhật Thực Trảm Không — Eclipse Sever' },
  { id: 'ac_anime_gojo_purple', label: 'Hollow Purple: Unlimited' },
  { id: 'ac_anime_sukuna_shrine', label: 'Malevolent Shrine: Dismantle' },
  { id: 'ac_anime_frieren_zoltraak', label: 'Zoltraak: Starlight Finale' },
  { id: 'ac_anime_bluelock_egoist', label: 'Egoist Overdrive' },
  { id: 'ac_anime_edgerunners_sandevistan', label: 'Sandevistan: Afterimage' },
  { id: 'ac_anime_sololeveling_arise', label: 'Shadow Monarch: ARISE' },
  { id: 'ac_anime_demonslayer_hinokami', label: 'Hinokami Kagura: Sun Halo' },
  { id: 'ac_anime_naruto_rasenshuriken', label: 'Rasenshuriken: Azure Gale' },
  { id: 'ac_anime_aot_paths', label: 'Coordinate: Astral Paths' },
  { id: 'ac_anime_onepiece_gear5', label: 'Sun God: Dawn Drums' },
  { id: 'ac_anime_bleach_tensa', label: 'Getsuga: Lunar Eclipse' },
  { id: 'ac_anime_eva_horizon', label: 'Third Impact: Crimson Horizon' },
];

const VIDEO_FLASH_OPTIONS: { id: CutsceneVideoEndFlashMode; label: string }[] = [
  { id: 'whiteout', label: 'Chớp Trắng Xóa → AC' },
  { id: 'fade', label: 'Mờ Dần Êm → AC' },
  { id: 'none', label: 'Hiện AC Trực Tiếp' },
];

interface AnimeCutsceneShowcaseItem {
  id: string;
  label: string;
  tierTag: string;
  accent: string;
  description: string;
  isDefaultFree?: boolean;
}

const ANIME_CUTSCENE_SHOWCASE: ReadonlyArray<AnimeCutsceneShowcaseItem> = [
  {
    id: 'ac_anime_eclipse_sever',
    label: 'Nhật Thực Trảm Không — Eclipse Sever',
    tierTag: 'Apex LGM',
    accent: '#ff1e42',
    description: 'Nhật thực đỏ-hoàng kim ngưng đọng mưa rơi, nhát trảm kinh tuyến xẻ đôi thực tại mở ra biển gương sao.',
    isDefaultFree: true,
  },
  {
    id: 'ac_anime_gojo_purple',
    label: 'Hollow Purple: Unlimited',
    tierTag: 'LGM',
    accent: '#e879f9',
    description: 'Bầu trời xoay tròn hội tụ Thương và Hách bùng nổ trắng xóa rồi mở ra biểu tượng AC.',
    isDefaultFree: true,
  },
  {
    id: 'ac_anime_sukuna_shrine',
    label: 'Malevolent Shrine: Dismantle',
    tierTag: 'GM',
    accent: '#ef4444',
    description: 'Đền thờ trăng đỏ với loạt nhát trảm Hắc Thiểm bùng lóa rồi lắng đọng hiện AC.',
  },
  {
    id: 'ac_lgm_event_horizon_crownfall',
    label: 'Chronostasis: Zero Hour',
    tierTag: 'LGM',
    accent: '#79e7e2',
    description: 'Thành phố khóa giữa nhịp đồng hồ; thời gian tua ngược rồi xé mở thành dấu AC huyền thoại.',
  },
  {
    id: 'ac_anime_demonslayer_hinokami',
    label: 'Hinokami Kagura: Sun Halo',
    tierTag: 'Master',
    accent: '#f97316',
    description: 'Đêm trăng cổng đền quấn rồng nước-lửa nét cọ mực ufotable chém sáng bừng chữ AC.',
  },
  {
    id: 'ac_anime_eva_horizon',
    label: 'Third Impact: Crimson Horizon',
    tierTag: 'LGM',
    accent: '#dc2626',
    description: 'Biển gương đỏ thẫm chân trời vô tận cùng hai vệt sáng hoàng kim hòa tụ trắng xóa hiện AC.',
  },
  {
    id: 'ac_anime_bleach_tensa',
    label: 'Getsuga: Lunar Eclipse',
    tierTag: 'GM',
    accent: '#f43f5e',
    description: 'Nhật thực đỏ bạc trên mặt gương đêm cùng nhát trảm Nguyệt Nha gọn sắc mở ra biểu tượng AC.',
  },
  {
    id: 'ac_anime_sololeveling_arise',
    label: 'Shadow Monarch: ARISE',
    tierTag: 'CM',
    accent: '#a855f7',
    description: 'Thánh đường obsidian bùng ngọn lửa tím-lam xóa trắng không gian hiện chữ AC.',
  },
  {
    id: 'ac_anime_frieren_zoltraak',
    label: 'Zoltraak: Starlight Finale',
    tierTag: 'Specialist',
    accent: '#38bdf8',
    description: 'Ma pháp trận lục giác đa tầng bùng tia Zoltraak trắng xóa rồi mở ra đêm sao AC.',
  },
];

export const VfxStudioModal: React.FC<VfxStudioModalProps> = ({
  isOpen,
  onClose,
  ownedItemIds = [],
  equipped,
  onEquipCosmetic,
}) => {
  const { role } = useAuth();
  const { serverUrl } = useNetwork();
  const getApiUrl = (p: string) => `${(serverUrl || '').replace(/\/$/, '')}${p}`;
  const { settings, updateSettings, applyPreset, resetSettings } = useVfxSettings();
  const suppressed = useVfxSuppressed();
  const panelRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const localVideoInputRef = useRef<HTMLInputElement | null>(null);
  const serverVideoInputRef = useRef<HTMLInputElement | null>(null);
  const [equippingId, setEquippingId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [videoTargetKey, setVideoTargetKey] = useState<string>('__default__');
  const [videoRevealMs, setVideoRevealMs] = useState<number>(2400);
  const [videoDurationMs, setVideoDurationMs] = useState<number>(5200);
  const [videoFlashMode, setVideoFlashMode] = useState<CutsceneVideoEndFlashMode>('whiteout');
  const [serverVideos, setServerVideos] = useState<ServerCutsceneVideoRecord[]>([]);
  const [uploadingVideo, setUploadingVideo] = useState<boolean>(false);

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

  useEffect(() => {
    if (!isOpen) return;
    void warmLocalCutsceneVideoUrls();
    let cancelled = false;
    const loadVideos = async () => {
      try {
        const res = await apiFetch(getApiUrl('/api/cutscenes/videos'));
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data?.videos)) {
          setServerVideos(data.videos);
        }
      } catch {
        // Ignore offline mode
      }
    };
    void loadVideos();
    return () => {
      cancelled = true;
    };
  }, [isOpen, serverUrl]);

  useEffect(() => {
    const existing = settings.customCutsceneVideos?.[videoTargetKey];
    if (existing) {
      setVideoRevealMs(existing.revealAtMs);
      setVideoDurationMs(existing.totalDurationMs);
      setVideoFlashMode(existing.endFlashMode);
    }
  }, [videoTargetKey, settings.customCutsceneVideos]);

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

  const activeLocalVideo = settings.customCutsceneVideos?.[videoTargetKey] || null;
  const activeServerVideo =
    serverVideos.find((v) => v.acEffectId === videoTargetKey) ||
    serverVideos.find((v) => v.acEffectId === '__default__') ||
    null;

  const commitVideoTiming = (nextReveal: number, nextDuration: number, nextMode: CutsceneVideoEndFlashMode) => {
    setVideoRevealMs(nextReveal);
    setVideoDurationMs(nextDuration);
    setVideoFlashMode(nextMode);
    if (activeLocalVideo) {
      updateSettings((prev) => ({
        ...prev,
        customCutsceneVideos: {
          ...prev.customCutsceneVideos,
          [videoTargetKey]: {
            ...activeLocalVideo,
            revealAtMs: nextReveal,
            totalDurationMs: nextDuration,
            endFlashMode: nextMode,
          },
        },
      }));
    }
  };

  const handlePickLocalVideo = async (file: File | undefined | null) => {
    if (!file) return;
    if (!/\.(mp4|webm|m4v|mov)$/i.test(file.name)) {
      showNotice('Vui lòng chọn file video .mp4, .webm, .m4v hoặc .mov.');
      return;
    }
    try {
      const storageKey = await saveLocalCutsceneVideoBlob(videoTargetKey, file);
      updateSettings((prev) => ({
        ...prev,
        customCutsceneVideos: {
          ...prev.customCutsceneVideos,
          [videoTargetKey]: {
            videoUrl: storageKey,
            label: file.name,
            revealAtMs: videoRevealMs,
            totalDurationMs: videoDurationMs,
            endFlashMode: videoFlashMode,
          },
        },
      }));
      showNotice(`Đã gắn video "${file.name}" vào máy của bạn!`);
    } catch {
      showNotice('Không thể lưu video cục bộ trên trình duyệt này.');
    }
  };

  const handleUploadServerVideo = async (file: File | undefined | null) => {
    if (!file) return;
    if (!/\.(mp4|webm|m4v|mov)$/i.test(file.name)) {
      showNotice('Vui lòng chọn file video .mp4, .webm, .m4v hoặc .mov.');
      return;
    }
    setUploadingVideo(true);
    try {
      const qs = new URLSearchParams({
        fileName: file.name,
        acEffectId: videoTargetKey,
        label: file.name.replace(/\.[^.]+$/, ''),
        revealAtMs: String(videoRevealMs),
        totalDurationMs: String(videoDurationMs),
        endFlashMode: videoFlashMode,
      });
      const res = await apiFetch(getApiUrl(`/api/cutscenes/videos/upload?${qs.toString()}`), {
        method: 'POST',
        body: file,
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
      });
      const data = await res.json();
      if (!res.ok) {
        showNotice(data?.error || 'Tải video lên máy chủ thất bại.');
        return;
      }
      if (data?.video) {
        setServerVideos((prev) => [...prev.filter((v) => v.id !== data.video.id), data.video]);
        window.dispatchEvent(new CustomEvent(CUTSCENE_VIDEOS_UPDATED_EVENT));
        showNotice(`Đã phát hành video "${data.video.label}" cho toàn phòng LAN!`);
      }
    } catch {
      showNotice('Không thể kết nối máy chủ khi tải video cutscene.');
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleDeleteServerVideo = async (id: string) => {
    try {
      const res = await apiFetch(getApiUrl(`/api/cutscenes/videos/${encodeURIComponent(id)}`), {
        method: 'DELETE',
      });
      if (!res.ok) {
        showNotice('Không thể xóa video trên máy chủ.');
        return;
      }
      setServerVideos((prev) => prev.filter((v) => v.id !== id));
      window.dispatchEvent(new CustomEvent(CUTSCENE_VIDEOS_UPDATED_EVENT));
      showNotice('Đã gỡ video cutscene khỏi máy chủ LAN.');
    } catch {
      showNotice('Lỗi kết nối khi xóa video.');
    }
  };

  const handleClearLocalVideo = async () => {
    await removeLocalCutsceneVideoBlob(videoTargetKey);
    updateSettings((prev) => {
      const next = { ...prev.customCutsceneVideos };
      delete next[videoTargetKey];
      return { ...prev, customCutsceneVideos: next };
    });
    showNotice('Đã gỡ video cá nhân, quay về đồ họa Anime 16:9 mặc định.');
  };

  const handlePreviewAnimeCutscene = (itemId: string, label: string) => {
    if (suppressed) {
      showNotice('Đang ở chế độ An Toàn Phòng Thi hoặc Giảm Hiệu Ứng nên hiệu ứng tạm ẩn.');
      return;
    }
    setVideoTargetKey(itemId);
    previewAcEffect3D(itemId, label);
  };

  const handleApplyEclipseSeverPack = async () => {
    updateSettings((prev) => ({
      ...prev,
      preset: prev.preset === 'off' ? 'standard' : prev.preset,
      takeoverEnabled: true,
      viewportBorderEnabled: true,
      ambientEnabled: true,
      cursorTrailEnabled: true,
      clickBurstEnabled: true,
      takeoverEffect: 'tk_eclipse_sever',
      viewportBorderStyle: 'vb_eclipse_sever',
      ambientStyle: 'eclipse_embers',
      cursorTrailStyle: 'ct_eclipse_sever',
      clickBurstStyle: 'eclipse_slash',
    }));
    if (onEquipCosmetic) {
      try {
        await Promise.all([
          onEquipCosmetic('screen_takeover', 'tk_eclipse_sever'),
          onEquipCosmetic('viewport_border', 'vb_eclipse_sever'),
          onEquipCosmetic('cursor_trail', 'ct_eclipse_sever'),
        ]);
      } catch {
        // local settings already applied cleanly
      }
    }
    showNotice(
      'Đã bật trọn bộ VFX Nhật Thực Trảm Không (Takeover · Viền · Tàn Lửa · Kiếm Khí · Click Trảm)!'
    );
  };

  const handlePreviewVideoCutscene = () => {
    if (suppressed) {
      showNotice('Đang ở chế độ An Toàn Phòng Thi hoặc Giảm Hiệu Ứng nên hiệu ứng tạm ẩn.');
      return;
    }
    const candidateUrl = activeLocalVideo?.videoUrl || activeServerVideo?.streamUrl;
    const previewSkin = videoTargetKey === '__default__' ? 'ac_anime_gojo_purple' : videoTargetKey;
    triggerCelebration3D({
      acEffectId: previewSkin,
      title: 'Accepted — Chính Xác Tuyệt Đối!',
      subtitle: candidateUrl
        ? `Video Cutscene: ${activeLocalVideo?.label || activeServerVideo?.label || 'Custom Clip'}`
        : 'Chưa chọn file video riêng — Đang phát thử Anime Scene 16:9',
      ...(candidateUrl
        ? {
            videoUrl: candidateUrl,
            videoRevealAtMs: videoRevealMs,
            videoTotalDurationMs: videoDurationMs,
            videoEndFlashMode: videoFlashMode,
          }
        : {}),
    });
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
            { id: 'vfx-sec-anime-cutscenes', label: 'Anime Cutscenes' },
            { id: 'vfx-sec-video', label: 'Video Cutscene' },
            { id: 'vfx-sec-takeover', label: `Phủ Kín (${TAKEOVER_EFFECT_META.length})` },
            { id: 'vfx-sec-border', label: `Viền (${VIEWPORT_BORDER_META.length}) & Nền (${AMBIENT_STYLE_META.length})` },
            { id: 'vfx-sec-cursor', label: `Chuột (${CURSOR_TRAIL_META.length}) & Click (${CLICK_BURST_META.length})` },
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

          {/* Section 3A: 16:9 Anime AC Cutscenes Selector & Instant Preview */}
          <section id="vfx-sec-anime-cutscenes" className="vfx-studio-section">
            <div className="vfx-studio-section-head">
              <div>
                <h3 className="vfx-studio-section-title">
                  <Sparkles size={16} style={{ color: '#ff1e42' }} />
                  Anime AC Cutscenes (16:9 Sakuga)
                </h3>
                <p className="vfx-studio-section-sub">
                  Trình chiếu toàn màn hình 60fps với bối cảnh 16:9 và ấn chương AC điêu khắc riêng cho từng chiêu thức.
                </p>
              </div>
              <div className="vfx-studio-quick-actions">
                <button
                  type="button"
                  data-testid="btn-vfx-apply-eclipse-pack"
                  onClick={() => void handleApplyEclipseSeverPack()}
                  className="vfx-studio-auto-btn"
                >
                  Trang bị Trọn Bộ VFX Nhật Thực
                </button>
                <button
                  type="button"
                  data-testid="btn-vfx-preview-eclipse-hero"
                  onClick={() =>
                    handlePreviewAnimeCutscene(
                      'ac_anime_eclipse_sever',
                      'Nhật Thực Trảm Không — Eclipse Sever'
                    )
                  }
                  className="vfx-studio-preview-chip"
                >
                  <Play size={12} fill="currentColor" /> Xem thử Nhật Thực Trảm Không
                </button>
              </div>
            </div>

            <div className="vfx-studio-grid-3">
              {ANIME_CUTSCENE_SHOWCASE.map((item) => {
                const unlocked = isUnlocked(item.id, item.isDefaultFree);
                const selected = videoTargetKey === item.id;
                return (
                  <div
                    key={item.id}
                    data-testid={`vfx-anime-cutscene-card-${item.id}`}
                    className={`vfx-studio-card vfx-studio-takeover-card ${
                      selected ? 'is-selected' : ''
                    } ${!unlocked ? 'is-locked' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => setVideoTargetKey(item.id)}
                      className="vfx-studio-takeover-select"
                    >
                      <div className="vfx-studio-card-top">
                        <span className="vfx-studio-card-label">
                          <span
                            className="vfx-studio-dot"
                            style={{ backgroundColor: item.accent }}
                          />
                          <span className="vfx-studio-card-label-text">{item.label}</span>
                        </span>
                        {renderUnlockBadge(item.id, item.isDefaultFree)}
                      </div>
                      <p className="vfx-studio-card-desc">{item.description}</p>
                    </button>

                    <div className="vfx-studio-card-footer">
                      <span className="vfx-studio-group-tag">{item.tierTag}</span>
                      <button
                        type="button"
                        data-testid={`btn-vfx-preview-${item.id}`}
                        onClick={() => handlePreviewAnimeCutscene(item.id, item.label)}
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

          {/* Section 3B: Custom Video Cutscene Studio (MP4 / WebM) */}
          <section id="vfx-sec-video" className="vfx-studio-section">
            <div className="vfx-studio-section-head">
              <div>
                <h3 className="vfx-studio-section-title">
                  <Film size={16} style={{ color: '#a855f7' }} />
                  Video Cutscene Anime Riêng (MP4 / WebM)
                </h3>
                <p className="vfx-studio-section-sub">
                  Chọn video anime sắc nét phát toàn màn hình khi AC, căn đúng mili-giây chớp trắng xóa hiện chữ AC.
                </p>
              </div>
              <button
                type="button"
                data-testid="btn-vfx-preview-video-cutscene"
                onClick={handlePreviewVideoCutscene}
                className="vfx-studio-preview-chip"
              >
                <Play size={12} /> Xem thử Cutscene AC
              </button>
            </div>

            <div className="vfx-studio-video-box">
              <div className="vfx-studio-grid-2">
                <div className="vfx-studio-control-group">
                  <span className="vfx-studio-control-head">Gắn cho hiệu ứng AC</span>
                  <select
                    aria-label="Chọn hiệu ứng AC để gắn video"
                    data-testid="vfx-video-target-select"
                    value={videoTargetKey}
                    onChange={(e) => setVideoTargetKey(e.target.value)}
                    className="vfx-studio-select"
                  >
                    {CUTSCENE_VIDEO_TARGETS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="vfx-studio-control-group">
                  <span className="vfx-studio-control-head">Chuyển cảnh sang chữ AC</span>
                  <div className="vfx-studio-pill-group-3">
                    {VIDEO_FLASH_OPTIONS.map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        aria-pressed={videoFlashMode === mode.id}
                        onClick={() => commitVideoTiming(videoRevealMs, videoDurationMs, mode.id)}
                        className={`vfx-studio-card vfx-studio-mini-card ${
                          videoFlashMode === mode.id ? 'is-selected' : ''
                        }`}
                      >
                        <span className="vfx-studio-card-label">{mode.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="vfx-studio-grid-2">
                <div className="vfx-studio-control-group">
                  <div className="vfx-studio-control-head">
                    <span>Thời điểm hiện chữ AC (chớp trắng)</span>
                    <span className="vfx-studio-control-val">{(videoRevealMs / 1000).toFixed(1)}s</span>
                  </div>
                  <input
                    type="range"
                    min={400}
                    max={Math.max(1000, videoDurationMs - 700)}
                    step={100}
                    aria-label="Thời điểm hiện chữ AC"
                    data-testid="vfx-video-reveal-slider"
                    value={Math.min(videoRevealMs, Math.max(400, videoDurationMs - 700))}
                    onChange={(e) => commitVideoTiming(Number(e.target.value), videoDurationMs, videoFlashMode)}
                    className="vfx-studio-range"
                  />
                </div>

                <div className="vfx-studio-control-group">
                  <div className="vfx-studio-control-head">
                    <span>Tổng thời lượng Video Cutscene</span>
                    <span className="vfx-studio-control-val">{(videoDurationMs / 1000).toFixed(1)}s</span>
                  </div>
                  <input
                    type="range"
                    min={3000}
                    max={15000}
                    step={200}
                    aria-label="Tổng thời lượng Video Cutscene"
                    data-testid="vfx-video-duration-slider"
                    value={videoDurationMs}
                    onChange={(e) => {
                      const nextDur = Number(e.target.value);
                      const nextRev = Math.min(videoRevealMs, nextDur - 700);
                      commitVideoTiming(nextRev, nextDur, videoFlashMode);
                    }}
                    className="vfx-studio-range"
                  />
                </div>
              </div>

              <input
                ref={localVideoInputRef}
                type="file"
                accept=".mp4,.webm,.m4v,.mov,video/mp4,video/webm"
                style={{ display: 'none' }}
                data-testid="vfx-video-local-input"
                onChange={(e) => {
                  void handlePickLocalVideo(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              {role === 'host' && (
                <input
                  ref={serverVideoInputRef}
                  type="file"
                  accept=".mp4,.webm,.m4v,.mov,video/mp4,video/webm"
                  style={{ display: 'none' }}
                  data-testid="vfx-video-server-input"
                  onChange={(e) => {
                    void handleUploadServerVideo(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              )}

              <div className="vfx-studio-video-actions">
                <button
                  type="button"
                  data-testid="btn-vfx-pick-local-video"
                  onClick={() => localVideoInputRef.current?.click()}
                  className="vfx-studio-btn-primary"
                >
                  <Upload size={14} /> Chọn Video Trên Máy (.mp4 / .webm)
                </button>

                {role === 'host' && (
                  <button
                    type="button"
                    data-testid="btn-vfx-upload-server-video"
                    disabled={uploadingVideo}
                    onClick={() => serverVideoInputRef.current?.click()}
                    className="vfx-studio-btn-secondary"
                  >
                    {uploadingVideo ? 'Đang tải lên LAN...' : '📡 Tải Lên Máy Chủ LAN'}
                  </button>
                )}

                {activeLocalVideo && (
                  <button
                    type="button"
                    data-testid="btn-vfx-clear-local-video"
                    onClick={() => void handleClearLocalVideo()}
                    className="vfx-studio-btn-ghost"
                  >
                    <Trash2 size={14} /> Gỡ Video ({activeLocalVideo.label})
                  </button>
                )}
              </div>

              {serverVideos.length > 0 && (
                <div className="vfx-studio-video-list">
                  {serverVideos.map((sv) => (
                    <div key={sv.id} className="vfx-studio-video-row" data-testid={`server-cutscene-${sv.id}`}>
                      <div className="vfx-studio-video-meta">
                        <div className="vfx-studio-video-name">{sv.label}</div>
                        <div className="vfx-studio-video-sub">
                          LAN Clip · {sv.acEffectId} · Hiện AC ở {(sv.revealAtMs / 1000).toFixed(1)}s · {(sv.sizeBytes / 1024 / 1024).toFixed(1)} MB
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          updateSettings((prev) => ({
                            ...prev,
                            customCutsceneVideos: {
                              ...prev.customCutsceneVideos,
                              [videoTargetKey]: {
                                videoUrl: sv.streamUrl,
                                label: sv.label,
                                revealAtMs: sv.revealAtMs,
                                totalDurationMs: sv.totalDurationMs,
                                endFlashMode: sv.endFlashMode,
                                serverVideoId: sv.id,
                              },
                            },
                          }));
                          showNotice(`Đã chọn video LAN "${sv.label}"!`);
                        }}
                        className="vfx-studio-auto-btn"
                      >
                        Dùng Video Này
                      </button>
                      {role === 'host' && (
                        <button
                          type="button"
                          aria-label={`Xóa ${sv.label}`}
                          onClick={() => void handleDeleteServerVideo(sv.id)}
                          className="vfx-studio-btn-ghost"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Section 4: Fullscreen Takeover Effects */}
          <section id="vfx-sec-takeover" className="vfx-studio-section">
            <div className="vfx-studio-section-head">
              <h3 className="vfx-studio-section-title">
                <Stars size={16} style={{ color: '#ec4899' }} />
                Hiệu Ứng Phủ Kín Màn Hình ({TAKEOVER_EFFECT_META.length} kiểu)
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

          {/* Section 5: Viewport Borders + Ambient Styles */}
          <section id="vfx-sec-border" className="vfx-studio-grid-split">
            {/* Viewport Borders */}
            <div className="vfx-studio-section">
              <div className="vfx-studio-section-head">
                <h3 className="vfx-studio-section-title">
                  <Frame size={16} style={{ color: '#0ea5e9' }} />
                  Viền Màn Hình ({VIEWPORT_BORDER_META.length} kiểu)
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

            {/* Ambient Styles */}
            <div className="vfx-studio-section">
              <div className="vfx-studio-section-head">
                <h3 className="vfx-studio-section-title">
                  <Sparkles size={16} style={{ color: '#10b981' }} />
                  Nền Bay Nhẹ ({AMBIENT_STYLE_META.length} kiểu)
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

          {/* Section 6: Cursor Trails + Click Bursts */}
          <section id="vfx-sec-cursor" className="vfx-studio-grid-split">
            {/* Cursor Trails */}
            <div className="vfx-studio-section">
              <div className="vfx-studio-section-head">
                <h3 className="vfx-studio-section-title">
                  <MousePointerClick size={16} style={{ color: '#8b5cf6' }} />
                  Vệt Chuột ({CURSOR_TRAIL_META.length} kiểu)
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

            {/* Click Bursts */}
            <div className="vfx-studio-section">
              <div className="vfx-studio-section-head">
                <h3 className="vfx-studio-section-title">
                  <Zap size={16} style={{ color: '#f43f5e' }} />
                  Hiệu Ứng Click Burst ({CLICK_BURST_META.length} kiểu)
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
